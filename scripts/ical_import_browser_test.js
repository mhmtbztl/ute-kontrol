/** Takvimden aktarim (.ics, kullanici 18–21.12.2026) — gercek Chrome, yerel fixture, sahte REST.
 *  Masaustu 1280 ve telefon 390: iki villanin takvimi birlikte secilir; LexBnB'de zaten olan konaklama
 *  ikinci kez yazilmaz, tutari yazmayan etkinlik belirsiz kalir, yeni iki rezervasyon yazilir.
 *  Notta "alindi" yazan tutar giris gunu tarihli tahsilat olur (yontem yoksa NULL), "girişte" tutari
 *  yazilmaz; tahsilatlar aktarima baglanir (phase141, geri alinabilir). */
'use strict';
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const { chromium } = require('playwright-core');
const { createServer, HOST } = require('../server');
const executablePath = [process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe')].find(p => p && fs.existsSync(p));
let pass = 0, fail = 0;
const check = (c, n, d) => c ? (pass++, console.log('[PASS] ' + n)) : (fail++, console.log('[FAIL] ' + n + '  ' + JSON.stringify(d)));

const ics = (name, events) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Google Inc//Google Calendar 70.9054//EN', 'X-WR-CALNAME:' + name,
  ...events.flatMap(e => ['BEGIN:VEVENT', 'UID:' + e.uid, 'DTSTART;VALUE=DATE:' + e.start, 'DTEND;VALUE=DATE:' + e.end, 'SUMMARY:' + e.summary, 'END:VEVENT']),
  'END:VCALENDAR', ''].join('\r\n');
const SEYIR = ics('Villa Seyir', [
  { uid: 'ev-var@google.com', start: '20261105', end: '20261108', summary: 'Eski Misafir 30.000' },            // LexBnB'de var
  { uid: 'ev-yeni@google.com', start: '20261112', end: '20261115', summary: 'Ahmet Kaya 45.000 alındı nakit' }, // yeni + tahsilat
  { uid: 'ev-tutarsiz@google.com', start: '20261120', end: '20261123', summary: 'Mehmet Bey' }                 // belirsiz
]);
const SIRIN = ics('Villa Şirin', [
  { uid: 'ev-sirin@google.com', start: '20261102', end: '20261106', summary: 'Zeynep Demir 20.000 kapora alındı 25.000 girişte' }
]);

(async () => {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'lexbnb-ics-'));
  const fSeyir = path.join(dir, 'seyir.ics'); const fSirin = path.join(dir, 'sirin.ics');
  fs.writeFileSync(fSeyir, SEYIR); fs.writeFileSync(fSirin, SIRIN);
  const server = createServer(); await new Promise(r => server.listen(0, HOST, r));
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    for (const vp of [{ width: 1280, height: 900, ad: 'masaustu' }, { width: 390, height: 844, ad: 'telefon' }]) {
      console.log('\n=== ' + vp.ad + ' ' + vp.width);
      const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 640 });
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      const bookingPosts = [], paymentPosts = [], linkPosts = []; let paymentSchemaAsked = false;
      await page.route('**/rest/v1/**', async route => {
        const url = route.request().url(); const method = route.request().method();
        const body = () => [].concat(JSON.parse(route.request().postData() || '[]'));
        const json = (status, data) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
        if (/\/finance_import_batches(\?|$)/.test(url)) {
          if (method === 'POST') return json(201, { id: 'b0000000-0000-4000-8000-0000000000a1' });
          return json(200, null);   // ayni dosya daha once aktarilmamis (maybeSingle)
        }
        if (/\/finance_import_batch_rows/.test(url)) {
          if (method === 'POST') { linkPosts.push(...body()); return json(201, []); }
          if (/select=booking_payment_id/.test(url)) paymentSchemaAsked = true;
          return json(200, []);
        }
        if (/\/bookings(\?|$)/.test(url) && method === 'POST') {
          const rows = body(); bookingPosts.push(...rows);
          return json(201, rows.map(r => ({ ...r, created_at: new Date().toISOString() })));
        }
        if (/\/booking_payments/.test(url) && method === 'POST') { paymentPosts.push(...body()); return json(201, []); }
        return json(200, []);
      });
      await page.goto(`http://${HOST}:${server.address().port}/?ci-browser=1&role=owner`, { waitUntil: 'load' });
      await page.waitForSelector('body[data-browser-quality-ready="true"]');
      await page.evaluate(() => {
        appData.villas = {
          SEYIR: { id: 'a0000000-0000-4000-8000-0000000000e1', name: 'Villa Seyir', color: '#4F46E5' },
          SIRIN: { id: 'a0000000-0000-4000-8000-0000000000e2', name: 'Villa Şirin', color: '#10B981' }
        };
        appData.bookings = [{ id: 'old-1', villa: 'SEYIR', propertyId: 'a0000000-0000-4000-8000-0000000000e1', guest: 'Eski Misafir',
          checkIn: '2026-11-05', checkOut: '2026-11-07', gross: 30000, status: 'CONFIRMED', channel: 'Direct' }];
        appData.bookingPayments = []; appData.cleaningTasks = []; appData.expenses = [];
        renderAll(); openImportModal();
      });
      await page.setInputFiles('#excelFileInput', [fSeyir, fSirin]);
      await page.waitForFunction(() => /içe aktar/.test((document.getElementById('importConfirmBtn') || {}).innerText || ''), null, { timeout: 8000 }).catch(() => {});
      const pv = await page.evaluate(() => ({
        stats: document.getElementById('importFileStats').innerText,
        btn: document.getElementById('importConfirmBtn').innerText,
        table: document.getElementById('importPreviewTableBody').innerText
      }));
      check(/2 yeni/.test(pv.stats) && /1 lexbnb'de zaten var/i.test(pv.stats) && /1 belirsiz/i.test(pv.stats),
        'Onizleme: 2 yeni, 1 LexBnB\'de var, 1 belirsiz', pv.stats);
      check(pv.btn === '2 yeni rezervasyonu içe aktar', 'Dugme yalniz yeni rezervasyonlari sayar', pv.btn);
      check(/Notta tutar yok/.test(pv.table) && /Ahmet Kaya/.test(pv.table) && /Zeynep Demir/.test(pv.table),
        'Belirsiz satir nedenini yazar; yeni satirlar listelenir', pv.table.slice(0, 400));
      if (vp.width < 640) {
        const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        check(ov <= 1, 'Telefonda onizleme sayfayi yatay tasirmaz', ov);
      }

      await page.evaluate(() => { window.__msgs = []; const t = window.showToast, n = window.uiNotify;
        window.showToast = (m, k) => { window.__msgs.push(String(m)); return t && t(m, k); };
        window.uiNotify = m => { window.__msgs.push(String(m)); return n && n(m); }; });
      await page.click('#importConfirmBtn');
      await page.waitForFunction(() => !document.getElementById('importConfirmBtn') || !/Aktarılıyor/.test(document.getElementById('importConfirmBtn').innerText), null, { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(600);
      const guests = bookingPosts.map(b => b.guest_name).sort();
      check(bookingPosts.length === 2 && guests.join('|') === 'Ahmet Kaya|Zeynep Demir',
        'Yalniz iki yeni rezervasyon yazildi; LexBnB\'deki konaklama ikinci kez yazilmadi', guests);
      const ahmet = bookingPosts.find(b => b.guest_name === 'Ahmet Kaya') || {};
      const zeynep = bookingPosts.find(b => b.guest_name === 'Zeynep Demir') || {};
      check(ahmet.check_in === '2026-11-12' && ahmet.check_out === '2026-11-14' && Number(ahmet.gross_amount) === 45000
        && /^TAKVIM-/.test(ahmet.booking_code || ''), 'Cikis = gorunen son gun; tutar 45.000; kalici takvim kodu', ahmet);
      check(Number(zeynep.gross_amount) === 45000 && zeynep.property_id === 'a0000000-0000-4000-8000-0000000000e2',
        'Kapora + giriste = 45.000 brut, dogru villaya', { g: zeynep.gross_amount, p: zeynep.property_id });
      check(paymentSchemaAsked, 'Tahsilattan once phase141 sutunu yoklanir');
      const pA = paymentPosts.find(p => p.booking_id === ahmet.id) || {};
      const pZ = paymentPosts.filter(p => p.booking_id === zeynep.id);
      check(paymentPosts.length === 2 && Number(pA.amount) === 45000 && pA.paid_on === '2026-11-12' && pA.method === 'CASH',
        'Ahmet: 45.000 nakit, giris gunu tarihli', pA);
      check(pZ.length === 1 && Number(pZ[0].amount) === 20000 && pZ[0].method === null && pZ[0].paid_on === '2026-11-02',
        'Zeynep: yalniz alinan 20.000 yazilir, yontem belirtilmedi; "girişte" 25.000 yazilmaz', pZ);
      const payLinks = linkPosts.filter(l => l.booking_payment_id);
      const bookLinks = linkPosts.filter(l => l.booking_id);
      check(bookLinks.length === 2 && payLinks.length === 2 && payLinks.every(l => paymentPosts.some(p => p.id === l.booking_payment_id) && !l.booking_id),
        'Rezervasyonlar ve tahsilatlar aktarima tek hedefli baglanir (geri alinabilir)', { bookLinks: bookLinks.length, payLinks });
      const toast = await page.evaluate(() => window.__msgs.join(' | '));
      check(/2 kayıt içe aktarıldı/.test(toast) && /2 tahsilat yazıldı/.test(toast), 'Sonuc mesaji kayit ve tahsilat sayisini soyler', toast);
      check(errs.length === 0, 'Konsol hatasi yok', errs);
      await page.close();
    }
  } catch (e) {
    fail++; console.log('[FAIL] calisma hatasi ' + (e && e.stack || e));
  } finally {
    await browser.close(); server.close();
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(`\nical_import_browser_test: ${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
