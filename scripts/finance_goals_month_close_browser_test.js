/** Finans kartlarinda hedefler + toplu ay kapanisi (kullanici 16.12.2026) — gercek Chrome, yerel fixture.
 *  Masaustu 1280 ve telefon 390: kartlarda kayitli hedef rakamlari; "Gecmis aylari kapat" listesi yalniz
 *  bitmis + kapanmamis + gecesi olan aylari gosterir, her ay ayri RPC, reddedilen ay nedeniyle kalir. */
'use strict';
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright-core');
const { createServer, HOST } = require('../server');
const executablePath = [process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe')].find(p => p && fs.existsSync(p));
let pass = 0, fail = 0;
const check = (c, n, d) => c ? (pass++, console.log('[PASS] ' + n)) : (fail++, console.log('[FAIL] ' + n + '  ' + JSON.stringify(d)));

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
      const closeCalls = []; const closes = [];
      await page.route('**/rest/v1/**', async route => {
        const url = route.request().url();
        if (url.includes('rpc/close_monthly_period_atomic')) {
          const b = JSON.parse(route.request().postData() || '{}');
          closeCalls.push(`${b.p_year}-${String(b.p_month).padStart(2, '0')}`);
          if (b.p_month === 10) return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'P0001', message: 'CLEANING_AWAITING_INSPECTION' }) });
          closes.push({ id: 'c' + b.p_month, year: b.p_year, month: b.p_month, status: 'CLOSED', closed_at: new Date().toISOString(), history_json: [] });
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
        }
        if (url.includes('/monthly_financial_closes?')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(closes) });
        return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      });
      await page.goto(`http://${HOST}:${server.address().port}/?ci-browser=1&role=owner`, { waitUntil: 'load' });
      await page.waitForSelector('body[data-browser-quality-ready="true"]');
      const info = await page.evaluate(() => {
        const t = getTodayStr(); const ay = t.slice(0, 7);
        const geri = n => { const d = new Date(Date.parse(ay + '-15T00:00:00Z')); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 7); };
        const pid = appData.villas.test.id;
        const b = (id, ym, gross) => ({ id, villa: 'test', propertyId: pid, guest: id, checkIn: ym + '-05', checkOut: ym + '-08', gross, cleanFee: 0, otaComm: 0, discount: 0, pax: 2, channel: 'DIRECT', status: 'CONFIRMED', amountEntryMode: 'NET' });
        appData.bookings = [b('a', geri(3), 30000), b('bb', geri(2), 20000), b('c', geri(1), 10000), b('d', ay, 12000)];
        appData.expenses = [{ id: 'e1', villa: 'ALL', category: 'Diğer', amount: 1000, date: ay + '-02', type: 'OPEX' }];
        const [y, m] = ay.split('-').map(Number);
        appData.targets = [{ year: y, month: m, property_id: null, revenue_target: 50000, net_profit_target: 30000, max_expense_target: 8000, adr_target: 4500, occupancy_target: 60, revpar_target: 2700 }];
        appData.closedPeriods = [];
        currentFilter.period = ay; currentFilter.villa = 'ALL';
        refreshPeriodSelectors(); renderAll(); switchTab('finance');
        return { ay, eski: [geri(3), geri(2), geri(1)] };
      });
      await page.waitForTimeout(300);
      const txt = id => page.evaluate(i => { const el = document.getElementById(i); return el && !el.hidden ? el.textContent.trim() : null; }, id);
      check(await txt('finRevTarget') === 'Hedef 50.000 TL', 'ciro kartinda hedef', await txt('finRevTarget'));
      check(await txt('finProfitTarget') === 'Hedef 30.000 TL', 'net kar kartinda hedef', await txt('finProfitTarget'));
      check(await txt('finExpenseTarget') === 'Gider tavanı 8.000 TL', 'gider kartinda tavan', await txt('finExpenseTarget'));
      check(await txt('finAdrTarget') === 'ADR hedefi 4.500 TL', 'ADR hedefi', await txt('finAdrTarget'));
      check(await txt('finOccupancyTarget') === 'Hedef %60 · RevPAR hedefi 2.700 TL', 'doluluk + RevPAR hedefi', await txt('finOccupancyTarget'));
      const gorunur = await page.locator('#finRevTarget').isVisible();
      check(gorunur, 'hedef satiri ekranda gorunur');
      // Hedefi olmayan ay: satirlar gizli (uydurma yok)
      await page.evaluate(e => { currentFilter.period = e; renderAll(); }, info.eski[0]);
      check(await txt('finProfitTarget') === null && await txt('finRevTarget') === null, 'hedef yoksa satir gizli');
      await page.evaluate(a => { currentFilter.period = a; renderAll(); }, info.ay);

      const btn = page.locator('#monthCloseBulkBtn');
      check(await btn.isVisible(), 'toplu kapat dugmesi gorunur');
      check((await btn.textContent()).trim() === 'Geçmiş ayları kapat (3)', 'dugme bekleyen ay sayisini yazar', await btn.textContent());
      await btn.click();
      await page.waitForSelector('#monthCloseBulkModal.active');
      const satirlar = await page.$$eval('#monthCloseBulkList [data-month]', els => els.map(e => e.dataset.month));
      check(JSON.stringify(satirlar) === JSON.stringify(info.eski), 'liste yalniz bitmis, kapanmamis aylar (eskiden yeniye)', satirlar);
      const ilkSatir = await page.locator('#monthCloseBulkList [data-month]').first().textContent();
      check(/Ciro 30\.000 TL · 3 gece/.test(ilkSatir), 'satirda ayin cirosu ve gecesi', ilkSatir);
      await page.locator('#monthCloseBulkSubmitBtn').click();
      await page.waitForFunction(() => /Kapatılıyor/.test(document.getElementById('monthCloseBulkSubmitBtn').textContent) === false && document.querySelectorAll('.month-close-bulk-result:not(:empty)').length === 3);
      check(JSON.stringify(closeCalls) === JSON.stringify(info.eski), 'her ay ayri RPC, sirayla', closeCalls);
      const sonuclar = await page.$$eval('.month-close-bulk-result', els => els.map(e => e.dataset.state));
      const oktobaySira = info.eski.findIndex(ym => ym.endsWith('-10'));
      check(oktobaySira === -1 ? sonuclar.every(s => s === 'ok') : sonuclar[oktobaySira] === 'error', 'reddedilen ay hata olarak isaretli', sonuclar);
      const modalAcik = await page.evaluate(() => document.getElementById('monthCloseBulkModal').classList.contains('active'));
      if (oktobaySira !== -1) {
        check(modalAcik, 'hata varsa pencere acik kalir, neden yazar');
        const hata = await page.locator('#monthCloseBulkError').textContent();
        check(/2 ay kapatıldı, 1 ay kapatılamadı/.test(hata), 'ozet mesaj', hata);
        const satirHata = await page.locator(`[data-month="${info.eski[oktobaySira]}"] .month-close-bulk-result`).textContent();
        check(/denetimi bekleyen temizlik/.test(satirHata), 'satirda neden', satirHata);
        await page.evaluate(() => closeMonthCloseBulkModal());
        check((await btn.textContent()).trim() === 'Geçmiş ayları kapat (1)', 'kapanmayan ay sayacta kalir', await btn.textContent());
      } else {
        check(!modalAcik, 'hepsi kapandiysa pencere kapanir');
        check(await btn.isHidden(), 'bekleyen ay kalmayinca dugme gizli');
      }
      // Pencere telefonda ekrana sigar
      if (vp.width < 640) {
        await btn.click().catch(() => {});
        const tasma = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        check(!tasma, 'telefonda yatay tasma yok');
        await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', `month-close-${vp.ad}.png`) }).catch(() => {});
      } else {
        await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', `finance-goals-${vp.ad}.png`) }).catch(() => {});
      }
      const gercekHata = errs.filter(e => !/status of 400/.test(e)); // 400: Ekim'i bilerek reddeden sahte RPC
      check(gercekHata.length === 0, 'konsol hatasi yok', gercekHata.slice(0, 3));
      await page.close();
    }
  } finally {
    await browser.close(); server.close();
    console.log(`\n${pass} gecti, ${fail} kaldi`);
    if (fail) process.exitCode = 1;
  }
})();
