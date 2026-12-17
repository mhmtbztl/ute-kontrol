/** Firsatlar (kullanici 17.12.2026) — gercek Chrome, yerel fixture. Masaustu 1280 ve telefon 390:
 *  Misafirler ve Satis → Firsatlar; 1 ve 3 gecelik bosluk + son dakika satiri; Bugun'deki bos gece
 *  isi Firsatlar'i acar; "Fiyati takvime yaz" onay penceresini, "ChatGPT'ye kampanya yazdir" istemi acar;
 *  telefonda yatay tasma yok, tablo kart olur. */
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
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await page.route('**/rest/v1/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
      await page.goto(`http://${HOST}:${server.address().port}/?ci-browser=1&role=owner`, { waitUntil: 'load' });
      await page.waitForSelector('body[data-browser-quality-ready="true"]');
      const kurulum = await page.evaluate(() => {
        const key = Object.keys(appData.villas)[0];
        const v = appData.villas[key];
        v.basePrice = 10000; v.isActive = true; v.archivedAt = null; v.amenities = ['Özel havuz'];
        Object.keys(appData.villas).filter(k => k !== key).forEach(k => { delete appData.villas[k]; });
        const gun = n => new Date(Date.parse(getTodayStr() + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
        const r = (id, g, c) => ({ id: 'opp-' + id, villa: key, propertyId: v.id, guest: 'Deneme ' + id, checkIn: gun(g), checkOut: gun(c), gross: 30000, pax: 2, status: 'CONFIRMED', channel: 'Direct' });
        appData.bookings = [r('a', 10, 14), r('b', 15, 20), r('c', 23, 28)];
        appData.leads = []; appData.cleaningTasks = []; appData.expenses = [];
        renderAll();
        return { key, name: v.name };
      });

      // Bugun: bos gece isi Firsatlar'i acar
      await page.evaluate(() => switchTab('executive'));
      const gorev = await page.evaluate(() => {
        const t = (typeof todayLastTasks !== 'undefined' ? todayLastTasks : []).find(x => x.type === 'GAP_NIGHT');
        if (!t) return null;
        openTeamTask(t.id);
        return { id: t.id, aktif: document.querySelector('.tab-content.active')?.id };
      });
      check(gorev && gorev.aktif === 'tab-opportunities', 'Bugun bos gece isi Firsatlar sayfasini acar', gorev);

      await page.evaluate(() => switchTab('opportunities'));
      await page.waitForTimeout(200);
      const durum = await page.evaluate(() => {
        const host = document.getElementById('opportunitiesBody');
        const satirlar = Array.from(host.querySelectorAll('tbody tr[data-task-id]'));
        return {
          satir: satirlar.length,
          metin: host.innerText,
          menu: document.querySelector('.tab-btn.active')?.getAttribute('data-onclick'),
          secili: document.querySelector('#tab-opportunities .subpage-switch-btn.active')?.textContent.trim(),
          tasma: document.documentElement.scrollWidth - window.innerWidth,
          gorevSeridi: !document.getElementById('screenTasks_opportunities').hidden,
          dugmeYazi: satirlar.filter(tr => tr.querySelector('[data-onclick^="applyOpportunityPrice"]')).length,
          dugmeGpt: satirlar.filter(tr => tr.querySelector('[data-onclick^="openOpportunityCampaign"]')).length,
          kart: vpKart(),
          satirGenislik: (() => { const tr = host.querySelector('tbody tr[data-task-id]'); return tr ? Math.round(tr.getBoundingClientRect().width / host.getBoundingClientRect().width * 100) : null; })()
        };
        function vpKart() { const td = host.querySelector('tbody tr[data-task-id] td'); return td ? getComputedStyle(td).display : null; }
      });
      check(durum.satir === 3, '3 firsat satiri (1 ve 3 gecelik bosluk + son dakika)', durum.satir);
      check(/3 gece · İki rezervasyon arası/.test(durum.metin) && /1 gece · İki rezervasyon arası/.test(durum.metin) && /10 gece · Son dakika/.test(durum.metin), 'Satirlar gece sayisi ve turuyla', durum.metin.slice(0, 500));
      check(durum.menu === "switchTab('leads')" && durum.secili === 'Fırsatlar', 'Menude Satis secili, alt seciciside Firsatlar', durum);
      check(durum.dugmeYazi === 3 && durum.dugmeGpt === 3, 'Her satirda takvime yaz ve ChatGPT dugmesi', durum);
      check(durum.tasma <= 0, 'Yatay tasma yok', durum.tasma);
      check(!durum.gorevSeridi, 'Ayni bosluklar ustte gorev seridi olarak tekrar etmez', durum.gorevSeridi);
      if (vp.width < 640) check(durum.kart === 'block' && durum.satirGenislik >= 95, 'Telefonda satir kart olur ve tam genislik kaplar', { kart: durum.kart, genislik: durum.satirGenislik });
      if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, `firsatlar-${vp.ad}.png`), fullPage: true });

      // ChatGPT istemi
      await page.click('#opportunitiesBody tbody tr[data-task-id] [data-onclick^="openOpportunityCampaign"]');
      await page.waitForTimeout(200);
      const gpt = await page.evaluate(() => ({
        acik: getComputedStyle(document.getElementById('chatGptQuestionModal')).display !== 'none',
        istem: document.getElementById('chatGptQuestionPrompt').value,
        soru: document.getElementById('chatGptReadyQuestion').options.length
      }));
      check(gpt.acik && /# Lexbnb · Fırsat kampanyası/.test(gpt.istem) && /## Yanıt biçimi/.test(gpt.istem) && gpt.istem.includes(kurulum.name) && gpt.soru === 4,
        'ChatGPT dugmesi kampanya istemini acar (4 hazir soru)', gpt.istem.slice(0, 300));
      await page.evaluate(() => closeChatGptQuestionModal());

      // Takvime yaz → onay penceresi
      await page.click('#opportunitiesBody tbody tr[data-task-id] [data-onclick^="applyOpportunityPrice"]');
      await page.waitForTimeout(200);
      const onay = await page.evaluate(() => ({
        acik: getComputedStyle(document.getElementById('aiActionConfirmModal')).display !== 'none',
        aksiyon: typeof pendingAiAction !== 'undefined' && pendingAiAction ? { tip: pendingAiAction.type, rate: pendingAiAction.rate } : null
      }));
      check(onay.acik && onay.aksiyon && onay.aksiyon.tip === 'GAP_DISCOUNT' && onay.aksiyon.rate > 0, 'Takvime yaz fiyat onayini acar (kayit onaydan sonra)', onay);
      await page.evaluate(() => closeAiActionConfirmModal());

      check(errs.length === 0, 'Konsol hatasi yok', errs.slice(0, 5));
      await page.close();
    }
  } finally {
    await browser.close(); server.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    if (fail) process.exitCode = 1;
  }
})();
