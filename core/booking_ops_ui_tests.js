// =============================================================================
// LEXBNB — REZERVASYON TAKIBI ARAYUZU (core/booking_ops_ui.js) — sahte DOM
// innerHTML BILEREK yok: modul onu kullanirsa test TypeError ile kirilir.
// =============================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const E = require('./booking_ops_tracking.js');

let pass = 0, fail = 0;
function check(cond, name, detail) {
  if (cond) { pass++; console.log('  [PASS] ' + name); }
  else { fail++; console.error('  [FAIL] ' + name + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : '')); }
}

// ---------------------------------------------------------------- sahte DOM --
class Node {
  constructor(tag) { this.tagName = tag ? String(tag).toUpperCase() : '#text'; this.attrs = new Map(); this.children = []; this.parentNode = null; this._text = ''; this.listeners = {}; this.value = ''; this.open = false; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'value') this.value = String(v); if (k === 'open') this.open = true; }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  hasAttribute(k) { return this.attrs.has(k); }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; return c; }
  get firstChild() { return this.children[0] || null; }
  set textContent(v) { this.children = []; this._text = String(v); }
  get textContent() { return this.tagName === '#text' ? this._text : this._text + this.children.map(c => c.textContent).join(''); }
  get classList() { const s = (this.getAttribute('class') || '').split(/\s+/); return { contains: c => s.includes(c) }; }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter(x => x !== fn); }
  closest(sel) { let n = this; while (n) { if (n.matches && n.matches(sel)) return n; n = n.parentNode; } return null; }
  matches(sel) { const m = sel.match(/^\[([a-z-]+)(?:="([^"]*)")?\]$/); if (!m) return false; return this.attrs.has(m[1]) && (m[2] === undefined || this.attrs.get(m[1]) === m[2]); }
  all() { return this.children.reduce((a, c) => a.concat([c], c.all()), []); }
  querySelectorAll(sel) { return this.all().filter(n => n.matches(sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  contains(n) { while (n) { if (n === this) return true; n = n.parentNode; } return false; }
  byTag(t) { return this.all().filter(n => n.tagName === t.toUpperCase()); }
  byClass(c) { return this.all().filter(n => n.tagName !== '#text' && n.classList.contains(c)); }
}
global.document = {
  activeElement: null,
  createElement: t => new Node(t),
  createTextNode: t => { const n = new Node(null); n._text = String(t); return n; }
};
function fire(root, target, type) {
  (root.listeners[type] || []).forEach(fn => fn({ type, target }));
}

// ------------------------------------------------------------------- veri --
const NOW = { date: '2026-12-28', time: '13:00' };
const PROPS = [{ key: 'zirve', id: 'p-zirve', name: 'Villa Zirve' }, { key: 'seyir', id: 'p-seyir', name: 'Villa Seyir' }];
const bookings = [
  { id: 'a', propertyId: 'p-zirve', villa: 'zirve', guest: 'Ahmet Yılmaz', bookingCode: 'BK-1', channel: 'BOOKING', checkIn: '2026-12-28', checkOut: '2026-12-30', pax: 8, status: 'CONFIRMED' },
  { id: 'b', propertyId: 'p-seyir', villa: 'seyir', guest: 'Ayşe Kaya', bookingCode: 'BK-2', channel: 'AIRBNB', checkIn: '2027-01-05', checkOut: '2027-01-07', pax: 2, status: 'CONFIRMED' },
  { id: 'c', propertyId: 'p-seyir', villa: 'seyir', guest: 'Can Er', bookingCode: 'BK-3', channel: 'AIRBNB', checkIn: '2026-12-26', checkOut: '2026-12-28', pax: 3, status: 'CONFIRMED' }
];
const tasks = [{ id: 't1', propertyId: 'p-zirve', villa: 'zirve', date: '2026-12-27', status: 'PLANNED', workflowState: 'AWAITING_INSPECTION' }];
const rows = E.buildRows({ bookings, cleaningTasks: tasks, invoiceRows: [{ booking_id: 'c', status: 'ISSUED' }], properties: PROPS, now: NOW,
  channelName: c => ({ BOOKING: 'Booking.com', AIRBNB: 'Airbnb' }[c] || c) });
const data = () => ({ rows, today: NOW.date, properties: PROPS, channels: [{ code: 'AIRBNB', name: 'Airbnb' }, { code: 'BOOKING', name: 'Booking.com' }] });

const UI = require('./booking_ops_ui.js');

console.log('\n== A. Kaynak sınırları ==');
{
  const src = fs.readFileSync(path.join(__dirname, 'booking_ops_ui.js'), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  check(!/innerHTML|outerHTML|insertAdjacentHTML/.test(code), 'A1. innerHTML / insertAdjacentHTML yok');
  check(!/setAttribute\(\s*['"]style|['"]style['"]\s*:/.test(code) && !/\son[a-z]+=/.test(code), 'A2. Satır içi style= ve on* işleyici yok (CSP)');
  check(!/\.(insert|update|upsert|delete|rpc)\(|fetch\(/.test(code) && (code.match(/(?<!Array)\.from\(/g) || []).length === 1 && /from\('property_guest_settings'\)/.test(code),
    'A3. Arayüz modülü veritabanına doğrudan yazmaz (yazma yalnız booking_ops_service üzerinden)');
  const eng = fs.readFileSync(path.join(__dirname, 'booking_ops_tracking.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  check(!/supabase|\.from\(|fetch\(|localStorage/.test(eng), 'A4. Motor saf: ağ ve depolama yok');
  // Acilis butcesi (L-163, 2,22 MiB; PR 1 sonunda bosluk ~3,5 KB): takip modulleri acilista
  // yuklenmez, app.js'te yalniz ince yukleyici kalir. PR 2/3 yeni kodu ayri tembel modullere koyar.
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  check(!/<script[^>]*src="core\/booking_ops/.test(html), 'A5. Takip modülleri index.html ile açılışta yüklenmez');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8').replace(/\r\n/g, '\n');
  const bas = app.indexOf('// REZERVASYON TAKIBI (PR 1');
  const son = app.indexOf('\n}', app.indexOf('function renderBookingOpsTab')) + 2;
  const blok = bas >= 0 && son > bas ? Buffer.byteLength(app.slice(bas, son), 'utf8') : Infinity;
  check(blok <= 2048, 'A6. app.js içindeki takip yükleyicisi ≤ 2 KB (mantık tembel modülde)', blok);
  const disari = (app.slice(0, bas) + app.slice(son)).replace(/renderBookingOpsTab/g, '').match(/booking_ops|BookingOps|bookingOps/g) || [];
  check(disari.length === 0, 'A7. app.js takip modülüne yalnız yükleyiciden bağlanır (dışarıda yalnız renderBookingOpsTab)', disari);
}

console.log('\n== B. Masaüstü tablo ==');
{
  const root = new Node('div');
  const ui = UI.mount(root, { getData: data, isPhone: () => false });
  ui.render();
  const ths = root.byTag('th').map(n => n.textContent);
  check(JSON.stringify(ths) === JSON.stringify(['Villa', 'Misafir', 'Giriş', 'Çıkış', 'Ev hazır', 'Temizlik', 'Fatura', 'Yorum talebi', 'Misafir durumu', 'Özel istek']),
    'B1. Spec 9 sütunları sırayla', ths);
  check(root.byTag('tbody')[0].children.length === 3, 'B2. Üç rezervasyon listelenir');
  const first = root.byTag('tbody')[0].children[0];
  check(first.getAttribute('data-rt-row') === 'a', 'B3. Varsayılan sıra öncelik: bugün giriş en üstte', first.getAttribute('data-rt-row'));
  const st = first.byClass('rt-st');
  check(st.every(s => s.byClass('rt-st__label').length === 1 && (s.classList.contains('rt-st--none') || s.byClass('rt-st__icon').length === 1)), 'B4. Her durum simge + etiket taşır (renk tek başına değil); bilinmeyen tek "—"');
  check(first.textContent.includes('Onay bekliyor'), 'B5. Temizlikçi bitirdi, yönetici onayı bekliyor açıkça yazıyor');
  check(first.textContent.includes('14:00 · varsayılan'), 'B6. Mülk saati yoksa varsayılan olduğu yazıyor');
  const cRow = root.byTag('tbody')[0].children.find(r => r.getAttribute('data-rt-row') === 'c');
  check(cRow.textContent.includes('Kesildi'), 'B7. Fatura durumu mevcut fatura kaydından');
}

console.log('\n== C. Hızlı filtre, saklama ==');
{
  let saved = null;
  const root = new Node('div');
  const ui = UI.mount(root, { getData: data, isPhone: () => false, storage: { load: () => null, save: o => { saved = o; } } });
  ui.render();
  const chip = root.querySelector('[data-rt-quick="departures"]');
  check(chip && chip.textContent === 'Bugün çıkış1', 'C1. Hızlı filtrede sayaç', chip && chip.textContent);
  fire(root, chip, 'click');
  check(root.byTag('tbody')[0].children.length === 1 && root.byTag('tbody')[0].children[0].getAttribute('data-rt-row') === 'c', 'C2. "Bugün çıkış" tıklanınca uygulanır');
  check(saved && saved.quick === 'departures', 'C3. Seçim kullanıcı tercihine kaydedilir', saved);
  check(!Object.prototype.hasOwnProperty.call(saved, 'search'), 'C4. Arama metni saklanmaz');
  const root2 = new Node('div');
  UI.mount(root2, { getData: data, isPhone: () => false, storage: { load: () => ({ quick: 'upcoming', sort: 'villa', view: 'cards' }), save: () => {} } }).render();
  check(root2.querySelector('[data-rt-quick="upcoming"]').getAttribute('aria-pressed') === 'true' && root2.byClass('rt-card').length === 1,
    'C5. Saklanan filtre ve görünüm açılışta geri gelir');
  const root3 = new Node('div');
  UI.mount(root3, { getData: data, isPhone: () => false, storage: { load: () => ({ quick: 'kotu<script>', sort: '??' }), save: () => {} } }).render();
  check(root3.querySelector('[data-rt-quick="all"]').getAttribute('aria-pressed') === 'true', 'C6. Bozuk saklı değer yok sayılır');
}

console.log('\n== D. Telefon: kart ==');
{
  const root = new Node('div');
  UI.mount(root, { getData: data, isPhone: () => true }).render();
  const cards = root.byClass('rt-card');
  check(cards.length === 3 && root.byTag('table').length === 0, 'D1. Telefonda varsayılan kart görünümü');
  const c = cards[0];
  const labels = c.byTag('dt').map(n => n.textContent);
  check(JSON.stringify(labels) === JSON.stringify(['Ev hazır', 'Temizlik', 'Fatura', 'Yorum']), 'D2. Kartta dört temel takip alanı', labels);
  const villa = c.byClass('rt-card__villa')[0];
  const kids = c.all();
  check(villa.tagName === 'H3' && villa.textContent === 'Villa Zirve' && kids.indexOf(villa) < kids.indexOf(c.byClass('rt-card__guest')[0]),
    'D3. Villa birincil başlık (h3), misafir ikincil başlık');
  check(c.byClass('rt-card__stay')[0].textContent === '28–30 Ara · 2 gece · 8 kişi · Booking.com', 'D4. Tarih · gece · misafir · kanal tek satır', c.byClass('rt-card__stay')[0].textContent);
  const ready = c.byTag('dd')[0];
  check(ready.textContent.includes('—') && !ready.textContent.includes('✓'), 'D5. Ev hazır kaydı yok: "—", tamamlandı gösterilmez');
  check(root.querySelector('[data-rt-view="list"]') === null, 'D6a. Görünüm seçici ana ekranı kalabalıklaştırmaz (filtre panelinde)');
  fire(root, root.querySelector('[data-rt-panel]'), 'click');
  fire(root, root.querySelector('[data-rt-view="list"]'), 'click');
  check(root.byTag('table').length === 1, 'D6. Kullanıcı panelden liste görünümüne geçebilir');
}

console.log('\n== P. Telefon: filtre alanı, durum etiketi ==');
{
  let saved = null;
  const root = new Node('div');
  UI.mount(root, { getData: data, isPhone: () => true, storage: { load: () => null, save: o => { saved = o; } } }).render();
  check(root.querySelector('[data-rt-field="propertyId"]') === null && root.querySelector('[data-rt-field="sort"]') === null
    && root.querySelector('[data-rt-panel]') && root.querySelector('[data-rt-quick="all"]'),
    'P1. Telefonda hızlı filtreler ve tek "Filtre" düğmesi; villa/kanal/sıralama kapalı panelde');
  const btn = root.querySelector('[data-rt-panel]');
  check(btn.getAttribute('aria-expanded') === 'false', 'P2. Filtre düğmesi kapalı olduğunu bildirir');
  fire(root, btn, 'click');
  const villaSel = root.querySelector('[data-rt-field="propertyId"]');
  check(villaSel && root.querySelector('[data-rt-field="channel"]') && root.querySelector('[data-rt-field="from"]') && root.querySelector('[data-rt-field="sort"]')
    && root.querySelector('[data-rt-panel]').getAttribute('aria-expanded') === 'true', 'P3. Panel: villa, kanal, tarih, sıralama tek yerde');
  villaSel.value = 'p-seyir';
  fire(root, villaSel, 'change');
  const chip = root.querySelector('[data-rt-unset="propertyId"]');
  check(chip && chip.textContent.startsWith('Villa Seyir') && root.byClass('rt-filter-btn__count')[0].textContent === '1',
    'P4. Etkin filtre kompakt etiket ve düğmede sayı olarak görünür', chip && chip.textContent);
  check(root.byClass('rt-card').length === 2, 'P5. Filtre uygulanır');
  fire(root, root.querySelector('[data-rt-unset="propertyId"]'), 'click');
  check(root.querySelector('[data-rt-unset="propertyId"]') === null && root.byClass('rt-card').length === 3 && saved.propertyId === '',
    'P6. Etiketten tek dokunuşla filtre kaldırılır');
  const r2 = new Node('div');
  UI.mount(r2, { getData: data, isPhone: () => true, storage: { load: () => ({ view: 'list' }), save: () => {} } }).render();
  check(r2.byClass('rt-card').length === 3, 'P7. Masaüstünde seçilen liste görünümü telefonda kartı bozmaz (ayrı tercih)');
  const tags = id => root.querySelector('[data-rt-row="' + id + '"]').byClass('rt-stage')[0];
  check(tags('a').textContent === 'Bugün giriş' && tags('a').classList.contains('rt-stage--arrive'), 'P8. Bugün giriş: metin + renk', tags('a').textContent);
  check(tags('c').textContent === 'Bugün çıkış' && tags('c').classList.contains('rt-stage--depart'), 'P9. Bugün çıkış: metin + renk', tags('c').textContent);
  check(tags('b').textContent === 'Yaklaşan · 8 gün' && tags('b').classList.contains('rt-stage--soon'), 'P10. Yaklaşan: kaç gün kaldığı yazar', tags('b').textContent);
}

console.log('\n== E. Arama, ayrıntı, boş durum ==');
{
  let opened = null;
  const root = new Node('div');
  UI.mount(root, { getData: data, isPhone: () => false, onOpen: id => { opened = id; } }).render();
  const search = root.querySelector('[data-rt-field="search"]');
  search.value = 'ayse';
  fire(root, search, 'input');
  check(root.byTag('tbody')[0].children.length === 1 && root.byTag('tbody')[0].children[0].getAttribute('data-rt-row') === 'b', 'E1. Arama anında süzer (Ayşe ~ ayse)');
  const btn = root.querySelector('[data-rt-expand="b"]');
  fire(root, btn, 'click');
  const panel = root.querySelector('[data-rt-open="b"]');
  check(opened === null && root.querySelector('[data-rt-expand="b"]').getAttribute('aria-expanded') === 'true' && !!panel,
    'E2. Misafir adı operasyon detayını açar; finans paneli açılmaz (PR 2 madde 7)');
  fire(root, panel, 'click');
  check(opened === 'b', 'E2b. Finans paneli detaydaki ayrı düğmeyle açılır (madde 8)');
  const search2 = root.querySelector('[data-rt-field="search"]');
  search2.value = 'zzzz';
  fire(root, search2, 'input');
  check(root.textContent.includes('Bu filtreye uyan rezervasyon yok.'), 'E3. Sonuç yoksa açık mesaj');
  const empty = new Node('div');
  UI.mount(empty, { getData: () => ({ rows: [], today: NOW.date, properties: [], channels: [] }) }).render();
  check(empty.textContent.includes('İptal edilenler bu ekranda gösterilmez'), 'E4. Hiç rezervasyon yoksa ne gösterilmediği söylenir');
  const notice = new Node('div');
  UI.mount(notice, { getData: () => Object.assign(data(), { notice: 'Giriş/çıkış saatleri okunamadı' }) }).render();
  check(notice.textContent.includes('Giriş/çıkış saatleri okunamadı'), 'E5. Okunamayan veri ekranda söylenir');
}

console.log('\n== F. Uygulamaya bağlantı (mountApp) ==');
(async () => {
  const calls = [];
  const fakeDb = (result) => ({ from(table) {
    const q = { table, ops: [] }; calls.push(q);
    const chain = { select(cols) { q.ops.push(['select', cols]); return chain; }, eq(k, v) { q.ops.push(['eq', k, v]); return Promise.resolve(result); } };
    ['insert', 'update', 'upsert', 'delete'].forEach(m => { chain[m] = () => { q.ops.push([m]); return chain; }; });
    return chain;
  } });
  const app = { bookings, cleaningTasks: tasks, cleaningExecutions: [], bookingInvoiceStatus: [], villas: { zirve: { id: 'p-zirve', name: 'Villa Zirve' }, seyir: { id: 'p-seyir', name: 'Villa Seyir' } } };
  const store = {}; global.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  const root = new Node('div');
  const ui = UI.mountApp(root, { appData: () => app, tenantId: () => 'T1', userId: () => 'U1',
    db: () => fakeDb({ data: [{ property_id: 'p-zirve', check_in_time: '16:00', check_out_time: '11:00' }], error: null }),
    ops: () => ({ attachExecutions: (t) => t }), isActive: () => true, channelName: c => c });
  ui.render();
  await new Promise(r => setTimeout(r, 0));
  check(calls.length === 1 && calls[0].table === 'property_guest_settings' && calls[0].ops[0][1] === 'property_id, check_in_time, check_out_time',
    'F1. Yalnız iki saat sütunu okunur (kapı kodu, wifi okunmaz)', calls.map(c => c.ops));
  check(calls.every(c => c.ops.every(o => ['select', 'eq'].includes(o[0]))), 'F2. Yazma çağrısı yok');
  check(root.textContent.includes('16:00') && !root.textContent.includes('16:00 · varsayılan'), 'F3. Mülkün kayıtlı saati ekrana gelir');
  ui.render();
  await new Promise(r => setTimeout(r, 0));
  check(calls.length === 1, 'F4. Saatler işletme başına bir kez okunur', calls.length);
  fire(root, root.querySelector('[data-rt-quick="upcoming"]'), 'click');
  check(JSON.parse(store.LEXBNB_BOOKING_OPS_FILTERS_U1).quick === 'upcoming', 'F5. Filtre tercihi kullanıcı kimliğiyle cihazda saklanır');
  const root2 = new Node('div');
  UI.mountApp(root2, { appData: () => app, tenantId: () => 'T2', userId: () => 'U2', db: () => fakeDb({ data: null, error: { message: 'x' } }),
    ops: () => null, isActive: () => true }).render();
  await new Promise(r => setTimeout(r, 0));
  check(root2.textContent.includes('Giriş/çıkış saatleri okunamadı'), 'F6. Okuma hatası sessiz geçmez, ekranda söylenir');

  console.log('\n== G. İşletme değişimi, fatura okunamadı ==');
  {
    // T1'in saat sorgusu bitmeden T2'ye gecilir: T2 yuklemesi engellenmez, gec gelen T1 cevabi T2'ye yazilmaz.
    let tenant = 'T1';
    const bekleyen = {};
    const sorgular = [];
    const db = { from: () => ({ select: () => ({ eq: (k, v) => { sorgular.push(v); return new Promise(r => { bekleyen[v] = r; }); } }) }) };
    const root3 = new Node('div');
    const ui3 = UI.mountApp(root3, { appData: () => app, tenantId: () => tenant, userId: () => 'U3', db: () => db, ops: () => null, isActive: () => true });
    ui3.render();
    check(sorgular.join() === 'T1', 'G1. İlk işletmenin saatleri istenir', sorgular);
    tenant = 'T2';
    ui3.render();
    check(sorgular.join() === 'T1,T2', 'G2. Önceki sorgu bitmeden işletme değişince yeni işletmenin saatleri yine istenir', sorgular);
    bekleyen.T1({ data: [{ property_id: 'p-zirve', check_in_time: '09:00', check_out_time: '08:00' }], error: null });
    await new Promise(r => setTimeout(r, 0));
    check(!root3.textContent.includes('09:00'), 'G3. Geç gelen eski işletme cevabı yeni işletmenin ekranına yazılmaz');
    bekleyen.T2({ data: [{ property_id: 'p-zirve', check_in_time: '17:00', check_out_time: '10:00' }], error: null });
    await new Promise(r => setTimeout(r, 0));
    check(root3.textContent.includes('17:00') && ui3._access().tenantId === 'T2', 'G4. Yeni işletmenin saatleri yüklenir', ui3._access());
    tenant = 'T1';
    ui3.render();
    check(sorgular.join() === 'T1,T2,T1', 'G5. Eski işletmeye dönüşte saatler yeniden istenir (askıda kalmaz)', sorgular);

    // Fatura tablosu okunamadi (phase131 yok): "Bekliyor" denmez.
    const past = [{ id: 'z', propertyId: 'p-zirve', villa: 'zirve', guest: 'Ece', checkIn: '2026-12-20', checkOut: '2026-12-26', status: 'CONFIRMED', channel: 'BOOKING' }];
    const rowsU = E.buildRows({ bookings: past, properties: PROPS, now: NOW, trackingStart: '2026-12-01', invoiceKnown: false });
    const root4 = new Node('div');
    UI.mount(root4, { getData: () => ({ rows: rowsU, today: NOW.date, properties: PROPS, channels: [], notice: 'Fatura durumu okunamadı; fatura sütunu "—" gösteriyor (kesilmedi anlamına gelmez).' }), isPhone: () => false }).render();
    const faturaHucre = root4.byTag('tbody')[0].children[0].children[6];
    check(faturaHucre.textContent === '—' && /okunamadı/.test(faturaHucre.byClass('rt-st')[0].getAttribute('title') || ''), 'G6. Okunamayan fatura "—" ve nedeni; "Bekliyor" yazmaz', faturaHucre.textContent);
    // mountApp gercek bugunu kullanir: erken cikmis misafir (fatura takibi baslamis, takip icinde).
    const bugun = E.nowParts(new Date(), E.DEFAULT_TIMEZONE).date;
    const gun = n => new Date(Date.parse(bugun + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
    const erken = [{ id: 'y', propertyId: 'p-zirve', villa: 'zirve', guest: 'Ece', checkIn: gun(-2), checkOut: gun(2), status: 'CHECKED_OUT', channel: 'BOOKING' }];
    const hucre = (ready) => {
      const r5 = new Node('div');
      UI.mountApp(r5, { appData: () => Object.assign({}, app, { bookings: erken, cleaningTasks: [], bookingInvoiceSchemaReady: ready }),
        tenantId: () => 'T9', userId: () => 'U9', db: () => null, ops: () => null, isActive: () => true }).render();
      return { root: r5, td: r5.byTag('tbody')[0].children[0].children[6].textContent };
    };
    const okunamadi = hucre(false); const okundu = hucre(true);
    check(okunamadi.td === '—' && okunamadi.root.textContent.includes('kesilmedi anlamına gelmez') && /Bekliyor/.test(okundu.td),
      'G7. Uygulama bağlantısı okunamayan faturayı bilinmiyor geçirir; okunabilen kesilmemiş fatura "Bekliyor"', [okunamadi.td, okundu.td]);
  }
  console.log('\n== H. Tek dokunuş ve açılır detay (PR 2) ==');
  {
    const D = require('./booking_ops_detail.js');
    const opsBos = { status: {}, requests: {}, notes: {} };
    const tasksEx = tasks.map(t => Object.assign({}, t, { execution: { id: 'ex-' + t.id, status: 'CLEANED' } }));
    const rowsOps = E.buildRows({ bookings, cleaningTasks: tasksEx, invoiceRows: [], properties: PROPS, now: NOW, trackingStart: '2026-12-01', ops: opsBos });
    const mk = (extra, onAction) => {
      const root = new Node('div');
      const ui = UI.mount(root, { getData: () => Object.assign({ rows: rowsOps, today: NOW.date, properties: PROPS, channels: [], opsReady: true }, extra), isPhone: () => false, detail: D, onAction });
      ui.render();
      return { root, ui };
    };
    let r = mk({ can: {} });
    check(r.root.querySelectorAll('[data-rt-act]').length === 0, 'H1. Yetkisi olmayan (ör. izleyici) durum etiketlerini görür, düğme yok');
    const calls = [];
    const full = { ready: true, sales: true, invoice: true, ops: true, manage: false };
    r = mk({ can: full }, (...a) => calls.push(a));
    const aRow = r.root.querySelector('[data-rt-row="a"]');
    const btns = aRow.all().filter(n => n.hasAttribute && n.hasAttribute('data-rt-act'));
    check(btns.map(b => b.getAttribute('data-rt-act')).join() === 'ready,cleaning,invoice,review', 'H2. Dört temel durum tek dokunuş düğmesi (ev hazır, temizlik, fatura, yorum)', btns.map(b => b.getAttribute('data-rt-act')));
    check(btns.every(b => b.tagName === 'BUTTON' && /: /.test(b.getAttribute('aria-label') || '') && b.byClass('rt-st__label').length === 1), 'H3. Düğmeler simge/etiket taşır ve erişilebilir adı durumu söyler', btns.map(b => b.getAttribute('aria-label')));
    fire(r.root, btns[0], 'click');
    check(calls.length === 1 && calls[0][0] === 'ready' && calls[0][1] === 'a', 'H4. Ev hazır dokunuşu işlemi çağırır', calls);
    r = mk({ can: { ready: false, sales: true, invoice: true, ops: false } }, () => {});
    const sAct = r.root.querySelector('[data-rt-row="a"]').all().filter(n => n.hasAttribute && n.hasAttribute('data-rt-act')).map(b => b.getAttribute('data-rt-act'));
    const rowsNoExec = E.buildRows({ bookings, cleaningTasks: tasks, invoiceRows: [], properties: PROPS, now: NOW, trackingStart: '2026-12-01', ops: opsBos });
    const r0 = new Node('div');
    UI.mount(r0, { getData: () => ({ rows: rowsNoExec, today: NOW.date, properties: PROPS, channels: [], opsReady: true, can: full }), isPhone: () => false, detail: D }).render();
    check(!r0.querySelector('[data-rt-row="a"]').all().some(n => n.getAttribute && n.getAttribute('data-rt-act') === 'cleaning'),
      'H4b. "Onay bekliyor" ama denetim kaydı (icra) okunamadıysa temizlik düğmesi çıkmaz');
    check(sAct.join() === 'invoice,review', 'H5. Satış rolü ev hazır ve temizliği değiştiremez; fatura ve yorum değişir', sAct);
    r = mk({ can: full, busy: true }, () => {});
    check(r.root.querySelectorAll('[data-rt-act]').every(b => b.hasAttribute('disabled')), 'H6. Kayıt sürerken düğmeler kilitli (çift dokunuş iki yazma yapmaz)');
    r = mk({ can: full, opsReady: false }, () => {});
    const notOps = r.root.querySelector('[data-rt-row="a"]').all().filter(n => n.hasAttribute && n.hasAttribute('data-rt-act')).map(b => b.getAttribute('data-rt-act'));
    check(!notOps.includes('ready') && !notOps.includes('review') && !notOps.includes('invoice'), 'H7. Takip verisi okunamadıysa ev hazır/yorum/fatura düğmesi yok (yanlış kayıt riski)', notOps);
    const flashCalls = [];
    r = mk({ can: full, flash: { tone: 'ok', text: 'Kaydedildi', undo: true } }, (...a) => flashCalls.push(a));
    fire(r.root, r.root.querySelector('[data-rt-undo]'), 'click');
    check(flashCalls.length === 1 && flashCalls[0][0] === 'undo' && r.root.textContent.includes('Kaydedildi'), 'H8. Bildirimdeki "Geri al" işlemi çağırır');
    r = mk({ can: full, flash: { tone: 'conflict', text: 'başka biri', retry: true } }, () => {});
    check(!!r.root.querySelector('[data-rt-retry]') && !r.root.querySelector('[data-rt-undo]'), 'H9. Çakışmada "Yeniden uygula" çıkar');
    r = mk({ can: full }, () => {});
    fire(r.root, r.root.querySelector('[data-rt-expand="a"]'), 'click');
    const det = r.root.querySelector('[data-rt-detail="a"]');
    check(!!det && det.textContent.includes('Özel istekler') && det.textContent.includes('Misafir değerlendirmesi') && det.textContent.includes('Operasyon notları') && !!det.querySelector('[data-rt-open="a"]'),
      'H10. Detay: istekler, değerlendirme, notlar ve ayrı "Rezervasyon panelini aç"');
    const seg = det.querySelectorAll('[data-rt-act]').filter(b => b.getAttribute('data-rt-act') === 'rating').map(b => b.textContent);
    check(seg.join() === 'İyi,Orta,Kötü', 'H11. Misafir değerlendirmesi İyi / Orta / Kötü', seg);
    const hist = det.querySelector('[data-rt-act]') && det.querySelectorAll('[data-rt-act]').find(b => b.getAttribute('data-rt-act') === 'history');
    check(!!hist && hist.getAttribute('aria-expanded') === 'false' && !det.byClass('rt-history').length, 'H12. İşlem geçmişi kapalı gelir (ana görünümü kalabalıklaştırmaz)');
    r = mk({ can: Object.assign({}, full, { manage: true }), settingsVisible: true, settings: { tracking_start: '2026-12-01', version: 0 }, suspects: [{ id: 'p-zirve', name: 'Villa Zirve', checkIn: '15:00', checkOut: '11:00' }] }, () => {});
    check(r.root.textContent.includes('1 mülkte saat doğrulanmadı') && !!r.root.querySelector('[data-rt-ref="p-zirve"]'), 'H13. Yönetim, doğrulanmamış 15:00/11:00 saatlerini görür ve tek tek onaylar');
    r = mk({ can: full, settingsVisible: false }, () => {});
    check(!r.root.textContent.includes('Takip ayarları'), 'H14. Takip ayarları yönetim dışına görünmez');
  }

  console.log('\n== S. mountApp yazma akışı (sahte servis) ==');
  {
    const D = require('./booking_ops_detail.js');
    const bugun = E.nowParts(new Date(), E.DEFAULT_TIMEZONE).date;
    const gun = n => new Date(Date.parse(bugun + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
    const yaz = [];
    let cevap = null;
    const svc = {
      MESSAGES: { NOT_FOUND: 'yok', ERROR: 'hata' },
      loadAll: async () => ({ schemaReady: true, status: {}, requests: {}, notes: {}, settings: { tracking_start: gun(-30), version: 0 }, times: {}, errors: [] }),
      setStatus: async (db, t, b, field, value, version, note) => { yaz.push(['status', b, field, value, version, note]); return cevap ? cevap() : { ok: true, row: { booking_id: b, tenant_id: t, ready_state: field === 'ready' ? value : null, review_state: field === 'review' ? value : null, version: version + 1 } }; },
      saveRequest: async (db, t, b, req) => { yaz.push(['request', b, req]); return { ok: true, row: Object.assign({ id: req.id || 'r1', booking_id: b, created_at: new Date().toISOString() }, req, { id: req.id || 'r1', version: (req.version || 0) + 1 }) }; },
      saveNote: async () => ({ ok: true, row: {} }),
      setInvoice: async (db, t, b, inv) => { yaz.push(['invoice', b, inv]); return { ok: true, row: Object.assign({ booking_id: b }, inv, { version: (inv.version || 0) + 1 }) }; },
      setSettings: async () => ({ ok: true, row: {} }), confirmTimes: async () => ({ ok: true, row: {} }), loadHistory: async () => ({ ok: true, rows: [] })
    };
    const app = {
      bookings: [{ id: 'k1', propertyId: 'p-zirve', villa: 'zirve', guest: 'Deniz', checkIn: gun(1), checkOut: gun(3), status: 'CONFIRMED', channel: 'AIRBNB' },
        { id: 'k0', propertyId: 'p-zirve', villa: 'zirve', guest: 'Önceki', checkIn: gun(-2), checkOut: gun(0), status: 'CHECKED_OUT', channel: 'AIRBNB' }],
      cleaningTasks: [{ id: 'ct1', propertyId: 'p-zirve', villa: 'zirve', bookingId: 'k0', date: gun(0), status: 'PLANNED' }],
      cleaningExecutions: [], bookingInvoiceStatus: [], villas: { zirve: { id: 'p-zirve', name: 'Villa Zirve' } }
    };
    let onay = true, sorulan = [], inspected = [], marked = [];
    const root = new Node('div');
    const ui = UI.mountApp(root, { appData: () => app, tenantId: () => 'T1', userId: () => 'U1', db: () => ({}), ops: () => null, isActive: () => true,
      service: svc, detail: D, can: () => ({ ready: true, sales: true, invoice: true, ops: true, manage: true }),
      confirm: async (q) => { sorulan.push(q.message); return onay; }, inspect: async (id) => { inspected.push(id); return true; }, markDone: async (id) => { marked.push(id); return true; } });
    ui.render();
    await new Promise(r => setTimeout(r, 0));
    const hazir = () => root.querySelector('[data-rt-row="k1"]').all().find(n => n.getAttribute && n.getAttribute('data-rt-act') === 'ready');
    check(!!hazir() && /Bekliyor/.test(hazir().textContent), 'S1. Yarın giriş, kayıt yok: ev hazır "Bekliyor" ve dokunulabilir', hazir() && hazir().textContent);
    await ui.action('ready', 'k1');
    check(yaz[0] && yaz[0][2] === 'ready' && yaz[0][3] === 'READY' && yaz[0][4] === 0 && /Hazır/.test(hazir().textContent) && ui._flash().undo,
      'S2. Tek dokunuş: sürüm 0 ile READY yazılır, ekran "Hazır", geri al sunulur', yaz[0]);
    await ui.action('undo');
    check(yaz[1] && yaz[1][3] === null && yaz[1][4] === 1, 'S3. Geri al önceki değeri (kayıt yok = boş) güncel sürümle yazar', yaz[1]);
    // Cakisma: baskasi once "hazir degil" yazmis
    cevap = () => ({ conflict: true, current: { booking_id: 'k1', ready_state: 'NOT_READY', version: 5 } });
    await ui.action('ready', 'k1');
    const f = ui._flash();
    check(f.tone === 'conflict' && f.retry && /Hazır değil/.test(hazir().textContent), 'S4. Çakışmada yazılmaz; güncel kayıt gösterilir ve kullanıcıya söylenir', f);
    cevap = null;
    await ui.action('retry');
    const son = yaz[yaz.length - 1];
    check(son[3] === 'READY' && son[4] === 5, 'S5. "Yeniden uygula" niyeti (READY) güncel sürüm 5 üzerine yazar; tersine çevirmez', son);
    // Fatura: geri alma yok, kesildiyse geri donus onayla
    await ui.action('invoice', 'k0');
    const inv = yaz.find(x => x[0] === 'invoice');
    check(inv && inv[2].status === 'ISSUED' && inv[2].invoice_date === bugun && !ui._flash().undo && app.bookingInvoiceStatus.length === 1,
      'S6. Fatura tek dokunuşla "kesildi" (bugünün tarihi); genel geri alma yok; uygulama verisi güncellenir', inv);
    onay = false; sorulan = [];
    const n0 = yaz.length;
    await ui.action('invoice', 'k0');
    check(sorulan.length === 1 && /kesilmedi/.test(sorulan[0]) && yaz.length === n0, 'S7. Kesilmiş faturayı geri almak onay ister; vazgeçilirse yazılmaz', sorulan);
    // Temizlik: personel imzasi yokken dogrudan "yapildi" ayri onay ister
    sorulan = [];
    await ui.action('cleaning', 'k1');
    check(sorulan.length === 1 && /imzası KAYDEDİLMEZ/.test(sorulan[0]) && marked.length === 0, 'S8. İmzasız temizliği "yapıldı" yapmak açık onay ister; vazgeçilirse hiçbir şey yazılmaz', sorulan);
    onay = true;
    await ui.action('cleaning', 'k1');
    check(marked.join() === 'ct1' && !ui._flash().undo, 'S9. Onaylanınca mevcut "yapıldı" akışı çağrılır (gider orada doğar); geri al sunulmaz', marked);
    app.cleaningExecutions = [{ id: 'ex1', cleaning_task_id: 'ct1', status: 'CLEANED' }];
    app.cleaningTasks = [{ id: 'ct1', propertyId: 'p-zirve', villa: 'zirve', bookingId: 'k0', date: gun(0), status: 'PLANNED', workflowState: 'AWAITING_INSPECTION', execution: { id: 'ex1', status: 'CLEANED' } }];
    ui.render();
    sorulan = [];
    await ui.action('cleaning', 'k1');
    check(inspected.join() === 'ex1' && sorulan.length === 0, 'S10. Temizlikçi imzaladıysa dokunuş mevcut yönetici kontrolünü (inspect) çağırır', inspected);
    // Ozel istek: son zaman Istanbul saatiyle
    root.querySelector('[data-rt-expand="k1"]');
    ui.state();
    const draftEl = { getAttribute: k => (k === 'data-rt-draft' ? 'req:k1' : null), value: 'Bebek yatağı' };
    fire(root, draftEl, 'input');
    fire(root, { getAttribute: k => (k === 'data-rt-draft' ? 'reqdue:k1' : null), value: gun(1) + 'T13:30' }, 'input');
    await ui.action('req-add', 'k1');
    const rq = yaz.find(x => x[0] === 'request');
    check(rq && rq[2].description === 'Bebek yatağı' && rq[2].due_at === gun(1) + 'T13:30:00+03:00' && ui._flash().undo, 'S11. Özel istek son zamanı İstanbul saatiyle yazılır; geri al = iptal', rq && rq[2]);
    await ui.action('undo');
    const iptal = yaz.filter(x => x[0] === 'request').pop();
    check(iptal[2].state === 'CANCELLED' && iptal[2].id === 'r1' && iptal[2].description === 'Bebek yatağı', 'S12. Eklemeyi geri almak isteği iptal eder (silmez; geçmiş kalır)', iptal[2]);
    // Gocten once: dugme yok, not
    const root2 = new Node('div');
    const svc2 = Object.assign({}, svc, { loadAll: async () => ({ schemaReady: false, status: {}, requests: {}, notes: {}, settings: null, times: {}, errors: [] }) });
    UI.mountApp(root2, { appData: () => app, tenantId: () => 'T2', userId: () => 'U1', db: () => ({}), ops: () => null, isActive: () => true,
      service: svc2, detail: D, can: () => ({ ready: true, sales: true, invoice: true, ops: true, manage: true }) }).render();
    await new Promise(r => setTimeout(r, 0));
    const acts2 = root2.querySelectorAll('[data-rt-act]').map(b => b.getAttribute('data-rt-act'));
    check(root2.textContent.includes('phase145') && !acts2.includes('ready') && !acts2.includes('review') && !acts2.includes('invoice'),
      'S13. Göç uygulanmadıysa ekran söyler; ev hazır/yorum/fatura düğmesi çıkmaz', acts2);
  }
  console.log(`\nbooking_ops_ui_tests: ${pass} geçti, ${fail} kaldı`);
  if (fail) process.exit(1);
})();
