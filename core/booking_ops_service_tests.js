// =============================================================================
// LEXBNB — REZERVASYON TAKIBI veri katmani ve detay metni (PR 2, cevrimdisi)
// core/booking_ops_service.js: yalniz phase145 RPC'leriyle yazar, surum
// cakismasini "yazilmadi + guncel satir" olarak doner, goc yokken salt okunur.
// core/booking_ops_detail.js: gecmis cumleleri (personel imzasi uydurulmaz).
// =============================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const S = require('./booking_ops_service.js');
const D = require('./booking_ops_detail.js');

let pass = 0, fail = 0;
function check(cond, name, detail) {
  if (cond) { pass++; console.log('  [PASS] ' + name); }
  else { fail++; console.error('  [FAIL] ' + name + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : '')); }
}
const strip = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

/** Sahte Supabase: tablo cevaplari ve rpc cevaplari; cagrilari kaydeder. */
function fakeDb(tables, rpcs) {
  const calls = [];
  return {
    calls,
    from(table) {
      const q = { table, ops: [] }; calls.push(q);
      const res = () => (typeof tables[table] === 'function' ? tables[table](q) : (tables[table] || { data: [], error: null }));
      const chain = {
        select(c) { q.ops.push(['select', c]); return chain; },
        eq(k, v) { q.ops.push(['eq', k, v]); return chain; },
        order() { return chain; }, limit() { return chain; },
        then(ok, ko) { return Promise.resolve(res()).then(ok, ko); }
      };
      ['insert', 'update', 'upsert', 'delete'].forEach(m => { chain[m] = () => { q.ops.push([m]); return chain; }; });
      return chain;
    },
    rpc(name, args) { calls.push({ rpc: name, args }); return Promise.resolve(typeof rpcs[name] === 'function' ? rpcs[name](args) : (rpcs[name] || { data: null, error: null })); }
  };
}

(async () => {
  console.log('\n== A. Kaynak sınırları ==');
  {
    const svc = strip('booking_ops_service.js'), det = strip('booking_ops_detail.js');
    check(!/innerHTML|outerHTML|insertAdjacentHTML/.test(det + svc), 'A1. Detay ve servis modülünde innerHTML yok (CSP)');
    const rpcs = (svc.match(/'(set_|save_|get_|confirm_)[a-z_]+'/g) || []).map(x => x.slice(1, -1)).sort();
    check(JSON.stringify(rpcs) === JSON.stringify(['confirm_property_guest_times', 'get_booking_ops_settings', 'save_booking_ops_note', 'save_booking_special_request', 'set_booking_invoice_status', 'set_booking_ops_settings', 'set_booking_ops_status']),
      'A2. Servis yalnız phase145 RPC\'lerini çağırır', rpcs);
    check(!/\.(insert|update|upsert|delete)\(/.test(svc), 'A3. Tablolara doğrudan yazma yok (sürüm denetimi atlanamaz)');
    check(!/door_code|wifi|address/.test(svc), 'A4. Kapı kodu / wifi / adres okunmaz');
    check(!/\.(from|rpc)\(/.test(det), 'A5. Detay modülü ağa çıkmaz');
    const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
    check(!/booking_ops_status|booking_special_requests|booking_ops_notes|booking_ops_events/.test(app), 'A6. Yeni tablolar açılış yüklemesine (loadTenantAppData) eklenmedi (açılış bütçesi)');
  }

  console.log('\n== B. Okuma ==');
  {
    const db = fakeDb({
      booking_ops_status: { data: [{ booking_id: 'b1', ready_state: 'READY', version: 2 }], error: null },
      booking_special_requests: { data: [{ id: 'r', booking_id: 'b1', state: 'OPEN' }, { id: 'r2', booking_id: 'b1', state: 'DONE' }], error: null },
      booking_ops_notes: { data: [], error: null },
      property_guest_settings: { data: [{ property_id: 'p', check_in_time: '15:00', check_out_time: '11:00', times_confirmed_at: null }], error: null }
    }, { get_booking_ops_settings: { data: { tracking_start: '2026-12-25', version: 0, source: 'default' }, error: null } });
    const r = await S.loadAll(db, 'T');
    check(r.schemaReady && r.status.b1.version === 2 && r.requests.b1.length === 2 && r.settings.tracking_start === '2026-12-25',
      'B1. Durum, istek, not ve ayar tek seferde okunur', r);
    check(r.times.p.confirmKnown === true && r.times.p.confirmedAt === null, 'B2. Saat onayı okunur (doğrulanmamış saat ayırt edilir)', r.times);
    check(db.calls.filter(c => c.table).every(c => c.ops.some(o => o[0] === 'eq' && o[1] === 'tenant_id' && o[2] === 'T')), 'B3. Her sorgu işletmeyle sınırlı (RLS ikinci kat)');
    const miss = { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.booking_ops_status'" } };
    const db2 = fakeDb({
      booking_ops_status: miss, booking_special_requests: miss, booking_ops_notes: miss,
      property_guest_settings: q => (q.ops[0][1].includes('times_confirmed_at') ? { data: null, error: { code: '42703', message: 'column property_guest_settings.times_confirmed_at does not exist' } } : { data: [{ property_id: 'p', check_in_time: '16:00', check_out_time: '10:00' }], error: null })
    }, { get_booking_ops_settings: { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } } });
    const r2 = await S.loadAll(db2, 'T');
    check(r2.schemaReady === false && r2.times.p.checkIn === '16:00' && r2.times.p.confirmKnown === false, 'B4. Göç yokken salt okunur kalır; saatler onaysız okunur (ekran çalışır)', r2);
    const db3 = fakeDb({ booking_ops_status: { data: null, error: { code: '500', message: 'boom' } } }, {});
    const r3 = await S.loadAll(db3, 'T');
    check(r3.schemaReady === true && r3.partial === true && r3.errors.length === 1, 'B5. Okuma hatası "kayıt yok" sayılmaz; kısmi olarak işaretlenir', r3);
  }

  console.log('\n== C. Yazma sonuçları ==');
  {
    let args = null;
    const db = fakeDb({}, {
      set_booking_ops_status: a => { args = a; return { data: { success: true, row: { booking_id: 'b', version: 4 } }, error: null }; },
      save_booking_special_request: { data: { success: false, error: 'VERSION_CONFLICT', current: { id: 'r', version: 7 } }, error: null },
      set_booking_invoice_status: { data: null, error: { code: '42501', message: 'FORBIDDEN_ROLE: Fatura durumunu degistirme yetkiniz yok.' } },
      save_booking_ops_note: { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.save_booking_ops_note' } },
      set_booking_ops_settings: { data: null, error: { code: '22023', message: 'INVALID_VALUE: Takip baslangici bugunden sonra olamaz.' } }
    });
    const ok = await S.setStatus(db, 'T', 'b', 'ready', 'READY', 3, '');
    check(ok.ok && ok.row.version === 4 && args.p_expected_version === 3 && args.p_note === null && args.p_field === 'ready', 'C1. Başarı: satır döner; beklenen sürüm gönderilir', { ok, args });
    const c = await S.saveRequest(db, 'T', 'b', { id: 'r', description: 'x', version: 6 });
    check(c.conflict && c.current.version === 7 && !c.ok, 'C2. Sürüm çakışması: yazılmadı + güncel satır', c);
    const f = await S.setInvoice(db, 'T', 'b', { status: 'ISSUED' });
    check(f.error === 'FORBIDDEN' && /yetkiniz yok/.test(f.message), 'C3. Yetki reddi anlaşılır mesajla', f);
    const m = await S.saveNote(db, 'T', 'b', { body: 'x' });
    check(m.error === 'SCHEMA' && /phase145/.test(m.message), 'C4. Göç yoksa yazma "kaydedildi" demez; nedeni söyler', m);
    const v = await S.setSettings(db, 'T', { tracking_start: '2099-01-01' });
    check(v.error === 'INVALID' && /bugunden sonra/.test(v.message), 'C5. Sunucunun doğrulama mesajı kullanıcıya iletilir', v);
    const net = await S.setStatus(fakeDb({}, { set_booking_ops_status: () => { throw new Error('Failed to fetch'); } }), 'T', 'b', 'ready', 'READY', 0);
    check(net.error === 'NETWORK', 'C6. Ağ hatası yakalanır, sessiz geçmez', net);
    const n2 = await S.saveNote(fakeDb({}, { save_booking_ops_note: a => ({ data: { success: true, row: a }, error: null }) }), 'T', 'b', { id: 'n', body: 'değişmesin', state: 'RESOLVED', version: 1 });
    check(n2.ok && n2.row.p_body === null && n2.row.p_state === 'RESOLVED', 'C7. Var olan notta yalnız durum gönderilir (metin değişmez)', n2.row);
  }

  console.log('\n== D. İşlem geçmişi metni ==');
  {
    const rows = [
      { kind: 'CLEANING', action: 'STATUS', new_value: 'DONE', cleaning_task_id: 't1', actor: 'm', created_at: '2026-12-25T12:00:00Z' },
      { kind: 'CLEANING_EXECUTION', action: 'CLEANED', new_value: 'CLEANED', cleaning_task_id: 't1', actor: 's', created_at: '2026-12-25T11:00:00Z' },
      { kind: 'CLEANING', action: 'STATUS', new_value: 'DONE', cleaning_task_id: 't2', actor: 'm', created_at: '2026-12-25T10:00:00Z' },
      { kind: 'READY', action: 'SET', new_value: 'READY', actor: null, created_at: '2026-12-25T09:00:00Z' }
    ];
    const lines = D.historyLines(rows, { m: 'Yönetici Mert', s: 'Ayşe' });
    check(/kontrolüyle onaylandı/.test(lines[0].text) && lines[0].who === 'Yönetici Mert', 'D1. İmzalı temizliğin onayı yöneticinin adıyla "kontrolüyle onaylandı"', lines[0]);
    check(/Temizlikçi/.test(lines[1].text) && lines[1].who === 'Ayşe', 'D2. Temizlikçinin imzası temizlikçinin adıyla', lines[1]);
    check(/temizlikçi imzası yok/.test(lines[2].text), 'D3. Doğrudan "yapıldı": temizlikçi imzası yok diye yazılır (uydurulmaz)', lines[2]);
    check(lines[3].who === 'Sistem' && lines[0].when === '25 Ara 15:00', 'D4. Kişisiz satır "Sistem"; saat İstanbul', lines.map(x => x.when));
    const all = ['READY', 'REVIEW', 'RATING', 'REQUEST', 'NOTE', 'CLEANING', 'CLEANING_EXECUTION', 'INVOICE'].map(k => D.eventText({ kind: k, action: 'SET', new_value: null }, new Set()));
    check(all.every(t => t && t !== 'İşlem'), 'D5. Her geçmiş türünün Türkçe cümlesi var', all);
  }

  console.log(`\nbooking_ops_service_tests: ${pass} geçti, ${fail} kaldı`);
  if (fail) process.exit(1);
})();
