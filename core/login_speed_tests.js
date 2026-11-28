'use strict';
// Giris hizi (kullanici 28.11.2026: "lexbnb giriste asiri kasiyor").
// A. Fiyat motoru ufka degmeyen kaydi elerken sonucu degistirmez (kaba kuvvet referansla).
// B. Giris akisinda davet, uyelik ve izin istekleri ardisik degil, birlikte gider.
// C. Pahali turetilmis hesaplar cizim penceresinde bir kez yapilir; veri degisince yenilenir.
const fs = require('fs');
const path = require('path');
const Engine = require('./suggested_price_engine.js');
const Readiness = require('./property_sales_readiness.js');

let passed = 0; let failed = 0;
function check(cond, name, detail) {
  if (cond) { passed++; console.log(`[PASS] ${name}`); } else { failed++; console.error(`[FAIL] ${name}${detail ? ' — ' + detail : ''}`); }
}

const DAY = 86400000;
const iso = ms => new Date(ms).toISOString().slice(0, 10);

// --- A. Motor esdegerligi ---------------------------------------------------
// Referans: eski tanim, her gun icin TUM kayitlari tarar.
function bruteStatus(input, date) {
  const pid = input.property.id;
  const own = r => String(r.propertyId || r.property_id || '') === String(pid);
  const booked = (input.bookings || []).some(b => own(b) && b.checkIn && b.checkOut && date >= b.checkIn && date < b.checkOut
    && String(b.status || '').toUpperCase() !== 'CANCELLED');
  if (booked) return 'BOOKED';
  return (input.blocks || []).some(b => own(b) && b.start && b.end && date >= b.start && date <= b.end) ? 'BLOCKED' : 'OPEN';
}

let seed = 11;
const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
let mismatch = null;
for (let t = 0; t < 200 && !mismatch; t++) {
  const today = iso(Date.parse('2026-01-01') + Math.floor(rnd() * 700) * DAY);
  const bookings = [];
  let d = Date.parse(today) - 500 * DAY;
  for (let i = 0; i < 150; i++) {
    d += Math.floor(rnd() * 5) * DAY;
    const len = 1 + Math.floor(rnd() * 5);
    bookings.push({ propertyId: rnd() < 0.8 ? 'p1' : 'p2', checkIn: iso(d), checkOut: iso(d + len * DAY), status: rnd() < 0.1 ? 'CANCELLED' : 'CONFIRMED' });
    d += len * DAY;
  }
  const blocks = [{ propertyId: 'p1', start: iso(Date.parse(today) + 20 * DAY), end: iso(Date.parse(today) + 25 * DAY) },
    { propertyId: 'p1', start: iso(Date.parse(today) - 90 * DAY), end: iso(Date.parse(today) - 80 * DAY) }];
  const input = { property: { id: 'p1', basePrice: 5000, floorPrice: 3000 }, bookings, blocks, today, days: [30, 90, 365][t % 3],
    rules: { gapNight: { enabled: true, pct: -15, maxGap: 1 + (t % 3) } } };
  const out = Engine.suggest(input);
  for (const day of out.days) {
    if (day.status !== bruteStatus(input, day.date)) { mismatch = `${today} ${day.date}: ${day.status} != ${bruteStatus(input, day.date)}`; break; }
  }
  if (!mismatch) {
    // Bos gece: <= maxGap acik gece, iki yani dolu (ufuk disindaki komsu gun dahil).
    const maxGap = input.rules.gapNight.maxGap;
    const dates = out.days.map(x => x.date);
    const expected = [];
    for (let i = 0; i < dates.length;) {
      if (out.days[i].status !== 'OPEN') { i++; continue; }
      const s = i; while (i < dates.length && out.days[i].status === 'OPEN') i++;
      const before = iso(Date.parse(dates[s]) - DAY), after = iso(Date.parse(dates[i - 1]) + DAY);
      if (i - s <= maxGap && bruteStatus(input, before) === 'BOOKED' && bruteStatus(input, after) === 'BOOKED') expected.push(...dates.slice(s, i));
    }
    if (JSON.stringify(expected) !== JSON.stringify(out.gapDates)) mismatch = `${today} bos gece ${JSON.stringify(out.gapDates)} != ${JSON.stringify(expected)}`;
    // Hafta sonu ve son dakika kurali gun sirasindan dogru turetilir.
    const wk = out.days.find(x => x.status === 'OPEN' && [5, 6].includes(new Date(x.date + 'T00:00:00Z').getUTCDay()));
    if (wk && !wk.reasons.some(r => r.code === 'WEEKEND')) mismatch = `${wk.date} hafta sonu kurali yok`;
    const late = out.days.find(x => x.status === 'OPEN' && (Date.parse(x.date) - Date.parse(today)) / DAY > 7);
    if (late && late.reasons.some(r => r.code === 'LAST_MINUTE')) mismatch = `${late.date} son dakika 7 gunden sonra uygulandi`;
  }
}
check(!mismatch, 'A1. Fiyat motoru gun durumunu ve bos geceyi her kaydi tarayan tanimla ayni hesaplar', mismatch);

const far = Array.from({ length: 1500 }, (_, i) => ({ propertyId: 'p1', checkIn: iso(Date.parse('2015-01-01') + i * 2 * DAY), checkOut: iso(Date.parse('2015-01-01') + (i * 2 + 1) * DAY), status: 'CONFIRMED' }));
const tarihsiz = { propertyId: 'p1', checkIn: null, checkOut: '2026-12-01', status: 'CONFIRMED' };
const fast = Engine.suggest({ property: { id: 'p1', basePrice: 5000 }, bookings: far.concat([tarihsiz]), today: '2026-11-28', days: 365 });
check(fast.days.every(x => x.status === 'OPEN'), 'A2. Ufuktan cok once biten kayitlar ve tarihsiz kayit hicbir gunu dolu gostermez');

// --- Hazirlik motoru: mulk eslestirme ayni ---------------------------------
const r = Readiness.buildPropertyReadiness({ id: 'p1', key: 'v1', slug: 'v1' }, {
  today: '2026-11-28',
  maintenanceTickets: [{ property_id: 'p1', status: 'OPEN', priority: 'P1' }, { villa: 'v2', status: 'OPEN', priority: 'P1' }],
  cleaningTasks: [{ villa: 'v1', date: '2026-11-27', status: 'PLANNED' }, { propertyId: 'p2', date: '2026-11-27', status: 'PLANNED' }]
});
check(r && r.blockingIssueCount === 1 && r.status === 'BLOCKED_MAINTENANCE', 'A3. Hazirlik motoru yalniz kendi mulkunun ariza ve temizligini sayar', JSON.stringify(r && { s: r.status, b: r.blockingIssueCount }));

// --- B/C. Kaynak sozlesmesi -------------------------------------------------
const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8').replace(/\r\n/g, '\n');
const body = name => { const i = app.indexOf(name); return i < 0 ? '' : app.slice(i, app.indexOf('\n}\n', i)); };
const auth = body('async function handleAuthenticatedSession(');
check(/Promise\.all\(\[membersPromise, permissionsPromise\]\)/.test(auth) && auth.indexOf('readMemberships();') < auth.indexOf('await invitationPromise'),
  'B1. Uyelik ve izinler davet yanitini beklemeden istenir');
check(/if \(joinedNow > 0\) \{[\s\S]*?membersPromise = readMemberships\(\);/.test(auth), 'B2. Davet kabul edilirse uyelik yeniden okunur (davetli ilk giriste isletmeyi gorur)');
check(/prefetchedMemberPermissions/.test(body('async function loadActiveMemberPermissions(')), 'B3. Ilk veri yuklemesi izin satirlarini ikinci kez istemez');
const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
check(/<link rel="preconnect" href="https:\/\/kirpcqklyjlrhvdbgdrq\.supabase\.co" crossorigin>/.test(index), 'B4. Supabase baglantisi giris ekranindayken acilir');

check(/withRenderPass\(renderAll\)/.test(body('function renderAll(')) && /bumpDerivedDataEpoch\(\)/.test(body('function renderAll(')), 'C1. renderAll veriyi yeni sayar ve cizim penceresinde calisir');
check(/withRenderPass\(\(\) => switchTab\(tabId\)\)/.test(body('function switchTab(')), 'C2. Sekme gecisi cizim penceresinde calisir');
check(/renderPassMemo/.test(body('function computePricingCalendar(')) && /renderPassMemo/.test(body('function detectGapNights(')) && /renderPassMemo/.test(body('function readinessCleaningTasks(')),
  'C3. Fiyat takvimi, bos geceler ve hazirlik temizlikleri onbellekten paylasilir');
const sig = body('function derivedDataSignature(');
check(['d.bookings', 'len(d.bookings)', 'd.cleaningTasks', 'd.tenantSettings', 'd.maintenanceTickets', 'd.targets', 'getTodayStr()'].every(k => sig.includes(k)),
  'C4. Onbellek imzasi defterleri ve bugunu icerir');
const dispatch = fs.readFileSync(path.join(__dirname, 'action_dispatch.js'), 'utf8');
check(/a\.ad !== 'switchTab' && typeof kok\.bumpDerivedDataEpoch === 'function'/.test(dispatch), 'C5. Her kullanici eylemi (sekme gecisi haric) onbellegi bosaltir');

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
