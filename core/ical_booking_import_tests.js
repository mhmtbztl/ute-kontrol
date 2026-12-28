'use strict';
// Takvimden aktarim (kullanici 18.12.2026): .ics -> rezervasyon defteri satirlari.
const I = require('./ical_booking_import.js');
const E = require('./finance_import_engine.js');
const fs = require('fs');
const path = require('path');
let passed = 0; let failed = 0;
function check(cond, name, detail) {
  if (cond) { passed++; console.log(`[PASS] ${name}`); } else { failed++; console.error(`[FAIL] ${name}${detail ? ' — ' + detail : ''}`); }
}

const ics = [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Şirin',
  'BEGIN:VTIMEZONE', 'TZID:Europe/Istanbul', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'END:STANDARD', 'END:VTIMEZONE',
  'BEGIN:VEVENT', 'UID:a1@google.com', 'DTSTART;VALUE=DATE:20261228', 'DTEND;VALUE=DATE:20270103',
  'SUMMARY:Ayşe Yılmaz - Airbnb', 'DESCRIPTION:Brüt: 60.000 TL Net: 51.000\\nGiriş 15:00', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a2@google.com', 'DTSTART:20270110T110000Z', 'DTEND:20270112T080000Z',
  'SUMMARY:Mehmet Ö', 'DESCRIPTION:Brüt: 20.000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a3@google.com', 'DTSTART;VALUE=DATE:20270201', 'DTEND;VALUE=DATE:20270205',
  'STATUS:CANCELLED', 'SUMMARY:İptal', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a4@google.com', 'DTSTART;VALUE=DATE:20270301', 'DTEND;VALUE=DATE:20270302',
  'RRULE:FREQ=WEEKLY', 'SUMMARY:Temizlik', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a5@google.com', 'DTSTART;VALUE=DATE:20270310', 'DTEND;VALUE=DATE:20270314',
  'SUMMARY:Uzun Satır Misa', ' fir', 'DESCRIPTION:Not\\, virgül', 'END:VEVENT',
  'END:VCALENDAR'
].join('\r\n');

check(I.isIcs(ics) && !I.isIcs('Villa;Misafir'), 'C1. Takvim dosyasi tanınır, CSV tanınmaz');
const cal = I.parseIcs(ics);
check(cal.calendarName === 'Şirin' && cal.events.length === 5, 'C2. Takvim adi ve 5 etkinlik (VTIMEZONE etkinlik sayilmaz)', JSON.stringify(cal.events.length));
const e1 = cal.events[0];
check(JSON.stringify(I.stayDates(e1)) === JSON.stringify({ checkIn: '2026-12-28', checkOut: '2027-01-02' }),
  'C3. Tum gun etkinliginde gorunen bitis gunu cikistir (DTEND - 1), yil sinirinda da', JSON.stringify(I.stayDates(e1)));
check(JSON.stringify(I.stayDates(cal.events[1])) === JSON.stringify({ checkIn: '2027-01-10', checkOut: '2027-01-12' }),
  'C4. Saatli (UTC) etkinlik Istanbul tarihine cevrilir');
check(cal.events[4].summary === 'Uzun Satır Misafir' && cal.events[4].description === 'Not, virgül', 'C5. Katlanmis satir acilir, kacis karakterleri cozulur');
check(I.parseMoney('45.000') === 45000 && I.parseMoney('45.000,50 TL') === 45000.5 && I.parseMoney('₺ 1.250') === 1250 && I.parseMoney('abc') === null,
  'C6. Turk para bicimi okunur, anlasilmayan null');

const channels = [{ code: 'Airbnb', displayName: 'Airbnb' }, { code: 'Direct', displayName: 'Direkt' }, { code: 'Booking', displayName: 'Booking.com' }];
const src = I.toImportSource(ics, { channels, property: 'Şirin' });
check(src.rows.length === 3 && src.skipped.length === 2, 'C7. Iptal ve tekrarlayan etkinlik atlanir, nedeni soylenir', JSON.stringify(src.skipped));
const r1 = src.rows[0];
check(r1['Brüt Tutar (TL)'] === '60000' && r1['OTA Komisyonu (TL)'] === '9000' && r1.Kanal === 'Airbnb' && r1['Misafir Adı'] === 'Ayşe Yılmaz',
  'C8. Brut/Net -> brut ve komisyon; kanal ve misafir adi basliktan', JSON.stringify(r1));
const r2 = src.rows[1];
check(r2['OTA Komisyonu (TL)'] === '' && r2.Kanal === '', 'C9. Yalniz brut varsa komisyon ve kanal uydurulmaz', JSON.stringify(r2));
check(src.rows[2]['Brüt Tutar (TL)'] === '', 'C10. Tutarsiz etkinlikte tutar bos kalir');

// Mevcut dogrulama yolundan gecer: sutunlar sablon adlariyla taninir.
const map = E.autoDetectColumnMap(src.headers, 'BOOKINGS');
check(map.property === 'Villa' && map.checkOut === 'Çıkış Tarihi' && map.gross === 'Brüt Tutar (TL)' && map.otaCommission === 'OTA Komisyonu (TL)',
  'C11. Ice aktarma motoru takvim sutunlarini tanir', JSON.stringify(map));

// --- Mukerrer engeli: ayni rezervasyon iki kez yazilmaz (ciro sismez) ---
const P = 'villa-seyir', Q = 'villa-sirin';
const ledger = [
  { propertyId: P, checkIn: '2026-12-05', checkOut: '2026-12-07', guest: 'Gizem gül', gross: 25000, status: 'CHECKED_OUT' },
  { propertyId: P, checkIn: '2026-12-12', checkOut: '2026-12-13', guest: 'Yusuf Bey', gross: 17000, status: 'CONFIRMED' },
  { propertyId: P, checkIn: '2026-11-17', checkOut: '2026-11-22', guest: 'Sami', gross: 42000, status: 'CANCELLED' },
  { propertyId: P, checkIn: '2025-07-01', checkOut: '2025-07-05', guest: 'TOPLU AKTARIM — Temmuz 2025', gross: 53050, status: 'CHECKED_OUT' },
  { propertyId: Q, checkIn: '2026-12-20', checkOut: '2026-12-22', guest: 'Başka villa', gross: 9000, status: 'CONFIRMED' },
  { propertyId: P, checkIn: '2027-01-15', checkOut: '2027-01-18', guest: 'Arzu', gross: 60264, status: 'CONFIRMED', code: I.bookingCodeFor('uid-arzu') }
];
const g = (item) => I.classify(item, ledger).group;
check(g({ propertyId: P, checkIn: '2026-12-05', checkOut: '2026-12-07', gross: 25000 }) === 'EXISTING', 'D1. Ayni villa ayni tarih -> zaten var, yazilmaz');
check(g({ propertyId: P, checkIn: '2026-12-12', checkOut: '2026-12-14', gross: 17000 }) === 'CHANGED', 'D2. Satici takvimde cikisi uzatti -> degismis, yazilmaz');
check(g({ propertyId: P, checkIn: '2026-12-05', checkOut: '2026-12-07', gross: 30000 }) === 'EXISTING', 'D3. Tutar farkli yazilsa da ayni konaklama ikinci kez yazilmaz');
check(g({ propertyId: P, checkIn: '2026-11-17', checkOut: '2026-11-22', gross: 42000 }) === 'CANCELLED_IN_LEDGER', 'D4. LexBnB\'de iptal edilmis konaklama geri gelmez');
check(g({ propertyId: P, checkIn: '2025-07-19', checkOut: '2025-07-20', gross: 12000 }) === 'BULK_COVERED', 'D5. Toplu ozetin ayindaki etkinlik ortusmese de yazilmaz (ay cirosu ozette)');
check(g({ propertyId: P, checkIn: '2025-06-29', checkOut: '2025-07-02', gross: 12000 }) === 'BULK_COVERED', 'D6. Ozetin ayina tasan etkinlik de yazilmaz');
check(g({ propertyId: P, checkIn: '2026-12-20', checkOut: '2026-12-22', gross: 9000 }) === 'NEW', 'D7. Baska villadaki kayit bu villayi engellemez');
check(g({ propertyId: P, checkIn: '2027-01-15', checkOut: '2027-01-18', gross: 60264, uid: 'uid-arzu' }) === 'EXISTING', 'D8. Ayni takvim etkinligi (UID) ikinci aktarimda var sayilir');
check(g({ propertyId: P, checkIn: '2027-01-16', checkOut: '2027-01-19', gross: 60264, uid: 'uid-arzu' }) === 'CHANGED', 'D9. Ayni etkinligin tarihi takvimde kaydirildi -> degismis');
check(g({ propertyId: P, checkIn: '2027-02-01', checkOut: '2027-02-03', gross: null, issues: ['Notta tutar yok.'] }) === 'UNCLEAR', 'D10. Sorusu olan yeni etkinlik belirsiz');
check(I.bookingCodeFor('a') !== I.bookingCodeFor('b') && I.bookingCodeFor('a') === I.bookingCodeFor('a') && I.bookingCodeFor('x').length <= 30, 'D11. Etkinlik kodu kararli ve kisa');
check(src.rows[0].Kod === I.bookingCodeFor('a1@google.com') && E.autoDetectColumnMap(src.headers, 'BOOKINGS').code === 'Kod', 'D12. Kod rezervasyon kodu sutununa yazilir');

// --- Uygulama: gercek app.js yolu (dosya -> kaynak -> dogrulama -> gruplar -> onizleme) ---
(function uygulama() {
  const elemanlar = new Map();
  const eleman = id => ({ id, value: '', disabled: false, innerHTML: '', innerText: '', textContent: '', title: '',
    style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false },
    appendChild(c) { this.children.push(c); return c; }, children: [], setAttribute() {}, addEventListener() {}, querySelector: () => null });
  global.document = { getElementById(id) { if (!elemanlar.has(id)) elemanlar.set(id, eleman(id)); return elemanlar.get(id); },
    createElement: () => eleman(''), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, body: eleman('body') };
  global.window = global.window || {};
  global.localStorage = global.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };
  const App = require('../app.js');
  const PA = '11111111-1111-4111-8111-111111111111';
  App.setActiveTenant({ id: '22222222-2222-4222-8222-222222222222', role: 'owner' });
  App.setAppData({
    villas: { SEYIR: { id: PA, name: 'SEYİR', capacity: 8 } },
    bookings: [
      { id: 'b1', propertyId: PA, villa: 'SEYIR', guest: 'Ayşe Yılmaz', checkIn: '2026-12-28', checkOut: '2027-01-02', gross: 60000, status: 'CONFIRMED' },
      { id: 'b2', propertyId: PA, villa: 'SEYIR', guest: 'TOPLU AKTARIM — Mart 2027', checkIn: '2027-03-01', checkOut: '2027-03-03', gross: 90000, status: 'CHECKED_OUT' }
    ],
    expenses: [], cleaningTasks: [], leads: []
  });
  const takvimMetni = ics.replace('X-WR-CALNAME:Şirin', 'X-WR-CALNAME:Villa Seyir');
  const kaynak = App.buildImportSource(new Uint8Array(Buffer.from(takvimMetni, 'utf8')), 'seyir.ics');
  check(kaynak.kind === 'ICS' && kaynak.rows.length === 3 && kaynak.rows[0].Villa === 'SEYİR',
    'U1. .ics dosyasi takvim kaynagi olur, "Villa Seyir" isletmenin SEYİR mulkune baglanir', JSON.stringify(kaynak.rows.map(r => r.Villa)));
  App.parseSourceWithMode(kaynak, 'BOOKINGS');
  const st = global.document.getElementById('importFileStats').innerText;
  const btn = global.document.getElementById('importConfirmBtn');
  check(/1 lexbnb'de zaten var/.test(st) && /1 toplu aylık özette var/.test(st) && /1 yeni/.test(st),
    'U2. Onizleme gruplari: zaten var, toplu ozette, yeni', st);
  check(btn.innerText === '1 yeni rezervasyonu içe aktar' && btn.disabled === false,
    'U3. Yalniz yeni etkinlik yazilacak sayilir (LexBnB\'deki rezervasyon ikinci kez yazilmaz)', btn.innerText);
  const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  check(/!v\.hasLedgerOverlap && !v\.icalSkip\);/.test(src.slice(src.indexOf('async function applyImportedData')).slice(0, 4000)),
    'U4. Yazma adimi icalSkip satirlarini disarida birakir');
  global.document.getElementById('importConfirmBtn').innerText = '';
})();

// --- Tahsilat satirlari (kullanici karari 21.12.2026) ---
{
  const rows = [
    { rowNum: 2, checkIn: '2026-08-10', icalPayments: [{ amount: 10000, method: 'CASH' }, { amount: 5000.555, method: null }] },
    { rowNum: 3, checkIn: '2027-02-01', icalPayments: [{ amount: 8000, method: 'CARD' }] },
    { rowNum: 4, checkIn: '2026-09-01', icalPayments: [{ amount: 300, currency: 'EUR' }] },
    { rowNum: 5, checkIn: '2026-09-05', icalSkip: true, icalPayments: [{ amount: 7000 }] },
    { rowNum: 6, checkIn: '2026-09-09', icalPayments: [], icalDue: 12000 }
  ];
  const written = [2, 3, 4, 5, 6].map(n => ({ rowNum: n, id: 'b' + n }));
  const out = I.paymentRowsFor(rows, written, '2026-12-21');
  const r2 = out.filter(o => o.booking_id === 'b2');
  check(r2.length === 2 && r2[0].paid_on === '2026-08-10' && r2[0].kind === 'DEPOSIT' && r2[1].kind === 'INTERIM'
    && r2[0].method === 'CASH' && r2[1].method === null && r2[1].amount === 5000.56,
    'P1. Alinan tutar giris gunu tarihli tahsilat olur; yontem yoksa NULL (Yontem belirtilmedi)', JSON.stringify(r2));
  const r3 = out.find(o => o.booking_id === 'b3');
  check(r3 && r3.paid_on === '2026-12-21', 'P2. Giris gelecekteyse tarih bugun (alinmis para gelecekte alinmis olamaz)', JSON.stringify(r3));
  check(!out.some(o => o.booking_id === 'b4' || o.booking_id === 'b5'), 'P3. Dovizli odeme ve yazilmayan satirin odemesi yazilmaz', JSON.stringify(out));
  check(!out.some(o => o.booking_id === 'b6') && out.length === 3, 'P4. "Alinacak" tutar tahsilat yazilmaz (kalan borc gorunur)', JSON.stringify(out));
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const fn = app.slice(app.indexOf('async function writeIcalImportPayments'), app.indexOf('async function applyImportedData'));
  check(fn.indexOf('!bagKuruldu') > 0 && fn.indexOf("select('booking_payment_id')") > 0
    && fn.indexOf("select('booking_payment_id')") < fn.indexOf("from('booking_payments')"),
    'P5. Tahsilat yalniz aktarim kaydi tutulduysa ve phase141 varsa yazilir (yoksa geri alma kirilirdi)');
  const apply = app.slice(app.indexOf('async function applyImportedData'));
  const yaz = apply.indexOf('writeIcalImportPayments(');
  check(yaz > apply.indexOf('cloudLinkImportBatchRows(') && yaz < apply.indexOf('await loadTenantAppData(tenantId)'),
    'P6. Tahsilatlar rezervasyonlar partiye baglandiktan sonra, yeniden yuklemeden once yazilir');
}

// --- Gercek takvim notlari (26.12.2026): kurus, tarih, ETS ---
{
  const ch = [{ displayName: 'etstur', code: 'ETSTUR' }, { displayName: 'Airbnb', code: 'AIRBNB' }];
  const n = s => I.parseNote({ summary: s }, ch);
  const a = n('Airbnb Ali. Brüt 28,495.40 TL. Net 24,078.61 TL');
  check(a.gross === 28495.4 && a.net === 24078.61 && !a.issues.length, 'N1. "28,495.40" kurusuyla okunur', JSON.stringify(a));
  check(n('Ali brüt 28.495,40').gross === 28495.4 && n('Ali brüt 28.495').gross === 28495, 'N2. Turk bicimi degismedi');
  const h = n("Can Bey 5000 TL alındı. 10.000 TL 24 Aralık'ta alınacak. Kalan 39.000 TL girişte ödenecek.");
  check(h.gross === 54000 && h.due === 49000 && h.payments.length === 1 && !h.issues.length, 'N3. "24 Aralık" tutar sayilmaz', JSON.stringify(h));
  check(n('Ece ETS Net: 80 Brüt: 44264.88').channel === 'etstur', 'N4. "ETS" etstur kanalidir');
  check(I.guestFromSummary('Ali Can Hotels.com. brüt 21,383.98 net 17,885.62', '') === 'Ali Can', 'N5. "brüt" ve kanal misafir adina girmez');
}

// --- Dovizli not (kullanici 28.12.2026): doviz tutari TCMB kuruyla TL'ye cevrilir ---
{
  const ch = [{ displayName: 'Airbnb', code: 'AIRBNB' }];
  const n = s => I.parseNote({ summary: s }, ch);
  const ok = (s, g, c = 'EUR', net = null) => { const r = n(s); return r.gross === g && r.net === net && r.currency === c && !r.mixed && !r.issues.length; };
  check(['Arwa 957,14 EUR', 'Arwa €957,14', 'Arwa 957.14 €', 'Arwa EUR 957,14', 'Arwa 957,14 euro', 'Arwa brüt: 957,14 avro'].every(s => ok(s, 957.14)),
    'F1. Euro tutar her yazimla okunur; 1000 alti dovizde "bin mi?" sorulmaz', JSON.stringify(n('Arwa EUR 957,14')));
  check(ok('Bob $1.200', 1200, 'USD') && ok('Bob 800 dolar', 800, 'USD') && ok('Bob £500', 500, 'GBP') && ok('Bob 500 sterlin', 500, 'GBP'), 'F2. Dolar ve sterlin');
  check(ok('Arwa Airbnb brüt: 957,14 net: 813,57 EUR', 957.14, 'EUR', 813.57), 'F3. Brut/net ciftinde birim bir kez yazilsa yeter');
  const belirsiz = s => { const r = n(s); return r.issues.length > 0; };
  check(['Arwa 957,14 EUR 5000 TL alındı', 'Arwa brüt 957,14 EUR 5000 alındı', 'Arwa brüt 40000 net 34000 depozito 100 EUR alındı', 'Arwa 500 EUR 300 USD', 'Arwa 1.200 (euro)'].every(belirsiz),
    'F4. TL ile doviz karisiksa ya da birim tutara baglanamiyorsa tahmin edilmez');
  check(I.guestFromSummary('Arwa Alrayes EUR 957,14', '') === 'Arwa Alrayes' && I.guestFromSummary('Bob $500', '') === 'Bob' && I.guestFromSummary('Eurydice Kaya 5000 TL', '') === 'Eurydice Kaya', 'F5. Para birimi misafir adina girmez');
  check(I.currenciesIn('Ali 5000 TL').length === 0 && I.currenciesIn('A 5 € B $3').join() === 'EUR,USD', 'F6. Kur yalniz notta gecen doviz icin istenir');

  const B = require('./booking_finance.js'), FX = require('./booking_fx.js');
  const prop = { id: 'p1', key: 'DOGUS', slug: 'DOGUS', name: 'DOĞUŞ' };
  const run = (summary, rate, bookings = []) => {
    const t = ['BEGIN:VCALENDAR', 'X-WR-CALNAME:DOĞUŞ', 'BEGIN:VEVENT', 'UID:arwa@g', 'DTSTART;VALUE=DATE:20270107', 'DTEND;VALUE=DATE:20270110', 'SUMMARY:' + summary, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const s = I.toImportSource(t, { channels: ch, properties: [prop] });
    I.applyFx(s, () => null);
    I.applyFx(s, () => (rate ? { rate, date: '2026-12-28' } : null));
    const r = E.validateBookingRows(s.rows, E.autoDetectColumnMap(s.headers, 'BOOKINGS'), { paxOptional: true, properties: [prop], existingBookings: bookings, channels: ch });
    return I.groupImport(r, s, { properties: [prop], existingBookings: bookings });
  };
  const y = run('Arwa Alrayes Airbnb brüt: 957,14 net: 813,57 EUR 200 EUR alındı', 50.1234);
  const v = y.validatedRows[0], inp = v && v.financeInput;
  const calc = inp && B.calculate(inp);
  check(y.icalGroups.NEW.length === 1 && v.gross === FX.toTl(957.14, 50.1234) && v.otaCommission === FX.toTl(143.57, 50.1234)
    && calc.gross === v.gross && calc.commission === v.otaCommission && inp.nights === 2, 'F7. Kur gelince satir "yeni" olur; TL brut ve komisyon doviz × kur', JSON.stringify([y.icalGroups.UNCLEAR, inp]));
  const fx = FX.bookingFxOf({ financialDetails: { input: inp } });
  check(fx && fx.currency === 'EUR' && fx.rate === 50.1234 && fx.due === 813.57 && fx.input.amount === 957.14
    && JSON.stringify(FX.scaleFinanceInput(fx.input, fx.rate).amount) === JSON.stringify(inp.amount), 'F8. Doviz tutari ve kur formdaki dovizli rezervasyonla ayni bicimde saklanir', JSON.stringify(fx));
  const pay = I.paymentRowsFor(y.validatedRows, [{ rowNum: 2, id: 'b1' }], '2026-12-28');
  check(pay.length === 1 && pay[0].currency === 'EUR' && pay[0].original_amount === 200 && pay[0].fx_rate === 50.1234 && pay[0].amount === FX.toTl(200, 50.1234) && pay[0].paid_on === '2026-12-28',
    'F9. Alinan euro tahsilat olarak doviz ve kurla yazilir', JSON.stringify(pay));
  check(/957,14 € = 47\.975,11 TL \(kur 50,1234\)/.test(y.icalGroups.NEW[0].grossText), 'F10. Onizleme euro, TL ve kuru birlikte gosterir', y.icalGroups.NEW[0].grossText);
  const yok = run('Arwa Alrayes 957,14 EUR', null);
  check(yok.icalGroups.NEW.length === 0 && yok.icalGroups.UNCLEAR.length === 1 && /kuru okunamadı/.test(yok.icalGroups.UNCLEAR[0].reason) && yok.icalGroups.UNCLEAR[0].grossText === '957,14 €',
    'F11. Kur yoksa eklenmez, nedeni soylenir, tutar ₺ gibi gosterilmez', JSON.stringify(yok.icalGroups.UNCLEAR));
  const kayit = (g, f) => [{ propertyId: 'p1', checkIn: '2027-01-07', checkOut: '2027-01-09', status: 'CONFIRMED', guest: 'Arwa', gross: g, code: I.bookingCodeFor('arwa@g'), fx: f }];
  check(run('Arwa Alrayes 957,14 EUR', 55, kayit(47975.11, { currency: 'EUR', gross: 957.14 })).icalGroups.EXISTING.length === 1, 'F12. Kur degisince eklenmis rezervasyon "degismis" gorunmez');
  check(run('Arwa Alrayes 1100 EUR', 50, kayit(47975.11, { currency: 'EUR', gross: 957.14 })).icalGroups.CHANGED.length === 1, 'F13. Euro tutar takvimde degisirse "degismis" gorunur');

  const CS = require('./calendar_sync.js');
  const item = r => ({ kind: 'NEW', code: 'K', checkIn: 'a', checkOut: 'b', gross: 957.14 * r, fx: { currency: 'EUR', gross: 957.14, rate: r } });
  check(CS.reviewKey(item(50)) === CS.reviewKey(item(51)), 'F14. Yoksay anahtari kurdan etkilenmez');
  const eski = { icalGroups: { NEW: [{ rowNum: 2, checkIn: 'a', checkOut: 'b', gross: 1, fx: { currency: 'EUR', gross: 957.14, rate: 50 } }] }, validatedRows: [{ rowNum: 2, icalSkip: false }] };
  CS.applyDismissed(eski, new Map([[2, { Kod: 'K', __ical: { feedId: 'f' } }]]), [{ id: 'f', dismissed_reviews: ['U:K:a:b:957.14'] }]);
  check(eski.validatedRows[0].icalSkip === true, 'F15. Doviz destegi oncesi yoksayilan kayit sonradan eklenmez');
}

console.log(`\nical_booking_import_tests: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
