/**
 * LEXBNB PHASE 139 — CIRO YONTEMI (CANLI, YALNIZ TEST PROJESI)
 *
 *   A. Ayar yokken ay kapanisi hesabi bugunkudur (gece bazinda).
 *   B. Ayari yalniz sahip yazar; bicim sunucuda dogrulanir; anon kapali.
 *   C. CHECKOUT: gelir cikis ayina gider, doluluk/RevPAR fiziksel kalir,
 *      aylarin toplami degismez; "from" oncesi geceler gece bazinda kalir.
 *   D. Kapali ay: kapanis istemciyle ayni cikar; yontem degisikligi
 *      reddedilir; ay yeniden acilip degistirilip kapatilabilir; cikisi kapali
 *      aya dusen rezervasyon degismez.
 *
 * phase139 UYGULANMADAN kosulursa kirilir. Oyle olmali (CLAUDE.md 5.5).
 */

const { createClient } = require('@supabase/supabase-js');
const FMS = require('./financial_metrics_service.js');

const env = require('./test_env.js').loadTestEnv();
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, opts);
const newClient = () => createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, opts);

let passed = 0, failed = 0;
const createdUsers = [];
const createdTenants = [];
const ok = n => { passed++; console.log(`[PASS] ${n}`); };
const no = (n, d) => { failed++; console.error(`[FAIL] ${n}\n       ${d}`); };
const check = (c, n, d) => c ? ok(n) : no(n, d);
const hataMetni = e => (e && (e.message || e.code)) ? `${e.code || ''} ${e.message || ''}`.trim() : '';
const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const esit = (a, b) => Math.abs(Number(a) - Number(b)) < 0.011;

async function makeUser(label, stamp) {
  const email = `p139_${label}_${stamp}@lexbnb-e2e.test`;
  const password = 'P139!' + stamp;
  const d = must(await admin.auth.admin.createUser({ email, password, email_confirm: true }), label);
  createdUsers.push(d.user.id);
  const client = newClient();
  must(await client.auth.signInWithPassword({ email, password }), label + ' giris');
  return { id: d.user.id, client };
}

async function run() {
  console.log('=============================================================================');
  console.log('LEXBNB PHASE 139 — CIRO YONTEMI (CANLI)');
  console.log('=============================================================================\n');

  const s = Date.now();
  const clients = [];
  try {
    const own = await makeUser('own', s), mgr = await makeUser('mgr', s), yab = await makeUser('yab', s);
    clients.push(own, mgr, yab);
    const T = must(await own.client.rpc('create_tenant_and_owner', { p_company_name: 'P139 ' + s, p_full_name: 'P139' }), 'isletme').tenant_id;
    createdTenants.push(T);
    must(await admin.from('tenant_members').insert({ tenant_id: T, user_id: mgr.id, role: 'manager' }), 'yonetici');
    const A = must(await own.client.from('properties').insert({ tenant_id: T, name: 'P139A', slug: 'p139a' + s, base_price: 10000, activated_on: '2024-01-01' }).select().single(), 'mulk');

    // Net oda geliri: B1 32.000 (4 gece: 2 Aralik + 2 Ocak), B2 17.000 (Ocak),
    // B3 10.000 (1 Ocak + 1 Subat gecesi).
    const satirlar = [
      { code: 'B1', in: '2024-12-30', out: '2025-01-03', gross: 44000, clean: 4000, disc: 2000, ota: 6000 },
      { code: 'B2', in: '2025-01-10', out: '2025-01-12', gross: 20000, clean: 0, disc: 0, ota: 3000 },
      { code: 'B3', in: '2025-01-31', out: '2025-02-02', gross: 10000, clean: 0, disc: 0, ota: 0 }
    ];
    const kimlik = {};
    for (const b of satirlar) {
      kimlik[b.code] = must(await own.client.from('bookings').insert({ tenant_id: T, property_id: A.id, booking_code: b.code + s,
        guest_name: 'Misafir ' + b.code, channel: 'Airbnb', check_in: b.in, check_out: b.out, pax: 2,
        gross_amount: b.gross, cleaning_fee: b.clean, discount: b.disc, ota_commission: b.ota }).select('id').single(), b.code).id;
    }
    const kapanis = async (y, m) => must(await own.client.rpc('compute_month_close_snapshot', { p_tenant_id: T, p_year: y, p_month: m }), `hesap ${y}-${m}`);
    const uc = async () => [await kapanis(2024, 12), await kapanis(2025, 1), await kapanis(2025, 2)];
    const oda = l => l.map(x => Number(x.roomRevenue));
    const ozet = l => JSON.stringify(l.map(x => ({ room: x.roomRevenue, rev: x.revenue, sold: x.soldNights, rec: x.recognizedNights, occ: x.occupancy, adr: x.adr, revpar: x.revpar })));
    const odaEsit = (l, b) => oda(l).every((v, i) => esit(v, b[i]));
    const ayarYaz = (client, value) => client.from('tenant_settings').upsert({ tenant_id: T, key: 'revenue_recognition', value }, { onConflict: 'tenant_id,key' }).select();

    // A. Varsayilan
    const gece = await uc();
    check(odaEsit(gece, [16000, 38000, 5000]) && gece.map(x => Number(x.soldNights)).join() === '2,5,1',
      'A1. Ayar yokken gece bazinda: 16.000 / 38.000 / 5.000 ve 2 / 5 / 1 gece', ozet(gece));

    // B. Yetki ve bicim
    let r = await newClient().rpc('fn_revenue_recognition_date', { p_tenant_id: T, p_night: '2024-12-31', p_check_out: '2025-01-03' });
    check(r.error && r.error.code === '42501', 'B1. anon tanima fonksiyonunu calistiramaz', hataMetni(r.error) || 'IZIN VERILDI');
    r = await ayarYaz(mgr.client, { method: 'CHECKOUT', from: null });
    check(!!r.error && /UNAUTHORIZED|row-level/.test(r.error.message), 'B2. Yonetici (sahip degil) yontemi degistiremez', hataMetni(r.error) || 'IZIN VERILDI');
    r = await ayarYaz(yab.client, { method: 'CHECKOUT', from: null });
    check(!!r.error, 'B3. Uye olmayan yontemi yazamaz', 'IZIN VERILDI');
    const bozuk = [{ method: 'FATURA' }, { method: 'CHECKOUT', from: '2025-01-15' }, { method: 'CHECKOUT', from: '2025-13-01' }, { method: 'CHECKOUT', x: 1 }];
    const kabul = [];
    for (const v of bozuk) { r = await ayarYaz(own.client, v); if (!r.error) kabul.push(v); }
    check(kabul.length === 0, 'B4. Gecersiz yontem, ay basi olmayan ya da olmayan tarih, bilinmeyen alan reddedilir', JSON.stringify(kabul));

    // C. CHECKOUT, bastan
    must(await ayarYaz(own.client, { method: 'CHECKOUT', from: null }), 'sahip CHECKOUT');
    ok('B5. Sahip yontemi degistirir');
    const cikis = await uc();
    check(odaEsit(cikis, [0, 49000, 10000]), 'C1. Cikis ayina yazilir: 0 / 49.000 / 10.000', ozet(cikis));
    check(oda(cikis).reduce((a, b) => a + b, 0) === oda(gece).reduce((a, b) => a + b, 0), 'C2. Aylarin toplami yontemle degismez (59.000)', ozet(cikis));
    check(cikis.every((x, i) => esit(x.occupancy || 0, gece[i].occupancy || 0) && esit(x.revpar || 0, gece[i].revpar || 0) && Number(x.soldNights) === Number(gece[i].soldNights)),
      'C3. Doluluk, RevPAR ve satilan gece fizikseldir, degismez', ozet(cikis) + ' <> ' + ozet(gece));
    check(Number(cikis[1].recognizedNights) === 6 && esit(cikis[1].adr, 49000 / 6), 'C4. ADR = oda geliri / taninan gece (6)', ozet(cikis));

    // C. Belli bir aydan
    must(await ayarYaz(own.client, { method: 'CHECKOUT', from: '2025-01-01' }), 'from');
    const aydan = await uc();
    check(odaEsit(aydan, [16000, 33000, 10000]), 'C5. from 2025-01: onceki geceler gece bazinda kalir (16.000 / 33.000 / 10.000), cift sayim yok', ozet(aydan));

    // D. Kapali ay
    const istemci = (y, m, rec) => {
      const x = FMS.computeFinancialMetrics({ year: y, month: m,
        bookings: satirlar.map(b => ({ id: kimlik[b.code], propertyId: A.id, checkIn: b.in, checkOut: b.out, gross: b.gross, cleanFee: b.clean, discount: b.disc, otaComm: b.ota, status: 'CONFIRMED' })),
        expenses: [], properties: [{ id: A.id, activatedOn: '2024-01-01', activated_on: '2024-01-01', status: 'ACTIVE' }], recognition: rec });
      return { schemaVersion: 1, financial: x.financial, operations: x.operations, targets: x.targets, reconciliation: x.reconciliation };
    };
    const kapat = (y, m, rec) => own.client.rpc('close_monthly_period_atomic', { p_tenant_id: T, p_year: y, p_month: m, p_snapshot: istemci(y, m, rec) });
    const CHECKOUT = { method: 'CHECKOUT', from: null };
    must(await ayarYaz(own.client, CHECKOUT), 'CHECKOUT geri');
    r = await kapat(2025, 1, CHECKOUT);
    check(!r.error && r.data.client_matches_server === true, 'D1. Ocak kapanir; istemci ile sunucu ayni rakami bulur', hataMetni(r.error) || JSON.stringify(r.data));
    r = await ayarYaz(own.client, { method: 'NIGHTLY', from: null });
    check(!!r.error && /REVENUE_RECOGNITION_CLOSED_PERIOD/.test(r.error.message), 'D2. Kapali ay varken yontem degisikligi reddedilir', hataMetni(r.error) || 'IZIN VERILDI');
    r = await own.client.from('tenant_settings').delete().eq('tenant_id', T).eq('key', 'revenue_recognition').select();
    check(!!r.error || (r.data || []).length === 0, 'D3. Ayar silinerek muhur delinemez', JSON.stringify(r.data));

    // Geceleri Aralik'ta (acik), cikisi Ocak'ta (kapali) olan kayit.
    r = await own.client.from('bookings').insert({ tenant_id: T, property_id: A.id, booking_code: 'B4' + s, guest_name: 'Misafir B4', channel: 'Airbnb',
      check_in: '2024-12-20', check_out: '2025-01-01', pax: 2, gross_amount: 12000 }).select('id');
    // 30-31 Aralik B1 ile cakisir; cakisma degil kapali donem beklenir.
    check(!!r.error && /CLOSED_PERIOD|kapat|closed/i.test(r.error.message), 'D4. CHECKOUT: cikisi kapali aya dusen yeni rezervasyon reddedilir', hataMetni(r.error) || 'IZIN VERILDI');
    r = await own.client.from('bookings').insert({ tenant_id: T, property_id: A.id, booking_code: 'B5' + s, guest_name: 'Misafir B5', channel: 'Airbnb',
      check_in: '2024-12-10', check_out: '2024-12-12', pax: 2, gross_amount: 6000 }).select('id').single();
    check(!r.error, 'D5. Cikisi acik ayda olan rezervasyon kaydedilir', hataMetni(r.error));
    if (r.data) must(await own.client.from('bookings').delete().eq('id', r.data.id), 'B5 sil');

    must(await own.client.rpc('reopen_monthly_period_atomic', { p_tenant_id: T, p_year: 2025, p_month: 1, p_reason: 'Ciro yöntemi değişikliği: test turu' }), 'yeniden ac');
    r = await ayarYaz(own.client, { method: 'NIGHTLY', from: null });
    check(!r.error, 'D6. Ay yeniden acilinca yontem degisir', hataMetni(r.error));
    r = await kapat(2025, 1, null);
    const son = await uc();
    check(!r.error && r.data.client_matches_server === true && odaEsit(son, [16000, 38000, 5000]),
      'D7. Gece bazina donunce rakamlar ilk hale birebir doner; ay yeniden kapanir', hataMetni(r.error) || JSON.stringify(r.data) + ozet(son));
    r = await ayarYaz(own.client, { method: 'CHECKOUT', from: '2025-02-01' });
    check(!r.error, 'D8. Son kapali aydan sonraki aydan baslatma kapali ayla birlikte kabul edilir', hataMetni(r.error));

    // Sifirlama ayarlari silmez, kapali ay ve yontem varken kilitlenmez.
    r = await own.client.rpc('reset_tenant_data', { p_tenant_id: T, p_confirm: 'VERILERI SIFIRLA' });
    check(!r.error, 'D9. Isletme sifirlama yontem ayari varken calisir', hataMetni(r.error));
  } catch (e) {
    no('Beklenmeyen hata', e.stack || e.message);
  } finally {
    console.log('\n--- TEMIZLIK ---');
    let hata = false;
    for (const c of clients) { try { await c.client.auth.signOut(); } catch (e) { /* oturum zaten kapali */ } }
    for (const t of createdTenants) {
      const { error } = await admin.from('tenants').delete().eq('id', t);
      if (error) { hata = true; console.error('[FAIL] Tenant ' + t + ': ' + error.message); }
    }
    for (const u of createdUsers) {
      const { data } = await admin.auth.admin.getUserById(u);
      if (data && data.user) { const { error } = await admin.auth.admin.deleteUser(u); if (error) { hata = true; console.error('[FAIL] Kullanici ' + u + ': ' + error.message); } }
    }
    if (hata) failed++; else ok('E. Test verileri eksiksiz temizlendi');
    console.log('\n=============================================================================');
    console.log(`TEST SUMMARY: ${passed} / ${passed + failed} TESTS PASSED (${failed} FAILED)`);
    console.log('=============================================================================\n');
    if (failed > 0) process.exit(1);
  }
}

run();
