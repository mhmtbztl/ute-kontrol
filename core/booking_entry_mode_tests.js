// K-05 (b): rezervasyon formunda Net | Brut tutar girisi.
// Motor (amountFromNet) ve formun gercek fonksiyonlari sahte DOM ile olculur:
// net girildiginde komisyon bir kez kullanilir, ikinci kez dusulmez; gercek
// kesinti elle duzeltilince net sabit kalir; belirsiz eski kayit donusturulmez.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Finance = require('./booking_finance');

let failed = 0, passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('[PASS] ' + name); }
  catch (e) { failed++; console.error('[FAIL] ' + name + ': ' + e.message); }
}
const netOf = (input, amount, rate) => {
  const r = Finance.calculate({ ...input, amount, commission: 0 });
  return Finance.money(r.gross - Finance.money(Finance.commissionBase(r, input.commissionBasis) * rate / 100));
};

// --- Motor -------------------------------------------------------------------
test('E1 net 10.000, %15 brut matrah: brut 11.764,71 ve net birebir', () => {
  const a = Finance.amountFromNet({}, 10000, 15);
  assert.equal(a, 11764.71);
  assert.equal(netOf({}, a, 15), 10000);
});
test('E2 indirim ve temizlik ucreti brutun icinde kalir', () => {
  const input = { discount: 500, cleanFee: 1500 };
  const a = Finance.amountFromNet(input, 8450.33, 15.5);
  assert.equal(netOf(input, a, 15.5), 8450.33);
});
test('E3 oran 0 (dogrudan kanal): brut = net + indirim', () => {
  assert.equal(Finance.amountFromNet({ discount: 250 }, 10000, 0), 10250);
});
const profile = { dateBasis: 'checkIn', validFrom: '2020-01-01', validTo: '2040-12-31',
  vat: { rate: 10, room: true, cleaning: true, includesOther: false },
  accommodation: { rate: 2, room: true, cleaning: false, includesOther: false } };
const tax = mode => ({ enabled: true, mode, profile, vat: { platformCollected: 'none', businessLiability: 'all' }, accommodation: { platformCollected: 'none', businessLiability: 'all' } });
test('E4 vergi eklenen fiyat + vergi haric matrah: net birebir', () => {
  const input = { cleanFee: 1000, checkIn: '2031-01-01', tax: tax('exclusive'), commissionBasis: 'excluding_tax' };
  assert.equal(netOf(input, Finance.amountFromNet(input, 30000, 15), 15), 30000);
});
test('E5 vergi dahil fiyat + oda matrahi: net birebir', () => {
  const input = { discount: 250, cleanFee: 1000, checkIn: '2031-01-01', tax: tax('inclusive'), commissionBasis: 'room' };
  assert.equal(netOf(input, Finance.amountFromNet(input, 30000.07, 15.5), 15.5), 30000.07);
});
test('E6 gecersiz oran reddedilir', () => {
  assert.throws(() => Finance.amountFromNet({}, 1000, 100), /Komisyon oranı/);
  assert.throws(() => Finance.amountFromNet({}, 1000, -1), /Komisyon oranı/);
});

// --- Form (sahte DOM) -------------------------------------------------------
function loadForm({ channel = 'AIRBNB', settings = {} } = {}) {
  const els = {};
  const el = id => els[id] || (els[id] = { id, value: '', checked: false, readOnly: false, required: false, textContent: '', hidden: false, children: [], innerHTML: '',
    dataset: {}, classList: { toggle() {} }, setAttribute() {}, querySelectorAll: () => [], closest: () => null });
  el('resChannel').value = channel;
  const ctx = {
    console, Number, String, Object, Array, JSON, Math, Error, Set,
    BookingFinance: Finance,
    document: { getElementById: el, querySelectorAll: () => [] },
    appData: { tenantSettings: settings, villas: {}, expenses: [], bookings: [] },
    activeTenant: { role: 'owner' },
    getChannelCommissionRate: c => ({ AIRBNB: 15, BOOKING: 18 }[String(c).toUpperCase()] || 0),
    calculateNightsBetween: () => 4,
    escapeHtml: s => String(s),
    canManageTenantRole: () => true,
    calculateLivePreview: () => {},
    renderResCalendar: () => {}
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'booking_finance_ui.js'), 'utf8')
    + '\n;this.__ui = { read: readExtendedBookingEconomics, setMode: setBookingEntryMode, init: initBookingFinanceForm,'
    + ' mode: () => bookingEntryMode, setCommMode: m => { bookingFinanceCommissionMode = m; }, channelMode: bookingChannelEntryMode };', ctx);
  ctx.__ui.init(null);
  return { ui: ctx.__ui, el };
}

test('F1 yeni rezervasyon varsayilan Net; net alani zorunlu, brut salt okunur', () => {
  const { ui, el } = loadForm();
  assert.equal(ui.mode(), 'NET');
  assert.equal(el('resNetAmount').required, true);
  assert.equal(el('resGross').readOnly, true);
});
test('F2 Net girisi: brut kanal oranindan bulunur, komisyon bir kez dusulur', () => {
  const { ui, el } = loadForm();
  el('resNetAmount').value = '10000';
  const e = ui.read();
  assert.equal(e.financeInput.entryMode, 'NET');
  assert.equal(e.financeInput.amount, 11764.71);
  assert.equal(e.financeInput.commission, 1764.71);
  assert.equal(Finance.money(e.financeResult.gross - e.financeResult.commission), 10000, 'net rezervasyon geliri girilen net');
  assert.equal(el('resGross').value, 11764.71, 'brut alani otomatik yazilir');
  assert.equal(e.financeInput.commissionMode, 'rate');
  assert.equal(e.financeInput.commissionRate, 15);
});
test('F3 gercek kesinti elle duzeltilince net sabit kalir, oran yeniden bulunur', () => {
  const { ui, el } = loadForm();
  el('resNetAmount').value = '10000';
  ui.setCommMode('amount');
  el('resCommission').value = '1900';
  const e = ui.read();
  assert.equal(e.financeInput.amount, 11900);
  assert.equal(e.financeInput.commission, 1900);
  assert.equal(Finance.money(e.financeResult.gross - e.financeResult.commission), 10000);
  assert.equal(e.financeInput.commissionRate, 15.97);
});
test('F4 Brut girisi: net alani hesaplanir, entryMode GROSS', () => {
  const { ui, el } = loadForm();
  ui.setMode('GROSS');
  assert.equal(el('resGross').required, true);
  assert.equal(el('resNetAmount').readOnly, true);
  el('resGross').value = '20000';
  const e = ui.read();
  assert.equal(e.financeInput.entryMode, 'GROSS');
  assert.equal(e.financeInput.commission, 3000);
  assert.equal(el('resNetAmount').value, 17000);
});
test('F5 kanal ayari Brut ise yeni kayit Brut acilir', () => {
  const { ui } = loadForm({ channel: 'BOOKING', settings: { booking_entry_modes: { BOOKING: 'GROSS' } } });
  assert.equal(ui.mode(), 'GROSS');
  assert.equal(ui.channelMode('AIRBNB'), 'NET', 'ayarsiz kanal Net');
});
test('F6 yontemi bilinmeyen eski kayit belirsiz acilir; tutar donusmez, entryMode gonderilmez', () => {
  const { ui, el } = loadForm();
  el('resGross').value = '12000';
  el('resCommission').value = '0';
  ui.setCommMode('amount');
  ui.init({ id: 'b1', discount: 0, amountEntryMode: null, financialDetails: null });
  assert.equal(ui.mode(), null);
  const e = ui.read();
  assert.equal(e.financeInput.amount, '12000');
  assert.equal(e.financeInput.commission, 0);
  assert.equal('entryMode' in e.financeInput, false, 'sunucu kanittan cikarimi korur');
  assert.equal(el('resNetAmount').value, 12000);
});
test('F7 belirsiz kayitta Net secilip oran girilince net sabit, brut artar', () => {
  const { ui, el } = loadForm();
  el('resGross').value = '12000';
  el('resCommission').value = '0';
  ui.setCommMode('amount');
  ui.init({ id: 'b1', discount: 0, amountEntryMode: null, financialDetails: null });
  ui.setMode('NET');
  ui.setCommMode('rate');
  el('resCommissionRate').value = '15';
  const e = ui.read();
  assert.equal(Finance.money(e.financeResult.gross - e.financeResult.commission), 12000);
  assert.equal(e.financeInput.amount, 14117.65);
  assert.equal(e.financeInput.entryMode, 'NET');
});
test('F8 kayitli Net rezervasyon Net acilir ve rakamlar degismez', () => {
  const { ui, el } = loadForm();
  const input = { amount: 11764.71, cleanFee: 0, discount: 0, commission: 1764.71, paymentCommission: 0, commissionMode: 'rate', commissionRate: 15, entryMode: 'NET', tax: { enabled: false }, extras: [] };
  ui.init({ id: 'b2', discount: 0, financialDetails: { input } });
  assert.equal(ui.mode(), 'NET');
  assert.equal(el('resNetAmount').value, 10000);
  const e = ui.read();
  assert.equal(e.financeInput.amount, 11764.71);
  assert.equal(e.financeInput.commission, 1764.71);
});

console.log(`\nTEST SUMMARY: ${passed} / ${passed + failed} TESTS PASSED`);
if (failed) process.exit(1);
