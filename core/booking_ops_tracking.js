'use strict';
/**
 * LEXBNB — REZERVASYON TAKIBI (hesap motoru, PR 1: salt okunur)
 *
 * Mevcut rezervasyonlarin operasyon durumunu VAR OLAN kayitlardan turetir.
 * Yeni kayit yazmaz, hicbir defteri degistirmez; finans hesabina dokunmaz.
 *
 *   Temizlik  -> cleaning_tasks + cleaning_task_executions (iki imza, phase45/55)
 *   Fatura    -> booking_invoice_status (phase131)
 *   Saatler   -> property_guest_settings.check_in_time / check_out_time,
 *                yoksa sistem varsayilani 14:00 / 12:00 ("varsayilan" etiketiyle)
 *   Ev hazir, degerlendirme talebi, misafir degerlendirmesi, ozel istekler:
 *                PR 2'de (phase145) gelir; burada kayit yok = "—" (bilinmiyor).
 *
 * Giris oncesi temizlik: rezervasyona bagli temizlik gorevi o misafirin
 * CIKISINDAN sonraki temizliktir (task_date = cikis gunu). Evi BU misafire
 * hazirlayan temizlik ise ayni mulkte onceki konaklamanin cikisindan bu
 * girise kadar olan temizliktir; burada o eslenir (arrivalCleaning). Bagli
 * gorev ayrica departureCleaning olarak tasinir.
 *
 * Kayit yok = yapildi DEGILDIR (spec 18). Takip baslangicindan once cikis
 * yapmis rezervasyon "Takip oncesi"dir: ne tamamlandi ne bekliyor sayilir.
 * PR 1'de baslangic tarihi kayitli degildir; bugun kabul edilir.
 *
 * Saat dilimi tek yerden: nowParts(tarih, saatDilimi). Isletme saat dilimi
 * ayari geldiginde yalniz cagiran bu argumani degistirir.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BookingOpsTracking = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  const DEFAULT_TIMES = Object.freeze({ checkIn: '14:00', checkOut: '12:00' });
  const DEFAULT_TIMEZONE = 'Europe/Istanbul';
  // Giris oncesi temizlik bu kadar gun kala "bekliyor" olur; daha uzak giris
  // icin "zamani gelmedi" (gecikmis ya da bekleyen gibi gosterilmez).
  const CLEANING_LEAD_DAYS = 2;
  // Onceki konaklama yoksa giris hazirligi icin geriye bakilan en uzun sure (gun).
  // Daha eski "yapildi" kaydi bugunku girisin hazirligi sayilmaz.
  const ARRIVAL_LOOKBACK_DAYS = 14;

  const QUICK_FILTERS = Object.freeze([
    { key: 'all', label: 'Tümü' },
    { key: 'arrivals', label: 'Bugün giriş' },
    { key: 'departures', label: 'Bugün çıkış' },
    { key: 'staying', label: 'Konaklayanlar' },
    { key: 'upcoming', label: 'Yaklaşanlar' },
    { key: 'past', label: 'Geçmiş' },
    { key: 'pending', label: 'İşlem bekleyenler' }
  ]);

  const SORTS = Object.freeze([
    { key: 'priority', label: 'Önceliğe göre' },
    { key: 'checkIn', label: 'Giriş tarihine göre' },
    { key: 'checkOut', label: 'Çıkış tarihine göre' },
    { key: 'villa', label: 'Villa adına göre' }
  ]);

  const STAGE_LABELS = Object.freeze({
    PRE: 'Giriş öncesi', STAY: 'Konaklama', POST: 'Çıkış sonrası', DONE: 'Tamamlandı', UNTRACKED: 'Takip öncesi'
  });

  // ---- tarih / saat -------------------------------------------------------
  const DAY = 86400000;
  function dayNum(iso) {
    const t = Date.parse(String(iso || '').slice(0, 10) + 'T00:00:00Z');
    return isFinite(t) ? Math.round(t / DAY) : null;
  }
  function addDays(iso, n) {
    const t = dayNum(iso);
    return t == null ? null : new Date((t + n) * DAY).toISOString().slice(0, 10);
  }
  function daysBetween(a, b) {
    const x = dayNum(a), y = dayNum(b);
    return x == null || y == null ? null : y - x;
  }
  /** '14:00', '14.00', '14:00:00', '9:5' -> '14:00' / '09:05'; gecersiz -> null */
  function normalizeTime(value) {
    const m = String(value == null ? '' : value).trim().match(/^(\d{1,2})[:.](\d{1,2})(?::\d{1,2})?$/);
    if (!m) return null;
    const h = Number(m[1]), mi = Number(m[2]);
    if (h > 23 || mi > 59) return null;
    return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
  }
  /** Isletme saat dilimine gore { date: 'YYYY-MM-DD', time: 'HH:MM' }. */
  function nowParts(date, timeZone) {
    const d = date instanceof Date ? date : new Date();
    const tz = timeZone || DEFAULT_TIMEZONE;
    let parts;
    try {
      parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }).formatToParts(d);
    } catch (_) {
      parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: DEFAULT_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }).formatToParts(d);
    }
    const p = parts.reduce((acc, x) => { acc[x.type] = x.value; return acc; }, {});
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` };
  }
  /** (tarih, saat) cifti simdiye gore gecti mi? */
  function reached(date, time, now) {
    if (!date) return false;
    if (date < now.date) return true;
    if (date > now.date) return false;
    return (time || '00:00') <= now.time;
  }

  // ---- arama ---------------------------------------------------------------
  function fold(text) {
    return String(text == null ? '' : text)
      .replace(/İ/g, 'i').replace(/I/g, 'ı')
      .toLocaleLowerCase('tr')
      .replace(/ı/g, 'i')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  // ---- temizlik ------------------------------------------------------------
  /** Temizlik gorevinin bu ekrandaki durumu (iki imza korunur). */
  function cleaningState(task) {
    if (!task) return 'NONE';
    if (task.status === 'DONE') return 'DONE';
    if (task.status === 'SKIPPED') return 'SKIPPED';
    if (task.workflowState === 'AWAITING_INSPECTION') return 'AWAITING_APPROVAL';
    return 'PLANNED';
  }

  function propertyKeyOf(b) { return String(b.propertyId || b.villa || ''); }

  // ---- satirlar --------------------------------------------------------------
  /**
   * @param {object} input
   *   bookings       uygulamadaki rezervasyonlar (mapBookingFromDb)
   *   cleaningTasks  attachExecutions'tan gecmis gorevler (workflowState dahil)
   *   invoiceRows    booking_invoice_status satirlari
   *   properties     [{ key, id, name }]
   *   accessTimes    { [propertyId]: { checkIn, checkOut } } (okunamadiysa null)
   *   now            { date, time } (nowParts)
   *   trackingStart  'YYYY-MM-DD' | null (null = bugun)
   *   isBulkSummary  fn(booking) -> bool
   *   channelName    fn(code) -> string
   */
  function buildRows(input) {
    const o = input || {};
    const now = o.now || nowParts();
    const trackingStart = o.trackingStart || now.date;
    const isBulk = typeof o.isBulkSummary === 'function' ? o.isBulkSummary : () => false;
    const channelName = typeof o.channelName === 'function' ? o.channelName : (c => String(c || '') || 'Kanal belirtilmedi');
    const props = Array.isArray(o.properties) ? o.properties : [];
    const access = o.accessTimes || {};
    const propOf = (b) => props.find(p => (b.propertyId && p.id === b.propertyId) || (b.villa && p.key === b.villa)) || null;

    const active = (o.bookings || []).filter(b => b && b.checkIn && b.checkOut
      && String(b.status || '').toUpperCase() !== 'CANCELLED' && !isBulk(b));

    const activeIds = new Set(active.map(b => String(b.id)));
    const isCheckedOut = (x) => String(x.status || '').toUpperCase() === 'CHECKED_OUT';

    // Mulk bazinda giris sirasina gore: onceki konaklama ve ayni gun devir.
    const byProperty = {};
    active.forEach(b => { (byProperty[propertyKeyOf(b)] = byProperty[propertyKeyOf(b)] || []).push(b); });
    Object.values(byProperty).forEach(list => list.sort((a, b) => (a.checkIn < b.checkIn ? -1 : a.checkIn > b.checkIn ? 1 : 0)));

    const tasksByProperty = {};
    (o.cleaningTasks || []).forEach(t => {
      if (!t || !t.date) return;
      const keys = [t.propertyId, t.villa].filter(Boolean).map(String);
      keys.forEach(k => { (tasksByProperty[k] = tasksByProperty[k] || []).push(t); });
    });
    const invoiceByBooking = {};
    (o.invoiceRows || []).forEach(r => { if (r && r.booking_id) invoiceByBooking[String(r.booking_id)] = r; });

    return active.map(b => {
      const key = propertyKeyOf(b);
      const list = byProperty[key] || [];
      const idx = list.indexOf(b);
      const prev = idx > 0 ? list[idx - 1] : null;
      const prop = propOf(b);
      const pid = (prop && prop.id) || b.propertyId || null;
      const times = (pid && access[pid]) || {};
      const inTime = normalizeTime(times.checkIn);
      const outTime = normalizeTime(times.checkOut);
      const checkInTime = inTime || DEFAULT_TIMES.checkIn;
      const checkOutTime = outTime || DEFAULT_TIMES.checkOut;

      // Giris oncesi temizlik: onceki cikistan bu girise kadar, yapilmadi (SKIPPED) haric en yenisi.
      //  - alt sinir: onceki cikis (erken cikista one alinmis bagli gorev gunu, L-280);
      //    onceki konaklama yoksa ARRIVAL_LOOKBACK_DAYS. Onceki konaklamaya bagli gorev de
      //    bu sinira uyar: tarih degisince yapilmis gorev tasinmaz, eski tarihte kalir;
      //  - baska bir etkin konaklamaya bagli gorev aday DEGIL: gorev yazilamadiysa
      //    (satis rolu) eski tarihte kalmis olabilir;
      //  - iptal / bilinmeyen rezervasyona bagli gorev yalniz gercekten yapildiysa sayilir.
      const prevEarly = prev && isCheckedOut(prev);
      const prevLinked = prev ? (o.cleaningTasks || []).find(t => t && t.bookingId === prev.id && t.status !== 'SKIPPED') : null;
      let lower = prev ? prev.checkOut : addDays(b.checkIn, -ARRIVAL_LOOKBACK_DAYS);
      if (prevEarly && prevLinked && prevLinked.date < lower && prevLinked.date >= prev.checkIn) lower = prevLinked.date;
      const candidates = [];
      const seen = new Set();
      [pid, b.villa, b.propertyId].filter(Boolean).map(String).forEach(k => (tasksByProperty[k] || []).forEach(t => {
        const tid = t.id || t.dbId || t;
        if (seen.has(tid)) return;
        seen.add(tid);
        if (t.date > b.checkIn) return;
        if (t.bookingId && t.bookingId === b.id) return;
        if (t.status === 'SKIPPED') return;
        if (lower && t.date < lower) return;
        if (t.bookingId && prev && t.bookingId === prev.id) { candidates.push(t); return; }
        if (t.bookingId) {
          if (activeIds.has(String(t.bookingId))) return;
          if (t.status !== 'DONE') return;
        }
        candidates.push(t);
      }));
      candidates.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0));
      const arrivalTask = candidates[0] || null;
      const departureTask = (o.cleaningTasks || []).find(t => t && t.bookingId && t.bookingId === b.id) || null;

      const arrived = reached(b.checkIn, checkInTime, now);
      const left = reached(b.checkOut, checkOutTime, now);
      // Gercek durum planlanan saatten once gelir: "Cikis yapti" (erken cikis) ve
      // "Giris yapti" isaretleri, giris gunu geldiyse asamayi belirler.
      const st = String(b.status || '').toUpperCase();
      const started = now.date >= b.checkIn;
      let stage;
      if (st === 'CHECKED_OUT' && started) stage = 'POST';
      else if (st === 'CHECKED_IN' && started && !left) stage = 'STAY';
      else stage = !arrived ? 'PRE' : (!left ? 'STAY' : 'POST');
      const leftEarly = st === 'CHECKED_OUT' && started && now.date < b.checkOut;
      const tracked = b.checkOut >= trackingStart;

      // Temizlik (giris oncesi): giris olduktan sonra bekleyen sayilmaz.
      const cState = cleaningState(arrivalTask);
      const prevOut = prev ? (prevEarly || reached(prev.checkOut, checkOutTime, now)) : true;
      const leadDays = daysBetween(now.date, b.checkIn);
      let cleaning;
      if (cState === 'DONE') cleaning = 'DONE';
      else if (!tracked) cleaning = 'UNTRACKED';
      // Gerceklesmis durum zamanlamadan once gelir: temizlikci imzaladiysa onay bekler.
      else if (cState === 'AWAITING_APPROVAL') cleaning = 'AWAITING_APPROVAL';
      else if (stage !== 'PRE') cleaning = cState === 'NONE' ? 'NONE' : cState;
      else if (!prevOut || (leadDays != null && leadDays > CLEANING_LEAD_DAYS)) cleaning = 'NOT_YET';
      else cleaning = cState === 'NONE' ? 'MISSING' : cState;

      // Fatura: kesildiyse her zaman tamam; degilse cikistan sonra bekler.
      const inv = invoiceByBooking[String(b.id)] || null;
      let invoice;
      if (inv && inv.status === 'ISSUED') invoice = 'DONE';
      else if (!tracked) invoice = 'UNTRACKED';
      // Fatura tablosu okunamadiysa "kesilmedi" denmez: bilinmiyor.
      else if (o.invoiceKnown === false) invoice = 'UNKNOWN';
      else if (stage !== 'POST') invoice = 'NOT_YET';
      else invoice = 'PENDING';

      const pending = [];
      if (['PLANNED', 'AWAITING_APPROVAL', 'MISSING'].includes(cleaning) && stage === 'PRE') pending.push('cleaning');
      if (invoice === 'PENDING') pending.push('invoice');

      const turnoverToday = list.some(x => x !== b && x.checkOut === b.checkIn && b.checkIn === now.date)
        || list.some(x => x !== b && x.checkIn === b.checkOut && b.checkOut === now.date);

      return {
        id: b.id,
        booking: b,
        code: b.bookingCode || b.code || '',
        propertyId: pid,
        villaKey: (prop && prop.key) || b.villa || '',
        villaName: (prop && prop.name) || b.villaName || b.villa || 'Mülk belirtilmedi',
        guest: b.guest || '',
        phone: b.phone || '',
        channel: b.channel || '',
        channelName: channelName(b.channel),
        createdAt: b.createdAt || null,
        checkIn: b.checkIn,
        checkOut: b.checkOut,
        checkInTime,
        checkOutTime,
        timeSource: { checkIn: inTime ? 'property' : 'default', checkOut: outTime ? 'property' : 'default' },
        nights: Math.max(0, daysBetween(b.checkIn, b.checkOut) || 0),
        pax: Number(b.pax) > 0 ? Number(b.pax) : null,
        status: b.status || null,
        stage: tracked ? stage : 'UNTRACKED',
        tracked,
        arrivalToday: b.checkIn === now.date,
        departureToday: b.checkOut === now.date,
        leftEarly,
        turnoverToday,
        cleaning,
        cleaningTask: arrivalTask,
        departureCleaning: departureTask ? cleaningState(departureTask) : 'NONE',
        departureCleaningTask: departureTask,
        invoice,
        invoiceRow: inv,
        // PR 2 (phase145): kayit yok -> bilinmiyor; tamamlandi sayilmaz.
        ready: tracked ? 'UNKNOWN' : 'UNTRACKED',
        reviewRequest: tracked ? 'UNKNOWN' : 'UNTRACKED',
        guestRating: null,
        requests: null,
        pending
      };
    });
  }

  // ---- filtre ----------------------------------------------------------------
  function matchesQuick(row, quick, today) {
    switch (quick) {
      case 'arrivals': return row.checkIn === today;
      case 'departures': return row.checkOut === today;
      // Konaklayan: geceleri suren misafir (bugun giren/cikan ayri filtrede).
      case 'staying': return row.checkIn < today && row.checkOut > today && row.stage !== 'POST';
      case 'upcoming': return row.checkIn > today;
      case 'past': return row.checkOut < today || !!row.leftEarly;
      case 'pending': return row.tracked && row.pending.length > 0;
      default: return true;
    }
  }

  /**
   * filters: { quick, search, propertyId, channel, from, to, cleaning, invoice }
   *   cleaning: '' | 'pending' | 'done'   invoice: '' | 'pending' | 'done'
   */
  function filterRows(rows, filters, today) {
    const f = filters || {};
    const q = fold(f.search);
    return (rows || []).filter(r => {
      if (!matchesQuick(r, f.quick || 'all', today)) return false;
      if (f.propertyId && r.propertyId !== f.propertyId && r.villaKey !== f.propertyId) return false;
      if (f.channel && String(r.channel).toUpperCase() !== String(f.channel).toUpperCase()) return false;
      if (f.from && r.checkOut < f.from) return false;
      if (f.to && r.checkIn > f.to) return false;
      if (f.cleaning === 'pending' && !r.pending.includes('cleaning')) return false;
      if (f.cleaning === 'done' && r.cleaning !== 'DONE') return false;
      if (f.invoice === 'pending' && r.invoice !== 'PENDING') return false;
      if (f.invoice === 'done' && r.invoice !== 'DONE') return false;
      if (q && ![r.guest, r.code, r.villaName].some(v => fold(v).includes(q))) return false;
      return true;
    });
  }

  function quickCounts(rows, today) {
    const out = {};
    QUICK_FILTERS.forEach(x => { out[x.key] = (rows || []).filter(r => matchesQuick(r, x.key, today)).length; });
    return out;
  }

  // ---- siralama ----------------------------------------------------------------
  /** Spec 15: operasyon onceligi grubu (1 = en acil). */
  function priorityGroup(row, today) {
    const ready = row.ready === 'DONE';
    if (row.arrivalToday && !ready) return 1;
    if (row.turnoverToday) return 2;
    if (row.arrivalToday) return 3;
    if (row.departureToday) return 4;
    if (row.checkIn < today && row.checkOut > today && row.stage !== 'POST') return 5;
    if (row.checkIn > today) return 6;
    if (row.tracked && row.pending.length) return 7;
    return 8;
  }

  function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

  function sortRows(rows, mode, today) {
    const list = (rows || []).slice();
    const villa = (a, b) => a.villaName.localeCompare(b.villaName, 'tr');
    if (mode === 'checkIn') return list.sort((a, b) => cmp(a.checkIn, b.checkIn) || villa(a, b));
    if (mode === 'checkOut') return list.sort((a, b) => cmp(a.checkOut, b.checkOut) || villa(a, b));
    if (mode === 'villa') return list.sort((a, b) => villa(a, b) || cmp(a.checkIn, b.checkIn));
    return list.sort((a, b) => {
      const ga = priorityGroup(a, today), gb = priorityGroup(b, today);
      if (ga !== gb) return ga - gb;
      // Gecmiste en yeni cikis once; digerlerinde en yakin tarih once.
      if (ga >= 7) return cmp(b.checkOut, a.checkOut) || villa(a, b);
      if (ga === 4) return cmp(a.checkOutTime, b.checkOutTime) || villa(a, b);
      if (ga <= 3) return cmp(a.checkInTime, b.checkInTime) || villa(a, b);
      return cmp(a.checkIn, b.checkIn) || villa(a, b);
    });
  }

  return {
    DEFAULT_TIMES, DEFAULT_TIMEZONE, CLEANING_LEAD_DAYS, ARRIVAL_LOOKBACK_DAYS, QUICK_FILTERS, SORTS, STAGE_LABELS,
    normalizeTime, nowParts, reached, fold, cleaningState,
    buildRows, filterRows, quickCounts, priorityGroup, sortRows, matchesQuick
  };
}));
