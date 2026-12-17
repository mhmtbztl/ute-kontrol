// Dovizli rezervasyon (phase133, Asama 1). Defter TL kalir; doviz girdisi
// financial_details.input.fx icinde durur, tahsilat kalani DOVIZ uzerinden hesaplanir,
// kur farki ayri satirdir ve ciroya girmez. Motor, form (sahte DOM) ve app.js'teki
// tahsilat ozeti (bookingCollectionSummary) gercek kaynaktan olculur.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Fx = require('./booking_fx');
const Finance = require('./booking_finance');

let failed = 0, passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('[PASS] ' + name); }
  catch (e) { failed++; console.error('[FAIL] ' + name + ': ' + e.message); }
}

// --- Motor -------------------------------------------------------------------
test('X1 kur: virgul kabul, bos/0/negatif/1000 ustu null (uydurulmaz)', () => {
  assert.equal(Fx.parseRate('36,85'), 36.85);
  assert.equal(Fx.parseRate(42.1234567), 42.123457);
  for (const v of ['', null, undefined, '0', '-3', 'abc', '1001']) assert.equal(Fx.parseRate(v), null, String(v));
});
test('X2 yalniz EUR/USD/GBP yabanci; TRY degil', () => {
  assert.deepEqual(Fx.FOREIGN, ['EUR', 'USD', 'GBP']);
  assert.equal(Fx.isForeign('eur'), true);
  assert.equal(Fx.isForeign('TRY'), false);
  assert.equal(Fx.isForeign('CHF'), false);
});
test('X3 girdinin para alanlari cevrilir; temizlik maliyeti (TL) ve oranlar degismez', () => {
  const input = { amount: 1000, cleanFee: 50, discount: 20, commission: 150, paymentCommission: 10, netAmount: 830,
    cleanCost: 2500, commissionRate: 15, extras: [{ id: 'e1', name: 'Transfer', amount: 40 }],
    tax: { enabled: true, vat: { amount: 12.5, cleaningAmount: '', platformCollected: 'none', businessLiability: 7 } }, fx: { eski: true } };
  const out = Fx.scaleFinanceInput(input, 36.85);
  assert.equal(out.amount, 36850);
  assert.equal(out.cleanFee, 1842.5);
  assert.equal(out.discount, 737);
  assert.equal(out.commission, 5527.5);
  assert.equal(out.paymentCommission, 368.5);
  assert.equal(out.netAmount, 30585.5);
  assert.equal(out.cleanCost, 2500, 'personel maliyeti TL girilir');
  assert.equal(out.commissionRate, 15);
  assert.equal(out.extras[0].amount, 1474);
  assert.equal(out.tax.vat.amount, 460.63);
  assert.equal(out.tax.vat.cleaningAmount, '');
  assert.equal(out.tax.vat.platformCollected, 'none');
  assert.equal(out.tax.vat.businessLiability, 257.95);
  assert.equal('fx' in out, false);
  assert.equal(input.amount, 1000, 'girdi degismez');
});
test('X4 kalan doviz uzerinden; kur farki ayri, ciroya girmez', () => {
  const fx = { currency: 'EUR', rate: 36, due: 1000 };
  const c = Fx.collection(fx, [
    { amount: 11000, currency: 'EUR', original_amount: 300, fx_rate: 36.6667 }, // kur yukseldi
    { amount: 14000, currency: 'EUR', original_amount: 400, fx_rate: 35 }       // kur dustu
  ], false);
  assert.equal(c.collected, 700);
  assert.equal(c.remaining, 300);
  assert.equal(c.remainingTl, 10800, 'kalan rezervasyon kuruyla');
  assert.equal(c.collectedTl, 25000);
  assert.equal(c.fxDiff, 25000 - 25200);
  assert.equal(c.overpaid, 0);
});
test('X5 TL girilmis odeme rezervasyon kuruyla dovize cevrilir (kur farki yok)', () => {
  const c = Fx.collection({ currency: 'USD', rate: 40, due: 500 }, [{ amount: 8000 }], false);
  assert.equal(c.collected, 200);
  assert.equal(c.remaining, 300);
  assert.equal(c.fxDiff, 0);
});
test('X6 fazla tahsilat ve iptal', () => {
  const fazla = Fx.collection({ currency: 'GBP', rate: 50, due: 100 }, [{ amount: 6000, currency: 'GBP', original_amount: 120, fx_rate: 50 }], false);
  assert.equal(fazla.remaining, 0);
  assert.equal(fazla.overpaid, 20);
  const iptal = Fx.collection({ currency: 'GBP', rate: 50, due: 100 }, [], true);
  assert.equal(iptal.due, null);
  assert.equal(iptal.remaining, null);
});
test('X7 bookingFxOf: yalniz gecerli doviz bilgisi', () => {
  assert.equal(Fx.bookingFxOf({ financialDetails: { input: {} } }), null);
  assert.equal(Fx.bookingFxOf({ financialDetails: { input: { fx: { currency: 'TRY', rate: 1 } } } }), null);
  assert.equal(Fx.bookingFxOf({ financialDetails: { input: { fx: { currency: 'EUR', rate: 0 } } } }), null);
  assert.equal(Fx.bookingFxOf({ financial_details: { input: { fx: { currency: 'EUR', rate: 36 } } } }).currency, 'EUR');
});
test('X8 bicim: doviz sembolu ve TL', () => {
  assert.equal(Fx.format(1200, 'EUR'), '1.200 €');
  assert.equal(Fx.format(44220.5, 'TRY'), '44.220,5 TL');
  assert.equal(Fx.format(null, 'EUR'), '—');
});

test('X9 tek odemenin kur farki: odeme TL\'si − rezervasyon kurundaki karsiligi', () => {
  const fx = { currency: 'EUR', rate: 36 };
  assert.equal(Fx.paymentFxDiff({ currency: 'EUR', original_amount: 500, amount: 18500 }, fx), 500);
  assert.equal(Fx.paymentFxDiff({ currency: 'EUR', original_amount: 100, amount: 3550 }, fx), -50);
  assert.equal(Fx.paymentFxDiff({ amount: 1000 }, fx), 0, 'TL odeme fark uretmez');
  assert.equal(Fx.paymentFxDiff({ currency: 'USD', original_amount: 10, amount: 340 }, fx), 0, 'farkli doviz fark uretmez');
});

test('X10 donem kur farki odeme tarihine gore; toplam = rezervasyon duzeyindeki fark', () => {
  const b = { id: 'b1', financialDetails: { input: { fx: { currency: 'EUR', rate: 36, due: 1000 } } } };
  const odemeler = [
    { booking_id: 'b1', paid_on: '2026-11-30', currency: 'EUR', original_amount: 200, amount: 7400 },
    { booking_id: 'b1', paid_on: '2026-12-02', currency: 'EUR', original_amount: 500, amount: 18500 },
    { booking_id: 'b1', paid_on: '2026-12-05', currency: 'EUR', original_amount: 100, amount: 3550 },
    { booking_id: 'b1', paid_on: '2026-12-05', amount: 1000 }
  ];
  const d = Fx.periodFxDiff(odemeler, [b], '2026-12-01', '2026-12-31');
  assert.deepEqual([d.total, d.gain, d.loss, d.count, d.unknown], [450, 500, -50, 2, 0]);
  const hepsi = Fx.periodFxDiff(odemeler, [b], null, null);
  assert.equal(hepsi.total, Fx.collection(b.financialDetails.input.fx, odemeler, false).fxDiff, 'donemler toplami rezervasyon farkina esit');
});

test('X11 rezervasyonu ya da kuru bulunamayan dovizli odemede fark uydurulmaz', () => {
  const d = Fx.periodFxDiff([{ booking_id: 'yok', paid_on: '2026-12-02', currency: 'EUR', original_amount: 10, amount: 370 },
    { booking_id: 'tl', paid_on: '2026-12-02', currency: 'EUR', original_amount: 10, amount: 370 }], [{ id: 'tl' }], '2026-12-01', '2026-12-31');
  assert.deepEqual([d.total, d.count, d.unknown], [0, 0, 2]);
});

// --- Form (sahte DOM) -------------------------------------------------------
function loadForm(lookup) {
  const els = {};
  const el = id => els[id] || (els[id] = { id, value: '', checked: false, readOnly: false, required: false, textContent: '', hidden: false, children: [], innerHTML: '',
    dataset: {}, classList: { toggle() {} }, setAttribute() {}, querySelectorAll: () => [], closest: () => null });
  el('resChannel').value = 'DIRECT';
  el('resTaxEnabled');
  const ctx = {
    console, Number, String, Object, Array, JSON, Math, Error, Set,
    BookingFinance: Finance, BookingFx: Fx,
    document: { getElementById: el, querySelectorAll: () => [] },
    appData: { tenantSettings: {}, villas: {}, expenses: [], bookings: [] },
    activeTenant: { role: 'owner' },
    getChannelCommissionRate: c => ({ AIRBNB: 15 }[String(c).toUpperCase()] || 0),
    calculateNightsBetween: () => 4,
    escapeHtml: s => String(s),
    canManageTenantRole: () => true,
    calculateLivePreview: () => {},
    renderResCalendar: () => {},
    getTodayStr: () => '2026-12-16',
    lookupTcmbRate: lookup || (() => Promise.resolve(null))
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'booking_finance_ui.js'), 'utf8')
    + '\n;this.__ui = { read: readExtendedBookingEconomics, setMode: setBookingEntryMode, init: initBookingFinanceForm, currency: handleBookingCurrencyChange, rateInput: handleBookingFxRateInput };', ctx);
  ctx.__ui.init(null);
  return { ui: ctx.__ui, el };
}

test('F1 yeni rezervasyon TL acilir, kur alani gizli', () => {
  const { el } = loadForm();
  assert.equal(el('resCurrency').value, 'TRY');
  assert.equal(el('resFxRateGroup').hidden, true);
});
test('F2 EUR secilip kur yazilmazsa kayit durur (kur uydurulmaz)', () => {
  const { ui, el } = loadForm();
  el('resCurrency').value = 'EUR';
  ui.currency();
  assert.equal(el('resFxRateGroup').hidden, false);
  el('resNetAmount').value = '1200';
  assert.throws(() => ui.read(), /Kuru yazın/);
});
test('F3 EUR 1.200 net, kur 36,85: defter TL, doviz girdisi fx icinde', () => {
  const { ui, el } = loadForm();
  el('resCurrency').value = 'EUR';
  ui.currency();
  el('resFxRate').value = '36,85';
  el('resNetAmount').value = '1200';
  el('resCleanCost').value = '2500';
  const e = ui.read();
  assert.equal(e.financeInput.amount, 44220);
  assert.equal(e.financeInput.cleanCost, '2500', 'temizlik maliyeti TL kalir');
  assert.equal(e.otaComm, 0);
  assert.deepEqual({ ...e.financeInput.fx, input: undefined }, { currency: 'EUR', rate: 36.85, rateDate: '2026-12-16', due: 1200, input: undefined });
  assert.equal(e.financeInput.fx.input.amount, 1200);
  assert.equal(e.financeResult.gross, 44220);
});
test('F4 komisyonlu kanal: tahsil edilecek doviz = brut − komisyon (dovizde)', () => {
  const { ui, el } = loadForm();
  el('resChannel').value = 'AIRBNB';
  el('resCurrency').value = 'USD';
  ui.currency();
  el('resFxRate').value = '40';
  ui.setMode('GROSS');
  el('resGross').value = '1000';
  const e = ui.read();
  assert.equal(e.financeInput.fx.due, 850);
  assert.equal(e.financeInput.amount, 40000);
  assert.equal(e.financeInput.commission, 6000);
  assert.equal(Finance.money(e.financeResult.gross - e.financeResult.commission), 34000);
});
test('F5 kayitli dovizli rezervasyon doviz tutarlariyla acilir; kur degismezse tarih korunur', () => {
  const { ui, el } = loadForm();
  const fxInput = { amount: 1000, cleanFee: 0, discount: 50, commission: 150, paymentCommission: 0, commissionMode: 'amount', commissionRate: 15, entryMode: 'GROSS', tax: { enabled: false }, extras: [] };
  const input = { ...Fx.scaleFinanceInput(fxInput, 36), fx: { currency: 'EUR', rate: 36, rateDate: '2026-11-01', due: 800, input: fxInput } };
  ui.init({ id: 'b9', discount: 1800, gross: 36000, financialDetails: { input } });
  assert.equal(el('resCurrency').value, 'EUR');
  assert.equal(el('resFxRate').value, 36);
  assert.equal(el('resGross').value, 1000);
  assert.equal(el('resDiscount').value, 50);
  assert.equal(el('resCommission').value, 150);
  const e = ui.read();
  assert.equal(e.financeInput.fx.rateDate, '2026-11-01');
  assert.equal(e.financeInput.amount, 36000);
  el('resFxRate').value = '37';
  assert.equal(ui.read().financeInput.fx.rateDate, '2026-12-16', 'kur degisince tarih bugun');
});

// --- Tahsilat ozeti (app.js gercek fonksiyonu) --------------------------------
test('S1 bookingCollectionSummary dovizli kayitta kalani dovizden, TL kalani rezervasyon kurundan verir', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8').replace(/\r\n/g, '\n');
  const bas = src.indexOf('function bookingCollectionSummary(');
  const son = src.indexOf('\n}\n', bas);
  assert.ok(bas > 0 && son > bas);
  const ctx = { BookingFx: Fx, roundMoney: n => Math.round(n * 100) / 100, appData: { bookingPayments: [
    { booking_id: 'b1', amount: 18500, currency: 'EUR', original_amount: 500, fx_rate: 37, paid_on: '2026-12-01' }
  ] }, Number, String, Math };
  vm.createContext(ctx);
  vm.runInContext(src.slice(bas, son + 2) + '\nthis.f = bookingCollectionSummary;', ctx);
  const booking = { id: 'b1', gross: 36000, discount: 0, otaComm: 0, status: 'CONFIRMED',
    financialDetails: { input: { fx: { currency: 'EUR', rate: 36, due: 1000, input: { amount: 1000 } } } } };
  const c = ctx.f(booking);
  assert.equal(c.fx.remaining, 500);
  assert.equal(c.remaining, 18000, 'listedeki TL kalan rezervasyon kuruyla');
  assert.equal(c.paid, 18500);
  assert.equal(c.fx.fxDiff, 500);
  assert.equal(c.due, 36000, 'ciro TL karsiligi degismez');
  const tl = ctx.f({ id: 'b2', gross: 1000, discount: 0, otaComm: 100, status: 'CONFIRMED' });
  assert.equal(tl.fx, undefined);
  assert.equal(tl.remaining, 900);
});

// --- Asama 2: TCMB kuru otomatik (sahte okuma) ---------------------------------
async function atest(name, fn) {
  try { await fn(); passed++; console.log('[PASS] ' + name); }
  catch (e) { failed++; console.error('[FAIL] ' + name + ': ' + e.message); }
}
(async () => {
  await atest('A1 EUR secilince TCMB alis kuru (giris gunu) alana gelir, kaynak yazilir', async () => {
    const sorgu = [];
    const { ui, el } = loadForm((c, d) => { sorgu.push(c + ' ' + d); return Promise.resolve({ rate: 36.85, bulletinDate: '2026-12-15' }); });
    el('resCurrency').value = 'EUR';
    ui.currency();
    await new Promise(r => setImmediate(r));
    assert.deepEqual(sorgu, ['EUR 2026-12-16']);
    assert.equal(el('resFxRate').value, '36,85');
    assert.match(el('resFxRateSource').textContent, /TCMB döviz alış kuru · 15\.12\.2026 bülteni/);
    el('resNetAmount').value = '1000';
    assert.equal(ui.read().financeInput.fx.rate, 36.85);
  });
  await atest('A2 TCMB kuru yoksa alan bos kalir ve elle yazilmasi istenir (uydurulmaz)', async () => {
    const { ui, el } = loadForm(() => Promise.resolve(null));
    el('resCurrency').value = 'USD';
    ui.currency();
    await new Promise(r => setImmediate(r));
    assert.equal(el('resFxRate').value, '');
    assert.match(el('resFxRateSource').textContent, /bulunamadı; kuru elle yazın/);
  });
  await atest('A3 elle yazilan kur TCMB yaniti gelince ezilmez', async () => {
    let coz;
    const { ui, el } = loadForm(() => new Promise(r => { coz = r; }));
    el('resCurrency').value = 'EUR';
    ui.currency();
    el('resFxRate').value = '37,5';
    ui.rateInput();
    coz({ rate: 36.85, bulletinDate: '2026-12-15' });
    await new Promise(r => setImmediate(r));
    assert.equal(el('resFxRate').value, '37,5');
    assert.equal(el('resFxRateSource').textContent, 'Elle girildi.');
  });
  await atest('A4 para birimi degisince eski dovizin kuru tasinmaz', async () => {
    const { ui, el } = loadForm(c => Promise.resolve(c === 'EUR' ? { rate: 36.85, bulletinDate: '2026-12-15' } : null));
    el('resCurrency').value = 'EUR';
    ui.currency();
    await new Promise(r => setImmediate(r));
    el('resCurrency').value = 'GBP';
    ui.currency();
    await new Promise(r => setImmediate(r));
    assert.equal(el('resFxRate').value, '', 'EUR kuru GBP icin kullanilmaz');
  });
  await atest('A5 kayitli dovizli rezervasyonun kuru TCMB ile degistirilmez', async () => {
    let cagrildi = 0;
    const { ui, el } = loadForm(() => { cagrildi++; return Promise.resolve({ rate: 99, bulletinDate: '2026-12-15' }); });
    const fxInput = { amount: 1000, cleanFee: 0, discount: 0, commission: 0, paymentCommission: 0, commissionMode: 'amount', entryMode: 'GROSS', tax: { enabled: false }, extras: [] };
    ui.init({ id: 'b7', discount: 0, financialDetails: { input: { ...Fx.scaleFinanceInput(fxInput, 36), fx: { currency: 'EUR', rate: 36, rateDate: '2026-11-01', due: 1000, input: fxInput } } } });
    ui.currency();
    await new Promise(r => setImmediate(r));
    assert.equal(Number(el('resFxRate').value), 36);
    assert.equal(cagrildi, 0);
    assert.match(el('resFxRateSource').textContent, /Kayıtlı kur · 01\.11\.2026/);
  });
  await atest('A6 app.js: ilk tahsilat odeme gunu farkliysa o gunun TCMB kuruyla, tahsilat formu odeme tarihine gore', async () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
    assert.match(src, /if \(fx && paidOn !== fx\.rateDate\) \{\s*const tcmb = await lookupTcmbRate\(fx\.currency, paidOn\);/);
    assert.match(src, /amount: fx \? BookingFx\.toTl\(tutar, odemeKuru\)/);
    assert.match(src, /id="bookingPaymentDate" class="form-control" type="date" data-onchange="refreshBookingPaymentFxRate\(\)"/);
  });
  console.log(`\nTEST SUMMARY: ${passed} / ${passed + failed} TESTS PASSED`);
  if (failed) process.exit(1);
})();
