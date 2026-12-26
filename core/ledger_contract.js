/**
 * LEXBNB — DONEM DEFTERI SOZLESMESI (K-05, istemci tarafi)
 *
 * Sunucudaki `compute_month_close_snapshot` / `get_executive_dashboard_snapshot`
 * (phase45) ile AYNI formul. Finans ekrani, kokpit, aylik KPI tablosu ve
 * onceki donem karsilastirmasi bu tek fonksiyondan okur; bir zamanlar her
 * ekran kendi toplamini yapiyordu ve ayni ay icin farkli net kar raporluyordu
 * (CLAUDE.md 3.4).
 *
 * K-05 (kullanici karari 09.12.2026): isletmenin performansi OTA komisyonu
 * dusuldukten sonra kalan NET rezervasyon geliri uzerinden olculur. Komisyon
 * gelirden duser; gider olarak ikinci kez dusulmez. Net kar sayisal olarak
 * K-04 ile aynidir (komisyon yalniz gelir satirindan gider satirina degil,
 * gelirin icine tasindi).
 *
 *   Brut rezervasyon   = brut - indirim (misafirin/OTA'nin uzerinden ödenen tutar)
 *   Net rezervasyon    = brut rezervasyon - OTA komisyonu
 *   Brut Oda Geliri = brut - misafirden alinan temizlik ucreti
 *   Net Oda Geliri  = Brut Oda Geliri - indirim - OTA komisyonu   ("konaklama cirosu")
 *   Temizlik Geliri = misafirden alinan temizlik ucreti
 *   Diger Gelir     = elle girilen diger gelir (income_entries, phase97)
 *   Toplam Gelir    = Net Oda Geliri + Temizlik Geliri + Diger Gelir
 *   Sermaye girisi  = ortak/sermaye girisi; gelir DEGILDIR, kara girmez
 *   OPEX            = elle giderler + odeme (POS) komisyonu
 *                     + YAPILMIS temizliklerin maliyeti   (OTA komisyonu YOK)
 *   Net Kar         = Toplam Gelir - OPEX - CAPEX
 *   ADR             = Net Oda Geliri / satilan gece
 *
 * Rezervasyondan gelen her kalem (oda geliri, temizlik geliri, indirim, OTA
 * ve odeme komisyonu) gecelere esit bolunur; donem yalniz kendi gecelerinin
 * payini alir (tahakkuk). Pay hesabi cagirandan gelir (`bookingShare`), cunku
 * donem tanimi (ay, yil, ozel aralik) arayuzun filtresidir.
 *
 * Ciro yontemi (phase139, kullanici 18.12.2026): isletme ayari
 * `revenue_recognition` = {method: 'NIGHTLY' | 'CHECKOUT', from: null | 'YYYY-MM-01'}.
 * CHECKOUT'ta gelir kalemleri cikis gununun ayina yazilir; from'dan onceki
 * geceler gece bazinda kalir (gecis ayinda cift sayim yok). Sunucuda ayni kural
 * `fn_revenue_recognition_date`. Doluluk ve RevPAR fizikseldir: `occupancyShare`
 * (varsayilan bookingShare) ile `occupiedNights` / `occupiedRoomRevenue`.
 *
 * Temizlik maliyeti yalniz DURUMU 'DONE' olan gorevlerden gelir ve gorevin
 * tarihine (yapildigi gun) yazilir. Eski istemcinin "Odendi" aninda yazdigi
 * `EXP-CLEAN-<gorev>` gider satiri olan gorev, o satir uzerinden (elle
 * giderlerin icinde) zaten sayildigi icin ikinci kez sayilmaz.
 *
 * Node'da ve tarayicida calisir; yan etkisi yoktur.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LedgerContract = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  const CLEAN_EXPENSE_PREFIX = 'EXP-CLEAN-';
  const TASK_STATUSES = ['PLANNED', 'DONE', 'SKIPPED'];

  const sayi = v => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const ilk = (...degerler) => degerler.find(v => v !== undefined && v !== null);

  /** Rezervasyonun para alanlari; eski ve yeni alan adlarini birlikte okur. */
  function bookingAmounts(b) {
    const finance = (b.financialDetails || b.financial_details || {}).result || {};
    return {
      gross: sayi(ilk(b.gross, b.grossAmount, b.gross_amount)) - sayi(finance.taxTotal),
      cleanFee: sayi(ilk(b.cleanFee, b.cleaningFee, b.cleaning_fee)) - sayi(finance.cleaningTax),
      discount: sayi(b.discount),
      ota: sayi(ilk(b.otaCommission, b.otaComm, b.ota_commission)),
      payment: sayi(ilk(b.paymentCommission, b.payment_commission))
    };
  }

  /**
   * Gorevin durumu. Durumu olmayan kayit (phase45 oncesi bellek, eski satir)
   * sunucudaki gecmis veri eslemesiyle ayni kurala baglanir: odenmisse
   * yapilmistir, degilse bilinmiyor (PLANNED).
   */
  function taskStatus(t) {
    const s = String((t && t.status) || '').toUpperCase();
    if (TASK_STATUSES.includes(s)) return s;
    return t && (t.paid || t.is_paid) ? 'DONE' : 'PLANNED';
  }

  function cleaningExpenseKeys(expenses) {
    const keys = new Set();
    (expenses || []).forEach(e => {
      [e && e.legacyId, e && e.legacy_id, e && e.id].forEach(k => {
        if (typeof k === 'string' && k.startsWith(CLEAN_EXPENSE_PREFIX)) keys.add(k);
      });
    });
    return keys;
  }

  /** Bu gorevin maliyeti eski bir EXP-CLEAN-* gider satirinda mi duruyor? */
  function hasLegacyCleaningExpense(t, keys) {
    return [t.dbId, t.legacyId, t.legacy_id, t.id]
      .some(k => k && keys.has(CLEAN_EXPENSE_PREFIX + k));
  }

  function computePeriodLedger(opts) {
    const o = opts || {};
    const bookingShare = o.bookingShare || (() => ({ ratio: 1, nights: 0 }));
    const occupancyShare = o.occupancyShare || bookingShare;
    const expenseInScope = o.expenseInScope || (() => true);
    const taskInScope = o.taskInScope || (() => true);
    const bookingInScope = o.bookingInScope || (() => true);
    // Gelir kaydi gider gibi tarih + mulk tasir; kapsami ayri verilmezse
    // giderin kapsam kurali kullanilir.
    const incomeInScope = o.incomeInScope || expenseInScope;

    const out = {
      grossBooking: 0, netBooking: 0, grossRoomRevenue: 0, discount: 0, netRoomRevenue: 0, cleaningRevenue: 0, otherIncome: 0, capitalIn: 0, totalRevenue: 0,
      otaCommission: 0, paymentCommission: 0, cleaningCost: 0, cleaningDebt: 0,
      manualOpex: 0, capex: 0, totalOpex: 0, operatingProfit: 0, netProfit: 0,
      soldNights: 0, bookingCount: 0, adr: null,
      occupiedNights: 0, occupiedRoomRevenue: 0
    };

    (o.bookings || []).forEach(b => {
      if (!b || String(b.status || '').toUpperCase() === 'CANCELLED') return;
      if (!bookingInScope(b)) return;
      const pay = bookingShare(b) || {};
      const ratio = sayi(pay.ratio);
      const nights = sayi(pay.nights);
      const occ = occupancyShare === bookingShare ? pay : (occupancyShare(b) || {});
      const occRatio = sayi(occ.ratio);
      const occNights = sayi(occ.nights);
      if (occRatio > 0 || occNights > 0) {
        const o2 = bookingAmounts(b);
        out.occupiedNights += occNights;
        out.occupiedRoomRevenue += (o2.gross - o2.cleanFee - o2.discount - o2.ota) * occRatio;
      }
      if (ratio <= 0 && nights <= 0) return;
      const a = bookingAmounts(b);
      out.grossBooking += (a.gross - a.discount) * ratio;
      out.grossRoomRevenue += (a.gross - a.cleanFee) * ratio;
      out.discount += a.discount * ratio;
      out.cleaningRevenue += a.cleanFee * ratio;
      out.otaCommission += a.ota * ratio;
      out.paymentCommission += a.payment * ratio;
      out.soldNights += nights;
      out.bookingCount += 1;
    });
    // K-05: OTA komisyonu gelirden duser (ciro = net konaklama).
    out.netBooking = out.grossBooking - out.otaCommission;
    out.netRoomRevenue = out.grossRoomRevenue - out.discount - out.otaCommission;
    (o.incomes || []).forEach(i => {
      if (!i || !incomeInScope(i)) return;
      const tur = String(i.type || i.incomeType || i.income_type || '').toUpperCase();
      if (tur === 'CAPITAL') out.capitalIn += sayi(i.amount);
      else if (tur === 'OTHER_INCOME') out.otherIncome += sayi(i.amount);
    });
    out.totalRevenue = out.netRoomRevenue + out.cleaningRevenue + out.otherIncome;

    (o.expenses || []).forEach(e => {
      if (!e || !expenseInScope(e)) return;
      const tur = String(e.type || e.expenseType || e.expense_type || 'OPEX').toUpperCase();
      if (tur === 'CAPEX') out.capex += sayi(e.amount);
      else out.manualOpex += sayi(e.amount);
    });

    const keys = cleaningExpenseKeys(o.allExpenses || o.expenses);
    (o.cleaningTasks || []).forEach(t => {
      if (!t || taskStatus(t) !== 'DONE' || !taskInScope(t)) return;
      if (hasLegacyCleaningExpense(t, keys)) return;
      const tutar = sayi(t.amount);
      out.cleaningCost += tutar;
      if (!(t.paid || t.is_paid)) out.cleaningDebt += tutar;
    });

    out.totalOpex = out.manualOpex + out.paymentCommission + out.cleaningCost;
    out.operatingProfit = out.totalRevenue - out.totalOpex;
    out.netProfit = out.operatingProfit - out.capex;
    out.adr = out.soldNights > 0 ? out.netRoomRevenue / out.soldNights : null;
    return out;
  }

  /** [start, end] (YYYY-MM-DD, iki uc dahil) araligina dusen gece payi. */
  function nightShareInRange(b, start, end) {
    const ci = b && (b.checkIn || b.check_in);
    const co = b && (b.checkOut || b.check_out);
    const bos = { nights: 0, total: 0, ratio: 0 };
    if (!ci || !co) return bos;
    const gun = 86400000;
    // Gecerli YYYY-MM-DD icin onbellekteki damga Date.parse ile aynidir; digerleri ayristirilir.
    const basD = gunDamgasi(ci);
    const bitD = gunDamgasi(co);
    const bas = basD !== null ? basD : Date.parse(ci + 'T00:00:00Z');
    const bit = bitD !== null ? bitD : Date.parse(co + 'T00:00:00Z');
    if (!Number.isFinite(bas) || !Number.isFinite(bit)) return bos;
    const toplam = Math.round((bit - bas) / gun);
    if (toplam <= 0) return bos;
    // Hizli yol: aralik kesisimi aritmetikle (gece gece dongu, Analiz'de 6.000
    // rezervasyonda surenin %93'uydu). Yalniz uclar gecerli YYYY-MM-DD ve geceler
    // 1000-9999 yillarindaysa: o zaman metin karsilastirmasi ile sayisal
    // karsilastirma ayni sonucu verir. Aksi halde asagidaki eski dongu (birebir
    // ayni sonuc; ledger_contract_tests esdegerlik iddiasi).
    const s = gunDamgasi(start);
    const e = gunDamgasi(end);
    const sonGece = bas + (toplam - 1) * gun;
    if (s !== null && e !== null && yilAraliginda(bas) && yilAraliginda(sonGece)) {
      const alt = Math.max(bas, s);
      const ust = Math.min(sonGece, e);
      const icerde = ust >= alt ? Math.round((ust - alt) / gun) + 1 : 0;
      return { nights: icerde, total: toplam, ratio: icerde / toplam };
    }
    let icerde = 0;
    for (let i = 0; i < toplam; i++) {
      const g = new Date(bas + i * gun).toISOString().slice(0, 10);
      if (g >= start && g <= end) icerde++;
    }
    return { nights: icerde, total: toplam, ratio: icerde / toplam };
  }

  // 'YYYY-MM-DD' gecerli bir takvim gunu ise UTC gece yarisi damgasi, degilse null
  // (2026-02-30 gibi metinler yuvarlanmaz: dongu yolu onlari metin olarak karsilastirir).
  // Donem uclari az ve tekrar eder (ay basi/sonu); sonuc onbellekte tutulur.
  const DAMGA = new Map();
  function gunDamgasi(v) {
    if (typeof v !== 'string') return null;
    if (DAMGA.has(v)) return DAMGA.get(v);
    let sonuc = null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      const t = Date.parse(v + 'T00:00:00Z');
      if (Number.isFinite(t) && yilAraliginda(t) && new Date(t).toISOString().slice(0, 10) === v) sonuc = t;
    }
    if (DAMGA.size > 5000) DAMGA.clear();
    DAMGA.set(v, sonuc);
    return sonuc;
  }

  const YIL_ALT = Date.UTC(1000, 0, 1);
  const YIL_UST = Date.UTC(9999, 11, 31);
  function yilAraliginda(t) {
    return t >= YIL_ALT && t <= YIL_UST;
  }

  const METHODS = ['NIGHTLY', 'CHECKOUT'];
  // "Tum zamanlar" araligi (onizleme toplamlari); nightShareInRange hizli yolunun sinirlari.
  const ALL_TIME = Object.freeze({ start: '1000-01-01', end: '9999-12-31' });

  /** Ayar degerini guvenli bicime getirir; bozuk/eksik deger = NIGHTLY (bugunku davranis). */
  function normalizeRecognition(v) {
    const ham = v && typeof v === 'object' ? v : {};
    const method = String(ham.method || '').toUpperCase() === 'CHECKOUT' ? 'CHECKOUT' : 'NIGHTLY';
    const from = method === 'CHECKOUT' && typeof ham.from === 'string' && /^\d{4}-\d{2}-01$/.test(ham.from)
      && gunDamgasi(ham.from) !== null ? ham.from : null;
    return { method, from };
  }

  function birGunOnce(gun) {
    const t = gunDamgasi(gun);
    return t === null ? null : new Date(t - 86400000).toISOString().slice(0, 10);
  }

  /**
   * [start, end] araligina yonteme gore dusen gelir payi. NIGHTLY: gece payi.
   * CHECKOUT: from'dan onceki geceler gece bazinda; from ve sonrasindaki geceler
   * cikis gunu araliktaysa hepsi. Donen nights = gelirin tanindigi gece sayisi
   * (ADR paydasi), ratio = nights / toplam gece.
   */
  function recognizedShareInRange(b, start, end, recognition) {
    const r = normalizeRecognition(recognition);
    if (r.method !== 'CHECKOUT') return nightShareInRange(b, start, end);
    const co = b && (b.checkOut || b.check_out);
    const tum = nightShareInRange(b, ALL_TIME.start, ALL_TIME.end);
    if (!co || tum.total <= 0) return { nights: 0, total: 0, ratio: 0 };
    let once = 0;
    let sonra = tum.total;
    if (r.from) {
      const onceSon = birGunOnce(r.from);
      once = start <= onceSon ? nightShareInRange(b, start, end < onceSon ? end : onceSon).nights : 0;
      sonra = nightShareInRange(b, r.from, '9999-12-31').nights;
    }
    const cikisIcerde = String(co).slice(0, 10) >= start && String(co).slice(0, 10) <= end;
    const nights = once + (cikisIcerde ? sonra : 0);
    return { nights, total: tum.total, ratio: nights / tum.total };
  }

  /** Ekranda yontem adi. */
  function recognitionLabel(recognition) {
    const r = normalizeRecognition(recognition);
    if (r.method !== 'CHECKOUT') return 'Gece bazında';
    return r.from ? `Çıkış tarihine göre (${r.from.slice(0, 7)} itibarıyla)` : 'Çıkış tarihine göre';
  }

  function monthRange(monthKey) {
    if (!/^\d{4}-\d{2}$/.test(monthKey || '')) return null;
    const y = Number(monthKey.slice(0, 4));
    const m = Number(monthKey.slice(5, 7));
    const son = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { start: `${monthKey}-01`, end: `${monthKey}-${String(son).padStart(2, '0')}` };
  }

  return {
    CLEAN_EXPENSE_PREFIX,
    TASK_STATUSES,
    bookingAmounts,
    taskStatus,
    cleaningExpenseKeys,
    hasLegacyCleaningExpense,
    computePeriodLedger,
    nightShareInRange,
    normalizeRecognition,
    ALL_TIME,
    recognizedShareInRange,
    recognitionLabel,
    monthRange
  };
}));
