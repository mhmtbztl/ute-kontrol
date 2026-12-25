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
    'A3. Tek sorgu saat okumasıdır; hiçbir kayıt yazılmaz (PR 1 salt okunur)');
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
  const btn = root.querySelector('[data-rt-open="b"]');
  fire(root, btn, 'click');
  check(opened === 'b', 'E2. Misafir adı rezervasyon ayrıntısını açar (ayrı sayfa yok)');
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
  console.log(`\nbooking_ops_ui_tests: ${pass} geçti, ${fail} kaldı`);
  if (fail) process.exit(1);
})();
