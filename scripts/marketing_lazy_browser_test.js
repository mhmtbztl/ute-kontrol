'use strict';
// Pazarlama ekrani gerektiginde yuklenir (kullanici 17.12.2026, acilis JS butcesi L-163).
// Gercek uygulama (yerel fikstur, ?ci-browser=1) + gercek tarayici; Supabase istekleri bos
// cevaplanir, veritabanina dokunulmaz. Olculen:
//  1. core/marketing_ui.js acilista istenmez, baska sekmede de istenmez.
//  2. goTo('marketing:import') modulu yukler, Pazarlama'yi ve "Reklam raporu yukle" alt sayfasini acar.
//  3. Sekmeden cikip donmek modulu ikinci kez indirmez.
//  4. Modul indirilemezse ekran anlasilir mesaj verir; baglanti gelince sekme yeniden acilinca toparlanir.
//  5. Hicbir adimda sayfa hatasi yok.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const { createServer, HOST } = require('../server');

const executablePath = [process.env.CHROME_PATH,
  process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe'),
  process.env['PROGRAMFILES(X86)'] && path.join(process.env['PROGRAMFILES(X86)'], 'Microsoft/Edge/Application/msedge.exe'),
  '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));

(async () => {
  const server = createServer();
  await new Promise(resolve => server.listen(0, HOST, resolve));
  const browser = await chromium.launch({ executablePath, headless: true });
  let passed = 0, failed = 0;
  const check = (ok, name, detail) => {
    if (ok) { passed++; console.log(`[PASS] ${name}`); } else { failed++; console.error(`[FAIL] ${name}${detail ? `\n       ${detail}` : ''}`); }
  };
  try {
    for (const width of [1280, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      let marketingRequests = 0;
      let blockMarketing = false;
      await page.route('**/rest/v1/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
      await page.route('**/core/marketing_ui.js*', route => {
        marketingRequests++;
        return blockMarketing ? route.abort() : route.continue();
      });
      await page.goto(`http://${HOST}:${server.address().port}/?ci-browser=1&role=owner`, { waitUntil: 'load' });
      await page.waitForSelector('body[data-browser-quality-ready="true"]');

      const atStart = await page.evaluate(() => ({
        tag: !!document.querySelector('script[src*="marketing_ui.js"]'),
        loaded: typeof LexBnBMarketingUI !== 'undefined'
      }));
      await page.evaluate(() => { switchTab('finance'); switchTab('reservations'); });
      await page.waitForTimeout(300);
      check(!atStart.tag && !atStart.loaded && marketingRequests === 0,
        `${width}px: açılışta ve başka sekmelerde Pazarlama modülü istenmez`, JSON.stringify({ ...atStart, marketingRequests }));

      // 2. Bir sonraki indirme basarisiz olursa ekran ne der?
      blockMarketing = true;
      await page.evaluate(() => switchTab('marketing'));
      await page.waitForFunction(() => /yüklenemedi/.test(document.getElementById('marketingWorkspaceStatus')?.textContent || ''), null, { timeout: 5000 }).catch(() => {});
      const failText = await page.evaluate(() => document.getElementById('marketingWorkspaceStatus')?.textContent || '');
      check(/Pazarlama yüklenemedi/.test(failText), `${width}px: modül indirilemezse anlaşılır mesaj`, failText);

      // 3. Baglanti geri geldi: alt sayfa baglantisi modulu yukler ve alt sayfayi acar.
      blockMarketing = false;
      await page.evaluate(() => { switchTab('finance'); goTo('marketing:import'); });
      await page.waitForFunction(() => typeof LexBnBMarketingUI !== 'undefined', null, { timeout: 10000 });
      await page.waitForFunction(() => document.querySelector('#tab-marketing.active [data-ads-dropzone]'), null, { timeout: 10000 }).catch(() => {});
      const opened = await page.evaluate(() => ({
        active: document.getElementById('tab-marketing')?.classList.contains('active'),
        dropzone: !!document.querySelector('#tab-marketing [data-ads-dropzone]'),
        status: document.getElementById('marketingWorkspaceStatus')?.textContent || ''
      }));
      check(opened.active && opened.dropzone && !/yüklenemedi|yükleniyor/.test(opened.status),
        `${width}px: goTo('marketing:import') modülü yükler ve "Reklam raporu yükle" sayfasını açar`, JSON.stringify(opened));

      const before = marketingRequests;
      await page.evaluate(() => { switchTab('finance'); switchTab('marketing'); });
      await page.waitForTimeout(400);
      const home = await page.evaluate(() => (document.getElementById('marketingWorkspaceContent')?.textContent || '').trim().length);
      check(marketingRequests === before && home > 0, `${width}px: sekmeye dönüş modülü yeniden indirmez, ekran çizilir`, `istek ${before} → ${marketingRequests}, içerik ${home}`);

      check(errors.length === 0, `${width}px: sayfa hatası yok`, errors.join(' | '));
      await page.close();
    }
  } catch (error) {
    failed++;
    console.error(`[FAIL] beklenmeyen hata\n       ${error && error.stack}`);
  } finally {
    await browser.close();
    server.close();
    console.log(`\n${passed} / ${passed + failed} gecti`);
    if (failed) process.exit(1);
  }
})();
