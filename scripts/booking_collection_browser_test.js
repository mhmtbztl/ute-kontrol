/** Rezervasyon tahsilati, fatura durumu ve takvim karti (kullanici 15.12.2026) — gercek Chrome, yerel fixture.
 *  Masaustu 1280 ve telefon 390: panel -> Kalan odeme -> temizlik formu onde -> kapat -> Duzenle; kabul rakamlari
 *  (Yusuf 17.000 / 5.000 / 12.000, giderler sonrasi 14.500; Sametcan net 13.722,79); kisi bos + 'Odeme aldim' tek istek. */
'use strict';
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const { chromium } = require('playwright-core');
const { createServer, HOST } = require('../server');
const executablePath = [process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe')].find(p => p && fs.existsSync(p));
let pass = 0, fail = 0;
const check = (c, n, d) => c ? (pass++, console.log('[PASS] ' + n)) : (fail++, console.log('[FAIL] ' + n + '  ' + JSON.stringify(d)));
const num = s => Number(String(s || '').replace(/[^\d,-]/g, '').replace(/\./g, '').replace(',', '.'));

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
      let withPaymentCalls = 0, paymentInserts = 0; const payStore = [{ id: 'nov-deposit', booking_id: 'yusuf', paid_on: '2026-11-20', amount: 5000, kind: 'DEPOSIT', method: 'BANK_TRANSFER', created_at: '2026-11-20T10:00:00Z' }];
      await page.route('**/rest/v1/**', async route => {
        const url = route.request().url(); const method = route.request().method();
        if (url.includes('rpc/save_booking_finance_with_payment')) {
          withPaymentCalls++;
          const body = JSON.parse(route.request().postData() || '{}');
          const row = { id: crypto.randomUUID(), ...body.p_booking, financial_details: { input: body.p_input } }; if (!payStore.some(p => p.id === body.p_payment.id)) payStore.push({ ...body.p_payment, booking_id: row.id, created_at: new Date().toISOString() });
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(row) });
        }
        if (url.includes('booking_payments') && method === 'POST') { paymentInserts++; const rows = [].concat(JSON.parse(route.request().postData() || '[]')); rows.forEach(r => { if (!payStore.some(p => p.id === r.id)) payStore.push({ created_at: new Date().toISOString(), ...r }); }); return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' }); }
        if (url.includes('/booking_payments?') && method === 'GET') { const m = /booking_id=eq\.([^&]+)/.exec(url); const id = m && decodeURIComponent(m[1]); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payStore.filter(p => !id || p.booking_id === id)) }); }
        return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      });
      await page.goto(`http://${HOST}:${server.address().port}/?ci-browser=1&role=owner`, { waitUntil: 'load' });
      await page.waitForSelector('body[data-browser-quality-ready="true"]');
      // Kabul verisi: Yusuf 17.000 WhatsApp, kisi bos, temizlik maliyeti 2.500, Kasim'da 5.000 kapora;
      // Sametcan Airbnb brut 16.239,99, OTA 2.517,20.
      await page.evaluate(() => {
        const t = getTodayStr(); const d = o => new Date(Date.parse(t + 'T00:00:00Z') + o * 86400000).toISOString().slice(0, 10);
        const pid = appData.villas.test.id;
        appData.villas.sam = { id: '00000000-0000-4000-8000-000000000011', name: 'Kar Villası', slug: 'sam', isActive: true, basePrice: 5000, capacity: 4 };
        appData.bookings = [
          { id: 'yusuf', villa: 'test', propertyId: pid, guest: 'Yusuf', checkIn: d(1), checkOut: d(4), gross: 17000, cleanFee: 0, otaComm: 0, discount: 0, pax: null, channel: 'WHATSAPP', status: 'CONFIRMED', amountEntryMode: 'NET' },
          { id: 'sametcan', villa: 'sam', propertyId: appData.villas.sam.id, guest: 'Sametcan', checkIn: d(2), checkOut: d(5), gross: 16239.99, cleanFee: 0, otaComm: 2517.20, discount: 0, pax: 2, channel: 'AIRBNB', status: 'CONFIRMED', amountEntryMode: 'GROSS' }
        ];
        appData.cleaningTasks = [{ id: 'cl-yusuf', bookingId: 'yusuf', villa: 'test', propertyId: pid, propertyName: 'Test Villası', date: d(4), status: 'PLANNED', amount: 2500, paid: false }];
        appData.bookingPayments = [{ id: 'nov-deposit', booking_id: 'yusuf', paid_on: '2026-11-20', amount: 5000, kind: 'DEPOSIT', method: 'BANK_TRANSFER', created_at: '2026-11-20T10:00:00Z' }];
        appData.expenses = [];
        updateAllVillaDropdowns(); renderAll(); switchTab('reservations');
      });
      await page.waitForTimeout(400);
      const state = () => page.evaluate(() => ({
        modal: document.getElementById('bookingModal').classList.contains('active'),
        panel: !!document.querySelector('.side-panel'),
      }));
      const rowOf = name => page.locator('.reservation-list-row', { hasText: name }).first();
      const rowNums = async name => {
        const r = rowOf(name);
        return { collected: num(await r.locator('.reservation-collected > strong').innerText()), outstanding: num(await r.locator('.reservation-outstanding').innerText()), text: await r.innerText() };
      };
      const kpi = async label => page.evaluate(l => {
        const card = [...document.querySelectorAll('#tab-reservations .lex-kpi, #tab-reservations .kpi-card, #tab-reservations [class*=kpi]')].find(c => (c.innerText || '').split('\n')[0].trim().startsWith(l));
        return card ? card.innerText : null;
      }, label);
      const panelKpis = () => page.evaluate(() => [...document.querySelectorAll('.side-panel .booking-collection .lex-kpi')].map(k => k.innerText.replace(/\s+/g, ' ')));

      // --- Liste (istek 6)
      let y = await rowNums('Yusuf');
      check(y.collected === 5000 && y.outstanding === 12000 && /14\.500/.test(y.text), 'Liste: Yusuf Tahsil edilen 5.000 / Kalan tahsilat 12.000 / Giderler sonrasi kalan 14.500', y);
      const donemde = await kpi('Alınan tahsilat · ');
      check(donemde !== null && !/5\.000/.test(donemde) && /Aralık 2026/.test(donemde), 'Kasim kaporasi Aralik "Alinan tahsilat"a girmez; kart araligi yazar', donemde);
      await page.locator('.rez-collect-card__open').click();
      await page.waitForTimeout(200);
      const sayfa = await page.evaluate(() => ({
        acik: !document.getElementById('rezCollectionsPage').hidden,
        listeGizli: document.getElementById('manageBookingsTableBody').closest('.table-responsive').hidden,
        baslik: document.querySelector('#rezCollectionsPage .fox-subpage__title')?.innerText || ''
      }));
      check(sayfa.acik && sayfa.listeGizli && /Alınan tahsilat · /.test(sayfa.baslik), 'Karta dokununca ay ay tahsilat sayfasi acilir, liste gizlenir', sayfa);
      await page.locator('#rezCollectionsPage .fox-back').click();
      await page.waitForTimeout(200);
      check(await page.evaluate(() => document.getElementById('rezCollectionsPage').hidden && !document.getElementById('manageBookingsTableBody').closest('.table-responsive').hidden),
        'Geri ile liste geri gelir', null);
      const kalanKart = await kpi('Kalan tahsilat');
      check(kalanKart && /25\.72[23]/.test(kalanKart) && /Listelenen rezervasyonların açık bakiyesi/.test(kalanKart), 'Kart "Kalan tahsilat" = acik bakiyeler toplami (12.000 + 13.722,79)', kalanKart);
      check(!!(await kpi('Giderler sonrası kalan (tahmini)')), 'Kart adi "Giderler sonrasi kalan (tahmini)"', null);

      // --- Panel akisi (istek 1): ac -> Kalan odeme -> temizlik -> kapat -> ac -> Duzenle
      await rowOf('Yusuf').click(); await page.waitForTimeout(300);
      let s = await state();
      check(s.panel && !s.modal, 'Satira tiklayinca yalniz panel acilir, duzenleme formu acilmaz', s);
      let k = await panelKpis();
      check(k.length === 3 && /17\.000/.test(k[0]) && /5\.000/.test(k[1]) && /12\.000/.test(k[2]), 'Panel ustu 17.000 / 5.000 / 12.000', k);
      const order = await page.evaluate(() => { const p = document.querySelector('.side-panel'); const a = p.querySelector('.booking-collection'); const c = p.querySelector('.booking-cleaning, [class*=cleaning]'); return !!a && (!c || (a.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING) > 0); });
      check(order, 'Tahsilat bolumu temizlikten once', null);
      const inv = await page.evaluate(() => { const sel = document.getElementById('bookingInvoiceStatus'); return sel && sel.options[sel.selectedIndex].text; });
      check(inv === 'Belirtilmedi', 'Fatura durumu varsayilan Belirtilmedi', inv);
      await page.locator('.side-panel button', { hasText: 'Tahsilat ekle' }).click(); await page.waitForTimeout(200);
      await page.selectOption('#bookingPaymentKind', 'BALANCE'); await page.waitForTimeout(200);
      s = await state(); check(s.panel && !s.modal, '"Kalan" secimi duzenleme formunu acmaz', s);
      await page.locator('.side-panel button', { hasText: 'Kalanın tamamını al' }).click();
      check(num(await page.inputValue('#bookingPaymentAmount')) === 12000, '"Kalanin tamamini al" 12.000 doldurur', await page.inputValue('#bookingPaymentAmount'));
      const before = paymentInserts;
      await page.locator('#bookingPaymentSaveBtn').dblclick(); await page.waitForTimeout(800);
      s = await state();
      check(s.panel && !s.modal, 'Odeme sonrasi panel acik, form yok', s);
      check(paymentInserts - before === 1, 'Cift tiklama tek odeme istegi gonderir', paymentInserts - before);
      k = await panelKpis();
      check(/17\.000/.test(k[0]) && /17\.000/.test(k[1]) && /(^|\s)0\s?₺|₺\s?0(\s|$)/.test(k[2]), 'Panel 17.000 / 17.000 / 0', k);
      const hist = await page.evaluate(() => [...document.querySelectorAll('.side-panel .booking-payments li, .side-panel .booking-payment-row')].length);
      check(hist >= 2, 'Gecmiste iki kayit', hist);
      y = await rowNums('Yusuf');
      check(y.collected === 17000 && y.outstanding === 0 && /14\.500/.test(y.text) && /17\.000/.test(y.text), 'Liste yenilemeden 17.000 / 0 / 14.500, tutar 17.000', y);
      // Fatura: Kesildi, panel acik kalir
      await page.selectOption('#bookingInvoiceStatus', 'ISSUED'); await page.waitForTimeout(500);
      s = await state();
      const invNow = await page.evaluate(() => { const sel = document.getElementById('bookingInvoiceStatus'); return sel && sel.value; });
      check(s.panel && !s.modal && invNow === 'ISSUED' && await page.locator('#bookingInvoiceNumber').count() === 1, 'Fatura "Kesildi" tek adimda; panel acik, tarih/numara alanlari cikar', { s, invNow });
      // Temizlik duzenleme on planda
      await page.locator('.side-panel button', { hasText: 'Tarih, tutar' }).click(); await page.waitForTimeout(400);
      const cl = await page.evaluate(() => { const m = document.getElementById('cleaningTaskModal'); const r = m && m.getBoundingClientRect(); const top = r && document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + 40, innerHeight - 5)); return { open: !!m && getComputedStyle(m).display !== 'none', panel: !!document.querySelector('.side-panel'), onTop: !!(top && m.contains(top)) }; });
      check(cl.open && cl.onTop && !cl.panel, 'Temizlik formu panelin onunde ve kullanilabilir', cl);
      await page.evaluate(() => closeCleaningTaskModal()); await page.waitForTimeout(200);
      s = await state(); check(!s.panel && !s.modal, 'Kapatinca geride form kalmaz', s);
      // Tekrar ac, Duzenle
      await rowOf('Yusuf').click(); await page.waitForTimeout(300);
      await page.locator('.side-panel button', { hasText: 'Düzenle' }).click(); await page.waitForTimeout(400);
      s = await state();
      const formTop = await page.evaluate(() => { const m = document.querySelector('#bookingModal .modal-content, #bookingModal'); const r = m.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + 60); return !!e && document.getElementById('bookingModal').contains(e); });
      check(s.modal && !s.panel && formTop, '"Duzenle" formu onde acar, panel kapanir', { s, formTop });
      const pax = await page.inputValue('#resPax');
      check(pax === '', 'Kisi sayisi bos kalir (uydurulmaz)', pax);
      await page.evaluate(() => closeBookingModal()); await page.waitForTimeout(200);

      // --- Takvim (istek 7)
      await page.evaluate(() => { if (typeof setReservationView === 'function') setReservationView('calendar'); });
      await page.waitForTimeout(300);
      const tape = page.locator('[data-tape-booking="sametcan"][tabindex="0"]').first();
      check(await tape.count() === 1, 'Takvim kutusu odaklanabilir', null);
      const tapeText = await page.evaluate(() => [...document.querySelectorAll('[data-tape-booking="sametcan"]')].map(e => e.innerText).join(' '));
      check(/Sametcan/.test(tapeText), 'Takvim kutusunda misafir adi', tapeText);
      const label = await tape.getAttribute('aria-label');
      check(/13\.722,79/.test(label || '') && /Detayları aç/.test(label || '') && !/16\.239/.test(label || ''), 'Etiket net 13.722,79 ve "Detaylari ac", brut yok', label);
      if (vp.width >= 640) {
        await tape.hover(); await page.waitForTimeout(300);
        const tip = await page.evaluate(() => { const t = document.getElementById('tapeBookingTip'); return t && getComputedStyle(t).display !== 'none' && !t.hidden ? t.innerText : null; });
        check(tip && /Net rezervasyon geliri/.test(tip) && /13\.722,79/.test(tip) && /Tahsil edilen/.test(tip) && /Kalan tahsilat/.test(tip) && !/Toplam/.test(tip), 'Ustune gelince bilgi karti: net / tahsil / kalan', tip);
        await page.mouse.move(2, 2);
        await tape.focus(); await page.waitForTimeout(200);
        const tip2 = await page.evaluate(() => { const t = document.getElementById('tapeBookingTip'); return !!t && !t.hidden && getComputedStyle(t).display !== 'none'; });
        check(tip2, 'Klavye odagi bilgi kartini acar', null);
      }
      const viewBefore = await page.evaluate(() => ({ villa: currentFilter.villa, start: (document.querySelector('[data-tape-start]') || {}).dataset?.tapeStart || document.querySelector('.tape-chart, #tapeChart')?.innerText.slice(0, 40) }));
      await tape.click(); await page.waitForTimeout(300);
      s = await state();
      k = await panelKpis();
      check(s.panel && !s.modal && /13\.722,79/.test(k[0]), 'Kutu tiklayinca detay paneli; net 13.722,79', { s, k });
      await page.locator('.side-panel button', { hasText: 'Tahsilat ekle' }).click(); await page.waitForTimeout(200);
      await page.locator('.side-panel button', { hasText: 'Kalanın tamamını al' }).click();
      await page.locator('#bookingPaymentSaveBtn').click(); await page.waitForTimeout(700);
      k = await panelKpis();
      check(/13\.722,79/.test(k[0]) && /13\.722,79/.test(k[1]), 'Odeme sonrasi net gelir degismez (13.722,79)', k);
      const label2 = await page.locator('[data-tape-booking="sametcan"][tabindex="0"]').first().getAttribute('aria-label');
      check(/Kalan tahsilat ₺?\s?0|Kalan tahsilat: ₺?0|Kalan tahsilat 0/.test(label2 || '') || /0 ₺/.test((label2 || '').split('Kalan tahsilat')[1] || ''), 'Takvim karti yenilemeden kalan 0', label2);
      await page.evaluate(() => SidePanel.close()); await page.waitForTimeout(300);
      const viewAfter = await page.evaluate(() => ({ villa: currentFilter.villa, start: (document.querySelector('[data-tape-start]') || {}).dataset?.tapeStart || document.querySelector('.tape-chart, #tapeChart')?.innerText.slice(0, 40) }));
      s = await state();
      check(!s.panel && !s.modal && JSON.stringify(viewBefore) === JSON.stringify(viewAfter), 'Kapatinca ayni takvim araligi ve mulk filtresi', { viewBefore, viewAfter });
      // Bos gun -> yeni rezervasyon (mulk + tarih dolu)
      const empty = page.locator('td.tape-cell[data-onclick^="openBookingForDate"]').first();
      if (await empty.count()) {
        await empty.click(); await page.waitForTimeout(300);
        const v = await page.evaluate(() => ({ modal: document.getElementById('bookingModal').classList.contains('active'), villa: document.getElementById('resVilla').value, ci: (document.getElementById('resCheckIn') || {}).value || document.getElementById('resDateRange')?.value }));
        check(v.modal && v.villa && v.ci, 'Bos gun yeni rezervasyonu mulk ve tarihle acar', v);
        await page.evaluate(() => closeBookingModal());
      } else check(false, 'Bos gun hucresi bulunamadi', null);

      // --- Yeni rezervasyon (istek 2): kisi bos, Odeme aldim 5.000
      await page.evaluate(() => openBookingModal()); await page.waitForTimeout(300);
      const visible = await page.evaluate(() => ({
        pax: !!document.getElementById('resPax').closest('details:not([open])'),
        fin: !!document.getElementById('resCommRate')?.closest('details:not([open])') || !!document.querySelector('.booking-finance-details:not([open])'),
        payHidden: document.getElementById('resPaymentFields').hidden || getComputedStyle(document.getElementById('resPaymentFields')).display === 'none',
        received: document.getElementById('resPaymentReceived').checked
      }));
      check(visible.pax && visible.fin && visible.payHidden && !visible.received, 'Ilk ekran sade: kisi/iletisim "Ek bilgiler"de, finans kapali, "Odeme aldim" kapali', visible);
      const ok = await page.evaluate(() => {
        const t = getTodayStr(); const d = o => new Date(Date.parse(t + 'T00:00:00Z') + o * 86400000).toISOString().slice(0, 10);
        document.getElementById('resVilla').value = 'test';
        if (typeof setBookingDates === 'function') setBookingDates(d(20), d(23));
        else { document.getElementById('resCheckIn').value = d(20); document.getElementById('resCheckOut').value = d(23); }
        document.getElementById('resGuest').value = 'Yeni Misafir';
        const ch = document.getElementById('resChannel'); ch.value = [...ch.options].find(o => /whatsapp/i.test(o.value + o.text))?.value || ch.value; ch.dispatchEvent(new Event('change'));
        const amt = [document.getElementById('resNetAmount'), document.getElementById('resGross')].find(e => e && e.offsetParent); amt.value = '17000'; amt.dispatchEvent(new Event('input'));
        return { ci: document.getElementById('resCheckIn')?.value, ch: ch.value };
      });
      await page.locator('#resPaymentReceived').check(); await page.waitForTimeout(200);
      const dateVal = await page.inputValue('#resDepositDate');
      check(dateVal === await page.evaluate(() => getTodayStr()), '"Odeme aldim" acilinca tarih bugun', dateVal);
      await page.locator('button', { hasText: 'Tamamı ödendi' }).click();
      check(num(await page.inputValue('#resDeposit')) === 17000, '"Tamami odendi" 17.000 doldurur', await page.inputValue('#resDeposit'));
      await page.fill('#resDeposit', '5000');
      const callsBefore = withPaymentCalls;
      await page.locator('#bookingModal button[type=submit], #bookingModal .btn-primary', { hasText: /Kaydet|Rezervasyon/ }).first().click();
      await page.waitForTimeout(1200);
      const saved = await page.evaluate(() => { const b = appData.bookings.find(x => x.guest === 'Yeni Misafir'); if (!b) return null; const s = bookingCollectionSummary(b); return { pax: b.pax, gross: b.gross, paid: s.paid, rem: s.remaining, n: s.payments.length }; });
      check(withPaymentCalls - callsBefore === 1 && saved && saved.pax == null && saved.paid === 5000 && saved.rem === 12000 && saved.n === 1,
        'Kisi bos + 5.000 kapora tek istekte; 5.000 / 12.000', { calls: withPaymentCalls - callsBefore, saved, ok, errs: errs.slice(-3) });

      // --- Fatura filtresi (istek 5)
      await page.evaluate(() => { appData.bookingInvoiceStatus = [{ booking_id: 'yusuf', status: 'ISSUED' }]; switchTab('reservations'); });
      await page.evaluate(() => { if (typeof setReservationView === 'function') setReservationView('list'); });
      await page.waitForTimeout(300);
      const filt = async v => { await page.selectOption('#rezInvoiceFilter', v); await page.waitForTimeout(250); return page.evaluate(() => [...document.querySelectorAll('.reservation-list-row')].map(r => r.innerText.split('\n').find(l => /Yusuf|Sametcan|Yeni Misafir/.test(l)) || r.innerText.slice(0, 20))); };
      const nIss = await filt('NOT_ISSUED'); const uns = await filt('UNSPECIFIED'); const iss = await filt('ISSUED');
      check(nIss.length === 0 && iss.length === 1 && /Yusuf/.test(iss[0]) && uns.length === 1 && /Sametcan/.test(uns[0]), 'Fatura filtresi: Kesilmedi yalniz isaretli, Belirtilmedi ayri', { nIss, uns, iss });
      if (vp.width < 640) {
        await page.selectOption('#rezInvoiceFilter', 'ALL').catch(() => page.selectOption('#rezInvoiceFilter', ''));
        await page.waitForTimeout(200);
        const lab = await page.evaluate(() => { const c = document.querySelector('.reservation-collected'); const o = document.querySelector('.reservation-outstanding'); return c && o && [getComputedStyle(c, '::before').content, c.dataset.label, o.dataset.label, o.getBoundingClientRect().top > c.getBoundingClientRect().top - 1]; });
        check(!!lab && (/Tahsil/.test(lab[0] + lab[1])), 'Telefonda tutarlar etiketli', lab);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        check(overflow <= 1, 'Telefonda yatay tasma yok', overflow);
      }
      const realErrs = errs.filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
      check(realErrs.length === 0, 'Konsol/sayfa hatasi yok', realErrs.slice(0, 5));
      await page.close();
    }
  } finally { await browser.close(); server.close(); console.log(`\n${pass} / ${pass + fail} gecti`); if (fail) process.exitCode = 1; }
})();
