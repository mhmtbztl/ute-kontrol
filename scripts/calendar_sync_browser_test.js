/** Takvim esitleme (phase143, kullanici 21.12.2026) — gercek Chrome, yerel sunucu, sahte REST.
 *  Masaustu 1280 ve telefon 390:
 *   A. Otomatik eklemesi acik takvimde yeni etkinlik yokken hicbir sey yazilmaz; baslangic
 *      tarihinden (01.12) once girisi olan etkinlik alinmaz; takvimden silinen takvim
 *      rezervasyonu Rezervasyonlar'da uyari satiri ve Ayarlar'da "Kontrol et" listesinde gorunur,
 *      kendiliginden iptal edilmez.
 *   B. Takvime yeni etkinlik dusunce bugunku ice aktarma yolundan yazilir (TAKVIM- kodu, parti,
 *      bag), sonuc mesaji soylenir.
 *   C. Ayarlar → Takvim eşitleme: gizli anahtar ekranda yazmaz; telefonda yatay tasma yok. */
'use strict';
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright-core');
const { createServer, HOST } = require('../server');
const executablePath = [process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe')].find(p => p && fs.existsSync(p));
let pass = 0, fail = 0;
const check = (c, n, d) => c ? (pass++, console.log('[PASS] ' + n)) : (fail++, console.log('[FAIL] ' + n + '  ' + JSON.stringify(d)));

const SECRET = 'private-9f8e7d6c5b4a3f2e1d0c';
const FEED_URL = `https://calendar.google.com/calendar/ical/villaseyir%40group.calendar.google.com/${SECRET}/basic.ics`;
const PROP = 'a0000000-0000-4000-8000-0000000000e1';
const ics = events => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Villa Seyir',
  ...events.flatMap(e => ['BEGIN:VEVENT', 'UID:' + e.uid, 'DTSTART;VALUE=DATE:' + e.start, 'DTEND;VALUE=DATE:' + e.end, 'SUMMARY:' + e.summary, 'END:VEVENT']),
  'END:VCALENDAR', ''].join('\r\n');
const BASE = [
  { uid: 'ev-kasim@google.com', start: '20261128', end: '20261204', summary: 'Kasım Misafiri 50.000' },   // baslangictan once
  { uid: 'ev-var@google.com', start: '20261210', end: '20261213', summary: 'Var Olan 30.000' }             // LexBnB'de var
];
const WITH_NEW = BASE.concat([{ uid: 'ev-yeni@google.com', start: '20261202', end: '20261205', summary: 'Yeni Misafir 36.000' }]);

(async () => {
  const server = createServer(); await new Promise(r => server.listen(0, HOST, r));
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    for (const vp of [{ width: 1280, height: 900, ad: 'masaustu' }, { width: 390, height: 844, ad: 'telefon' }]) {
      console.log('\n=== ' + vp.ad + ' ' + vp.width);
      const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 640 });
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      let feedIcs = ics(BASE), auto = true, refreshes = 0;
      await page.route('**/functions/v1/**', r => { refreshes++; return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: '{"checked":1}' }); });
      let fxRate = null, fxReads = 0;
      const rpcPosts = [], payPosts = [];
      const bookingPosts = [], batchPosts = [], linkPosts = [], feedPatches = [];
      await page.route('**/rest/v1/**', async route => {
        const url = route.request().url(); const method = route.request().method();
        const body = () => [].concat(JSON.parse(route.request().postData() || '[]'));
        const json = (status, data) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
        if (/\/calendar_feeds/.test(url)) {
          if (method === 'PATCH') { feedPatches.push(JSON.parse(route.request().postData() || '{}')); return json(200, [{ id: 'f0000000-0000-4000-8000-000000000001' }]); }
          return json(200, [{
            id: 'f0000000-0000-4000-8000-000000000001', tenant_id: 'x', property_id: PROP, feed_url: FEED_URL,
            import_from: '2026-12-01', auto_import: auto, is_active: true, dismissed_reviews: [],
            ics_text: feedIcs, ics_hash: 'h', last_status: 'OK', last_fetched_at: new Date().toISOString(), last_error: null
          }]);
        }
        if (/\/fx_rates/.test(url)) { fxReads++; return json(200, fxRate ? [{ bulletin_date: new Date(Date.now() - 86400000).toISOString().slice(0, 10), currency: 'EUR', forex_buying: fxRate }] : []); }
        if (/\/rpc\/save_booking_finance/.test(url)) { const b = JSON.parse(route.request().postData()); rpcPosts.push(b); return json(200, { ...b.p_booking, id: 'c0000000-0000-4000-8000-0000000000f1' }); }
        if (/\/booking_payments/.test(url) && method === 'POST') { payPosts.push(...body()); return json(201, []); }
        if (/\/finance_import_batches(\?|$)/.test(url)) {
          if (method === 'POST') { batchPosts.push(...body()); return json(201, { id: 'b0000000-0000-4000-8000-0000000000a1' }); }
          return json(200, null);
        }
        if (/\/finance_import_batch_rows/.test(url)) {
          if (method === 'POST') { linkPosts.push(...body()); return json(201, []); }
          return json(200, []);
        }
        if (/\/bookings(\?|$)/.test(url) && method === 'POST') {
          const rows = body(); bookingPosts.push(...rows);
          return json(201, rows.map(r => ({ ...r, created_at: new Date().toISOString() })));
        }
        return json(200, []);
      });
      await page.goto(`http://${HOST}:${server.address().port}/?ci-browser=1&role=owner`, { waitUntil: 'load' });
      await page.waitForSelector('body[data-browser-quality-ready="true"]');
      const seed = () => page.evaluate(({ PROP }) => {
        const I = window.IcalBookingImport;
        appData.villas = { SEYIR: { id: PROP, name: 'Villa Seyir', color: '#4F46E5' } };
        appData.bookings = [
          { id: 'b-var', villa: 'SEYIR', propertyId: PROP, guest: 'Var Olan', checkIn: '2026-12-10', checkOut: '2026-12-12',
            gross: 30000, status: 'CONFIRMED', channel: 'Direct', bookingCode: I.bookingCodeFor('ev-var@google.com') },
          { id: 'b-silinen', villa: 'SEYIR', propertyId: PROP, guest: 'Silinen Misafir', checkIn: '2026-12-15', checkOut: '2026-12-18',
            gross: 27000, status: 'CONFIRMED', channel: 'Direct', bookingCode: I.bookingCodeFor('ev-silinen@google.com') }
        ];
        appData.bookingPayments = []; appData.cleaningTasks = []; appData.expenses = [];
        renderAll();
      }, { PROP });
      await seed();
      await page.evaluate(() => { window.__msgs = []; const t = window.showToast;
        window.showToast = (m, k) => { window.__msgs.push(String(m)); return t && t(m, k); }; });

      // A. Yeni etkinlik yok.
      await page.evaluate(() => runCalendarAutoSync());
      check(bookingPosts.length === 0 && batchPosts.length === 0, 'A1. Yeni etkinlik yokken hicbir sey yazilmaz (baslangictan onceki 28.11 etkinligi alinmaz)', bookingPosts.map(b => b.guest_name));
      const st = await page.evaluate(() => calendarSyncState.review.map(r => `${r.kind}:${r.bookingId}`));
      check(st.length === 1 && st[0] === 'REMOVED:b-silinen', 'A2. Takvimden silinen rezervasyon kontrol listesinde; var olan listelenmez', st);
      const cancelled = await page.evaluate(() => appData.bookings.find(b => b.id === 'b-silinen').status);
      check(cancelled === 'CONFIRMED', 'A3. Silinen etkinligin rezervasyonu kendiliginden iptal edilmez', cancelled);
      await page.evaluate(() => switchTab('reservations'));
      const banner = await page.evaluate(() => { const el = document.getElementById('calendarReviewBanner'); return { hidden: el.hidden, text: el.innerText }; });
      check(!banner.hidden && /1 kayıt kontrol bekliyor/.test(banner.text) && /Kontrol et/.test(banner.text), 'A4. Rezervasyonlar ustunde tek satir uyari ve Kontrol et baglantisi', banner);

      // C. Ayarlar ekrani.
      await page.evaluate(() => goTo('settings:calendars'));
      await page.waitForTimeout(300);
      const settings = await page.evaluate(() => {
        const root = document.getElementById('calendarFeedsRoot');
        const sec = document.querySelector('[data-settings-section="calendars"]');
        return { visible: !!sec && sec.classList.contains('is-active'), text: root.innerText, html: root.innerHTML,
          from: (document.getElementById('calendarImportFrom') || {}).value,
          auto: !!root.querySelector('input[type=checkbox]:checked') };
      });
      check(settings.visible && /Villa Seyir/.test(settings.text) && /Silinen Misafir/.test(settings.text) && /Takvimden silinmiş/.test(settings.text),
        'C1. Ayarlar → Takvim eşitleme: villa ve kontrol listesi gorunur', settings.text.slice(0, 300));
      check(!settings.html.includes(SECRET) && !settings.text.includes(SECRET), 'C2. Gizli anahtar ekranda yazmaz');
      check(settings.from === '2026-12-01' && settings.auto, 'C3. Baslangic tarihi ve otomatik ekleme gosterilir', settings);
      if (vp.width < 640) {
        const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        check(ov <= 1, 'C4. Telefonda takvim ayarlari yatay tasirmaz', ov);
      }

      // Yoksay: dismissed_reviews yazilir.
      await page.evaluate(() => { const b = [...document.querySelectorAll('#calendarFeedsRoot button')].find(x => /Yoksay/.test(x.innerText)); b && b.click(); });
      await page.waitForTimeout(500);
      check(feedPatches.some(p => Array.isArray(p.dismissed_reviews) && p.dismissed_reviews.length === 1 && /^R:TAKVIM-/.test(p.dismissed_reviews[0])),
        'C5. Yoksay takvimin yoksayilanlarina yazilir', feedPatches);

      // D. Otomatik kapali: yazilmaz, Bugun ekraninda sorulur; cakisma gorunur.
      auto = false;
      feedIcs = ics(BASE.concat([{ uid: 'ev-sor@google.com', start: '20990105', end: '20990108', summary: 'Sorulan Misafir 36.000' }, { uid: 'ev-cak@google.com', start: '20990106', end: '20990110', summary: 'Çakışan Misafir 20.000' }]));
      await seed();
      await page.evaluate(async () => { switchTab('executive'); await runCalendarAutoSync(); });
      const d = await page.evaluate(() => { const el = document.getElementById('todayCalendarNotice'); return { hidden: el.hidden, visible: el.offsetHeight > 0, text: el.innerText, ov: document.documentElement.scrollWidth - innerWidth }; });
      check(bookingPosts.length === 0 && refreshes > 0, 'D1. Otomatik kapaliyken hicbir sey yazilmaz; takvim simdi okutulur', { posts: bookingPosts.length, refreshes });
      check(d.visible && /1 rezervasyon çakışması/.test(d.text) && /Kontrol et/.test(d.text) && d.ov <= 1, 'D2. Bugun ekraninda cakisma bildirimi, tasma yok', d);
      feedIcs = ics(BASE.concat([{ uid: 'ev-sor@google.com', start: '20990105', end: '20990108', summary: 'Sorulan Misafir 36.000' }]));
      await page.evaluate(() => runCalendarAutoSync());
      const d3 = await page.evaluate(() => document.getElementById('todayCalendarNotice').innerText);
      check(/olmayan 1 rezervasyon var. Ekleyelim mi/.test(d3) && /Sorulan Misafir/.test(d3), 'D3. Eksik rezervasyon icin "Ekleyelim mi?"', d3);
      if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, `takvim-${vp.ad}.png`) });
      await page.evaluate(() => [...document.querySelectorAll('#todayCalendarNotice button')].find(b => /ekle/.test(b.innerText)).click());
      await page.waitForTimeout(500);
      check(/1 yeni rezervasyonu/.test(await page.evaluate(() => document.getElementById('importConfirmBtn').innerText)) && bookingPosts.length === 0, 'D4. Dugme onizlemeyi acar, onaysiz yazmaz');
      await page.evaluate(() => { closeImportModal(); resetImportPreview(); });

      // E. Dovizli etkinlik: kur yokken bekler, kur gelince euro + TL gosterilir ve onayla yazilir.
      check(fxReads === 0, 'E0. Takvimde doviz yokken kur istenmez', fxReads);
      feedIcs = ics(BASE.concat([{ uid: 'ev-eur@google.com', start: '20990107', end: '20990110', summary: 'Arwa Alrayes brüt: 957,14 EUR 200 EUR alındı' }]));
      await seed();
      await page.evaluate(() => runCalendarAutoSync());
      const e1 = await page.evaluate(() => { renderCalendarFeedSettings(); return document.getElementById('calendarFeedsRoot').textContent; });
      check(/957,14 €/.test(e1) && /kuru okunamadı/.test(e1) && !/₺957/.test(e1), 'E1. Kur yoksa eklenmez; euro ₺ diye gosterilmez', e1.slice(-300));
      fxRate = 50;
      await page.evaluate(() => runCalendarAutoSync());
      const e2 = await page.evaluate(() => document.getElementById('todayCalendarNotice').innerText);
      check(/957,14 € = 47\.857 TL \(kur 50\)/.test(e2) && /Ekleyelim mi/.test(e2), 'E2. Bugun bildirimi euro, TL ve kuru gosterir', e2);
      await page.evaluate(() => previewCalendarFeeds());
      const e3 = await page.evaluate(() => document.getElementById('importPreviewTableBody').textContent);
      check(/957,14 € = 47\.857 TL/.test(e3) && /200 € alındı/.test(e3) && rpcPosts.length === 0, 'E3. Onizleme euroyu gosterir, onaysiz yazmaz', e3.slice(0, 300));
      if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, `takvim-euro-${vp.ad}.png`) });
      await page.evaluate(() => applyImportedData());
      await page.waitForTimeout(300);
      const w = rpcPosts[0];
      check(rpcPosts.length === 1 && bookingPosts.length === 0 && /^TAKVIM-/.test(w.p_booking.booking_code) && w.p_input.amount === 47857
        && w.p_input.fx.currency === 'EUR' && w.p_input.fx.rate === 50 && w.p_input.fx.input.amount === 957.14, 'E4. Onaydan sonra dovizli rezervasyon yolundan yazilir', rpcPosts);
      check(payPosts.length === 1 && payPosts[0].currency === 'EUR' && payPosts[0].original_amount === 200 && payPosts[0].amount === 10000, 'E5. Alinan euro tahsilat olarak yazilir', payPosts);
      check(linkPosts.some(l => l.booking_id), 'E6. Aktarima baglanir (geri alinabilir)', linkPosts);
      await page.evaluate(() => { closeImportModal(); resetImportPreview(); });
      batchPosts.length = 0; linkPosts.length = 0;
      auto = true;

      // B. Takvime yeni etkinlik dustu.
      feedIcs = ics(WITH_NEW);
      await seed();
      await page.evaluate(() => runCalendarAutoSync());
      await page.waitForTimeout(400);
      check(bookingPosts.length === 1 && bookingPosts[0].guest_name === 'Yeni Misafir' && bookingPosts[0].check_in === '2026-12-02'
        && /^TAKVIM-/.test(bookingPosts[0].booking_code || '') && Number(bookingPosts[0].gross_amount) === 36000,
        'B1. Yalniz yeni etkinlik yazilir (takvim kodu, tutar)', bookingPosts.map(b => [b.guest_name, b.check_in, b.booking_code]));
      check(batchPosts.length === 1 && /^Takvim eşitleme/.test(batchPosts[0].filename) && linkPosts.some(l => l.booking_id === bookingPosts[0].id),
        'B2. Aktarim kaydi acilir ve rezervasyon baglanir (geri alinabilir)', { batchPosts, links: linkPosts.length });
      const toast = await page.evaluate(() => window.__msgs.join(' | '));
      check(/Takvimden 1 yeni rezervasyon eklendi/.test(toast), 'B3. Sonuc mesaji soylenir', toast);
      // B4. Yazilan kayit LexBnB'ye geldikten sonra: ikinci tur yazmaz, kontrol listesine de dusmez.
      const yazilan = bookingPosts[0];
      await seed();
      await page.evaluate(({ PROP, b }) => {
        appData.bookings.push({ id: b.id, villa: 'SEYIR', propertyId: PROP, guest: b.guest_name, checkIn: b.check_in, checkOut: b.check_out,
          gross: Number(b.gross_amount), status: 'CONFIRMED', channel: b.channel, bookingCode: b.booking_code });
      }, { PROP, b: yazilan });
      const b4 = await page.evaluate(async () => { await runCalendarAutoSync(); return calendarSyncState.review.map(r => r.kind + ':' + r.bookingId); });
      check(bookingPosts.length === 1 && !b4.some(x => x.includes(yazilan.id)), 'B4. Kayit LexBnB\'deyken ikinci tur yazmaz ve kontrol listesine dusurmez', { posts: bookingPosts.length, b4 });

      // B5. Eski veriyle calisan ikinci cihaz: ayni satirlarin aktarim izi varsa tur atlanir.
      const izler = batchPosts.map(b => b.file_hash);
      await page.unroute('**/rest/v1/finance_import_batches**').catch(() => {});
      await page.route('**/rest/v1/finance_import_batches**', route => {
        const u = decodeURIComponent(route.request().url());
        const seen = izler.some(h => u.includes(h));
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(seen ? { id: 'b0000000-0000-4000-8000-0000000000a1' } : null) });
      });
      await seed();
      const b5 = await page.evaluate(async () => { const r = await runCalendarAutoSync(); return r; });
      check(bookingPosts.length === 1 && b5 && b5.alreadyImported === true, 'B5. Ayni yeni satirlar daha once aktarildiysa ikinci cihaz yazmaz', { posts: bookingPosts.length, b5 });

      check(errs.filter(e => !/Failed to load resource/.test(e)).length === 0, 'Konsol hatasi yok', errs);
      await page.close();
    }
  } catch (e) {
    fail++; console.log('[FAIL] calisma hatasi ' + (e && e.stack || e));
  } finally {
    await browser.close(); server.close();
    console.log(`\ncalendar_sync_browser_test: ${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
