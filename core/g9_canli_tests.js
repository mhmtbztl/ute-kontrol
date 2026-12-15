// Gorev 9 canli kullanici incelemesi (25-26.10.2026) bulgulari agi.
//
// L-304: gider aktarimi yalniz dosya icinde kopya ariyordu; defterdeki
//   giderle ayni satir (duzeltilip yeniden yuklenen dosya, disa aktarilip
//   geri verilen defter) "eklenecek" gorunuyor ve gideri ikiliyordu.
// L-268: rezervasyonun mulku degistirilince "kaydedildi" deniyor ama eski
//   mulkte kaliyordu; cakisma kontrolu de eski mulke bakiyordu.
// L-269: gider formunda cift tiklama iki gider yaziyordu.
// L-270: WhatsApp "Sicak Lead" tarih, kisi ve tutari talebe yazmiyor (yalniz
//   not), sondaki imza adini gormuyor, telefonu bosluklu sakliyordu.
// L-305: rezervasyon aktarim onizlemesi kisi sayisi eksikligini ve mulk
//   takvimindeki cakismayi gormuyor, yazma ham Postgres hatasiyla dusuyordu.
// L-302: rezervasyon, gider ve temizlik aramalari toLowerCase kullaniyor; SEYİR/ÇİFT
//   gibi Turkce buyuk harfli kayitlar kucuk harfle bulunmuyordu.
// L-308: iki ayri bos gece tanimi; Bugun firsati ve misafire giden metin 1-4 gece,
//   sabit %20 ile takvimle (en cok 2 gece, ozel gun, taban) celisiyordu.
// L-272: kanal eklenince "Cannot read properties of null (reading 'reset')";
//   await sonrasi olayin currentTarget'i bosaliyordu.
// L-273: kisi sayisi pax'ta, ama phase10'un guest_count/adults sutunlari varsayilan
//   2 kaliyor ve misafir mesaj motoru once guest_count'u okuyordu.
// L-274: iptal edilen kaporali rezervasyonun detayi "Tahsil edilecek 20.000 · Kalan
//   15.000" diyordu; iade/mahsup soylenmiyordu.
// L-275: kanal ekonomisinde Dogrudan adedi 0; toplu aktarim ozetleri donem
//   suzulmeden tum gecmisten sayilip adetten dusuluyordu.
// L-276: gelecek tarihli satisa kapatan bakim bugun "Acik ariza mulku satisa
//   kapatiyor" diye kritik eylemde ve bildirimde gorunuyordu.
// L-278: uygulama ici rezervasyon sablonu degistirilmeden yuklenince Gider Defteri
//   saniliyordu (yalniz baslikli Excel'de basliklar okunmuyordu).
// L-279: talep neden secilmeden Kaybedildi kaydediliyor, DB'ye lost_reason "-"
//   (kanbandan "Diger") yaziliyordu.
// L-280: Bugun kartlari giris/cikis yapildiktan sonra da "Giris 1" diyordu; giris
//   gunu "Cikis Yapti" uyarisiz kabul ediliyor, temizlik eski cikis gununde kaliyordu.
// L-281: "Arsivle" cozulmus onarimi IPTAL yapiyordu; genel gorev iptali onay sormuyor,
//   iptal edilen gorev arayuzde hic gorunmuyordu.
// L-282: kapatilan talep kaynaginin adi gecmis talep satirinda kayboluyordu
//   (yalniz etkin kaynaklar yukleniyordu).
// L-283: dolu formda tarayici geri tusu veriyi uyarisiz siliyordu (beforeunload yok).
// L-284: rezervasyon listesi ozeti iptal kayitlari rezervasyon sayiyordu.
// L-292: bilinmeyen deger 0 yaziliyordu (teklif, ariza maliyeti) ve "−0 ₺" gosteriliyordu.
// L-298: odemeli rezervasyon silinirken once "emin misiniz?" soruluyor, sonra reddediliyordu.
// L-296: rezervasyon detay paneli silmeden sonra ve sekme degisince acik kaliyordu.
// L-297: sifirlama menusu admin rolune de gorunuyordu (yalniz owner calistirabilir).
// L-303: misafir aramasi "0555 000 00 02" / "+90 555 000 00 02" bicimli telefonu bulmuyordu.
// L-306: ice aktarma onizlemesi tutarlari kurussuz yuvarliyordu (101,50 -> "102").
// L-307: ayni adrese ikinci davet rolu sessizce degistiriyor, mesaj yine "Davet e-postasi
//   gonderildi" diyordu.
// L-309: fiyat kurali -%100'e kadar kabul ediliyor; tabansiz mulkte oneri 0'a iniyordu.
// L-310: yillik hedef karti tek ayin hedefini yilin tum cirosuyla oranliyordu (%1315).
// L-299: Finans'ta "Hedefin %70 altinda" yesil; "Kapsama: %60" anlasilmiyor; huni
//   snapshot'i gelecek gunleri kapsayan donemi kabul ediyordu.
// L-291: ice aktarma: gecmis yenilenmiyor, geri alma sonucu ve donem donusu yok, kayitlari
//   silinmis parti "geri alinamaz" diyor, gelecek tarihli aktarilan rezervasyona temizlik acilmiyordu.
// L-293: "+1 yalniz fiyat sorusu" sayaci 0 iken Geri al "Girilen degerlerden biri gecersiz" diyordu.
// L-294: ariza duzenleme penceresindeki "Sorumlu" alani atanan ustayi gostermiyordu.
// L-295: tamamlanan genel gorevde completed_at bos kaliyordu.
// L-289: Yazdir/PDF sonrasi about:blank sekmesi acik kaliyordu.
// L-290: "WhatsApp'ta ac" sablon secilmezse sessiz kaliyor; talep duzenlemede kisi sayisi alani yoktu.
// L-312: pencereler klavyeyle kullanilamiyordu: acilista odak iceri gecmiyor, odak tuzagi
//   yok, Esc kapatmiyordu.
// L-311: bildirim akisi giris/cikis ve geciken genel gorev icin bildirim uretmiyor, saati
//   gecmis takibi "bugun" (INFO) yaziyordu.
// L-286: raporlarda, kartlarda ve hatalarda ham kod / Ingilizce gorunumler.
// L-285: ChatGPT metinleri cilizdi: rapordan Ingilizce anahtarli 3 sayi, ham ondalik;
//   "Testi ChatGPT'ye sor" huni verisi tasimiyordu.
// L-287: kaynak ekle, genel gorev basligi, ariza maliyeti ve basari mesajlari ham tarayici
//   prompt/confirm/alert kutusuyla geliyordu.
// L-288: mobilde kucuk dokunma hedefleri ve secici, 22 px renk kutucugu, alttaki karti ortulen
//   hizli rezervasyon dugmesi, seritte gorunmeyen aktif sekme, ipucusuz rehber sekmeleri.
// L-301 (M89): "Baglantisiz rez." karti tiklanmiyordu; panel yalniz kucuk dugmeyle aciliyordu.
// L-271: misafir profili arayuzden silinemiyordu (KVKK silme hakki); kullanici karari
//   26.10.2026: silme her seyi temizler (phase105 erase_guest_personal_data).
// L-277: sablonda tur secilemiyor (hep TRANSACTIONAL), pazarlama izin kapisi hic calismiyor,
//   misafir rehberinde pazarlama eylemi yok, yeni sablon esitlemeden once gorunmuyordu.
// L-300 urun karari: 0 TL ve kapasite asimi onayla; komisyon <= %50; Rezervasyonlar ust secimle ayni
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
let passed = 0;
let failed = 0;
function check(cond, name, detail) {
  if (cond) { passed++; console.log(`[PASS] ${name}`); }
  else { failed++; console.error(`[FAIL] ${name}${detail ? ' — ' + detail : ''}`); }
}

function functionBody(src, signature) {
  const start = src.indexOf(signature);
  if (start < 0) return '';
  const open = src.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  return '';
}

const TENANT = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PROP_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const PROP_B = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';

function sahteDom(degerler = {}) {
  const elemanlar = new Map();
  const eleman = id => ({
    id, value: Object.prototype.hasOwnProperty.call(degerler, id) ? degerler[id] : '',
    checked: false, disabled: false,
    innerHTML: '', innerText: '', textContent: '', style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {}, getAttribute: () => null, removeAttribute() {}, addEventListener() {}, removeEventListener() {},
    appendChild(c) { return c; }, removeChild(c) { return c; }, remove() {}, reset() {},
    options: [], children: [], closest: () => null,
    querySelector: () => null, querySelectorAll: () => [], focus() {}, blur() {}, scrollIntoView() {}
  });
  global.document = {
    getElementById(id) { if (!elemanlar.has(id)) elemanlar.set(id, eleman(id)); return elemanlar.get(id); },
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {},
    createElement: () => eleman(''), createElementNS: () => eleman(''), createDocumentFragment: () => eleman(''),
    createTextNode: x => ({ textContent: x }), body: eleman('body'), documentElement: eleman('html')
  };
  global.__uyarilar = [];
  global.alert = msg => { global.__sonUyari = msg; global.__uyarilar.push(msg); };
  global.confirm = () => true;
  global.requestAnimationFrame = fn => { fn(); return 1; };
  global.getComputedStyle = () => ({ getPropertyValue: () => '' });
  global.localStorage = global.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };
  global.window = global.window || {};
  global.window.showToast = () => {};
  return global.document;
}

function kaydedenIstemci(secimler = {}) {
  const yazmalar = [];
  const client = {
    yazmalar,
    rpc: async (ad, arg) => { yazmalar.push({ tablo: 'rpc:' + ad, islem: 'rpc', yuk: arg, filtre: [] }); return { data: secimler.rpc ? secimler.rpc(ad, arg) : [], error: null }; },
    from(tablo) {
      const k = { tablo, islem: 'select', yuk: null, filtre: [] };
      const cevap = () => {
        if (secimler.cevap) { const c = secimler.cevap(k); if (c) return c; }
        if (k.islem === 'insert' || k.islem === 'update' || k.islem === 'upsert') {
          const y = Array.isArray(k.yuk) ? k.yuk[0] : k.yuk;
          return { data: { id: 'eeeeeeee-eeee-4eee-8eee-' + String(yazmalar.length).padStart(12, '0'), ...y }, error: null };
        }
        return { data: k.islem === 'select' ? [] : null, error: null };
      };
      const q = {
        insert(y) { k.islem = 'insert'; k.yuk = y; yazmalar.push(k); return q; },
        update(y) { k.islem = 'update'; k.yuk = y; yazmalar.push(k); return q; },
        upsert(y) { k.islem = 'upsert'; k.yuk = y; yazmalar.push(k); return q; },
        delete() { k.islem = 'delete'; yazmalar.push(k); return q; },
        select() { return q; }, eq(c, v) { k.filtre.push([c, v]); return q; }, in() { return q; },
        is() { return q; }, gte() { return q; }, lte() { return q; }, lt() { return q; }, gt() { return q; },
        or() { return q; }, not() { return q; }, order() { return q; }, limit() { return q; }, range() { return q; },
        neq() { return q; }, ilike() { return q; }, like() { return q; }, contains() { return q; }, filter() { return q; }, match() { return q; },
        async single() { return cevap(); },
        async maybeSingle() { return cevap(); },
        then(res, rej) { return Promise.resolve(cevap()).then(res, rej); }
      };
      return q;
    }
  };
  return client;
}

function kur(App, veri = {}, rol = 'owner', secimler) {
  App.setActiveTenant({ id: TENANT, role: rol });
  const ist = kaydedenIstemci(secimler);
  App.setSupabaseClient(ist);
  App.setAppData({
    villas: {
      DENE: { id: PROP_A, name: 'Deneme Evi', capacity: 6 },
      SEYIR: { id: PROP_B, name: 'SEYİR', capacity: 8 }
    },
    bookings: [], expenses: [], cleaningTasks: [], leads: [], operationalPeople: [], salesMembers: [],
    bookingPayments: [], bookingPaymentBalances: [], maintenanceTickets: [], maintenance: [], operationalTasks: [],
    ...veri
  });
  return ist;
}

// ---------------------------------------------------------------------------
// L-304 gider aktarimi defterdeki kayitlara karsi kopya denetler
// ---------------------------------------------------------------------------
async function L304() {
  const E = require('./finance_import_engine.js');
  const harita = { date: 'Tarih', category: 'Kategori', amount: 'Tutar', description: 'Açıklama', property: 'Villa' };
  const satirlar = [
    { Tarih: '01.10.2026', Kategori: 'Elektrik', Tutar: '1.234,56', Açıklama: 'Ekim faturası', Villa: 'Deneme Evi' },
    { Tarih: '02.10.2026', Kategori: 'Bakım', Tutar: '500', Açıklama: 'Musluk', Villa: '' },
    { Tarih: '03.10.2026', Kategori: 'Bakım', Tutar: '750', Açıklama: 'Yeni kalem', Villa: '' }
  ];
  const props = [{ id: PROP_A, slug: 'DENE', key: 'DENE', name: 'Deneme Evi' }];
  const defter = [
    { date: '2026-10-01', category: 'Fatura', amount: 1234.56, description: 'EKİM FATURASI', propertyId: PROP_A, villa: 'DENE' },
    { date: '2026-10-02', category: 'Bakım', amount: 500, description: 'Musluk', propertyId: null, villa: 'ALL' }
  ];
  const r = E.validateExpenseRows(satirlar, harita, { properties: props, existingExpenses: defter });
  check(r.duplicateCount === 2 && r.existingDuplicateCount === 2,
    'L-304a Defterde duran iki gider mukerrer sayilir', JSON.stringify({ d: r.duplicateCount, e: r.existingDuplicateCount }));
  const yeni = r.validatedRows.filter(v => !v.isPotentialDuplicate).map(v => v.description);
  check(yeni.length === 1 && yeni[0] === 'Yeni kalem', 'L-304b Yalniz yeni satir eklenecek kalir', JSON.stringify(yeni));
  // Ayni gun, ayni tutar ama farkli aciklama ya da mulk: ayri gider, mukerrer degil.
  const r2 = E.validateExpenseRows([
    { Tarih: '02.10.2026', Kategori: 'Bakım', Tutar: '500', Açıklama: 'Musluk', Villa: 'Deneme Evi' },
    { Tarih: '02.10.2026', Kategori: 'Bakım', Tutar: '500', Açıklama: 'Kapı kolu', Villa: '' }
  ], harita, { properties: props, existingExpenses: defter });
  check(r2.duplicateCount === 0, 'L-304c Farkli mulk ya da aciklama mukerrer sayilmaz', String(r2.duplicateCount));

  // Uygulama defteri motora verir: disa aktarilip geri verilen gider defteri.
  sahteDom();
  const App = require('../app.js');
  kur(App, { expenses: defter.map((e, i) => ({ id: 'x' + i, ...e })) });
  App.parseSourceWithMode({ fileName: 'gider.csv', headers: Object.keys(satirlar[0]), rows: satirlar, sheetNames: [] }, 'EXPENSES');
  const p = App.getPendingImportData();
  const sonuc = p && p.result;
  check(sonuc && sonuc.existingDuplicateCount === 2,
    'L-304d Onizleme defterdeki giderleri mukerrer gosterir', JSON.stringify(sonuc && { d: sonuc.duplicateCount, e: sonuc.existingDuplicateCount }));
}

// ---------------------------------------------------------------------------
// L-268 rezervasyonun mulku degisir; cakisma yeni mulke gore denetlenir
// ---------------------------------------------------------------------------
const BOOK_1 = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
const BOOK_2 = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2';
function rezervasyonSatiri(arg) {
  return {
    id: arg.p_booking_id, tenant_id: TENANT, property_id: arg.p_property_id, guest_name: arg.p_guest_name,
    guest_phone: arg.p_guest_phone, channel: arg.p_channel, check_in: arg.p_check_in, check_out: arg.p_check_out,
    pax: arg.p_pax, gross_amount: arg.p_gross_amount, ota_commission: arg.p_ota_commission,
    cleaning_fee: arg.p_cleaning_fee, discount: arg.p_discount, net_room_revenue: arg.p_net_room_revenue,
    status: arg.p_status, notes: arg.p_notes
  };
}
async function L268() {
  sahteDom();
  const App = require('../app.js');
  const mevcut = { id: BOOK_1, dbId: BOOK_1, propertyId: PROP_A, villa: 'DENE', guest: 'TEST Taşıma', checkIn: '2026-11-10', checkOut: '2026-11-12', gross: 20000, pax: 2, channel: 'Direct', status: 'CONFIRMED' };
  const girdi = { villa: 'SEYIR', guest: 'TEST Taşıma', phone: '', checkIn: '2026-11-10', checkOut: '2026-11-12', channel: 'Direct', gross: 20000, otaComm: 0, cleanFee: 0, cleanCost: null, net: 20000, pax: 2, status: 'CONFIRMED' };
  const ist = kur(App, { bookings: [{ ...mevcut }] }, 'owner', { rpc: (ad, arg) => (ad === 'update_booking_atomic' ? rezervasyonSatiri(arg) : []) });
  let sonuc = null, hata = null;
  try { sonuc = await App.updateBooking(BOOK_1, { ...girdi }); } catch (e) { hata = e; }
  const cagri = ist.yazmalar.find(k => k.tablo === 'rpc:update_booking_atomic');
  check(cagri && cagri.yuk.p_property_id === PROP_B, 'L-268a Mulk degisikligi sunucuya yeni mulkle gider', JSON.stringify(cagri && cagri.yuk.p_property_id) + (hata ? ' ' + hata.message : ''));
  check(sonuc && sonuc.propertyId === PROP_B, 'L-268b Bellekteki kayit yeni mulke tasinir', JSON.stringify(sonuc && sonuc.propertyId));
  // Planli temizlik gorevi de yeni mulke tasinir.
  const ist1b = kur(App, { bookings: [{ ...sonuc }], cleaningTasks: [{ id: 'eeeeeeee-eeee-4eee-8eee-000000000001', dbId: 'eeeeeeee-eeee-4eee-8eee-000000000001', bookingId: BOOK_1, villa: 'DENE', propertyId: PROP_A, date: '2026-11-12', status: 'PLANNED', amount: 1500, paid: false }] });
  await App.syncBookingCleaningTaskToCloud(sonuc, null);
  const tYaz = ist1b.yazmalar.find(k => k.tablo === 'cleaning_tasks' && k.islem !== 'select');
  const tYuk = tYaz && (Array.isArray(tYaz.yuk) ? tYaz.yuk[0] : tYaz.yuk);
  check(tYuk && tYuk.property_id === PROP_B, 'L-268e Temizlik gorevi yeni mulke tasinir', JSON.stringify(tYuk));

  // Yeni mulkte ayni gecelerde rezervasyon varsa tasima reddedilir, sunucuya gidilmez.
  const engel = { id: BOOK_2, dbId: BOOK_2, propertyId: PROP_B, villa: 'SEYIR', guest: 'TEST Engel', checkIn: '2026-11-11', checkOut: '2026-11-13', gross: 10000, pax: 2, status: 'CONFIRMED' };
  const ist2 = kur(App, { bookings: [{ ...mevcut }, engel] }, 'owner', { rpc: (ad, arg) => (ad === 'update_booking_atomic' ? rezervasyonSatiri(arg) : []) });
  hata = null;
  try { await App.updateBooking(BOOK_1, { ...girdi }); } catch (e) { hata = e; }
  check(hata && /çakışıyor/.test(hata.message) && !ist2.yazmalar.some(k => k.tablo === 'rpc:update_booking_atomic'),
    'L-268c Cakisma yeni mulke gore denetlenir', hata ? hata.message : 'hata yok');
  // Mulk alani gonderilmezse kayit kendi mulkunde kalir.
  const ist3 = kur(App, { bookings: [{ ...mevcut }] }, 'owner', { rpc: (ad, arg) => (ad === 'update_booking_atomic' ? rezervasyonSatiri(arg) : []) });
  const { villa, ...mulksuz } = girdi;
  await App.updateBooking(BOOK_1, mulksuz);
  const c3 = ist3.yazmalar.find(k => k.tablo === 'rpc:update_booking_atomic');
  check(c3 && c3.yuk.p_property_id === PROP_A, 'L-268d Mulk gonderilmeyen guncelleme mevcut mulku korur');
}

// ---------------------------------------------------------------------------
// L-269 gider formunda cift tiklama tek gider yazar
// ---------------------------------------------------------------------------
async function L269() {
  const App = require('../app.js');
  const deger = { expType: 'OPEX', expCategory: 'Bakım', expVilla: 'ALL', expDate: '2026-10-20', expAmount: '100', expDesc: 'TEST çift tıklama', expRecurFreq: 'NONE' };
  sahteDom(deger);
  const ist = kur(App, {});
  const dugme = { disabled: false, innerText: 'Kaydet' };
  const olay = { preventDefault() {}, target: { querySelector: () => dugme } };
  await Promise.all([App.saveExpense(olay), App.saveExpense(olay)]);
  const yazma = ist.yazmalar.filter(k => k.tablo === 'expenses' && k.islem === 'insert');
  check(yazma.length === 1, 'L-269a Ayni anda iki kaydet tek gider yazar', String(yazma.length) + ' ' + (global.__sonUyari || ''));
  check(dugme.disabled === false, 'L-269b Kayit bitince dugme yeniden etkin');
  // Kayit bittikten sonra yeni bir kaydet yine calisir.
  sahteDom(deger);
  await App.saveExpense(olay);
  check(ist.yazmalar.filter(k => k.tablo === 'expenses' && k.islem === 'insert').length === 2, 'L-269c Sonraki kayit engellenmez');
}

// ---------------------------------------------------------------------------
// L-270 WhatsApp sicak talep alanlari
// ---------------------------------------------------------------------------
const LEAD_1 = 'ffffffff-ffff-4fff-8fff-fffffffffff1';
async function L270() {
  sahteDom();
  const App = require('../app.js');
  const villas = { DENE: { id: PROP_A, name: 'Deneme Evi' } };
  const p = App.parseWhatsAppMessageText('Merhaba, 15-18 Ağustos 2027 için 4 kişi villa fiyatı nedir? 0555 111 22 33 Ayşe', villas, '2026-10-25');
  check(p.guest === 'Ayşe', 'L-270a Mesajin sonundaki imza adi algilanir', JSON.stringify(p.guest));
  check(p.pax === 4 && p.checkIn === '2027-08-15' && p.checkOut === '2027-08-18', 'L-270b Tarih ve kisi ayristirilir', JSON.stringify(p));
  const p2 = App.parseWhatsAppMessageText('Merhaba, 15-18 Ağustos 2027 için 4 kişi fiyat nedir? Teşekkürler', villas, '2026-10-25');
  check(!p2.guest, 'L-270c Kapanis sozcugu ad sanilmaz', JSON.stringify(p2.guest));
  const p3 = App.parseWhatsAppMessageText('Merhaba, 15-18 Ağustos 2027 için 4 kişi fiyat nedir?\nAyşe Yılmaz', villas, '2026-10-25');
  check(p3.guest === 'Ayşe Yılmaz', 'L-270d Son satirdaki ad soyad algilanir', JSON.stringify(p3.guest));

  sahteDom({ waParsedGuest: 'Ayşe', waParsedVilla: 'DENE', waParsedAmount: '25000', waParsedPhone: '0555 111 22 33',
    waParsedSource: 'src-1', waParsedNotes: 'WhatsApp mesajından aktarıldı', waParsedCheckIn: '2027-08-15', waParsedCheckOut: '2027-08-18', waParsedPax: '4' });
  const ist = kur(App, {}, 'owner', { rpc: ad => (ad === 'quick_capture_lead' ? { success: true, lead_id: LEAD_1, created: true } : []) });
  await App.saveWaAsLead();
  const cagri = ist.yazmalar.find(k => k.tablo === 'rpc:quick_capture_lead');
  const a = cagri && cagri.yuk;
  check(a && a.p_check_in === '2027-08-15' && a.p_check_out === '2027-08-18' && a.p_pax === 4,
    'L-270e Tarih ve kisi talebin alanlarina yazilir', JSON.stringify(a) + ' ' + (global.__sonUyari || ''));
  check(a && a.p_phone === '05551112233', 'L-270f Telefon bosluksuz saklanir', JSON.stringify(a && a.p_phone));
  const teklif = ist.yazmalar.find(k => k.tablo === 'leads' && k.islem === 'update');
  check(teklif && teklif.yuk.quote_amount === 25000 && teklif.filtre.some(([c, v]) => c === 'id' && v === LEAD_1),
    'L-270g Tutar talebin teklif alanina yazilir', JSON.stringify(teklif));
  check(a && !/Teklif/.test(a.p_note || ''), 'L-270h Teklif alana yazildiysa nota tekrar yazilmaz', JSON.stringify(a && a.p_note));
  // Mevcut acik talebe eklenen mesaj, talebin kendi teklifini ezmez.
  sahteDom({ waParsedGuest: 'Ayşe', waParsedVilla: 'DENE', waParsedAmount: '30000', waParsedPhone: '05551112233',
    waParsedSource: 'src-1', waParsedNotes: '', waParsedCheckIn: '', waParsedCheckOut: '', waParsedPax: '' });
  const ist2 = kur(App, { leads: [{ id: LEAD_1, dbId: LEAD_1, guestName: 'Ayşe', phone: '05551112233', quote: 25000, quoteAmount: 25000, status: 'QUOTE_SENT' }] }, 'owner',
    { rpc: ad => (ad === 'quick_capture_lead' ? { success: true, lead_id: LEAD_1, created: false } : []) });
  await App.saveWaAsLead();
  const a2 = (ist2.yazmalar.find(k => k.tablo === 'rpc:quick_capture_lead') || {}).yuk;
  check(!ist2.yazmalar.some(k => k.tablo === 'leads' && k.islem === 'update') && a2 && /30.000/.test(a2.p_note || ''),
    'L-270i Mevcut talebin teklifi ezilmez, yeni tutar nota duser', JSON.stringify(a2 && a2.p_note));
}

// ---------------------------------------------------------------------------
// L-305 rezervasyon aktarim onizlemesi kisi sayisini ve takvim cakismasini gorur
// ---------------------------------------------------------------------------
async function L305() {
  const E = require('./finance_import_engine.js');
  const props = [{ id: PROP_A, slug: 'DENE', key: 'DENE', name: 'Deneme Evi' }];
  const harita = { property: 'Villa', guest: 'Misafir Adı', checkIn: 'Giriş', checkOut: 'Çıkış', gross: 'Brüt', pax: 'Kişi Sayısı', status: 'Durum' };
  const { pax: _p, ...paxsiz } = harita;
  const satir = (g, c, ad, ek = {}) => ({ Villa: 'Deneme Evi', 'Misafir Adı': ad, Giriş: g, Çıkış: c, Brüt: '9000', 'Kişi Sayısı': '2', Durum: '', ...ek });
  const r1 = E.validateBookingRows([satir('2026-12-10', '2026-12-12', 'TEST Paxsız')], paxsiz, { properties: props });
  check(r1.validCount === 0 && r1.errors.length === 1 && /Kişi sayısı/.test(r1.errors[0].errors.join(' ')),
    'L-305a Kisi sayisi olmayan satir onizlemede reddedilir (varsayilmaz)', JSON.stringify(r1.errors));
  const mevcut = [{ propertyId: PROP_A, villa: 'DENE', guest: 'TEST Mevcut', checkIn: '2026-12-02', checkOut: '2026-12-04', gross: 18000, pax: 2, status: 'CONFIRMED' }];
  const r2 = E.validateBookingRows([
    satir('2026-12-03', '2026-12-05', 'TEST Çakışan'),
    satir('2026-12-03', '2026-12-05', 'TEST İptal', { Durum: 'CANCELLED' }),
    satir('2026-12-01', '2026-12-02', 'TEST Bitişik')
  ], harita, { properties: props, existingBookings: mevcut });
  const cak = r2.validatedRows.find(v => v.guest === 'TEST Çakışan');
  check(cak && cak.hasLedgerOverlap === true && (r2.overlaps || []).some(o => /TEST Mevcut/.test(o.errors.join(' '))),
    'L-305b Mulk takvimindeki rezervasyonla cakisan satir isaretlenir ve nedeni yazilir', JSON.stringify(r2.overlaps));
  check(!r2.validatedRows.find(v => v.guest === 'TEST İptal').hasLedgerOverlap && !r2.validatedRows.find(v => v.guest === 'TEST Bitişik').hasLedgerOverlap,
    'L-305c Iptal satir ve mevcut girisin gunu cikan satir cakisma sayilmaz');

  // Uygulama: Kisi Sayisi sutunu yoksa zorunlu sutun eksik der; cakisan satir yazilacaklara girmez.
  const dom = sahteDom();
  const App = require('../app.js');
  kur(App, { bookings: mevcut.map((b, i) => ({ id: 'b' + i, ...b })) });
  const basliklar = ['Villa', 'Misafir Adı', 'Giriş Tarihi', 'Çıkış Tarihi', 'Brüt Tutar'];
  App.parseSourceWithMode({ fileName: 'rez.csv', headers: basliklar, rows: [{ Villa: 'Deneme Evi', 'Misafir Adı': 'TEST', 'Giriş Tarihi': '2026-12-10', 'Çıkış Tarihi': '2026-12-12', 'Brüt Tutar': '9000' }], sheetNames: [] }, 'BOOKINGS');
  const btn = dom.getElementById('importConfirmBtn');
  check(btn.disabled === true && /Zorunlu/.test(btn.innerText) && /Kişi Sayısı/.test(dom.getElementById('importPreviewTableBody').innerHTML),
    'L-305d Kisi Sayisi sutunu olmayan dosya zorunlu sutun eksik der', btn.innerText);
  sahteDom();
  kur(App, { bookings: mevcut.map((b, i) => ({ id: 'b' + i, ...b })) });
  const b2 = basliklar.concat('Kişi Sayısı');
  App.parseSourceWithMode({ fileName: 'rez.csv', headers: b2, rows: [{ Villa: 'Deneme Evi', 'Misafir Adı': 'TEST Çakışan', 'Giriş Tarihi': '2026-12-03', 'Çıkış Tarihi': '2026-12-05', 'Brüt Tutar': '9000', 'Kişi Sayısı': '2' }], sheetNames: [] }, 'BOOKINGS');
  const st = global.document.getElementById('importFileStats').innerText;
  check(/0 kayıt eklenecek/.test(st) && /çakışma/.test(st), 'L-305e Onizleme cakisan satiri eklenecek saymaz', st);
  const G = require('./import_template_guide.js');
  check(/ZORUNLU:[^.]*Kişi Sayısı/.test(G.buildGuide('BOOKINGS', {}).steps.join(' ')), 'L-305f Sablon rehberi kisi sayisini zorunlu yazar');
}

// ---------------------------------------------------------------------------
// L-302 aramalar Turkce buyuk/kucuk harfi esler; Ingilizce adlar bozulmaz
// ---------------------------------------------------------------------------
async function L302() {
  sahteDom();
  const App = require('../app.js');
  kur(App, {});
  const rez = { villa: 'SEYIR', guest: 'TEST-EK İĞÜŞÖÇ O\'Brien <b>KALIN</b>', channel: 'Booking' };
  const rezAra = q => typeof App.reservationSearchMatches === 'function' && App.reservationSearchMatches(rez, q);
  check(['seyir', 'Seyir', 'SEYİR', 'iğüşöç', 'test-ek iğ', 'kalın', 'KALIN', 'o\'brien', 'booking', 'BOOKING'].every(rezAra),
    'L-302a Rezervasyon aramasi mulk, misafir ve kanalda harf buyuklugunden bagimsiz', ['seyir', 'iğüşöç', 'kalın'].map(q => q + '=' + rezAra(q)).join(' '));
  check(!rezAra('zirve'), 'L-302b Eslesmeyen arama elenir');
  const gider = { description: 'TEST-EK çift tıklama', category: 'Bakım' };
  const giderAra = q => typeof App.expenseSearchMatches === 'function' && App.expenseSearchMatches(gider, q);
  check(['ÇİFT', 'TIKLAMA', 'çift', 'tıklama', 'BAKIM', 'bakım'].every(giderAra), 'L-302c Gider aramasi Turkce harfleri esler',
    ['ÇİFT', 'TIKLAMA', 'BAKIM'].map(q => q + '=' + giderAra(q)).join(' '));
  const gorev = { villa: 'SEYIR', guest: 'İĞÜŞÖÇ', cleaner: 'Invoice Team', notes: 'ZİRVE çıkış' };
  const tAra = q => typeof App.cleaningTaskSearchMatches === 'function' && App.cleaningTaskSearchMatches(gorev, q);
  check(['seyir', 'iğüşöç', 'zirve', 'invoice', 'INVOICE', 'Invoice'].every(tAra), 'L-302d Temizlik aramasi Turkce harfleri ve Ingilizce adlari esler',
    ['seyir', 'iğüşöç', 'zirve', 'invoice'].map(q => q + '=' + tAra(q)).join(' '));
  // Talep ve misafir aramasi ayni katlamayi kullanir; Ingilizce "I" bozulmaz.
  const ST = require('./search_text.js');
  check(ST.fold('SEYİR') === ST.fold('seyir') && ST.fold('Invoice') === ST.fold('invoice') && ST.fold('Bozatlı') === ST.fold('bozatli'),
    'L-302e Ortak katlama iki tarafi ayni anahtara indirir');
  const G = require('./guest_crm_engine.js');
  const satir = { name: 'Mehmet BOZATLI', phone: '', email: 'INFO@EXAMPLE.COM', bookings: [], lifecycle: { code: 'POST_STAY' } };
  check(G.filterGuestRows([satir], { query: 'bozatli' }).length === 1 && G.filterGuestRows([satir], { query: 'info@example' }).length === 1,
    'L-302f Misafir aramasi ayni katlamayi kullanir (sapkasiz yazim, Ingilizce I)');
  const src = read('app.js');
  const leadGovde = functionBody(src, 'function renderManageLeadsTable(');
  check(/LexbnbSearchText|searchFold|searchMatches/.test(leadGovde), 'L-302g Talep aramasi ortak katlamayi kullanir');
  check(/core\/search_text\.js\?v=/.test(read('index.html')) && read('index.html').indexOf('core/search_text.js') < read('index.html').indexOf('core/guest_crm_engine.js'),
    'L-302h Katlama modulu misafir motorundan once yuklenir');
}

// ---------------------------------------------------------------------------
// L-308 bos gece tek tanim: fiyat takvimi (gapDates + takvim fiyati)
// ---------------------------------------------------------------------------
function gunEkle(gun, n) { const d = new Date(gun + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
async function L308() {
  sahteDom();
  const App = require('../app.js');
  const bugun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const r = (ad, g, c) => ({ id: 'r-' + ad, villa: 'DENE', propertyId: PROP_A, guest: ad, checkIn: gunEkle(bugun, g), checkOut: gunEkle(bugun, c), gross: 1000, pax: 2, status: 'CONFIRMED' });
  kur(App, {
    villas: { DENE: { id: PROP_A, name: 'Deneme Evi', capacity: 6, basePrice: 10000, isActive: true } },
    bookings: [r('A', 10, 14), r('B', 15, 20), r('C', 24, 28)],
    tenantSettings: {}, propertyPricingRules: []
  });
  const gaps = App.detectGapNights();
  const takvim = App.computePricingCalendar({ key: 'DENE', property: App.getAppData().villas.DENE }, bugun);
  const takvimBos = takvim.suggestions.gapDates;
  check(gaps.length === 1 && gaps[0].checkIn === gunEkle(bugun, 14) && gaps[0].checkOut === gunEkle(bugun, 15) && gaps[0].nights === 1,
    'L-308a Firsat listesi yalniz takvimin bos gecelerini sayar (4 gecelik bosluk bos gece degil)', JSON.stringify(gaps.map(g => [g.checkIn, g.nights])) + ' takvim ' + JSON.stringify(takvimBos));
  const gun = takvim.suggestions.days.find(d => d.date === gunEkle(bugun, 14));
  check(gaps[0] && gun && gaps[0].discountPrice === gun.price, 'L-308b Firsat fiyati takvimin o gece onerdigi fiyattir', JSON.stringify({ firsat: gaps[0] && gaps[0].discountPrice, takvim: gun && gun.price }));
  check(gaps[0] && gaps[0].regularPrice > gaps[0].discountPrice && gaps[0].discountPct === Math.round((1 - gaps[0].discountPrice / gaps[0].regularPrice) * 100),
    'L-308c Liste fiyati ayni takvimin bos gece kurali olmadan fiyati; indirim orani ondan', JSON.stringify(gaps[0]));
  const src = read('app.js');
  check(!/regularTotal \* 0\.8/.test(src), 'L-308d Sabit %20 indirim kalmadi');
  // Minimum gece kurali bosluga izin vermiyorsa firsat da yoktur (KF-6).
  App.getAppData().tenantSettings = { pricing_min_stay: { rules: [{ id: 'k', name: 'Kural', propertyId: PROP_A, start: null, end: null, minNights: 2, enabled: true }] } };
  check(App.detectGapNights().length === 0, 'L-308e Minimum gece kuralina takilan bosluk firsat sayilmaz');
}

// ---------------------------------------------------------------------------
// L-272 kanal ekleme: await sonrasi event.currentTarget bos
// ---------------------------------------------------------------------------
async function L272() {
  const dom = sahteDom({ newBookingChannelName: 'TEST Kanal', newBookingChannelType: 'OTA', newBookingChannelRate: '12' });
  const App = require('../app.js');
  kur(App, {}, 'owner', { rpc: ad => (ad === 'save_tenant_booking_channel' ? { id: 'c1', display_name: 'TEST Kanal', code: 'CUSTOM_C1' } : []) });
  let sifirlandi = false;
  const form = { reset() { sifirlandi = true; }, querySelector: () => ({ disabled: false }) };
  // Tarayici: olay isleyicisi ilk await'ten sonra currentTarget null olur.
  let erisim = 0;
  const olay = { preventDefault() {}, get currentTarget() { erisim++; return erisim === 1 ? form : null; } };
  await App.createBookingChannelFromSettings(olay);
  check(sifirlandi, 'L-272a Kanal kaydedilince form sifirlanir (await sonrasi null currentTarget hatasi yok)');
}

// L-273 (mesaj otomasyonu sablonunda kisi sayisi) phase119 ile kalkti: motor
// (guest_messaging_engine) ve planli mesaj defteri kaldirildi (13.11.2026).

// ---------------------------------------------------------------------------
// L-274 iptal edilen kaporali rezervasyon tahsilat beklemez, iade/mahsup soylenir
// ---------------------------------------------------------------------------
async function L274() {
  sahteDom();
  const App = require('../app.js');
  let panel = null;
  global.SidePanel = { open(o) { panel = o; }, close() {} };
  const rez = { id: BOOK_1, dbId: BOOK_1, propertyId: PROP_A, villa: 'DENE', guest: 'TEST Kısmi', checkIn: '2026-11-20', checkOut: '2026-11-22', gross: 20000, pax: 2, channel: 'Direct', status: 'CANCELLED' };
  kur(App, {
    bookings: [rez],
    bookingPayments: [{ id: 'p1', booking_id: BOOK_1, kind: 'DEPOSIT', amount: 5000, paid_on: '2026-10-20', method: 'CASH' }],
    bookingPaymentBalances: [{ booking_id: BOOK_1, amount_due: 20000, paid_total: 5000, remaining: 15000 }]
  });
  App.openBookingDetailsPanel(BOOK_1);
  const html = panel ? panel.bodyHtml : '';
  check(!/Kalan tahsilat<\/dt><dd class="lex-kpi__value">15\.000/.test(html) && !/Net rezervasyon geliri<\/dt><dd class="lex-kpi__value">20\.000/.test(html) && /Net rezervasyon geliri<\/dt><dd class="lex-kpi__value">— \(iptal\)/.test(html),
    'L-274a Iptal rezervasyonda tahsil edilecek ve kalan gosterilmez', (html.match(/booking-payment-summary[\s\S]{0,400}/) || [''])[0]);
  check(/iade/i.test(html) && /5\.000/.test(html), 'L-274b Alinan kapora icin iade/mahsup uyarisi cikar');
  check(!/data-onclick="saveBookingPayment/.test(html), 'L-274c Iptal rezervasyona yeni tahsilat formu sunulmaz');
  // Iptal edilmemis rezervasyonda ozet aynen kalir.
  App.getAppData().bookings[0].status = 'CONFIRMED';
  App.openBookingDetailsPanel(BOOK_1);
  // 15.12.2026: tahsilat ozeti uc kart (Net rezervasyon geliri · Tahsil edilen · Kalan tahsilat).
  const kart = (etiket, deger) => new RegExp(etiket + '</dt><dd class="lex-kpi__value">' + deger).test(panel.bodyHtml);
  check(kart('Kalan tahsilat', '15\\.000'), 'L-274d Aktif rezervasyonda kalan tutar gorunur');
  check(kart('Net rezervasyon geliri', '20\\.000') && kart('Tahsil edilen', '5\\.000'),
    'K-05c Beklenen net gelir tahsilattan ayri yazilir');
  delete global.SidePanel;
  check(/CANCELLED[\s\S]{0,300}paid_total[\s\S]{0,300}iade/.test(functionBody(read('app.js'), 'async function saveBooking(')), 'L-274e Iptal kaydedilirken tahsilat varsa iade/mahsup notu verilir');
}

// ---------------------------------------------------------------------------
// L-275 kanal ekonomisi: donem disindaki toplu aktarim ozetleri adetten dusulmez
// ---------------------------------------------------------------------------
async function L275() {
  const UI = require('./marketing_ui.js');
  const rez = (id, kanal, g, c, ad) => ({ id, propertyId: PROP_A, villa: 'DENE', guest: ad || ('TEST ' + id), channel: kanal, checkIn: g, checkOut: c, gross: 10000, pax: 2, status: 'CONFIRMED' });
  const bookings = [
    rez('d1', 'Direct', '2026-10-05', '2026-10-07'), rez('d2', 'WhatsApp', '2026-10-10', '2026-10-12'),
    rez('a1', 'Airbnb', '2026-10-15', '2026-10-18'),
    // Gecmis aylarin toplu aktarim ozetleri (Ekim disinda)
    ...['01', '02', '03', '04', '05'].map(ay => rez('t' + ay, 'Direct', `2026-${ay}-01`, `2026-${ay}-28`, `TOPLU AKTARIM — 2026-${ay}`)),
    // Ekim'e dusen bir toplu ozet: geliri sayilir, adede girmez
    rez('t10', 'Airbnb', '2026-10-20', '2026-10-22', 'TOPLU AKTARIM — Ekim 2026')
  ];
  const m = UI.buildWorkspaceModel({ bookings, villas: { DENE: { id: PROP_A, name: 'Deneme Evi' } }, filter: { period: 'CUSTOM', startDate: '2026-10-01', endDate: '2026-10-31' } });
  const dogrudan = m.economics.channels.find(r => r.channel === 'DIRECT');
  const airbnb = m.economics.channels.find(r => r.channel === 'AIRBNB');
  check(dogrudan && dogrudan.reservationCount === 2, 'L-275a Dogrudan satirinin rezervasyon adedi donemdeki rezervasyonlardir', JSON.stringify(dogrudan && dogrudan.reservationCount));
  check(airbnb && airbnb.reservationCount === 1 && airbnb.bookedNights === 5, 'L-275b Donemdeki toplu ozet gece/ciroda kalir, adetten duser', JSON.stringify(airbnb && [airbnb.reservationCount, airbnb.bookedNights]));
  check(m.economics.totals.reservationCount === 3 && m.economics.mix.directReservationSharePercent === 66.67 && m.bulkSummaryCount === 1,
    'L-275c Toplam adet ve dogrudan pay yalniz donemi sayar', JSON.stringify([m.economics.totals.reservationCount, m.economics.mix.directReservationSharePercent, m.bulkSummaryCount]));
}

// ---------------------------------------------------------------------------
// L-276 gelecek tarihli bakim bugunu satisa kapatmaz; kritik eylemde degildir
// ---------------------------------------------------------------------------
async function L276() {
  sahteDom();
  const App = require('../app.js');
  kur(App, {});
  const bugun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const ileri = n => { const d = new Date(bugun + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const aday = typeof App.maintenanceTicketPriorityCandidate === 'function' ? App.maintenanceTicketPriorityCandidate : null;
  const planli = { id: 't1', title: 'TEST boya bakımı', severity: 'MEDIUM', status: 'OPEN', propertyId: PROP_A, villa: 'DENE', blocks_availability: true, downtime_start: ileri(2), downtime_end: ileri(3) };
  const c1 = aday && aday(planli, bugun);
  check(c1 && !/satışa kapatıyor/.test(c1.rationale) && c1.revenueImpact !== 'HIGH' && /Planlı kapatma/.test(c1.rationale),
    'L-276a Gelecek tarihli bakim bugun "satisa kapatiyor" denmez, planli kapatma olarak yazilir', JSON.stringify(c1));
  const bugunKapali = { ...planli, id: 't2', downtime_start: bugun, downtime_end: ileri(1) };
  const c2 = aday && aday(bugunKapali, bugun);
  check(c2 && /satışa kapatıyor/.test(c2.rationale) && c2.revenueImpact === 'HIGH', 'L-276b Bugunu kapatan bakim kritik eylemde kalir', JSON.stringify(c2));
  // Bildirim akisi da ayni tanimi kullanir.
  const NF = require('./notification_feed.js');
  const olaylar = NF.deriveNotifications({ today: bugun, role: 'owner', maintenance: [{ ...planli, priority: 'P2', created_at: bugun }],
    isTicketOpen: () => true, isTicketBlockingToday: t => t.id === 't2' });
  const ariza = olaylar.find(o => String(o.event_key || '').includes('maintenance_open'));
  check(ariza && !/satışa kapatıyor/.test(ariza.message) && ariza.severity !== 'CRITICAL', 'L-276c Bildirim gelecek bakimi bugun kapatiyor demez', JSON.stringify(ariza));
}

// ---------------------------------------------------------------------------
// L-278 uygulama ici sablon degistirilmeden yuklenince gider defteri sanilmaz
// ---------------------------------------------------------------------------
async function L278() {
  const dom = sahteDom();
  global.XLSX = require('../xlsx.full.min.js');
  const App = require('../app.js');
  const E = require('./finance_import_engine.js');
  kur(App, {});
  const basliklar = E.SABLON_SUTUNLARI.BOOKINGS;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([basliklar]), 'Rezervasyonlar');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['NASIL DOLDURULUR']]), 'NASIL DOLDURULUR');
  const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  const kaynak = App.buildImportSource(bytes, 'LexBnB_Rezervasyon_Sablonu.xlsx');
  check(kaynak.headers.length === basliklar.length && kaynak.headers[0] === basliklar[0],
    'L-278a Yalniz baslik satiri olan Excel dosyasinin basliklari okunur', JSON.stringify(kaynak.headers));
  App.analyzeAndPreviewSource(kaynak);
  const p = App.getPendingImportData();
  check(p && p.mode === 'BOOKINGS', 'L-278b Degistirilmemis rezervasyon sablonu rezervasyon defteri olarak taninir', p && p.mode);
  check(/kayıt satırı yok/i.test(dom.getElementById('importFileStats').innerText) && dom.getElementById('importConfirmBtn').disabled === true,
    'L-278c Bos sablon "kayit satiri yok" der, ice aktarma dugmesi kapali', dom.getElementById('importFileStats').innerText);
  // Turu anlasilamayan dosya gider defteri sanilmaz.
  sahteDom();
  kur(App, {});
  App.analyzeAndPreviewSource({ kind: 'CSV', fileName: 'x.csv', sheetNames: ['CSV'], headers: ['Kolon A', 'Kolon B'], rows: [{ 'Kolon A': '1', 'Kolon B': '2' }] });
  const p2 = App.getPendingImportData();
  const rozet = global.document.getElementById('importTypeBadge').innerText;
  check(p2 && p2.mode !== 'EXPENSES' && !/Gider/.test(rozet) && global.document.getElementById('importConfirmBtn').disabled === true,
    'L-278d Turu anlasilamayan dosya gider defteri sanilmaz; tur secilmeden aktarilmaz', (p2 && p2.mode) + ' / ' + rozet);
  // Uygulama ici sablonun rehberi "ornek satirlari silin" demez (veri sayfasi yalniz baslik).
  const G = require('./import_template_guide.js');
  const adim = G.buildGuide('BOOKINGS', { properties: [{ code: 'DENE', name: 'Deneme Evi' }], headerOnly: true }).steps.join('\n');
  check(!/örnek satırları silin/.test(adim) && /başlığın altına/.test(adim), 'L-278e Uygulama ici sablon rehberi olmayan ornek satirlardan soz etmez');
  check(/headerOnly: true/.test(functionBody(read('app.js'), 'function downloadSampleTemplate(')), 'L-278f Uygulama ici sablon rehberi headerOnly ile uretilir');
  delete global.XLSX;
}

// ---------------------------------------------------------------------------
// L-279 Kaybedildi nedeni secilmeden kaydedilmez; "-" ya da "Diger" uydurulmaz
// ---------------------------------------------------------------------------
async function L279() {
  const App = require('../app.js');
  const talep = { id: LEAD_1, dbId: LEAD_1, guestName: 'TEST Kayıp', guest: 'TEST Kayıp', phone: '05550000001', status: 'QUOTE_SENT', villa: 'DENE' };
  const dom = sahteDom({ leadEditId: LEAD_1, leadGuest: 'TEST Kayıp', leadVilla: 'DENE', leadChannel: 'Phone', leadQuote: '', leadStatus: 'LOST', leadLostReason: '-', leadNotes: '' });
  const ist = kur(App, { leads: [{ ...talep }] });
  await App.saveLead({ preventDefault() {} });
  const yazma = ist.yazmalar.find(k => k.tablo === 'leads' && k.islem === 'update');
  check(!yazma && /neden/i.test(global.__sonUyari || ''), 'L-279a Neden secilmeden Kaybedildi kaydedilmez, kullaniciya soylenir', JSON.stringify(yazma && yazma.yuk) + ' ' + global.__sonUyari);
  check(!/<option value="-">/.test(read('index.html')), 'L-279b Formda "-" bir neden degeri degildir');
  // Kanban'dan Kaybedildi secilince neden sorulmadan yazilmaz; "Diger" uydurulmaz.
  sahteDom();
  const ist2 = kur(App, { leads: [{ ...talep }] });
  await App.updateLeadStatusFromKanban(LEAD_1, 'LOST');
  const y2 = ist2.yazmalar.find(k => k.tablo === 'leads' && k.islem === 'update');
  check(!y2 || (y2.yuk.lost_reason && y2.yuk.lost_reason !== 'Diğer' && y2.yuk.lost_reason !== '-'), 'L-279c Kanban Kaybedildi nedensiz yazmaz', JSON.stringify(y2 && y2.yuk.lost_reason));
  check(!/lost_reason: \(status === 'LOST' \? \(lead\.lostReason \|\| lead\.lost_reason \|\| 'Diğer'\)/.test(read('app.js')), 'L-279d Nedeni olmayan kayba "Diger" yazilmaz');
}

// ---------------------------------------------------------------------------
// L-280 Bugun kartlari rezervasyon durumunu izler; erken cikis uyarilir
// ---------------------------------------------------------------------------
async function L280() {
  const dom = sahteDom();
  const App = require('../app.js');
  const bugun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const ileri = n => { const d = new Date(bugun + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const r = (id, g, c, durum) => ({ id, villa: 'DENE', propertyId: PROP_A, guest: 'TEST ' + id, checkIn: g, checkOut: c, gross: 1000, pax: 2, status: durum });
  kur(App, { bookings: [r('a', bugun, ileri(3), 'CHECKED_IN'), r('b', bugun, ileri(2), 'CONFIRMED'), r('c', ileri(-2), bugun, 'CHECKED_OUT')] });
  App.renderTodayLex();
  const ozet = dom.getElementById('todaySummary').innerHTML;
  const tablo = dom.getElementById('todayTaskTable').innerHTML;
  const yapildi = (tablo.match(/Giriş yapıldı|Çıkış yapıldı/g) || []).length;
  check(ozet.includes('<strong>1 giriş</strong>') && ozet.includes('<strong>0 çıkış</strong>') && yapildi === 2,
    'L-280a Bugun ozeti giris/cikis yapilanlari bekleyenlerden ayirir; yapilanlar tabloda Tamam', ozet + ' | ' + yapildi);
  // Erken cikis: temizlik bugune alinir.
  const erken = r('d', ileri(-1), ileri(3), 'CHECKED_OUT');
  check(App.bookingCleaningDate(erken, ileri(3), bugun) === bugun, 'L-280b Erken cikista temizlik bugune alinir');
  check(App.bookingCleaningDate({ ...erken, status: 'CONFIRMED' }, ileri(3), bugun) === ileri(3), 'L-280c Normal rezervasyonda temizlik cikis gunudur');
  check(App.bookingCleaningDate(erken, bugun, ileri(1)) === bugun, 'L-280d Erken cikista one alinmis temizlik sonraki duzenlemede geri tasinmaz');
  let soruldu = false;
  global.confirm = () => { soruldu = true; return false; };
  check((await App.confirmEarlyCheckout(ileri(-1), ileri(3), 'CHECKED_OUT', { status: 'CHECKED_IN' }, bugun)) === false && soruldu,
    'L-280e Cikis tarihinden once "Cikis yapti" onay ister; vazgecilirse kaydedilmez');
  let hata = null;
  try { await App.confirmEarlyCheckout(ileri(1), ileri(3), 'CHECKED_OUT', null, bugun); } catch (e) { hata = e; }
  check(hata && /Giriş tarihi gelmemiş/.test(hata.message), 'L-280f Giris gunu gelmemis rezervasyon "Cikis yapti" olamaz');
  check(/confirmEarlyCheckout\(checkIn, checkOut, status, eskiKayit\)/.test(functionBody(read('app.js'), 'async function saveBooking(')), 'L-280g Rezervasyon kaydi erken cikis kapisindan gecer');
  global.confirm = () => true;
}

// ---------------------------------------------------------------------------
// L-281 cozulmus ariza iptal edilmez; gorev iptali onay ister ve izi gorunur
// ---------------------------------------------------------------------------
async function L281() {
  sahteDom();
  const App = require('../app.js');
  const cozulmus = { id: 'm1', title: 'TEST musluk', status: 'RESOLVED', property_id: PROP_A, severity: 'HIGH' };
  const ist = kur(App, { maintenanceTickets: [cozulmus], maintenance: [{ id: 'm1', status: 'RESOLVED', villa: 'DENE', title: 'TEST musluk' }] });
  await App.deleteMaint('m1');
  check(!ist.yazmalar.some(k => k.tablo === 'maintenance_tickets' && k.islem === 'update') && /çözül/i.test(global.__sonUyari || ''),
    'L-281a Cozulmus ariza "Arsivle" ile IPTAL yapilmaz; nedeni soylenir', JSON.stringify(ist.yazmalar.map(k => k.tablo + ':' + k.islem)) + ' ' + global.__sonUyari);
  // Genel gorev iptali onay ister.
  let soru = null;
  global.confirm = m => { soru = m; return false; };
  const ist2 = kur(App, { operationalTasks: [{ id: 'g1', title: 'TEST görev', status: 'TODO' }] });
  await App.setOperationalTaskStatus('g1', 'CANCELLED');
  check(soru && !ist2.yazmalar.some(k => k.tablo === 'operational_tasks'), 'L-281b Genel gorev iptali onay ister; vazgecince yazilmaz', soru);
  global.confirm = () => true;
  // Iptal/tamamlanan gorev Operasyon'da gorunur (iz yalniz DB'de kalmaz).
  const dom = sahteDom();
  kur(App, { operationalTasks: [{ id: 'g2', title: 'TEST iptal görevi', status: 'CANCELLED', updated_at: new Date().toISOString() }, { id: 'g3', title: 'TEST açık', status: 'TODO' }] });
  App.setOperationsView('tasks');
  App.renderOperationsTab();
  const html = dom.getElementById('opsCombinedContainer').innerHTML;
  check(/TEST iptal görevi/.test(html) && /İptal edildi/.test(html), 'L-281c Iptal edilen gorev kapanan gorevler listesinde gorunur', html.slice(0, 300));
}

// ---------------------------------------------------------------------------
// L-282 kapatilan talep kaynaginin adi gecmis talepte kalir
// ---------------------------------------------------------------------------
async function L282() {
  sahteDom();
  const App = require('../app.js');
  const kaynaklar = [
    { id: 's1', tenant_id: TENANT, code: 'UNKNOWN', label: 'Bilinmiyor', is_active: true, sort_order: 0 },
    { id: 's2', tenant_id: TENANT, code: 'CUSTOM', label: 'TEST Kaynak', is_active: false, sort_order: 1 }
  ];
  kur(App, { leads: [{ id: LEAD_1, guestName: 'TEST', phone: '05550000044', status: 'NEW', channel: 'Phone' }] }, 'owner', {
    cevap: k => {
      if (k.islem !== 'select') return null;
      if (k.tablo === 'lead_source_catalog') {
        const yalnizAktif = k.filtre.some(([c, v]) => c === 'is_active' && v === true);
        return { data: kaynaklar.filter(s => !yalnizAktif || s.is_active), error: null };
      }
      if (k.tablo === 'lead_acquisition') return { data: [{ lead_id: LEAD_1, tenant_id: TENANT, source_id: 's2' }], error: null };
      return null;
    }
  });
  await App.refreshLeadSalesContext();
  const satir = App.getLeadSalesView().rows.find(r => r.id === LEAD_1);
  check(satir && /TEST Kaynak/.test(satir.sourceLabel), 'L-282a Kapatilan kaynagin adi gecmis talep satirinda kalir', JSON.stringify(satir && satir.sourceLabel));
  check((App.getAppData().leadSources || []).every(s => s.is_active !== false), 'L-282b Yeni kayit formu yalniz etkin kaynaklari sunar');
}

// ---------------------------------------------------------------------------
// L-283 dolu pencere varken sayfadan cikis (geri tusu) uyarir
// ---------------------------------------------------------------------------
async function L283() {
  sahteDom();
  const App = require('../app.js');
  const modal = { classList: { contains: c => c === 'active' }, dataset: {} };
  global.document.querySelectorAll = sel => (/\.active/.test(sel) ? [modal] : []);
  const guard = typeof App.hasUnsavedModalForm === 'function' ? App.hasUnsavedModalForm : () => 'yok';
  check(guard() === false, 'L-283a Kullanici yazmadiysa uyari yok', String(guard()));
  if (typeof App.markModalFormDirty === 'function') App.markModalFormDirty({ target: { closest: () => modal } });
  check(guard() === true, 'L-283b Acik pencerede yazilmis veri varken cikis uyarisi gerekir', String(guard()));
  const olay = { preventDefault() { this.durdu = true; }, returnValue: undefined };
  if (typeof App.unsavedFormBeforeUnload === 'function') App.unsavedFormBeforeUnload(olay);
  check(olay.durdu === true && olay.returnValue === '', 'L-283c beforeunload tarayicinin "sayfadan ayril?" uyarisini acar');
  delete modal.dataset.dirty;
  check(guard() === false, 'L-283d Pencere kapaninca (kirli isaret silinince) uyari kalkar');
  check(/beforeunload/.test(read('app.js')) && /installUnsavedFormGuard\(\)/.test(read('app.js')), 'L-283e Uyari uygulama acilisinda kurulur');
}

// ---------------------------------------------------------------------------
// L-284 rezervasyon listesi ozeti iptali rezervasyon saymaz
// ---------------------------------------------------------------------------
async function L284() {
  const dom = sahteDom();
  const App = require('../app.js');
  const r = (id, durum, ad) => ({ id, villa: 'DENE', propertyId: PROP_A, guest: ad || ('TEST ' + id), checkIn: '2026-11-10', checkOut: '2026-11-12', gross: 1000, pax: 2, status: durum });
  kur(App, { bookings: [r('a', 'CONFIRMED'), r('b', 'CHECKED_OUT'), r('c', 'CANCELLED'), r('d', 'CANCELLED')] });
  App.setReservationScopeRange('2026-11-01', '2026-11-30');
  App.renderManageBookingsTable();
  const ozet = dom.getElementById('rezTableSummaryPill').innerHTML;
  check(/Rezervasyon<\/dt><dd class="lex-kpi__value"><strong>2<\/strong>/.test(ozet) && /2 iptal/.test(ozet), 'L-284a Ozet iptalleri rezervasyon saymaz, ayrica yazar', ozet.slice(0, 160));
  check(!/tutar türü belirsiz/.test(ozet), 'K-05d Tutar turu bilinmeyen (sutun gelmemis) kayit belirsiz sayilmaz');
  // K-05: amount_entry_mode NULL = belirsiz; iptal ve toplu ozet isaretlenmez.
  const belirsiz = Object.assign(r('e', 'CONFIRMED'), { amountEntryMode: null });
  const ozetKaydi = Object.assign(r('f', 'CONFIRMED', 'TOPLU AKTARIM — Kasım 2026'), { amountEntryMode: null });
  kur(App, { bookings: [belirsiz, ozetKaydi, Object.assign(r('g', 'CANCELLED'), { amountEntryMode: null }), Object.assign(r('h', 'CONFIRMED'), { amountEntryMode: 'NET' })] });
  App.setReservationScopeRange('2026-11-01', '2026-11-30');
  App.renderManageBookingsTable();
  const ozet2 = dom.getElementById('rezTableSummaryPill').innerHTML;
  check(/1 kayıtta tutar türü belirsiz/.test(ozet2), 'K-05e Ozet belirsiz kayit sayisini yazar (iptal ve toplu ozet haric)', ozet2.slice(0, 300));
  check(App.isBookingAmountModeUnknown(belirsiz) && !App.isBookingAmountModeUnknown(ozetKaydi)
    && App.mapBookingFromDb({ id: 'x', amount_entry_mode: null }).amountEntryMode === null
    && App.mapBookingFromDb({ id: 'x' }).amountEntryMode === undefined
    && App.mapBookingFromDb({ id: 'x', amount_entry_mode: 'GROSS' }).amountEntryMode === 'GROSS',
    'K-05f NULL belirsiz, sutun yoksa bilinmiyor degil; GROSS/NET tasinir');
  check(/marker-amount-unknown/.test(functionBody(read('app.js'), 'function renderManageBookingsTable(')), 'K-05g Satirda belirsiz isareti cizilir');
}

// ---------------------------------------------------------------------------
// L-292 bilinmeyen deger 0 yazilmaz / "−0 ₺" gosterilmez
// ---------------------------------------------------------------------------
async function L292() {
  sahteDom();
  const App = require('../app.js');
  kur(App, {});
  const satir = App.mapLeadToDb({ guestName: 'TEST', phone: '05550000000', status: 'NEW', quote: 0 }, TENANT);
  check(satir.quote_amount === null, 'L-292a Teklif girilmemis talebe quote_amount 0 yazilmaz', JSON.stringify(satir.quote_amount));
  // Ariza formu: maliyet bos = bilinmiyor.
  sahteDom({ maintEditId: '', maintVilla: 'DENE', maintPriority: 'P2', maintTitle: 'TEST arıza', maintAssignee: '', maintDowntimeStart: '', maintDowntimeEnd: '', maintCost: '', maintStatus: 'OPEN' });
  const ist = kur(App, { maintenance: [] });
  await App.saveMaint({ preventDefault() {} });
  const ariza = ist.yazmalar.find(k => k.tablo === 'maintenance_tickets' && k.islem === 'insert');
  check(ariza && ariza.yuk.estimated_cost === null, 'L-292b Bos tahmini maliyet 0 degil bos yazilir', JSON.stringify(ariza && ariza.yuk.estimated_cost) + ' ' + (global.__sonUyari || ''));
  check(!/id="maintCost" value="0"/.test(read('index.html')), 'L-292c Ariza formunda maliyet varsayilani 0 degil');
  // Cozuldu: gerceklesen maliyet bos birakilirsa 0 yazilmaz.
  sahteDom();
  global.prompt = () => '';
  const ist2 = kur(App, { maintenanceTickets: [{ id: 't9', title: 'TEST', status: 'OPEN', property_id: PROP_A }] });
  await App.resolveMaintenanceFromOperations('t9');
  const coz = ist2.yazmalar.find(k => k.tablo === 'maintenance_tickets' && k.islem === 'update');
  check(coz && coz.yuk.status === 'RESOLVED' && coz.yuk.actual_cost === null, 'L-292d Gerceklesen maliyet bos birakilinca 0 yazilmaz', JSON.stringify(coz && coz.yuk));
  delete global.prompt;
  // Rezervasyon detayi: komisyon yoksa "− 0 ₺" yazmaz; maliyeti girilmemis temizlik "−0 ₺" degil.
  let panel = null;
  global.SidePanel = { open(o) { panel = o; }, close() {} };
  sahteDom();
  kur(App, {
    bookings: [{ id: BOOK_1, villa: 'DENE', propertyId: PROP_A, guest: 'TEST', checkIn: '2026-11-10', checkOut: '2026-11-12', gross: 10000, otaComm: 0, cleanFee: 0, pax: 2, channel: 'Direct', status: 'CONFIRMED' }],
    cleaningTasks: [{ id: 'c1', bookingId: BOOK_1, villa: 'DENE', date: '2026-11-12', status: 'PLANNED', amount: 0, paid: false }]
  });
  App.openBookingDetailsPanel(BOOK_1);
  const html = panel ? panel.bodyHtml : '';
  check(!/−\s*0\s*₺/.test(html) && !/− 0 ₺/.test(html), 'L-292e Detayda "−0 ₺" gosterilmez', (html.match(/komisyon[\s\S]{0,120}/) || [''])[0]);
  check(/Temizlik maliyeti \(personele, gider\)<\/span><strong>Bilinmiyor/.test(html), 'L-292f Maliyeti girilmemis temizlik "Bilinmiyor" yazar', (html.match(/Temizlik maliyeti[\s\S]{0,80}/) || [''])[0]);
  delete global.SidePanel;
}

// ---------------------------------------------------------------------------
// L-298 odemeli rezervasyon silinmeden once "emin misiniz" sorulmaz; once reddedilir
// ---------------------------------------------------------------------------
async function L298() {
  sahteDom();
  const App = require('../app.js');
  let soruldu = false;
  global.confirm = () => { soruldu = true; return true; };
  const ist = kur(App, {
    bookings: [{ id: BOOK_1, dbId: BOOK_1, villa: 'DENE', propertyId: PROP_A, guest: 'TEST Ödemeli', checkIn: '2026-11-10', checkOut: '2026-11-12', gross: 10000, pax: 2, status: 'CONFIRMED' }],
    bookingPayments: [{ id: 'p1', booking_id: BOOK_1, amount: 5000, kind: 'DEPOSIT', paid_on: '2026-10-20' }]
  });
  const sonuc = await App.deleteBookingUI(BOOK_1);
  check(sonuc === false && !soruldu && /Ödemesi bulunan/.test(global.__sonUyari || '') && !ist.yazmalar.some(k => /delete/.test(k.tablo + k.islem)),
    'L-298a Odemeli rezervasyonda once onay sorulmaz; silinemeyecegi hemen soylenir', `soruldu=${soruldu} ${global.__sonUyari}`);
  global.confirm = () => true;
}

// ---------------------------------------------------------------------------
// L-296 detay paneli silmeden sonra ve sekme degisince kapanir
// ---------------------------------------------------------------------------
async function L296() {
  sahteDom();
  const App = require('../app.js');
  let kapandi = 0;
  global.SidePanel = { open() {}, close() { kapandi++; }, isOpen: () => true };
  kur(App, { bookings: [{ id: BOOK_1, dbId: BOOK_1, villa: 'DENE', propertyId: PROP_A, guest: 'TEST Sil', checkIn: '2026-11-10', checkOut: '2026-11-12', gross: 10000, pax: 2, status: 'CONFIRMED' }] },
    'owner', { rpc: ad => (ad === 'delete_booking_atomic' ? { success: true } : []) });
  const silindi = await App.deleteBookingUI(BOOK_1);
  check(silindi === true && kapandi > 0, 'L-296a Rezervasyon silinince detay paneli kapanir', `silindi=${silindi} kapandi=${kapandi} ${global.__sonUyari}`);
  kapandi = 0;
  try { App.switchTab('finance'); } catch (e) { /* sahte DOM'da cizim hatasi onemsiz */ }
  check(kapandi > 0, 'L-296b Sekme degisince detay paneli kapanir');
  delete global.SidePanel;
}

// ---------------------------------------------------------------------------
// L-297 sifirlama menusu yalniz isletme sahibine gorunur
// ---------------------------------------------------------------------------
async function L297() {
  const html = read('index.html');
  const sifirlaDugmeleri = html.match(/<button[^>]*openResetModal\(\)[^>]*>/g) || [];
  check(sifirlaDugmeleri.length >= 2 && sifirlaDugmeleri.every(b => /data-owner-only/.test(b)), 'L-297a Sifirlama dugmeleri yalniz sahibe isaretli', JSON.stringify(sifirlaDugmeleri));
  const elemanlar = [];
  const dom = sahteDom();
  const eleman = () => { const e = { hidden: false }; elemanlar.push(e); return e; };
  const sahip = eleman(), not = eleman();
  dom.querySelectorAll = sel => (sel === '[data-owner-only]' ? [sahip] : sel === '[data-owner-only-note]' ? [not] : []);
  const App = require('../app.js');
  kur(App, {}, 'admin');
  App.applyRoleNavigationVisibility();
  check(sahip.hidden === true && not.hidden === false, 'L-297b Yonetici (admin) sifirlama dugmesini gormez, yalniz sahibin yapabilecegini okur');
  kur(App, {}, 'owner');
  App.applyRoleNavigationVisibility();
  check(sahip.hidden === false && not.hidden === true, 'L-297c Isletme sahibi sifirlama dugmesini gorur');
  kur(App, {}, 'admin');
  const modal = dom.getElementById('resetModal');
  let acildi = false;
  modal.classList = { add() { acildi = true; }, remove() {}, contains: () => false, toggle() {} };
  App.openResetModal();
  check(!acildi, 'L-297d Admin sifirlama penceresini acamaz');
}

// ---------------------------------------------------------------------------
// L-303 misafir aramasi bicimli telefonu bulur
// ---------------------------------------------------------------------------
async function L303() {
  const G = require('./guest_crm_engine.js');
  const satir = { name: 'TEST Misafir', phone: '+905550000002', email: '', bookings: [], lifecycle: { code: 'POST_STAY' } };
  const bul = q => G.filterGuestRows([satir], { query: q }).length === 1;
  check(['0555 000 00 02', '+90 555 000 00 02', '5550000002', '0555-000-0002', '000 00 02'].every(bul),
    'L-303a Misafir aramasi bosluklu, +90 ve 0 ile baslayan telefonu bulur', ['0555 000 00 02', '+90 555 000 00 02'].map(q => q + '=' + bul(q)).join(' '));
  check(!bul('0555 000 00 03'), 'L-303b Farkli numara eslesmez');
  check(G.filterGuestRows([satir], { query: 'bozatli' }).length === 0 && G.filterGuestRows([{ ...satir, name: 'Bozatlı' }], { query: 'bozatli' }).length === 1,
    'L-303c Sapkasiz yazim ayni katlamayla bulunur');
  // Talep aramasi ayni telefon kuralini kullanir.
  const ST = require('./search_text.js');
  check(typeof ST.phoneMatches === 'function' && ST.phoneMatches('+90 555 000 0044', '05550000044') && ST.phoneMatches('0555 000 0044', '+905550000044'),
    'L-303d Ortak telefon eslesmesi ulke kodu ve bastaki 0 farkini tolere eder');
  check(/phoneMatches/.test(functionBody(read('app.js'), 'function renderManageLeadsTable(')), 'L-303e Talep aramasi ortak telefon eslesmesini kullanir');
}

// ---------------------------------------------------------------------------
// L-306 ice aktarma onizlemesi kurusu yuvarlamaz
// ---------------------------------------------------------------------------
async function L306() {
  const dom = sahteDom();
  const App = require('../app.js');
  kur(App, {});
  const satirlar = [
    { Tarih: '01.10.2026', Kategori: 'Fatura', Tutar: '101,50', Açıklama: 'a' },
    { Tarih: '02.10.2026', Kategori: 'Fatura', Tutar: '1.234,56', Açıklama: 'b' }
  ];
  App.parseSourceWithMode({ fileName: 'g.csv', headers: Object.keys(satirlar[0]), rows: satirlar, sheetNames: [] }, 'EXPENSES');
  const st = dom.getElementById('importFileStats').innerText;
  check(/1\.336,06 TL/.test(st), 'L-306a Onizleme toplami kurusuyla yazilir', st);
  const govde = functionBody(read('app.js'), 'function renderImportPreviewBox(');
  check(!/const tl = n => Math\.round\(/.test(govde), 'L-306b Onizleme satir tutarlari yuvarlanmaz');
}

// ---------------------------------------------------------------------------
// L-307 ayni adrese ikinci davet: rol degisikligi soylenir, mesaj dogrudur
// ---------------------------------------------------------------------------
async function L307() {
  sahteDom({ inviteMemberEmail: ' MrLexiago+TestEk@gmail.com ', inviteMemberRole: 'sales' });
  const App = require('../app.js');
  const ist = kur(App, {}, 'owner', { rpc: ad => (ad === 'get_tenant_invitations'
    ? [{ id: 'i1', email: 'mrlexiago+testek@gmail.com', role: 'viewer', status: 'PENDING', expires_at: '2026-11-08T00:00:00Z' }] : []) });
  let gonderildi = 0;
  ist.functions = { invoke: async () => { gonderildi++; return { data: { delivery: 'sent' }, error: null }; } };
  let soru = '';
  global.confirm = m => { soru = m; return false; };
  await App.submitMemberInvite({ preventDefault() {} });
  check(gonderildi === 0 && /İzleyici/.test(soru) && /Satış/.test(soru), 'L-307a Bekleyen davetin rolu degisecekse once sorulur; vazgecilirse gonderilmez', soru);
  global.confirm = () => true;
  sahteDom({ inviteMemberEmail: 'mrlexiago+testek@gmail.com', inviteMemberRole: 'sales' });
  await App.submitMemberInvite({ preventDefault() {} });
  check(gonderildi === 1 && /güncellendi/.test(global.__sonUyari || '') && /Satış/.test(global.__sonUyari || '') && /önceki/i.test(global.__sonUyari || ''),
    'L-307b Mesaj davetin guncellendigini, yeni rolu ve onceki baglantinin durumunu soyler', global.__sonUyari);
}

// ---------------------------------------------------------------------------
// L-309 indirim fiyati sifira/eksiye indiremez; -%100 kural kabul edilmez
// ---------------------------------------------------------------------------
async function L309() {
  const P = require('./suggested_price_engine.js');
  const bugun = '2026-10-26';
  const kurallar = { ...P.DEFAULTS, weekend: { ...P.DEFAULTS.weekend, enabled: false }, specialDay: { ...P.DEFAULTS.specialDay, enabled: false },
    demand: { ...P.DEFAULTS.demand, enabled: false }, gapNight: { ...P.DEFAULTS.gapNight, enabled: false },
    lastMinute: { enabled: true, pct: -100, withinDays: 30 } };
  const s = P.suggest({ property: { id: PROP_A, basePrice: 10000, floorPrice: null }, bookings: [], rules: kurallar, today: bugun, days: 5 });
  const gunler = s.days.filter(d => d.status === 'OPEN');
  check(gunler.length && gunler.every(d => d.price === null), 'L-309a Tabansiz mulkte indirim fiyati 0 yapamaz; oneri "bilinmiyor" olur', JSON.stringify(gunler.map(d => d.price)));
  check(s.warnings.some(w => w.code === 'NON_POSITIVE_PRICE'), 'L-309b Sifir/eksi oneride uyari verilir', JSON.stringify(s.warnings.map(w => w.code)));
  const src = read('app.js');
  check(!/pct < -100 \|\| pct > 1000/.test(src) && /pct <= -100/.test(src), 'L-309c Kural ve etkinlik formu -%100\'u reddeder');
  check(/id="pricingRulePct" type="number" min="-99"/.test(read('index.html')), 'L-309d Form alani -%99 altina inmez');
}

// ---------------------------------------------------------------------------
// L-310 yillik hedef karti hedefli aylarin cirosunu hedefle karsilastirir
// ---------------------------------------------------------------------------
async function L310() {
  // Fiyat ekranindaki yillik hedef karti sadelikte kalkti (21.11.2026); hedefler Hedef sekmesinde.
  check(!/pricingAnnualTargetVal/.test(read('index.html')), 'L-310 Fiyat ekraninda tekrar eden yillik hedef karti yok');
}

// ---------------------------------------------------------------------------
// L-299 hedef altinda kirmizi; kapsama acik; huni donemi gelecegi kapsamaz
// ---------------------------------------------------------------------------
async function L299() {
  const src = read('app.js');
  check(/finRevTargetDelta[\s\S]{0,400}className = `kpi-trend \$\{/.test(src) || /hedefRengi/.test(src), 'L-299a "Hedefin altinda" yesil degil; rozet rengi hedefe gore');
  check(/\.kpi-trend\.negative\s*\{/.test(read('style.css')), 'L-299b Olumsuz rozet stili var');
  // L-299c-e: eski huni karti ve snapshot servisi sadelik turunda kalkti (21.11.2026).
}

// ---------------------------------------------------------------------------
// L-291 ice aktarma gecmisi, geri alma sonucu ve donem, gelecek rezervasyon temizligi
// ---------------------------------------------------------------------------
async function L291() {
  const dom = sahteDom();
  const App = require('../app.js');
  const BATCH = '99999999-9999-4999-8999-999999999991';
  const ist = kur(App, {}, 'owner', {
    cevap: k => (k.tablo === 'finance_import_batches' && k.islem === 'select'
      ? { data: [{ id: BATCH, filename: 'TEST.csv', imported_at: '2026-10-26T10:00:00Z', row_count: 5, imported_amount: 1641, finance_import_batch_rows: [{ count: 0 }] }], error: null } : null),
    rpc: ad => (ad === 'undo_finance_import' ? { deleted_bookings: 2, deleted_expenses: 0, deleted_cleaning_tasks: 0, skipped_modified: 0 } : [])
  });
  dom.getElementById('importHistoryBox');
  await App.refreshImportHistory();
  const liste = dom.getElementById('importHistoryList').innerHTML;
  check(!/geri alınamaz/.test(liste) && /geri alınacak kayıt yok/.test(liste), 'L-291a Kayitlari kalmayan parti "geri alinamaz" degil "geri alinacak kayit yok" der', liste.slice(0, 200));
  // Geri alma: sonuc kutuda yazar, aktarimin degistirdigi donem geri gelir.
  App.setCurrentFilter({ period: '2026-12', startDate: '2026-12-01', endDate: '2026-12-31' });
  App.rememberImportPeriod(BATCH, { period: '2026-10', startDate: '2026-10-01', endDate: '2026-10-31' }, '2026-12');
  App.getAppData().importBatches = [{ id: BATCH, filename: 'TEST.csv', linkedCount: 2 }];
  await App.undoImportBatch(BATCH);
  const mesaj = dom.getElementById('importHistoryMessage').textContent;
  check(/2 kayıt geri alındı/.test(mesaj), 'L-291b Geri alma sonucu ice aktarma penceresinde yazar', mesaj);
  check(App.setCurrentFilter({}).period === '2026-10', 'L-291c Geri alininca aktarimin degistirdigi donem eski haline doner', App.setCurrentFilter({}).period);
  const govde = functionBody(read('app.js'), 'async function applyImportedData(');
  check(/refreshImportHistory\(\)/.test(govde), 'L-291d Aktarim bitince "Son ice aktarimlar" yenilenir');
  check(/syncBookingCleaningTaskToCloud\(/.test(govde), 'L-291e Gelecek tarihli aktarilan rezervasyona planli temizlik acilir');
  check(/rememberImportPeriod\(/.test(govde), 'L-291f Aktarim donemi degistirirken eskisini hatirlar');
}

// ---------------------------------------------------------------------------
// L-293 sayac 0'dayken geri al anlamsiz hata vermez
// ---------------------------------------------------------------------------
async function L293() {
  const dom = sahteDom({ leadQuickSource: 's1', leadQuickChannel: 'Phone' });
  const App = require('../app.js');
  const ist = kur(App, { leadInterests: [] });
  global.SalesWorkflowService = require('./sales_workflow_service.js');
  const sonuc = await App.bumpLeadInterestFromQuick(-1);
  const mesaj = dom.getElementById('leadQuickMessage').textContent || dom.getElementById('leadQuickMessage').innerText;
  check(sonuc === false && !ist.yazmalar.some(k => k.tablo === 'rpc:bump_lead_interest') && /geri alınacak/.test(mesaj),
    'L-293a Sayac 0 iken geri al sunucuya gitmez, anlasilir mesaj verir', mesaj);
  delete global.SalesWorkflowService;
}

// ---------------------------------------------------------------------------
// L-294 ariza duzenleme penceresi atanan ustayi gosterir
// ---------------------------------------------------------------------------
async function L294() {
  const dom = sahteDom();
  const App = require('../app.js');
  kur(App, {
    maintenance: [{ id: 'm5', villa: 'DENE', title: 'TEST', priority: 'P2', status: 'IN_PROGRESS', assignee: '', cost: null }],
    maintenanceAssignments: [{ maintenance_ticket_id: 'm5', person_id: 'u1' }],
    operationalPeople: [{ id: 'u1', kind: 'TECHNICIAN', full_name: 'TEST Ünal Usta', is_active: true }]
  });
  App.openMaintModal('m5');
  const metin = dom.getElementById('maintAssignedTechnician').textContent;
  check(/TEST Ünal Usta/.test(metin), 'L-294a Duzenleme penceresi atanan ustayi gosterir', metin);
  check(/Not \/ dış sorumlu|Sorumlu \(not\)/.test(read('index.html')), 'L-294b Serbest "Sorumlu" alani usta atamasiyla karistirilmayacak sekilde adlandirilir');
}

// ---------------------------------------------------------------------------
// L-295 tamamlanan gorev completed_at tasir
// ---------------------------------------------------------------------------
async function L295() {
  sahteDom();
  const App = require('../app.js');
  const ist = kur(App, { operationalTasks: [{ id: 'g7', title: 'TEST görev', status: 'TODO' }] });
  await App.setOperationalTaskStatus('g7', 'DONE');
  const y = ist.yazmalar.find(k => k.tablo === 'operational_tasks' && k.islem === 'update');
  check(y && y.yuk.status === 'DONE' && typeof y.yuk.completed_at === 'string' && !Number.isNaN(Date.parse(y.yuk.completed_at)),
    'L-295a Tamamlanan gorev completed_at ile yazilir', JSON.stringify(y && y.yuk));
}

// ---------------------------------------------------------------------------
// L-289 yazdirma bitince bos sekme kapanir
// ---------------------------------------------------------------------------
async function L289() {
  sahteDom();
  const App = require('../app.js');
  kur(App, {});
  const dinleyiciler = {};
  let kapandi = false;
  const popup = {
    document: { write() {}, close() {}, images: [] },
    focus() {}, print() { if (dinleyiciler.afterprint) dinleyiciler.afterprint(); },
    close() { kapandi = true; }, addEventListener(ad, fn) { dinleyiciler[ad] = fn; }, opener: {}
  };
  global.window.open = () => popup;
  App.setCurrentPageReportForTests({ title: 'TEST rapor', sections: [], unmeasured: [], business: { name: 'TEST' } });
  App.printCurrentReport();
  check(kapandi, 'L-289a Yazdirma penceresi yazdirma bitince kapanir (about:blank kalmaz)');
}

// ---------------------------------------------------------------------------
// L-290 WhatsApp'ta ac sablonsuz sessiz kalmaz; talep duzenlemede kisi sayisi
// ---------------------------------------------------------------------------
async function L290() {
  sahteDom({ leadEditId: LEAD_1, leadMessageTemplate: '' });
  const App = require('../app.js');
  kur(App, { leads: [{ id: LEAD_1, guestName: 'TEST', phone: '05550000000', status: 'QUOTE_SENT' }], messageTemplates: [] });
  global.__sonUyari = '';
  const sonuc = App.openLeadWhatsApp();
  check(sonuc === false && /şablon/i.test(global.__sonUyari || ''), 'L-290a Sablon secilmeden "WhatsApp\'ta ac" ne yapilacagini soyler', global.__sonUyari);
  check(/id="leadPax"/.test(read('index.html')), 'L-290b Talep duzenleme penceresinde kisi sayisi alani var');
  // Kayit kisi sayisini yazar.
  sahteDom({ leadEditId: LEAD_1, leadGuest: 'TEST', leadVilla: 'DENE', leadChannel: 'Phone', leadQuote: '', leadStatus: 'QUOTE_SENT', leadLostReason: '', leadNotes: '', leadPax: '5' });
  const ist = kur(App, { leads: [{ id: LEAD_1, dbId: LEAD_1, guestName: 'TEST', guest: 'TEST', phone: '05550000000', status: 'QUOTE_SENT' }] });
  global.SalesWorkflowService = require('./sales_workflow_service.js');
  await App.saveLead({ preventDefault() {} });
  delete global.SalesWorkflowService;
  const y = ist.yazmalar.find(k => k.tablo === 'leads' && k.islem === 'update');
  check(y && y.yuk.pax === 5, 'L-290c Talep duzenleme kisi sayisini yazar', JSON.stringify(y && y.yuk.pax));

  // Sablonu olmayan isletmeye hazir teklif/takip mesaji; yalniz talebin verisi.
  const tam = { guest: 'TEST Ayşe', villa: 'DENE', checkIn: '2030-07-10', checkOut: '2030-07-14', pax: 4, quote: 48000 };
  const teklif = App.buildLeadSuggestedMessage ? App.buildLeadSuggestedMessage('lexbnb:teklif', tam) : '';
  check(/TEST Ayşe/.test(teklif) && /4 gece/.test(teklif) && /4 kişi/.test(teklif) && /48\.000/.test(teklif) && !/undefined|NaN|null/.test(teklif),
    'L-290d Teklif mesaji talebin adi, tarihi, kisi sayisi ve fiyatiyla kurulur', teklif);
  const bos = App.buildLeadSuggestedMessage ? App.buildLeadSuggestedMessage('lexbnb:teklif', { guest: '', villa: 'YOK' }) : 'x undefined';
  check(/^Merhaba,/.test(bos) && !/₺|gece|kişi|undefined|NaN|null/.test(bos), 'L-290e Bilinmeyen tarih/kisi/fiyat mesaja uydurulmaz', bos);
  const takip = App.buildLeadSuggestedMessage ? App.buildLeadSuggestedMessage('lexbnb:takip', tam) : '';
  check(/dönüşünüzü bekliyoruz/.test(takip) && !/indirim|müsait|garanti/i.test(teklif + takip), 'L-290f Takip mesaji var; isletme adina indirim/musaitlik taahhudu yok', takip);
  sahteDom({ leadEditId: LEAD_1, leadMessageTemplate: 'lexbnb:takip' });
  kur(App, { leads: [{ id: LEAD_1, guestName: 'TEST', guest: 'TEST', phone: '05550000000', status: 'QUOTE_SENT' }], messageTemplates: [] });
  global.SalesWorkflowService = require('./sales_workflow_service.js');
  let acilan = '';
  global.window = Object.assign(global.window || {}, { open: url => { acilan = url; } });
  const gitti = App.openLeadWhatsApp();
  delete global.SalesWorkflowService;
  check(gitti === true && /wa\.me|whatsapp/.test(acilan) && /bekliyoruz/.test(decodeURIComponent(acilan)), 'L-290g Sablonsuz isletmede onerilen mesaj WhatsApp\'ta acilir', acilan);
}

// ---------------------------------------------------------------------------
// L-312 pencere klavye: Esc kapatir, Tab pencere icinde doner, acilista odak iceride
// ---------------------------------------------------------------------------
async function L312() {
  const dom = sahteDom();
  const App = require('../app.js');
  let kapat = 0;
  const odak = [];
  const ogeler = ['ilk', 'orta', 'son'].map(ad => ({ ad, focus() { dom.activeElement = this; odak.push(ad); }, disabled: false, offsetParent: {}, getAttribute: () => null }));
  const kapatDugmesi = { click() { kapat++; } };
  const modal = {
    classList: { contains: c => c === 'active' },
    contains: el => ogeler.includes(el) || el === kapatDugmesi,
    querySelector: sel => (sel === '.close-btn' ? kapatDugmesi : null),
    querySelectorAll: () => ogeler
  };
  dom.querySelectorAll = sel => (/\.active/.test(sel) ? [modal] : []);
  const olay = (key, shift = false) => ({ key, shiftKey: shift, prevented: false, preventDefault() { this.prevented = true; } });
  check(typeof App.handleModalKeydown === 'function', 'L-312a Pencere klavye isleyicisi var');
  if (typeof App.handleModalKeydown !== 'function') return;
  const esc = olay('Escape');
  App.handleModalKeydown(esc);
  check(kapat === 1 && esc.prevented, 'L-312b Esc acik pencereyi kapatir');
  dom.activeElement = ogeler[2];
  const tab = olay('Tab');
  App.handleModalKeydown(tab);
  check(tab.prevented && odak[odak.length - 1] === 'ilk', 'L-312c Son ogede Tab pencerenin ilk ogesine doner (odak arka sayfaya kacmaz)');
  dom.activeElement = ogeler[0];
  const geri = olay('Tab', true);
  App.handleModalKeydown(geri);
  check(geri.prevented && odak[odak.length - 1] === 'son', 'L-312d Ilk ogede Shift+Tab son ogeye doner');
  dom.activeElement = { ad: 'arka sayfa' };
  const disari = olay('Tab');
  App.handleModalKeydown(disari);
  check(disari.prevented && odak[odak.length - 1] === 'ilk', 'L-312e Odak pencere disindaysa Tab pencereye girer');
  odak.length = 0;
  App.focusModalOnOpen(modal);
  check(odak[0] === 'ilk', 'L-312f Pencere acilinca odak ilk alana tasinir');
  check(/installModalKeyboardSupport\(\)/.test(read('app.js')), 'L-312g Klavye destegi acilista kurulur');
}

// ---------------------------------------------------------------------------
// L-311 bildirim akisi: bugunku giris/cikis, geciken gorev, saati gecmis takip
// ---------------------------------------------------------------------------
async function L311() {
  const NF = require('./notification_feed.js');
  const girdi = {
    role: 'owner', today: '2026-10-26', now: '2026-10-26T08:00:00Z', villas: { DENE: { name: 'Deneme Evi' } },
    bookings: [
      { id: 'b1', guest: 'TEST Giriş', villa: 'DENE', checkIn: '2026-10-26', checkOut: '2026-10-28', status: 'CONFIRMED' },
      { id: 'b2', guest: 'TEST İçeride', villa: 'DENE', checkIn: '2026-10-26', checkOut: '2026-10-27', status: 'CHECKED_IN' },
      { id: 'b3', guest: 'TEST Çıkış', villa: 'DENE', checkIn: '2026-10-24', checkOut: '2026-10-26', status: 'CHECKED_IN' },
      { id: 'b4', guest: 'TEST İptal', villa: 'DENE', checkIn: '2026-10-26', checkOut: '2026-10-28', status: 'CANCELLED' }
    ],
    operationalTasks: [
      { id: 't1', title: 'TEST geciken', status: 'TODO', due_at: '2026-10-25T10:00:00Z' },
      { id: 't2', title: 'TEST bitmiş', status: 'DONE', due_at: '2026-10-25T10:00:00Z' },
      { id: 't3', title: 'TEST ileride', status: 'TODO', due_at: '2026-10-27T10:00:00Z' }
    ],
    followUps: [{ id: 'l1', guestName: 'TEST Takip', nextFollowUpAt: '2026-10-26T06:00:00Z' }],
    followUpDate: ts => String(ts).slice(0, 10)
  };
  const olaylar = NF.deriveNotifications(girdi);
  const anahtarlar = olaylar.map(o => o.event_key);
  check(anahtarlar.includes('stay_arrival:b1') && !anahtarlar.includes('stay_arrival:b2') && !anahtarlar.includes('stay_arrival:b4'),
    'L-311a Bugun girisi beklenen rezervasyon bildirimi uretilir (giris yapilmis ve iptal haric)', JSON.stringify(anahtarlar));
  check(anahtarlar.includes('stay_departure:b3'), 'L-311b Bugun cikisi beklenen rezervasyon bildirimi uretilir');
  check(anahtarlar.includes('task_overdue:t1') && !anahtarlar.some(k => /t2|t3/.test(k)), 'L-311c Suresi gecmis acik genel gorev bildirimi uretilir');
  const takip = olaylar.find(o => /^lead_followup/.test(o.event_key));
  check(takip && takip.severity === 'WARNING' && /geçti/.test(takip.message), 'L-311d Saati gecmis takip "bugun" INFO degil, gecti uyarisidir', JSON.stringify(takip));
  check(NF.TURLER.some(t => t.type === 'stay_arrival') && NF.TURLER.some(t => t.type === 'task_overdue') && !NF.TURLER.find(t => t.type === 'revenue_opportunity').detail.includes('1–4'),
    'L-311e Bildirim katalogu yeni olaylari ve guncel bos gece tanimini yazar');
  check(/bookings: data\.bookings/.test(functionBody(read('app.js'), 'function buildNotificationFeedInput(')) && /operationalTasks/.test(functionBody(read('app.js'), 'function buildNotificationFeedInput(')),
    'L-311f Uygulama rezervasyon ve gorevleri bildirim akisina verir');
}

// ---------------------------------------------------------------------------
// L-286 ham kod / Ingilizce gorunumler
// ---------------------------------------------------------------------------
async function L286() {
  const R = require('./report_engine.js');
  check(['gross', 'deductions', 'remaining'].every(k => R.LABELS[k] && !/^[a-z]+$/.test(R.LABELS[k][0])), 'L-286a Rezervasyon raporu ozetinde Ingilizce anahtar yok');
  const E2 = require('./finance_import_engine.js');
  const r = E2.validateBookingRows([{ V: 'Deneme Evi', M: 'TEST', G: '2026-12-10', C: '2026-12-12', B: '1000', K: '2', N: 'Tripadvisor' }],
    { property: 'V', guest: 'M', checkIn: 'G', checkOut: 'C', gross: 'B', pax: 'K', channel: 'N' },
    { properties: [{ id: PROP_A, slug: 'DENE', key: 'DENE', name: 'Deneme Evi' }], channels: [{ code: 'CUSTOM_595340EB05B4', displayName: 'TEST Kanal' }] });
  const msj = (r.errors[0] && r.errors[0].errors.join(' ')) || '';
  check(/TEST Kanal/.test(msj) && !/CUSTOM_/.test(msj), 'L-286b Aktarim kanal hatasi kanal adlarini listeler, ham kodu degil', msj);
  sahteDom();
  const App = require('../app.js');
  kur(App, {});
  check(typeof App.leadChannelLabel === 'function' && App.leadChannelLabel('Phone') === 'Telefon', 'L-286c Talep kanali "Phone" degil "Telefon" yazilir');
  const src = read('app.js');
  check(!src.includes("escapeHtml(task.status || 'TODO')"), 'L-286d Gorev durumu ham TODO yazilmaz');
  check(!src.includes('sourceMetrics: [`Durum: ${l.status}`'), 'L-286e Bugun kartinda talep durumu ham QUOTE_SENT yazilmaz');
  check(/kullaniciMesaji\(err\.message \|\| 'Gider kaydedilemedi\.'\)/.test(src), 'L-286f Gider kayit hatasi "TypeError: Failed to fetch" yerine anlasilir mesaj');
  check(/bu adla bir kanal zaten var/.test(src), 'L-286g Ayni adli kanal hatasi ham "duplicate key" degil');
  check(/createdAt: row\.createdAt \? formatTrDate/.test(src), 'L-286h Satis raporunda ISO zaman damgasi yok');
}

// ---------------------------------------------------------------------------
// L-285 ChatGPT metinleri: Turkce etiketli, yuvarlanmis rapor; huni sorusu veri tasir
// ---------------------------------------------------------------------------
async function L285() {
  const P = require('./chatgpt_prompt_engine.js');
  const rapor = { title: 'Finans raporu', subtitle: 'Ekim 2026 · Tüm mülkler',
    summary: { netRoomRevenue: 89250, totalOpex: 28004.059999999998 },
    metrics: [{ label: 'Net konaklama geliri', value: 89250, type: 'money' }, { label: 'Toplam OPEX', value: 28004.059999999998, type: 'money' },
      { label: 'CAPEX', value: 20000, type: 'money' }, { label: 'Satılan gece', value: 8, type: 'int' }, { label: 'ADR', value: 11156.25, type: 'money' }] };
  const p = P.buildPrompt({ kind: 'PAGE_REPORT', today: '2026-10-26', question: 'Bu raporu yorumla.', context: { report: rapor } }).prompt;
  check(/Toplam OPEX: 28\.004,06 ₺/.test(p) && /CAPEX: 20\.000 ₺/.test(p) && /Satılan gece: 8/.test(p) && !/totalOpex|28004\.05/.test(p),
    'L-285a Rapor metni Turkce etiketli, kurusa yuvarlanmis tum KPI kalemlerini tasir', p);
  const R = require('./report_engine.js');
  check(/metrics/.test(read('core/report_engine.js').match(/chatGptContext: \{[^}]*\}/)[0]), 'L-285b Rapor motoru ChatGPT baglamina KPI kalemlerini verir');
  const f = P.buildPrompt({ kind: 'FUNNEL_TEST_QUESTION', today: '2026-10-26', question: 'Değişiklik işe yaradı mı?', context: {
    testName: 'Kapak fotoğrafı', changedOn: '2026-10-10', verdict: 'Yetersiz veri',
    snapshots: [{ label: 'Airbnb · aaa · 01.10–10.10', impressions: 1000, listingViews: 100, bookings: 2, ctr: 10, conversion: 2 }] } }).prompt;
  check(/Gösterim 1\.000/.test(f) && /tıklama %10/.test(f) && /Kapak fotoğrafı/.test(f), 'L-285c Huni sorusu deney ve snapshot verisini tasir', f);
  // L-285d: "Onceki kapak testini sor" dugmesi sadelikte kalkti (21.11.2026);
  // yeni Airbnb performans kayitlarini gormuyordu. Istem turu motorda durur.
  check(!/function openFunnelTestQuestion\(/.test(read('app.js')), 'L-285d Eski kapak testi dugmesi ve fonksiyonu yok');
}

// ---------------------------------------------------------------------------
// GOREV-DUZENLE: Operasyon gorevi duzenleme ekrani (kullanici, 02.11.2026).
// Gorev yalniz baslikla acilip atanabiliyor, tamamlanip iptal edilebiliyordu;
// baslik, aciklama, mulk, oncelik, son tarih ve durum degistirilemiyordu.
// ---------------------------------------------------------------------------
async function GorevDuzenle() {
  const GOREV = 'aaaaaaaa-0000-4000-8000-00000000a001';
  const KISI = 'bbbbbbbb-0000-4000-8000-000000000001';
  const temel = () => ({
    operationalPeople: [{ id: 'p1', user_id: KISI, full_name: 'Ayşe Usta', kind: 'TECHNICIAN', is_active: true }],
    operationalTasks: [{ id: GOREV, title: 'Havuz kontrolü', description: null, property_id: null, task_type: 'GENERAL', status: 'TODO', priority: 'MEDIUM', assigned_to: null, due_at: null, checklist: {} }]
  });

  let dom = sahteDom();
  const App = require('../app.js');
  let ist = kur(App, temel());
  check(App.openOperationalTaskModal(GOREV) === true && dom.getElementById('opTaskTitle').value === 'Havuz kontrolü' && dom.getElementById('opTaskEditId').value === GOREV,
    'GD-a Duzenle formu gorevin mevcut degerleriyle acilir');
  dom.getElementById('opTaskTitle').value = 'Havuz pompası kontrolü';
  dom.getElementById('opTaskDesc').value = 'Filtreyi de değiştir';
  dom.getElementById('opTaskVilla').value = 'DENE';
  dom.getElementById('opTaskPriority').value = 'HIGH';
  dom.getElementById('opTaskStatus').value = 'IN_PROGRESS';
  dom.getElementById('opTaskAssignee').value = KISI;
  dom.getElementById('opTaskDueDate').value = '2026-11-05';
  dom.getElementById('opTaskDueTime').value = '';
  await App.saveOperationalTask({ preventDefault() {} });
  const guncelleme = ist.yazmalar.find(k => k.tablo === 'operational_tasks' && k.islem === 'update');
  const y = (guncelleme && guncelleme.yuk) || {};
  check(y.title === 'Havuz pompası kontrolü' && y.description === 'Filtreyi de değiştir' && y.property_id === PROP_A
    && y.priority === 'HIGH' && y.status === 'IN_PROGRESS' && y.assigned_to === KISI && y.due_at === '2026-11-05T23:59:00+03:00',
    'GD-b Kayit tum alanlari gorev satirina yazar', JSON.stringify(y));
  check(guncelleme && guncelleme.filtre.some(([c, v]) => c === 'id' && v === GOREV) && guncelleme.filtre.some(([c, v]) => c === 'tenant_id' && v === TENANT),
    'GD-c Guncelleme gorev ve kiraci kimligiyle sinirli', JSON.stringify(guncelleme && guncelleme.filtre));
  const parca = App.operationalTaskDueParts('2026-11-05T23:59:00+03:00');
  const saatli = App.operationalTaskDueParts('2026-11-05T09:30:00+03:00');
  check(parca.date === '2026-11-05' && parca.time === '' && saatli.time === '09:30',
    'GD-d Son tarih Istanbul saatine gore forma geri okunur', JSON.stringify({ parca, saatli }));

  // Kapali gorev yeniden acilir; kapanis izi temizlenir. DONE formdan gecmez.
  const kapali = App.buildOperationalTaskPatch({ title: 'X', status: 'TODO' }, { status: 'DONE' });
  check(kapali.patch.status === 'TODO' && kapali.patch.completed_at === null && kapali.patch.completed_by === null && kapali.reopened === true,
    'GD-e Kapali gorev acik duruma alininca yeniden acilir', JSON.stringify(kapali));
  const tamam = App.buildOperationalTaskPatch({ title: 'X', status: 'DONE' }, { status: 'TODO' });
  check(tamam.patch.status === 'TODO' && !('completed_at' in tamam.patch),
    'GD-f Tamamlama formdan gecmez (kontrol listesi korumasi Tamamla dugmesinde)', JSON.stringify(tamam));
  const yabanci = App.buildOperationalTaskPatch({ title: 'X', assignedTo: 'cccccccc-0000-4000-8000-000000000009' }, { status: 'TODO' });
  check(!!yabanci.error, 'GD-g Saha ekibinde olmayan kisiye atanamaz', JSON.stringify(yabanci));
  const saatTek = App.buildOperationalTaskPatch({ title: 'X', dueTime: '10:00' }, { status: 'TODO' });
  check(!!saatTek.error, 'GD-h Tarihsiz saat reddedilir', JSON.stringify(saatTek));

  // Bos baslik yazmaz.
  dom = sahteDom();
  ist = kur(App, temel());
  App.openOperationalTaskModal(GOREV);
  dom.getElementById('opTaskTitle').value = '   ';
  const bos = await App.saveOperationalTask({ preventDefault() {} });
  check(bos === false && !ist.yazmalar.some(k => k.tablo === 'operational_tasks'), 'GD-i Bos baslik kaydedilmez');

  // Yeni gorev ayni formdan, mulke bagli acilir.
  dom = sahteDom();
  ist = kur(App, temel());
  App.openOperationalTaskModal();
  dom.getElementById('opTaskTitle').value = 'Klima filtresi';
  dom.getElementById('opTaskVilla').value = 'SEYIR';
  dom.getElementById('opTaskStatus').value = 'TODO';
  dom.getElementById('opTaskPriority').value = 'LOW';
  await App.saveOperationalTask({ preventDefault() {} });
  const ekleme = ist.yazmalar.find(k => k.tablo === 'operational_tasks' && k.islem === 'insert');
  check(ekleme && ekleme.yuk.title === 'Klima filtresi' && ekleme.yuk.property_id === PROP_B && ekleme.yuk.tenant_id === TENANT && ekleme.yuk.source === 'MANUAL',
    'GD-j Yeni gorev formdan mulke bagli yazilir', JSON.stringify(ekleme && ekleme.yuk));

  // Silme yalniz bu gorevi siler.
  dom = sahteDom();
  ist = kur(App, temel());
  App.openOperationalTaskModal(GOREV);
  await App.deleteOperationalTaskFromModal();
  const silme = ist.yazmalar.find(k => k.tablo === 'operational_tasks' && k.islem === 'delete');
  check(silme && silme.filtre.some(([c, v]) => c === 'id' && v === GOREV), 'GD-k Sil yalniz secili gorevi siler', JSON.stringify(silme && silme.filtre));

  // Liste: Duzenle dugmesi yonetebilen rolde var, satis rolunde yok.
  dom = sahteDom();
  kur(App, temel());
  App.setOperationsView('tasks');
  // Sadelik 4. tur: gorev Notion tarzi sayfadir; liste satiri sayfayi acar, ayrintilar sayfanin altinda.
  const listeHtml = dom.getElementById('opsCombinedContainer').innerHTML;
  App.openOperationalTaskPage(GOREV);
  const sahipHtml = dom.getElementById('opsCombinedContainer').innerHTML;
  check(/openOperationalTaskPage\(decodeURIComponent/.test(listeHtml) && /\+ Yeni sayfa/.test(listeHtml)
    && /openOperationalTaskModal\(decodeURIComponent/.test(sahipHtml) && /id="tpTitle"/.test(sahipHtml),
  'GD-l Gorev listesi sayfa acar; Yeni sayfa ve Ayrintilar dugmesi var');
  App.closeOperationalTaskPage();
  dom = sahteDom();
  kur(App, temel(), 'sales');
  App.setOperationsView('tasks');
  App.openOperationalTaskPage(GOREV);
  const satisHtml = dom.getElementById('opsCombinedContainer').innerHTML;
  App.closeOperationalTaskPage();
  check(!/openOperationalTaskModal/.test(satisHtml) && !/\+ Yeni sayfa/.test(satisHtml) && /id="tpTitle"[^>]*readonly/.test(satisHtml),
    'GD-m Operasyon yetkisi olmayan rol sayfayi salt okunur gorur, duzenleme dugmesi yok');
  check(App.openOperationalTaskModal(GOREV) === false, 'GD-n Yetkisiz rol formu acamaz');
  App.setOperationsView('cleaning');
}

// ---------------------------------------------------------------------------
// L-287 bulguda adi gecen akislar ham tarayici kutusu yerine uygulama penceresi kullanir
// ---------------------------------------------------------------------------
async function L287() {
  const src = read('app.js');
  const akislar = ['async function createGeneralOperationalTask(', 'async function resolveMaintenanceFromOperations('];
  akislar.forEach(imza => {
    const govde = functionBody(src, imza);
    check(govde && !/[^.\w]prompt\(|[^.\w]confirm\(/.test(govde) && /uiAskText|uiAskConfirm/.test(govde), `L-287 ${imza.replace('async function ', '').replace('(', '')} uygulama penceresi kullanir`);
  });
  const kayit = functionBody(src, 'async function saveBooking(');
  check(!/alert\('✅ Rezervasyon başarıyla kaydedildi!'/.test(kayit), 'L-287d Rezervasyon basari mesaji ham alert degil');
  check(/core\/ui_dialog\.js\?v=/.test(read('index.html')) && read('index.html').indexOf('core/ui_dialog.js') < read('index.html').indexOf('src="app.js'), 'L-287e Pencere modulu app.js\'ten once yuklenir');
  // Node'da yerel kutuya duser; davranis korunur.
  sahteDom();
  const App = require('../app.js');
  const ist = kur(App, {});
  global.prompt = () => 'TEST görev';
  await App.createGeneralOperationalTask();
  check(ist.yazmalar.some(k => k.tablo === 'operational_tasks' && k.islem === 'insert' && k.yuk.title === 'TEST görev'), 'L-287f Genel gorev basligi pencereden alinip yazilir');
  delete global.prompt;

  // Kalan tum akislar (MVP oncesi, 27.10): uygulama ve modullerde ham kutu kalmaz.
  // Yalniz pencere yardimcilarinin Node yedegi yerel kutuyu cagirir.
  const hamKutu = /(^|[^.\w'"`])(alert|confirm|prompt)\(/;
  const izinli = /function uiAsk|function uiNotify|typeof alert === 'function'\) alert\(metin\)|typeof prompt === 'function' \? prompt\(options|typeof confirm === 'function' \? confirm\(o\.message|root\.(alert|confirm|prompt)\(/;
  const kalanlar = [];
  ['app.js', ...fs.readdirSync(path.join(__dirname)).filter(f => f.endsWith('.js') && !/_tests?\.js$|_scan\.js$/.test(f)).map(f => 'core/' + f)].forEach(dosya => {
    read(dosya).split('\n').forEach((satir, i) => {
      const kod = satir.replace(/\r$/, '').replace(/\/\/.*$/, '');
      if (hamKutu.test(kod) && !izinli.test(kod) && !/^\s*\*/.test(satir)) kalanlar.push(`${dosya}:${i + 1}`);
    });
  });
  check(kalanlar.length === 0, 'L-287g Uygulamada ham alert/confirm/prompt kalmadi', kalanlar.slice(0, 12).join(', ') + (kalanlar.length > 12 ? ` (+${kalanlar.length - 12})` : ''));
  check(/function uiNotify\(/.test(src) && /showToast\(metin/.test(src.slice(src.indexOf('function uiNotify('), src.indexOf('\n}\n', src.indexOf('function uiNotify(')))), 'L-287h Kisa bildirim seride, uzun bildirim pencereye gider');
  let soruldu = 0;
  delete global.confirm;
  const yedekEvet = await App.uiAskConfirm('X');
  const yedekHayir = await App.uiAskConfirm({ message: 'X', fallback: false });
  global.confirm = () => { soruldu++; return false; };
  const ret = await App.uiAskConfirm('X');
  delete global.confirm;
  check(yedekEvet === true && yedekHayir === false && ret === false && soruldu === 1, 'L-287i Onay yedegi eski davranisi korur (kutu yoksa devam; "fallback:false" yerde durur)');
}

// ---------------------------------------------------------------------------
// L-288 mobil: dokunma hedefleri, renk kutucugu, FAB altinda bosluk, aktif sekme gorunur
// ---------------------------------------------------------------------------
async function L288() {
  const css = read('style.css');
  const blok = (css.match(/\/\* L-288[\s\S]*?\/\* \/L-288 \*\//) || [''])[0];
  check(/\.btn-sm[^{]*\{[^}]*min-height:\s*(3[6-9]|4\d)px/.test(blok) && /select[^{]*\{[^}]*min-height:\s*(3[6-9]|4\d)px/.test(blok),
    'L-288a Telefonda kucuk dugme ve donem/portfoy secicileri en az 36 px');
  check(/\.lex-cp__swatch\s*\{[^}]*width:\s*(2[8-9]|3\d)px/.test(blok), 'L-288b Renk secicideki hazir renk telefonda en az 28 px (WCAG 24 ustu)');
  check(/padding-bottom:[^;]*(7\d|8\d|9\d)px/.test(blok), 'L-288c Hizli rezervasyon dugmesi alttaki karti ortmez (alt bosluk)');
  check(/help-tabs-nav[\s\S]{0,200}mask-image/.test(blok), 'L-288d Rehber sekmeleri kaydirilabilir oldugunu gosterir');
  const src = read('app.js');
  check(/scrollIntoView\(\{[^}]*inline: 'center'/.test(functionBody(src, 'function switchTab(')), 'L-288e Aktif sekme seritte gorunur kaydirilir');
  check(/scrollIntoView\(\{[^}]*inline: 'center'/.test(functionBody(src, 'function switchHelpTab(')), 'L-288f Rehberde secilen sekme gorunur kaydirilir');
  // 11 px alti yazi kalmaz (telefonda okunmuyordu: Rezervasyonlar 42, Finans 19 oge).
  const kucuk = /font-size:\s*(([0-9]|10)(\.\d+)?px|0?\.([0-5]\d*|6[0-8]\d*)r?em)\b/;
  const kucukler = [];
  ['style.css', 'index.html', 'app.js', ...fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && !/_tests?\.js$/.test(f)).map(f => 'core/' + f)].forEach(dosya => {
    read(dosya).split('\n').forEach((satir, i) => { if (kucuk.test(satir)) kucukler.push(`${dosya}:${i + 1}`); });
  });
  check(kucukler.length === 0, 'L-288g 11 px altinda yazi boyutu kalmadi', kucukler.slice(0, 10).join(', ') + (kucukler.length > 10 ? ` (+${kucukler.length - 10})` : ''));
}

// ---------------------------------------------------------------------------
// L-301 (M89) Baglantisiz rezervasyon karti tiklaninca misafir ekleme paneli acilir
// ---------------------------------------------------------------------------
async function L301() {
  const html = read('index.html');
  const kart = (html.match(/<div class="kpi-card[^"]*"[^>]*>(?:(?!<\/div><\/div>)[\s\S])*guestKpiUnlinked/) || [''])[0];
  check(/data-onclick="openGuestUnlinkedPanel\(event\)"/.test(kart) && /role="button"/.test(kart) && /tabindex="0"/.test(kart),
    'L-301a "Baglantisiz rez." karti tiklanabilir ve klavyeyle acilir', kart.slice(0, 200));
  check(/'openGuestUnlinkedPanel'/.test(read('core/action_dispatch.js')), 'L-301b Eylem izin listesinde');
  const dom = sahteDom();
  const App = require('../app.js');
  kur(App, { bookings: [{ id: BOOK_1, villa: 'DENE', propertyId: PROP_A, guest: 'TEST Bağsız', checkIn: '2026-11-10', checkOut: '2026-11-12', gross: 1000, pax: 2, status: 'CONFIRMED', phone: '05550000009' }] });
  const panel = dom.getElementById('guestUnlinkedPanel');
  panel.hidden = true;
  App.openGuestUnlinkedPanel({ type: 'click' });
  check(panel.hidden === false && /guestLinkName_0/.test(panel.innerHTML) && /linkUnlinkedBookingGuest\(0\)/.test(panel.innerHTML),
    'L-301c Karta tiklayinca panel acilir; satirdan misafir bilgisi girilip baglanir', panel.innerHTML.slice(0, 200));
  App.openGuestUnlinkedPanel({ type: 'click' });
  check(panel.hidden === false, 'L-301d Karta ikinci tiklama paneli kapatmaz (acik kalir)');
  const dom2 = sahteDom();
  kur(App, { bookings: [{ id: BOOK_2, villa: 'DENE', propertyId: PROP_A, guest: 'TEST', checkIn: '2026-11-10', checkOut: '2026-11-12', gross: 1000, pax: 2, status: 'CONFIRMED' }] }, 'viewer');
  App.openGuestUnlinkedPanel({ type: 'click' });
  check(dom2.getElementById('guestUnlinkedPanel').innerHTML === '', 'L-301e Izleyici rolunde panel acilmaz (yazma yetkisi yok)');
  const tus = { type: 'keydown', key: 'a' };
  check(App.openGuestUnlinkedPanel(tus) === false, 'L-301f Klavyede yalniz Enter/Bosluk paneli acar');
}

// ---------------------------------------------------------------------------
// L-271 KVKK: misafir profili arayuzden kalici silinir (phase105 RPC)
// ---------------------------------------------------------------------------
async function L271() {
  const GUEST = '77777777-7777-4777-8777-777777777771';
  const html = read('index.html');
  check(/id="guestProfileEraseBtn"[^>]*data-onclick="eraseGuestPersonalData\(\)"/.test(html), 'L-271a Misafir profilinde KVKK silme dugmesi var');
  check(/'eraseGuestPersonalData'/.test(read('core/action_dispatch.js')), 'L-271b Eylem izin listesinde');
  sahteDom({ guestProfileId: GUEST });
  const App = require('../app.js');
  let ist = kur(App, { guests: [{ id: GUEST, firstName: 'TEST', lastName: 'Kvkk', phone: '+905551230105' }] }, 'owner',
    { rpc: ad => (ad === 'erase_guest_personal_data' ? { success: true, bookings: 2, leads: 1, messages: 0, notifications: 1 } : []) });
  global.prompt = () => 'MISAFIRI SIL';
  const sonuc = await App.eraseGuestPersonalData();
  const cagri = ist.yazmalar.find(k => k.tablo === 'rpc:erase_guest_personal_data');
  check(sonuc === true && cagri && cagri.yuk.p_guest_id === GUEST && cagri.yuk.p_tenant_id === TENANT && cagri.yuk.p_confirm === 'MISAFIRI SIL',
    'L-271c Onay metni yazilinca silme RPC\'si dogru kiraci ve misafirle cagrilir', JSON.stringify(cagri && cagri.yuk));
  // Onay metni yanlissa cagrilmaz.
  sahteDom({ guestProfileId: GUEST });
  ist = kur(App, { guests: [{ id: GUEST, firstName: 'TEST' }] });
  global.prompt = () => 'sil';
  await App.eraseGuestPersonalData();
  check(!ist.yazmalar.some(k => k.tablo === 'rpc:erase_guest_personal_data'), 'L-271d Onay metni yazilmadan silinmez');
  // Satis rolu silemez.
  sahteDom({ guestProfileId: GUEST });
  ist = kur(App, { guests: [{ id: GUEST, firstName: 'TEST' }] }, 'sales');
  global.prompt = () => 'MISAFIRI SIL';
  await App.eraseGuestPersonalData();
  check(!ist.yazmalar.some(k => k.tablo === 'rpc:erase_guest_personal_data'), 'L-271e Satis rolu silme cagirmaz');
  // Goc yoksa acikca soylenir.
  sahteDom({ guestProfileId: GUEST });
  ist = kur(App, { guests: [{ id: GUEST, firstName: 'TEST' }] });
  ist.rpc = async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.erase_guest_personal_data' } });
  global.__sonUyari = '';
  await App.eraseGuestPersonalData();
  check(/phase105/.test(global.__sonUyari || ''), 'L-271f phase105 uygulanmadiysa bunu soyler', global.__sonUyari);
  delete global.prompt;
}

// ---------------------------------------------------------------------------
// L-281 (devam) huni snapshot'i yonetimce silinir (phase105)
// ---------------------------------------------------------------------------
async function L281b() {
  // Huni snapshot listesi sadelik turunda kalkti (21.11.2026); silme dugmesi de yok.
  check(!/data-marketing-delete-snapshot/.test(read('core/marketing_ui.js')), 'L-281d Eski snapshot listesi ve silme yolu kalmadi');
}

// ---------------------------------------------------------------------------
// L-277 sablon turu secilir; pazarlama izin kapisi calisir; yeni sablon hemen gorunur
// ---------------------------------------------------------------------------
async function L277() {
  const GUEST = '77777777-7777-4777-8777-777777777772';
  // Sablon sayfasi (Notion, 22.11.2026) JS ile cizilir.
  check(/<select name="message_type"[^>]*>[\s\S]{0,300}value="MARKETING"/.test(read('app.js')), 'L-277a Sablon sayfasinda tur (islemsel/pazarlama) secilir');
  const App = require('../app.js');
  const form = { elements: { name: { value: 'TEST Kampanya' }, body: { value: 'Merhaba {{guest_name}}' }, message_type: { value: 'MARKETING' } }, reset() {} };
  sahteDom();
  const yeni = { id: 'tm1', name: 'TEST Kampanya', body: 'Merhaba {{guest_name}}', channel: 'WHATSAPP', lifecycle_stage: 'MANUAL', message_type: 'MARKETING', is_active: true };
  const ist = kur(App, { messageTemplates: [] }, 'owner', {
    cevap: k => (k.tablo === 'message_templates' && k.islem === 'select' ? { data: [yeni], error: null } : null)
  });
  await App.createSettingsMessageTemplate({ preventDefault() {}, currentTarget: form });
  const yaz = ist.yazmalar.find(k => k.tablo === 'message_templates' && k.islem === 'insert');
  check(yaz && (Array.isArray(yaz.yuk) ? yaz.yuk[0] : yaz.yuk).message_type === 'MARKETING', 'L-277b Secilen tur kaydedilir', JSON.stringify(yaz && yaz.yuk));
  check((App.getAppData().messageTemplates || []).some(t => t.id === 'tm1'), 'L-277c Yeni sablon esitleme beklemeden talep/misafir penceresinde gorunur');
  // Misafir rehberinden pazarlama mesaji: izin yoksa acilmaz, varsa WhatsApp acilir.
  let acilan = null;
  global.window.open = url => { acilan = url; return {}; };
  sahteDom({ guestProfileId: GUEST, guestMarketingTemplate: 'tm1' });
  kur(App, { messageTemplates: [yeni], guests: [{ id: GUEST, firstName: 'TEST', phone: '+905551230106', marketingOptIn: false, allowWhatsapp: true }] });
  global.__sonUyari = '';
  check(App.sendGuestMarketingMessage() === false && acilan === null && /izni|izin/i.test(global.__sonUyari || ''), 'L-277d Kampanya izni yoksa pazarlama mesaji acilmaz (izin kapisi)', global.__sonUyari);
  sahteDom({ guestProfileId: GUEST, guestMarketingTemplate: 'tm1' });
  kur(App, { messageTemplates: [yeni], guests: [{ id: GUEST, firstName: 'TEST', phone: '+905551230106', marketingOptIn: true, allowWhatsapp: true }] });
  check(App.sendGuestMarketingMessage() === true && /wa\.me|whatsapp/.test(String(acilan)) && /TEST/.test(decodeURIComponent(String(acilan))), 'L-277e Izinli misafire pazarlama mesaji WhatsApp\'ta acilir', String(acilan));
}

// ---------------------------------------------------------------------------
// L-300 urun karari (27.10): 0 TL ve kapasite asimi onayla, komisyon en fazla
// %50; Rezervasyonlar ust donem/mulk secimiyle ayni
// ---------------------------------------------------------------------------
async function L300() {
  sahteDom();
  const App = require('../app.js');
  kur(App);
  const w0 = App.bookingSaveWarnings ? App.bookingSaveWarnings({ gross: 0, pax: 2, villa: 'DENE' }) : [];
  check(w0.length === 1 && /0 TL/.test(w0[0]), 'L-300a 0 TL rezervasyon uyari ile onaya gelir', JSON.stringify(w0));
  const wK = App.bookingSaveWarnings ? App.bookingSaveWarnings({ gross: 1000, pax: 7, villa: 'DENE' }) : [];
  check(wK.length === 1 && /7/.test(wK[0]) && /6/.test(wK[0]), 'L-300b Kapasite asimi (7/6) uyari ile onaya gelir', JSON.stringify(wK));
  const wOk = App.bookingSaveWarnings ? App.bookingSaveWarnings({ gross: 1000, pax: 6, villa: 'DENE' }) : null;
  const wBilinmez = App.bookingSaveWarnings ? App.bookingSaveWarnings({ gross: 1000, pax: 20, villa: 'YOK' }) : null;
  check(Array.isArray(wOk) && wOk.length === 0 && Array.isArray(wBilinmez) && wBilinmez.length === 0,
    'L-300c Kapasite icinde ya da kapasitesi bilinmeyen mulkte uyari yok');

  let soruldu = 0;
  global.confirm = () => { soruldu++; return false; };
  const iptal = App.confirmBookingWarnings ? await App.confirmBookingWarnings(w0) : true;
  const bos = App.confirmBookingWarnings ? await App.confirmBookingWarnings([]) : false;
  check(iptal === false && bos === true && soruldu === 1, 'L-300d Uyari onaylanmazsa kayit yapilmaz; uyari yoksa sorulmaz');
  global.confirm = () => true;
  const kaydet = functionBody(read('app.js'), 'async function saveBooking(');
  const wa = functionBody(read('app.js'), 'async function saveWaAsBooking(');
  check(/bookingSaveWarnings\(/.test(kaydet) && /confirmBookingWarnings\(/.test(kaydet) && /confirmBookingWarnings\(/.test(wa),
    'L-300e Rezervasyon formu ve WhatsApp yolu uyari kapisindan gecer');

  // Komisyon en fazla brutun %50'si: tum kayit yollari createBooking/updateBooking'den gecer.
  let hata = null;
  try { await App.createBooking({ villa: 'DENE', guest: 'TEST Komisyon', checkIn: '2030-01-10', checkOut: '2030-01-12', gross: 10000, otaComm: 6000, pax: 2, status: 'CONFIRMED' }); } catch (e) { hata = e; }
  check(hata && /%50/.test(hata.message), 'L-300f Brutun %50sinden buyuk komisyon reddedilir', hata && hata.message);
  check(App.bookingCommissionError && App.bookingCommissionError(10000, 5000) === null && App.bookingCommissionError(0, 0) === null,
    'L-300g %50 ve alti komisyon kabul');
  let kanalHata = null;
  try { await App.saveTenantBookingChannel({ displayName: 'TEST Kanal', channelType: 'OTA', defaultCommissionRate: 60 }); } catch (e) { kanalHata = e; }
  check(kanalHata && /50/.test(kanalHata.message), 'L-300h Kanal varsayilan komisyonu %50yi asamaz', kanalHata && kanalHata.message);
  check(/id="resCommissionRate"[^>]*max="50"/.test(read('index.html')) && /id="newBookingChannelRate"[^>]*max="50"/.test(read('index.html')),
    'L-300i Formlar %50 ustunu tarayicida da reddeder');

  // Rezervasyonlar ust donem ve mulk secimini izler; burada degisen secim ustte de degisir.
  const dom = sahteDom();
  kur(App);
  App.setCurrentFilter({ period: '2026-11', villa: 'DENE', startDate: '2026-11-01', endDate: '2026-11-30' });
  if (App.adoptGlobalFilterForReservations) App.adoptGlobalFilterForReservations();
  const r1 = App.getReservationListRange ? App.getReservationListRange() : {};
  check(r1.start === '2026-11-01' && r1.end === '2026-11-30' && dom.getElementById('rezVillaFilter').value === 'DENE',
    'L-300j Rezervasyonlar ustteki donemi ve mulku alir', JSON.stringify(r1) + ' ' + dom.getElementById('rezVillaFilter').value);
  App.stepReservationPeriod(1);
  const f = App.setCurrentFilter({});
  check(f.period === '2026-12' && f.startDate === '2026-12-01' && f.endDate === '2026-12-31' && f.villa === 'DENE',
    'L-300k Rezervasyonlarda degisen ay ustteki secime yazilir (Finans ayni donemi gosterir)', JSON.stringify(f));
  App.setCurrentFilter({ period: 'CUSTOM', villa: 'ALL', startDate: '2026-10-20', endDate: '2026-11-30' });
  App.adoptGlobalFilterForReservations && App.adoptGlobalFilterForReservations();
  const r2 = App.getReservationListRange ? App.getReservationListRange() : {};
  check(r2.start === '2026-10-20' && r2.end === '2026-11-30' && dom.getElementById('rezVillaFilter').value === 'ALL',
    'L-300l Ozel aralik ve tum portfoy de alinir', JSON.stringify(r2));
  check(/adoptGlobalFilterForReservations\(\)/.test(functionBody(read('app.js'), 'function switchTab(')),
    'L-300m Sekmeye girerken ust secim uygulanir');
  const IE = require('./finance_import_engine.js');
  const satir = komisyon => ({ V: 'Deneme Evi', M: 'TEST Aktarim', G: '2030-02-10', C: '2030-02-12', B: '1000', O: komisyon, K: '2' });
  const imp = komisyon => IE.validateBookingRows([satir(komisyon)],
    { property: 'V', guest: 'M', checkIn: 'G', checkOut: 'C', gross: 'B', otaCommission: 'O', pax: 'K' },
    { properties: [{ id: PROP_A, slug: 'DENE', key: 'DENE', name: 'Deneme Evi' }] });
  const fazla = imp('600');
  check(fazla.validCount === 0 && /%50/.test((fazla.errors[0] && fazla.errors[0].errors.join(' ')) || '') && imp('500').validCount === 1,
    'L-300n Ice aktarimda da brutun %50sinden buyuk komisyon reddedilir', JSON.stringify(fazla.errors));
}

// ---------------------------------------------------------------------------
// L-15 kalan: CSP style-src 'unsafe-inline' olmadan calisir. Satir ici stil
// CSSOM ile (data-lx-style) uygulanir; statik ve dinamik HTML'de style= kalmaz.
// ---------------------------------------------------------------------------
async function L015Style() {
  const html = read('index.html');
  const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
  const styleSrc = (csp.match(/style-src([^;]*)/) || [])[1] || '';
  check(styleSrc && !/unsafe-inline/.test(styleSrc), "L-15s1 CSP style-src 'unsafe-inline' icermez", styleSrc);
  const etiketler = html.match(/<[a-zA-Z][^<>]*>/g) || [];
  const stilli = etiketler.filter(t => /\sstyle=/.test(t));
  check(stilli.length === 0, 'L-15s2 index.html etiketlerinde style= yok (data-lx-style)', stilli.slice(0, 3).join(' | ') + (stilli.length > 3 ? ` (+${stilli.length - 3})` : ''));
  const kaynaklar = ['app.js', ...fs.readdirSync(__dirname).filter(x => x.endsWith('.js') && !/_tests?\.js$/.test(x)).map(x => 'core/' + x)];
  const setAttr = kaynaklar.filter(d => /setAttribute\(['"]style['"]/.test(read(d)));
  check(setAttr.length === 0, "L-15s3 setAttribute('style') yok (CSP engeller; style.cssText kullanilir)", setAttr.join(', '));
  const src = read('app.js');
  const sinir = functionBody(src, 'function installInnerHtmlSecurityBoundary(');
  check(/data-lx-style/.test(sinir) && /applyDeferredInlineStyles\(this\)/.test(sinir), 'L-15s4 innerHTML siniri style= ozniteligini CSSOM ile uygular');
  check(/applyDeferredInlineStyles\(document\)/.test(src), 'L-15s5 Acilista statik sayfa stilleri uygulanir');
  const yazdir = functionBody(src, 'function printCurrentReport(');
  check(yazdir && !/<style/.test(yazdir) && /adoptedStyleSheets/.test(yazdir), 'L-15s6 Yazdirma penceresi satir ici <style> yerine CSSOM stil sayfasi kullanir');
}

// ---------------------------------------------------------------------------
// L-157: yasal metin surumu degisince kullanici girişte yeni surumu onaylar.
// Iskelet surumde kimseye sorulmaz; onaylanirsa user_metadata'ya yazilir,
// reddedilirse oturum kapanir.
// ---------------------------------------------------------------------------
async function L157() {
  sahteDom();
  const App = require('../app.js');
  const gerekli = App.legalConsentRequired || (() => null);
  check(gerekli('iskelet-2026-10-03', 'iskelet-2026-10-03') === false && gerekli(undefined, 'iskelet-2026-10-03') === false,
    'L-157a Iskelet surumde kimseye onay sorulmaz');
  check(gerekli('iskelet-2026-10-03', 'v1-2026-11-01') === true && gerekli(undefined, 'v1-2026-11-01') === true && gerekli('v1-2026-11-01', 'v1-2026-11-01') === false,
    'L-157b Onayli surum yayinlaninca o surumu onaylamayan herkese bir kez sorulur');
  const guncellenen = [];
  let cikis = 0;
  App.setSupabaseClient({ auth: { updateUser: async arg => { guncellenen.push(arg); return { data: {}, error: null }; }, signOut: async () => { cikis++; return { error: null }; } } });
  global.confirm = () => true;
  const evet = App.ensureLegalConsent ? await App.ensureLegalConsent({ id: 'u1', user_metadata: { legal_text_version: 'iskelet-2026-10-03' } }, 'v1-2026-11-01') : false;
  check(evet === true && guncellenen.length === 1 && guncellenen[0].data.legal_text_version === 'v1-2026-11-01' && /^\d{4}-/.test(guncellenen[0].data.legal_consent_at),
    'L-157c Kabul edilen surum ve zaman kullanici kaydina yazilir', JSON.stringify(guncellenen));
  global.confirm = () => false;
  const hayir = App.ensureLegalConsent ? await App.ensureLegalConsent({ id: 'u1', user_metadata: {} }, 'v1-2026-11-01') : true;
  check(hayir === false && cikis === 1 && guncellenen.length === 1, 'L-157d Reddeden kullanicinin oturumu kapanir, kayit yazilmaz');
  global.confirm = () => true;
  check(/await ensureLegalConsent\(u\)/.test(functionBody(read('app.js'), 'async function handleAuthenticatedSession(')), 'L-157e Her giriste surum kontrol edilir');
  check(['README.md', 'kvkk_aydinlatma.md', 'gizlilik_politikasi.md', 'kullanim_sartlari.md', 'veri_isleme_eki.md'].every(d => fs.existsSync(path.join(root, 'docs', 'yasal_taslak', d)))
    && !require('../server.js').isAllowed('docs/yasal_taslak/kvkk_aydinlatma.md'), 'L-157f Yasal taslaklar hazir ve sitede yayinlanmaz (hukuki onay bekliyor)');
}

async function main() {
  try {
    await L304();
    await L268();
    await L269();
    await L270();
    await L305();
    await L302();
    await L308();
    await L272();
    await L274();
    await L275();
    await L276();
    await L278();
    await L279();
    await L280();
    await L281();
    await L282();
    await L283();
    await L284();
    await L292();
    await L298();
    await L296();
    await L297();
    await L303();
    await L306();
    await L307();
    await L309();
    await L310();
    await L299();
    await L291();
    await L293();
    await L294();
    await L295();
    await L289();
    await L290();
    await L312();
    await L311();
    await L286();
    await L285();
    await L287();
    await L288();
    await L301();
    await L271();
    await L281b();
    await L277();
    await L300();
    await L015Style();
    await L157();
    await GorevDuzenle();
  } catch (error) {
    failed++;
    console.error('[FAIL] beklenmeyen hata — ' + (error && error.stack || error));
  } finally {
    console.log(`TEST SUMMARY: ${passed} / ${passed + failed} TESTS PASSED (${failed} FAILED)`);
    if (failed) process.exit(1);
  }
}
main();
