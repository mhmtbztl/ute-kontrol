/** Phase137 — TCMB kur tablosu ve worker (CANLI, YALNIZ TEST PROJESI). Kullanici 16.12.2026.
 *  Olculen: worker gercek TCMB bultenlerini service_role ile yazar (hafta sonu yok, tekrar
 *  kosu cift satir acmaz); oturumlu kullanici okur ama yazamaz/silemez; anon okuyamaz;
 *  bilinmeyen doviz ve sifir kur reddedilir. Kur referans veridir: satirlar silinmez. */
const path = require('path');
const { execFileSync } = require('child_process');
const { createClient } = require('@supabase/supabase-js');
const env = require('./test_env.js').loadTestEnv();
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, opts);
const anon = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, opts);
let passed = 0, failed = 0;
const users = [];
const check = (c, n, d) => c ? (passed++, console.log(`[PASS] ${n}`)) : (failed++, console.error(`[FAIL] ${n}\n       ${d}`));
const must = (r, w) => { if (r.error) throw new Error(`${w}: ${r.error.code || ''} ${r.error.message}`); return r.data; };
const hata = e => e ? `${e.code || ''} ${e.message || ''}`.trim() : '';

function worker(days) {
  const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'fx_rates_worker.js'), '--days', String(days)], {
    env: { ...process.env, SUPABASE_URL: env.SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY }, encoding: 'utf8', timeout: 120000
  });
  return JSON.parse(out.trim().split('\n').pop());
}

async function run() {
  const s = Date.now();
  try {
    // 1-3. Worker gercek TCMB bultenlerini yazar
    const r1 = worker(10);
    const rows = must(await admin.from('fx_rates').select('bulletin_date, currency, forex_buying').order('bulletin_date', { ascending: false }).limit(60), 'oku');
    const eur = rows.filter(r => r.currency === 'EUR');
    check(eur.length >= 3 && rows.some(r => r.currency === 'USD') && rows.some(r => r.currency === 'GBP') && eur.every(r => Number(r.forex_buying) > 1),
      '1. Worker son gunlerin TCMB bultenlerini yazar (EUR/USD/GBP, pozitif alis kuru)', JSON.stringify({ r1, n: rows.length, eur: eur.slice(0, 3) }));
    check(rows.every(r => { const g = new Date(r.bulletin_date + 'T00:00:00Z').getUTCDay(); return g !== 0 && g !== 6; }),
      '2. Hafta sonu tarihli bulten yazilmaz', JSON.stringify(rows.map(r => r.bulletin_date)));
    const once = rows.length;
    const r2 = worker(10);
    const sonra = must(await admin.from('fx_rates').select('bulletin_date').order('bulletin_date', { ascending: false }).limit(60), 'oku2').length;
    // Henuz yayimlanmamis (bugun 15:30 oncesi) ya da tatil gunu yeniden denenir; var olan bulten cekilmez.
    check(r2.fetched === r1.missing && r2.written === 0 && sonra === once, '3. Ikinci kosu yalniz eksik gunleri yeniden dener; var olan bultenleri cekmez, cift satir acmaz', JSON.stringify({ r1, r2, once, sonra }));

    // 4-6. Yetkiler
    const email = `p137_u_${s}@lexbnb-e2e.test`, password = 'P137!' + s;
    const u = must(await admin.auth.admin.createUser({ email, password, email_confirm: true }), 'user');
    users.push(u.user.id);
    const c = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, opts);
    must(await c.auth.signInWithPassword({ email, password }), 'giris');
    const oku = await c.from('fx_rates').select('bulletin_date, currency, forex_buying').eq('currency', 'EUR').limit(1);
    check(!oku.error && (oku.data || []).length === 1, '4. Oturumlu kullanici kurlari okur (isletmesi olmasa da)', hata(oku.error));
    const yaz = await c.from('fx_rates').insert({ bulletin_date: '2099-01-05', currency: 'EUR', forex_buying: 1 });
    const sil = await c.from('fx_rates').delete().eq('currency', 'EUR').select();
    check(!!yaz.error && (!!sil.error || (sil.data || []).length === 0), '5. Kullanici kur yazamaz ve silemez', hata(yaz.error) + ' / ' + JSON.stringify(sil.data && sil.data.length));
    const anonOku = await anon.from('fx_rates').select('currency').limit(1);
    check(!!anonOku.error, '6. Anon kurlari okuyamaz', JSON.stringify(anonOku.data));
    await c.auth.signOut();

    // 7. Kisitlar (service_role ile bile)
    const chf = await admin.from('fx_rates').insert({ bulletin_date: '2099-01-05', currency: 'CHF', forex_buying: 40 });
    const sifir = await admin.from('fx_rates').insert({ bulletin_date: '2099-01-05', currency: 'EUR', forex_buying: 0 });
    check(!!chf.error && !!sifir.error, '7. Bilinmeyen doviz ve sifir kur reddedilir', hata(chf.error) + ' / ' + hata(sifir.error));
    await admin.from('fx_rates').delete().eq('bulletin_date', '2099-01-05');

    const mig = must(await admin.from('schema_migrations').select('version').eq('version', 137), 'mig');
    check(mig.length === 1, '8. schema_migrations 137 kaydi var', JSON.stringify(mig));
  } catch (e) {
    failed++; console.error('[FAIL] Beklenmeyen hata\n       ' + (e.stack || e.message));
  } finally {
    let kirli = false;
    for (const id of users) { const { error } = await admin.auth.admin.deleteUser(id); if (error) kirli = true; }
    kirli ? failed++ : (passed++, console.log('[PASS] Z. Test kullanicisi temizlendi'));
    console.log(`\nTEST SUMMARY: ${passed} / ${passed + failed} TESTS PASSED (${failed} FAILED)`);
    if (failed > 0) process.exit(1);
  }
}

run();
