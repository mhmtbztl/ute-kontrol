/**
 * FIRSATLAR (kullanici 17.12.2026): "tek gece biraz eksik kaliyor, ara bosluklari
 * 2 geceye mi cikartsak; firsatlar ekrani olsa o tarihlerde firsatlar olustursak".
 *  - Bos gece kurali varsayilani en cok 3 gece (2'den).
 *  - Firsat = iki rezervasyon arasi bosluk (GAP) + onumuzdeki 14 gunde bos gece (LAST_MINUTE).
 *  - Fiyat takvimin onerisi; normal fiyat ayni takvimin bos gece / son dakika indirimi olmadan.
 *  - Takvime yazma yalniz yonetim + satis yazma; ChatGPT istemi uydurma yapmaz.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let passed = 0, failed = 0;
const check = (condition, name, detail) => condition
  ? (passed++, console.log(`[PASS] ${name}`))
  : (failed++, console.error(`[FAIL] ${name}\n       ${detail === undefined ? '' : detail}`));
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n?/g, '\n');

function sahteDom() {
  const els = new Map();
  const el = id => {
    if (!els.has(id)) els.set(id, {
      id, value: '', hidden: false, innerHTML: '', innerText: '', textContent: '', style: {}, dataset: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      setAttribute() {}, getAttribute: () => null, removeAttribute() {}, addEventListener() {}, appendChild(c) { return c; }, remove() {},
      querySelector: () => null, querySelectorAll: () => [], focus() {}, scrollIntoView() {}
    });
    return els.get(id);
  };
  global.window = undefined;
  global.document = { getElementById: el, querySelectorAll: () => [], querySelector: () => null, documentElement: null, addEventListener() {}, createElement: () => el('x' + Math.random()), body: { classList: { add() {}, remove() {} } } };
  return el;
}

const TENANT = '00000000-0000-4000-8000-0000000000f1';
const PROP = '00000000-0000-4000-8000-0000000000a1';
const gunEkle = (gun, n) => { const d = new Date(gun + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

try {
  const src = read('core/suggested_price_engine.js');
  check(/gapNight: \{ enabled: true, pct: -15, maxGap: 3 \}/.test(src), 'O1. Bos gece kurali varsayilani en cok 3 gece (kullanici 17.12.2026)', src.match(/gapNight: \{[^}]*\}/)?.[0]);

  const dom = sahteDom();
  const App = require('../app.js');
  const bugun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const r = (ad, g, c) => ({ id: 'r-' + ad, villa: 'DENE', propertyId: PROP, guest: ad, checkIn: gunEkle(bugun, g), checkOut: gunEkle(bugun, c), gross: 1000, pax: 2, status: 'CONFIRMED' });
  const kur = (rol, villa = {}) => {
    App.setActiveTenant({ id: TENANT, role: rol });
    App.setAppData({
      villas: { DENE: { id: PROP, name: 'Deneme Evi', capacity: 6, basePrice: 10000, isActive: true, locationText: 'Kaş', amenities: ['Özel havuz'], ...villa } },
      // Bos: 0-9 (son dakika, 14 gun icinde), 14 (1 gece arasi), 20-22 (3 gece arasi), 28+ (bosluk degil)
      bookings: [r('A', 10, 14), r('B', 15, 20), r('C', 23, 28)],
      expenses: [], cleaningTasks: [], leads: [], tenantSettings: {}, propertyPricingRules: []
    });
  };

  kur('owner');
  const firsatlar = App.detectSalesOpportunities();
  const ozet = firsatlar.map(o => `${o.kind}:${o.checkIn}:${o.nights}`);
  const gap1 = firsatlar.find(o => o.kind === 'GAP' && o.checkIn === gunEkle(bugun, 14));
  const gap3 = firsatlar.find(o => o.kind === 'GAP' && o.checkIn === gunEkle(bugun, 20));
  const son = firsatlar.find(o => o.kind === 'LAST_MINUTE');
  check(gap1 && gap1.nights === 1 && gap3 && gap3.nights === 3 && gap3.checkOut === gunEkle(bugun, 23),
    'O2. Iki rezervasyon arasi 1 ve 3 gecelik bosluk firsattir', JSON.stringify(ozet));
  check(son && son.checkIn === bugun && son.nights === 10 && firsatlar.filter(o => o.kind === 'LAST_MINUTE').length === 1,
    'O3. Onumuzdeki 14 gunde bos kalan ardisik geceler tek son dakika firsati', JSON.stringify(ozet));
  check(!firsatlar.some(o => o.checkIn >= gunEkle(bugun, 28)), 'O4. 14 gunden sonraki ve bosluk olmayan acik geceler firsat sayilmaz', JSON.stringify(ozet));
  check(App.detectGapNights().length === 2 && App.detectGapNights().every(o => o.kind === 'GAP'),
    'O5. Bugun / bildirim / ekip gorevi yalniz iki rezervasyon arasi bosluklari okur', JSON.stringify(App.detectGapNights().map(o => o.checkIn)));

  const takvim = App.computePricingCalendar({ key: 'DENE', property: App.getAppData().villas.DENE }, bugun);
  const fiyat = new Map(takvim.suggestions.days.map(d => [d.date, d.price]));
  const toplam = (ilk, n) => Array.from({ length: n }, (_, i) => fiyat.get(gunEkle(ilk, i))).reduce((a, b) => a + b, 0);
  check(son.discountPrice === toplam(bugun, 10) && gap3.discountPrice === toplam(gap3.checkIn, 3),
    'O6. Firsat fiyati takvimin o gecelere onerdigi fiyatlarin toplamidir', JSON.stringify({ son: son.discountPrice, gap3: gap3.discountPrice }));
  check(son.regularPrice > son.discountPrice && son.discountPct === Math.round((1 - son.discountPrice / son.regularPrice) * 100),
    'O7. Normal fiyat son dakika indirimi olmadan; indirim orani ondan', JSON.stringify(son));
  const eylem = App.resolveGapDiscountAction(son.entity, firsatlar, App.getAppData().villas);
  check(eylem && eylem.startDate === bugun && eylem.endDate === gunEkle(bugun, 9) && eylem.rate === Math.round(son.discountPrice / 10 * 100) / 100,
    'O8. "Fiyati takvime yaz" son dakika firsatini da cozer (ayni onay, ayni defter)', JSON.stringify(eylem));

  // Sayfa: rol sinirlari
  App.renderOpportunitiesTab();
  const sahip = dom('opportunitiesBody').innerHTML;
  check(/applyOpportunityPrice\(/.test(sahip) && /openOpportunityCampaign\(/.test(sahip) && /Deneme Evi/.test(sahip) && /3 gece · İki rezervasyon arası/.test(sahip) && /Son dakika/.test(sahip),
    'O9. Sahip: mulk gruplu satirlar, takvime yaz ve ChatGPT dugmesi', sahip.slice(0, 600));
  check(/goTo\('pricing:rules'\)/.test(sahip) && /3 fırsat/.test(sahip), 'O10. Ozet ve kurallara tek tik baglanti', sahip.slice(0, 400));
  kur('sales');
  App.renderOpportunitiesTab();
  const satis = dom('opportunitiesBody').innerHTML;
  check(!/applyOpportunityPrice\(/.test(satis) && /openOpportunityCampaign\(/.test(satis) && !/pricing:rules/.test(satis),
    'O11. Satis rolu fiyati takvime yazamaz (fiyat defteri yonetimde), kampanya yazdirabilir', satis.slice(0, 300));
  kur('staff');
  App.renderOpportunitiesTab();
  check(/satış verisini okuyabilen/.test(dom('opportunitiesBody').innerHTML) && !/Deneme Evi/.test(dom('opportunitiesBody').innerHTML),
    'O12. Personel firsatlari gormez', dom('opportunitiesBody').innerHTML);

  // Baz fiyat yoksa fiyat uydurulmaz
  kur('owner', { basePrice: null });
  App.renderOpportunitiesTab();
  const fiyatsiz = dom('opportunitiesBody').innerHTML;
  check(App.detectSalesOpportunities().every(o => o.discountPrice === null && o.regularPrice === null) && /Baz fiyat girilmemiş/.test(fiyatsiz) && !/applyOpportunityPrice\(/.test(fiyatsiz),
    'O13. Baz fiyat yokken fiyat "—", takvime yaz dugmesi yok', fiyatsiz.slice(0, 300));

  // ChatGPT kampanya istemi
  kur('owner');
  global.ChatGptPromptEngine = require('./chatgpt_prompt_engine');
  global.requestAnimationFrame = fn => fn();
  const g = App.detectSalesOpportunities().find(o => o.kind === 'GAP' && o.nights === 3);
  const acildi = App.openOpportunityCampaign(g.entity);
  const istem = dom('chatGptQuestionPrompt').value;
  check(acildi === true && /# Lexbnb · Fırsat kampanyası/.test(istem) && /Mülk: Deneme Evi/.test(istem) && /Olanaklar \(yalnız bunlar\): Özel havuz/.test(istem)
    && istem.includes('(3 gece)') && /Hediye/.test(istem) && !/Ayşe|0555/.test(istem),
    'O14. Kampanya istemi mulk, tarih, gece ve fiyati tasir; uydurma yasagi', istem);
  check(istem.includes(g.discountPrice.toLocaleString('tr-TR') + ' ₺'), 'O15. Istemdeki fiyat firsat fiyatinin aynisi', istem.match(/Fırsat fiyatı[^\n]*/)?.[0]);
  check(App.openOpportunityCampaign('gap-1999-01-01-YOK') === false, 'O16. Kaybolan firsat istem uretmez');

  // Kablolar
  const app = read('app.js'), index = read('index.html');
  check(/id="tab-opportunities"/.test(index) && (index.match(/switchTab\('opportunities'\)/g) || []).length === 3,
    'O17. Misafirler ve Satis uc alt gorunum: Talepler · Misafirler · Firsatlar', (index.match(/switchTab\('opportunities'\)/g) || []).length);
  check(/opportunities: 'leads'/.test(app) && /'tab-opportunities': \['renderOpportunitiesTab'\]/.test(app),
    'O18. Menu Satis kalemini secili gosterir; sekme ciziciye bagli');
  check(/GAP_NIGHT: \{[^}]*target: 'opportunities'/.test(read('core/team_tasks.js')) && /deep_link: 'opportunities'/.test(read('core/notification_feed.js')),
    'O19. Bugun gorevi ve bildirim Firsatlar sayfasini acar');
} catch (error) {
  failed++;
  console.error('[FAIL] beklenmeyen hata\n       ' + (error.stack || error.message));
} finally {
  console.log(`\nTEST SUMMARY: ${passed} / ${passed + failed} TESTS PASSED (${failed} FAILED)`);
  if (failed) process.exit(1);
}
