// =============================================================================
// LEXBNB — REZERVASYON TAKIBI hesap motoru (core/booking_ops_tracking.js)
// Cevrimdisi. Spec 22 kabul senaryolarinin veri tarafi: listeleme, iptal ve
// toplu aktarim haric, bugun giris/cikis, ayni gun devir, giris oncesi
// temizligin dogru eslenmesi (iki imza korunur), zamani gelmemis isin
// bekleyen sayilmamasi, takip oncesi, tarih degisince yeniden hesap, siralama.
// =============================================================================
'use strict';
const E = require('./booking_ops_tracking.js');

let pass = 0, fail = 0;
function check(cond, name, detail) {
  if (cond) { pass++; console.log('  [PASS] ' + name); }
  else { fail++; console.error('  [FAIL] ' + name + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : '')); }
}

const PROPS = [
  { key: 'zirve', id: 'p-zirve', name: 'Villa Zirve' },
  { key: 'seyir', id: 'p-seyir', name: 'Villa Seyir' },
  { key: 'dogus', id: 'p-dogus', name: 'Villa Doğuş' }
];
const NOW = { date: '2026-12-28', time: '10:00' };
function bk(id, prop, checkIn, checkOut, extra) {
  return Object.assign({ id, propertyId: 'p-' + prop, villa: prop, guest: 'Misafir ' + id, bookingCode: 'BK-' + id,
    channel: 'BOOKING', checkIn, checkOut, pax: 4, status: 'CONFIRMED', createdAt: '2026-11-01T10:00:00Z' }, extra || {});
}
function task(id, prop, date, extra) {
  return Object.assign({ id, propertyId: 'p-' + prop, villa: prop, date, status: 'PLANNED', workflowState: 'DIRECT' }, extra || {});
}
function build(bookings, cleaningTasks, more) {
  return E.buildRows(Object.assign({ bookings, cleaningTasks: cleaningTasks || [], invoiceRows: [], properties: PROPS,
    accessTimes: {}, now: NOW, trackingStart: null, channelName: c => (c === 'BOOKING' ? 'Booking.com' : c) }, more || {}));
}
const byId = (rows, id) => rows.find(r => r.id === id);

console.log('\n== A. Listeleme ve kapsam ==');
{
  const rows = build([
    bk('a', 'zirve', '2026-12-28', '2026-12-30'),
    bk('x', 'zirve', '2027-01-05', '2027-01-07', { status: 'CANCELLED' }),
    bk('t', 'seyir', '2026-01-01', '2026-02-01', { guest: 'TOPLU AKTARIM — Ocak 2026' })
  ], [], { isBulkSummary: b => /^TOPLU AKTARIM/.test(b.guest) });
  check(rows.length === 1 && rows[0].id === 'a', 'A1. İptal ve toplu aktarım özeti listede yok', rows.map(r => r.id));
  const r = rows[0];
  check(r.villaName === 'Villa Zirve' && r.guest === 'Misafir a' && r.code === 'BK-a', 'A2. Villa, misafir, rezervasyon no mevcut kayıttan');
  check(r.nights === 2 && r.pax === 4 && r.channelName === 'Booking.com', 'A3. Gece, misafir sayısı, kanal adı', [r.nights, r.pax, r.channelName]);
  check(r.createdAt === '2026-11-01T10:00:00Z', 'A4. Oluşturulma tarihi taşınıyor');
  const noPax = build([bk('b', 'zirve', '2026-12-28', '2026-12-29', { pax: null })])[0];
  check(noPax.pax === null, 'A5. Misafir sayısı yoksa null (uydurulmaz)');
}

console.log('\n== B. Giriş/çıkış saati ==');
{
  check(E.normalizeTime('14.00') === '14:00' && E.normalizeTime('9:5') === '09:05' && E.normalizeTime('15:00:00') === '15:00', 'B1. Saat biçimleri normalleşir');
  check(E.normalizeTime('25:00') === null && E.normalizeTime('') === null && E.normalizeTime(null) === null, 'B2. Geçersiz saat null');
  const def = build([bk('a', 'zirve', '2026-12-28', '2026-12-30')])[0];
  check(def.checkInTime === '14:00' && def.checkOutTime === '12:00' && def.timeSource.checkIn === 'default', 'B3. Mülk saati yoksa 14:00/12:00 ve "varsayılan" kaynaklı');
  const own = build([bk('a', 'zirve', '2026-12-28', '2026-12-30')], [], { accessTimes: { 'p-zirve': { checkIn: '16:00', checkOut: '11:00' } } })[0];
  check(own.checkInTime === '16:00' && own.checkOutTime === '11:00' && own.timeSource.checkOut === 'property', 'B4. Mülkün kendi saati önce gelir');
  const ist = E.nowParts(new Date('2026-12-31T21:30:00Z'), 'Europe/Istanbul');
  check(ist.date === '2027-01-01' && ist.time === '00:30', 'B5. "Şimdi" İstanbul saatine göre (UTC 21:30 = yeni yıl 00:30)', ist);
  const bad = E.nowParts(new Date('2026-12-31T21:30:00Z'), 'Gecersiz/Bolge');
  check(bad.date === '2027-01-01', 'B6. Geçersiz saat dilimi tarayıcıya değil İstanbul\'a düşer', bad);
}

console.log('\n== C. Aşama ==');
{
  const rows = build([
    bk('pre', 'zirve', '2026-12-28', '2026-12-30'),       // bugun 14:00 giris, simdi 10:00
    bk('stay', 'seyir', '2026-12-26', '2026-12-29'),
    bk('post', 'dogus', '2026-12-27', '2026-12-28'),      // bugun 12:00 cikis, simdi 10:00 -> hala konaklama
    bk('old', 'dogus', '2026-12-20', '2026-12-22')
  ]);
  check(byId(rows, 'pre').stage === 'PRE', 'C1. Giriş saati gelmeden: Giriş öncesi');
  check(byId(rows, 'stay').stage === 'STAY', 'C2. Konaklama sürüyor');
  check(byId(rows, 'post').stage === 'STAY', 'C3. Çıkış günü, çıkış saatinden önce: hâlâ konaklama');
  check(byId(rows, 'old').stage === 'UNTRACKED' && !byId(rows, 'old').tracked, 'C4. Takip başlangıcından önce çıkış: Takip öncesi');
  const later = build([bk('post', 'dogus', '2026-12-27', '2026-12-28')], [], { now: { date: '2026-12-28', time: '12:30' } })[0];
  check(later.stage === 'POST', 'C5. Çıkış saati geçti: Çıkış sonrası');
  const tracked = build([bk('old', 'dogus', '2026-12-20', '2026-12-22')], [], { trackingStart: '2026-12-01' })[0];
  check(tracked.tracked && tracked.stage === 'POST', 'C6. Takip başlangıcı geriye alınınca eski konaklama izlenir');
}

console.log('\n== D. Giriş öncesi temizlik eşlemesi ==');
{
  // Onceki misafir (p) 28'inde cikiyor; bagli gorevi 28'inde. Yeni misafir (n) 28'inde giriyor.
  const bookings = [bk('p', 'zirve', '2026-12-25', '2026-12-28'), bk('n', 'zirve', '2026-12-28', '2026-12-30')];
  const tasks = [
    task('tp', 'zirve', '2026-12-28', { bookingId: 'p' }),
    task('tn', 'zirve', '2026-12-30', { bookingId: 'n' })
  ];
  const rows = build(bookings, tasks);
  const n = byId(rows, 'n');
  check(n.cleaningTask && n.cleaningTask.id === 'tp', 'D1. Evi bu misafire hazırlayan temizlik = önceki çıkışın temizliği', n.cleaningTask && n.cleaningTask.id);
  check(n.departureCleaningTask && n.departureCleaningTask.id === 'tn', 'D2. Rezervasyona bağlı görev çıkış temizliği olarak ayrı taşınır');
  // Onceki misafir henuz cikmadi (12:00 cikis, simdi 10:00) -> zamani gelmedi
  check(n.cleaning === 'NOT_YET' && !n.pending.includes('cleaning'), 'D3. Önceki misafir çıkmadan temizlik "bekliyor" sayılmaz', n.cleaning);
  const noon = build(bookings, tasks, { now: { date: '2026-12-28', time: '12:30' } });
  check(byId(noon, 'n').cleaning === 'PLANNED' && byId(noon, 'n').pending.includes('cleaning'), 'D4. Önceki misafir çıktıktan sonra planlı temizlik bekliyor', byId(noon, 'n').cleaning);
  const awaiting = build(bookings, [task('tp', 'zirve', '2026-12-28', { bookingId: 'p', workflowState: 'AWAITING_INSPECTION' })], { now: { date: '2026-12-28', time: '12:30' } });
  check(byId(awaiting, 'n').cleaning === 'AWAITING_APPROVAL', 'D5. Temizlikçi bitirdi, yönetici onayı bekliyor ayrı gösterilir (iki imza korunur)');
  const signedEarly = build(bookings, [task('tp', 'zirve', '2026-12-28', { bookingId: 'p', workflowState: 'AWAITING_INSPECTION' })]);
  check(byId(signedEarly, 'n').cleaning === 'AWAITING_APPROVAL' && byId(signedEarly, 'n').pending.includes('cleaning'), 'D5b. İmzalanmış temizlik zamanlamadan bağımsız onay bekler ("zamanı gelmedi" ile gizlenmez)', byId(signedEarly, 'n').cleaning);
  const done = build(bookings, [task('tp', 'zirve', '2026-12-28', { bookingId: 'p', status: 'DONE' })]);
  check(byId(done, 'n').cleaning === 'DONE' && !byId(done, 'n').pending.includes('cleaning'), 'D6. Yapıldı (DONE) = tamamlandı');
  const skipped = build(bookings, [task('tp', 'zirve', '2026-12-28', { bookingId: 'p', status: 'SKIPPED' })], { now: { date: '2026-12-28', time: '12:30' } });
  check(byId(skipped, 'n').cleaning === 'MISSING', 'D7. "Yapılmadı" görevi hazırlık sayılmaz; görev yok uyarısı', byId(skipped, 'n').cleaning);
  const none = build([bk('n', 'zirve', '2026-12-29', '2026-12-31')], []);
  check(none.length === 1 && none[0].cleaning === 'MISSING' && none[0].pending.includes('cleaning'), 'D8. Kayıt yok ≠ yapıldı: görev yok bekleyen sayılır', none[0].cleaning);
  const far = build([bk('f', 'zirve', '2027-02-10', '2027-02-12')], []);
  check(far[0].cleaning === 'NOT_YET' && far[0].pending.length === 0, `D9. ${E.CLEANING_LEAD_DAYS} günden uzak giriş: zamanı gelmedi, bekleyen değil`, far[0].cleaning);
  const otherProp = build([bk('n', 'zirve', '2026-12-29', '2026-12-31')], [task('ts', 'seyir', '2026-12-28', { status: 'DONE' })]);
  check(otherProp[0].cleaning === 'MISSING', 'D10. Başka villanın temizliği bu evin hazırlığı sayılmaz');
  const older = build([bk('p', 'zirve', '2026-12-20', '2026-12-26'), bk('n', 'zirve', '2026-12-28', '2026-12-30')],
    [task('t-eski', 'zirve', '2026-12-19', { status: 'DONE' })]);
  check(byId(older, 'n').cleaning === 'MISSING', 'D11. Önceki konaklamadan ÖNCEKİ temizlik bu girişe sayılmaz', byId(older, 'n').cleaning);
  // Ayni gun erken cikis: misafirin KENDI cikis temizligi giris gunune duser; giris hazirligi sayilmaz.
  const early = build([bk('n', 'zirve', '2026-12-29', '2026-12-31', { status: 'CHECKED_OUT' })],
    [task('own', 'zirve', '2026-12-29', { bookingId: 'n', status: 'DONE' })]);
  check(early[0].cleaning !== 'DONE' && early[0].departureCleaning === 'DONE', 'D13. Misafirin kendi çıkış temizliği giriş hazırlığı sayılmaz', early[0].cleaning);
  const staying = build([bk('s', 'seyir', '2026-12-26', '2026-12-29')], []);
  check(!staying[0].pending.includes('cleaning'), 'D12. Giriş olduktan sonra giriş temizliği bekleyen sayılmaz');

  // Iptal / tarih degisikligi: gorev yazilamadiysa (satis rolu, 42501) planli gorev eski haliyle kalir.
  const at1230 = { now: { date: '2026-12-28', time: '12:30' } };
  const cancelledStale = build([
    bk('a', 'zirve', '2026-12-20', '2026-12-25'),
    bk('c', 'zirve', '2026-12-25', '2026-12-27', { status: 'CANCELLED' }),
    bk('n', 'zirve', '2026-12-28', '2026-12-30')
  ], [
    task('ta', 'zirve', '2026-12-25', { bookingId: 'a', status: 'DONE' }),
    task('tc', 'zirve', '2026-12-27', { bookingId: 'c' })
  ], at1230);
  check(byId(cancelledStale, 'n').cleaning === 'DONE' && byId(cancelledStale, 'n').cleaningTask.id === 'ta',
    'D14. İptal edilen rezervasyonun planlı kalmış görevi sonraki girişin hazırlığı sayılmaz', byId(cancelledStale, 'n').cleaningTask && byId(cancelledStale, 'n').cleaningTask.id);
  const cancelledOnly = build([
    bk('c', 'zirve', '2026-12-25', '2026-12-27', { status: 'CANCELLED' }),
    bk('n', 'zirve', '2026-12-28', '2026-12-30')
  ], [task('tc', 'zirve', '2026-12-27', { bookingId: 'c' })], at1230);
  check(byId(cancelledOnly, 'n').cleaning === 'MISSING', 'D15. Yalnız iptal rezervasyonun planlı görevi varsa: görev yok', byId(cancelledOnly, 'n').cleaning);
  const cancelledDone = build([
    bk('c', 'zirve', '2026-12-25', '2026-12-27', { status: 'CANCELLED' }),
    bk('n', 'zirve', '2026-12-28', '2026-12-30')
  ], [task('tc', 'zirve', '2026-12-27', { bookingId: 'c', status: 'DONE' })], at1230);
  check(byId(cancelledDone, 'n').cleaning === 'DONE', 'D16. İptal rezervasyonun gerçekten yapılmış temizliği evi hazırlamıştır', byId(cancelledDone, 'n').cleaning);
  // Tarihi ileri alinan rezervasyonun gorevi eski tarihte kalmis.
  const moved = build([
    bk('m', 'zirve', '2027-01-10', '2027-01-12'),
    bk('n', 'zirve', '2026-12-28', '2026-12-30')
  ], [task('tm', 'zirve', '2026-12-27', { bookingId: 'm' })], at1230);
  check(byId(moved, 'n').cleaning === 'MISSING', 'D17. Tarihi değişen rezervasyonun eski tarihte kalan görevi başka girişe eşlenmez', byId(moved, 'n').cleaning);
  const movedDone = build([
    bk('m', 'zirve', '2027-01-10', '2027-01-12'),
    bk('n', 'zirve', '2026-12-28', '2026-12-30')
  ], [task('tm', 'zirve', '2026-12-27', { bookingId: 'm', status: 'DONE' })], at1230);
  check(byId(movedDone, 'n').cleaning !== 'DONE', 'D18. Başka konaklamaya bağlı görev, yapılmış olsa da bu girişi "tamamlandı" yapmaz', byId(movedDone, 'n').cleaning);
  // Erken cikis (L-280): onceki misafirin gorevi cikis tarihinden once bir gune alinir.
  const earlyPrev = build([
    bk('p', 'zirve', '2026-12-22', '2026-12-28', { status: 'CHECKED_OUT' }),
    bk('n', 'zirve', '2026-12-28', '2026-12-30')
  ], [task('tp', 'zirve', '2026-12-26', { bookingId: 'p', status: 'DONE' })], { now: { date: '2026-12-28', time: '09:00' } });
  check(byId(earlyPrev, 'n').cleaning === 'DONE', 'D19. Önceki misafir erken çıktıysa öne alınmış temizliği bu girişe eşlenir', byId(earlyPrev, 'n').cleaning);
  const earlyPrevPlanned = build([
    bk('p', 'zirve', '2026-12-22', '2026-12-28', { status: 'CHECKED_OUT' }),
    bk('n', 'zirve', '2026-12-28', '2026-12-30')
  ], [task('tp', 'zirve', '2026-12-26', { bookingId: 'p' })], { now: { date: '2026-12-28', time: '09:00' } });
  check(byId(earlyPrevPlanned, 'n').cleaning === 'PLANNED' && byId(earlyPrevPlanned, 'n').pending.includes('cleaning'),
    'D20. "Çıkış yaptı" işaretli önceki misafir çıkmış sayılır; temizlik bekliyor', byId(earlyPrevPlanned, 'n').cleaning);
  // Ayni gun devir: iki satir ayri gorevleri gosterir.
  const turn = build([
    bk('a', 'zirve', '2026-12-26', '2026-12-28'),
    bk('b', 'zirve', '2026-12-28', '2026-12-30')
  ], [
    task('t0', 'zirve', '2026-12-26', { status: 'DONE' }),
    task('ta', 'zirve', '2026-12-28', { bookingId: 'a', workflowState: 'AWAITING_INSPECTION' }),
    task('tb', 'zirve', '2026-12-30', { bookingId: 'b' })
  ], at1230);
  const ta = byId(turn, 'a'); const tb = byId(turn, 'b');
  check(tb.cleaningTask.id === 'ta' && tb.cleaning === 'AWAITING_APPROVAL' && tb.turnoverToday,
    'D21. Aynı gün devir: girenin hazırlığı = çıkanın temizliği', tb.cleaningTask && tb.cleaningTask.id);
  check(ta.cleaningTask.id === 't0' && ta.departureCleaningTask.id === 'ta' && tb.departureCleaningTask.id === 'tb',
    'D22. Aynı gün devir: çıkanın kendi giriş hazırlığı ve çıkış temizliği karışmaz');

  // Onceki rezervasyonun tarihi degisti; yapilmis gorev tasinmaz (DONE gorevin tarihi degistirilmez).
  const prevMoved = build([
    bk('p', 'zirve', '2026-12-20', '2026-12-26'),
    bk('n', 'zirve', '2026-12-28', '2026-12-30')
  ], [task('tp', 'zirve', '2026-12-10', { bookingId: 'p', status: 'DONE' })], at1230);
  check(byId(prevMoved, 'n').cleaning !== 'DONE', 'D23. Önceki rezervasyonun tarihi değişince eski tarihli yapılmış görevi yeni girişin hazırlığı sayılmaz', byId(prevMoved, 'n').cleaning);
  const prevMovedMid = build([
    bk('p', 'zirve', '2026-12-18', '2026-12-26'),
    bk('n', 'zirve', '2026-12-28', '2026-12-30')
  ], [task('tp', 'zirve', '2026-12-20', { bookingId: 'p', status: 'DONE' })], at1230);
  check(byId(prevMovedMid, 'n').cleaning !== 'DONE', 'D24. Konaklama ortasında kalmış bağlı görev (erken çıkış yoksa) hazırlık sayılmaz', byId(prevMovedMid, 'n').cleaning);
  // Onceki rezervasyon yok: cok eski temizlik bugunku girisin hazirligi degildir.
  const ancient = build([bk('n', 'zirve', '2026-12-28', '2026-12-30')],
    [task('t-eski', 'zirve', '2026-06-01', { status: 'DONE' })], at1230);
  check(ancient[0].cleaning !== 'DONE', `D25. Önceki rezervasyon yoksa ${E.ARRIVAL_LOOKBACK_DAYS} günden eski temizlik hazırlık sayılmaz`, ancient[0].cleaning);
  const recent = build([bk('n', 'zirve', '2026-12-28', '2026-12-30')],
    [task('t-yeni', 'zirve', '2026-12-24', { status: 'DONE' })], at1230);
  check(recent[0].cleaning === 'DONE', 'D26. Önceki rezervasyon yoksa yakın tarihli yapılmış temizlik sayılır', recent[0].cleaning);
}

console.log('\n== D2. Gerçek durum (CHECKED_IN / CHECKED_OUT) ==');
{
  // Erken cikis: planlanan cikis 30'u, misafir "Cikis yapti" 28'inde.
  const early = build([bk('e', 'zirve', '2026-12-25', '2026-12-30', { status: 'CHECKED_OUT' })], [], { now: { date: '2026-12-28', time: '13:00' } });
  const r = early[0];
  check(r.stage === 'POST', 'R1. Erken çıkış: aşama "çıkış sonrası" (planlanan tarih tek belirleyici değil)', r.stage);
  check(!E.matchesQuick(r, 'staying', '2026-12-28'), 'R2. Erken çıkan misafir "Konaklayanlar"da görünmez');
  check(r.invoice === 'PENDING' && r.pending.includes('invoice'), 'R3. Erken çıkışta fatura takibi başlar', r.invoice);
  check(E.priorityGroup(r, '2026-12-28') !== 5, 'R4. Erken çıkan misafir öncelikte "konaklayan" sayılmaz', E.priorityGroup(r, '2026-12-28'));
  // Giris yapti isareti saatten once: konaklama basladi.
  const inEarly = build([bk('i', 'zirve', '2026-12-28', '2026-12-30', { status: 'CHECKED_IN' })], [], { now: { date: '2026-12-28', time: '11:00' } });
  check(inEarly[0].stage === 'STAY', 'R5. "Giriş yaptı" saatten önce işaretlendiyse konaklama başladı', inEarly[0].stage);
  // Gelecekteki giris icin yanlis CHECKED_OUT isareti asamayi bozmaz.
  const wrong = build([bk('w', 'zirve', '2027-01-05', '2027-01-07', { status: 'CHECKED_OUT' })], [], { now: { date: '2026-12-28', time: '11:00' } });
  check(wrong[0].stage === 'PRE', 'R6. Giriş tarihi gelmemişse "çıkış yaptı" işareti aşamayı değiştirmez', wrong[0].stage);
}

console.log('\n== D3. Fatura okunamadı ==');
{
  const b = [bk('f', 'zirve', '2026-12-20', '2026-12-26')];
  const unknown = build(b, [], { invoiceKnown: false, trackingStart: '2026-12-01' });
  check(unknown[0].invoice === 'UNKNOWN' && !unknown[0].pending.includes('invoice'), 'I1. Fatura okunamadıysa "kesilmedi/bekliyor" sayılmaz', unknown[0].invoice);
  check(E.filterRows(unknown, { invoice: 'pending' }, '2026-12-28').length === 0, 'I2. "Fatura bekliyor" filtresine okunamayan kayıt girmez');
  check(build(b, [], { trackingStart: '2026-12-01' })[0].invoice === 'PENDING', 'I3. Okunabildiyse gerçek kesilmemiş fatura bekliyor');
}

console.log('\n== E. Fatura ==');
{
  const b = [bk('o', 'dogus', '2026-12-27', '2026-12-28'), bk('i', 'zirve', '2026-12-26', '2026-12-27'), bk('f', 'seyir', '2027-01-03', '2027-01-05')];
  const inv = [{ booking_id: 'f', status: 'ISSUED', invoice_number: 'A-1' }, { booking_id: 'o', status: 'NOT_ISSUED' }];
  const rows = build(b, [], { invoiceRows: inv, now: { date: '2026-12-28', time: '13:00' }, trackingStart: '2026-12-27' });
  check(byId(rows, 'o').invoice === 'PENDING' && byId(rows, 'o').pending.includes('invoice'), 'E1. Çıkış sonrası kesilmemiş fatura bekliyor');
  check(byId(rows, 'f').invoice === 'DONE', 'E2. Kesildi her aşamada tamam (giriş öncesi kesilmiş olabilir)');
  const pre = build([bk('z', 'zirve', '2027-01-03', '2027-01-05')]);
  check(pre[0].invoice === 'NOT_YET' && !pre[0].pending.includes('invoice'), 'E3. Çıkıştan önce fatura bekleyen sayılmaz');
  check(byId(rows, 'i').invoice === 'PENDING', 'E4. Satırı olmayan (belirtilmedi) fatura da çıkıştan sonra bekliyor');
  const untracked = build([bk('u', 'zirve', '2026-11-01', '2026-11-03')]);
  check(untracked[0].invoice === 'UNTRACKED' && untracked[0].pending.length === 0, 'E5. Takip öncesi: ne bekliyor ne tamamlandı');
}

console.log('\n== F. PR 2 alanları: kayıt yok ≠ tamamlandı ==');
{
  const r = build([bk('a', 'zirve', '2026-12-28', '2026-12-30')])[0];
  check(r.ready === 'UNKNOWN' && r.reviewRequest === 'UNKNOWN' && r.guestRating === null && r.requests === null, 'F1. Ev hazır / değerlendirme talebi bilinmiyor; uydurulmaz');
  check(r.stage !== 'DONE', 'F2. Bilinmeyen alanla rezervasyon "Tamamlandı" görünmez');
}

console.log('\n== G. Hızlı filtreler ==');
{
  const rows = build([
    bk('in', 'zirve', '2026-12-28', '2026-12-30'),
    bk('out', 'dogus', '2026-12-26', '2026-12-28'),
    bk('stay', 'seyir', '2026-12-26', '2026-12-30'),
    bk('up', 'seyir', '2027-01-04', '2027-01-06'),
    bk('past', 'dogus', '2026-12-20', '2026-12-23')
  ]);
  const ids = q => E.filterRows(rows, { quick: q }, NOW.date).map(r => r.id).sort().join(',');
  check(ids('arrivals') === 'in', 'G1. Bugün giriş', ids('arrivals'));
  check(ids('departures') === 'out', 'G2. Bugün çıkış', ids('departures'));
  check(ids('staying') === 'stay', 'G3. Konaklayanlar (bugün giren/çıkan hariç)', ids('staying'));
  check(ids('upcoming') === 'in'.replace('in', '') + 'up', 'G4. Yaklaşanlar = giriş tarihi gelecekte', ids('upcoming'));
  check(ids('past') === 'past', 'G5. Geçmiş', ids('past'));
  check(ids('all').split(',').length === 5, 'G6. Tümü (iptal hariç)');
  const counts = E.quickCounts(rows, NOW.date);
  check(counts.arrivals === 1 && counts.departures === 1 && counts.all === 5, 'G7. Filtre sayaçları aynı tanımdan', counts);
  check(ids('pending') === 'in', 'G8. İşlem bekleyenler: yalnız zamanı gelmiş iş (bugün giriş, görev yok)', ids('pending'));
}

console.log('\n== H. Ayrıntılı filtre ve arama ==');
{
  const rows = build([
    bk('a', 'dogus', '2026-12-28', '2026-12-30', { guest: 'Ayşe Şahin', bookingCode: 'HMX123' }),
    bk('b', 'zirve', '2027-01-10', '2027-01-12', { channel: 'AIRBNB', guest: 'İsmail Kılıç' })
  ]);
  const f = (x) => E.filterRows(rows, x, NOW.date).map(r => r.id).join(',');
  check(f({ search: 'ayse' }) === 'a' && f({ search: 'ŞAHİN' }) === 'a', 'H1. Türkçe harf duyarsız misafir araması');
  check(f({ search: 'dogus' }) === 'a', 'H2. Villa adıyla arama (Doğuş ~ dogus)');
  check(f({ search: 'hmx' }) === 'a', 'H3. Rezervasyon numarasıyla arama');
  check(f({ search: 'ismail' }) === 'b' && f({ search: 'kilic' }) === 'b', 'H4. Büyük İ ve ı doğru eşleşir');
  check(f({ propertyId: 'p-zirve' }) === 'b', 'H5. Villa filtresi');
  check(f({ channel: 'airbnb' }) === 'b', 'H6. Kanal filtresi (büyük/küçük harf duyarsız)');
  check(f({ from: '2027-01-11', to: '2027-01-20' }) === 'b', 'H7. Tarih aralığı konaklamayla kesişime bakar');
  check(f({ cleaning: 'pending' }) === 'a', 'H8. Temizlik bekliyor filtresi');
}

console.log('\n== I. Aynı gün devir ve tarih değişikliği ==');
{
  const bookings = [bk('p', 'zirve', '2026-12-25', '2026-12-28'), bk('n', 'zirve', '2026-12-28', '2026-12-30'), bk('s', 'seyir', '2026-12-28', '2026-12-31')];
  const rows = build(bookings);
  check(byId(rows, 'p').turnoverToday && byId(rows, 'n').turnoverToday, 'I1. Aynı villada bugün çıkış + giriş iki satırda da işaretli');
  check(!byId(rows, 's').turnoverToday, 'I2. Devir olmayan villa işaretlenmez');
  // Tarih degisikligi: yeni misafir 29'una kayarsa devir kalkar, gruplar yeniden hesaplanir.
  const moved = build([bookings[0], Object.assign({}, bookings[1], { checkIn: '2026-12-29', checkOut: '2026-12-31' }), bookings[2]]);
  check(!byId(moved, 'p').turnoverToday && !byId(moved, 'n').turnoverToday && !byId(moved, 'n').arrivalToday, 'I3. Tarih değişince devir ve bugün giriş yeniden hesaplanır');
}

console.log('\n== J. Akıllı sıralama (spec 15) ==');
{
  const rows = build([
    bk('done', 'dogus', '2026-12-10', '2026-12-12'),
    bk('up', 'seyir', '2027-01-04', '2027-01-06'),
    bk('stay', 'seyir', '2026-12-26', '2026-12-28'.replace('28', '30')),
    bk('out', 'dogus', '2026-12-26', '2026-12-28'),
    bk('pIn', 'zirve', '2026-12-25', '2026-12-28'),
    bk('nIn', 'zirve', '2026-12-28', '2026-12-30')
  ]);
  const order = E.sortRows(rows, 'priority', NOW.date).map(r => r.id);
  // Ev hazir kaydi henuz yok -> bugun giris "hazir degil" (grup 1).
  check(order[0] === 'nIn', 'J1. Önce: bugün giriş ve ev hazır değil', order);
  check(order[1] === 'pIn', 'J2. Sonra: aynı gün çıkış + giriş olan villa', order);
  check(order.indexOf('out') < order.indexOf('stay') && order.indexOf('stay') < order.indexOf('up') && order.indexOf('up') < order.indexOf('done'),
    'J3. Bugün çıkış → konaklayan → yaklaşan → geçmiş', order);
  const v = E.sortRows(rows, 'villa', NOW.date).map(r => r.villaName);
  check(JSON.stringify(v) === JSON.stringify(v.slice().sort((a, b) => a.localeCompare(b, 'tr'))), 'J4. Villa adına göre sıralama (Türkçe)');
  const ci = E.sortRows(rows, 'checkIn', NOW.date).map(r => r.checkIn);
  check(ci.every((x, i) => i === 0 || ci[i - 1] <= x), 'J5. Giriş tarihine göre sıralama');
  check(E.priorityGroup(rows.find(r => r.id === 'done'), NOW.date) === 8, 'J6. Takip öncesi geçmiş en sonda');
}

console.log('\n== K. Salt okunur: girdi değişmez ==');
{
  const bookings = [bk('a', 'zirve', '2026-12-28', '2026-12-30')];
  const tasks = [task('t', 'zirve', '2026-12-27', { status: 'DONE' })];
  const before = JSON.stringify([bookings, tasks]);
  E.sortRows(E.filterRows(build(bookings, tasks), { quick: 'all', search: 'a' }, NOW.date), 'priority', NOW.date);
  check(JSON.stringify([bookings, tasks]) === before, 'K1. Rezervasyon ve temizlik kayıtları değiştirilmez');
}

console.log('\n== L. PR 2: ev hazır, yorum talebi, değerlendirme (phase145) ==');
{
  const OPS = (status) => ({ status: status || {}, requests: {}, notes: {} });
  const bks = [bk('yarin', 'zirve', '2026-12-29', '2026-12-31'), bk('uzak', 'seyir', '2027-01-10', '2027-01-12'),
    bk('kal', 'dogus', '2026-12-26', '2026-12-30'), bk('gec', 'seyir', '2026-12-20', '2026-12-24')];
  let rows = build(bks, [], { trackingStart: '2026-12-01' });
  check(rows.every(r => r.ready === 'UNKNOWN' && r.reviewRequest === 'UNKNOWN') && rows.every(r => !r.pending.includes('ready')),
    'L1. Takip verisi okunamadıysa (göç yok) ev hazır/yorum "bilinmiyor"; bekleyen sayılmaz');
  rows = build(bks, [], { trackingStart: '2026-12-01', ops: OPS() });
  check(byId(rows, 'yarin').ready === 'PENDING' && byId(rows, 'yarin').pending.includes('ready'), 'L2. Kayıt yok, giriş yarın: ev hazır "Bekliyor" (kayıt yok = hazır değil)');
  check(byId(rows, 'uzak').ready === 'NOT_YET', 'L3. Giriş uzaksa "zamanı gelmedi"');
  const devir = build([bk('once', 'zirve', '2026-12-25', '2026-12-28'), bk('bugun', 'zirve', '2026-12-28', '2026-12-30')], [], { trackingStart: '2026-12-01', ops: OPS(),
    accessTimes: { 'p-zirve': { checkIn: '15:00', checkOut: '11:00' } } }); // simdi 10:00, onceki misafir henuz cikmadi
  check(byId(devir, 'bugun').ready === 'PENDING' && byId(devir, 'bugun').cleaning === 'NOT_YET' && E.priorityGroup(byId(devir, 'bugun'), NOW.date) === 1,
    'L3b. Aynı gün devir, önceki misafir çıkmadan: ev hazır "Bekliyor" (en acil), temizlik "zamanı gelmedi"', [byId(devir, 'bugun').ready, byId(devir, 'bugun').cleaning]);
  check(byId(rows, 'kal').ready === 'NONE' && !byId(rows, 'kal').pending.includes('ready'), 'L4. Misafir girdikten sonra kayıt yoksa "—" (geriye dönük bekleyen değil)');
  check(byId(rows, 'gec').reviewRequest === 'PENDING' && byId(rows, 'gec').pending.includes('review') && byId(rows, 'kal').reviewRequest === 'NOT_YET',
    'L5. Yorum talebi çıkıştan sonra bekler; konaklama sürerken bekleyen değil');
  rows = build(bks, [], { trackingStart: '2026-12-01', ops: OPS({ yarin: { ready_state: 'READY', version: 1 }, gec: { review_state: 'REQUESTED', guest_rating: 'BAD', guest_rating_note: 'Gürültü', version: 2 } }) });
  check(byId(rows, 'yarin').ready === 'DONE' && byId(rows, 'gec').reviewRequest === 'DONE' && byId(rows, 'gec').guestRating === 'BAD' && byId(rows, 'gec').guestRatingNote === 'Gürültü',
    'L6. Kayıtlı değerler: Hazır, İstendi, Kötü + not');
  rows = build(bks, [], { trackingStart: '2026-12-01', ops: OPS({ yarin: { ready_state: 'NOT_READY', version: 3 } }) });
  check(byId(rows, 'yarin').ready === 'NOT_READY' && byId(rows, 'yarin').pending.includes('ready'), 'L7. Açıkça "hazır değil" işaretlenen ev öyle görünür ve bekleyen sayılır');
  rows = build(bks, [], { trackingStart: '2026-12-25', ops: OPS() });
  check(byId(rows, 'gec').ready === 'UNTRACKED' && byId(rows, 'gec').reviewRequest === 'UNTRACKED' && byId(rows, 'gec').pending.length === 0,
    'L8. Takip başlangıcından önce çıkış yapmış konaklama tamamlandı/gecikmiş görünmez');
  check(E.sortRows(build([bk('yarin', 'zirve', '2026-12-28', '2026-12-31')], [], { ops: OPS({ yarin: { ready_state: 'READY' } }) }), 'priority', NOW.date)
    .map(r => E.priorityGroup(r, NOW.date))[0] === 3, 'L9. Bugün giriş ve ev hazırsa en acil grupta değil (grup 3)');
}

console.log('\n== M. Özel istek son zamanı (onaylı kural) ==');
{
  const giris = '2026-12-30';
  const r1 = { id: 'r1', state: 'OPEN', created_at: '2026-12-20T09:00:00Z', due_at: null };
  const r2 = { id: 'r2', state: 'OPEN', created_at: '2026-12-30T14:00:00Z', due_at: null };  // 17:00 TR, giristen sonra
  const r3 = { id: 'r3', state: 'OPEN', created_at: '2026-12-20T09:00:00Z', due_at: '2026-12-29T09:00:00Z' }; // 12:00 TR
  const r4 = { id: 'r4', state: 'CANCELLED', created_at: '2026-12-20T09:00:00Z' };
  const r5 = { id: 'r5', state: 'DONE', created_at: '2026-12-20T09:00:00Z' };
  const due1 = E.requestDue(r1, giris, '15:00');
  check(due1 && due1.date === giris && due1.time === '15:00', 'M1. Girişten önce eklenen, son zamansız istek giriş saatinde beklenir', due1);
  check(E.requestDue(r2, giris, '15:00') === null, 'M2. Konaklama başladıktan sonra eklenen istek kendiliğinden gecikmiş sayılmaz (son zaman yok)');
  const due3 = E.requestDue(r3, giris, '15:00');
  check(due3 && due3.date === '2026-12-29' && due3.time === '12:00', 'M3. Verilen son zaman İstanbul saatine çevrilir', due3);
  const s = E.requestSummary([r1, r2, r3, r4, r5], giris, '15:00', { date: '2026-12-30', time: '16:00' });
  check(s.total === 4 && s.done === 1 && s.overdue === 2 && !s.items.find(x => x.id === 'r2').overdue, 'M4. "1/4 tamamlandı", 2 gecikti; iptal sayılmaz; sonradan eklenen gecikmez', s);
  const s2 = E.requestSummary([r1], giris, '15:00', { date: '2026-12-30', time: '14:59' });
  check(s2.overdue === 0, 'M5. Son zaman gelmeden gecikme yok');
  const rows = build([bk('a', 'zirve', '2026-12-26', '2026-12-30')], [], { trackingStart: '2026-12-01', ops: { status: {}, requests: { a: [{ id: 'q', state: 'OPEN', created_at: '2026-12-20T09:00:00Z' }] }, notes: { a: [{ id: 'n', state: 'OPEN', body: 'x' }] } } });
  const row = rows[0];
  check(row.requests.overdue === 1 && row.pending.includes('requests') && row.notes.open === 1, 'M6. Geciken istek bekleyen işlerde; açık not sayılır', row.pending);
  check(E.filterRows(rows, { requests: 'overdue' }, NOW.date).length === 1 && E.filterRows(rows, { notes: 'open' }, NOW.date).length === 1 && E.filterRows(rows, { ready: 'done' }, NOW.date).length === 0,
    'M7. Ayrıntılı filtre: geciken istek, açık not, ev hazır');
}

console.log('\n== N. Giriş/çıkış saati kaynağı (15:00 kök nedeni) ==');
{
  const b = [bk('a', 'zirve', '2027-01-05', '2027-01-07'), bk('b', 'seyir', '2027-01-05', '2027-01-07'), bk('c', 'dogus', '2027-01-05', '2027-01-07')];
  const rows = build(b, [], { accessTimes: {
    'p-zirve': { checkIn: '15:00', checkOut: '11:00', confirmKnown: true, confirmedAt: null },
    'p-seyir': { checkIn: '15:00', checkOut: '11:00', confirmKnown: true, confirmedAt: '2026-12-25T10:00:00Z' }
  }, defaultTimes: { checkIn: '16:00', checkOut: '10:00' } });
  check(byId(rows, 'a').timeSource.checkIn === 'unconfirmed' && byId(rows, 'a').checkInTime === '15:00', 'N1. Onaysız 15:00 "doğrulanmamış" etiketlenir; saat DEĞİŞTİRİLMEZ', byId(rows, 'a').timeSource);
  check(byId(rows, 'b').timeSource.checkIn === 'property', 'N2. Onaylanmış 15:00 mülk saatidir');
  check(byId(rows, 'c').checkInTime === '16:00' && byId(rows, 'c').timeSource.checkIn === 'tenant', 'N3. Mülkte saat yoksa işletme varsayılanı, öyle etiketlenir');
  const eski = build([b[0]], [], { accessTimes: { 'p-zirve': { checkIn: '15:00', checkOut: '11:00' } } });
  check(eski[0].timeSource.checkIn === 'property', 'N4. Onay bilgisi okunamıyorsa (göç yok) saat olduğu gibi gösterilir; uydurma etiket yok');
}

console.log(`\nbooking_ops_tracking_tests: ${pass} geçti, ${fail} kaldı`);
if (fail) process.exit(1);
