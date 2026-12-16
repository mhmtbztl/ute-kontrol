/** Phase133 — dovizli rezervasyon tahsilati (CANLI, YALNIZ TEST PROJESI). Kullanici 16.12.2026.
 *  Defter TL kalir; booking_payments TL tutarin yaninda doviz, doviz tutari ve kuru tasir.
 *  Olculen: ilk tahsilat rezervasyonla ayni islemde doviz alanlariyla yazilir; doviz girdisi
 *  financial_details.input.fx icinde korunur ve TL hesabi degismez; uc alan ya hep ya hic;
 *  TL tutar = doviz × kur (2 hane); bilinmeyen para birimi reddedilir; TL odeme etkilenmez;
 *  yabanci kiraci ve anon yazamaz. */
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const env = require('./test_env.js').loadTestEnv();
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, opts);
const anon = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, opts);
let passed = 0, failed = 0;
const users = [], tenants = [], clients = [];
const check = (c, n, d) => c ? (passed++, console.log(`[PASS] ${n}`)) : (failed++, console.error(`[FAIL] ${n}\n       ${d}`));
const must = (r, w) => { if (r.error) throw new Error(`${w}: ${r.error.code || ''} ${r.error.message}`); return r.data; };
const hata = e => e ? `${e.code || ''} ${e.message || ''}`.trim() : '';

async function user(label, s) {
  const email = `p133_${label}_${s}@lexbnb-e2e.test`, password = 'P133!' + s;
  const d = must(await admin.auth.admin.createUser({ email, password, email_confirm: true }), label);
  users.push(d.user.id);
  const c = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, opts);
  must(await c.auth.signInWithPassword({ email, password }), label);
  clients.push(c);
  return c;
}

// 1.200 EUR, kur 36,85 -> 44.220 TL. Form ayni donusumu yapar (core/booking_fx.js).
const fxInput = { amount: 1200, cleanFee: 0, discount: 0, commission: 0, paymentCommission: 0, entryMode: 'NET', tax: { enabled: false }, extras: [] };
const input = (checkIn, checkOut, nights) => ({
  amount: 44220, cleanFee: 0, discount: 0, commission: 0, paymentCommission: 0, cleanCost: 2500,
  nights, checkIn, checkOut, invoiceDate: '', tax: { enabled: false }, extras: [], entryMode: 'NET',
  fx: { currency: 'EUR', rate: 36.85, rateDate: '2031-11-20', due: 1200, input: fxInput }
});

async function run() {
  const s = Date.now();
  try {
    const own = await user('own', s), atk = await user('atk', s);
    const A = must(await own.rpc('create_tenant_and_owner', { p_company_name: 'P133 ' + s, p_full_name: 'P133' }), 'A').tenant_id;
    tenants.push(A);
    const B = must(await atk.rpc('create_tenant_and_owner', { p_company_name: 'P133B ' + s, p_full_name: 'P133' }), 'B').tenant_id;
    tenants.push(B);
    const prop = must(await own.from('properties').insert({ tenant_id: A, name: 'P133 Villa', slug: 'p133' + s, base_price: 10000, activated_on: '2030-01-01' }).select().single(), 'mulk');
    const booking = { tenant_id: A, property_id: prop.id, booking_code: 'P133' + s, guest_name: 'Mr Smith', guest_phone: '', channel: 'WHATSAPP', pax: null, status: 'CONFIRMED', notes: '' };
    const payment = { id: crypto.randomUUID(), amount: 18425, currency: 'EUR', original_amount: 500, fx_rate: 36.85, paid_on: '2031-11-20', kind: 'DEPOSIT', method: 'BANK_TRANSFER', note: null };

    // 1. Rezervasyon + 500 EUR kapora tek islemde, doviz alanlariyla
    let r = await own.rpc('save_booking_finance_with_payment', { p_booking: booking, p_input: input('2031-12-10', '2031-12-14', 4), p_payment: payment });
    check(!r.error && r.data && Number(r.data.gross_amount) === 44220, '1. Dovizli rezervasyon TL karsiligiyla (44.220) kaydedilir', hata(r.error) || JSON.stringify(r.data && r.data.gross_amount));
    const bid = r.data && r.data.id;
    const odeme = must(await own.from('booking_payments').select('amount, currency, original_amount, fx_rate').eq('id', payment.id).single(), 'odeme');
    check(Number(odeme.amount) === 18425 && odeme.currency === 'EUR' && Number(odeme.original_amount) === 500 && Number(odeme.fx_rate) === 36.85,
      '2. Ilk tahsilat doviz, doviz tutari ve kurla yazilir', JSON.stringify(odeme));
    const fd = must(await own.from('bookings').select('financial_details, net_booking_amount').eq('id', bid).single(), 'fd');
    const fx = fd.financial_details && fd.financial_details.input && fd.financial_details.input.fx;
    check(fx && fx.currency === 'EUR' && Number(fx.rate) === 36.85 && Number(fx.due) === 1200 && Number(fx.input.amount) === 1200 && Number(fd.net_booking_amount) === 44220,
      '3. Doviz girdisi financial_details.input.fx icinde korunur; net rezervasyon geliri TL', JSON.stringify({ fx, net: fd.net_booking_amount }));
    const bal = must(await own.from('booking_payment_balances').select('amount_due, paid_total, remaining').eq('booking_id', bid).single(), 'bakiye');
    check(Number(bal.amount_due) === 44220 && Number(bal.paid_total) === 18425, '4. Sunucu bakiyesi TL defterle tutarli', JSON.stringify(bal));

    // 5. Ikinci odeme farkli kurla (kur farki dogar); TL = doviz × kur
    const p2 = { id: crypto.randomUUID(), tenant_id: A, booking_id: bid, paid_on: '2031-12-14', amount: 26530, currency: 'EUR', original_amount: 700, fx_rate: 37.9, kind: 'BALANCE', method: 'CASH' };
    r = await own.from('booking_payments').insert(p2);
    check(!r.error, '5. Farkli kurla ikinci doviz tahsilati yazilir', hata(r.error));

    // 6-9. Kisitlar
    const base = { tenant_id: A, booking_id: bid, paid_on: '2031-12-14', kind: 'INTERIM', method: 'CASH' };
    r = await own.from('booking_payments').insert({ ...base, id: crypto.randomUUID(), amount: 1000, currency: 'EUR', original_amount: 30, fx_rate: 36.85 });
    check(!!r.error, '6. TL tutar doviz × kur ile tutmazsa reddedilir (30 × 36,85 ≠ 1.000)', hata(r.error) || 'kabul edildi');
    r = await own.from('booking_payments').insert({ ...base, id: crypto.randomUUID(), amount: 1105.5, currency: 'EUR', original_amount: 30, fx_rate: null });
    check(!!r.error, '7. Uc alan ya hep ya hic: kur eksik doviz odemesi reddedilir', hata(r.error) || 'kabul edildi');
    r = await own.from('booking_payments').insert({ ...base, id: crypto.randomUUID(), amount: 1000, currency: 'CHF', original_amount: 25, fx_rate: 40 });
    check(!!r.error, '8. Bilinmeyen para birimi (CHF) reddedilir', hata(r.error) || 'kabul edildi');
    r = await own.from('booking_payments').insert({ ...base, id: crypto.randomUUID(), amount: 1000 });
    check(!r.error, '9. TL odeme (doviz alanlari bos) eskisi gibi yazilir', hata(r.error));

    // 10-11. Kiraci siniri ve anon
    r = await atk.from('booking_payments').insert({ ...base, tenant_id: A, id: crypto.randomUUID(), amount: 3685, currency: 'EUR', original_amount: 100, fx_rate: 36.85 });
    check(!!r.error, '10. Yabanci kiraci baskasinin rezervasyonuna doviz tahsilati yazamaz', hata(r.error) || 'kabul edildi');
    const anonRpc = await anon.rpc('save_booking_finance_with_payment', { p_booking: booking, p_input: input('2031-12-10', '2031-12-14', 4), p_payment: payment });
    const anonOku = await anon.from('booking_payments').select('currency').limit(1);
    check(!!anonRpc.error && !!anonOku.error, '11. Anon fonksiyonu calistiramaz, odemeleri okuyamaz', hata(anonRpc.error) + ' / ' + hata(anonOku.error));

    // 12. Kayit defteri
    const mig = must(await admin.from('schema_migrations').select('version').in('version', [133, 135]), 'mig');
    check(mig.length === 2, '12. schema_migrations 133 ve 135 kayitlari var', JSON.stringify(mig));
  } catch (e) {
    failed++; console.error('[FAIL] Beklenmeyen hata\n       ' + (e.stack || e.message));
  } finally {
    for (const c of clients) { try { await c.auth.signOut(); } catch (e) { /* yok */ } }
    let kirli = false;
    for (const t of tenants) { const { error } = await admin.from('tenants').delete().eq('id', t); if (error) { kirli = true; console.error(error); } }
    for (const u of users) { const { error } = await admin.auth.admin.deleteUser(u); if (error) kirli = true; }
    kirli ? failed++ : (passed++, console.log('[PASS] Z. Test verileri temizlendi'));
    console.log(`\nTEST SUMMARY: ${passed} / ${passed + failed} TESTS PASSED (${failed} FAILED)`);
    if (failed > 0) process.exit(1);
  }
}

run();
