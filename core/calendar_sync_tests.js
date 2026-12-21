'use strict';
// Takvim esitleme (kullanici 21.12.2026, phase143): saf modul + okuyucu worker.
const CS = require('./calendar_sync.js');
const I = require('./ical_booking_import.js');
const E = require('./finance_import_engine.js');
const W = require('./calendar_feed_worker.js');
const fs = require('fs');
const path = require('path');

let passed = 0; let failed = 0;
function check(cond, name, detail) {
  if (cond) { passed++; console.log(`[PASS] ${name}`); } else { failed++; console.error(`[FAIL] ${name}${detail ? ' — ' + detail : ''}`); }
}

const GOOD = 'https://calendar.google.com/calendar/ical/abc123%40group.calendar.google.com/private-0f9e8d7c6b5a/basic.ics';

(async () => {
try {
  // --- Adres ---
  check(CS.isFeedUrl(GOOD), 'U1. Google gizli iCal adresi kabul edilir');
  check(CS.isFeedUrl('webcal://calendar.google.com/calendar/ical/x%40gmail.com/public/basic.ics'), 'U2. webcal:// ve herkese acik adres https olarak kabul edilir');
  check(!CS.isFeedUrl('https://evil.example.com/calendar/ical/x/private-1/basic.ics')
    && !CS.isFeedUrl('https://calendar.google.com.evil.com/calendar/ical/x/private-1/basic.ics')
    && !CS.isFeedUrl('https://calendar.google.com/calendar/embed?src=x')
    && !CS.isFeedUrl(GOOD + '?x=1') && !CS.isFeedUrl(''),
    'U3. Google disi, benzer alan adli, gomme ve ekli adres reddedilir');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_phase143_calendar_feeds.sql'), 'utf8');
  check(sql.includes(CS.FEED_URL_RE.source.replace(/\\\//g, '/')), 'U4. Istemci deseni phase143 CHECK deseniyle ayni', CS.FEED_URL_RE.source);
  const masked = CS.maskFeedUrl(GOOD);
  check(!masked.includes('private-0f9e8d7c6b5a') && /gizli adres/.test(masked), 'U5. Ekranda gizli anahtar gosterilmez', masked);

  // --- Baslangic tarihi ---
  const ev = (uid, a, b, summary, desc) => ['BEGIN:VEVENT', `UID:${uid}`, `DTSTART;VALUE=DATE:${a}`, `DTEND;VALUE=DATE:${b}`, `SUMMARY:${summary}`, `DESCRIPTION:${desc}`, 'END:VEVENT'];
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Villa Seyir',
    ...ev('k1@google.com', '20261128', '20261204', 'Kasım Misafir - Airbnb', 'Brüt: 50.000'),
    ...ev('d1@google.com', '20261201', '20261204', 'Aralık Bir - Direkt', 'Brüt: 30.000\\n10.000 alındı nakit'),
    ...ev('d2@google.com', '20261220', '20261223', 'Aralık İki - Direkt', 'Brüt: 24.000'),
    ...ev('d3@google.com', '20261226', '20261228', 'Tutarsız Kişi', 'not yok'),
    'END:VCALENDAR'].join('\r\n');
  const property = { id: 'p-seyir', key: 'SEYIR', slug: 'SEYIR', name: 'Villa Seyir' };
  const channels = [{ code: 'Airbnb', displayName: 'Airbnb' }, { code: 'Direct', displayName: 'Direkt' }];
  const feed = { id: 'f1', property_id: 'p-seyir', import_from: '2026-12-01', ics_text: ics, last_status: 'OK', is_active: true, auto_import: true, dismissed_reviews: [] };
  const src = CS.feedSource(feed, property, I, { channels, properties: [property] });
  const ins = src.rows.map(r => r['Giriş Tarihi']);
  check(!ins.includes('2026-11-28') && ins.includes('2026-12-01') && ins.length === 3,
    'S1. Baslangictan once girisi olan (28.11 → 04.12 dahil) alinmaz; baslangic gunu alinir', JSON.stringify(ins));
  check(src.codes.size === 4 && src.codes.has(I.bookingCodeFor('k1@google.com')), 'S2. Silinme denetimi icin takvimdeki TUM etkinliklerin kodu tutulur');
  check(src.rows.every(r => r.__ical.feedId === 'f1') && src.rows.every(r => r.Villa === 'Villa Seyir'), 'S3. Satir takvime ve mulke baglanir');
  const noFrom = CS.feedSource(Object.assign({}, feed, { import_from: null }), property, I, { channels, properties: [property] });
  check(noFrom.rows.length === 0, 'S4. Baslangic tarihi yoksa hicbir etkinlik alinmaz (tarih uydurulmaz)');
  check(CS.readableFeeds([feed, Object.assign({}, feed, { id: 'f2', last_status: 'ERROR' }), Object.assign({}, feed, { id: 'f3', ics_text: null }), Object.assign({}, feed, { id: 'f4', is_active: false })]).map(f => f.id).join() === 'f1',
    'S5. Okunamayan, bos ve kapali takvim kullanilmaz');

  // --- Kontrol et listesi ---
  const merged = I.mergeSources([src], 'Takvim');
  const existing = [
    // d2 daha once takvimden yazildi, sonra takvimde tarihi degisti -> CHANGED (kod eslesmesi)
    { id: 'b-d2', propertyId: 'p-seyir', checkIn: '2026-12-19', checkOut: '2026-12-22', status: 'CONFIRMED', guest: 'Aralık İki', gross: 24000, code: I.bookingCodeFor('d2@google.com') },
    // takvimden silinmis etkinligin rezervasyonu -> REMOVED
    { id: 'b-gone', propertyId: 'p-seyir', checkIn: '2026-12-10', checkOut: '2026-12-12', status: 'CONFIRMED', guest: 'Silinen', gross: 9000, code: I.bookingCodeFor('gone@google.com') },
    // baslangictan once: listelenmez
    { id: 'b-old', propertyId: 'p-seyir', checkIn: '2026-11-10', checkOut: '2026-11-12', status: 'CONFIRMED', guest: 'Eski', gross: 9000, code: I.bookingCodeFor('old@google.com') },
    // iptal: listelenmez
    { id: 'b-cx', propertyId: 'p-seyir', checkIn: '2026-12-14', checkOut: '2026-12-15', status: 'CANCELLED', guest: 'İptal', gross: 9000, code: I.bookingCodeFor('cx@google.com') },
    // elle girilmis (TAKVIM- kodu yok): takvimde olmasa da listelenmez
    { id: 'b-hand', propertyId: 'p-seyir', checkIn: '2026-12-16', checkOut: '2026-12-17', status: 'CONFIRMED', guest: 'Elle', gross: 9000, code: 'R-1' }
  ];
  const result = E.validateBookingRows(merged.rows, E.autoDetectColumnMap(merged.headers, 'BOOKINGS'), {
    paxOptional: true, properties: [property], existingBookings: existing, channels, today: '2026-12-21'
  });
  I.groupImport(result, merged, { properties: [property], existingBookings: existing });
  const rowsByNum = new Map(merged.rows.map((r, i) => [i + 2, r]));
  const fsrc = [{ feed, property, codes: src.codes, importFrom: src.importFrom }];
  const review = CS.reviewItems({ groups: result.icalGroups, rowsByNum, feedSources: fsrc, bookings: existing });
  const kinds = review.map(r => `${r.kind}:${r.bookingId || r.guest}`).sort();
  check(result.icalGroups.NEW.length === 1 && result.icalGroups.NEW[0].guest === 'Aralık Bir', 'R1. Yalniz yeni ve temiz etkinlik eklenir', JSON.stringify(result.icalGroups.NEW.map(x => x.guest)));
  check(kinds.includes('CHANGED:b-d2'), 'R2. Takvimde tarihi degisen rezervasyon "degismis" olarak, kaydin kimligiyle listelenir', JSON.stringify(kinds));
  check(kinds.includes('REMOVED:b-gone'), 'R3. Takvimden silinen takvim rezervasyonu listelenir', JSON.stringify(kinds));
  check(kinds.some(k => k.startsWith('UNCLEAR:')), 'R4. Eklenemeyen (tutarsiz) etkinlik listelenir');
  check(!kinds.some(k => /b-old|b-cx|b-hand/.test(k)), 'R5. Baslangictan onceki, iptal ve elle girilmis kayit "silinmis" sayilmaz', JSON.stringify(kinds));
  const dismissedFeed = Object.assign({}, feed, { dismissed_reviews: [review.find(r => r.kind === 'REMOVED').key] });
  const review2 = CS.reviewItems({ groups: result.icalGroups, rowsByNum, feedSources: [{ feed: dismissedFeed, property, codes: src.codes, importFrom: src.importFrom }], bookings: existing });
  check(review2.length === review.length - 1 && !review2.some(r => r.kind === 'REMOVED'), 'R6. Yoksayilan kayit bir daha listelenmez');
  const emptyReview = CS.reviewItems({ groups: {}, rowsByNum: new Map(), feedSources: [{ feed, property, codes: new Set(), importFrom: '2026-12-01' }], bookings: existing });
  check(emptyReview.length === 0, 'R7. Bos okunan takvimde "hepsi silindi" denmez');
  const movedKey = CS.reviewKey({ kind: 'CHANGED', code: 'X', checkIn: '2026-12-01', checkOut: '2026-12-03', gross: 1 });
  check(movedKey !== CS.reviewKey({ kind: 'CHANGED', code: 'X', checkIn: '2026-12-02', checkOut: '2026-12-03', gross: 1 }),
    'R8. Yoksayilan degisiklik yeniden degisirse yeniden listelenir (anahtar tarihleri tasir)');

  // --- Durum ---
  const now = Date.parse('2026-12-21T10:00:00Z');
  check(CS.feedStatus({ last_fetched_at: '2026-12-21T09:55:00Z', last_status: 'OK' }, now).level === 'ok'
    && CS.feedStatus({ last_fetched_at: '2026-12-21T06:00:00Z', last_status: 'OK' }, now).level === 'stale'
    && CS.feedStatus({ last_fetched_at: '2026-12-21T09:55:00Z', last_status: 'ERROR', last_error: 'x' }, now).level === 'error'
    && CS.feedStatus({}, now).level === 'wait', 'D1. Okuma durumu: tamam, gecikmis, hata, bekliyor');

  // --- Worker ---
  function fakeClient(feeds) {
    const updates = [];
    return {
      updates,
      from() {
        return {
          select() { return this; }, eq() { return this; }, order() { return this; },
          limit() { return Promise.resolve({ data: feeds, error: null }); },
          update(patch) { return { eq: (col, id) => { updates.push({ id, patch }); return Promise.resolve({ error: null }); } }; }
        };
      }
    };
  }
  const fetchCalls = [];
  const fakeFetch = async (url) => {
    fetchCalls.push(url);
    if (url.includes('private-404')) return { ok: false, status: 404, url, text: async () => '' };
    if (url.includes('private-redir')) return { ok: true, status: 200, url: 'https://evil.example.com/x', text: async () => ics };
    if (url.includes('private-html')) return { ok: true, status: 200, url, text: async () => '<html>login</html>' };
    return { ok: true, status: 200, url, text: async () => ics };
  };
  const base = 'https://calendar.google.com/calendar/ical/a%40group.calendar.google.com/';
  const feeds = [
    { id: 'w1', feed_url: base + 'private-aaa/basic.ics', ics_hash: null },
    { id: 'w2', feed_url: base + 'private-bbb/basic.ics', ics_hash: W.sha256(ics) },
    { id: 'w3', feed_url: base + 'private-404/basic.ics', ics_hash: null },
    { id: 'w4', feed_url: base + 'private-redir/basic.ics', ics_hash: null },
    { id: 'w5', feed_url: base + 'private-html/basic.ics', ics_hash: null },
    { id: 'w6', feed_url: 'http://169.254.169.254/latest/meta-data', ics_hash: null }
  ];
  const client = fakeClient(feeds);
  const sum = await W.syncCalendarFeeds(client, { fetchImpl: fakeFetch, now: () => new Date('2026-12-21T10:00:00Z') });
  const up = id => client.updates.find(u => u.id === id).patch;
  check(sum.checked === 6 && sum.changed === 1 && sum.unchanged === 1 && sum.failed === 4, 'W1. Ozet: 6 takvim, 1 degisti, 1 ayni, 4 hata', JSON.stringify(sum));
  check(up('w1').ics_text === ics && up('w1').last_status === 'OK' && up('w1').ics_hash === W.sha256(ics), 'W2. Degisen takvimin metni ve ozeti yazilir');
  check(!('ics_text' in up('w2')) && up('w2').last_status === 'OK' && up('w2').last_fetched_at, 'W3. Degismeyen takvimde metin yeniden yazilmaz, okuma zamani yazilir');
  check(up('w3').last_status === 'ERROR' && /404/.test(up('w3').last_error) && !('ics_text' in up('w3')), 'W4. 404 anlasilir bir hata olarak yazilir, eski metin korunur', up('w3').last_error);
  check(up('w4').last_status === 'ERROR' && up('w5').last_status === 'ERROR', 'W5. Baska sunucuya yonlendirme ve takvim olmayan yanit reddedilir');
  check(up('w6').last_status === 'ERROR' && !fetchCalls.some(u => u.includes('169.254')), 'W6. Google disi adrese hic istek atilmaz');
  check(!client.updates.some(u => /private-[a-z0-9]+/.test(String(u.patch.last_error || ''))), 'W7. Hata metninde gizli adres yazmaz');

  // --- Kaynak sozlesmesi ---
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  check(/applyImportedData\(\{ data: analysis\.parsed, auto: true \}\)/.test(app), 'K1. Otomatik eklemenin tek yazma yolu bugunku ice aktarma (applyImportedData)');
  check(!/from\('bookings'\)\.insert/.test(app.slice(app.indexOf('TAKVIM ESITLEME (phase143'), app.indexOf('// Replaced with enhanced modal'))),
    'K2. Esitleme blogunda ikinci bir rezervasyon yazma yolu yok');
  const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'calendar-sync.yml'), 'utf8');
  check(/npm run calendar:sync/.test(wf) && /schedule:/.test(wf), 'K3. Worker zamanli is olarak calisir');
} catch (e) {
  failed++;
  console.error('[FAIL] beklenmeyen hata', e && e.stack ? e.stack : e);
} finally {
  console.log(`\ncalendar_sync_tests: ${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}
})();
