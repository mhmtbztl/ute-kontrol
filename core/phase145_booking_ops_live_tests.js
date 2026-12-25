/** Phase145 — Rezervasyon Takibi yazma, gecmis, fatura notu, saat varsayilani (CANLI, YALNIZ TEST PROJESI).
 *  Kullanici 25.12.2026 (docs/REZERVASYON_TAKIBI_PLAN.md, PR 2).
 *  Olculen: anon ve yabanci kiraci kapisi; rol matrisi (ev hazir = operasyon yonetimi,
 *  yorum/degerlendirme = satis yazma, fatura = satis YA DA finans yazma, ayar = yonetim);
 *  istemci tablolara dogrudan yazamaz; surum cakismasinda veri kaybi yok (guncel satir doner);
 *  gecmis tetikleyiciyle, dogru kisiyle ve cift kayitsiz yazilir; personel imzasi ile
 *  yonetici onayi ayri satirdir ve dogrudan "yapildi" personel imzasi uydurmaz;
 *  Phase 36 mulk hazirligi bagimsiz; KVKK silme; sifirlama; rezervasyon silme; saat varsayilani yok. */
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
const yetki = e => !!e && (String(e.code) === '42501' || /permission denied|FORBIDDEN/i.test(String(e.message)));
const TABLES = ['booking_ops_settings', 'booking_ops_status', 'booking_special_requests', 'booking_ops_notes', 'booking_ops_events'];

async function user(label, s) {
  const email = `p145_${label}_${s}@lexbnb-e2e.test`, password = 'P145!' + s;
  const d = must(await admin.auth.admin.createUser({ email, password, email_confirm: true }), label);
  users.push(d.user.id);
  const c = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, opts);
  must(await c.auth.signInWithPassword({ email, password }), label);
  clients.push(c);
  return { id: d.user.id, c };
}

const events = async (bookingId) => must(await admin.from('booking_ops_events').select('*').eq('booking_id', bookingId).order('created_at'), 'gecmis');
const setStatus = (c, t, b, field, value, version, note = null) =>
  c.rpc('set_booking_ops_status', { p_tenant_id: t, p_booking_id: b, p_field: field, p_value: value, p_note: note, p_expected_version: version });

async function run() {
  const s = Date.now();
  try {
    const own = await user('own', s), mgr = await user('mgr', s), sls = await user('sls', s), stf = await user('stf', s),
      vwr = await user('vwr', s), ldg = await user('ldg', s), atk = await user('atk', s);
    const A = must(await own.c.rpc('create_tenant_and_owner', { p_company_name: 'P145 A ' + s, p_full_name: 'P145' }), 'A').tenant_id;
    tenants.push(A);
    const B = must(await atk.c.rpc('create_tenant_and_owner', { p_company_name: 'P145 B ' + s, p_full_name: 'P145' }), 'B').tenant_id;
    tenants.push(B);
    must(await admin.from('tenant_members').insert([
      { tenant_id: A, user_id: mgr.id, role: 'manager' }, { tenant_id: A, user_id: sls.id, role: 'sales' },
      { tenant_id: A, user_id: stf.id, role: 'staff' }, { tenant_id: A, user_id: vwr.id, role: 'viewer' },
      { tenant_id: A, user_id: ldg.id, role: 'viewer' }]), 'uyeler');
    // Finans yazma izni olan, satis yazma izni olmayan kisi (phase107 izin matrisi).
    must(await own.c.rpc('set_member_permissions', { p_tenant_id: A, p_user_id: ldg.id, p_permissions: { 'ledger.write': true, 'sales.write': false } }), 'izin');

    const prop = must(await own.c.from('properties').insert({ tenant_id: A, name: 'P145 Villa', slug: 'p145' + s, base_price: 10000, clean_cost: 1500 }).select().single(), 'mulk');
    const bk = (code, ci, co, extra = {}) => ({ tenant_id: A, property_id: prop.id, booking_code: code + s, guest_name: 'Takip Misafiri', channel: 'Direct', check_in: ci, check_out: co, gross_amount: 10000, ...extra });
    const b1 = must(await admin.from('bookings').insert(bk('B1', '2031-12-10', '2031-12-14')).select().single(), 'b1').id;
    const b2 = must(await admin.from('bookings').insert(bk('B2', '2031-12-20', '2031-12-22')).select().single(), 'b2').id;
    const bx = must(await admin.from('bookings').insert(bk('BX', '2031-11-01', '2031-11-03', { status: 'CANCELLED' })).select().single(), 'iptal').id;

    // ---------------------------------------------------------------- A. Kapilar
    let anonOk = true;
    for (const t of TABLES) { const r = await anon.from(t).select('*').limit(1); if (!r.error) anonOk = false; }
    const anonRpc = await anon.rpc('set_booking_ops_status', { p_tenant_id: A, p_booking_id: b1, p_field: 'ready', p_value: 'READY', p_note: null, p_expected_version: 0 });
    const anonInv = await anon.rpc('set_booking_invoice_status', { p_tenant_id: A, p_booking_id: b1, p_status: 'ISSUED', p_invoice_date: null, p_invoice_number: null, p_note: null, p_expected_version: 0 });
    check(anonOk && yetki(anonRpc.error) && yetki(anonInv.error), 'A1. Anon bes tabloyu okuyamaz, takip ve fatura RPC\'lerini calistiramaz', hata(anonRpc.error) + ' / ' + hata(anonInv.error));
    let direkt = true;
    for (const t of ['booking_ops_status', 'booking_ops_events']) {
      const row = t === 'booking_ops_status' ? { booking_id: b1, tenant_id: A, ready_state: 'READY' } : { tenant_id: A, booking_id: b1, kind: 'READY', action: 'SET' };
      const r = await own.c.from(t).insert(row);
      if (!r.error) direkt = false;
    }
    check(direkt, 'A2. Sahip bile durum ve gecmis tablolarina dogrudan yazamaz (gecmis uydurulamaz, surum atlanamaz)', 'YAZDI');
    let r = await setStatus(atk.c, A, b1, 'ready', 'READY', 0);
    const r2 = await setStatus(atk.c, B, b1, 'ready', 'READY', 0);
    const gor = await atk.c.from('booking_ops_events').select('id').eq('booking_id', b1);
    check(yetki(r.error) && !!r2.error && /BOOKING_NOT_FOUND/.test(hata(r2.error)) && (gor.data || []).length === 0,
      'A3. Yabanci kiraci A\'nin rezervasyonuna durum yazamaz (kendi kiracisi uzerinden de) ve gecmisi goremez', hata(r.error) + ' / ' + hata(r2.error));

    // ---------------------------------------------------------------- B. Rol matrisi
    r = await setStatus(stf.c, A, b1, 'ready', 'READY', 0);
    const stfOku = await stf.c.from('booking_ops_status').select('booking_id');
    check(yetki(r.error) && (stfOku.data || []).length === 0, 'B1. Personel (staff) ev hazir yazamaz, takip verisini okuyamaz', hata(r.error));
    r = await setStatus(sls.c, A, b1, 'ready', 'READY', 0);
    check(yetki(r.error), 'B2. Satis rolu ev hazir yazamaz (operasyon yonetimi ister)', hata(r.error) || 'YAZDI');
    r = await setStatus(mgr.c, A, b1, 'ready', 'READY', 0);
    check(!r.error && r.data.success && r.data.row.ready_state === 'READY' && r.data.row.version === 1 && r.data.row.ready_changed_by === mgr.id,
      'B3. Yonetici ev hazir yazar; kim/ne zaman satirda', hata(r.error) || JSON.stringify(r.data));
    r = await setStatus(sls.c, A, b1, 'review', 'REQUESTED', 1);
    const r3 = await setStatus(sls.c, A, b1, 'rating', 'GOOD', 2, 'Cok temiz biraktilar');
    check(!r.error && r.data.success && r.data.row.review_changed_by === sls.id && !r3.error && r3.data.success && r3.data.row.guest_rating === 'GOOD',
      'B4. Satis rolu yorum talebi ve misafir degerlendirmesi yazar', hata(r.error) + ' / ' + hata(r3.error));
    r = await setStatus(vwr.c, A, b1, 'review', 'NOT_REQUESTED', 3);
    const vwrOku = await vwr.c.from('booking_ops_status').select('booking_id').eq('booking_id', b1);
    check(yetki(r.error) && (vwrOku.data || []).length === 1, 'B5. Izleyici okur ama yazamaz', hata(r.error) || 'YAZDI');
    r = await ldg.c.rpc('set_booking_invoice_status', { p_tenant_id: A, p_booking_id: b1, p_status: 'ISSUED', p_invoice_date: '2031-12-15', p_invoice_number: 'F-145', p_note: 'e-Arsiv', p_expected_version: 0 });
    check(!r.error && r.data.success && r.data.row.status === 'ISSUED' && r.data.row.note === 'e-Arsiv',
      'B6. Finans yazma izinli kisi fatura durumunu ve notunu yazar', hata(r.error) || JSON.stringify(r.data));
    const l1 = await setStatus(ldg.c, A, b1, 'review', 'NOT_REQUESTED', 3);
    const l2 = await ldg.c.rpc('save_booking_special_request', { p_tenant_id: A, p_booking_id: b1, p_request_id: null, p_description: 'Bebek yatagi', p_due_at: null, p_note: null, p_state: 'OPEN', p_expected_version: 0 });
    const l3 = await ldg.c.from('bookings').update({ guest_name: 'Degisti' }).eq('id', b1).select('id');
    const ad = must(await admin.from('bookings').select('guest_name').eq('id', b1).single(), 'ad').guest_name;
    check(yetki(l1.error) && yetki(l2.error) && (l3.data || []).length === 0 && ad === 'Takip Misafiri',
      'B7. Finans yazma izni yalniz faturayi acar: yorum, ozel istek ve rezervasyon yazamaz', [hata(l1.error), hata(l2.error), (l3.data || []).length, ad].join(' / '));
    r = await sls.c.rpc('set_booking_invoice_status', { p_tenant_id: A, p_booking_id: b2, p_status: 'ISSUED', p_invoice_date: null, p_invoice_number: null, p_note: null, p_expected_version: 0 });
    const vInv = await vwr.c.rpc('set_booking_invoice_status', { p_tenant_id: A, p_booking_id: b2, p_status: 'NOT_ISSUED', p_invoice_date: null, p_invoice_number: null, p_note: null, p_expected_version: 1 });
    check(!r.error && r.data.success && yetki(vInv.error), 'B8. Satis faturayi yazar; izleyici yazamaz', hata(r.error) + ' / ' + hata(vInv.error));

    // Ayarlar
    const varsayilan = must(await sls.c.rpc('get_booking_ops_settings', { p_tenant_id: A }), 'ayar');
    const bugun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
    check(varsayilan.source === 'default' && varsayilan.version === 0 && varsayilan.tracking_start <= bugun && varsayilan.tracking_start >= '2026-12-01',
      'B9. Ayar yoksa takip baslangici canliya alinma tarihidir (gocun uygulandigi gun / isletmenin acildigi gun)', JSON.stringify(varsayilan));
    r = await sls.c.rpc('set_booking_ops_settings', { p_tenant_id: A, p_tracking_start: '2026-12-01', p_default_check_in: '16:00', p_default_check_out: '10:00', p_expected_version: 0 });
    const ileri = await own.c.rpc('set_booking_ops_settings', { p_tenant_id: A, p_tracking_start: '2099-01-01', p_default_check_in: null, p_default_check_out: null, p_expected_version: 0 });
    const kotuSaat = await own.c.rpc('set_booking_ops_settings', { p_tenant_id: A, p_tracking_start: '2026-12-01', p_default_check_in: '25:00', p_default_check_out: null, p_expected_version: 0 });
    const ownSet = await own.c.rpc('set_booking_ops_settings', { p_tenant_id: A, p_tracking_start: '2026-12-01', p_default_check_in: '16:00', p_default_check_out: '10:00', p_expected_version: 0 });
    check(yetki(r.error) && !!ileri.error && !!kotuSaat.error && !ownSet.error && ownSet.data.success && ownSet.data.row.default_check_in === '16:00',
      'B10. Takip ayarini yalniz yonetim degistirir; gelecek tarih ve gecersiz saat reddedilir', [hata(r.error), hata(ileri.error), hata(kotuSaat.error), hata(ownSet.error)].join(' / '));

    // ---------------------------------------------------------------- C. Eszamanlilik
    const ikisi = await Promise.all([setStatus(mgr.c, A, b2, 'ready', 'READY', 0), setStatus(own.c, A, b2, 'ready', 'NOT_READY', 0)]);
    const kazanan = ikisi.find(x => x.data && x.data.success), kaybeden = ikisi.find(x => x.data && x.data.success === false);
    const son = must(await admin.from('booking_ops_status').select('ready_state, version').eq('booking_id', b2).single(), 'son');
    check(!!kazanan && !!kaybeden && kaybeden.data.error === 'VERSION_CONFLICT' && !!kaybeden.data.current
      && son.ready_state === kazanan.data.row.ready_state && son.version === 1 && kaybeden.data.current.ready_state === son.ready_state,
      'C1. Ayni anda ilk kayit: biri yazar, digeri cakisma ve GUNCEL satiri alir (sessiz ustune yazma yok)', JSON.stringify({ ikisi: ikisi.map(x => x.data || hata(x.error)), son }));
    r = await setStatus(own.c, A, b1, 'ready', 'NOT_READY', 1); // b1 surumu artik 3
    const b1son = must(await admin.from('booking_ops_status').select('ready_state, review_state, guest_rating, version').eq('booking_id', b1).single(), 'b1');
    check(!r.error && r.data.success === false && r.data.error === 'VERSION_CONFLICT' && r.data.current.version === 3
      && b1son.ready_state === 'READY' && b1son.review_state === 'REQUESTED' && b1son.guest_rating === 'GOOD',
      'C2. Eski surumle yazma reddedilir; baskasinin yorum ve degerlendirme kaydi kaybolmaz', JSON.stringify({ d: r.data, b1son }));
    const istek = must(await sls.c.rpc('save_booking_special_request', { p_tenant_id: A, p_booking_id: b1, p_request_id: null, p_description: 'Erken giris', p_due_at: null, p_note: null, p_state: 'OPEN', p_expected_version: 0 }), 'istek').row;
    must(await mgr.c.rpc('save_booking_special_request', { p_tenant_id: A, p_booking_id: b1, p_request_id: istek.id, p_description: 'Erken giris 13:00', p_due_at: null, p_note: null, p_state: 'OPEN', p_expected_version: 1 }), 'istek2');
    r = await sls.c.rpc('save_booking_special_request', { p_tenant_id: A, p_booking_id: b1, p_request_id: istek.id, p_description: 'Erken giris', p_due_at: null, p_note: null, p_state: 'DONE', p_expected_version: 1 });
    const istekSon = must(await admin.from('booking_special_requests').select('description, state, version').eq('id', istek.id).single(), 'istek son');
    check(!r.error && r.data.error === 'VERSION_CONFLICT' && istekSon.description === 'Erken giris 13:00' && istekSon.state === 'OPEN' && r.data.current.description === 'Erken giris 13:00',
      'C3. Ozel istekte eski surum yazmaz; yeni metin korunur ve kullaniciya doner', JSON.stringify({ d: r.data && r.data.error, istekSon }));
    r = await sls.c.rpc('set_booking_invoice_status', { p_tenant_id: A, p_booking_id: b1, p_status: 'NOT_ISSUED', p_invoice_date: null, p_invoice_number: null, p_note: null, p_expected_version: 0 });
    const fat = must(await admin.from('booking_invoice_status').select('status, invoice_number, version').eq('booking_id', b1).single(), 'fatura');
    check(!r.error && r.data.error === 'VERSION_CONFLICT' && fat.status === 'ISSUED' && fat.invoice_number === 'F-145',
      'C4. Faturada eski surum (0) kesilmis faturayi geri alamaz', JSON.stringify({ d: r.data && r.data.error, fat }));

    // ---------------------------------------------------------------- D. Gecmis
    let ev = await events(b1);
    const ready = ev.filter(e => e.kind === 'READY');
    check(ready.length === 1 && ready[0].actor === mgr.id && ready[0].new_value === 'READY' && ready[0].old_value === null,
      'D1. Ev hazir gecmise bir kez, dogru kisiyle yazilir (reddedilen cakisma iz birakmaz)', JSON.stringify(ready));
    check(ev.some(e => e.kind === 'REVIEW' && e.actor === sls.id) && ev.some(e => e.kind === 'RATING' && e.new_value === 'GOOD')
      && !JSON.stringify(ev).includes('Cok temiz'), 'D2. Yorum ve degerlendirme gecmiste; degerlendirme notunun metni gecmise yazilmaz', JSON.stringify(ev.map(e => [e.kind, e.new_value])));
    const reqEv = ev.filter(e => e.kind === 'REQUEST');
    const invEv = ev.filter(e => e.kind === 'INVOICE');
    check(reqEv.length === 2 && reqEv[0].action === 'CREATED' && reqEv[1].action === 'UPDATED' && invEv.length === 1 && invEv[0].actor === ldg.id,
      'D3. Ozel istek (olusturma + duzenleme) ve fatura kesimi gecmiste; reddedilenler yok', JSON.stringify(ev.map(e => [e.kind, e.action, e.actor])));

    // Temizlik: personel imzasi + yonetici onayi
    const cbk = must(await admin.from('bookings').insert(bk('BC', '2026-12-01', '2026-12-05')).select().single(), 'gecmis rez').id;
    const kisi = must(await own.c.from('operational_people').insert({ tenant_id: A, kind: 'CLEANER', full_name: 'Ayse Temiz', phone: '05550000145', user_id: stf.id }).select().single(), 'kisi');
    const ct = must(await own.c.from('cleaning_tasks').insert({ tenant_id: A, property_id: prop.id, booking_id: cbk, task_date: '2026-12-05', cleaner_name: 'Ayse', amount: 1500, is_paid: false, status: 'PLANNED' }).select().single(), 'temizlik');
    const atama = must(await own.c.rpc('assign_cleaning_task', { p_cleaning_task_id: ct.id, p_person_id: kisi.id, p_template_id: null }), 'atama');
    must(await stf.c.rpc('sign_cleaning_done', { p_execution_id: atama.execution_id }), 'Z imzasi');
    ev = await events(cbk);
    const zEv = ev.filter(e => e.kind === 'CLEANING_EXECUTION');
    check(ev.some(e => e.kind === 'CLEANING' && e.action === 'CREATED' && e.actor === own.id) && zEv.length === 1 && zEv[0].new_value === 'CLEANED' && zEv[0].actor === stf.id
      && !ev.some(e => e.kind === 'CLEANING' && e.new_value === 'DONE'),
      'D4. Personel imzasi personelin adiyla yazilir; gorev henuz "yapildi" degil (gider yok)', JSON.stringify(ev.map(e => [e.kind, e.action, e.new_value, e.actor])));
    must(await mgr.c.rpc('inspect_cleaning', { p_execution_id: atama.execution_id, p_approve: true, p_m_marks: {}, p_inspector_note: null }), 'M onayi');
    ev = await events(cbk);
    const done = ev.filter(e => e.kind === 'CLEANING' && e.new_value === 'DONE');
    check(done.length === 1 && done[0].actor === mgr.id && ev.filter(e => e.kind === 'CLEANING_EXECUTION').length === 1 && !ev.some(e => e.new_value === 'INSPECTED'),
      'D5. Yonetici onayi tek satir (gorev DONE, yoneticinin adiyla); INSPECTED ayrica yazilmaz, cift kayit yok', JSON.stringify(ev.map(e => [e.kind, e.new_value, e.actor])));

    // Dogrudan "yapildi" (Operasyon ekranindaki markCleaningDone yolu): personel imzasi uydurulmaz
    const ct2 = must(await own.c.from('cleaning_tasks').insert({ tenant_id: A, property_id: prop.id, booking_id: b2, task_date: '2026-12-06', cleaner_name: 'Ayse', amount: 1200, is_paid: false, status: 'PLANNED' }).select().single(), 'temizlik2');
    must(await own.c.from('cleaning_tasks').update({ status: 'DONE', completed_at: new Date().toISOString() }).eq('id', ct2.id), 'yapildi');
    ev = (await events(b2)).filter(e => e.cleaning_task_id === ct2.id);
    check(ev.filter(e => e.kind === 'CLEANING' && e.new_value === 'DONE').length === 1 && ev.every(e => e.kind !== 'CLEANING_EXECUTION') && ev.find(e => e.new_value === 'DONE').actor === own.id,
      'D6. Yonetici dogrudan "yapildi" dediginde gecmiste personel imzasi gorunmez; yonetici adiyla tek satir', JSON.stringify(ev.map(e => [e.kind, e.new_value])));
    const tutar = must(await admin.from('cleaning_tasks').select('amount, status, is_paid').eq('id', ct.id).single(), 'tutar');
    check(Number(tutar.amount) === 1500 && tutar.status === 'DONE' && tutar.is_paid === false, 'D7. Gecmis tetikleyicisi temizlik tutarina ve odeme durumuna dokunmaz', JSON.stringify(tutar));

    // ---------------------------------------------------------------- E. Phase 36 bagimsizligi
    must(await own.c.from('housekeeping_status_overrides').upsert({ tenant_id: A, property_id: prop.id, status: 'BLOCKED_MAINTENANCE' }, { onConflict: 'property_id' }), 'mulk durumu');
    const v2 = must(await admin.from('booking_ops_status').select('version').eq('booking_id', b2).single(), 'v2').version;
    must(await setStatus(mgr.c, A, b2, 'ready', 'READY', v2), 'hazir');
    const hk = must(await admin.from('housekeeping_status_overrides').select('status').eq('property_id', prop.id).single(), 'hk');
    must(await own.c.from('housekeeping_status_overrides').update({ status: 'SALES_READY' }).eq('property_id', prop.id), 'mulk durumu 2');
    const b2durum = must(await admin.from('booking_ops_status').select('ready_state').eq('booking_id', b2).single(), 'b2');
    check(hk.status === 'BLOCKED_MAINTENANCE' && b2durum.ready_state === 'READY',
      'E1. Rezervasyonun ev hazir durumu ile mulkun satis hazirligi (Phase 36) birbirini degistirmez', JSON.stringify({ hk, b2durum }));

    // ---------------------------------------------------------------- F. Kurallar
    r = await setStatus(own.c, A, bx, 'ready', 'READY', 0);
    const n1 = await setStatus(own.c, A, b1, 'ready', 'READY', 3, 'not');
    const uzun = await sls.c.rpc('save_booking_special_request', { p_tenant_id: A, p_booking_id: b1, p_request_id: null, p_description: 'x'.repeat(301), p_due_at: null, p_note: null, p_state: 'OPEN', p_expected_version: 0 });
    check(/BOOKING_CANCELLED/.test(hata(r.error)) && /INVALID_VALUE/.test(hata(n1.error)) && !!uzun.error,
      'F1. Iptal rezervasyon takip edilmez; ev hazira not yazilmaz; 300 karakteri asan istek reddedilir', [hata(r.error), hata(n1.error), hata(uzun.error)].join(' / '));
    r = await stf.c.rpc('save_booking_ops_note', { p_tenant_id: A, p_booking_id: b1, p_note_id: null, p_body: 'Havuz pompasi ses yapiyor', p_state: null, p_expected_version: 0 });
    check(yetki(r.error), 'F2. Personel (staff) rezervasyona operasyon notu yazamaz (rezervasyonu okuyamaz)', hata(r.error) || 'YAZDI');
    const not = must(await mgr.c.rpc('save_booking_ops_note', { p_tenant_id: A, p_booking_id: b1, p_note_id: null, p_body: 'Havuz pompasi ses yapiyor', p_state: null, p_expected_version: 0 }), 'not').row;
    const degis = await mgr.c.rpc('save_booking_ops_note', { p_tenant_id: A, p_booking_id: b1, p_note_id: not.id, p_body: 'Baska metin', p_state: null, p_expected_version: 1 });
    r = await sls.c.rpc('save_booking_ops_note', { p_tenant_id: A, p_booking_id: b1, p_note_id: not.id, p_body: null, p_state: 'RESOLVED', p_expected_version: 1 });
    const notSon = must(await admin.from('booking_ops_notes').select('body, state, resolved_by').eq('id', not.id).single(), 'not son');
    check(!!degis.error && !r.error && r.data.success && notSon.body === 'Havuz pompasi ses yapiyor' && notSon.state === 'RESOLVED' && notSon.resolved_by === sls.id,
      'F3. Notun metni degismez; durum Cozuldu olur, kimin cozdugu yazilir', JSON.stringify({ e: hata(degis.error), notSon }));

    // ---------------------------------------------------------------- G. Saat varsayilani
    const p2 = must(await own.c.from('properties').insert({ tenant_id: A, name: 'P145 Ikinci', slug: 'p145b' + s, base_price: 9000 }).select().single(), 'mulk2');
    must(await own.c.from('property_guest_settings').insert({ tenant_id: A, property_id: p2.id, door_code: '1234' }), 'giris bilgisi');
    let pgs = must(await admin.from('property_guest_settings').select('check_in_time, check_out_time, times_confirmed_at').eq('property_id', p2.id).single(), 'saat');
    check(pgs.check_in_time === null && pgs.check_out_time === null && pgs.times_confirmed_at === null,
      'G1. Saat girilmeyen yeni giris kaydinda 15:00/11:00 uydurulmaz (bos kalir)', JSON.stringify(pgs));
    must(await admin.from('property_guest_settings').update({ check_in_time: '15:00', check_out_time: '11:00' }).eq('property_id', p2.id), 'eski saat');
    r = await sls.c.rpc('confirm_property_guest_times', { p_tenant_id: A, p_property_id: p2.id });
    const onay = await own.c.rpc('confirm_property_guest_times', { p_tenant_id: A, p_property_id: p2.id });
    pgs = must(await admin.from('property_guest_settings').select('check_in_time, check_out_time, times_confirmed_at').eq('property_id', p2.id).single(), 'saat2');
    check(yetki(r.error) && !onay.error && pgs.check_in_time === '15:00' && pgs.check_out_time === '11:00' && !!pgs.times_confirmed_at,
      'G2. Saat onayi yalniz yonetimde; onay saati DEGISTIRMEZ, yalniz onay zamanini yazar', JSON.stringify({ e: hata(r.error), pgs }));

    // ---------------------------------------------------------------- H. KVKK silme
    const guest = must(await admin.from('guests').insert({ tenant_id: A, first_name: 'Kvkk', last_name: 'Misafir', phone: '05551450145' }).select().single(), 'misafir');
    const kb = must(await admin.from('bookings').insert(bk('BK', '2032-01-10', '2032-01-12', { primary_guest_id: guest.id, guest_name: 'Kvkk Misafir', guest_phone: '05551450145' })).select().single(), 'kvkk rez').id;
    must(await setStatus(mgr.c, A, kb, 'ready', 'READY', 0), 'k hazir');
    must(await setStatus(sls.c, A, kb, 'rating', 'BAD', 1, 'Komsulardan sikayet'), 'k puan');
    must(await sls.c.rpc('save_booking_special_request', { p_tenant_id: A, p_booking_id: kb, p_request_id: null, p_description: 'Glutensiz kahvalti', p_due_at: null, p_note: null, p_state: 'OPEN', p_expected_version: 0 }), 'k istek');
    must(await sls.c.rpc('save_booking_ops_note', { p_tenant_id: A, p_booking_id: kb, p_note_id: null, p_body: 'Kvkk Misafir gec gelecek', p_state: null, p_expected_version: 0 }), 'k not');
    must(await sls.c.rpc('set_booking_invoice_status', { p_tenant_id: A, p_booking_id: kb, p_status: 'ISSUED', p_invoice_date: null, p_invoice_number: null, p_note: 'Kvkk Misafir adina', p_expected_version: 0 }), 'k fatura');
    r = await own.c.rpc('erase_guest_personal_data', { p_tenant_id: A, p_guest_id: guest.id, p_confirm: 'MISAFIRI SIL' });
    const kst = must(await admin.from('booking_ops_status').select('*').eq('booking_id', kb).single(), 'k durum');
    const kReq = must(await admin.from('booking_special_requests').select('id').eq('booking_id', kb), 'k istek say').length;
    const kNot = must(await admin.from('booking_ops_notes').select('id').eq('booking_id', kb), 'k not say').length;
    const kInv = must(await admin.from('booking_invoice_status').select('status, note').eq('booking_id', kb).single(), 'k fatura');
    const kEv = await events(kb);
    check(!r.error && kst.guest_rating === null && kst.guest_rating_note === null && kst.ready_state === 'READY' && kReq === 0 && kNot === 0
      && kInv.status === 'ISSUED' && kInv.note === null && !kEv.some(e => ['RATING', 'REQUEST', 'NOTE'].includes(e.kind)) && kEv.some(e => e.kind === 'READY'),
      'H1. KVKK silme: degerlendirme, ozel istek, not ve fatura notu silinir; ev hazir ve fatura durumu kalir', JSON.stringify({ e: hata(r.error), kst, kReq, kNot, kInv, kEv: kEv.map(x => x.kind) }));
    check(!JSON.stringify(kEv).includes('Kvkk'), 'H2. KVKK silme sirasinda gecmise yeni kisisel satir yazilmaz', JSON.stringify(kEv));

    // ---------------------------------------------------------------- I. Rezervasyon silme ve sifirlama
    const sayB2 = (await events(b2)).length;
    must(await own.c.rpc('delete_booking_atomic', { p_booking_id: b2, p_tenant_id: A }), 'silme');
    const kalanSt = must(await admin.from('booking_ops_status').select('booking_id').eq('booking_id', b2), 'st').length;
    const kalanEv = (await events(b2)).length;
    check(sayB2 > 0 && kalanSt === 0 && kalanEv === 0, 'I1. Rezervasyon silinince takip durumu ve gecmisi de silinir', JSON.stringify({ sayB2, kalanSt, kalanEv }));
    r = await own.c.rpc('reset_tenant_data', { p_tenant_id: A, p_confirm: 'VERILERI SIFIRLA' });
    const sonra = {};
    for (const t of TABLES) { const q = await admin.from(t).select('tenant_id').eq('tenant_id', A); sonra[t] = (q.data || []).length; }
    check(!r.error && sonra.booking_ops_status === 0 && sonra.booking_special_requests === 0 && sonra.booking_ops_notes === 0 && sonra.booking_ops_events === 0 && sonra.booking_ops_settings === 1,
      'I2. Isletme sifirlama takip kayitlarini ve gecmisi siler; takip ayari (ayar) kalir', JSON.stringify({ e: hata(r.error), sonra }));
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
