/** Rezervasyon Takibi (PR 1-2, 25.12.2026) — gercek Chrome, yerel fixture. Masaustu 1280, telefon 360 / 390 / 430:
 *  menu kalemi, iptal haric liste, oncelik sirasi (bugun giris + ayni gun devir en ustte), yonetici onayi
 *  bekleyen temizlik, mulk saati / varsayilan saat / dogrulanmamis saat, hizli filtre + yenilemede hatirlanmasi,
 *  arama, telefonda kart ve yatay tasma yok, staff rolunde sekme gizli.
 *  PR 2: tek dokunus (dogru RPC, beklenen surum), geri al, eszamanli cakisma bildirimi + yeniden uygula,
 *  acilir operasyon detayi (istekler, degerlendirme, notlar, gecmis), finans paneli ayri dugmede,
 *  izleyicide dugme yok, satis rolunde ev hazir/temizlik dugmesi yok; tablolara DOGRUDAN yazma yok. */
'use strict';
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright-core');
const { createServer, HOST } = require('../server');
const executablePath = [process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe'),
  process.env.CHROME_PATH].find(p => p && fs.existsSync(p));
const SHOT_DIR = process.env.LEXBNB_SHOT_DIR || null;
let pass = 0, fail = 0;
const check = (c, n, d) => c ? (pass++, console.log('[PASS] ' + n)) : (fail++, console.log('[FAIL] ' + n + '  ' + JSON.stringify(d)));

// Fixture: bes villa, gercekci bir gun. Adlar yalniz test verisidir (uygulamada sabit villa yok).
function kur() {
  const adlar = ['Villa Seyir', 'Villa Doğuş', 'Villa Zirve', 'Villa Şirin', 'Villa Nefes'];
  const anahtarlar = Object.keys(appData.villas);
  const ilk = appData.villas[anahtarlar[0]];
  const villas = {};
  adlar.forEach((ad, i) => {
    const kaynak = appData.villas[anahtarlar[i]] || ilk;
    villas['v' + i] = Object.assign({}, kaynak, { id: 'prop-' + i, name: ad, isActive: true, archivedAt: null });
  });
  appData.villas = villas;
  const gun = n => new Date(Date.parse(getTodayStr() + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  let seq = 0;
  const r = (v, g, c, guest, extra) => Object.assign({ id: 'bk-' + (++seq), dbId: null, villa: 'v' + v, propertyId: 'prop-' + v, guest, bookingCode: 'LX-' + (1000 + seq),
    checkIn: gun(g), checkOut: gun(c), gross: 30000, pax: 4, status: 'CONFIRMED', channel: 'BOOKING', createdAt: gun(-30) + 'T09:00:00Z' }, extra || {});
  appData.bookings = [
    r(2, -3, 0, 'Can Er', { channel: 'AIRBNB' }),            // Zirve: bugun cikis
    r(2, 0, 2, 'Ahmet Yılmaz', { pax: 8 }),                   // Zirve: bugun giris (ayni gun devir)
    r(0, -1, 3, 'Elif Demir', { channel: 'WHATSAPP' }),      // Seyir: konaklayan
    r(1, 1, 4, 'Ayşe Kaya'),                                  // Dogus: yarin giris
    r(3, 6, 9, 'Mert Şahin', { channel: 'AIRBNB' }),         // Sirin: yaklasan
    r(4, -6, -2, 'Zeynep Ak'),                                // Nefes: gecmis (takip oncesi)
    r(4, 10, 12, 'İptal Misafir', { status: 'CANCELLED' })   // iptal: listede yok
  ];
  appData.cleaningTasks = [
    { id: 'ct-1', propertyId: 'prop-2', villa: 'v2', bookingId: 'bk-1', date: gun(0), status: 'PLANNED', cleaner: 'Fatma', amount: 1200 },
    { id: 'ct-2', propertyId: 'prop-1', villa: 'v1', date: gun(0), status: 'DONE', cleaner: 'Fatma', amount: 1200, completedAt: gun(0) + 'T08:00:00Z' }
  ];
  appData.cleaningExecutions = [{ id: 'ex-1', cleaning_task_id: 'ct-1', status: 'CLEANED', cleaner_signed_at: new Date().toISOString() }];
  appData.bookingInvoiceStatus = [{ booking_id: 'bk-1', status: 'ISSUED', invoice_number: 'A-101', invoice_date: gun(0) }];
  appData.bookingInvoiceSchemaReady = true;
  appData.leads = []; appData.expenses = [];
  renderAll();
}

// Phase145 sahte sunucusu: okuma tablolari + RPC'ler. Dogrudan tablo yazmasi kaydedilir (olmamali).
const durum = { cakisma: false, surum: 0 };
const bugunTR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
const gunTR = n => new Date(Date.parse(bugunTR() + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
function sahteSunucu(route, yazmalar, rpcler) {
  const req = route.request();
  const url = req.url();
  const json = (body, status) => route.fulfill({ status: status || 200, contentType: 'application/json', body: JSON.stringify(body) });
  const rpc = url.match(/\/rest\/v1\/rpc\/([a-z_]+)/);
  if (rpc) {
    const ad = rpc[1];
    let args = {}; try { args = JSON.parse(req.postData() || '{}'); } catch (_) { /* bos */ }
    if (ad === 'get_booking_ops_settings') return json({ tracking_start: gunTR(-1), default_check_in: null, default_check_out: null, version: 0, source: 'default' });
    rpcler.push({ ad, args });
    if (ad === 'set_booking_ops_status') {
      if (durum.cakisma) return json({ success: false, error: 'VERSION_CONFLICT', current: { booking_id: args.p_booking_id, ready_state: 'NOT_READY', version: 7 } });
      const row = { booking_id: args.p_booking_id, version: (args.p_expected_version || 0) + 1 };
      row[{ ready: 'ready_state', review: 'review_state', rating: 'guest_rating' }[args.p_field]] = args.p_value;
      return json({ success: true, row });
    }
    return json({ success: true, row: {} });
  }
  if (req.method() !== 'GET' && req.method() !== 'HEAD') { yazmalar.push(req.method() + ' ' + url); return json([]); }
  if (/property_guest_settings/.test(url)) return json([{ property_id: 'prop-2', check_in_time: '16:00', check_out_time: '11:00', times_confirmed_at: '2026-12-01T10:00:00Z' },
    { property_id: 'prop-0', check_in_time: '15:00', check_out_time: '11:00', times_confirmed_at: null }]);
  if (/booking_special_requests/.test(url)) return json([
    { id: 'rq-1', booking_id: 'bk-2', description: 'Bebek yatağı', state: 'DONE', created_at: gunTR(-5) + 'T09:00:00Z', version: 2 },
    { id: 'rq-2', booking_id: 'bk-2', description: 'Havuz ısıtma', state: 'OPEN', created_at: gunTR(-5) + 'T09:00:00Z', due_at: null, version: 1 }]);
  if (/booking_ops_notes/.test(url)) return json([{ id: 'nt-1', booking_id: 'bk-2', body: 'Jeneratör yakıtı kontrol edilecek', state: 'OPEN', created_at: gunTR(-1) + 'T09:00:00Z', version: 1 }]);
  if (/booking_ops_events/.test(url)) return json([
    { id: 'e2', kind: 'READY', action: 'SET', new_value: 'READY', actor: null, created_at: new Date().toISOString() },
    { id: 'e1', kind: 'CLEANING', action: 'STATUS', new_value: 'DONE', cleaning_task_id: 'ct-9', actor: null, created_at: gunTR(-1) + 'T10:00:00Z' }]);
  return json([]);
}

(async () => {
  const server = createServer(); await new Promise(r => server.listen(0, HOST, r));
  const browser = await chromium.launch({ executablePath, headless: true });
  const yazmalar = [];
  const rpcler = [];
  try {
    for (const vp of [{ width: 1280, height: 900, ad: 'masaustu' }, { width: 360, height: 780, ad: 'telefon-360' },
      { width: 390, height: 844, ad: 'telefon' }, { width: 430, height: 932, ad: 'telefon-430' }]) {
      console.log('\n=== ' + vp.ad + ' ' + vp.width);
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 640 });
      const page = await context.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await page.route('**/rest/v1/**', route => sahteSunucu(route, yazmalar, rpcler));
      rpcler.length = 0; durum.cakisma = false;
      const ac = async () => {
        await page.goto(`http://${HOST}:${server.address().port}/?ci-browser=1&role=owner`, { waitUntil: 'load' });
        await page.waitForSelector('body[data-browser-quality-ready="true"]');
        await page.evaluate(kur);
        await page.evaluate(() => switchTab('tracking'));
        await page.waitForFunction(() => document.querySelector('#bookingOpsRoot .rt-count'));
        await page.waitForTimeout(150);
      };
      await ac();

      const d = await page.evaluate(() => {
        const host = document.getElementById('bookingOpsRoot');
        const satirlar = Array.from(host.querySelectorAll('[data-rt-row]'));
        return {
          menu: !!document.querySelector('.nav-tabs .tab-btn[data-onclick="switchTab(\'tracking\')"]:not([hidden])'),
          aktif: document.querySelector('.tab-content.active')?.id,
          sayi: satirlar.length,
          sira: satirlar.map(x => x.textContent.slice(0, 40)),
          metin: host.innerText,
          kart: host.querySelectorAll('.rt-card').length,
          tablo: host.querySelectorAll('table.rt-table').length,
          tasma: document.documentElement.scrollWidth - window.innerWidth,
          minHedef: Math.min(...Array.from(host.querySelectorAll('.rt-card .rt-act')).map(b => Math.round(b.getBoundingClientRect().height))),
          ilkKart: (() => { const c = host.querySelector('.rt-card'); return c ? Math.round(c.getBoundingClientRect().height) : null; })(),
          // Kesilen metin: kartta tasan baslik/misafir/satir
          kesik: Array.from(host.querySelectorAll('.rt-card__villa, .rt-card__guest, .rt-card__stay, .rt-stage, .rt-st, .rt-quick .lex-tab, .rt-filter-btn'))
            .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent),
          // Ust uste binen: kart icinde baslik ile durum hapi, arama ile filtre dugmesi
          binen: (() => {
            const kes = (a, b) => a && b && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
            const out = [];
            host.querySelectorAll('.rt-card').forEach(c => {
              const v = c.querySelector('.rt-card__villa')?.getBoundingClientRect(); const t = c.querySelector('.rt-stage')?.getBoundingClientRect();
              if (kes(v, t)) out.push('kart ' + c.textContent.slice(0, 20));
              if (c.getBoundingClientRect().right > window.innerWidth) out.push('kart taşıyor');
            });
            const a = host.querySelector('.rt-field--search')?.getBoundingClientRect(); const b = host.querySelector('.rt-filter-btn')?.getBoundingClientRect();
            if (kes(a, b)) out.push('arama/filtre');
            return out;
          })(),
          durumlar: Array.from(host.querySelectorAll('.rt-stage')).map(e => e.textContent),
          gizliSecim: !host.querySelector('[data-rt-field="propertyId"]') || host.querySelector('[data-rt-field="propertyId"]').offsetParent === null
        };
      });
      check(d.menu && d.aktif === 'tab-tracking', 'Menüde "Rezervasyon Takibi" var ve sekme açılıyor', d);
      check(d.sayi === 6 && !/İptal Misafir/.test(d.metin), 'İptal hariç 6 rezervasyon listeleniyor', d.sayi);
      check(/Villa Zirve/.test(d.sira[0]) && /Ahmet Yılmaz/.test(d.sira[0]), 'Önce bugün giriş (ev hazır kaydı yok)', d.sira);
      check(/Can Er/.test(d.sira[1]), 'Sonra aynı villada bugün çıkış (aynı gün devir)', d.sira);
      check(/Onay bekliyor/.test(d.metin), 'Temizlikçi bitirdi, yönetici onayı bekliyor görünüyor', '');
      check(/16:00/.test(d.metin) && /14:00 · varsayılan/.test(d.metin) || vp.width < 640, 'Mülk saati ve varsayılan saat ayrı yazılıyor', '');
      check(/Takip öncesi/.test(d.metin), 'Geçmiş konaklama "Takip öncesi" (ne bekliyor ne tamamlandı)', '');
      if (vp.width < 640) {
        check(d.kart === 6 && d.tablo === 0, 'Telefonda varsayılan kart görünümü', d);
        // PR 2: dort durum dokunma hedefi (>=40 px, plan) + istek/not ozeti; PR 1'de salt okunur kart 150 px'ti.
        const sinir = vp.width <= 360 ? 240 : 220;
        check(d.minHedef >= 40, 'Telefonda tek dokunuş düğmeleri en az 40 px', d.minHedef);
        check(d.ilkKart && d.ilkKart <= sinir, `Kart kompakt (≤${sinir} px; dört dokunma hedefiyle)`, d.ilkKart);
        check(d.kesik.length === 0, 'Kartta ve filtre alanında kesilen metin yok', d.kesik);
        check(d.binen.length === 0, 'Üst üste binen öğe yok', d.binen);
        check(d.gizliSecim === true, 'Telefonda villa/kanal/sıralama ilk ekranda değil (Filtre panelinde)', d.gizliSecim);
        check(['Bugün giriş', 'Bugün çıkış', 'Konaklıyor', 'Yarın giriş', 'Takip öncesi'].every(x => d.durumlar.includes(x)) && d.durumlar.some(x => /^Yaklaşan · \d+ gün$/.test(x)),
          'Bugün giriş / çıkış, konaklıyor, yaklaşan ayrı metinle', d.durumlar);
      } else {
        check(d.tablo === 1 && d.kart === 0, 'Masaüstünde kompakt tablo', d);
      }
      check(d.tasma <= 0, 'Sayfada yatay taşma yok', d.tasma);
      if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, `rezervasyon-takibi-${vp.ad}.png`), fullPage: vp.width >= 640 });

      if (vp.width < 640) {
        // Listenin sonunda yuzen + ve alt menu son karti ortmez.
        const alt = await page.evaluate(async () => {
          window.scrollTo(0, document.documentElement.scrollHeight);
          await new Promise(r => setTimeout(r, 120));
          const kes = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
          const kartlar = Array.from(document.querySelectorAll('#bookingOpsRoot .rt-card'));
          const son = kartlar[kartlar.length - 1].getBoundingClientRect();
          const gor = el => el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
          const fab = document.querySelector('.mobile-quick-booking'); const bar = document.getElementById('mobileTabbar');
          return { fab: gor(fab), ustArti: gor(document.getElementById('quickAddBtn')), fabKes: gor(fab) && kes(son, fab.getBoundingClientRect()), barKes: gor(bar) && kes(son, bar.getBoundingClientRect()) };
        });
        check(!alt.fabKes && !alt.barKes, 'Liste sonunda hızlı ekleme düğmesi ve alt menü son kartı örtmüyor', alt);
        check(!alt.fab && alt.ustArti, 'Yüzen + bu ekranda kartları örtmez (gizli); ekleme üst çubuktaki + düğmesinde', alt);
        await page.evaluate(() => window.scrollTo(0, 0));
        // Tek Filtre dugmesi -> panel; etkin filtre kompakt etiket
        await page.click('[data-rt-panel]');
        const acik = await page.evaluate(() => ({
          panel: !!document.querySelector('#rtFilterPanel'),
          alanlar: ['propertyId', 'channel', 'from', 'to', 'sort', 'cleaning', 'invoice'].every(k => document.querySelector('#rtFilterPanel [data-rt-field="' + k + '"]')),
          gorunum: !!document.querySelector('#rtFilterPanel [data-rt-view="list"]'),
          tasma: document.documentElement.scrollWidth - window.innerWidth
        }));
        check(acik.panel && acik.alanlar && acik.gorunum && acik.tasma <= 0, 'Filtre paneli: villa, kanal, tarih, sıralama, görünüm tek yerde; taşma yok', acik);
        await page.selectOption('#rtFilterPanel [data-rt-field="propertyId"]', 'prop-2');
        if (SHOT_DIR && vp.ad === 'telefon') await page.screenshot({ path: path.join(SHOT_DIR, 'rezervasyon-takibi-telefon-filtreler.png') });
        await page.click('[data-rt-panel]');
        const etiket = await page.evaluate(() => ({
          chip: document.querySelector('[data-rt-unset="propertyId"]')?.textContent,
          sayi: document.querySelector('.rt-filter-btn__count')?.textContent,
          kart: document.querySelectorAll('#bookingOpsRoot .rt-card').length
        }));
        check(/Villa Zirve/.test(etiket.chip || '') && etiket.sayi === '1' && etiket.kart === 2, 'Etkin filtre kompakt etiket + sayı olarak görünüyor', etiket);
        if (SHOT_DIR && vp.ad === 'telefon') await page.screenshot({ path: path.join(SHOT_DIR, 'rezervasyon-takibi-telefon-etkin-filtre.png') });
        await page.click('[data-rt-unset="propertyId"]');
        const kalkti = await page.evaluate(() => document.querySelectorAll('#bookingOpsRoot .rt-card').length);
        check(kalkti === 6, 'Etiketteki × ile filtre tek dokunuşla kalkıyor', kalkti);
      }

      // Hizli filtre + yenilemede hatirlanir
      await page.click('[data-rt-quick="arrivals"]');
      const f = await page.evaluate(() => document.querySelectorAll('#bookingOpsRoot [data-rt-row]').length);
      check(f === 1, '"Bugün giriş" filtresi tek rezervasyon gösteriyor', f);
      await ac();
      const geri = await page.evaluate(() => ({
        secili: document.querySelector('[data-rt-quick="arrivals"]')?.getAttribute('aria-pressed'),
        sayi: document.querySelectorAll('#bookingOpsRoot [data-rt-row]').length
      }));
      check(geri.secili === 'true' && geri.sayi === 1, 'Filtre seçimi sayfa yenilenince hatırlanıyor', geri);
      await page.click('[data-rt-quick="all"]');
      await page.fill('[data-rt-field="search"]', 'dogus');
      const ara = await page.evaluate(() => Array.from(document.querySelectorAll('#bookingOpsRoot [data-rt-row]')).map(x => x.textContent.slice(0, 30)));
      check(ara.length === 1 && /Doğuş/.test(ara[0]), 'Villa adıyla Türkçe harf duyarsız arama', ara);
      await page.fill('[data-rt-field="search"]', '');

      // ---- PR 2: tek dokunus, geri al, cakisma ----
      const ahmet = '#bookingOpsRoot [data-rt-row="bk-2"]';
      const hazirBtn = `${ahmet} [data-rt-act="ready"]`;
      check(/Bekliyor/.test(await page.textContent(hazirBtn)), 'Bugün giriş, ev hazır kaydı yok: "Bekliyor" düğmesi', await page.textContent(hazirBtn));
      await page.click(hazirBtn);
      await page.waitForFunction(s => /Hazır/.test(document.querySelector(s).textContent) && !/değil/.test(document.querySelector(s).textContent), hazirBtn);
      const r1 = rpcler.find(x => x.ad === 'set_booking_ops_status');
      check(r1 && r1.args.p_field === 'ready' && r1.args.p_value === 'READY' && r1.args.p_expected_version === 0 && r1.args.p_booking_id === 'bk-2',
        'Ev hazır tek dokunuş: doğru RPC, beklenen sürüm 0', r1);
      check(/ev hazır olarak işaretlendi/.test(await page.textContent('#bookingOpsRoot .rt-flash')) && !!(await page.$('#bookingOpsRoot [data-rt-undo]')), 'Bildirim ve "Geri al" görünür', '');
      if (SHOT_DIR && (vp.ad === 'telefon' || vp.ad === 'masaustu')) await page.screenshot({ path: path.join(SHOT_DIR, `rezervasyon-takibi-${vp.ad}-tek-dokunus.png`) });
      await page.click('#bookingOpsRoot [data-rt-undo]');
      await page.waitForFunction(s => /Bekliyor/.test(document.querySelector(s).textContent), hazirBtn);
      const r2 = rpcler.filter(x => x.ad === 'set_booking_ops_status')[1];
      check(r2 && r2.args.p_value === null && r2.args.p_expected_version === 1, 'Geri al önceki hâli güncel sürümle yazar', r2);
      // Eszamanli: baskasi once "hazir degil" yazmis
      durum.cakisma = true;
      await page.click(hazirBtn);
      await page.waitForSelector('#bookingOpsRoot .rt-flash--conflict');
      const cak = await page.evaluate(s => ({ btn: document.querySelector(s).textContent, retry: !!document.querySelector('#bookingOpsRoot [data-rt-retry]') }), hazirBtn);
      check(/Hazır değil/.test(cak.btn) && cak.retry, 'Çakışma: yazılmaz, güncel kayıt ("Hazır değil") gösterilir, "Yeniden uygula" sunulur', cak);
      if (SHOT_DIR && (vp.ad === 'telefon' || vp.ad === 'masaustu')) await page.screenshot({ path: path.join(SHOT_DIR, `rezervasyon-takibi-${vp.ad}-cakisma.png`) });
      durum.cakisma = false;
      await page.click('#bookingOpsRoot [data-rt-retry]');
      await page.waitForFunction(s => /Hazır/.test(document.querySelector(s).textContent) && !/değil/.test(document.querySelector(s).textContent), hazirBtn);
      const r4 = rpcler.filter(x => x.ad === 'set_booking_ops_status').pop();
      check(r4.args.p_value === 'READY' && r4.args.p_expected_version === 7, 'Yeniden uygula niyeti güncel sürüm (7) üzerine yazar', r4.args);

      // ---- Acilir detay ----
      await page.click(`${ahmet} [data-rt-expand]`);
      await page.waitForSelector('#bookingOpsRoot [data-rt-detail="bk-2"]');
      const det = await page.evaluate(() => {
        const el = document.querySelector('#bookingOpsRoot [data-rt-detail="bk-2"]');
        const r = el.getBoundingClientRect();
        return { metin: el.innerText, genis: r.right <= window.innerWidth + 1, panelDugme: !!el.querySelector('[data-rt-open]'),
          seg: Array.from(el.querySelectorAll('[data-rt-act="rating"]')).map(b => b.textContent), tasma: document.documentElement.scrollWidth - window.innerWidth,
          // Bos alan yok: oge yuksekligi metninin yuksekligini asmaz (flex-basis 260px sutunda yukseklik oluyordu)
          bosluk: Array.from(el.querySelectorAll('p, h4, .rt-list__text')).map(p => { const rg = document.createRange(); rg.selectNodeContents(p); return Math.round(p.getBoundingClientRect().height - rg.getBoundingClientRect().height); }).filter(x => x > 20) };
      });
      check(/1\/2 tamamlandı/.test(det.metin) && /Bebek yatağı/.test(det.metin) && /Havuz ısıtma/.test(det.metin) && det.seg.join() === 'İyi,Orta,Kötü' && det.panelDugme && det.genis && det.tasma <= 0,
        'Detay: istekler (1/2), değerlendirme İyi/Orta/Kötü, notlar, ayrı panel düğmesi; taşma yok', det);
      check(det.bosluk.length === 0, 'Detay bölümlerinde boş alan yok', det.bosluk);
      await page.click('#bookingOpsRoot [data-rt-detail="bk-2"] [data-rt-act="rating"][data-rt-value="GOOD"]');
      await page.waitForFunction(() => document.querySelector('#bookingOpsRoot [data-rt-act="rating"][data-rt-value="GOOD"]')?.getAttribute('aria-pressed') === 'true');
      const rr = rpcler.filter(x => x.ad === 'set_booking_ops_status').pop();
      check(rr.args.p_field === 'rating' && rr.args.p_value === 'GOOD', 'Misafir değerlendirmesi tek dokunuşla "İyi"', rr.args);
      await page.click('#bookingOpsRoot [data-rt-detail="bk-2"] [data-rt-act="history"]');
      await page.waitForSelector('#bookingOpsRoot .rt-history li');
      const gec = await page.evaluate(() => Array.from(document.querySelectorAll('#bookingOpsRoot .rt-history li')).map(x => x.innerText.replace(/\s+/g, ' ')));
      check(gec.some(x => /temizlikçi imzası yok/.test(x)) && gec.some(x => /Ev hazır olarak işaretlendi/.test(x)), 'İşlem geçmişi açılınca yüklenir; imzasız temizlik açıkça yazılır', gec);
      if (SHOT_DIR && (vp.ad === 'telefon' || vp.ad === 'masaustu')) await page.screenshot({ path: path.join(SHOT_DIR, `rezervasyon-takibi-${vp.ad}-detay.png`), fullPage: vp.width >= 640 });

      // Finans paneli detaydaki ayri dugmeyle acilir
      await page.click('#bookingOpsRoot [data-rt-detail="bk-2"] [data-rt-open]');
      await page.waitForTimeout(200);
      const panel = await page.evaluate(() => (typeof SidePanel !== 'undefined' && typeof SidePanel.isOpen === 'function') ? SidePanel.isOpen() : !!document.querySelector('.side-panel.open, .side-panel[aria-hidden="false"]'));
      check(panel, '"Rezervasyon panelini aç" mevcut finans panelini açıyor (tahsilat/ücret/fatura/düzenleme)', panel);
      if (SHOT_DIR && (vp.ad === 'telefon' || vp.ad === 'masaustu')) await page.screenshot({ path: path.join(SHOT_DIR, `rezervasyon-takibi-${vp.ad}-ayrinti.png`) });
      
      await page.evaluate(() => { if (typeof SidePanel !== 'undefined' && SidePanel.close) SidePanel.close(); });

      // Gece temasi
      if (SHOT_DIR && (vp.ad === 'telefon' || vp.ad === 'masaustu')) {
        await page.evaluate(() => { if (typeof SidePanel !== 'undefined') SidePanel.close(); document.documentElement.setAttribute('data-theme', 'dark'); window.scrollTo(0, 0); });
        await page.waitForTimeout(150);
        await page.screenshot({ path: path.join(SHOT_DIR, `rezervasyon-takibi-${vp.ad}-gece.png`) });
      }
      check(errs.length === 0, 'Konsolda hata yok (CSP dahil)', errs);
      await context.close();
    }

    // Rol kapisi: staff sekmeyi gormez; sales ev hazir/temizlik degistiremez; viewer hicbir seyi
    for (const [rol, gorunur, beklenen] of [['staff', false, null], ['sales', true, 'invoice,review'], ['viewer', true, '']]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await page.route('**/rest/v1/**', route => sahteSunucu(route, yazmalar, []));
      await page.goto(`http://${HOST}:${server.address().port}/?ci-browser=1&role=${rol}`, { waitUntil: 'load' });
      await page.waitForSelector('body[data-browser-quality-ready="true"]');
      const g = await page.evaluate(() => {
        const b = document.querySelector('.nav-tabs .tab-btn[data-onclick="switchTab(\'tracking\')"]');
        const nav = document.querySelector('.nav-tabs');
        return !!b && !b.hidden && !(nav && nav.hidden);
      });
      check(g === gorunur, `${rol}: Rezervasyon Takibi ${gorunur ? 'görünür' : 'gizli'}`, g);
      if (gorunur) {
        await page.evaluate(kur);
        await page.evaluate(() => switchTab('tracking'));
        await page.waitForSelector('#bookingOpsRoot [data-rt-row="bk-2"]');
        await page.waitForTimeout(200);
        const acts = await page.evaluate(() => Array.from(new Set(Array.from(document.querySelectorAll('#bookingOpsRoot [data-rt-row] [data-rt-act]')).map(b => b.getAttribute('data-rt-act')))).sort().join());
        check(acts === beklenen, `${rol}: tek dokunuş düğmeleri yetkiye göre (${beklenen || 'hiçbiri'})`, acts);
        const ayar = await page.evaluate(() => /Takip ayarları/.test(document.getElementById('bookingOpsRoot').innerText));
        check(!ayar, `${rol}: takip ayarları görünmez (yalnız yönetim)`, ayar);
      }
      await page.close();
    }
    check(yazmalar.length === 0, 'Tablolara doğrudan yazma isteği gitmedi (yazma yalnız sürüm denetimli RPC)', yazmalar);
  } finally {
    await browser.close();
    server.close();
    console.log(`\nbooking_ops_browser_test: ${pass} geçti, ${fail} kaldı`);
    if (fail) process.exitCode = 1;
  }
})();
