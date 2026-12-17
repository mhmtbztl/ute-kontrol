/** Dovizli rezervasyon (phase133, kullanici 16.12.2026) — gercek Chrome, yerel fixture.
 *  Masaustu 1280 ve telefon 390: EUR secilir, kur 36,85, net 1.200 € + 'Odeme aldim' 500 € tek istekte;
 *  defter TL (44.220), odeme TL 18.425 + doviz alanlari; liste/panel kalan 700 €; ikinci odeme 37,90 kurla
 *  -> kalan 0 €, kur farki +735 TL ayri satir (ciro degismez); duzenleme doviz rakamlariyla acilir.
 *  Asama 2: kur TCMB tablosundan (fx_rates, sahte) kendiliginden gelir; tahsilatta odeme gununun kuru. */
'use strict';
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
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
      const payStore = []; let rpcBody = null; const inserts = []; const fxQueries = [];
      let fxEski = null;
      await page.route('**/rest/v1/**', async route => {
        const url = route.request().url(); const method = route.request().method();
        if (url.includes('rpc/save_booking_finance_with_payment')) {
          rpcBody = JSON.parse(route.request().postData() || '{}');
          const row = { id: 'fxb-' + crypto.randomUUID(), ...rpcBody.p_booking, gross_amount: rpcBody.p_input.amount, financial_details: { input: rpcBody.p_input } };
          if (!payStore.some(p => p.id === rpcBody.p_payment.id)) payStore.push({ ...rpcBody.p_payment, booking_id: row.id, created_at: new Date().toISOString() });
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(row) });
        }
        if (url.includes('/fx_rates?') && method === 'GET') {
          // Sahte TCMB tablosu: EUR icin giris gunu 36,85; 5 gun onceki odeme gunu 37,90.
          const lte = (/bulletin_date=lte\.([0-9-]+)/.exec(url) || [])[1];
          const cur = (/currency=eq\.([A-Z]+)/.exec(url) || [])[1];
          const rows = cur !== 'EUR' ? [] : lte === fxEski ? [{ bulletin_date: fxEski, currency: 'EUR', forex_buying: 37.9 }] : [{ bulletin_date: lte, currency: 'EUR', forex_buying: 36.85 }];
          fxQueries.push({ cur, lte });
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
        }
        if (url.includes('booking_payments') && method === 'POST') { const rows = [].concat(JSON.parse(route.request().postData() || '[]')); rows.forEach(r => { inserts.push(r); payStore.push({ created_at: new Date().toISOString(), ...r }); }); return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' }); }
        if (url.includes('/booking_payments?') && method === 'GET') { const m = /booking_id=eq\.([^&]+)/.exec(url); const id = m && decodeURIComponent(m[1]); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payStore.filter(p => !id || p.booking_id === id)) }); }
        return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      });
      await page.goto(`http://${HOST}:${server.address().port}/?ci-browser=1&role=owner`, { waitUntil: 'load' });
      await page.waitForSelector('body[data-browser-quality-ready="true"]');
      fxEski = await page.evaluate(() => new Date(Date.parse(getTodayStr() + 'T00:00:00Z') - 5 * 86400000).toISOString().slice(0, 10));
      await page.evaluate(() => { appData.bookings = []; appData.bookingPayments = []; appData.cleaningTasks = []; appData.expenses = []; renderAll(); switchTab('reservations'); });

      // --- Yeni rezervasyon: EUR
      await page.evaluate(() => openBookingModal()); await page.waitForTimeout(300);
      const once = await page.evaluate(() => ({ cur: document.getElementById('resCurrency').value, rateHidden: document.getElementById('resFxRateGroup').hidden }));
      check(once.cur === 'TRY' && once.rateHidden, 'Yeni rezervasyon TL acilir, kur alani gizli', once);
      await page.selectOption('#resCurrency', 'EUR'); await page.waitForTimeout(150);
      const etiket = await page.evaluate(() => ({
        rate: !document.getElementById('resFxRateGroup').hidden,
        net: document.querySelector('#bookingModal label[for="resNetAmount"]').textContent,
        dep: document.querySelector('#bookingModal label[for="resDeposit"]').textContent,
        cost: (document.querySelector('#bookingModal label[for="resCleanCost"]') || {}).textContent || ''
      }));
      check(etiket.rate && /\(€\)/.test(etiket.net) && /\(€\)/.test(etiket.dep) && !/€/.test(etiket.cost), 'EUR: kur alani acilir, tutar etiketleri €, temizlik maliyeti TL kalir', etiket);
      await page.evaluate(() => {
        const t = getTodayStr(); const d = o => new Date(Date.parse(t + 'T00:00:00Z') + o * 86400000).toISOString().slice(0, 10);
        document.getElementById('resVilla').value = 'test';
        if (typeof setBookingDates === 'function') setBookingDates(d(10), d(14));
        else { document.getElementById('resCheckIn').value = d(10); document.getElementById('resCheckOut').value = d(14); }
        document.getElementById('resGuest').value = 'Mr Smith';
        const ch = document.getElementById('resChannel'); ch.value = [...ch.options].find(o => /whatsapp/i.test(o.value + o.text))?.value || ch.value; ch.dispatchEvent(new Event('change'));
      });
      await page.waitForTimeout(300);
      const oto = await page.evaluate(() => ({ v: document.getElementById('resFxRate').value, src: document.getElementById('resFxRateSource').textContent }));
      check(oto.v === '36,85' && /TCMB döviz alış kuru/.test(oto.src), 'Asama 2: EUR secilince TCMB kuru kendiliginden gelir ve kaynagi yazilir', oto);
      await page.fill('#resNetAmount', '1200'); await page.dispatchEvent('#resNetAmount', 'input'); await page.waitForTimeout(200);
      const not = await page.evaluate(() => { const n = document.getElementById('resFxNote'); return { hidden: n.hidden, text: n.textContent }; });
      check(!not.hidden && /44\.220/.test(not.text), 'Kur notu TL karsiligini yazar (44.220)', not);
      await page.locator('#resPaymentReceived').check(); await page.waitForTimeout(150);
      await page.fill('#resDeposit', '500');
      await page.locator('#bookingModal button[type=submit], #bookingModal .btn-primary', { hasText: /Kaydet|Rezervasyon/ }).first().click();
      await page.waitForTimeout(1200);
      const p = rpcBody && rpcBody.p_payment; const inp = rpcBody && rpcBody.p_input;
      check(inp && inp.amount === 44220 && inp.fx && inp.fx.currency === 'EUR' && inp.fx.rate === 36.85 && inp.fx.due === 1200 && inp.fx.input.netAmount === 1200,
        'Sunucuya TL girdi (44.220) + fx (EUR, 36,85, tahsil edilecek 1.200 €) gider', inp && { amount: inp.amount, fx: inp.fx && { ...inp.fx, input: undefined } });
      check(p && p.amount === 18425 && p.currency === 'EUR' && p.original_amount === 500 && p.fx_rate === 36.85,
        'Ilk tahsilat: 500 € -> 18.425 TL, doviz alanlariyla ayni istekte', p);

      // --- Liste
      await page.evaluate(() => { if (typeof setReservationView === 'function') setReservationView('list'); renderManageBookingsTable(); });
      await page.waitForTimeout(300);
      const row = await page.locator('.reservation-list-row', { hasText: 'Mr Smith' }).first().innerText();
      check(/1\.200 €/.test(row) && /36,85/.test(row) && /700 €/.test(row) && /500 €/.test(row) && /44\.220/.test(row), 'Liste: 1.200 € · kur 36,85, TL 44.220; tahsil 500 €, kalan 700 €', row);

      // --- Panel ve ikinci odeme (farkli kur)
      await page.locator('.reservation-list-row', { hasText: 'Mr Smith' }).first().click(); await page.waitForTimeout(300);
      const kpis = () => page.evaluate(() => [...document.querySelectorAll('.side-panel .booking-collection .lex-kpi')].map(k => k.innerText.replace(/\s+/g, ' ')));
      let k = await kpis();
      check(k.length === 3 && /1\.200 €/.test(k[0]) && /44\.220/.test(k[0]) && /500 €/.test(k[1]) && /700 €/.test(k[2]), 'Panel 1.200 € (≈44.220 TL) / 500 € / 700 €', k);
      await page.locator('.side-panel button', { hasText: 'Tahsilat ekle' }).click(); await page.waitForTimeout(200);
      const pf = await page.evaluate(() => ({ rate: document.getElementById('bookingPaymentFxRate')?.value, lab: document.getElementById('bookingPaymentAmount').closest('label').textContent }));
      check(pf.rate === '36.85' && /\(€\)/.test(pf.lab), 'Tahsilat formu € ve odeme gunu (bugun) kuru', pf);
      await page.locator('.side-panel button', { hasText: 'Kalanın tamamını al' }).click();
      check(await page.inputValue('#bookingPaymentAmount') === '700', '"Kalanin tamamini al" 700 € doldurur', await page.inputValue('#bookingPaymentAmount'));
      await page.fill('#bookingPaymentDate', fxEski); await page.dispatchEvent('#bookingPaymentDate', 'change'); await page.waitForTimeout(300);
      const gun = await page.evaluate(() => ({ v: document.getElementById('bookingPaymentFxRate').value, src: document.getElementById('bookingPaymentFxSource').textContent }));
      check(gun.v === '37.9' && /TCMB döviz alış/.test(gun.src) && /ödeme günü/.test(gun.src), 'Asama 2: odeme tarihi degisince o gunun TCMB kuru gelir', gun);
      await page.locator('#bookingPaymentSaveBtn').click(); await page.waitForTimeout(800);
      const ins = inserts[inserts.length - 1];
      check(ins && ins.amount === 26530 && ins.currency === 'EUR' && ins.original_amount === 700 && ins.fx_rate === 37.9, 'Ikinci odeme 700 € × 37,90 = 26.530 TL', ins);
      k = await kpis();
      const fxNote = await page.evaluate(() => (document.querySelector('.side-panel .booking-fx-note') || {}).innerText || '');
      check(/1\.200 €/.test(k[0]) && /1\.200 €/.test(k[1]) && /(^|\s)0 €/.test(k[2]), 'Panel 1.200 € / 1.200 € / 0 €', k);
      check(/Kur farkı: \+735/.test(fxNote) && /ciroya girmez/.test(fxNote), 'Kur farki +735 TL ayri satir, ciroya girmez', fxNote);
      const ciro = await page.evaluate(() => appData.bookings.find(b => b.guest === 'Mr Smith').gross);
      check(Number(ciro) === 44220, 'Rezervasyon TL tutari (ciro tabani) degismez', ciro);

      // --- Takvim karti
      const lines = await page.evaluate(() => tapeBookingLines(appData.bookings.find(b => b.guest === 'Mr Smith')).map(x => x.join(': ')).join(' | '));
      check(/1\.200 €/.test(lines) && /Kur: 1 EUR = 36,85 TL/.test(lines), 'Takvim bilgi karti doviz ve kuru yazar', lines);

      // --- Asama 3: Finans → Gelirler donem kur farki (odeme tarihine gore, ciroya girmez)
      const fin = await page.evaluate(() => { currentFilter.period = 'ALL'; switchTab('finance'); if (typeof setFinanceView === 'function') setFinanceView('income');
        const s = document.getElementById('incomeFxSection'); return { hidden: !s || s.hidden || !s.offsetParent, cards: (document.getElementById('incomeFxCards') || {}).innerText || '', rows: document.querySelectorAll('#incomeFxBody tr').length, body: (document.getElementById('incomeFxBody') || {}).innerText || '' }; });
      check(!fin.hidden && /Net kur farkı\s*\+735/.test(fin.cards) && /Kur kaybı\s*0 TL/.test(fin.cards) && fin.rows === 2 && /37,90 \/ 36,85/.test(fin.body),
        'Asama 3: Finans kur farki +735 TL, iki dovizli odeme satiri (37,90 / 36,85)', fin);
      if (vp.width < 640) { const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); check(ov <= 1, 'Telefonda Finans kur farki tasmaz', ov); }
      await page.evaluate(() => switchTab('reservations'));
      await page.evaluate(id => openBookingDetailsPanel(id), await page.evaluate(() => appData.bookings.find(b => b.guest === 'Mr Smith').id)); await page.waitForTimeout(300);
      // --- Duzenleme doviz rakamlariyla acilir
      await page.locator('.side-panel button', { hasText: 'Düzenle' }).click(); await page.waitForTimeout(400);
      const ed = await page.evaluate(() => ({ cur: document.getElementById('resCurrency').value, rate: document.getElementById('resFxRate').value, net: document.getElementById('resNetAmount').value, gross: document.getElementById('resGross').value, lab: document.querySelector('#bookingModal label[for="resNetAmount"]').textContent }));
      check(ed.cur === 'EUR' && Number(ed.rate) === 36.85 && Number(ed.net) === 1200 && /€/.test(ed.lab), 'Duzenleme EUR, kur 36,85, net 1.200 € ile acilir', ed);
      await page.evaluate(() => closeBookingModal());
      // Yeni rezervasyon yine TL acilir
      await page.evaluate(() => openBookingModal()); await page.waitForTimeout(200);
      const yeni = await page.evaluate(() => ({ cur: document.getElementById('resCurrency').value, lab: document.querySelector('#bookingModal label[for="resNetAmount"]').textContent }));
      check(yeni.cur === 'TRY' && /₺/.test(yeni.lab), 'Sonraki yeni rezervasyon TL ve ₺ etiketle acilir', yeni);
      if (vp.width < 640) {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        check(overflow <= 1, 'Telefonda yatay tasma yok', overflow);
      }
      await page.evaluate(() => closeBookingModal());
      const realErrs = errs.filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
      check(realErrs.length === 0, 'Konsol/sayfa hatasi yok', realErrs.slice(0, 5));
      await page.close();
    }
  } finally { await browser.close(); server.close(); console.log(`\n${pass} / ${pass + fail} gecti`); if (fail) process.exitCode = 1; }
})();
