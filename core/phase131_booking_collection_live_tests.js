/** Phase131 — sade rezervasyon girisi, ilk tahsilat, fatura durumu (CANLI, YALNIZ TEST PROJESI).
 *  Kullanici 15.12.2026. Kabul senaryosu: 17.000 TL WhatsApp rezervasyonu, kisi sayisi bos,
 *  temizlik maliyeti 2.500 TL, 5.000 TL kapora; sonra kalan 12.000 TL.
 *  Olculen: kisi sayisi NULL kalir (uydurulmaz); rezervasyon + ilk tahsilat tek islemde;
 *  ayni anahtarla tekrar/es zamanli deneme ikinci rezervasyon ya da tahsilat acmaz;
 *  tahsilat ciroyu degistirmez, temizlik maliyeti bakiyeyi azaltmaz; kisi sayisi sonradan
 *  girilince odemeler degismez; fatura durumu tahsilattan bagimsiz, kiraci sinirli, anon kapali;
 *  talepten donusumde kisi sayisi 2 uydurulmaz. */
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
  const email = `p131_${label}_${s}@lexbnb-e2e.test`, password = 'P131!' + s;
  const d = must(await admin.auth.admin.createUser({ email, password, email_confirm: true }), label);
  users.push(d.user.id);
  const c = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, opts);
  must(await c.auth.signInWithPassword({ email, password }), label);
  clients.push(c);
  return c;
}

const input = (checkIn, checkOut, nights) => ({
  amount: 17000, cleanFee: 0, discount: 0, commission: 0, paymentCommission: 0, cleanCost: 2500,
  nights, checkIn, checkOut, invoiceDate: '', tax: { enabled: false }, extras: []
});

async function balanceOf(c, bookingId) {
  return must(await c.from('booking_payment_balances').select('amount_due, paid_total, remaining, payment_count').eq('booking_id', bookingId).single(), 'bakiye');
}

async function run() {
  const s = Date.now();
  try {
    const own = await user('own', s), atk = await user('atk', s);
    const A = must(await own.rpc('create_tenant_and_owner', { p_company_name: 'P131 ' + s, p_full_name: 'P131' }), 'A').tenant_id;
    tenants.push(A);
    const B = must(await atk.rpc('create_tenant_and_owner', { p_company_name: 'P131B ' + s, p_full_name: 'P131' }), 'B').tenant_id;
    tenants.push(B);
    const prop = must(await own.from('properties').insert({ tenant_id: A, name: 'P131 Villa', slug: 'p131' + s, base_price: 10000, activated_on: '2030-01-01' }).select().single(), 'mulk');
    const booking = { tenant_id: A, property_id: prop.id, booking_code: 'P131' + s, guest_name: 'Yusuf Bey', guest_phone: '', channel: 'WHATSAPP', pax: null, status: 'CONFIRMED', notes: '' };
    const payment = { id: crypto.randomUUID(), amount: 5000, paid_on: '2031-11-20', kind: 'DEPOSIT', method: 'BANK_TRANSFER', note: null };
    const inp = input('2031-12-10', '2031-12-14', 4);

    // 1. Kayit: kisi sayisi bos + 5.000 kapora tek islemde
    let r = await own.rpc('save_booking_finance_with_payment', { p_booking: booking, p_input: inp, p_payment: payment });
    check(!r.error && r.data && r.data.pax === null && Number(r.data.gross_amount) === 17000,
      '1. Rezervasyon kisi sayisi bos (NULL) ve 17.000 TL ile kaydedilir', hata(r.error) || JSON.stringify(r.data && { pax: r.data.pax, gross: r.data.gross_amount }));
    const bid = r.data && r.data.id;
    const satir = must(await admin.from('bookings').select('pax, guest_count, adults').eq('id', bid).single(), 'satir');
    check(satir.pax === null && satir.guest_count === null && satir.adults === null,
      '2. guest_count/adults da bos kalir; 1 kisi ya da varsayilan 2 yazilmaz', JSON.stringify(satir));
    let bal = await balanceOf(own, bid);
    check(Number(bal.amount_due) === 17000 && Number(bal.paid_total) === 5000 && Number(bal.remaining) === 12000,
      '3. Tahsil edilen 5.000, kalan tahsilat 12.000; temizlik maliyeti bakiyeyi azaltmaz', JSON.stringify(bal));

    // 4-5. Tekrar deneme ve es zamanli cift tiklama ikinci kayit acmaz
    r = await own.rpc('save_booking_finance_with_payment', { p_booking: { ...booking, booking_code: 'P131R' + s }, p_input: inp, p_payment: payment });
    check(!r.error && r.data && r.data.id === bid, '4. Ayni anahtarla tekrar deneme ilk rezervasyonu dondurur', hata(r.error) || (r.data && r.data.id));
    const payment2 = { ...payment, id: crypto.randomUUID() };
    const booking2 = { ...booking, booking_code: 'P131C' + s };
    const inp2 = input('2032-01-10', '2032-01-12', 2);
    const ikisi = await Promise.all([1, 2].map(() => own.rpc('save_booking_finance_with_payment', { p_booking: booking2, p_input: inp2, p_payment: payment2 })));
    const rezSayisi = must(await admin.from('bookings').select('id', { count: 'exact', head: false }).eq('tenant_id', A).eq('check_in', '2032-01-10'), 'say').length;
    const odemeSayisi = must(await admin.from('booking_payments').select('id').eq('id', payment2.id), 'say').length;
    check(rezSayisi === 1 && odemeSayisi === 1 && ikisi.every(x => !x.error) && ikisi[0].data.id === ikisi[1].data.id,
      '5. Es zamanli iki cagri (cift tiklama) tek rezervasyon ve tek tahsilat yazar', JSON.stringify({ rezSayisi, odemeSayisi, e: ikisi.map(x => hata(x.error)) }));

    // 6. Hatali odeme rezervasyonu da yazmaz (tek islem)
    const kotu = await own.rpc('save_booking_finance_with_payment', { p_booking: { ...booking, booking_code: 'P131K' + s }, p_input: input('2032-02-10', '2032-02-12', 2), p_payment: { ...payment, id: crypto.randomUUID(), amount: 0 } });
    const yazildi = must(await admin.from('bookings').select('id').eq('tenant_id', A).eq('check_in', '2032-02-10'), 'say').length;
    check(!!kotu.error && yazildi === 0, '6. Gecersiz tahsilat reddedilince rezervasyon da yazilmaz', hata(kotu.error) + ' / ' + yazildi);

    // 7. Kalanin tamami: 12.000, ayni anahtarla ikinci yazma 23505
    const kalan = { id: crypto.randomUUID(), tenant_id: A, booking_id: bid, paid_on: '2031-12-12', amount: 12000, kind: 'BALANCE', method: 'CASH' };
    r = await own.from('booking_payments').insert(kalan);
    const tekrar = await own.from('booking_payments').insert(kalan);
    bal = await balanceOf(own, bid);
    check(!r.error && tekrar.error && tekrar.error.code === '23505' && Number(bal.remaining) === 0 && Number(bal.paid_total) === 17000 && Number(bal.payment_count) === 2,
      '7. Kalan 12.000 alininca bakiye 0, gecmiste iki ayri kayit; ayni anahtar ikinci kez yazilmaz', JSON.stringify({ e: hata(r.error), t: hata(tekrar.error), bal }));
    const brut = must(await admin.from('bookings').select('gross_amount, net_booking_amount').eq('id', bid).single(), 'brut');
    check(Number(brut.gross_amount) === 17000, '8. Odemeler rezervasyon tutarini degistirmez (17.000)', JSON.stringify(brut));

    // 9. Kisi sayisi sonradan girilir; odemeler degismez
    const guncel = must(await admin.from('bookings').select('financial_details').eq('id', bid).single(), 'fd');
    r = await own.rpc('save_booking_finance', { p_booking: { ...booking, pax: 4 }, p_input: guncel.financial_details.input, p_booking_id: bid });
    bal = await balanceOf(own, bid);
    check(!r.error && r.data.pax === 4 && Number(bal.paid_total) === 17000 && Number(bal.payment_count) === 2,
      '9. Kisi sayisi sonradan 4 girilince odeme kayitlari degismez', hata(r.error) + JSON.stringify(bal));

    // 10-14. Fatura durumu
    r = await own.from('booking_invoice_status').upsert({ booking_id: bid, tenant_id: A, status: 'ISSUED', invoice_date: '2031-12-15', invoice_number: 'F-2031-001' }, { onConflict: 'booking_id' }).select().single();
    const sonraBal = await balanceOf(own, bid);
    const odemeler = must(await admin.from('booking_payments').select('id').eq('booking_id', bid), 'say').length;
    check(!r.error && r.data.status === 'ISSUED' && Number(sonraBal.remaining) === 0 && odemeler === 2,
      '10. "Kesildi" kaydedilir; odeme olusturmaz, bakiyeyi degistirmez', hata(r.error) + JSON.stringify(sonraBal));
    r = await own.from('booking_invoice_status').upsert({ booking_id: bid, tenant_id: A, status: 'NOT_ISSUED', invoice_date: '2031-12-15', invoice_number: null }, { onConflict: 'booking_id' });
    check(!!r.error, '11. "Kesilmedi" durumunda fatura tarihi/numarasi tutulmaz', 'KAYDEDILDI');
    r = await atk.from('booking_invoice_status').upsert({ booking_id: bid, tenant_id: B, status: 'NOT_ISSUED' }, { onConflict: 'booking_id' });
    const r2 = await atk.from('booking_invoice_status').update({ status: 'NOT_ISSUED' }).eq('booking_id', bid).select();
    const fatura = must(await admin.from('booking_invoice_status').select('status, tenant_id').eq('booking_id', bid).single(), 'fatura');
    check(!!r.error && fatura.status === 'ISSUED' && fatura.tenant_id === A && (r2.data || []).length === 0,
      '12. Yabanci kiraci baskasinin rezervasyonuna fatura durumu yazamaz/degistiremez', JSON.stringify({ e: hata(r.error), fatura }));
    const okunan = await atk.from('booking_invoice_status').select('booking_id').eq('booking_id', bid);
    check(!okunan.error && (okunan.data || []).length === 0, '13. Yabanci kiraci fatura durumunu goremez', JSON.stringify(okunan.data));
    const anonOku = await anon.from('booking_invoice_status').select('booking_id').limit(1);
    const anonRpc = await anon.rpc('save_booking_finance_with_payment', { p_booking: booking, p_input: inp, p_payment: payment });
    check(!!anonOku.error && !!anonRpc.error, '14. Anon fatura tablosunu okuyamaz, tahsilatli kayit fonksiyonunu calistiramaz', hata(anonOku.error) + ' / ' + hata(anonRpc.error));

    // 15. Saldirgan kendi kiracisinda A'nin odeme anahtarini tekrar ederek A'nin rezervasyonunu alamaz
    r = await atk.rpc('save_booking_finance_with_payment', { p_booking: { ...booking, tenant_id: B, property_id: prop.id }, p_input: inp, p_payment: payment });
    check(!!r.error || (r.data && r.data.id !== bid), '15. Baska kiraci ayni odeme anahtariyla A\'nin rezervasyonunu okuyamaz', JSON.stringify(r.data && r.data.id));

    // 16. Talepten donusumde kisi sayisi uydurulmaz
    const lead = must(await own.from('leads').insert({ tenant_id: A, guest_name: 'Talep Misafiri', guest_phone: '05320000131', channel: 'WhatsApp', status: 'QUOTE_SENT', property_id: prop.id, quote_amount: 9000 }).select().single(), 'talep');
    r = await own.rpc('convert_lead_to_booking_atomic', { p_lead_id: lead.id, p_tenant_id: A, p_property_id: prop.id, p_check_in: '2032-03-01', p_check_out: '2032-03-03', p_pax: null, p_gross_amount: 9000 });
    const donusen = must(await admin.from('bookings').select('pax').eq('tenant_id', A).eq('check_in', '2032-03-01').single(), 'donusen');
    check(!r.error && donusen.pax === null, '16. Talepten donusumde kisi sayisi bilinmiyorsa NULL kalir (2 uydurulmaz)', hata(r.error) + JSON.stringify(donusen));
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
