/** Ciro yontemi (phase139, kullanici 18.12.2026) — gercek Chrome, yerel fixture. Masaustu 1280 ve telefon 390:
 *  Ayarlar → Finans → Ciro yontemi; iki yontem, "Bastan itibaren" / "Belli bir aydan itibaren", son 12 ay
 *  onizlemesi, kapali ay uyarisi ve gerekce; goc yoksa kaydetmez; kaydedince Finans notu ve ciro degisir. */
'use strict';
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright-core');
const { createServer, HOST } = require('../server');
const executablePath = [process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe')].find(p => p && fs.existsSync(p));
const SHOT_DIR = process.env.LEXBNB_SHOT_DIR || null;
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
      page.on('console', m => { if (m.type() === 'error' && !/404|PGRST202/.test(m.text())) errs.push(m.text()); });
      let gocVar = false;
      const yazilan = [];
      await page.route('**/rest/v1/**', route => {
        const url = route.request().url();
        if (/rpc\/fn_revenue_recognition_date/.test(url)) {
          return gocVar
            ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify('2026-01-01') })
            : route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }) });
        }
        if (/tenant_settings/.test(url) && route.request().method() !== 'GET') yazilan.push(route.request().postData());
        return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      });
      await page.goto(`http://${HOST}:${server.address().port}/?ci-browser=1&role=owner`, { waitUntil: 'load' });
      await page.waitForSelector('body[data-browser-quality-ready="true"]');
      const kurulum = await page.evaluate(() => {
        const key = Object.keys(appData.villas)[0];
        const v = appData.villas[key];
        Object.keys(appData.villas).filter(k => k !== key).forEach(k => { delete appData.villas[k]; });
        const ay = n => { const t = new Date(Date.parse(getTodayStr().slice(0, 7) + '-01T00:00:00Z')); t.setUTCMonth(t.getUTCMonth() + n); return t.toISOString().slice(0, 7); };
        const onceki = ay(-1); const iki = ay(-2);
        // Gecen ayin son gunu giris, bu ayin 2'si cikis: gece bazinda ikiye bolunur, cikis yonteminde bu ay.
        const sonGun = new Date(Date.parse(ay(0) + '-01T00:00:00Z') - 86400000).toISOString().slice(0, 10);
        appData.bookings = [{ id: 'rm-1', villa: key, propertyId: v.id, guest: 'Deneme', checkIn: sonGun, checkOut: ay(0) + '-02', gross: 20000, pax: 2, status: 'CONFIRMED', channel: 'Direct', nights: 2 }];
        appData.leads = []; appData.cleaningTasks = []; appData.expenses = []; appData.incomeEntries = [];
        appData.closedPeriods = [{ year: Number(iki.slice(0, 4)), month: Number(iki.slice(5, 7)), status: 'CLOSED' }];
        appData.tenantSettings = {};
        renderAll();
        return { key, buAy: ay(0), onceki, iki };
      });

      await page.evaluate(() => openSettingsSection('revenue-method'));
      await page.waitForTimeout(150);
      const ilk = await page.evaluate(() => {
        const box = document.getElementById('revenueMethodBody');
        return {
          gorunur: !!box && box.offsetParent !== null,
          menu: document.querySelector('#settingsNav [data-settings-target="revenue-method"]')?.classList.contains('active'),
          secenek: box.querySelectorAll('input[name="revenueMethod"]').length,
          baslangic: box.querySelectorAll('input[name="revenueStart"]').length,
          metin: box.innerText,
          kaydetKapali: document.getElementById('revenueMethodSaveBtn')?.disabled
        };
      });
      check(ilk.gorunur && ilk.menu, 'Ayarlar → Ciro yontemi bolumu acilir ve menude secili', ilk);
      check(ilk.secenek === 2 && ilk.baslangic === 0 && /Şu anki yöntem: Gece bazında/.test(ilk.metin), 'Iki yontem; gece bazindayken baslangic secimi yok', ilk);
      check(/31 Aralık giriş, 2 Ocak çıkış/.test(ilk.metin) && ilk.kaydetKapali, 'Ornek gorunur, degisiklik yokken Kaydet kapali', ilk);

      await page.check('input[name="revenueMethod"][value="CHECKOUT"]');
      await page.waitForTimeout(100);
      const bastan = await page.evaluate(() => {
        const box = document.getElementById('revenueMethodBody');
        return {
          baslangic: box.querySelectorAll('input[name="revenueStart"]').length,
          bastanSecili: box.querySelector('input[name="revenueStart"][value="ALL"]')?.checked,
          satir: box.querySelectorAll('.revenue-method-preview tbody tr').length,
          kapali: box.querySelector('.revenue-method-closed')?.innerText || '',
          gerekce: !!document.getElementById('revenueMethodReason'),
          metin: box.innerText,
          tasma: document.documentElement.scrollWidth - window.innerWidth
        };
      });
      check(bastan.baslangic === 2 && bastan.bastanSecili, 'Cikis yontemi secilince iki baslangic secenegi; varsayilan bastan', bastan);
      check(bastan.satir === 12 && /Tüm zamanların cirosu iki yöntemde de aynı/.test(bastan.metin), 'Son 12 ay onizlemesi ve degismeyen toplam', bastan.satir);
      check(/1 kapalı ayın cirosu değişecek/.test(bastan.kapali) && bastan.gerekce, 'Bastan itibaren: kapali ay listelenir, gerekce istenir', bastan.kapali);
      check(bastan.tasma <= 0, 'Yatay tasma yok', bastan.tasma);
      if (vp.width < 640) {
        const kart = await page.evaluate(() => getComputedStyle(document.querySelector('.revenue-method-preview tbody td')).display);
        check(kart === 'block' || kart === 'flex' || kart === 'grid', 'Telefonda onizleme tablosu kart olur', kart);
      }
      if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, `ciro-yontemi-${vp.ad}.png`), fullPage: true });

      await page.check('input[name="revenueStart"][value="FROM"]');
      await page.waitForTimeout(100);
      const aydan = await page.evaluate(() => {
        const sel = document.getElementById('revenueMethodFrom');
        return { ilkAy: sel?.options[0]?.value, secili: sel?.value, kapali: !!document.querySelector('.revenue-method-closed') };
      });
      check(aydan.ilkAy === kurulum.onceki && aydan.secili === kurulum.onceki && !aydan.kapali,
        'Belli bir aydan: en erken ay son kapali aydan sonraki ay; kapali ay etkilenmez', { aydan, beklenen: kurulum.onceki });

      // Bu aydan itibaren: onceki ayin gecesi gece bazinda kalir.
      await page.selectOption('#revenueMethodFrom', kurulum.buAy);
      await page.waitForTimeout(100);
      // Goc yokken kaydetmez.
      await page.click('#revenueMethodSaveBtn');
      await page.waitForTimeout(300);
      const gocsuz = await page.evaluate(() => ({ mesaj: document.getElementById('revenueMethodMessage')?.textContent, ayar: appData.tenantSettings.revenue_recognition || null }));
      check(/phase139\) henüz uygulanmadı/.test(gocsuz.mesaj || '') && gocsuz.ayar === null && yazilan.length === 0, 'Goc yokken yontem kaydedilmez ve nedeni yazilir', gocsuz);

      // Goc varken: onay → kayit → Finans notu ve ciro.
      gocVar = true;
      await page.click('#revenueMethodSaveBtn');
      const ok = page.locator('button', { hasText: 'Değiştir' }).last();
      await ok.waitFor({ timeout: 3000 });
      await ok.click();
      await page.waitForTimeout(400);
      const sonra = await page.evaluate(k => {
        switchTab('finance');
        const not = document.getElementById('finRevenueMethodNote');
        return {
          ayar: appData.tenantSettings.revenue_recognition,
          not: not && !not.hidden ? not.textContent : null,
          ciroBuAy: computeMonthPerformance(k.buAy, 'ALL').ciro,
          ciroOnceki: computeMonthPerformance(k.onceki, 'ALL').ciro,
          geceOnceki: computeMonthPerformance(k.onceki, 'ALL').nights
        };
      }, kurulum);
      check(sonra.ayar && sonra.ayar.method === 'CHECKOUT' && sonra.ayar.from === kurulum.buAy + '-01' && yazilan.length === 1,
        'Onaydan sonra ayar kaydedilir (tek yazma)', { ayar: sonra.ayar, yazilan: yazilan.length });
      check(sonra.not && /Çıkış tarihine göre/.test(sonra.not), 'Finans ciro yontemini yazar', sonra.not);
      check(sonra.ciroBuAy === 10000 && sonra.ciroOnceki === 10000 && sonra.geceOnceki === 1,
        'Gecis ayi: onceki ayin gecesi gece bazinda kalir (cift sayim yok), doluluk fiziksel', sonra);
      // Analiz basligi yontemi yazar.
      await page.evaluate(() => switchTab('analytics'));
      await page.waitForSelector('#tab-analytics [data-ba-method]', { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(1500);
      const analiz = await page.evaluate(() => document.querySelector('#tab-analytics [data-ba-method]')?.textContent || ('YOK: ' + (document.querySelector('#tab-analytics .ba-head')?.innerText || document.getElementById('tab-analytics')?.innerText || '').slice(0, 300)));
      check(analiz && /Ciro yöntemi: Çıkış tarihine göre/.test(analiz) && /RevPAR gece bazındadır/.test(analiz), 'Analiz basliginda ciro yontemi yazar', analiz);
      check(errs.length === 0, 'Konsol hatasi yok', errs.slice(0, 5));
      await page.close();
    }
  } catch (e) {
    fail++; console.log('[FAIL] Beklenmeyen hata  ' + (e && e.stack || e));
  } finally {
    await browser.close(); server.close();
    console.log(`\nSonuc: ${pass}/${pass + fail} gecti`);
    process.exit(fail ? 1 : 0);
  }
})();
