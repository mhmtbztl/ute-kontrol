// TCMB kur bulteni (dovizli rezervasyon, Asama 2). Ayristirma gercek bulten bicimiyle
// (15.12.2026 today.xml'den kisaltilmis), adres, "tarihten onceki en yakin bulten" secimi
// ve worker'in gun sayisi kapisi. Kur uydurulmaz: bulunamazsa null.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const T = require('./tcmb_rates');

let failed = 0, passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('[PASS] ' + name); }
  catch (e) { failed++; console.error('[FAIL] ' + name + ': ' + e.message); }
}

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<?xml-stylesheet type="text/xsl" href="isokur.xsl"?>
<Tarih_Date Tarih="15.12.2026" Date="12/15/2026"  Bulten_No="2026/236" >
	<Currency CrossOrder="0" Kod="USD" CurrencyCode="USD">
			<Unit>1</Unit>
			<Isim>ABD DOLARI</Isim>
			<ForexBuying>51.1632</ForexBuying>
			<ForexSelling>51.2554</ForexSelling>
	</Currency>
	<Currency CrossOrder="1" Kod="AUD" CurrencyCode="AUD">
			<Unit>1</Unit>
			<ForexBuying>32.9137</ForexBuying>
			<ForexSelling>33.1283</ForexSelling>
	</Currency>
	<Currency CrossOrder="9" Kod="EUR" CurrencyCode="EUR">
			<Unit>1</Unit>
			<ForexBuying>59.8743</ForexBuying>
			<ForexSelling>59.9822</ForexSelling>
	</Currency>
	<Currency CrossOrder="10" Kod="GBP" CurrencyCode="GBP">
			<Unit>1</Unit>
			<ForexBuying></ForexBuying>
			<ForexSelling>68.1</ForexSelling>
	</Currency>
	<Currency CrossOrder="12" Kod="JPY" CurrencyCode="JPY">
			<Unit>100</Unit>
			<ForexBuying>33.1</ForexBuying>
	</Currency>
</Tarih_Date>`;

test('T1 bulten ayristirilir: tarih basliktan, yalniz EUR/USD/GBP, alis kuru', () => {
  const b = T.parseBulletin(XML);
  assert.equal(b.bulletinDate, '2026-12-15');
  assert.deepEqual(b.rates, [
    { currency: 'USD', forexBuying: 51.1632, forexSelling: 51.2554 },
    { currency: 'EUR', forexBuying: 59.8743, forexSelling: 59.9822 }
  ]);
});
test('T2 alis kuru bos olan doviz (GBP) atlanir; uydurulmaz', () => {
  assert.equal(T.parseBulletin(XML).rates.some(r => r.currency === 'GBP'), false);
});
test('T3 taninmayan bicim (HTML hata sayfasi) null', () => {
  assert.equal(T.parseBulletin('<html><body>404</body></html>'), null);
  assert.equal(T.parseBulletin(''), null);
});
test('T4 bulten adresi TCMB arsiv bicimi', () => {
  assert.equal(T.bulletinUrl('2026-12-05'), 'https://www.tcmb.gov.tr/kurlar/202612/05122026.xml');
});
const rows = [
  { bulletin_date: '2026-12-11', currency: 'EUR', forex_buying: '59.1' }, // Cuma
  { bulletin_date: '2026-12-14', currency: 'EUR', forex_buying: '59.6' }, // Pazartesi
  { bulletin_date: '2026-12-14', currency: 'USD', forex_buying: '51.0' }
];
test('T5 hafta sonu tarihi icin onceki en yakin bulten (Cuma)', () => {
  assert.deepEqual(T.pickRate(rows, 'EUR', '2026-12-13'), { rate: 59.1, bulletinDate: '2026-12-11' });
});
test('T6 ayni gunun bulteni varsa o; gelecek bulten kullanilmaz', () => {
  assert.deepEqual(T.pickRate(rows, 'eur', '2026-12-14'), { rate: 59.6, bulletinDate: '2026-12-14' });
  assert.equal(T.pickRate(rows, 'EUR', '2026-12-10'), null);
});
test('T7 10 gunden eski bulten kullanilmaz; bilinmeyen doviz ve gecersiz tarih null', () => {
  assert.equal(T.pickRate(rows, 'EUR', '2026-12-25'), null);
  assert.equal(T.pickRate(rows, 'CHF', '2026-12-14'), null);
  assert.equal(T.pickRate(rows, 'EUR', '14.12.2026'), null);
  assert.equal(T.pickRate([{ bulletin_date: '2026-12-14', currency: 'EUR', forex_buying: '0' }], 'EUR', '2026-12-14'), null);
});
test('T8 worker gun sayisini yalniz rakamla kabul eder; girdi komuta gomulmez', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'fx_rates_worker.js'), 'utf8');
  assert.match(src, /\/\^\\d\+\$\/\.test/);
  assert.match(src, /n < 1 \|\| n > 800/);
  const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'fx-rates.yml'), 'utf8');
  assert.match(wf, /FX_DAYS: \$\{\{ github\.event\.inputs\.days/);
  assert.doesNotMatch(wf, /run:[^\n]*inputs\./, 'girdi run satirina gomulmez');
  assert.match(wf, /permissions:\s*\n\s*contents: read/);
});
test('T9 worker phase137 yokken 0 ile cikar (once kod, sonra goc kirilmaz)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'fx_rates_worker.js'), 'utf8');
  assert.match(src, /PGRST205[\s\S]{0,200}phase137 uygulanmadi[\s\S]{0,40}return;/);
});

console.log(`\nTEST SUMMARY: ${passed} / ${passed + failed} TESTS PASSED`);
if (failed) process.exit(1);
