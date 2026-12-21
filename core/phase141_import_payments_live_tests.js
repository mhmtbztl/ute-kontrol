/**
 * PHASE 141 — AKTARILAN TAHSILATLARIN GERI ALINMASI (CANLI DAVRANIS TESTI)
 *
 * Takvimden aktarim, notta "alindi" yazan tutari booking_payments'a yazar.
 * phase57 odemesi olan rezervasyonun silinmesini reddettigi icin, phase141
 * olmadan bu aktarim geri alinamazdi. Olculen davranislar:
 *
 *   1. Kontrol grubu: rezervasyon + bagli odeme birlikte geri aliniyor,
 *      parti siliniyor.
 *   2. Kullanici sonradan BASKA bir odeme eklediyse rezervasyon ve aktarilan
 *      odeme silinmiyor, atlaniyor (hata yok).
 *   3. Aktarilan odeme sonradan duzenlendiyse ayni sekilde atlaniyor.
 *   4. Odeme tarihi kapanmis aya dusuyorsa HICBIR SEY silinmiyor.
 *   5. Bag satiri tek hedefli: rezervasyon ve odeme ayni satirda olamaz.
 *   6. Ayni odeme iki kez baglanamaz.
 *   7. viewer odeme bagi yazamiyor.
 *
 * Goc uygulanmamis veritabaninda KIRMIZI kalir (sutun yok).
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
const ONAY = 'AKTARIMI GERI AL';
const rnd = () => Math.random().toString(36).slice(2, 8);

async function makeOwner(label) {
  const email = `p141_${label}_${stamp}@lexbnb-e2e.test`;
  const password = 'P141!' + stamp + 'Aa';
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`${label} kullanici: ${error.message}`);
  users.push(data.user.id);
  const client = newClient();
  const { error: e2 } = await client.auth.signInWithPassword({ email, password });
  if (e2) throw new Error(`${label} giris: ${e2.message}`);
  const { data: t, error: e3 } = await client.rpc('create_tenant_and_owner', {
    p_company_name: `Phase141 ${label} ${stamp}`, p_full_name: 'P141'
  });
  if (e3) throw new Error(`${label} tenant: ${e3.message}`);
  tenants.push(t.tenant_id);
  const { data: p, error: e4 } = await client.from('properties')
    .insert({ tenant_id: t.tenant_id, name: 'Villa ' + label, slug: `p141${label}${stamp}`, base_price: 12000,
      activated_on: '2026-01-01' })
    .select().single();
  if (e4) throw new Error(`${label} mulk: ${e4.message}`);
  return { client, tenantId: t.tenant_id, propertyId: p.id };
}

async function makeMember(tenantId, label, role) {
  const email = `p141_${label}_${stamp}@lexbnb-e2e.test`;
  const password = 'P141!' + stamp + 'Aa';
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

/** Takvimden aktarimin yazdigi sekil: parti + rezervasyon + odeme + iki bag. */
async function takvimAktarimi(sahip, ayar) {
  const a = ayar || {};
  const ay = String(a.ay || 10).padStart(2, '0');
  const gun = a.gun || 5;
  const { data: parti, error: pe } = await sahip.client.from('finance_import_batches').insert({
    tenant_id: sahip.tenantId, file_hash: 'h141' + stamp + rnd(), filename: 'villa.ics',
    row_count: 1, imported_amount: 30000
  }).select('id').single();
  if (pe) throw new Error('parti: ' + pe.message);
  const { data: rez, error: re } = await sahip.client.from('bookings').insert({
    tenant_id: sahip.tenantId, property_id: sahip.propertyId,
    booking_code: 'TAKVIM-' + stamp + rnd(), guest_name: 'Takvim Misafiri', channel: 'Direct',
    check_in: `2026-${ay}-${String(gun).padStart(2, '0')}`,
    check_out: `2026-${ay}-${String(gun + 2).padStart(2, '0')}`,
    gross_amount: 30000
  }).select('id').single();
  if (re) throw new Error('rezervasyon: ' + re.message);
  const { data: ode, error: oe } = await sahip.client.from('booking_payments').insert({
    tenant_id: sahip.tenantId, booking_id: rez.id,
    paid_on: a.paidOn || `2026-${ay}-${String(gun).padStart(2, '0')}`,
    amount: 10000, kind: 'DEPOSIT', method: null, note: 'Takvimden aktarıldı'
  }).select('id').single();
  if (oe) throw new Error('odeme: ' + oe.message);
  const { error: be } = await sahip.client.from('finance_import_batch_rows').insert([
    { tenant_id: sahip.tenantId, batch_id: parti.id, booking_id: rez.id, source_row_num: 2 },
    { tenant_id: sahip.tenantId, batch_id: parti.id, booking_payment_id: ode.id, source_row_num: 2 }
  ]);
  if (be) throw new Error('bag: ' + be.message);
  return { batchId: parti.id, bookingId: rez.id, paymentId: ode.id };
}

const varMi = async (tablo, id) => {
  const { data, error } = await admin.from(tablo).select('id').eq('id', id);
  if (error) throw new Error(tablo + ': ' + error.message);
  return (data || []).length === 1;
};
const geriAl = (sahip, batchId) => sahip.client.rpc('undo_finance_import', {
  p_tenant_id: sahip.tenantId, p_batch_id: batchId, p_confirm: ONAY
});

async function run() {
  const A = await makeOwner('a');
  const viewer = await makeMember(A.tenantId, 'viewer', 'viewer');

  // 1. Kontrol grubu
  const a1 = await takvimAktarimi(A, { gun: 3 });
  const { data: s1, error: e1 } = await geriAl(A, a1.batchId);
  check(!e1 && s1 && s1.success === true, '1. Odemeli takvim aktarimi geri alinabiliyor', e1 && e1.message);
  check(s1 && s1.deleted_bookings === 1 && s1.deleted_payments === 1 && s1.skipped_modified === 0,
    '2. Rezervasyon ve aktarilan odeme birlikte siliniyor', JSON.stringify(s1));
  check(!(await varMi('bookings', a1.bookingId)) && !(await varMi('booking_payments', a1.paymentId)),
    '3. Veritabaninda ikisi de kalmadi');
  check(s1 && s1.batch_removed === true && !(await varMi('finance_import_batches', a1.batchId)),
    '4. Parti silindi (ayni takvim yeniden yuklenebilir)', JSON.stringify(s1));

  // 2. Kullanici sonradan baska odeme ekledi
  const a2 = await takvimAktarimi(A, { gun: 10 });
  const { data: ek, error: eke } = await A.client.from('booking_payments').insert({
    tenant_id: A.tenantId, booking_id: a2.bookingId, paid_on: '2026-10-11', amount: 5000, kind: 'BALANCE'
  }).select('id').single();
  check(!eke, '5. Sonradan elle odeme eklenebiliyor (kurulum)', eke && eke.message);
  const { data: s2, error: e2 } = await geriAl(A, a2.batchId);
  check(!e2 && s2 && s2.deleted_bookings === 0 && s2.deleted_payments === 0 && s2.skipped_modified === 2,
    '6. Elle odemesi olan rezervasyon atlaniyor, hata vermiyor', (e2 && e2.message) || JSON.stringify(s2));
  check(await varMi('bookings', a2.bookingId) && await varMi('booking_payments', a2.paymentId)
    && await varMi('booking_payments', ek && ek.id),
    '7. Rezervasyon, aktarilan odeme ve elle odeme yerinde');

  // 3. Aktarilan odeme sonradan duzenlendi
  const a3 = await takvimAktarimi(A, { gun: 15 });
  await new Promise(r => setTimeout(r, 30));
  const { error: ue } = await A.client.from('booking_payments')
    .update({ method: 'CASH' }).eq('id', a3.paymentId);
  check(!ue, '8. Aktarilan odemenin yontemi duzenlenebiliyor (kurulum)', ue && ue.message);
  const { data: s3, error: e3 } = await geriAl(A, a3.batchId);
  check(!e3 && s3 && s3.deleted_bookings === 0 && s3.deleted_payments === 0,
    '9. Duzenlenmis odemeli rezervasyon silinmiyor', (e3 && e3.message) || JSON.stringify(s3));
  check(await varMi('bookings', a3.bookingId) && await varMi('booking_payments', a3.paymentId),
    '10. Kullanicinin duzenledigi odeme yerinde');

  // 4. Odeme tarihi kapanmis ayda (rezervasyon acik ayda)
  const a4 = await takvimAktarimi(A, { ay: 11, gun: 20, paidOn: '2026-07-15' });
  const { error: ce } = await admin.from('monthly_financial_closes').insert({
    tenant_id: A.tenantId, year: 2026, month: 7, status: 'CLOSED', closed_at: new Date().toISOString()
  });
  check(!ce, '11. Temmuz kapatilabiliyor (kurulum)', ce && ce.message);
  const { error: e4 } = await geriAl(A, a4.batchId);
  check(e4 && String(e4.message || '').indexOf('CLOSED_PERIOD_BLOCK') !== -1,
    '12. Odemesi kapanmis ayda olan aktarim geri ALINAMIYOR', e4 ? e4.message : 'hata donmedi');
  check(await varMi('bookings', a4.bookingId) && await varMi('booking_payments', a4.paymentId),
    '13. Kapanmis ay engelinde hicbir kayit silinmedi');

  // 5. Tek hedef kurali
  const a5 = await takvimAktarimi(A, { gun: 25 });
  const { error: ie } = await A.client.from('finance_import_batch_rows').insert({
    tenant_id: A.tenantId, batch_id: a5.batchId, booking_id: a5.bookingId,
    booking_payment_id: a5.paymentId, source_row_num: 9
  });
  check(ie && /chk_batch_row_single_target|check constraint/i.test(ie.message || ''),
    '14. Bag satiri rezervasyon ve odemeyi ayni anda tasiyamiyor', ie ? ie.message : 'kabul edildi');

  // 6. Ayni odeme ikinci kez baglanamaz
  const { error: de } = await A.client.from('finance_import_batch_rows').insert({
    tenant_id: A.tenantId, batch_id: a5.batchId, booking_payment_id: a5.paymentId, source_row_num: 9
  });
  check(de && /uq_import_batch_rows_payment|duplicate/i.test(de.message || ''),
    '15. Ayni odeme iki kez baglanamiyor', de ? de.message : 'kabul edildi');

  // 7. viewer odeme bagi yazamaz
  const { error: ve } = await viewer.from('finance_import_batch_rows').insert({
    tenant_id: A.tenantId, batch_id: a5.batchId, booking_payment_id: a5.paymentId, source_row_num: 9
  });
  check(ve && (ve.code === '42501' || /row-level security/i.test(ve.message || '')),
    '16. viewer odeme bagi yazamiyor (RLS)', ve ? ve.code + ' ' + ve.message : 'viewer yazabildi');

  // Kontrol: a5 hala temiz geri alinir
  const { data: s5, error: e5 } = await geriAl(A, a5.batchId);
  check(!e5 && s5 && s5.deleted_bookings === 1 && s5.deleted_payments === 1,
    '17. Reddedilen bag denemeleri sonrasi aktarim yine geri alinabiliyor', (e5 && e5.message) || JSON.stringify(s5));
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
