# Rezervasyon Takibi — aşama planı

Son güncelleme: 25.12.2026. Üç PR; her biri ayrı onayla birleşir. Üretim göçü kullanıcının ayrı onayıyla
uygulanır.

Hedef (kullanıcı): telefonda olabildiğince çok rezervasyonu görmek, kritik durumu hemen ayırt etmek, işi en
az dokunuşla bitirmek.

## PR 1 — salt okunur ekran

Liste, kart, filtre ve sıralama. Kayıt yazmaz, göç yok, finans hesabına dokunmaz.

Kullanıcı kabul turu (25.12.2026) sonrası PR 1'e eklenenler:

- Telefonda filtre alanı: hızlı filtreler görünür; villa, kanal, tarih, sıralama, temizlik, fatura ve
  görünüm tek "Filtre" panelinde. Etkin filtreler × ile kalkan kompakt etiket ve düğmede sayı.
- Telefonda varsayılan kart; görünüm tercihi masaüstü ve telefon için ayrı saklanır.
- Kart: villa birincil başlık, misafir ikincil; "25–27 Ara · 2 gece · 8 kişi · Booking.com" tek satır;
  dört durum iki sütunda. Kart yüksekliği ≤ 150 px (testte ölçülür).
- Durum hapı: Bugün giriş (mavi), Bugün çıkış (amber), Konaklıyor (yeşil), Yaklaşan · N gün (çerçeve),
  Çıkış yaptı / Takip öncesi (gri). Kartın sol kenarı aynı renkte.
- Telefonda yüzen "＋" bu ekranda gizli: kayarken kartın sağ sütununu örtüyordu. Aynı ekleme üst çubuktaki
  "＋" düğmesinde duruyor.
- Kontrast: metin ve durum etiketleri açık temada en az 6,5:1, koyu temada en az 6,3:1. Kart kenar çizgisi
  tek başına zayıf olduğu için (1,5:1 / 2,2:1) her kartta en az 6:1 sol vurgu var.
- 360, 390 ve 430 px'de yatay taşma, üst üste binme ve kesilen metin otomatik ölçülür.

### Temizlik eşleştirme doğrulaması

| Soru | Sonuç | Ağ |
|---|---|---|
| Önceki çıkış temizliği sonraki girişin hazırlığı mı? | Evet: aynı villada önceki çıkıştan bu girişe kadarki en yeni temizlik; misafirin kendi bağlı görevi (çıkış temizliği) sayılmaz | D1, D2, D13 |
| İptal / tarih değişikliği yanlış eşleşme yapıyor mu? | **Yapıyordu, düzeltildi.** Görevi yazabilen rol iptal edince görev "yapılmadı" olur, tarih değişince görev taşınır. Satış rolü bunu yapamaz: görev eski hâlinde kalıyor ve başka bir girişin hazırlığı sayılıyordu. Artık başka bir etkin konaklamaya bağlı görev aday değil; iptal edilmiş ya da bilinmeyen rezervasyonun görevi yalnız gerçekten yapıldıysa sayılır | D14–D18 |
| Erken çıkış | **Düzeltildi.** Görev çıkış tarihinden önceki güne alınıyordu, bu yüzden pencerenin dışında kalıyordu. "Çıkış yaptı" işaretli önceki misafir de çıkmamış görünüyordu | D19, D20 |
| Önceki rezervasyon yoksa "tamamlandı" görünür mü? | Hayır. Yalnız gerçek bir "yapıldı" kaydı varsa görünür; kayıt yoksa giriş yakınsa "Görev yok", uzaksa "Zamanı gelmedi" | D8, D9, D15 |
| Aynı gün giriş + çıkış | Girenin hazırlığı = çıkanın temizliği; çıkanın kendi hazırlığı ve çıkış temizliği karışmaz | D21, D22 |
| Personel onayı ile yönetici onayı ayrı mı? | "Onay bekliyor" = temizlikçi bitirdi, yönetici kontrolü yok (gider/borç henüz doğmadı); "Tamamlandı" = yönetici onayladı. Üzerine gelince açıklama | D5, D5b, B5 |

### Son teknik kontroller (25.12.2026, PR 2 öncesi)

| Kontrol | Sonuç | Ağ |
|---|---|---|
| Önceki rezervasyona bağlı görev alt sınırı atlıyordu | **Düzeltildi.** Tarih değişince yapılmış görev taşınmaz; eski tarihli görev yeni girişin hazırlığı sayılıyordu. Artık bağlı görev de pencereye uyar; erken çıkış korunur | D19, D23, D24 |
| Önceki rezervasyon yokken çok eski temizlik | **Düzeltildi.** Geriye en fazla 14 gün bakılır (`ARRIVAL_LOOKBACK_DAYS`) | D25, D26 |
| Erken çıkış (CHECKED_OUT) ve aşama | **Düzeltildi.** Aşama planlanan saatten değil gerçek durumdan: çıkış sonrası, "Konaklayanlar"da yok, öncelikte konaklayan değil, fatura takibi başlar, "Geçmiş"te görünür. "Giriş yaptı" saatten önce işaretlendiyse konaklama başlar | R1–R6 |
| İşletme değişiminde saat sorgusu | **Düzeltildi.** Önceki işletmenin sorgusu bitmeden geçilince yeni işletmenin saatleri hiç yüklenmiyordu (yükleme bayrağı askıda kalıyordu). Geç gelen eski cevap yeni işletmeye yazılmaz | G1–G5 |
| Fatura okunamadığında | **Düzeltildi.** "Bekliyor" yazıyordu; artık "—" ve "kesilmedi anlamına gelmez" notu, bekleyen sayılmaz | I1–I3, G6, G7 |

## 15:00 görünen giriş saati — kök neden ve çözüm planı (PR 2)

**Kök neden.** `property_guest_settings.check_in_time` sütununun varsayılanı `'15:00'`, `check_out_time`
sütununun varsayılanı `'11:00'` (phase10). Mülk formundaki "Saha ve giriş bilgileri" bölümü boş saati
yazmıyor (`savePropertyAccessFromForm` alanı siler). Ama satır ilk kez oluşturulurken veritabanı
varsayılanı yazıyor: yalnız kapı kodu ya da Wi-Fi giren bir mülkte saat 15:00 / 11:00 "girilmiş" gibi
duruyor. Form bir sonraki açılışta bu değeri gösteriyor; tekrar kaydedilince artık açıkça yazılmış oluyor.
Aynı değer temizlikçinin saha kartında da görünüyor (phase55 `fn_property_access_json`).

**Sınır.** Bilerek 15:00 yazılmış bir kayıtla varsayılandan gelen kayıt bugün ayırt edilemiyor. Bu yüzden
mevcut kayıtlar **değiştirilmeyecek**.

**Plan:**

1. Yeni göç (phase145 içinde): iki sütunun varsayılanı kaldırılır (`ALTER COLUMN … DROP DEFAULT`). Yeni
   satırda saat girilmezse NULL kalır. Mevcut satırlara dokunulmaz.
2. Yeni sütun `times_confirmed_at` (NULL olabilir). Kullanıcı formda saati gördükten sonra kaydettiğinde
   dolar. Mevcut satırlar NULL kalır, yani "doğrulanmadı".
3. İşletme varsayılanı: Ayarlar'da işletme geneli giriş/çıkış saati (yalnız yönetim). Sıra: mülk saati
   (doğrulanmış) > işletme varsayılanı > sistem 14:00 / 12:00. Ekran saatin kaynağını yazar.
4. Doğrulanmamış ve tam 15:00 / 11:00 olan satır ekranda "doğrulanmamış" notuyla gösterilir. Mülk formunda
   "Bu saat eski sistem varsayılanından gelmiş olabilir; doğru mu?" sorusu çıkar; tek tıkla onaylanır ya da
   düzeltilir. Otomatik değiştirme yok.
5. Ağ: göçten sonra boş saatle yeni satır NULL; mevcut satır değişmedi; saha kartı NULL saati "—" gösterir.

## Açılış JavaScript bütçesi — PR 2 ve PR 3 yaklaşımı

Durum: sınır 2,22 MiB (L-163). PR 1 açılışa 2.090 bayt ekledi, kalan boşluk yaklaşık 3,5 KB. Takip
ekranının kodu (yaklaşık 42 KB) açılışta yüklenmiyor.

1. Yeni mantık ve çizim yeni tembel modüllerde durur (`core/booking_ops_actions.js`,
   `core/booking_ops_detail.js`). Bu modüller ilk dokunuşta ya da detay alanı açılınca yüklenir.
   `index.html`'e `<script>` eklenmez.
2. `app.js` büyümez: tek bağ `renderBookingOpsTab`. Yükleyici bloğu ≤ 2 KB.
3. PR 2 tabloları (durum, özel istek, not, işlem geçmişi) `loadTenantAppData`'ya eklenmez. Sekme
   açılınca modül okur; Pazarlama'daki reklam dönemi okumasıyla aynı yöntem.
4. Makine kapısı: `booking_ops_ui_tests` A5–A7 (modül `index.html`'de yok, yükleyici ≤ 2 KB, `app.js`'te
   yükleyici dışında bağ yok) ve mevcut L-163 toplam bütçesi. Bütçe artışı ancak kullanıcı kararıyla.

## PR 2 — yazma işlemleri ve operasyon detayı (göç phase145)

Önceki onaylı kapsam:

- Ev hazır (rezervasyon bazında; Phase 36 mülk satış hazırlığından bağımsız, bağımsızlık testi).
- Yorum talebi: kim ve ne zaman.
- Misafir değerlendirmesi: İyi / Orta / Kötü + not, yalnız yetkili. Otomatik ret yok.
- Özel istekler: çok sayıda; son tarih; "2/3 tamamlandı".
- Operasyon notları: Açık / Çözüldü.
- İşlem geçmişi: sunucu tetikleyicisi yazar; mevcut temizlik ve fatura değişiklikleri dahil, çift kayıt yok.
- Faturada not sütunu. Fatura güncellemesi `can_write_ledger`'a da açılır; yalnız fatura için.
- Takip başlangıç tarihi ve varsayılan saatler: ayar, yalnız yönetici. Başlangıç, canlıda etkinleştirme
  tarihiyle uyumlu.
- Sürüm alanıyla eşzamanlı değişiklik: veri kaybı yok. Kullanıcı bilgilendirilir, güncel veri gösterilir,
  değişikliğini yeniden uygulayabilir.
- Mevcut iki aşamalı temizlik ve finans akışı korunur. Yönetici tek işlemle bitirebiliyorsa bu bilinçli
  yapılır ve personel imzası taklit edilmez. Gider ve personel borcu ikinci kez doğmaz.
- KVKK silme, sıfırlama ve yedek listeleri güncellenir.
- 15:00 varsayılanı (yukarıdaki plan).

Kullanıcı kabul turu (25.12.2026) ile eklenenler:

- **Tek dokunuşla durum:** kartta ve tabloda dört temel durum (Ev hazır, Temizlik, Fatura, Yorum talebi)
  simge + kısa etiketli düğme olur. Tek dokunuş sıradaki duruma geçirir. Finansal sonucu olan geçişler
  mevcut finans kurallarıyla korunur; temizlik onayı yönetici kontrolüdür. Bunlar için genel bir geri alma
  yoktur.
- **Genişletilebilir operasyon detay alanı:** özel istek, misafir değerlendirmesi ve notlar kartın içinde
  açılır. Basit işlemler için finans ağırlıklı rezervasyon paneli açılmaz.
- **Mevcut rezervasyon paneli korunur:** tahsilat, ücret, fatura ve düzenleme için ayrı bir eylem
  ("Rezervasyonu aç"). Misafir adına dokunmak detay alanını açar; panel ayrı düğmeden açılır.
- Dokunma hedefi en az 40 px. Telefonda yüzen "＋" yine gizli kalır.

### PR 2 — yapılan (25.12.2026)

- Göç `supabase/migration_phase145_booking_ops_tracking.sql`: beş yeni tablo (`booking_ops_settings`,
  `booking_ops_status`, `booking_special_requests`, `booking_ops_notes`, `booking_ops_events`), yedi RPC,
  fatura `note` + `version`, saat sütunlarının varsayılanı kaldırıldı, `times_confirmed_at`. Test projesine
  uygulandı; üretimde bekliyor.
- Bütçe: kod sekme açılınca sırayla yüklenen dört modülde (`booking_ops_tracking`, `booking_ops_service`,
  `booking_ops_detail`, `booking_ops_ui`); `index.html`'e etiket eklenmedi, app.js yükleyici ≤ 2 KB.
  (Planlanan ayrı `booking_ops_actions.js` yerine yazma `booking_ops_service.js` içinde.)
- Ev hazır kaydı yoksa: girişe 2 günden fazla varsa "Zamanı gelmedi", yoksa "Bekliyor". Önceki misafirin
  çıkmamış olması koşul değildir (aynı gün devirde ev hazırı bugün beklenir).
- Temizlikçi imzası olmadan "yapıldı": ayrı onay penceresi, işlem geçmişinde "temizlikçi imzası yok".
- Fatura "Kesildi" → "Kesilmedi" geri dönüşü onay ister; finansal geçişlerde "Geri al" yok.
- Rezervasyon kayıt ve iptal yolları değişmedi; iptal edilmiş rezervasyonda yazma `BOOKING_CANCELLED`.

**Üretime alma sırası:** önce kod (göç yokken ekran salt okunur kalır ve bunu söyler), sonra göç. Göç
Supabase SQL Editor'de elle, ayrı onayla uygulanır; doğrulama `schema_migrations` 145 ve anon
`rpc/set_booking_ops_status` → `401 42501`.

## PR 3 — uyarılar, özet, ilerleme

- Akıllı uyarılar (geciken temizlik, kesilmemiş fatura, süresi geçen özel istek).
- **Özet çubuğu kompakt:** tek satır, sayı + kısa etiket ("2 giriş · 1 çıkış · 3 bekleyen"). Dokununca
  ilgili hızlı filtreyi uygular. Dashboard kartlarına dönüşmez.
- Tamamlanma yüzdesi, gecikme durumundan ayrı.
- Ayarlanabilir takip süreleri.
