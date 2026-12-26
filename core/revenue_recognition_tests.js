/**
 * LEXBNB CIRO YONTEMI TESTLERI (phase139, kullanici 18.12.2026)
 *
 * "Bazi firmalar faturalarin kesildigi tarih, yani cikislari hesaba katmak
 * istiyor. 31 Aralik giris, 2 Ocak cikis: 2 Ocak hesaba katilip ocaga eklensin."
 *
 * Iki yontem: NIGHTLY (gece bazinda, bugunku davranis) ve CHECKOUT (cikis
 * tarihine gore). CHECKOUT icin iki baslangic: bastan itibaren (from = null) ya
 * da belli bir aydan itibaren (from oncesi geceler gece bazinda kalir).
 *
 * Degismezler:
 *   - Ayar yokken her rakam bugunkuyle birebir ayni.
 *   - Tum zamanlarin cirosu iki yontemde de ayni; yalniz aylar arasinda yer degistirir.
 *   - Gecis ayinda cift sayim yok: bir rezervasyonun aylara dusen paylarinin toplami 1.
 *   - Doluluk ve RevPAR fiziksel gecelerden; ADR yonteme gore taninan gecelerden.
 *   - Ay kapanisinin istemci hesabi (FinancialMetricsService) ayni yontemi uygular.
 */
const fs = require('fs');
const path = require('path');
const L = require('./ledger_contract.js');
const FMS = require('./financial_metrics_service.js');
global.FinancialMetricsService = FMS; // app.js kapasiteyi bundan okur (tarayicida global)
const app = require('../app.js');

let passed = 0, failed = 0;
const check = (c, n, d) => { if (c) { passed++; console.log(`[PASS] ${n}`); } else { failed++; console.error(`[FAIL] ${n}\n       ${d}`); } };
const yakin = (a, b) => Math.abs(Number(a) - Number(b)) < 0.01;

const CHECKOUT = { method: 'CHECKOUT', from: null };
const OCAKTAN = { method: 'CHECKOUT', from: '2027-01-01' };
const NIGHTLY = { method: 'NIGHTLY', from: null };

// 31 Aralik giris, 2 Ocak cikis, 20.000 (kullanicinin ornegi)
const ORNEK = { id: 'b1', villa: 'V1', propertyId: 'p1', checkIn: '2026-12-31', checkOut: '2027-01-02', gross: 20000, grossAmount: 20000, status: 'CONFIRMED', nights: 2, channel: 'Direct' };
// Gecesi tamamen Aralik'ta, cikisi 1 Ocak
const ARALIK_SONU = { id: 'b2', villa: 'V1', propertyId: 'p1', checkIn: '2026-12-29', checkOut: '2027-01-01', gross: 30000, grossAmount: 30000, status: 'CONFIRMED', nights: 3, channel: 'Direct' };

function ayGelir(b, ym, rec) {
  const r = L.monthRange(ym);
  return L.computePeriodLedger({ bookings: [b], bookingShare: x => L.recognizedShareInRange(x, r.start, r.end, rec) }).netRoomRevenue;
}

function rastgeleRezervasyonlar(n, tohum) {
  let s = tohum;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const list = [];
  for (let i = 0; i < n; i++) {
    const bas = new Date(Date.UTC(2026, 0, 1) + Math.floor(rnd() * 600) * 86400000);
    const gece = 1 + Math.floor(rnd() * 20);
    const bit = new Date(bas.getTime() + gece * 86400000);
    list.push({
      id: 'r' + i, checkIn: bas.toISOString().slice(0, 10), checkOut: bit.toISOString().slice(0, 10),
      gross: Math.round(5000 + rnd() * 80000), cleanFee: Math.round(rnd() * 2000), discount: Math.round(rnd() * 1000),
      otaCommission: Math.round(rnd() * 3000), status: 'CONFIRMED'
    });
  }
  return list;
}

function aylar(bas, bit) {
  const out = [];
  let [y, m] = bas.split('-').map(Number);
  for (;;) {
    const ym = `${y}-${String(m).padStart(2, '0')}`;
    if (ym > bit) break;
    out.push(ym);
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}

function run() {
  console.log('=============================================================================');
  console.log('LEXBNB CIRO YONTEMI TESTLERI (phase139)');
  console.log('=============================================================================\n');

  // --- A. Kural (LedgerContract) --------------------------------------------
  check(ayGelir(ORNEK, '2026-12', NIGHTLY) === 10000 && ayGelir(ORNEK, '2027-01', NIGHTLY) === 10000,
    'A1. Gece bazinda: 31 Ara-2 Oca 20.000 → Aralik 10.000, Ocak 10.000',
    `${ayGelir(ORNEK, '2026-12', NIGHTLY)} / ${ayGelir(ORNEK, '2027-01', NIGHTLY)}`);
  check(ayGelir(ORNEK, '2026-12', CHECKOUT) === 0 && ayGelir(ORNEK, '2027-01', CHECKOUT) === 20000,
    'A2. Cikis tarihine gore: ayni rezervasyonun tamami Ocak (kullanicinin ornegi)',
    `${ayGelir(ORNEK, '2026-12', CHECKOUT)} / ${ayGelir(ORNEK, '2027-01', CHECKOUT)}`);
  check(ayGelir(ORNEK, '2026-12', OCAKTAN) === 10000 && ayGelir(ORNEK, '2027-01', OCAKTAN) === 10000,
    'A3. Ocak itibaryla: Aralik gecesi gece bazinda kalir, Ocak gecesi cikis ayina — cift sayim yok',
    `${ayGelir(ORNEK, '2026-12', OCAKTAN)} / ${ayGelir(ORNEK, '2027-01', OCAKTAN)}`);
  const sub = { method: 'CHECKOUT', from: '2027-02-01' };
  const uzun = { checkIn: '2027-01-20', checkOut: '2027-02-10', gross: 21000, status: 'CONFIRMED' };
  check(ayGelir(uzun, '2027-01', sub) === 12000 && ayGelir(uzun, '2027-02', sub) === 9000,
    'A4. Subat itibaryla: 20-31 Ocak (12 gece) Ocak\'ta, 1-9 Subat (9 gece) cikis ayi Subat\'ta',
    `${ayGelir(uzun, '2027-01', sub)} / ${ayGelir(uzun, '2027-02', sub)}`);

  check(JSON.stringify(L.normalizeRecognition(null)) === JSON.stringify(NIGHTLY)
    && L.normalizeRecognition({ method: 'checkout', from: '2027-01-15' }).from === null
    && L.normalizeRecognition({ method: 'CHECKOUT', from: '2027-13-01' }).from === null
    && L.normalizeRecognition({ method: 'NIGHTLY', from: '2027-01-01' }).from === null,
    'A5. Bozuk/eksik ayar gece bazindadir; from yalniz gecerli ay basi', JSON.stringify(L.normalizeRecognition({ method: 'CHECKOUT', from: '2027-01-15' })));

  const liste = rastgeleRezervasyonlar(400, 7);
  let esit = true; let ornekFark = '';
  ['2026-03-01', '2026-03-31', '2026-02-15', '2027-06-30'].forEach(bas => {
    const bit = bas.slice(0, 8) + '28';
    liste.forEach(b => {
      const a = L.nightShareInRange(b, bas, bit); const c = L.recognizedShareInRange(b, bas, bit, NIGHTLY);
      if (a.nights !== c.nights || a.ratio !== c.ratio) { esit = false; ornekFark = JSON.stringify({ b, a, c }); }
    });
  });
  check(esit, 'A6. NIGHTLY = bugunku gece payi, birebir (400 rastgele rezervasyon)', ornekFark);

  const tumAylar = aylar('2025-12', '2028-01');
  [['NIGHTLY', NIGHTLY], ['CHECKOUT', CHECKOUT], ['CHECKOUT 2026-07', { method: 'CHECKOUT', from: '2026-07-01' }]].forEach(([ad, rec]) => {
    let bozuk = '';
    liste.forEach(b => {
      const toplam = tumAylar.reduce((s, ym) => { const r = L.monthRange(ym); return s + L.recognizedShareInRange(b, r.start, r.end, rec).ratio; }, 0);
      if (!yakin(toplam, 1)) bozuk = `${b.checkIn}→${b.checkOut} toplam oran ${toplam}`;
    });
    check(!bozuk, `A7. ${ad}: her rezervasyonun aylik paylari toplami 1 (eksik/cift sayim yok)`, bozuk);
  });
  const genel = rec => tumAylar.reduce((s, ym) => {
    const r = L.monthRange(ym);
    return s + L.computePeriodLedger({ bookings: liste, bookingShare: b => L.recognizedShareInRange(b, r.start, r.end, rec) }).netRoomRevenue;
  }, 0);
  check(yakin(genel(NIGHTLY), genel(CHECKOUT)) && yakin(genel(NIGHTLY), genel({ method: 'CHECKOUT', from: '2026-07-01' })),
    'A8. Tum aylarin cirosu uc secenekte de ayni (yalniz aylar arasinda yer degistirir)',
    `${genel(NIGHTLY)} / ${genel(CHECKOUT)}`);

  const r = L.monthRange('2027-01');
  const l = L.computePeriodLedger({
    bookings: [ARALIK_SONU, ORNEK],
    bookingShare: b => L.recognizedShareInRange(b, r.start, r.end, CHECKOUT),
    occupancyShare: b => L.nightShareInRange(b, r.start, r.end)
  });
  check(l.netRoomRevenue === 50000 && l.soldNights === 5 && l.occupiedNights === 1 && yakin(l.occupiedRoomRevenue, 10000),
    'A9. Ocak (cikis yontemi): ciro 50.000 ve taninan 5 gece; fiziksel gece 1, o gecenin geliri 10.000',
    JSON.stringify({ c: l.netRoomRevenue, s: l.soldNights, o: l.occupiedNights, or: l.occupiedRoomRevenue }));
  check(L.recognitionLabel(CHECKOUT) === 'Çıkış tarihine göre' && /2027-01/.test(L.recognitionLabel(OCAKTAN)) && L.recognitionLabel(null) === 'Gece bazında',
    'A10. Yontem etiketi', L.recognitionLabel(OCAKTAN));

  // --- B. Uygulama (app.js) -------------------------------------------------
  const veri = rec => ({
    bookings: [ORNEK, ARALIK_SONU], expenses: [], incomeEntries: [], cleaningTasks: [], maintenance: [],
    villas: { V1: { id: 'p1', name: 'Villa', activationDate: '2026-01-01' } },
    closedPeriods: [], tenantSettings: rec ? { revenue_recognition: rec } : {}
  });
  app.setAppData(veri(null));
  const geceAra = app.computeMonthLedger('2026-12', 'ALL');
  check(geceAra.netRoomRevenue === 40000 && geceAra.soldNights === 4 && geceAra.occupiedNights === 4,
    'B1. Ayar yokken Aralik bugunku gibi: 40.000 ve 4 gece', JSON.stringify({ c: geceAra.netRoomRevenue, s: geceAra.soldNights }));

  app.setAppData(veri(CHECKOUT));
  const ara = app.computeMonthPerformance('2026-12', 'ALL');
  const oca = app.computeMonthPerformance('2027-01', 'ALL');
  check(ara.ciro === 0 && oca.ciro === 50000,
    'B2. Cikis yontemi: Aralik cirosu 0, Ocak 50.000', `${ara.ciro} / ${oca.ciro}`);
  check(ara.nights === 4 && oca.nights === 1,
    'B3. Doluluk fiziksel: Aralik 4 gece, Ocak 1 gece (yontem doluluk degistirmez)', `${ara.nights} / ${oca.nights}`);
  check(oca.adr === 10000 && ara.adr === null,
    'B4. ADR taninan gecelerden: Ocak 50.000 / 5 = 10.000; Aralik gelirsiz → "—"', `${oca.adr} / ${ara.adr}`);
  check(ara.available > 0 && ara.revpar === Math.round(40000 / ara.available),
    'B5. RevPAR fiziksel gecelerin gelirinden (Aralik 40.000 / kapasite)', `${ara.revpar} / ${ara.available}`);

  app.setCurrentFilter({ period: '2027-01', villa: 'ALL', startDate: null, endDate: null });
  check(app.isBookingInFilter(ARALIK_SONU) && app.getBookingFilterShare(ARALIK_SONU).ratio === 1,
    'B6. Cikisi Ocak olan, gecesi Aralik olan kayit Ocak filtresinde ve geliri tamamen Ocak', JSON.stringify(app.getBookingFilterShare(ARALIK_SONU)));
  check(app.computeFilterLedger().netRoomRevenue === 50000 && app.computeFilterLedger().occupiedNights === 1,
    'B7. Finans (secili donem) ayni defter: Ocak 50.000, fiziksel 1 gece', JSON.stringify(app.computeFilterLedger().netRoomRevenue));
  const satirlar = app.buildReservationListView({ bookings: [ARALIK_SONU, ORNEK], cleaningTasks: [], today: '2027-01-15', rangeStart: '2027-01-01', rangeEnd: '2027-01-31' });
  const ozet = app.computeReservationListSummary({ rows: satirlar, rangeStart: '2027-01-01', rangeEnd: '2027-01-31' });
  check(satirlar.length === 2 && ozet.netRoomRevenue === 50000 && ozet.soldNights === 1,
    'B8. Rezervasyon listesi Ocak: iki kayit, ciro 50.000, satilan (fiziksel) gece 1', JSON.stringify({ n: satirlar.length, c: ozet.netRoomRevenue, s: ozet.soldNights }));

  app.setAppData(veri(null));
  app.setCurrentFilter({ period: '2027-01', villa: 'ALL', startDate: null, endDate: null });
  check(!app.isBookingInFilter(ARALIK_SONU),
    'B9. Gece bazinda (ayar yok) ayni kayit Ocak filtresinde degil (bugunku davranis)', 'filtrede');

  // --- C. Ay kapanisi istemci hesabi ----------------------------------------
  const kapanis = rec => FMS.computeFinancialMetrics({ year: 2027, month: 1, bookings: [ORNEK, ARALIK_SONU], properties: [], recognition: rec });
  const cOca = kapanis(CHECKOUT); const nOca = kapanis(null);
  check(cOca.financial.revenue === 50000 && nOca.financial.revenue === 10000,
    'C1. Kapanis istemci cirosu yonteme gore (sunucu phase139 ile ayni): Ocak 50.000 / gece bazinda 10.000',
    `${cOca.financial.revenue} / ${nOca.financial.revenue}`);
  check(cOca.operations.soldNights === 1 && cOca.operations.recognizedNights === 5 && cOca.operations.revenueMethod === 'CHECKOUT',
    'C2. Kapanista satilan gece fiziksel, taninan gece ayri, yontem yazili', JSON.stringify(cOca.operations));
  const aralik = FMS.computeFinancialMetricsForRange({ periodStart: '2027-01-01', periodEndExclusive: '2027-02-01', propertyIds: ['p1'], bookings: [ORNEK, ARALIK_SONU], properties: [{ id: 'p1' }], recognition: CHECKOUT });
  check(aralik.financial.revenue === 50000 && aralik.operations.soldNights === 1,
    'C3. Analiz disa aktarimi (aralik metrigi) ayni kurali uygular', JSON.stringify({ r: aralik.financial.revenue, s: aralik.operations.soldNights }));
  check(FMS.recognitionDateFor('2026-12-31', '2027-01-02', OCAKTAN) === '2026-12-31'
    && FMS.recognitionDateFor('2027-01-01', '2027-01-02', OCAKTAN) === '2027-01-02',
    'C4. Tanima gunu: from oncesi gece kendisi, sonrasi cikis gunu (sunucudaki fn_revenue_recognition_date ile ayni)', '');

  // --- D. Ayarlar ekrani yardimcilari ---------------------------------------
  app.setAppData({ ...veri(null), closedPeriods: [{ year: 2026, month: 10, status: 'CLOSED' }, { year: 2026, month: 11, status: 'CLOSED' }, { year: 2026, month: 9, status: 'REOPENED' }] });
  check(app.revenueMethodEarliestFrom() === '2026-12',
    'D1. Belli bir aydan baslatmada en erken ay: son kapali aydan sonraki ay', app.revenueMethodEarliestFrom());
  check(JSON.stringify(app.revenueMethodAffectedClosedMonths(NIGHTLY, CHECKOUT)) === JSON.stringify(['2026-10', '2026-11']),
    'D2. Bastan itibaren: iki kapali ay da yeniden acilip kapatilacak (yeniden acilmis ay sayilmaz)', JSON.stringify(app.revenueMethodAffectedClosedMonths(NIGHTLY, CHECKOUT)));
  check(app.revenueMethodAffectedClosedMonths(NIGHTLY, { method: 'CHECKOUT', from: '2026-12-01' }).length === 0
    && JSON.stringify(app.revenueMethodAffectedClosedMonths({ method: 'CHECKOUT', from: '2026-11-01' }, NIGHTLY)) === JSON.stringify(['2026-11']),
    'D3. Son kapali aydan sonra baslarsa kapali ay etkilenmez; geri donus eski ayarin etkiledigi aylari acar', '');
  app.setAppData({ ...veri(null), bookings: liste, closedPeriods: [] });
  const p = app.revenueMethodPreviewRows(NIGHTLY, CHECKOUT, '2026-12-18');
  check(p.rows.length === 12 && p.rows[11].month === '2026-12' && yakin(p.allTimeOld, p.allTimeNew)
    && p.rows.every(r => yakin(r.diff, r.next - r.old)),
    'D4. Onizleme: son 12 ay, fark = yeni − eski, tum zamanlarin toplami esit', JSON.stringify({ n: p.rows.length, a: p.allTimeOld, b: p.allTimeNew }));

  // --- E. Goc (phase139) kaynak denetimi ------------------------------------
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_phase139_revenue_recognition.sql'), 'utf8');
  const manifest = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_manifest.txt'), 'utf8');
  check(/migration_phase139_revenue_recognition\.sql [0-9a-f]{64}/.test(manifest), 'E1. Goc manifestte', '');
  check(/REVOKE ALL ON FUNCTION public\.fn_revenue_recognition_date\(UUID, DATE, DATE\) FROM anon/.test(sql)
    && /REVOKE ALL ON FUNCTION public\.fn_booking_report_last_day\(UUID, DATE\) FROM anon/.test(sql)
    && /REVOKE ALL ON FUNCTION public\.guard_revenue_recognition_setting\(\) FROM anon/.test(sql),
    'E2. Yeni fonksiyonlarda anon yetkisi geri alinir', '');
  check(/VALUES \(139, 'phase139_revenue_recognition'\)/.test(sql) && /PHASE139_REQUIRES_PHASE129/.test(sql),
    'E3. Goc kendini schema_migrations\'a yazar ve phase129\'u ister', '');
  check(/''schemaVersion'',7/.test(sql) && /PHASE139_REPORT_BODY_CHANGED/.test(sql) && /PHASE139_PREVIOUS_PATCH_LOST/.test(sql),
    'E4. Kapanis govdesi yerinde yamalanir (desen yoksa durur, phase109/129 yamalari korunur)', '');
  check(/REVENUE_RECOGNITION_CLOSED_PERIOD/.test(sql) && /IS DISTINCT FROM 'owner'/.test(sql),
    'E5. Ayar tetikleyicisi: yalniz sahip, kapali ayi degistiren yontem reddedilir', '');
  check(/WHEN s\.value ->> 'method' = 'CHECKOUT'\s+AND \(NULLIF\(s\.value ->> 'from', ''\) IS NULL OR p_night >= \(s\.value ->> 'from'\)::date\)\s+THEN p_check_out/.test(sql),
    'E6. Sunucu tanima kurali istemciyle ayni (from oncesi gece kendisi, sonrasi cikis gunu)', '');

  // --- F. Arayuz ------------------------------------------------------------
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const kod = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  check(/data-settings-target="revenue-method"/.test(html) && /data-settings-section="revenue-method"/.test(html) && /id="revenueMethodBody"/.test(html),
    'F1. Ayarlar → Finans → Ciro yontemi bolumu var', '');
  const ekran = fs.readFileSync(path.join(__dirname, 'revenue_method_ui.js'), 'utf8');
  check(/Baştan itibaren/.test(ekran) && /Belli bir aydan itibaren/.test(ekran) && /Gece bazında \(aylık\)/.test(ekran) && /Çıkış tarihine göre \(fatura\)/.test(ekran),
    'F2. Iki yontem ve iki baslangic secenegi ekranda', '');
  check(/rpc\('reopen_monthly_period_atomic'/.test(ekran.slice(ekran.indexOf('async function saveRevenueMethod'))) && /phase139\) henüz uygulanmadı/.test(ekran),
    'F3. Kaydetme kapali aylari yeniden acar ve goc yoksa kaydetmez', '');
  check(!/revenue_method_ui\.js/.test(html) && /REVENUE_METHOD_UI_URL = 'core\/revenue_method_ui\.js\?v=[0-9a-f]{8}'/.test(kod),
    'F5. Ekran acilista yuklenmez, bolum acilinca istenir (acilis JS butcesi)', '');
  const kapat = kod.slice(kod.indexOf('async function closeMonthlyPeriod'), kod.indexOf('async function closeMonthlyPeriod') + 1200);
  check(/recognition: revenueRecognitionSetting\(\)/.test(kapat), 'F4. Ay kapanisi istemci hesabina yontemi verir (client_matches_server)', '');

  console.log('\n=============================================================================');
  console.log(`TEST SUMMARY: ${passed} / ${passed + failed} TESTS PASSED (${failed} FAILED)`);
  console.log('=============================================================================');
  if (failed > 0) process.exit(1);
}

run();
