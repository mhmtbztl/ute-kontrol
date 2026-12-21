/**
 * PHASE 143 — TAKVIM ESITLEME (CANLI YETKI TESTI)
 *
 * calendar_feeds: Google Takvim gizli adresleri (bir anahtar) ve worker'in
 * okudugu takvim metni. Olculenler: yalniz yonetim okur/yazar; takvim
 * icerigini yalniz service_role yazar (sutun yetkisi); adres yalniz Google
 * Takvim olabilir; adres degisince eski icerik silinir ve otomatik ekleme
 * kapanir; kiraci sinirlari ve anon kapisi.
 *
 * Goc uygulanmamis veritabaninda KIRMIZI kalir (tablo yok).
 * YALNIZCA ayri test projesine kosar (core/test_env.js).
 */
const { createClient } = require('@supabase/supabase-js');

const env = require('./test_env.js').loadTestEnv();

const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});
const newClient = () => createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

let passed = 0, failed = 0;
const users = [], tenants = [];
const ok = n => { passed++; console.log(`[PASS] ${n}`); };
const no = (n, d) => { failed++; console.error(`[FAIL] ${n}\n       ${d}`); };
const check = (c, n, d) => c ? ok(n) : no(n, d || 'kosul saglanmadi');

const stamp = Date.now().toString(36);
const rnd = () => Math.random().toString(36).slice(2, 8);

async function makeOwner(label) {
  const email = `p143_${label}_${stamp}@lexbnb-e2e.test`;
  const password = 'P143!' + stamp + 'Aa';
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`${label} kullanici: ${error.message}`);
  users.push(data.user.id);
  const client = newClient();
  const { error: e2 } = await client.auth.signInWithPassword({ email, password });
  if (e2) throw new Error(`${label} giris: ${e2.message}`);
  const { data: t, error: e3 } = await client.rpc('create_tenant_and_owner', {
    p_company_name: `Phase143 ${label} ${stamp}`, p_full_name: 'P143'
  });
  if (e3) throw new Error(`${label} tenant: ${e3.message}`);
  tenants.push(t.tenant_id);
  const { data: p, error: e4 } = await client.from('properties')
    .insert({ tenant_id: t.tenant_id, name: 'Villa ' + label, slug: `p143${label}${stamp}`, base_price: 12000,
      activated_on: '2026-01-01' })
    .select().single();
  if (e4) throw new Error(`${label} mulk: ${e4.message}`);
  return { client, tenantId: t.tenant_id, propertyId: p.id };
}

async function makeMember(tenantId, label, role) {
  const email = `p143_${label}_${stamp}@lexbnb-e2e.test`;
  const password = 'P143!' + stamp + 'Aa';
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`${label} kullanici: ${error.message}`);
  users.push(data.user.id);
  const { error: me } = await admin.from('tenant_members').insert({ tenant_id: tenantId, user_id: data.user.id, role });
  if (me) throw new Error(`${label} uyelik: ${me.message}`);
  const client = newClient();
  const { error: le } = await client.auth.signInWithPassword({ email, password });
  if (le) throw new Error(`${label} giris: ${le.message}`);
  return client;
}


const URL1 = 'https://calendar.google.com/calendar/ical/a%40group.calendar.google.com/private-111aaa/basic.ics';
const URL2 = 'https://calendar.google.com/calendar/ical/a%40group.calendar.google.com/private-222bbb/basic.ics';

async function run() {
  const A = await makeOwner('a');
  const B = await makeOwner('b');

  // 1. Sahip takvim ekler ve okur.
  const ins = await A.client.from('calendar_feeds').insert({
    tenant_id: A.tenantId, property_id: A.propertyId, feed_url: URL1, import_from: '2026-12-01'
  }).select('id, auto_import, ics_text').single();
  check(!ins.error && ins.data && ins.data.auto_import === false && ins.data.ics_text === null,
    '1. Sahip takvim ekler; otomatik ekleme kapali baslar', ins.error && ins.error.message);
  const feedId = ins.data && ins.data.id;

  // 2. Google disi adres reddedilir.
  const bad = await A.client.from('calendar_feeds').insert({
    tenant_id: A.tenantId, property_id: A.propertyId, feed_url: 'https://evil.example.com/x/basic.ics', import_from: '2026-12-01'
  });
  check(bad.error && bad.error.code === '23514', '2. Google Takvim disi adres CHECK ile reddedilir', bad.error && bad.error.code);

  // 3. Ayni mulke ikinci takvim acilmaz.
  const dup = await A.client.from('calendar_feeds').insert({
    tenant_id: A.tenantId, property_id: A.propertyId, feed_url: URL2, import_from: '2026-12-01'
  });
  check(dup.error && dup.error.code === '23505', '3. Bir mulke tek takvim', dup.error && dup.error.code);

  // 4. Istemci takvim icerigini yazamaz (sutun yetkisi).
  const snap = await A.client.from('calendar_feeds').update({ ics_text: 'BEGIN:VCALENDAR', last_status: 'OK' }).eq('id', feedId);
  check(snap.error && snap.error.code === '42501', '4. Sahip bile ics_text/last_status yazamaz (yalniz worker)', snap.error && snap.error.code);
  const snapIns = await A.client.from('calendar_feeds').insert({
    tenant_id: A.tenantId, property_id: A.propertyId, feed_url: URL2, import_from: '2026-12-01', ics_text: 'x'
  });
  check(snapIns.error && snapIns.error.code === '42501', '5. Eklerken de ics_text yazilamaz', snapIns.error && snapIns.error.code);

  // 6. Worker (service_role) yazar, sahip okur.
  const w = await admin.from('calendar_feeds').update({ ics_text: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR', ics_hash: 'h', last_status: 'OK', last_fetched_at: new Date().toISOString() }).eq('id', feedId);
  const r = await A.client.from('calendar_feeds').select('ics_text, last_status').eq('id', feedId).single();
  check(!w.error && r.data && r.data.last_status === 'OK' && /VCALENDAR/.test(r.data.ics_text), '6. Worker yazar, sahip okur', (w.error || r.error || {}).message);

  // 7. Sahip ayarlari degistirir.
  const on = await A.client.from('calendar_feeds').update({ auto_import: true, import_from: '2026-12-05', dismissed_reviews: ['R:X:1:2'] }).eq('id', feedId).select('auto_import, import_from, ics_text').single();
  check(!on.error && on.data.auto_import === true && on.data.import_from === '2026-12-05' && on.data.ics_text, '7. Otomatik ekleme, baslangic tarihi ve yoksayilanlar yazilir; icerik korunur', on.error && on.error.message);

  // 8. Adres degisince eski takvimin icerigi silinir, otomatik ekleme kapanir.
  const ch = await A.client.from('calendar_feeds').update({ feed_url: URL2 }).eq('id', feedId).select('auto_import, ics_text, last_status, dismissed_reviews').single();
  check(!ch.error && ch.data.auto_import === false && ch.data.ics_text === null && ch.data.last_status === null && ch.data.dismissed_reviews.length === 0,
    '8. Adres degisince icerik ve yoksayilanlar silinir, otomatik ekleme kapanir', ch.error ? ch.error.message : JSON.stringify(ch.data));

  // 9. Baska isletmenin mulkune takvim acilamaz.
  const cross = await B.client.from('calendar_feeds').insert({
    tenant_id: B.tenantId, property_id: A.propertyId, feed_url: URL1, import_from: '2026-12-01'
  });
  check(cross.error && cross.error.code === '42501', '9. Baska isletmenin mulkune takvim acilamaz', cross.error && cross.error.code);

  // 10. Baska isletme okuyamaz, degistiremez.
  const bRead = await B.client.from('calendar_feeds').select('id').eq('id', feedId);
  const bUpd = await B.client.from('calendar_feeds').update({ is_active: false }).eq('id', feedId).select('id');
  check(!bRead.error && bRead.data.length === 0 && !bUpd.error && bUpd.data.length === 0, '10. Baska isletme takvimi goremez ve degistiremez');

  // 11-12. Satis ve izleyici gizli adresi goremez.
  const sales = await makeMember(A.tenantId, 'sales', 'sales');
  const viewer = await makeMember(A.tenantId, 'viewer', 'viewer');
  const sRead = await sales.from('calendar_feeds').select('feed_url').eq('tenant_id', A.tenantId);
  const vRead = await viewer.from('calendar_feeds').select('feed_url').eq('tenant_id', A.tenantId);
  check(!sRead.error && sRead.data.length === 0, '11. Satis rolu gizli adresi goremez', sRead.error && sRead.error.message);
  check(!vRead.error && vRead.data.length === 0, '12. Izleyici gizli adresi goremez', vRead.error && vRead.error.message);
  const sIns = await sales.from('calendar_feeds').insert({ tenant_id: A.tenantId, property_id: A.propertyId, feed_url: URL1, import_from: '2026-12-01' });
  check(sIns.error && sIns.error.code === '42501', '13. Satis rolu takvim ekleyemez', sIns.error && sIns.error.code);

  // 14. anon hic okuyamaz.
  const anon = newClient();
  const an = await anon.from('calendar_feeds').select('id').limit(1);
  check(an.error && an.error.code === '42501', '14. anon takvim tablosuna erisemez', an.error ? an.error.code : 'hata yok');

  // 15. tenant_id degistirilemez.
  const mv = await admin.from('calendar_feeds').update({ tenant_id: B.tenantId }).eq('id', feedId);
  check(mv.error, '15. tenant_id degistirilemez (service_role dahil)', 'hata yok');

  // 16. Mulk silinince takvim de gider.
  const del = await A.client.from('calendar_feeds').delete().eq('id', feedId).select('id');
  check(!del.error && del.data.length === 1, '16. Sahip takvimi kaldirir', del.error && del.error.message);

  const mig = await admin.from('schema_migrations').select('version').eq('version', 143);
  check(!mig.error && mig.data.length === 1, '17. schema_migrations 143 yazili');
}

async function cleanup() {
  for (const t of tenants) await admin.from('tenants').delete().eq('id', t);
  for (const u of users) await admin.auth.admin.deleteUser(u);
}

(async () => {
  try {
    await run();
  } catch (e) {
    failed++;
    console.error('[FAIL] calisma hatasi\n       ' + (e && e.message ? e.message : e));
  } finally {
    try { await cleanup(); } catch (e) { console.error('temizlik hatasi: ' + e.message); }
    console.log(`\nTEST SUMMARY: ${passed} / ${passed + failed} TESTS PASSED`);
    process.exit(failed ? 1 : 0);
  }
})();
