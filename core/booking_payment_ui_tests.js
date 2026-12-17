/** A3-G4 — rezervasyon tahsilat UI ve motor sozlesmesi. */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const APP = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8').replace(/\r\n?/g, '\n');
let engine = null;
try { engine = require('./booking_payment_engine'); } catch (_) {}
let passed = 0, failed = 0;
const check = (condition, name, detail) => condition
  ? (passed++, console.log(`[PASS] ${name}`))
  : (failed++, console.error(`[FAIL] ${name}\n       ${detail}`));

try {
  check(!!engine, 'A1. Tahsilat motoru var', 'core/booking_payment_engine.js yuklenemedi');
  if (engine) {
    const rows = [
      { paid_on: '2026-09-30', amount: 1000 },
      { paid_on: '2026-10-01', amount: 2500 },
      { paid_on: '2026-10-31', amount: 500 },
      { paid_on: '2026-11-01', amount: 9000 }
    ];
    check(engine.totalCollections(rows, '2026-10-01', '2026-10-31') === 3000,
      'A2. Toplam tahsilat odeme tarihine gore hesaplanir', engine.totalCollections(rows, '2026-10-01', '2026-10-31'));
    check(engine.kindLabel('DEPOSIT') === 'Kapora' && engine.kindLabel('INTERIM') === 'Ara ödeme' && engine.kindLabel('BALANCE') === 'Kalan',
      'A3. Odeme turleri kullanici dilindedir', 'tur etiketleri eksik');
    // A4–A7: Alinan tahsilatin konaklamaya gore dagilimi (kullanici 17.12.2026).
    const rez = [
      { id: 'b-now', checkIn: '2026-12-10', checkOut: '2026-12-14' },
      { id: 'b-edge', checkIn: '2026-11-29', checkOut: '2026-12-02' },
      { id: 'b-fut', checkIn: '2027-02-01', checkOut: '2027-02-05' },
      { id: 'b-past', checkIn: '2026-11-20', checkOut: '2026-11-25' },
      { id: 'b-out', checkIn: '2026-11-28', checkOut: '2026-12-01' }
    ];
    const od = [
      { booking_id: 'b-now', paid_on: '2026-12-05', amount: 1000, method: 'CASH' },
      { booking_id: 'b-edge', paid_on: '2026-12-01', amount: 200, method: 'CARD' },
      { booking_id: 'b-fut', paid_on: '2026-12-03', amount: 3000, method: 'BANK_TRANSFER' },
      { booking_id: 'b-past', paid_on: '2026-12-17', amount: 500, method: 'CASH' },
      { booking_id: 'b-out', paid_on: '2026-12-02', amount: 50 },
      { booking_id: 'yok', paid_on: '2026-12-09', amount: 70 },
      { booking_id: 'b-now', paid_on: '2026-11-30', amount: 9999 }
    ];
    const d = engine.collectionsByStay(od, rez, '2026-12-01', '2026-12-31');
    const kova = Object.fromEntries(d.buckets.map(b => [b.relation, b.amount]));
    check(d.total === engine.totalCollections(od, '2026-12-01', '2026-12-31') && d.count === 6,
      'A4. Konaklama dagilimi toplami donem tahsilatiyla birebir aynidir (aralik disi odeme girmez)', JSON.stringify(d.buckets));
    check(kova.current === 1200 && kova.future === 3000 && kova.past === 550 && kova.unknown === 70,
      'A5. Bu donem / ileri tarihli / gecmis / rezervasyonu bulunamayan ayri; cikis gunu gece sayilmaz', JSON.stringify(kova));
    const d2 = engine.collectionsByStay([...od, { booking_id: 'b-fut', paid_on: '2026-11-15', amount: 400, method: 'CASH' }], rez, '2026-11-01', '2026-12-31');
    check(d2.byPaymentMonth.map(m => `${m.month}:${m.amount}`).join('|') === '2026-11:10399|2026-12:4820'
      && d2.byPaymentMonth[1].stays.map(s => s.stayMonth || '—').join('|') === '2026-11|2026-12|2027-02|—',
      'A6. Cok aylik aralikta once odeme ayi, altinda konaklama ayi (bilinmeyen en sonda)', JSON.stringify(d2.byPaymentMonth));
    const aralik = d.byPaymentMonth[0].stays.find(s => s.stayMonth === '2027-02');
    check(aralik && aralik.relation === 'future' && aralik.methods.map(r => r.label).join('|') === 'Havale/EFT',
      'A7. Konaklama ayi satiri yontem dagilimini tasir', JSON.stringify(aralik));
  }
  check(/checkOut < getTodayStr\(\) && paidOn === getTodayStr\(\) && tarihAlani\?\.dataset\?\.chosen !== '1'/.test(APP)
    && /function markBookingDepositDateChosen/.test(APP) && /gecmisKonaklama \? '' : getTodayStr\(\)/.test(APP),
    'B0. Gecmis konaklamaya girilen odemede tarih bugun varsayilmaz (form ve panel)', 'koruma yok');
  check(/bookingPayments/.test(APP) && /bookingPaymentBalances/.test(APP),
    'B1. Odeme ve sunucu bakiye gorunumu istemci verisine yuklenir', 'appData koleksiyonlari yok');
  check(/function saveBookingPayment/.test(APP) && /from\('booking_payments'\)\.insert/.test(APP),
    'B2. SidePanel odeme ekleme yolu vardir', 'saveBookingPayment yok');
  check(/booking_payment_balances/.test(APP) && /\.remaining/.test(APP),
    'B3. Kalan sunucu gorunumundeki remaining alanindan okunur', 'remaining gorunumu kullanilmiyor');
  check(/canManageTenantRole/.test(APP) && /deleteBookingPayment/.test(APP),
    'B4. Odeme silme arayuzu yonetim rolune kapilidir', 'silme rol kapisi yok');
  check(/BOOKING_HAS_PAYMENTS/.test(APP) && /Ödemesi bulunan rezervasyon/.test(APP),
    'B5. Rezervasyon silme korumasi anlasilir mesaja cevrilir', 'dost hata mesaji yok');
} catch (error) {
  failed++;
  console.error(`[FAIL] Beklenmeyen hata\n       ${error && error.stack}`);
} finally {
  console.log('\n=============================================================================');
  console.log(`TEST SUMMARY: ${passed} / ${passed + failed} TESTS PASSED (${failed} FAILED)`);
  console.log('=============================================================================');
  if (failed > 0) process.exit(1);
}
