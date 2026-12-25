# CLAUDE.md — Lexbnb Proje Beyni

### Airbnb İlan Performansı (5 Kasım 2026)

`Huniler ve Testler` yüzeyi Airbnb'ye özgü dönem girişiyle değiştirildi.
`core/airbnb_performance_service.js` / `core/airbnb_performance_ui.js`:
görüntülenme, ilk sayfa gösterimi, favori sayısı ve Airbnb'nin bildirdiği dört
yüzde ayrı saklanır. İlk sayfa gösteriminden türetilen oran Airbnb'nin bildirdiği
aramadan ilana dönüşüm oranı değildir; oranlardan rezervasyon adedi türetilmez.
Tüm ilanlar ortalaması mülk toplamı olarak kaydedilmez. Bitiş günü kullanıcıya
dahil gösterilir; dönemler tam eşleşmeyince veri bölüştürülmez/toplanmaz.
Düzeltme eski sürümü korur. Değişiklik notları fotoğraf yüklemeyi gerektirmez;
14+14 günlük gözlemsel karşılaştırma Airbnb'ye yayın veya nedensellik kanıtı değildir.

Göç sırası: phase98 → phase100 → phase102. Üçü ayrı test projesine uygulandı;
üretimde de kullanıcı tarafından uygulandı ve 5 Kasım 2026'da `schema_migrations`
98/100/102 kayıtları, tablo varlığı ve anon tablo/RPC erişim engelleri salt okunur
sorgularla doğrulandı. Phase100, testte uygulanmış phase98'in
kiracı kimliği tetikleyicisi/defter eksiklerini yeni göçle onarır. Phase102,
bilinçli sürüm çakışmasında `40001` yerine `23505` döndürür: canlı RPC testinde
40001 yanıtı tekrar denemelerle `upstream request timeout` oluyordu; 23505 ile
çakışma ve eşzamanlı düzenleme testleri geçti. Testler: `airbnb_performance_tests`,
`airbnb_performance_live_tests`, `scripts/airbnb_performance_browser_test.js`.
CSV aktarımı kullanıcı örneği geldikten sonraki aşamadır; plan
`docs/AIRBNB_PERFORMANCE_PLAN.md`. Eski kapak testi ChatGPT eylemi yeni performans
kayıtlarını içermez; düğmenin açıklaması bu sınırı açıklar.

Bu dosya, projede çalışan herkes (ve her AI aracı) için tek referans noktasıdır.
**Yeni bir şey öğrenildiğinde buraya yazılır.**

---

## 1. Ürün ne?

Lexbnb, lüks kısa dönem kiralama (STR) işletmeleri için **çok kiracılı (multi-tenant) ticari bir SaaS**.
Firmalara satılacak — kişisel araç veya demo değil. Bu, kalite çıtasını belirler:

- Müşteriye **uydurma veri gösterilmez.** Hesaplanamayan yerde "—" yazılır, tahmin edilmez.
- Bir müşterinin verisi **asla** başka bir müşteriye görünmez.
- `localStorage`'a yazıp "kaydedildi" demek kabul edilemez; veri Postgres'te durur.

**Canlı:** https://lexbnb.space (GitHub Pages, `master` dalının kökünden)
**Repo:** github.com/mhmtbztl/ute-kontrol

---

## 2. Mimari

| Katman | Nerede |
|---|---|
| Arayüz | `index.html` (tek sayfa, ~265 KB) + `style.css` |
| Uygulama mantığı | `app.js` (tek dosya, ~528 KB) |
| Servis modülleri | `core/*.js` — hem Node'da hem tarayıcıda çalışır |
| Testler | `core/*_tests.js`, koşucu `run_all_tests.js` |
| Veritabanı | Supabase PostgreSQL, `supabase/schema.sql` + `migration_phase*.sql` |

### Altyapı

- **DNS + alan adı:** Hostinger. Apex A kayıtları GitHub Pages IP'lerine bakar — **onlara dokunmayın.**
- **E-posta:** Resend ücretsiz katman, `lexbnb.space` doğrulanmış. Supabase'e custom SMTP olarak bağlı
  (`smtp.resend.com:465`, kullanıcı adı birebir `resend`, gönderen `noreply@lexbnb.space`).
- **Supabase proje ref (ÜRETİM):** `kirpcqklyjlrhvdbgdrq`
- **Supabase proje ref (TEST):** `pdeiorpgxetksyogrmbi` — veritabanına yazan 31 süit
  yalnızca buraya koşar. Üretim `core/test_env.js` içinde **kara listededir**: onay
  değişkeni doldurulsa bile hedeflenemez. Test projesinde custom SMTP **yoktur** ve
  e-posta onayı **kapalıdır**; ikisi de zorunlu, gerekçeleri
  `docs/TEST_PROJECT_SETUP.md` içinde.

- **Az çoktur — sadelik turu (kullanıcı kararı 21.11.2026, "acımasız ol"):** her rakamın tek
  evi vardır; başka ekran bağlantı verir, kopyalamaz. Kalkanlar: menü simgeleri ve sayaçları
  (Bugün görev tablosu söyler), "Kontrol Merkezi" başlığı, filtre açıklama cümlesi, üst çubukta
  Ara/Komut düğmesi (Ctrl+K kalır) ve "Verileri eşitle", sayfa çubuğunda ikinci ChatGPT ve eski
  kapak testi, Hızlı Ekle'de hedef, hesap menüsünde mülk ekle; Finans'ta ay gezgini + ikinci
  portföy seçici + defter menüsü (defterler Veri menüsünde, Excel), hedef ciro kartı, kâr köprüsü,
  aylık gelişim (Analiz'de), dönem özeti, mülk kart görünümü ve hüküm etiketleri; Satış'ta "satış
  radarı" (Analiz'in talep dönüşümü); Operasyon üst kartları, boş grup kutuları; Fiyat'ta ADR ve
  yıllık hedef kartları, tekrar eden giriş cümleleri (kılavuz hep kapalı başlar); Pazarlama'da
  "Kanallar" görünümü (menü adı "Pazarlama"); gizli eski ekranlar `tab-analysis` (ChatGPT Analiz
  Merkezi, modülüyle), `tab-housekeeping`, `tab-maintenance`. Hızlı talepte zorunlu olmayan alanlar
  "Ayrıntı ekle" altında. **Geri getirmeden önce** rakamın zaten başka ekranda olup olmadığına
  bakın. Testler kalkan öğenin **yokluğunu** ölçer (a2_finance_ui, navigation_menu).
  **2. tur (aynı gün):** Bugün'deki gizli KPI şeridi, istemcinin `get_executive_dashboard_snapshot`
  çağrısı, önbelleği ve `invalidateExecutiveSnapshotCache` çağrıları, KPI açıklama penceresi kalktı
  (sunucu fonksiyonu ay kapanışı/canlı karşılaştırma için durur). Pazarlama'nın ölü huni arayüzü
  (snapshot, bulgu, deney, referans formları) ve yalnız onu besleyen 7 modül
  (`marketing_{priority,benchmark,cover_change,health_results,review,snapshot,experiment}_service`)
  silindi; `marketing_funnel_service` worker'lar için kalır. style.css'ten sınıfı hiçbir kaynakta
  geçmeyen 586 kural silindi (dinamik önekler `lex-`, `status-`, `badge-`… korunur).
  **Üst çubuk 3 öğe (aynı gün):** Hızlı Ekle · bildirim · hesap menüsü. ChatGPT'ye sor (`askChatGptBtn`),
  Gece/Gündüz ve Veri/Yardım hesap menüsündedir; üst çubuğa ayrı düğme eklemeyin (navigation_menu B1b).
  Telefonda üst çubuğun backdrop-filter'ı sabit menünün kapsayıcısı olur: menüye `bottom` verilmez.
  **3. tur (aynı gün):** Bugün kurulum şeridindeki ikinci "Hedefleri düzenle", Finans Giderler'deki ikinci
  gider ekle, Satış'taki "+ Kaynak ekle" (Ayarlar → Talep kaynakları), Rezervasyonlar'da tekrar eden
  açıklama ve "Büyüt" (1-2 hafta görünümü yeter), mülk kartında "Olanaklar", Ayarlar menüsü emojileri,
  Analiz'de "2 yıl önce" karşılaştırması ve "Giriş günü" grafiği kalktı. Mülk kartındaki fiyatlar
  **bilerek kalır** (kullanıcı isteği L-216, g9_feedback L-216b). Bugün'deki "Bu ayın performansı" da
  bilerek kalır (kullanıcı 21.11.2026: "bugündeki performans kalkmasın").
- **Fox Tasarımı ve alt sayfalar (kullanıcı 22.11.2026, `docs/FOX_TASARIMI.md`):** Lex'in üstüne renk katmanı;
  her rakam anlam rengini taşır (`--fox-revenue` mavi, `--fox-income` yeşil, `--fox-expense` kırmızı, `--fox-capex`
  turuncu, `--fox-info` mor; gece/gündüz değişkenleri `style.css` başında). Sabit hex yazmayın, değişken kullanın.
  **Alt sayfa kuralı:** rakam/kayıt listesine dokununca ekranın içinde sayfa açılır (`.fox-subpage`, `← Geri`),
  ekleme düğmesi sayfanın **altında** (`.fox-add`). Finans: `setFinanceView('main'|'income'|'expenses'|'category')`,
  başlıkta yalnız hedef; Mülkler: `setPropertyProfile` profili sayfa açar (`closePropertyPage`); Operasyon temizlik
  sayfası `openCleaningPage`; Ayarlar şablon sayfası `openSettingsTemplatePage`, kontrol listesi `openSettingsChecklistPage`.
  **Analiz:** başlangıç/bitiş ayı (gelecek dahil), bu ayla açılır; 1/2/3 yıl önce kıyası (`yoy3` motorda). **ChatGPT
  düğmesi üst çubukta** (kullanıcı kararı; hesap menüsünde kopyası yok). **Temizlik (phase123):** satır = ev · tarih ·
  temizlikçi · ilerleme; sayfada iki sütun: Temizlikçi (Z, yalnız atanan kişi, phase68 sınırı) ve Kontrol (M, yönetici
  her an `set_cleaning_manager_marks`; onay değildir, gider yine `inspect_cleaning` onayıyla). `cleaning_task_executions`
  canlı yayında; yönetici kanalı ve personel kanalı (`subscribeStaffRealtime`) dinler, personel işareti anında kaydeder.
  Formda ev seçilince listesi görünür; hesabı olan temizlikçi seçilirse kayıtta atanır (liste eklenir). **Gelir
  kategorileri (phase125):** `tenant_settings.income_categories` + `income_entries.category` (NULL olabilir, 1–60);
  göç yokken kategorisiz kaydedilir ve söylenir. **Pazarlama:** Fox özet şeridi (karışık sonuçta mesaj/arama ayrı,
  ölçülmeyen talep kartı yok) + kampanyaya göre harcama çubukları. Ağı `a2_finance_ui`, `analytics_ui` U2/U6,
  `phase123_cleaning_live_checklist_live_tests`, `phase125_income_category_live_tests`, `a4_ads_ui`, `task_page_tests`.
- **Sadelik 4. tur (kullanıcı 22.11.2026, göç yok):** Bugün'de mülk ve ekip seçimi çip şeridi değil **açılır
  işaretli liste** (`LexUi.pickerHtml`; mülk tek seçim çünkü performans ve hafta şeridi tek mülk/portföy gösterir,
  ekip çoklu `todayTeams`/`toggleTodayTeam`); görev tablosu **ekibe göre gruplu** (`tableHtml` `{group}` satırı),
  sütunlar İş · Ne zaman · Talimat (`TODAY_TASK_HEAD`). "Bu hafta" 7 satırlık tablo değil tek satır şerit
  (`todayWeekStripHtml`, hesap yine `todayWeekRows`). Satış hazırlığında hazır mülkler tek satır, yalnız sorunlu
  mülk satır olur; durum seçici kapalı "Durumu değiştir" altında (yalnız yetkili). Rezervasyonlar: uzun özet cümlesi
  yerine 5 rakam (Rezervasyon · Satılan gece · Ciro · Kalan · Tahsilat; tahsilat yalnız tarih aralığına bağlı,
  altında yazar) + **kanal filtresi** (`rezChannelFilter`, aralıktaki kanallardan). **Mülk rengi** kartta tek nokta,
  tıklayınca açılır seçici (`core/color_picker.js`: renk alanı, ton, parlaklık, son kullanılanlar, kod); serbest
  `#RRGGBB` kaydedilir, palet yalnız öneri. **Operasyon → Görevler Notion tarzı sayfa** (`core/task_page.js`):
  sayfa = görev, Yer = mülk, başlıklar = alanlar (Mutfak, Oda 1), yapılacak + alt yapılacak, ★ önemli; Enter yeni
  satır, Tab alt madde, Shift+Tab geri, boş satırda Backspace siler. Biçim phase55/96 `checklist` ile aynı (saha
  ekranı aynısını okur); taslakta yerel kimlik, kayıtta konum anahtarı (`s0.i1.sub0`) yeniden üretilir → silmede
  işaret kaymaz; boş madde ve maddesiz başlık kaydedilmez. Yazım 600 ms sonra, işaret/yapı hemen
  (`flushOperationalTaskPage`, `requireCloudForWrite`, hata olursa gerçeğe geri çekilir); kendi kaydımızdan sonra
  ekran yeniden yüklenmez (odak kalır). "Tamamla" önemli maddeler bitmeden kapalı (sunucu tetikleyicisiyle aynı
  kural). Açıklama/tür/durum için eski pencere "Ayrıntılar" olarak kalır. Ağı `task_page_tests`, `property_color_tests`
  C1–C11, `render_pipeline` 21–25, `g9_canli` GD-l/m. Lex kuralı: açılır pencerelerde gölge yok (X8), kenar çizgisi.
- **Bugün yeniden + Fox yayılımı (kullanıcı 24.11.2026: "bugün ekranı çok karışık", "önerilerini fox tasarımıyla yap"):** Bugün'de performans en üstte 5 Fox kartı (`todayPerformanceCardsHtml`, hesap yine `todayPerformanceRows`; kart Finans'ı açar, "Hedef gir"/"Gider ekle" tek düğme), sonra "Yapılacaklar" tablosu, hafta şeridi, satış hazırlığı tek satır liste (`today-ready-row`). Rezervasyon özeti `lex-kpis--fox`, satır cirosu mavi, kesintiler kırmızı; talep panosu aşama rengi `LEAD_STAGE_FOX` (açık mor, teklif/takip turuncu, kazanıldı yeşil, kaybedildi kırmızı); misafir kartları Fox. Göç yok. **Okunurluk (25.11.2026):** koyu temadan kalan sabit renkler gündüzde okunmuyordu (seçili sekme `#636366`, mülk kartı üzerine gelince `#323234`, mavi düğmede koyu yazı). Renkli zemindeki yazı `var(--on-accent)` (iki temada beyaz) kullanır; yazı rengi olarak `--accent-*` değil `--accent-*-text` / `--lx-*-fg` yazılır; seçili durum `--lx-bg` + ince kenardır. **Operasyon → Temizlik ev ev pano** (kullanıcı: "ev ev trello mantığıyla"): her mülk bir sütun, açık temizlik kart (zaman etiketi `groupCleaningTasks`'tan; geciken ev sütunu kırmızı), geçmiş temizlikler altta liste. **Yapılacaklar Trello gibi pano** (aynı gün, kullanıcı: "trello gibi yapabiliriz"): ekip = sütun (üst çizgi ekibin Fox rengi, `TODAY_TEAM_FOX`), iş = kart (sol şerit Acil/Yap/Tamam, tarih geçtiyse kırmızı); `LexUi.boardHtml` `tableHtml` ile aynı gruplu satırları okur, PDF/Excel tablo kalır; telefonda sütunlar alt alta.
- **Tek tık bağlantı (kullanıcı 21.11.2026: "her gerekli şeyi birbirine tek tıkla bağla"):** ekranlar arası
  her yönlendirme `goTo(spec)` düğmesidir, düz yazı değil: `'finance'`, `'settings:channels'`,
  `'operations:people'`, `'pricing:rules'`, `'marketing:import'`, `'property:KEY:CHANNELS'`, `'goals'`,
  `'expense'`. Metin içi bağlantı sınıfı `lex-link-inline` (telefonda ≥36 px). Bugün performans satırı
  Finans'ı, "Hedef gir"/"Gider ekle" pencereyi, satış hazırlığı satırı mülk profilini açar; Pazarlama'da
  "Hedef gir", Airbnb satırında "Rakamları gir" / "Airbnb ilanını ekle", Rapor yükle'de Meta/Google/TikTok
  panelleri yeni sekmede. Yeni yönlendirme yazarken "Ayarlar → X'ten girin" yazmayın, `goTo` düğmesi
  koyun. Hata mesajları (toast) bağlantı taşımaz. Ağı `scripts/one_click_links_browser_test.js`
  (`npm run test:browser:links`).
- **Yazı tipi sistem sans-serif (Lex Tasarımı, kullanıcı kararı 21.11.2026):** 08.11'deki
  kendi sunucumuzdan Inter kararının yerine geçti; `assets/fonts/` ve `@font-face` kalktı,
  yalnız iki kalınlık (400/500). CSP `style-src`/`font-src` yalnız `'self'`. Dış yazı tipi,
  stil veya CDN bağlantısı eklemeyin; ağı `self_hosted_fonts_tests`.
- **Lex Tasarımı + Gece/Gündüz (kullanıcı kararı 21.11.2026):** her ekran Lex düzenindedir
  ("her ekran lex düzen olsun"): sekme kabı `lex-screen` (düz yüzey, gölge/gradyan yok, kutu yerine
  ince çizgi, 400/500), başlık satırı `lex-headrow` (başlık · dönem `data-lex-period` · "Rapor al"
  oraya taşınır), üstte o ekranda açılan açık işler (`screenTasks_<sekme>`, `SCREEN_TASK_TARGETS`:
  iş yalnız görev türünün hedef ekranında ve Bugün'de görünür, aynı iş beş ekranda tekrar etmez;
  Mülkler ve Analiz'de bölüm yok; en fazla 3 satır; iş yoksa gizli) — hepsi `renderLexScreenChrome`. Koyu
  temadan kalma `rgba(0,0,0,a)` zeminler gündüzde `--shade-k` ile hafifler (themeize). Fiyat
  takviminin 3 sütun tabloya geçişi ayrı iştir (Otomasyon #2). Tema `core/theme.js` (head'de, stilden önce; cihaz ayarı, düğmeyle
  değişir, kişisel tercih localStorage'da). Koyu tema için yazılmış sabit renkler `themeizeCss`
  ile değişkene döner: satır içi stil kapısında (`applyDeferredInlineStyles`) ve `style.css`'te
  (`node scripts/themeize_css.js style.css analytics.css`; `lex_ui_tests` X8 denetler). Kullanıcının
  seçtiği renk (mülk rengi) `data-lx-literal-color` ile dönüşmez. Ortak parçalar `core/lex_ui.js`
  (3 sütun tablo, Acil/Yap/Tamam ve Koru/Artır/Düşür etiketleri, marker, PDF/Excel); eylem özniteliği
  app.js'te sabit adla kurulur (`action_dispatch_tests` onu orada ayrıştırır). **Ekip görevleri**
  tek motor `core/team_tasks.js`: görev yalnız kayıttan türer; ekip `tenant_settings.team_task_routing`
  (Ayarlar → Ekip → Görev dağıtımı) ile değişir, **görme hakkı rol/izin kapısından gelir, dağıtımla
  değişmez**. SheetJS topluluk sürümü hücre rengi yazamaz; Excel'de talimat metin olarak durur.
- **CAPTCHA:** Cloudflare Turnstile. Site anahtarı `core/captcha_gate.js`
  içinde (herkese açık). **Gizli anahtar yalnız Supabase panelindedir** —
  repoya, `.env`'e, sohbete girmez. Giriş, kayıt ve şifre sıfırlama
  `captchaToken` gönderir; Turnstile yüklenemezse istemci formu **kilitlemez**,
  istek belirteçsiz gider ve hakem sunucudur. Panelde CAPTCHA **en son**
  açılır: istemci belirteç göndermeden açılırsa site herkese kilitlenir.
  **Test projesinde kapalı kalır** (`registration_flow_tests` `signUp` kullanır).
  Ağı `core/captcha_gate_tests.js`.
Supabase panelinde bulması zor ayarlar (menüde arama, doğrudan gidin):
```
SMTP            .../project/kirpcqklyjlrhvdbgdrq/auth/smtp
Site/redirect   .../auth/url-configuration
Hız limitleri   .../auth/rate-limits
E-posta onayı   .../auth/providers
```

---

## 3. Değişmez kurallar

### 3.1 Kimlik doğrulama
Tek kaynak **Supabase Auth**. Yerel şifre karşılaştırması, PIN, `?key=` bypass — hepsi kaldırıldı, geri gelmemeli.
Giriş yalnızca **e-posta** ile yapılır (`signInWithPassword` kullanıcı adı kabul etmez).

### 3.2 Tenant kimliği
Bulut yoluna **yalnızca gerçek UUID** girer:
```js
function isCloudTenant(tenantId) { return !!(supabaseClient && isUUID(tenantId)); }
```
Bu bir **beyaz listedir**. Daha önce `tenantId.startsWith('usr_')` kara listesi vardı ve
`ten_<timestamp>` gibi kimlikler süzülüp Postgres'e gidiyordu → her yazma `22P02` ile düşüyordu.
Kara listeye geri dönmeyin.

### 3.3 Yazma koruması
`requireCloudForWrite(islem, tenantId)` — bağlantı yoksa yazma **durur**, sessizce localStorage'a yazılmaz.
Node'da (testler) muaf; orada yerel yol doğrulama mantığının test yüzeyidir.

### 3.3.1 Rol sınırları — tek sözleşme

Rol yetkileri ekran adlarından veya yerel rol dizilerinden türetilmez. Sunucuda
`can_manage_tenant`, `can_read_ledger`, `can_read_sales`, `can_write_sales`;
istemcide bunların aynı adlı `...Role` karşılıkları tek kaynaktır.

| Rol | Yönetim | Finans defteri | Satış verisi | Satış yazma |
|---|---:|---:|---:|---:|
| `owner` / `admin` / `manager` | evet | evet | evet | evet |
| `sales` | hayır | hayır | evet | evet |
| `staff` | hayır | hayır | hayır | hayır |
| `viewer` | hayır | evet | evet | hayır |

Yeni politika veya arayüz kapısı için bağımsız `['owner', ...]` dizisi
yazmayın. `sales` ve `staff` finans RPC'lerini çağırmaz; `staff` yalnız dar
alan-işi RPC'leriyle kendi görevini görür ve ilerletir.

**Kişi bazında izin matrisi (L-211, phase107, kullanıcı 27.10.2026).** Tablo
yukarıdaki rol **varsayılanıdır**; sahip her üyenin `sales.read`, `sales.write`,
`ledger.read`, `ledger.write`, `operations.manage` iznini ayrı ayrı değiştirir
(Ayarlar → Ekip → İzinler, `set_member_permissions`). Yeni iki yetki:
`can_write_ledger` (gider, gelir, şablon, aktarım, hedef, ay kapanışı) ve
`can_manage_operations` (temizlik, arıza, görev, saha ekibi, kontrol listesi);
istemcide `canWriteLedgerRole` / `canManageOperationsRole`. Yazma okumayı içerir.
**Yönetim (`can_manage_tenant`) izinle verilmez**, sahibin izinleri değişmez.
Varsayılan tablo iki yerde ve **aynı** olmak zorunda: `fn_permission_default`
(SQL) ve `core/permission_matrix.js` (`permission_matrix_tests` A1 karşılaştırır).
Finans ya da operasyon tablosuna yeni yazma politikası/RPC'si eklerken
`can_manage_tenant` değil bu iki fonksiyonu kullanın. **Tuzak (yaşandı):**
`tenant_members` ile `tenants`'ın ikisine birden FK veren yeni bir tablo PostgREST'te
ikinci ilişki yolu açar ve giriş sorgusunu (`tenant_members.select('…, tenants(…)')`)
`PGRST201` ile düşürür; izin tablosu bu yüzden yalnız üyeliğe bağlıdır.

### 3.4 Finansal hesaplama — USALI
**K-05 (kullanıcı kararı 09.12.2026, phase127) K-04'ün yerine geçer:** işletmenin
performansı OTA komisyonu düşüldükten sonra kalan **net rezervasyon geliri** üzerinden
ölçülür. OTA komisyonu **gelirden düşer, gider yazılmaz** (iki kez düşülmez); ödeme
(POS) komisyonu gider kalır (kullanıcı kararı). **Net kâr sayısal olarak değişmedi**;
değişen ciro, ADR, RevPAR, hedef kıyası ve gider oranıdır. Kanal analizi brüt hacmi,
komisyonu ve neti ayrı gösterir (gece payı `splitBookingStayNights.roomRevenue`
komisyon **öncesi** kalır; net, toplamada düşülür — kanal ekonomisi motoru dağıtım
maliyetini kendisi düşer). `bookings.gross_amount` daima brüttür; phase127 üç sütunu
**tetikleyiciyle** doldurur (istemci göndermez, RPC imzaları değişmez):
`net_booking_amount` (brüt − indirim − OTA), `commission_rate` (formda oranla
hesaplandıysa o oran, değilse gerçek kesinti/brüt), `amount_entry_mode`
(`GROSS`/`NET`/NULL = belirsiz; form `financial_details.input.entryMode` ile bildirir).
Eski kayıt kanıttan işaretlenir, tutarı değişmez: komisyon > 0 → GROSS, kanal oranı 0 →
NET (77 Excel özeti), OTA kanalında komisyon 0 → NULL (dönüştürülmez). Tahsil edilecek
(`booking_payment_balances.amount_due`) = beklenen net gelir. Kapatılmış ayların kayıtlı
kapanışı değişmez; sunucu kapanışı `schemaVersion` 6. Bu karardan önce girilen aylık
hedefler artık net ciroyla kıyaslanır. **Form (b):** tutar "Net | Brüt" seçilerek girilir, varsayılan Net; kanal başına
varsayılan Ayarlar → Kanallar'da (`tenant_settings.booking_entry_modes`, göç yok). Net girişte net sabittir, brüt kanal
oranından `BookingFinance.amountFromNet` ile bulunur (komisyon bir kez); komisyon tutarı elle düzeltilince net yine sabit,
brüt ve oran yeniden hesaplanır. Yöntemi bilinmeyen eski kayıt belirsiz açılır, `entryMode` gönderilmez (tetikleyici kanıttan
çıkarımı korur); kullanıcı seçince yazılır. Ağı `booking_entry_mode_tests`, tarayıcı kapısı. **Ekranlar (c):** Analiz kanal tablosunda net ciro, altında brüt ve
komisyon (`buildChannels` `grossRevenue`/`commission`/`commissionRate`; brüt − komisyon = net); Finans Gelirler konaklama
kartında brüt − OTA komisyonu; rezervasyon ödeme panelinde "Beklenen net gelir" (`amount_due`) tahsilattan ayrı;
Rezervasyonlar'da `amount_entry_mode` NULL kayıt "Tutar türü belirsiz" işaretli ve özette sayılır
(`isBookingAmountModeUnknown`; sütun gelmediyse `undefined`, belirsiz sayılmaz; iptal ve toplu özet hariç). Ağı
`booking_analytics_tests` K-2, `g9_canli_tests` K-05c–g. Ağı `ledger_contract_tests` (K-05),
`usali_revenue_treatment_tests` 7–8, `executive_snapshot_tests`, `booking_finance_live_tests`.

**Sade giriş, tahsilat, fatura durumu (kullanıcı 15.12.2026, phase131).** İlk ekran: villa · tarih · misafir · kanal · tutar
(Net | Brüt aynen); telefon, e-posta, **kişi sayısı**, fatura durumu, not "Ek bilgiler"de, ücret/komisyon/vergi "Finansal
detaylar"da (ikisi kapalı, açmadan kaydedilir). **Kişi sayısı isteğe bağlıdır:** boş = NULL, 1 ya da kapasite uydurulmaz,
panel "Belirtilmedi" der; talepten dönüşüm de 2 uydurmaz. "Ödeme aldım" (kapalı başlar) rezervasyonla **aynı işlemde** ilk
tahsilatı yazar: `save_booking_finance_with_payment`, ödeme kimliği istemcide üretilir, aynı kimlikle tekrar/eş zamanlı çağrı
ikinci kayıt açmaz (danışma kilidi); fonksiyon yoksa (`PGRST202`) iki adıma, aynı kimlikle, düşülür. **Tek hesap**
`bookingCollectionSummary`: tahsil edilecek = brüt − indirim − OTA komisyonu (K-05, `amount_due` ile aynı), tahsil edilen = tüm
ödemeler, kalan = max(0, fark); rezervasyonun **tamamı** üzerinden (gece payı yok), temizlik/gider düşülmez, ödeme ciroyu
değiştirmez. Panel, liste ("Tahsil edilen", "Kalan tahsilat", "Giderler sonrası kalan"; "Kalan tahsilat" kartı listelenen
satırların açık bakiyesi, "Dönemde alınan tahsilat" ödeme tarihine göre) ve takvim bilgi kartı bunu okur. **Panel kuralı:**
düzenleme formu yalnız paneldeki "Düzenle" ile açılır (`editBookingFromPanel` önce paneli kapatır: panel z 900, form z 200;
eskiden form panelin arkasında kalıyordu); takvim kutusu ve liste satırı paneli açar. Fatura durumu `booking_invoice_status`
(satır yok = Belirtilmedi; Kesilmedi/Kesildi + isteğe bağlı tarih/numara), tahsilattan bağımsız; liste filtresi
`rezInvoiceFilter`. Göç yokken kod kırılmaz (fatura "phase131 uygulanmadı" der, boş kişi sayısı açık mesajla reddedilir).
**phase131 test projesine ve 16 Aralık 2026'da kullanıcı tarafından üretime uygulandı; üretimde doğrulandı** (`production:readiness` BAŞARILI, `schema_migrations` 131). Ağı `phase131_booking_collection_live_tests` 17/17,
`npm run test:browser:collection` (1280 + 390 px, 72 kontrol).

**Alınan tahsilat kartı ve ay ay sayfa (kullanıcı 17.12.2026, göç yok).** Rezervasyonlar özetindeki eski "Dönemde alınan tahsilat" kartı "Alınan tahsilat · <aralık>" olur (süren ayda "bugüne kadar"); ödeme yine **ödeme tarihine** (`paid_on`) göre seçilir ve konaklamaya göre bölünür: bu dönemin, ileri tarihli (kapora), geçmiş, rezervasyonu bulunamayan (`BookingPaymentEngine.collectionsByStay`; toplam `totalCollections` ile birebir). Karta dokununca alt sayfa (`openReservationCollectionsPage`): ödeme ayı → konaklama ayı tablosu (yöntemle) ve tek tek ödemeler. Filtrelerden bağımsızdır ve bunu yazar. **Uygulama paranın geldiği günü bilemez:** tarih kullanıcının girdiğidir. Geçmiş konaklamaya kayıt günüyle aynı tarihte girilmiş ödeme işaretlenir (`isPaymentDateSuspect`; tarih uydurulmaz, düzeltme paneldeki Düzenle). Geçmiş konaklamada form ve panel ödeme tarihini **bugün varsaymaz**: formda bugün otomatik yazıldıysa kullanıcı tarihi bir kez seçmeden kayıt durur, panelde alan boş gelir. Alt sayfada ödemeler **rezervasyona göre gruplanır** (aynı rezervasyon tek satır, bu aralıktaki ödemeleri içinde) ve her rezervasyonun **bugünkü** durumu yazar: Toplam · Ödenen · Kalan (`bookingCollectionSummary`; aralık dışında ödenen ayrıca); üstteki "Bu rezervasyonlarda kalan (bugün)" her rezervasyonu bir kez sayar. Ağı `booking_payment_ui_tests` A4–A7/B0, `ui_consistency_tests` TY8–TY8f, `npm run test:browser:collection`.

**Takvimden aktarım (.ics, kullanıcı 18–21.12.2026, phase141).** İçe Aktar kutusuna villaların Google Takvim `.ics` dosyaları birlikte
bırakılır (`core/ical_booking_import.js`; tarayıcı iCal adresini çekemez: CSP `connect-src` ve Google CORS vermez). Takvim adı mülke bağlanır
(`resolveProperty`, "villa " öneki atılır, tek eşleşme şart). Tüm gün etkinliğinde **çıkış = DTEND − 1** (görünen son gün çıkış günüdür; ardışık
rezervasyonlar bu kuralla çakışmaz). Not serbest Türkçe metindir (`parseNote`: brüt/net/"bize gelen"; "alındı/kapora" = ödeme; "girişte/alınacak"
= kalan). **Mükerrer engeli (kullanıcı: satıcılar takvime girmeye devam ediyor, iki kez yazılırsa ciro şişer):** `classify` sırası takvim kodu
(`TAKVIM-` + UID özeti) → aynı mülkte çakışan aktif kayıt (aynı tarih "zaten var", farklı tarih "değişmiş", düzeltme LexBnB'de elle) → iptal edilmiş
aynı tarih → **toplu aylık özetin ayı** (`TOPLU AKTARIM` kaydı ayın cirosunu taşır; o aydaki etkinlik yazılırsa ciro iki kez sayılır) → sorunlu =
belirsiz → yeni. **Yalnız "yeni" yazılır** (`icalSkip`); DB çakışma kısıtı ikinci kattır. Döviz, karışık para, tutarsız, "iptal" yazan ve küçük
sayı (bin mi?) belirsizdir; ödeme yönteminin yazmaması sorun **değildir**. Kişi sayısı takvimde yoktur (`paxOptional`). **Tahsilat (kullanıcı
kararları):** "alındı" TL tutarı `booking_payments`'a giriş günü tarihli yazılır (giriş gelecekteyse bugün), yöntem nottan ya da NULL; "girişte"
tutarı yazılmaz, kalan borç görünür (`paymentRowsFor`). Ödemesi olan rezervasyon silinemediği (phase57) için ödeme **yalnız aktarıma
bağlanabiliyorsa** yazılır: phase141 `finance_import_batch_rows.booking_payment_id` ekler; `undo_finance_import` önce bağlı ve değişmemiş ödemeyi,
sonra rezervasyonu siler; kullanıcının sonradan eklediği/düzenlediği ödeme varsa rezervasyon atlanır; ödeme tarihi kapalı aydaysa geri alma
başlamaz. Göç yokken rezervasyonlar aktarılır, tahsilat yazılmaz ve bu söylenir. **phase141 test projesine ve 21.12.2026'da kullanıcı tarafından üretime uygulandı; üretimde doğrulandı** (`production:readiness` BAŞARILI, `schema_migrations` 141). Ağı `ical_booking_import_tests` 33, `phase141_import_payments_live_tests` 17/17, `import_undo_live_tests` 23/23,
`npm run test:browser:ical` (1280 + 390 px, 25 kontrol).

**Takvim eşitleme (kullanıcı 21.12.2026: "her seferinde indirmem lazım … iptaller geliyor"; phase143).** Ayarlar → Takvim eşitleme'de her
mülke Google Takvim **gizli iCal adresi** bir kez yapıştırılır (`calendar_feeds`, mülk başına bir; adres deseni yalnız
`calendar.google.com/calendar/ical/…/basic.ics`, istemci `CalendarSync.FEED_URL_RE` ile CHECK aynı). **Okuma sunucuda, yazma istemcide:** GitHub
Actions `calendar-sync.yml` 15 dakikada bir `scripts/run_calendar_sync_worker.js` (service_role) ile takvimi indirir, `ics_text`'e yazar
(değişmediyse yalnız okuma zamanı); **worker rezervasyon yazmaz**. Uygulama girişte ve açıkken 10 dakikada bir (`runCalendarAutoSync`, yalnız
yönetim + satış yazma + defter yazma) otomatik eklemesi açık takvimlerin **yeni** etkinliklerini bugünkü içe aktarma yolundan yazar
(`analyzeImportSource` → `applyImportedData({ data, auto: true })`: mükerrer engeli, tahsilat, aktarım kaydı, geri alma aynen; sessiz mod soru
sormaz, dönem değiştirmez). İkinci cihaz: `booking_code` tekilliği + yalnız yazılacak satırlardan parmak izi. **Başlangıç tarihi** (`import_from`,
varsayılan bu ayın 1'i, sabit tarih yok): öncesinde girişi olan etkinlik hiç alınmaz, kontrol listesine de düşmez. **İptal/değişiklik kendiliğinden
uygulanmaz** (kullanıcı kararı): "Kontrol et" listesi takvimde değişmiş, eklenemeyen (belirsiz) ve takvimden silinmiş/iptal edilmiş (`TAKVIM-`
kodlu, başlangıçtan sonra, iptal değil) rezervasyonu gösterir; "Rezervasyonu aç" ya da "Yoksay" (`dismissed_reviews`; anahtar tarih taşır,
yeniden değişirse yeniden görünür); boş okunan takvim "hepsi silindi" demez; Rezervasyonlar'ın üstünde tek satır uyarı. İlk aktarım "Takvimleri
önizle ve aktar" ile bugünkü önizlemeden onaylanır, sonra `auto_import` açılır; adres değişince içerik silinir ve otomatik ekleme kapanır
(tetikleyici). Gizli adres anahtardır: tablo yalnız `can_manage_tenant`, `ics_text`/durum sütunlarını yalnız service_role yazar (sütun yetkisi),
ekranda maskeli (`maskFeedUrl`). `core/calendar_sync.js` açılışta yüklenmez (açılış bütçesi). Ağı `calendar_sync_tests` 29,
`phase143_calendar_feeds_live_tests` 17/17, `npm run test:browser:calsync` (1280 + 390 px, 29 kontrol). **Sıra: önce göç, sonra kod** (kod göçsüz
kırılmaz ama worker her turda düşer). phase143 test projesine ve 21 Aralık 2026'da kullanıcı tarafından üretime uygulandı; üretimde doğrulandı (`production:readiness` BAŞARILI, `schema_migrations` 143, anon `calendar_feeds` → `401 42501`). Paket: `docs/PHASE143_DEPLOY_PACKAGE.md`.

**Dövizli rezervasyon, Aşama 1 (kullanıcı 16.12.2026, phase133 + phase135).** Defter **TL kalır**: rezervasyonun TL tutarları
bugünkü alanlardadır (ciro, kâr, hedef, ay kapanışı, Analiz değişmez). Formda para birimi (TRY/EUR/USD/GBP) ve kur seçilir; kur
**uydurulmaz** (boşsa kayıt durur; TCMB kuru Aşama 2'de kendiliğinden gelir). Kayıtta form girdisi kurla TL'ye çevrilir (`BookingFx.scaleFinanceInput`;
temizlik maliyeti TL girilir, çevrilmez), döviz girdisi `financial_details.input.fx` = `{currency, rate, rateDate, due, input}` içinde
durur — `bookings`'e sütun yok. Kur tarihi giriş günüdür, düzenlemede kur değişmedikçe korunur. Tahsilat: `booking_payments`
`currency`/`original_amount`/`fx_rate` (üçü ya hep ya hiç; `amount` = round(döviz × kur, 2) TL). **Kalan döviz üzerinden** hesaplanır
(`BookingFx.collection`; kur oynadı diye misafir sahte borçlu görünmez); TL kalan rezervasyon kuruyla; ödeme kuru ile rezervasyon kuru
arasındaki fark "Kur farkı" diye ayrı satırdır, **ciroya girmez** (dönem toplamı Finans'ta Aşama 3). phase133 `save_booking_finance_with_payment`'ı
döviz alanlarını da yazacak şekilde yeniden tanımlar; **sıra: önce göç, sonra kod** (eski RPC ilk tahsilatın dövizini sessizce düşürür;
istemci bunu fark edip uyarır). phase135, phase133'ün "hep ya hiç" kısıtındaki NULL tuzağını kapatır (§7: `fx_rate > 0` NULL iken CHECK
geçiyordu; canlı süit yakaladı). Etiketler index.html'de "(₺)" kalır (hızlı formla aynı ad), sembolü JS yazar. Ağı `booking_fx_tests`,
`phase133_booking_fx_live_tests` 13/13 (phase135'ten önce 7. iddia kırmızı), `npm run test:browser:fx` (1280 + 390 px, 35 kontrol).

**Fırsatlar ve ChatGPT istemleri (kullanıcı 17.12.2026, göç yok).** Boş gece kuralı varsayılanı en çok **3** gece (2'den; kayıtlı portföy/mülk kuralı varsa o geçerli). Misafirler ve Satış'ın üçüncü alt görünümü **Fırsatlar** (`tab-opportunities`, menüde Satış seçili): iki rezervasyon arası boşluk (takvimin `gapDates`'i, L-308 tek tanım) + önümüzdeki 14 günde boş kalan geceler (son dakika), `detectSalesOpportunities`; `detectGapNights` yalnız boşlukları döndürür (Bugün, bildirim, ekip görevi). Fiyat takvimin önerisi, normal fiyat boş gece ve son dakika indirimi olmadan; baz fiyat yoksa "—", minimum geceye takılan aralık fırsat değildir. "Fiyatı takvime yaz" mevcut onaydan geçer (yönetim + satış yazma), "ChatGPT'ye kampanya yazdır" `OPPORTUNITY_CAMPAIGN` istemi (olmayan olanak, hediye, sahte aciliyet yasak). Bugün'deki boş gece işi ve bildirim Fırsatlar'ı açar; aynı boşluk Fırsatlar'da görev şeridi olarak tekrar etmez. **İstem iskeleti:** her istem `# Lexbnb · <Türkçe başlık>` · Rol · İşletme · Görev · `## Veri` · `## Yanıt kuralları` · `## Yanıt biçimi` (`KIND_GUIDE`); sıkı çıktılı türler (şablon, ekran görüntüsü, genel analiz, reklam) kendi biçimini korur. Ağı `sales_opportunities_tests`, `chatgpt_prompt_engine_tests` P1–P6, `npm run test:browser:opportunities` (1280 + 390 px).

**Tahsilat düzenleme ve yöntem (kullanıcı 16.12.2026, göç yok).** Ödeme geçmişinde her satır "Değiştir" ile yerinde (panelin "Düzenle"si rezervasyonu açar; ad bilerek farklı)
güncellenir (`updateBookingPayment`, `booking_payments` UPDATE, RLS `can_write_sales`; silme yine yalnız yönetim). Kapanmış
aya düşen ödemede yalnız tür/yöntem/not değişir (phase57 `guard_booking_payment` ile aynı kural); dövizli ödemenin TL tutarı
düzenlenmez. 0 satır dönen güncelleme "kaydedildi" demez. Yönteme göre dağılım tek yerde: `BookingPaymentEngine.collectionsByMethod`
(yöntemsiz ödeme "Yöntem belirtilmedi", tahmin yok); Rezervasyonlar "Tahsil edilen" hücresi ve tahsilat kartı, Finans → Gelirler
"Alınan tahsilatlar" (ödeme tarihine göre, mülk süzgeci rezervasyonun mülkü; satış okuyamayan rolde gizli) bunu okur. Rezervasyon
listesi sıralaması `rezSortSelect` (önerilen · giriş tarihi · ciro; ciro tablodaki dönem payı, iptal sonda). Ağı
`ui_consistency_tests` TY1–TY12, SR1–SR5.
**Dövizli rezervasyon, Aşama 2 — TCMB kuru (kullanıcı 16.12.2026: "internetten çekemez miyiz? hesaba yattığındaki kurla", phase137).**
Tarayıcı TCMB'ye bağlanamaz (CSP `connect-src` yalnız Supabase, TCMB CORS vermez): `scripts/fx_rates_worker.js` (`npm run fx:sync`,
`.github/workflows/fx-rates.yml`, hafta içi 12:45 ve 15:15 UTC, elle tetiklemede `days` 1–800, ilk doldurma 400) TCMB günlük bültenini
(`core/tcmb_rates.js` ayrıştırır) service_role ile `public.fx_rates`'e yazar; tablo işletmeye ait değildir (tenant_id yok, sıfırlama/yedek
listesine girmez), oturumlu kullanıcı okur, yazamaz, anon okuyamaz. Kur türü **TCMB döviz alış** (ForexBuying). Tarih için kullanılan bülten:
o gün ya da en fazla 10 gün önceki en yeni bülten (hafta sonu/tatil), ekranda bülten tarihiyle yazar. Rezervasyon formu giriş gününün kurunu,
tahsilat formu **ödeme gününün** kurunu kendisi doldurur (tarih değişince yenilenir), formdaki ilk tahsilat rezervasyon gününden farklı
tarihliyse o günün kurunu kullanır; elle yazılan kur ezilmez, kayıtlı rezervasyonun kuru TCMB ile değişmez, başka dövize geçince eski kur
taşınmaz. Kur bulunamazsa alan boş kalır ve elle yazılır (uydurulmaz); tablo yoksa (`PGRST205`) istemci sessizce elle girişe, worker 0 ile
çıkar. Ağı `tcmb_rates_tests`, `booking_fx_tests` A1–A6, `phase137_fx_rates_live_tests` (worker gerçek TCMB'ye karşı test projesine yazar),
`npm run test:browser:fx` 39 kontrol. **phase135 ve phase137 17 Aralık 2026'da kullanıcı tarafından üretime uygulandı; üretimde
doğrulandı** (`production:readiness` BAŞARILI, `schema_migrations` 135 ve 137); aynı gün `days=400` ile ilk doldurma: 819 kur satırı.

**Dövizli rezervasyon, Aşama 3 — dönem kur farkı (kullanıcı 17.12.2026, göç yok).** Kur farkı **ödeme gününde gerçekleşir**: dövizli
ödemenin TL'si − aynı dövizin rezervasyon kurundaki TL'si (`BookingFx.paymentFxDiff`; TL ödeme ya da farklı dövizle ödeme fark üretmez).
Dönem toplamı `BookingFx.periodFxDiff` ödeme tarihine (`paid_on`) göre seçer, kazanç ve kayıp ayrı; rezervasyonu ya da rezervasyon kuru
bulunamayan dövizli ödemede fark uydurulmaz, sayısı notta yazar. Rezervasyon panelindeki fark (`collection().fxDiff`) aynı fonksiyonun
toplamıdır (eskiden TL ödemeyi dövize çevirip geri çevirdiği için kuruş sapıyordu). Finans → Gelirler'de "Alınan tahsilatlar"ın altında
"Kur farkı" (`renderIncomeFxDiff`, aynı mülk süzgeci ve rol kapısı; dövizli ödeme yoksa gizli): net · kazanç · kayıp ve ödeme ödeme
tablo (misafir rezervasyonu açar). **Ciroya, toplam gelire ve kâra girmez** (defter rezervasyonun TL tutarını kullanır). Ağı
`booking_fx_tests` X9–X11, `ui_consistency_tests` TY13a–d, `npm run test:browser:fx` 42 kontrol.

**Finans hedefleri ve toplu kapanış (kullanıcı 16.12.2026, göç yok).** Finans kartları kayıtlı hedefi kendi satırında yazar
(ciro, net kâr, gider tavanı, ADR, doluluk + RevPAR; `renderFinanceTargetLines`); hedef yoksa satır gizlidir. Ciro hedefi dönem
toplamıdır, diğerleri yalnız tek ay seçiliyken. Dönem Durumu'nda "Geçmiş ayları kapat (N)": liste `pendingCloseMonths` =
görev motorunun `monthNeedsClose` kuralı (bitmiş, kapanmamış, gecesi olan ay); her ay ayrı `close_monthly_period_atomic`,
reddedilen ay nedeniyle satırında kalır, diğerleri kapanır. Mülk adı/kodu alanlarında tarayıcı önerisi kapalı
(`autocomplete="off"`; sıfırlamadan sonra Chrome eski adları öneriyordu). Ağı `npm run test:browser:finance-close`.

K-04 sözleşmesi (kullanıcı kararı 23–25 Eylül 2026; phase45) — **OTA satırları K-05 ile değişti**:
```
Brüt Oda Geliri = brüt − misafirden alınan temizlik ücreti
Net Oda Geliri  = Brüt Oda Geliri − indirim − OTA komisyonu (K-05) ← "CİRO" (net konaklama geliri)
Temizlik Geliri = misafirden alınan temizlik ücreti  ← ayrı gelir kalemi
Diğer Gelir     = elle girilen diğer gelir (income_entries, phase97) ← ayrı gelir kalemi, ciroya girmez
Toplam Gelir    = Net Oda Geliri + Temizlik Geliri + Diğer Gelir   (iptaller hariç) ← kârın tabanı
Sermaye girişi  = ortak/sermaye girişi (income_entries CAPITAL) ← gelir DEĞİLDİR, kâra girmez
OPEX            = elle girilen giderler
                (OTA komisyonu K-05'ten beri burada DEĞİL — gelirden düşer)
                + Σ ödeme komisyonu       ← booking_payment_commissions, gecelere tahakkuk
                + Σ YAPILMIŞ temizliklerin maliyeti ← cleaning_tasks (status = DONE), yapıldığı günün ayı
NET KÂR         = Toplam Gelir − OPEX − CAPEX
ADR    = Net Oda Geliri / satılan gece
RevPAR = Net Oda Geliri / satılabilir gece
```
OTA komisyonu **gelirden düşer** (K-05); ödeme komisyonu gider yazılır. İndirim yalnız oda gelirinden
düşer ve gecelere tahakkukla dağılır. **Tek kaynak:** istemcide
`core/ledger_contract.js` (`computeFilterLedger` / `computeMonthLedger`),
sunucuda `compute_month_close_snapshot` ve `get_executive_dashboard_snapshot`
— ikisi aynı formül ve aynı rakamlarla ölçülür (`ledger_contract_tests` ↔
`phase45_cleaning_cost_live_tests`). Bir ekran kendi toplamını yapmaz: bir
zamanlar Finans, kokpit, KPI tablosu ve önceki dönem rozetleri dört ayrı
formülle aynı ay için farklı net kâr raporluyordu.

**"Ciro" = Net Oda Geliri (net konaklama geliri) — kullanıcı kararı 28.09.2026,
A1-G3.** Gerekçe (kullanıcı): "çoğu firma ek temizlik ücreti almıyor; karışıklığa
sebep olabilir." Ekranda "ciro" yazan her yer (Finans ve Bugün kartı, hedef,
geçen aya göre rozeti, mülk payı, aylık KPI tablosu, hedef ciro hesaplayıcısı)
`netRoomRevenue` / sunucuda `room_revenue` gösterir. **Kâr formülü değişmedi:**
kâr, marj ve gider oranı Toplam Gelir üzerinden kalır, çünkü temizlik maliyeti
OPEX'te durur; ücreti gelirden çıkarıp maliyeti bırakmak kârı olduğundan düşük
gösterirdi. Kâr köprüsü: Konaklama cirosu (+ Temizlik geliri = Toplam gelir) →
OPEX → CAPEX → Net kâr; temizlik geliri 0 ise o iki adım **görünmez**. Sunucu
iki alanı zaten döndürüyordu; **göç gerekmedi.** Bu karardan önce girilen aylık
hedefler toplam gelire göre girilmişti ve artık ciroyla karşılaştırılır.
`computeMonthActuals` ikisini ayrı taşır (`ciro`, `totalIncome`). Ağı
`ui_consistency_tests` S1–S6, `executive_snapshot_ui_tests`,
`ledger_integrity_tests` L-32/L-37.

**Aylık hedef formülü (Aşama 1, 19.10.2026):** Aylık hedef ciro ana hedeftir.
ADR elle değişirse gerekli gece `ceil(hedef ciro / ADR)`, gece elle değişirse
gerekli ADR hedefin altında kalmamak için yukarı doğru kuruşa yuvarlanmış
`hedef ciro / gece` olur. Hedef net kâr `hedef ciro × hedef marj`, **hedef
gider bütçesi tavanı** ise `hedef ciro − hedef net kâr`dır. Bu son değer bir
planlama sınırıdır; yukarıdaki USALI gerçekleşen OPEX/CAPEX hesabının yeni adı
veya yerine geçen formül değildir. Modal kayıt açılışında değerleri yeniden
hesaplamaz; yalnız kullanıcı girdisi bağımlı alanı değiştirir. Kapasite aşımı
%100'e sıkıştırılmaz ve kayıt reddedilir. Ağı `monthly_goal_calculator_tests`
ve `monthly_goal_ui_tests`.

**Net kâr hedefi (19.10.2026):** `net_profit_target` önceliklidir;
eski `profit_target` / `profitTarget` alanları yedektir. Eksik hedef `null`,
gerçek sıfır hedef `0` kalır; sıfır hedefte yüzde sapma hesaplanmaz.
Ağı `executive_snapshot_ui_tests` (servis); gerçek Chrome + ayrı test projesi turu
`scripts/monthly_goal_integration_tour.js` (9.7.1–9.7.3). Bugün'deki sunucu KPI şeridi 21.11.2026'da kalktı.

**Temizlik iki ayrı kalemdir; asla tek sayıya indirgenmez (2026-09-14 kararı).**

| | Alan | Nerede durur | Ne |
|---|---|---|---|
| Gelir | `cleaning_fee` | `bookings.cleaning_fee` | Misafirden alınan temizlik ücreti. **Brüt tutarın içindedir**, ayrı gelir kalemi olarak raporlanır. |
| Gider | `cleanCost` | `cleaning_tasks.amount` | Personele ödenen temizlik maliyeti. Rezervasyon kaydı görevi **planlı** açar; gider ve personel borcu ancak yönetici M kontrolünde işi onaylayınca doğar. Tahakkuk ayı `task_date` ayıdır; kontrolün tıklandığı gün değildir. "Ödendi" **yalnız ödemedir**, gider defterine satır yazmaz. Yapılmayan veya M kontrolü bekleyen temizlik ne gider ne borçtur. |

Maliyet için `bookings`'e **yeni sütun açılmadı, bilerek.** Denendi ve kırdı:
göçler Supabase panelinden elle uygulanıyor ama GitHub Pages push ile anında
yayına alıyor; yeni sütuna bağlı kod, göç uygulanana kadar **rezervasyon
kaydını tamamen kırıyor** (`booking_crud_tests` bu şekilde kırmızı oldu, çünkü
o test `mapBookingToDb()` çıktısını doğrudan insert ediyor). Maliyetin zaten
kalıcı ve doğal adresi temizlik borç defteridir; aynı sayıyı iki tabloda
tutmak ayrıca "hangisi doğru" sorusunu açardı. `syncBookingCleaningTasks()`
yüklemeden sonra değeri oradan geri okur.

Bir zamanlar rezervasyon ekranında **tek bir "Temizlik Ücreti" alanı** vardı ve o sayı
aynı anda hem `cleaning_fee` olarak (gelir) kaydediliyor hem de temizlik görevinin
personele ödenecek tutarı (gider) oluyordu. Misafirden 1.500 TL alıp personele
1.200 TL ödeyen işletmede aradaki 300 TL yok sayılıyordu: kâr marjı ve temizlik
borcu aynı anda yanlıştı. Ağı `core/booking_form_economics_tests.js` tutuyor.

Rezervasyonun bağlı bir temizlik görevi **yoksa** maliyet bilinmiyordur ve
**uydurulmaz** (§3.6). Eskiden istemci burada "maliyet = ücret" varsayıyor ve
görevi yalnız bellekte uyduruyordu (L-27); ödenince `booking_id`'siz yazılan
görev yeniden yüklemede eşleşmiyor, aynı temizlik yeniden borç doğuyordu (L-28).
Artık görev rezervasyon **kaydedilirken** veritabanına `booking_id` ile yazılır
(`syncBookingCleaningTaskToCloud`). Ağı `core/ledger_integrity_tests.js`.

Eski istemcinin "Ödendi" anında yazdığı `EXP-CLEAN-<görev>` gider satırları
silinmez (kapanmış aylarda durabilirler); defter formülü satırı olan görevi
ikinci kez saymaz.

**Personel borcu tek tanımdır: `isCleaningDebt(t)` = yönetici M kontrolüyle
onaylanmış ve ödenmemiş.** Temizlikçinin Z imzası işi tamamladığını bildirir,
tek başına gider/borç doğurmaz. M kontrolü bekleyen iş bulunan ay kapanamaz;
kontrol sonradan verilse bile tahakkuk `task_date` ayına gider.
Operasyon kartı ve temizlik rozeti bir zamanlar yalnız `!paid`'e bakıyordu:
26.09.2026'da gerçek hesapta kart "₺2.500 borç", hemen altındaki liste
"borç yok" diyordu (görev planlıydı). Ağı `core/ui_consistency_tests.js`.

**Açık arıza da tek tanımdır: `isMaintenanceTicketOpen(t)`** (RESOLVED/COMPLETED/
CANCELLED kapalı). Ana sayfa öncelik motoru ham satırda yalnız `!== 'RESOLVED'`
bakıyor ve her karta sabit "Öncelik: P1 / Durum: Açık" yazıyordu; iptal arıza
kritik eylem görünüyordu (L-98). Ana sayfa temizliği yalnız **bugün planlı**
görevden gösterir — Operasyon'un "Bugünkü turnover" kuralı.

**Kâr ölçülebilir mi: `isProfitUnmeasured` (K-04 eki, kullanıcı 27.09.2026, L-101).**
Dönemde ciro var ama **hiç gider yoksa** (elle gider + komisyon + temizlik
maliyeti + CAPEX = 0) net kâr ve marj "—" / "Gider kaydı yok; kâr ölçülemedi"
yazılır; "%100 marj" gösterilmez. "Gider yok" ile "gider henüz girilmedi" ayırt
edilemez. **Kapatılmış ay istisnadır**: kapanış defterin onayıdır, 0 gider
gerçek 0'dır. Ana sayfa, Finans, kâr köprüsü, aylık KPI tablosu, radar,
simülatör ve Raporlar aynı yardımcıyı kullanır.

**Arızanın satışa kapattığı gün tek tanımdır: `isTicketBlockingOn(ticket, gün, bugün)`**
(`core/property_sales_readiness.js`, L-246, 19.10.2026). Kapalı tarih aralığı varsa
yalnız o aralık kapanır (öncelik ne olursa olsun); aralığı olmayan kritik arıza yalnız
bugünü kapatır. Hazırlık durumu ve fiyat takvimi (`pricingMaintenanceBlocks`) bunu
kullanır. Eskiden hazırlık tarihe bakmadan her P1'i kapatıyor, fiyat takvimi yalnız
"Takvimi kapatır" işaretli kaydı görüyordu; 22–24.10 bakımı bugünü kapatıp fiyatta
açık görünüyordu. Kapalı tarih girmek takvimi kapatmak demektir (`saveMaint`).

**Fiyat takvimi (9.7, L-247…L-254):** bugünden 3 takvim ayı tek hesap
(`computePricingCalendar`), ay sekmesi yalnız gösterimi seçer; üst dönem filtresi yalnız
ADR kartını etkiler. Kural kaynağı: mülk istisnası > portföy (`tenant_settings.pricing_rules`)
> sistem varsayılanı (`SuggestedPriceEngine.DEFAULTS`); ekranda kaynağıyla yazar. Talep
kuralı gecenin **ayının** doluluğunu hedef dolulukla karşılaştırır. İşletme etkinlikleri ve
kapatılan tatiller `tenant_settings.pricing_special_days`. Yıllık hedef = aylık portföy
hedeflerinin toplamı. Göç gerekmedi. Ağı `g9_feedback_tests` L-246…L-254, tarayıcı kapısı 32/32b.

**Fiyatlandırma ekranı (yeniden tasarım, kullanıcı 07–08.11.2026):** iç sekmeler Takvim · Kurallar ·
Hedef · Rakipler (`pricingView`, `setPricingView`). Takvim Pazartesi başlangıçlı ay ızgarası +
ayrıntı paneli (`#pricingDayEditor`): tek gün "Bu fiyat neden?" basamakları motorun `reasons`'ından
(yeni hesap yok), çok gün toplu onay/elle fiyat. Hücrenin tam açıklaması `sr-only` metindir (testler
ve ekran okuyucu onu okur). Satış rolü `focusPricingDay` ile inceler, seçemez. **Talep kuralı kayıtlı
aylık doluluk hedefini kullanır** (`pricingOccupancyTargetOf`: mülk > işletme, 0/boş = yok); eskiden
hesaplayıcının oturumluk taslağına bağlıydı ve rezervasyon formu talep kuralını hiç uygulamıyordu.
`computePricingCalendar` üçüncü argümanı verilmezse kayıtlı hedef, açık `null` hedef yok demektir.
Hesaplayıcıya yazılan oran yalnız hesaplayıcıyı etkiler. Baz fiyatı sistem önermez; Kurallar'da geçen yıl
ADR'si ve son rakip fiyatı kanıt olarak durur. İnnerHTML sınırı SVG'yi sildiği için işaretler CSS'tir.
Göç gerekmedi. Ağı `g9_feedback_tests` F-01…F-18, tarayıcı kapısı 32/32b.

**Fiyatlandırma yeniden (kullanıcı 25.11.2026: "hiç anlamadım, müşteri de anlamaz"; karar bana bırakıldı):** menüde dört sekme, müşterinin dilinde: **Fiyatlarım** (takvim) · **Ciro planı** · **Rakipler** · **Ayarlar** (eski Kurallar). Hedef (ters hesap) ve Sonuçlar silinmedi, menüden çıktı: Ciro planı ve Fiyatlarım altındaki bağlantıyla açılır, `← Geri` taşır (`PRICING_NAV_VIEWS` ok tuşları yalnız menüde gezer). **Ciro planı** (kullanıcı isteği): her ev için doluluk (%10–100, 5'er) ve gecelik fiyat seçilir; ev cirosu = satılabilir gece × doluluk × fiyat, altta tüm evlerin toplamı; yaklaşık, kaydedilmez, hiçbir şeyi değiştirmez (`pricingPlanRows`). Satılabilir gece `computeMonthPerformance` kapasitesi (Bugün/Finans ile aynı); varsayılan doluluk kayıtlı aylık hedef > geçen yılın aynı ayı > boş, fiyat ayın açık gecelerinin ortalama önerisi > baz > boş (uydurma yok). Plan sekmesinde tek ev seçicisi gizlidir. **Rakip analizinden aktar** (Rakipler): rakip-analizi skill'inin `tarama_*.json` (+ `ayarlar.json` ilan numaraları) → `competitor_price_research` aynı `saveResearch` yoluyla; ev adıyla eşleşir, eve kapasitesi en yakın 5 Airbnb rakibi, gece başı = 2 gecelik toplam / gece, gün türü taramanın etiketinden, otel aktarılmaz, aynı ev+rakip+tarih atlanır (`core/rival_scan_import.js`). Ağı `pricing_plan_tests`, `rival_scan_import_tests`, tarayıcı kapısı 41 (`plan` dahil). Göç yok.

**Fiyat listesi (Otomasyon #2, Lex + Fox, 22.11.2026):** Takvim sekmesinde `Takvim · Liste` seçimi
(`setPricingCalendarMode`). Liste 3 sütun Lex tablosu: gün · fiyat (kayıtlı, yoksa öneri; rakip ortalamasının
%5/%15 üstü sarı/kırmızı işaret) · talimat (`pricingListRows`: kayıtlı ≠ öneri ise Artır/Düşür "kayıtlı → öneri",
eşitse Koru, kayıt yoksa Yap; phase101 yoksa "Öneri"). Yeni hesap yok. PDF/Excel her mülk ayrı sayfa
(`pricingListPages`). Dolu gün açık mor (Fox bilgi). Ağı `pricing_list_tests`.

**Fiyatlandırma 2. tur (kullanıcı 08.11.2026):** ufuk **12 ay** (`PRICING_HORIZON_MONTHS`; ay şeridi yatay
kayar, "3 ay" sabit metni yok). Kurallar'da tatiller varsayılan yakın 3 ay, ardışık aynı adlı günler tek
satır (`togglePricingHolidayGroup`). Seçili günler **CSV indir / Kopyala** (`pricingExportRows`: kayıtlı fiyat
esas, yoksa öneri; dolu/kapalı "—"; CSV `FinanceExportEngine.toCSV` formül korumalı). Gün panelinde **son
değiştiren** (phase101 `updated_by`/`updated_at`; tam geçmiş değil). 5. sekme **Sonuçlar**
(`core/pricing_outcome.js`, açılışta değil sekme çizilince yüklenir): geçmiş kayıtlı günün gerçekleşen gece
fiyatı defter tanımıyla (tutar − temizlik ücreti − indirim) / gece; yalnız fiyat kaydından **sonra** oluşturulan
rezervasyon karşılaştırılır, öncesi ayrı sayılır, `created_at`'siz/içe aktarılmış örneklenmez, örnek yoksa
`null`. Takvimde **geçen yıla göre** şeridi Analiz'in ileriye dolu hesabıdır (`BookingAnalytics.buildPaceFor`),
fiyatı değiştirmez. **Hedef** sekmesi sabit %80–%120 yerine kaynaklı senaryolar (`pricingTargetScenarios` →
`TargetRevenueCalculator.scenarioRows`): öneriler, doluluk hedefi, geçen yılki ve son 3 ayın doluluğu
(`computeMonthPerformance`), taban/yoğun fiyat, rakip ortalaması; ölçülemeyen satır "Gösterilemeyen"de
nedeniyle; taban altı/yoğun üstü/öneri dışı/"son 12 ayda görülmedi" uyarılı; odak yalnız uyarısız satırdan
seçer. **Kılavuz** "Fiyatlandırma nasıl çalışır?" + her sekmede açıklama. **Rakip adı** (phase115) ve **rakip
ortalaması** (`competitorAverage`: son 90 günde en yeni 5 farklı adlı rakibin son fiyatı, gün türüne göre)
**yalnız gösterimdir; öneri motoruna girmez** (kullanıcı kararı). phase115 durumu ayrı yoklama isteğiyle
sorulmaz (göç yokken konsola 400 düşerdi): satırlardan anlaşılır, bilinmiyorsa kayıt adla denenir, sütun
yoksa adsız tekrarlanır ve söylenir. Açılış JS bütçesi testi artık yayındaki LF boyutunu ölçer (CRLF çalışma
kopyası ~40 KB fazla gösteriyordu); sınır 2,2 MiB aynı. Takvim uyarıları `pricingCalendarWarnings` → başlık + neyi etkilediği + düzeltme düğmesi (yalnız yönetimde; `PRICING_WARNING_ACTIONS` sabit metindir, dağıtıcı ayrıştırır); `warn` öneriyi bozar, `info` bilgidir; kılavuzda "Takvimdeki uyarılar ne demek?". Kullanıcı turu düzeltmeleri (08.11.2026): "Onay bekleyen" kartı tıklayınca seçilecek sayıyı (bu ay) gösterir, 12 ay toplamı alt satırda; ay değişince seçim bırakılır; gidişat şeridi "bugünden sonraki geceler", alt kutu "ayın tamamı" der; gün panelinde rakip ortalaması varsa tek rakip satırı, kayıtlı günde fark "fiyat" diye yazar; Hedef sekmesinin kendi ay seçicisi (`pricingTargetMonth`); tatil düğmesi "Hariç tut / Dahil et"; dar ekranda tek gün seçilince panele kaydırılır. Ağı `g9_feedback_tests` F-19…F-30,
`pricing_outcome_tests`, `pricing_competitor_tests`, `phase115_competitor_name_live_tests`, tarayıcı kapısı 32/32b.

**Rezervasyon kayıt sınırları (L-300, kullanıcı kararı 27.10.2026):** 0 TL ve mülk
kapasitesini aşan kişi sayısı engellenmez, **sorulur** (`bookingSaveWarnings` +
`confirmBookingWarnings`; düzenlemede yalnız değişen alan). Komisyon brütün en fazla
%50'sidir (`bookingCommissionError`): form, WhatsApp, talepten dönüşüm, kanal
varsayılanı ve içe aktarım aynı sınırı kullanır. Rezervasyonlar sayfası üstteki dönem
ve mülk seçimiyle aynıdır; orada değişen ay/mülk üstte de değişir (hafta görünümü
yalnız takvim penceresidir). Göç gerekmedi. Ağı `g9_canli_tests` L-300a–n.

**Rezervasyon Takibi (kullanıcı onayı 25.12.2026, üç PR; PR 1 salt okunur).** Menüde 11. kalem
(`switchTab('tracking')`); hesap `core/booking_ops_tracking.js`, çizim ve veri `core/booking_ops_ui.js`
(`mountApp`), ikisi sekme açılınca yüklenir — app.js'te yalnız ince yükleyici (açılış bütçesi L-163).
Temizlik mevcut iki imzalı akıştan, fatura phase131'den okunur; paralel durum alanı açılmaz. **Giriş öncesi
temizlik ≠ rezervasyona bağlı görev:** bağlı görev o misafirin ÇIKIŞ temizliğidir (task_date = çıkış);
evi bu misafire hazırlayan, aynı mülkte önceki çıkıştan bu girişe kadarki temizliktir. İmzalanmış temizlik
zamanlamadan bağımsız "Onay bekliyor" gösterilir. Pencerenin alt sınırı önceki çıkıştır (erken çıkışta öne alınmış bağlı görev günü, L-280; "Çıkış yaptı" önceki misafir çıkmış sayılır), önceki konaklama yoksa 14 gün (`ARRIVAL_LOOKBACK_DAYS`); önceki konaklamaya bağlı görev de bu sınıra uyar (yapılmış görev tarih değişince taşınmaz). Gerçek durum aşamayı belirler: giriş günü geldiyse CHECKED_OUT = çıkış sonrası (konaklayanlarda yok, fatura takibi başlar, "Geçmiş"te), CHECKED_IN = konaklama. Fatura tablosu okunamadıysa fatura "—" (UNKNOWN), bekliyor sayılmaz. Saat okuması işletme değişiminde askıda kalmaz (`loadingFor`). başka bir etkin konaklamaya bağlı görev aday değildir (satış rolü iptal/tarih değiştirince görev yazılamaz, eski tarihte kalır); iptal/bilinmeyen rezervasyonun görevi yalnız DONE ise sayılır. Kayıt yok ≠ yapıldı; takip başlangıcından önce çıkmış
konaklama "Takip öncesi" (başlangıç ayarı aşağıda, PR 2). Saat `property_guest_settings`'ten
(yalnız iki sütun), yoksa 14:00/12:00 "varsayılan" etiketiyle; "şimdi" yalnız `nowParts(tarih, saatDilimi)`.
Filtre tercihi cihazda, kullanıcı kimliğiyle (görünüm tercihi, iş verisi değil); görünüm masaüstü/telefon ayrı (`view`/`viewPhone`, telefonda varsayılan kart). Telefonda arama + tek "Filtre" paneli, etkin filtre × ile kalkan etiket; kart başlığı villa, altında misafir; durum hapı "Bugün giriş/çıkış", "Konaklıyor", "Yaklaşan · N gün". Yüzen ＋ bu sekmede telefonda gizli (kart durumlarını örtüyordu; ekleme üst çubukta). app.js yükleyicisi ≤ 2 KB ve tek bağ `renderBookingOpsTab` (`booking_ops_ui_tests` A5–A7); PR 2/3 kodu ayrı tembel modüle, verisi sekme açılınca okunur. Plan ve 15:00 varsayılanı: `docs/REZERVASYON_TAKIBI_PLAN.md`. Staff görmez (rezervasyon
RLS'i `can_read_sales`). Ağı `booking_ops_tracking_tests`, `booking_ops_ui_tests`,
`scripts/booking_ops_browser_test.js`.
**PR 2 (phase145, 25.12.2026; üretimde BEKLİYOR).** Yazma yalnız sürüm denetimli RPC'lerle; tablolar istemciye
salt okunur (`can_read_sales`). Ev hazır rezervasyon başınadır (`booking_ops_status`; Phase 36 mülk hazırlığından
bağımsız), yazma `can_manage_operations`; yorum talebi ve misafir değerlendirmesi (İyi/Orta/Kötü + not)
`can_write_sales`; özel istek (`booking_special_requests`) satış-yazma ya da operasyon; notun metni değişmez,
yalnız Açık/Çözüldü. Fatura durumu `set_booking_invoice_status` ile `can_write_sales` **veya** `can_write_ledger`
(yalnız fatura; silme satışta kalır). Temizlik düğmesi mevcut iki imzalı akışı çağırır: imzalı iş →
`inspectCleaningExecution`; imzasız planlı iş → açık uyarıyla `markCleaningDone` ("temizlikçi imzası
kaydedilmez"); gider/borç mevcut kurallarla tek kez doğar, finansal geçişlerde genel geri alma yok.
Çakışma `VERSION_CONFLICT` + güncel satır döner (istisna değil, phase102 dersi); ekran güncel hâli gösterir,
"Yeniden uygula" niyeti yeni sürüme yazar. İşlem geçmişi (`booking_ops_events`) yalnız tetikleyiciyle yazılır;
temizlik görevi/imza ve fatura değişiklikleri dahil, değerlendirme notunun metni kaydedilmez; restore için
`SIDE_EFFECTS`. Takip başlangıcı ayarı yoksa phase145'in uygulandığı İstanbul günü (işletme sonra açıldıysa o
gün); değiştirmek `can_manage_tenant`. Özel istek son zamanı yoksa girişten önce eklenen istek giriş saatinde
beklenir, konaklama başladıktan sonra eklenen kendiliğinden gecikmez. **15:00/11:00:** phase145 iki sütunun
varsayılanını kaldırır, mevcut satırlara dokunmaz; `times_confirmed_at` boş ve tam 15:00/11:00 olan saat
"doğrulanmamış" yazılır, Takip ayarlarında "Doğru" ile onaylanır (saat değişmez). KVKK silme istek/not/puanı
siler; sıfırlama cascade, ayar korunur. Kod `core/booking_ops_service.js` (veri), `core/booking_ops_detail.js`
(açılır detay, ayarlar); misafir adı detayı açar, finans paneli "Rezervasyon panelini aç" düğmesindedir.
Göç yokken ekran PR 1 gibi salt okunur kalır ve bunu söyler. Telefonda dokunma hedefi ≥ 40 px. Ağı ayrıca
`booking_ops_service_tests`, `phase145_booking_ops_live_tests` (35 iddia, test projesi). PR 3: uyarılar,
özet çubuğu, ilerleme.

**Toplu aktarım özeti (`isBulkSummaryBooking`, "TOPLU AKTARIM — Ocak 2026") toplam
metriklere girer, kayıt ve gün başı metriklere girmez (L-103).** Ciro, gece,
ADR, doluluk doğrudur; rezervasyon adedi, takvimdeki gün, boş gece tespiti
özeti gerçek konaklama saymaz. Tanım tek yerde: `guest_crm_engine`.

**Analiz sekmesi (kullanıcı kararı 05.11.2026).** Girilen rezervasyonlardan mülk
mülk ve portföy analizi; `core/booking_analytics.js` hesaplar, `core/analytics_ui.js`
çizer. **Para ve gece kendisi hesaplamaz:** ay performansı `computeMonthPerformance`
(Bugün ve Finans KPI tablosuyla aynı), kanal cirosu ve ileriye dolu
`LedgerContract`'tan. Çok aylık dönemde ciro/gece/kapasite toplanır, oranlar
toplamdan hesaplanır. Kayıt başı metrikler (adet, konaklama, rezervasyon öncesi
süre, iptal, giriş günü) dönemi **giriş tarihine** göre seçer; toplu aktarım özeti
adede girmez. Rezervasyon öncesi süre `created_at`'ten; girişten sonra girilmiş ve
içe aktarılmış (`finance_import_batch_rows`, sekme açılınca bir kez okunur) kayıt
örneklenmez. Geçen yılın "aynı tarihte elde olan"ı, o ayın kaydı sonradan
girildiyse ölçülemez ("—"). Kıyas yoksa `null`, 0 değil. Varsayılan dönem **son
tamamlanan ay**; süren ay seçilirse "sürüyor" notu çıkar. Hedef kıyası yalnız
finans okuyabilen rolde (hedefler başka role yüklenmez); 0 girilmiş doluluk/ADR/
RevPAR hedefi "girilmemiş"tir. Sekme `canReadSalesRole`, `staff` görmez. Ekran
`innerHTML` kullanmaz (güvenlik sınırı `<svg>`'yi siler); grafik paleti koyu
yüzeyde renk körlüğü doğrulamasından geçti, halka en fazla 3 renk + "Diğer".
İki modül açılışta yüklenmez (açılış JS bütçesi 2,22 MiB — 16.12.2026 dövizle 2,2'den yükseltildi, L-163): Analiz ya da
fiyat ekranı ilk çizildiğinde `loadAnalyticsModules` önce motoru, sonra arayüzü
ister; fiyat ekranının gidişat şeridi (`buildPaceFor`) gelene kadar boş kalır.
Göç gerekmedi. Ağı `booking_analytics_tests`, `analytics_ui_tests`,
`analytics_integration_tests` (gerçek app.js ile birebir eşitlik).

**Pazarlama gerektiğinde yüklenir (kullanıcı 17.12.2026, açılış JS bütçesi L-163).** `core/marketing_ui.js` (~115 KB)
`index.html`'de yoktur; app.js `MARKETING_UI_URL` (damgayı `stamp_assets.js` yazar) ile sekme (`openMarketingWorkspace`),
"Rapor al" ve `goTo('marketing:…')` ilk istediğinde yükler; modül yüklenince `window.renderMarketingModule`'u kurar ve sekme
açıksa kendini çizer. app.js'te `renderMarketingModule` adında fonksiyon **bilerek yoktur** (eski demo ekranın koruması,
`legacy_marketing_removal_tests`). İndirilemezse ekran "Pazarlama yüklenemedi" der, sonraki açılış yeniden dener. Açılış JS
2,22 MiB sınırının ~109 KB altına indi. Yalnız bir ekranın kullandığı yeni büyük modül de aynı kalıpla yüklenir. Ağı
`marketing_ui_tests`, `npm run test:browser:marketing-lazy` (1280 + 390 px, 10 kontrol).

**Ana sayfa sunucu anlık görüntüsü tutmaz (21.11.2026).** Eskiden gizli KPI şeridi için
önbellek vardı ve deftere yazan her fonksiyon onu temizliyordu; şerit kalkınca önbellek ve
`invalidateExecutiveSnapshotCache` de kalktı (`ui_consistency_tests` F1 yokluğu ölçer). Bugün'ün
rakamları istemci defterinden (`computeMonthPerformance`), Finans ile aynı hesap.

Doluluk/RevPAR paydası: `getPeriodDayCount()` — **ayın gerçek gün sayısı**.
Bir zamanlar bir ekranda 30, diğerinde 31, bir başkasında 90 kullanılıyordu.

Ay bazında mülk kapasitesi ise **faaliyete başlama tarihinden** sayılır ve
tarihli, `blocks_availability` bakım kesintisi düşülür — sunucuda
`get_executive_dashboard_snapshot`, istemcide
`FinancialMetricsService.calculateAvailableNights`, **aynı kural**. Tarihsiz
eski "P1 + gün sayısı" kaydı düşülmez (sunucu düşmüyordu; istemci her ay
düşüyordu). Kapasite 0 ise doluluk/RevPAR `null` → "—" ve neden yazılır;
ayın gün sayısına **düşülmez** (uydurma, §3.6).

**Faaliyete başlama tarihi ilk rezervasyondan sonra olamaz (phase49).**
`activated_on` varsayılanı `CURRENT_DATE` ve mülk formu onu yazmıyordu:
mülkünü bugün ekleyip geçmişini içe aktaran işletmede geçmiş ayların
kapasitesi 0'dı. 26.09.2026'da gerçek hesapta ölçüldü — ana sayfa Eylül'de
"2 / 85 Gece" (doğrusu 150), Ağustos'ta "79 / 0 Gece" gösteriyordu. Aynı ay
için Finans'taki mülk tablosu %29 diyordu, çünkü paydayı seçen ay regex'i
ters bölülerini kaybetmişti (§5 kabuk tuzağı) ve L-36'nın kapasite düzeltmesi
**ilk günden beri hiç çalışmamıştı** — onu ölçen test yoktu. Ağı
`core/capacity_consistency_tests.js` (davranış: tablo gerçekten çizilir) ve
`core/phase49_activation_live_tests.js`.

**Gelirin aya yazılması — tahakkuk (accrual):**
Gelir **gecelere eşit bölünür**, her ay yalnızca kendi gecelerinin payını alır.
Ay sınırını kesen bir rezervasyonda bu şart:

```
04-28 → 05-03, 50.000 TL, 5 gece
  Nisan: 3 gece → 30.000 TL      Mayıs: 2 gece → 20.000 TL
```

Tek kaynak `getBookingFilterShare(b)` (app.js). Rezervasyondan para veya gece
toplayan **her** yer bu payı uygulamak zorundadır — altı ayrı toplama noktası var.

Bir zamanlar `isBookingInFilter()` yalnızca **giriş ve çıkış ayına** bakıyordu ve
Finans ekranı tutarın **tamamını** o aya yazıyordu. İki ayrı bozukluk:
- 04-28 → 05-03 rezervasyonu Nisan'da da 50.000, Mayıs'ta da 50.000 görünüyordu
  (**aynı para iki kez**, aylık toplamların toplamı gerçek cironun üstünde).
- 04-28 → 06-02 rezervasyonu Mayıs'ta **hiç görünmüyordu**, oysa Mayıs'ın 31
  gecesinin tamamı ona aitti.

`core/financial_metrics_service.js` (yönetici paneli) baştan beri gece bazında
dağıtıyordu; bu yüzden aynı ay için iki ekran farklı ciro veriyordu — 3.4'ün
başındaki hatanın başka bir kılıkta tekrarı. Ağı `core/revenue_attribution_tests.js`
tutuyor.

### 3.4.1 Ay kapanışı
Kapatılan dönem **mühürlüdür**. Koruma tetikleyicileri konaklamanın **tüm gece
aralığına** bakar ve hem **eski** hem **yeni** satırı kontrol eder — yoksa kayıt
kapalı aydan açık aya taşınarak kaçırılır.

Kapanış kaydı yalnızca RPC ile değişir; doğrudan `INSERT/UPDATE/DELETE`
reddedilir. Dönemi açmak ayrı bir işlemdir: `reopen_monthly_period_atomic`,
yalnızca **owner/admin**, **gerekçe zorunlu**, kayıt silinmez, `history_json`'a işlenir.

Kapanış anlık görüntüsü **sunucuda** hesaplanır (`compute_month_close_snapshot`).
İstemcininki de saklanır ve karşılaştırılır (`client_matches_server`,
`revenue_delta`). Bir muhasebe kapanışının rakamını tarayıcıya hesaplatmayın.

Ay **bitmeden** kapatılamaz (phase43, `PERIOD_NOT_ENDED`; "bugün" Europe/Istanbul).
phase20 yalnızca henüz başlamamış ayı reddediyordu; içinde bulunulan ay
kapatılabiliyor ve ayın kalan günlerine kayıt girilemez hâle geliyordu.
Kapalı dönemde temizlik görevleri de korunur (tarih/tutar/mülk); ödeme
durumu değişebilir, çünkü ödeme kapanıştan sonra yapılır.

### 3.5 Arayüzde sabit değer yasağı
`index.html`'de **sayı içeren hiçbir id** sabit bir değerle duramaz. Ya JS yazar ve
başlangıç değeri nötrdür (`—`), ya da gerekçesiyle `core/static_ui_value_tests.js`
içindeki ALLOWLIST'e eklenir.

Bu kural tesadüfi değil: bu oturumda bulunan hataların çoğu tam bu kalıptı —
`pricingAdrVal "₺16.500"`, `opsReadyPropsVal "5 / 5"`, `dummyMoMDeltas`,
`finActualRevenue "483.965 TL"`. Toplam 100'den fazla nokta.

**Rakamsız hüküm de sabit değerdir (L-100, 27.09.2026).** Finans'taki gidişat
radarında `"⚠️ Sezonsal Uçurum"` ve `"SKOR HESAPLANIYOR"` sabit yazıyordu;
radarın render fonksiyonu yalnız gizli `dashboard` sekmesinin planındaydı ve
Finans'ta **hiç çalışmıyordu**. Rakam içermediği için bu denetim görmedi.
Kural 6: JS'in yazdığı bir alan sonuç iddia eden kelimeyle (`uçurum`, `kritik`,
`şampiyon`, `dengeli`…) başlayamaz; eşleşme `toLocaleLowerCase('tr')` ile
yapılır. Bir blok hangi sekmenin içindeyse render fonksiyonu **o sekmenin**
`ACTIVE_RENDER_PLANS` satırında olmalıdır.

### 3.5.1 Telefon (mobil uyum, kullanıcı kararı 08.11.2026)

Sıra: **önce bütün ekranlar telefona uyar, en son PWA** (ana ekran simgesi;
service worker zaten var, PR #69). İş listesi ve ölçüm `docs/MOBILE_AUDIT.md`,
araç `node scripts/mobile_audit.js` (ilk ekran görüntüsü + kayan kutu, küçük
hedef, iOS yakınlaştırması). Belge düzeyinde taşma 0 iken ekran kullanışsızdı:
yapışkan başlık ilk ekranın yarısını alıyordu.

- **Telefon kuralı tek yerde:** style.css sonundaki `MOBIL KATMAN`, tek kırılım
  **640 px** (`mobile_shell_tests` K12). Eski dağınık 520/768/900 kuralları
  `:has(#id)` ile id özgüllüğü taşır; ezmek için aynı özgüllük gerekir.
- **Kabuk `core/mobile_shell.js`:** alt çubuk ve "Daha fazla" listesi rol
  kapısının gizlediği `.nav-tabs .tab-btn`'den türetilir — **ayrı rol listesi
  yazılmaz** (K4, §3.3.1). `switchTab`, `applyRoleNavigationVisibility` ve
  `handleFilterChange` `syncMobileShell()` çağırır. Menüye sekme eklerseniz
  "Daha fazla"ya kendiliğinden girer.
- Telefonda pencereler alttan açılan sayfadır; `.form-grid` tek sütundur ve
  satır içi `span 2` sıfırlanır; form alanları 16 px'tir (iOS yakınlaştırmaz).
  Rezervasyon formu (`#bookingModal`) kendi tam ekran kuralını korur.
- Tarayıcı kapısı 34: üst bar ≤72 px, alt çubuk, Daha fazla, dönem düğmesi.
- **Tablo telefonda kart olur:** `<table class="… mobile-cards">` yeter; `core/mobile_shell.js`
  hücrelere `data-label`ı başlıktan yazar (yalnız tablonun kendi satırları; iç içe tablo etkilenmez).
  Karşılaştırma tablosu kart olmaz: yana kayar, ilk sütun sabit. Ekran ekran kapılar 35–44
  (Bugün, Rezervasyonlar, Operasyon, Misafirler/Satış, Finans, Analiz, Fiyatlandırma, Mülkler, Pazarlama, Ayarlar). Sonradan çizilen tabloya `mobile-cards` verilirse
  `data-label`ları çizen kod yazar (gözlemci yalnız açılışta var olan tabloları izler). `analytics.css`
  style.css'ten sonra yüklenir: Analiz kuralları `#tab-analytics` önekiyle yazılır.

### 3.6 Demo yok / uydurma veri yok
Demo portföyü ve paralel yerel yolu **tamamen kaldırıldı** (2026-09-13).
Yeniden kurulacaksa **Supabase'de gerçek bir tenant** olarak kurulmalı — paralel kod yolu değil.
Sebep: test edilmeyen ikinci bir yürütme yolu üretimde çalışıyordu ve bulunan her hata sınıfının kaynağıydı.

**Uydurma veri yasağı (2026-09-13 taraması).** Demo portföyü kaldırıldıktan sonra
artıkları uygulamanın içinde kaldı ve müşteriye gösterilmeye devam etti:
indirilebilir yönetici raporu sabit "5.004.165 TL ciro / 88-100 skor" yazıyordu,
AI finans analisti cirosu sıfırdan büyük **herkese** "Villa Azure Bay liderliği"
diyordu, ilan eleştirmeni her URL için 79/100 uyduruyordu, boşluk gecesi motoru
gerçek boşluk yoksa üç tane uyduruyordu.

Kural: **hesaplanamayan yerde rakam yazılmaz.** Bir özellik gerçek veriyi
ölçemiyorsa (ör. OTA ilan puanı) bunu açıkça söyler; skor uydurmaz.

Ağı `core/demo_residue_tests.js` tutuyor — kaynak taraması. Uydurma villa adları,
sabit tarihler, ilk müşterinin rakamları, silinmiş `DEFAULT_*` referansları,
kapsam dışı villa seçicileri ve "yoksa uydur" kalıbı için kırılır.

**Sıfır olmayan varsayılan, uydurma veridir (2026-09-17 taraması).** `x.roas || 8.0`
kalıbı masum görünür ama tam olarak ölçülmemiş bir şeyi ölçülmüş gibi gösterir.
Pazarlama ekranı bu kalıpla doluydu ve **bomboş bir hesapta bile** rakam yazıyordu:

- `runAIMarketingAdvisor` — "AI Analizini Yenile" düğmesi onu **argümansız**
  çağırıyordu, yani her zaman `context = {}` yolundan geçiyordu: Meta 8,0x /
  Google 9,5x ROAS, 28.000 TL OTA komisyonu, "tahmini **+32.000 TL ek ciro**",
  sabit arama kelimeleri ve şehir listesi.
- `runMarketingBudgetSimulation` — kutunun etiketi "Geçmiş ROAS'a göre
  hesaplanır" diyordu; gerçekte sabit 9,5x / 8,0x / 10,5x çarpanlarıyla
  "Beklenen Toplam Ciro" üretiyordu.
- `detectGapNights` — gecelik fiyatı **silinmiş demo anahtarlarına** bağlı bir
  merdivenden alıyordu (`vKey === 'AZURE' ? 18000 : ... : 12000`). Bu rakam
  yalnızca ekranda kalmıyordu: "Durum" ve "Flaş Hikaye" düğmeleri onu
  **misafire gönderilen metne** koyuyordu.
- Satış kapanış asistanı — misafire "1.200 m² korunaklı bahçe, ısıtmalı
  jakuzi, sınırsız meşe şömine odunu, Akdeniz kıyısı" yazıyordu ve "1 çuval
  odun hediye", "%30 avantajlı" gibi **işletmenin yerine getirmek zorunda
  kalacağı taahhütler** veriyordu. Hiçbiri mülkün verisinden gelmiyordu.
- Mülk formu ve içe aktarım — `base_price: v.basePrice || 20000` ve
  `clean_cost: ... || 1500` **Postgres'e yazıyordu**. Kullanıcının hiç
  girmediği bir fiyat mülkün gerçek fiyatı oluyor, oradan fırsat fiyatına ve
  misafire giden metne taşınıyordu.
- Temizlik tutarı — `cleanCost || 1500` **borç defterine** yazılıyordu.

`|| 0` ve `?? 0` yasak değildir: toplamada 0 etkisiz elemandır. Yasak olan
**sıfır olmayan** varsayılandır. Ölçülemeyen değer `null` taşınır, ekranda "—"
yazılır ve **neden** ölçülemediği söylenir.

Pazarlama ekranı `renderAll()` içinde **değildir** (sekme açılınca çalışır);
bu yüzden render hattı testi onu hiç koşmuyordu. `render_pipeline_tests` artık
sahte DOM ile `renderMarketingModule` + danışman + simülatörü de koşuyor ve
boş işletmede ekranda uydurma rakam çıkmadığını doğrudan ölçüyor.

**"Bugün" sabit yazılmaz.** Tek kaynak `getTodayStr()`. Bir zamanlar 20 ayrı
yerde `'2026-09-07'` sabitti ve yalnızca ekranı değil **kayıtları da** bozuyordu:
temizlik ödemesi hangi gün işaretlenirse işaretlensin ödeme tarihi 2026-09-07
kaydediliyordu.

**Dönem ve mülk listeleri müşterinin verisinden üretilir.** Dönem seçicileri
2025-07..2027-12 arasında sabitti (`refreshPeriodSelectors` +
`computeFinancialMonthRange` ile düzeltildi); villa seçicilerinin tamamı
`updateAllVillaDropdowns` kapsamında olmalı.

### 3.7 Veri sıfırlama
"Sıfırla" tuşu bulut hesabında **hiçbir şey yapmıyordu** — yalnızca "bu işlem bulut
hesabınızdaki kayıtları silmez" uyarısı gösteriyordu.

`reset_tenant_data(tenant_id, 'VERILERI SIFIRLA')` — tek transaction, **yalnızca
owner**, yazılı onay zorunlu, 33 tablo. **İşletme ve ekip üyeleri korunur**; sadece
defterler boşalır. Hesabı tamamen kapatmak ayrı bir işlemdir (`delete_my_account`).

Sıfırlama sırasında beş koruma `fn_tenant_reset_in_progress()` ile askıya alınır
(kapanmış dönem ×2, kapanış kaydı, kabul edilmiş teklif, gönderilmiş mesaj).
Yeni bir koruma eklerken aynı istisnayı tanımlayın — yoksa sıfırlama yarıda kalır
ve kısmi veriyle daha kötü bir duruma yol açar. Bayrak işlem sonunda kapanmalı;
`tenant_reset_tests` 13. iddia bunu ölçer.


---

## 4. Çalışma düzeni

### 4.1 Commit öncesi
```bash
node stamp_assets.js     # varlıkları içerik hash'iyle damgala (ZORUNLU)
npm run verify:migrations # göçlerin içerik bütünlüğü + bağımlılık sırası
npm run templates:check   # yayınlanan örnek şablonlar üreticiyle uyumlu mu
npm test                  # 197 çevrimdışı/güvenli süit, 1893 iddia (3 Ekim 2026)
npm run test:bootstrap    # test projesine eksik göçleri uygula (--check salt okunur)
npm run test:live         # 241 süit (197 güvenli + 44 canlı), 2727 iddia; yalnız ayrı test projesine karşı
```
`stamp_assets.js --check` güncel değilse hata verir — CI'ya konabilir.

**Damgalayıcı iki yeri birden kapsar.** `index.html`'deki `src`/`href` damgalarına ek
olarak, `core/marketing_ui.js` bağımlılıklarını `<script>` etiketiyle değil kendi
içindeki bir tabloyla (`'core/marketing_engine.js?v=xxxxxxxx'`) çalışma anında
yüklüyor. Bu damgalar bir zamanlar elle yazılmıştı ve **15'inin 15'i de** dosya
içeriğiyle uyuşmuyordu — yani o dosyalar için önbellek kırma hiç çalışmıyordu.
Yeni bir çalışma anı yükleyici eklerseniz dosyayı `stamp_assets.js` içindeki
`SATELLITE_FILES` listesine ekleyin, yoksa `--check` onu görmez.

`index.html` kendi başına 10 dakika önbelleklenir (GitHub Pages `max-age=600`, başlık
değiştiremiyoruz). Deploy sonrası eski sürüm görürseniz `Ctrl+Shift+R`.

**Service worker (`sw.js`, giriş hızı 2. aşama, 08.11.2026).** Tekrar girişte damgalı
(`?v=hash`) dosyalar önbellekten gelir (önce önbellek; yeni damga eskisini siler), giriş
sayfası **önce ağdan** gelir (yeni yayın bir sonraki açılışta görünür; ağ yoksa önbellekteki),
yazı tipi/marka dosyaları eskiyken-yenile. Yalnız aynı köken + GET: Supabase, Turnstile ve
Cloudflare hiç önbelleğe girmez. Ölçüm (yerel, yavaş 4G + 4x CPU): tekrar giriş 24 sn → 2 sn,
ağ isteği 60 → 0 (giriş sayfası hariç). localhost ve `?ci-browser=1`'de kayıt yapılmaz
(Playwright `page.route` SW isteklerini görmez); yerelde ölçmek için `?sw=1`. "Önbelleği temizle"
(`forceHardRefresh`) kaydı da siler. Önbellek sürümü `sw.js` içindeki `CACHE_VERSION`'dır;
damgalama mantığı değişirse artırın. **Acil kapatma:** `sw.js` başındaki yorumdaki gövdeyi
yayınlayın (önbellekleri siler, kaydı kaldırır). Ağı `core/service_worker_tests.js`.

**Giriş hızı 3. aşama (kullanıcı 28.11.2026: "girişte aşırı kasıyor").** Ölçüm (12 mülk, 2.500 rezervasyon,
4x CPU): Bugün çizimi 1,2 sn → ~0,35 sn. Nedenler: fiyat motoru her gün için mülkün **tüm** geçmiş rezervasyonlarını
tarıyordu (şimdi yalnız ufka değenler, gün durumu bir kez; sonuç birebir aynı) ve her ekranın görev bölümü boş gece
için 12 aylık takvimi mülk başına baştan hesaplıyordu. `renderAll`/`switchTab` **çizim penceresinde** (`withRenderPass`)
çalışır: fiyat takvimi, boş geceler ve hazırlık temizlikleri bir kez hesaplanır ve veri değişmedikçe sekme geçişinde
yeniden kullanılır. Önbellek her `renderAll`, yeni `appData`, imzadaki defter değişimi ve `switchTab` dışındaki her
`LexbnbActions` eylemiyle boşalır; çizim dışında (kayıt, testler) yoktur. Pahalı yeni bir türetilmiş hesap eklerken
aynı `renderPassMemo` kalıbını kullanın; veri yazan akış `renderAll` ya da `loadTenantAppData` çağırmalıdır.
Ağ: davet, üyelik ve kişinin izin satırları aynı anda istenir (4 ardışık adım → 2; davet kabul edilirse üyelik yeniden
okunur), Supabase `preconnect`. Ağı `core/login_speed_tests.js`.

**Yedek (L-42, K-01):** `npm run backup` — haftalık, Pro plana geçene kadar.
Hedef deponun DIŞINDA (`Masaüstülexbnb-yedekler`); geri yükleme `npm run restore`.
Yedek geri yüklenebilir olduğu için yedektir: canlı tur (`backup_restore_live_tests`)
işletmeyi siler ve yedekten birebir geri getirir. Ayrıntı: `docs/BACKUP_RESTORE.md`.

**Uygulama içi işletme yedeği (L-42 2. kısım, 27.10.2026):** Ayarlar → İşletme
Yedeği, yalnız sahip. Sahibin **kendi oturumuyla** (RLS altında) tek `.json`
indirir (`core/tenant_backup_export.js`, biçim `lexbnb-backup/1`); geri yükleme
`npm run restore -- <dosya.json>` (dosya başka işletmeye yüklenmez). Supabase
OpenAPI'yi kullanıcı oturumuna vermez (401), bu yüzden tablo listesi
`TENANT_TABLES`'tadır; **yeni bir `tenant_id` tablosu açarsanız oraya ekleyin**,
`tenant_backup_export_tests` A1 göçlerle karşılaştırıp kırılır. Okunamayan
tablo yedeği "eksik" yapar ve dosya indirilmez. Kullanıcıya kapalı yan etki
tabloları (reklam günleri, davet kuyruğu) bilerek yoktur; geri yükleme türetilmiş
reklam günlerini silmez (`DERIVED`), davet kuyruğunu temizler. Canlı tur
`tenant_backup_live_tests`: yedek → `reset_tenant_data` → geri yükleme, her tablo
satır satır aynı.

Yeni bir tetikleyici başka tabloya satır yazıyorsa hedef tabloyu
`core/restore_engine.js` içindeki `SIDE_EFFECTS` listesine ve geri yükleme ağına
ekleyin; yoksa restore temiz bir tur olmaz. Silme kilitleri de yedek/restore
ve bakımın kullandığı `service_role` için açıkça muaf olmalıdır.

### 4.2 Göç (migration) uygulama
DDL, PostgREST üzerinden çalıştırılamaz ve `.env`'de doğrudan Postgres bağlantı dizesi yok.
**Göçler Supabase Dashboard → SQL Editor'den elle çalıştırılır.** Her göç dosyasının
sonunda kendi doğrulama bloğu vardır; başarısızsa `RAISE EXCEPTION` ile durur.

Uygulanmış göçler: phase13 (kullanıcı silinebilirliği), phase14 (son-sahip koruması),
phase15 (cascade istisnaları), phase16 (ekip daveti), phase18 (hesap kapatma),
phase19 (atomik rezervasyon silme), phase20 (ay kapanışı bütünlüğü),
phase21 (veri sıfırlama), phase17 (pazarlama — 14 tablo + 20 fonksiyon,
2026-09-13 doğrulandı).

phase22 (`anon` yetkisinin geri alınması), phase23 (çapraz kiracı yazma açığı),
phase24 (RGVQI denetim düzeltmeleri), phase25 (bulgu incelemesinde yetki sırası)
ve phase26 (mülk koruması istisnaları) **14 Eylül 2026'da uygulandı.**

phase27 (misafir CRM bağlantısı) ve phase28 (misafir tercihleri, iç notlar,
izin geçmişi) **15 Eylül 2026'da uygulandı**; üretime sorularak doğrulandı
(§4.2 sütun sorgusu: `bookings.primary_guest_id`, `guests.preferences`,
`guests.tags`, `guest_consent_events` — hepsi mevcut). İkisi ayrıca test
projesine `npm run test:bootstrap` ile uygulandı ve sıfırdan kurulan bir
şemada temiz çalıştıkları görüldü.

**phase29 (`migration_phase29_notification_authz_order.sql`) 20 Eylül 2026'da
üretime uygulandı ve doğrulandı.** Test projesinde de kurulu
(`npm run test:bootstrap:check`: 0 eksik, 42 uygulanmış; phase32 dahil).
Ne yaptığı: `acknowledge_notification_atomic` ve `resolve_executive_alert_atomic`
için yetkiyi satır kilidinden öne alır, varlık oracülünü kapatır ve `anon`
yetkisini geri alır. Ağı `core/notification_authz_tests.js` (16 iddia).

Doğrulama, aynı gün iki kez §4.2 yöntemiyle yapıldı — **önce ve sonra**:

```
UYGULANMADAN ÖNCE (anon anahtarı, var olmayan UUID):
  acknowledge_notification_atomic -> 200 {"error": "NOTIFICATION_NOT_FOUND", "success": false}
  resolve_executive_alert_atomic  -> 200 {"error": "ALERT_NOT_FOUND",        "success": false}

UYGULANDIKTAN SONRA:
  acknowledge_notification_atomic -> 42501 permission denied for function
  resolve_executive_alert_atomic  -> 42501 permission denied for function
```

Fonksiyonun kendi hata mesajı yerine `permission denied` dönmesi, göçün
uygulandığının kanıtıdır. Bu ayrım §4.2'nin yetki göçü testidir ve
salt okunurdur — üretime kayıt bırakmaz.

**Ertelenmiş yan etki — phase39 ile kapatıldı (22 Eylül 2026).** phase29
`FOR UPDATE` satır kilidini tamamen kaldırdı (yetki kontrolünün kilitten önce
gelmesi böyle sağlandı). `SELECT` ile `UPDATE` arasında satır silinirse
`UPDATE` 0 satır etkiliyor ama fonksiyon yine `{"success": true}` dönüyordu.

Pratik risk küçüktü ve **ertelenmesi doğruydu**: bu satırlar tek tek
silinmiyor (yalnızca kiracı sıfırlama ve hesap kapatma akışlarında, cascade
ile), pencere mikrosaniye ve istemci `success` üzerinden yıkıcı bir iş
yapmıyor. **Kalması doğru değildi**: yanlış olan, fonksiyonun *yapmadığı* bir
işi yaptım demesidir — "kaydettim" deyip kaydetmeyen `saveAppData()` ile aynı
aile (§1, §6).

phase39 `GET DIAGNOSTICS ... ROW_COUNT` ile 0 satır durumunu `success: false`
+ `NOTIFICATION_GONE` / `ALERT_GONE`'a çevirir. `RAISE` değil `success: false`
seçildi: çağıran zaten bu sözleşmeyi okuyor ve 0 satır bir **hata değil,
sonuçtur** — kayıt artık yoktur. Yetki ihlalleri `42501` istisnası olmaya
devam eder.

**`FOR UPDATE` geri getirilmedi.** Kilit yetki kontrolünden önce alınamaz
(phase29'un düzelttiği açık buydu) ve kilidi yetkiden *sonra* almak pencereyi
kapatmaz, yalnızca daraltır. 0 satırı dürüst raporlamak hem daha basit hem
daha doğru.

**0 satır dalı istemciden sahnelenemez**, bu yüzden canlı süitte test
edilmiyor: satır çağrıdan önce silinmişse yetki kapısı devreye girip `42501`
döner, `UPDATE`'e hiç gelinmez. Dalın varlığını **göçün kendi doğrulama bloğu**
ölçüyor — `pg_get_functiondef` ile gövdeyi okuyup `ROW_COUNT` yoksa
`RAISE EXCEPTION` yapıyor. Canlı süitin ölçtüğü şey, phase39'un bu dalı
eklerken phase29'un kazanımlarını **kaybetmediğidir** (`CREATE OR REPLACE`
gövdeyi bütünüyle değiştirir).

**phase39 23 Eylül 2026’da üretime uygulandı ve doğrulandı.** SQL Editor’de
hatasız tamamlandı (doğrulama bloğu gövde üzerinde koştu). Dışarıdan salt
okunur iki ölçüm: anon ile iki RPC `401 42501` (phase29 kapısı yerinde) ve
`schema_migrations` satırı `39 phase39_notification_rowcount` mevcut.

**phase30 (`migration_phase30_booking_channel_settings.sql`) 20 Eylül 2026'da
üretime uygulandı ve doğrulandı.** `tenant_booking_channels` tablosu üretimde
mevcut; anon tablo sorgusu eksik şema (`PGRST205`) yerine `401 permission
denied for table` ve anon `save_tenant_booking_channel` çağrısı `401/42501
permission denied for function` döndürdü. Böylece hem göçün varlığı hem de
doğrudan/anon yazma kapısı, üretime kayıt bırakmadan doğrulandı. Test projesinde
owner/manager, viewer, anon, çapraz tenant, özel kanal rezervasyonu ve pasif
kanal geçmişi dahil canlı süit 26/26 geçti.

Bu satır aynı gün **iki kez** ölçüldü ve cevap değişti: önce
`404 PGRST205 Could not find the table` (uygulanmamış), sonra
`401 42501 permission denied` (uygulanmış). §4.2'nin "dosyaya bakarak
anlaşılmaz, üretime sorulur" kuralının canlı örneği — aradaki fark saatlerle
ölçülüyor ve belge tek başına asla güncel değildir.

**phase31 (`migration_phase31_local_state_persistence.sql`) 21 Eylül 2026'da
üretime uygulandı ve doğrulandı.** Test projesinde de kurulu. `saveAppData()`'nın açık
kalan son altı kalemini kapatır: `marketing_campaigns`, `influencer_collabs`,
`tenant_settings`, `property_operator_notes`, `property_pricing_ladder`,
`housekeeping_status_overrides`. Ayrıca `reset_tenant_data`'yı yeniden
tanımlar — yeni defterler silme listesine girer, **kiracı ayarları bilerek
girmez** (ayar defter değildir, §3.7).

Fiyat merdiveni `properties`'e **sütun olarak eklenmedi, bilerek**: mülk
CRUD'una yeni sütun sokmak, göç uygulanana kadar mülk kaydetmeyi tamamen
kırar — `bookings`'te bir kez yaşandı (§3.4). Merdiven ayrı tabloda durur ve
göç uygulanana kadar yalnızca merdiven kaydı çalışmaz; `saveAllSettings`
bunu kullanıcıya açıkça söyler. Basamaklar **NULL olabilir**: girilmemiş bir
basamak 0 değil, bilinmiyordur (§3.6); göç bunu `PHASE31_LADDER_STEP_NOT_NULLABLE`
ile doğrular.

**phase36 (`migration_phase36_property_sales_readiness.sql`) 21 Eylül 2026'da
kullanıcı tarafından Supabase SQL Editor'de hatasız uygulandı.** Phase31'in
`housekeeping_status_overrides` tablosunu değiştirmeden,
ileri yönlü bir kısıt genişletmesiyle dört satış hazırlığı durumunu ekler:
`SALES_READY`, `NEEDS_CLEANING`, `BLOCKED_MAINTENANCE` ve
`NON_BLOCKING_ISSUE`. Eski `READY/CLEANING/OCCUPIED` satırları istemcide
normalize edilir. `paid` yalnız ödeme durumudur; satış hazırlığı hesabına
katılmaz. Göç test projesinde bootstrap ve canlı RLS süitiyle doğrulandı.
Üretimde `pg_constraint` için salt-okunur bir sorgu yolu bulunmadığından,
kullanıcının SQL Editor başarı bildirimi dışında bağımsız katalog doğrulaması
yapılmadı; üretime doğrulama amacıyla test kaydı yazılmadı.

Doğrulama §4.2'nin tablo sorgusuyla, önce ve sonra yapıldı:

```
UYGULANMADAN ÖNCE (anon anahtarı, altı tablo):
  ...?select=tenant_id&limit=0  -> 404 PGRST205 Could not find the table
  properties.floor_price        -> 400 42703    column does not exist

UYGULANDIKTAN SONRA:
  ...?select=tenant_id&limit=0  -> 401 42501    permission denied for table
```

Tek ölçüm §7'nin **iki katını birden** kanıtlar: tablo adının bilinmesi
tabloların var olduğunu, `42501` dönmesi `anon` yetkisinin geri alındığını
gösterir. Yetki bırakılsaydı çağrı RLS'e kadar girip `200 []` dönerdi —
veri sızmazdı ama koruma tek katlıya düşerdi (Phase 17'de yaşanan).

Göçün iç değişmezleri (RLS, tetikleyiciler, merdivenin NULL kalabilmesi,
sıfırlama listesi) ayrıca sorulmadı: hepsini göçün kendi doğrulama bloğu
ölçüyor ve koşunun `PHASE31 OK` ile bitmesi on bir kontrolün de geçtiği
anlamına geliyor.

Uygulama ve doğrulama adımları: `docs/PHASE31_DEPLOY_PACKAGE.md`.
Ağı `core/phase31_persistence_tests.js` (64 iddia, çevrimdışı) ve
`core/phase31_isolation_tests.js` (27 iddia, canlı — RLS çapraz kiracı,
anon kapısı, sıfırlama). Eski gövdeye karşı ölçüldü: 64 iddianın **32'si**
kırılıyor.

**phase32 (`migration_phase32_executive_snapshot_ui.sql`) 21 Eylül 2026'da
üretime uygulandı ve doğrulandı.** Göçün transaction içindeki doğrulama bloğu
`room_revenue` sözleşmesini, `authenticated` yetkisini ve kapalı `anon`
yetkisini denetleyerek hatasız tamamlandı. Ardından üretime yapılan anon RPC
çağrısı `401/42501 permission denied for function` döndürdü; fonksiyonun
varlığı ve anon kapısı üretime kayıt bırakmadan ayrıca doğrulandı. Test
projesinde `executive_snapshot_tests` 23/23 geçti.

**phase41 (`migration_phase41_role_authz_hardening.sql`) 23 Eylül 2026'da
test projesine ve üretime uygulandı, üretimde doğrulandı.** Rol ve kiracı yetkilerini
sıkılaştırır: worker RPC'leri yalnız service_role, mesajlaşma/uyarı/bildirim
tablolarında rol bazlı yazma, kişisel bildirim, rezervasyon silme
owner/admin/manager, her `tenant_id` tablosunda değişmezlik tetikleyicisi,
`anon` tablo yetkisi yok, üyeliği olan hesaba ikinci işletme yok,
`schema_migrations` RLS. Canlı süit `phase41_authz_live_tests` 38/38 (göçten
önce 29 kırmızı). Uygulama ve doğrulama: `docs/PHASE41_DEPLOY_PACKAGE.md`.
Üretim doğrulaması (§4.2, salt okunur): anon ile `guests`, `profiles`,
`scheduled_messages`, `extension_offers` sorguları `200 []` yerine `401 42501`
döndü; `schema_migrations` defterinde `41 phase41_role_authz_hardening` var.

**phase43 (`migration_phase43_period_reset_integrity.sql`) 23 Eylül 2026'da
test projesine ve üretime uygulandı; üretimde doğrulandı
(`schema_migrations` 43 mevcut).** L-08…L-11: ay bitmeden kapanış
yok, sıfırlama izi, `financial_transactions` sıfırlamayı kilitlemiyor, kapalı
dönemde temizlik ve rezervasyonun raporlanan alanları, hesap kapatmada
silinen kullanıcı kimliğinin boşalması. L-12 (sahipsiz fotoğraf) göçte değil,
gece worker'ı: `npm run storage:orphan-cleanup`. Canlı süit
`phase43_period_reset_live_tests` 25/25 (göçten önce 16 kırmızı).
Paket: `docs/PHASE43_DEPLOY_PACKAGE.md`.

**phase38 ve phase40 durum notu (25 Eylül 2026):** ikisi de repo manifestinde
ve test projesinde kurulu. Phase40'ın `property_analysis_contexts` tablosu
üretim OpenAPI'sinde görüldü; üretimde uygulandığı salt okunur olarak
doğrulandı. Phase38 mevcut `get_executive_dashboard_snapshot` imzasını yeniden
tanımlar ve `schema_migrations` defterine yazmaz; dış OpenAPI imzası phase32 ile
aynı olduğundan üretimdeki phase38 gövdesi bağımsız olarak ayırt edilemedi.
Bu yüzden phase38 üretim durumu **doğrulanmamış** olarak kalır; varmış gibi
raporlanmaz.

**phase42 (`migration_phase42_lead_identity_contract.sql`) ve phase44
(`migration_phase44_pricing_late_deploy_hardening.sql`) test projesine ve
üretime uygulandı; üretimde `schema_migrations` defterindeki 42/44 kayıtlarıyla
doğrulandı.** Phase42 `leads.guest_name` alanını nullable yapar ve "ad veya
telefon" CHECK kuralını korur. Phase11 fiyat tabloları ve iki fiyat yazma RPC'si
de üretimde vardır; phase44 bunların geç dağıtım sertleştirmesidir. Sade fiyat
motoru bu yüzeyleri ana akışta kullanmasa da istemci uyumluluğu ve güvenlik
kapısı nedeniyle production readiness, yedi fiyat tablosunun ve iki RPC'nin
anon erişime kapalı kaldığını denetlemeye devam eder. Tarihsel uygulama paketi:
`docs/PHASE42_DEPLOY_PACKAGE.md`.

**phase49 (`migration_phase49_property_activation_floor.sql`) 26 Eylül 2026'da
test projesine ve üretime uygulandı; üretimde doğrulandı.** Mülkün faaliyete
başlama tarihi (`activated_on`) ilk iptal edilmemiş rezervasyondan sonra
olamaz: mevcut veri geri çekilir, daha eski rezervasyon tarihi kendiliğinden
çeker, sonraya alma ve kapanmış aya dokunan değişiklik reddedilir (§3.4).
Canlı süit `phase49_activation_live_tests` 12/12 (göçten önce 9 kırmızı);
`BEGIN…ROLLBACK` içinde iki kez koşuldu, idempotent. Dışarıdan ayırt
edilemez (yeni tablo/RPC yok): kanıt SQL Editor'deki `PHASE 49 OK`
bildirimi ve oturumlu hesapta geçmiş ayın `available_nights` değerinin 0
olmaktan çıkması. SQL Editor bildirimi göstermedi (yalnız "Success. No rows returned"; blok hata verseydi işlem dururdu). Üretimde oturumlu, salt okunur ölçüm: Ekim 2025 kapasitesi 0 → 124, Ağustos 2026 0 → 155 (doluluk %50,97), Eylül 85 → 150. Paket: `docs/PHASE49_DEPLOY_PACKAGE.md`.
**phase51 (`migration_phase51_booking_delete_reopens_lead.sql`) 26 Eylül 2026'da
test projesine uygulandı; üretime 26 Eylül 2026'da kullanıcı uyguladı (SQL Editor "Success"). Bağımsız ölçüm yapılamadı: imza aynı, dışarıdan ayırt edilemez; oturumlu hesapta `schema_migrations` 51 ile doğrulanacak.** Talepten doğan
bir rezervasyon silinince talep aynı işlemde WON'dan QUOTE_SENT'e (açık satış)
döner; eskiden WON kalıyor, olmayan satış dönüşüm oranında sayılıyor ve talep
silinemiyordu (L-94). Geriye dönük düzeltme **yok**, bilerek: bağı olmayan WON
talep elle işaretlenmiş gerçek bir satış olabilir. Gövde phase47 ile aynı,
yalnız talep adımı eklendi. Canlı süit `phase51_lead_revert_live_tests` 6/6
(göçten önce 1 kırmızı); `BEGIN…ROLLBACK` içinde iki kez koşuldu. Dışarıdan
ayırt edilemez (imza aynı): kanıt `PHASE 51 OK` ya da `schema_migrations` 51.
Paket: `docs/PHASE51_DEPLOY_PACKAGE.md`.

**phase91 (`migration_phase91_lead_interest_properties.sql`) 14 Ekim 2026'da
test projesine ve 14 Ekim 2026'da üretime uygulandı; üretimde doğrulandı.** Talebin ek ilgilendiği
mülkler (kullanıcı M16): `lead_interest_properties` bağ tablosu, okuma
`can_read_sales`, yazma `can_write_sales`, talep ve mülk aynı kiracıda.
`leads`'e sütun eklenmedi (§3.4 dağıtım sırası tuzağı); göç öncesinde
istemci tabloyu `fetchTenantRowsTolerant` ile okur, yazmada "phase91
uygulanmadı" der. Canlı süit `phase91_lead_interest_live_tests` 13/13.
Üretim doğrulaması (salt okunur): anon tablo sorgusu `401 42501`; `production:readiness` BAŞARILI, `schema_migrations` 91 mevcut. Paket: `docs/PHASE91_DEPLOY_PACKAGE.md`.
**phase93 (`migration_phase93_notification_feed.sql`) 14 Ekim 2026'da test projesine
ve 14 Ekim 2026'da üretime uygulandı; üretimde doğrulandı** (anon `rpc/sync_my_notifications` → `401 42501`, `schema_migrations` 93). Bildirim merkezini okuyan kod vardı, satır **üreten** kod
yoktu (L-192, kullanıcı M22). Olaylar istemcide gerçek veriden türetilir
(`core/notification_feed.js`); `sync_my_notifications` yalnız çağıranın kendi
satırlarını yazar, biten olayı `RESOLVED` yapar. Tablo değişmedi; kişisel satırlara
tekil indeks. Göç yokken liste yine görünür, çekmece okundu durumunun
saklanamadığını söyler. Canlı süit `phase93_notification_feed_live_tests` 16/16
(göçten önce kırmızı). Paket: `docs/PHASE93_DEPLOY_PACKAGE.md`.

**phase95 (`migration_phase95_cleaning_import_undo.sql`) 15 Ekim 2026'da test
projesine ve üretime uygulandı; üretimde doğrulandı** (`schema_migrations` 95, `production:readiness`
BAŞARILI, anon `undo_finance_import` → `401 42501`). Geçmiş temizlik maliyeti (L-195, kullanıcı
M25) ayrı şablonla `cleaning_tasks`'a "yapıldı" yazılır (ödendi ya da borç);
gider tablosuna ikinci yol açılmadı. Aynı mülkte aynı gün var olan görev, gelecek
tarih ve kapanmış ay reddedilir. Göç aktarım bağına `cleaning_task_id` ekler ve
`undo_finance_import`'u temizliği de geri alacak şekilde yeniden tanımlar (imza
aynı). Göç yokken geçmiş temizlik aktarımı **başlamaz**; rezervasyon/gider aynen
çalışır. Canlı süit `phase95_cleaning_import_undo_live_tests` 10/10 (göçten önce
kırmızı). Paket: `docs/PHASE95_DEPLOY_PACKAGE.md`.

**phase97 (`migration_phase97_income_entries.sql`) 19 Ekim 2026'da test projesine
ve üretime uygulandı; üretimde doğrulandı** (anon `income_entries` → `401 42501`, `production:readiness` BAŞARILI, `schema_migrations` 97). Gelir ve sermaye defteri (kullanıcı,
19.10.2026): Finans'ta "+ Gelir Ekle" → Rezervasyon (rezervasyon formu) ya da
Diğer gelirler / sermaye (açıklama zorunlu). Diğer gelir Toplam Gelir'e ve kâra
girer, ciroya girmez; sermaye gelir değildir, kâra girmez (§3.4). Göç iki
anlık görüntüyü ve sıfırlamayı yeniden tanımlar. Canlı süit
`phase97_income_live_tests` 26/26. Paket: `docs/PHASE97_DEPLOY_PACKAGE.md`.

**phase99 (`migration_phase99_field_work_closed_cleanings.sql`) 19 Ekim 2026'da
test projesine ve üretime uygulandı; üretimde doğrulandı** (`production:readiness`
BAŞARILI — anon kapıları dahil, `schema_migrations` 99). Kapanan temizlik personel
ekranından düşer (kullanıcı M62, L-237): `get_my_field_work` yalnız açık işi
döndürür (icra `INSPECTED` değil, temizlik `DONE`/`SKIPPED` değil) ve
`task_status` ekler; imza aynı, tablo değişmedi. Canlı süit
`phase55_operations_execution_live_tests` 39/39 (C8b, C9b). Paket:
`docs/PHASE99_DEPLOY_PACKAGE.md`.

**phase101 (`migration_phase101_property_daily_prices.sql`) 19 Ekim 2026'da test
projesine ve üretime uygulandı; üretimde doğrulandı** (anon `property_daily_prices` → `401 42501`, `production:readiness` BAŞARILI, `schema_migrations` 101). Günlük fiyat kaydı (kullanıcı M76,
L-255): fiyat takviminde gün seçilip öneri onaylanır (`APPROVED`) ya da elle fiyat
yazılır (`MANUAL`); kayıt referanstır, OTA'ya gitmez, rezervasyon tutarını
değiştirmez (formda referans olarak görünür). Tam kısıt `(property_id, price_date)`
+ istemci upsert `onConflict` (§5.15). Okuma `can_read_sales`, yazma
`can_manage_tenant`; sıfırlama listesine eklendi. Göç yokken takvim yalnız öneriyi
gösterir. Canlı süit `phase101_daily_prices_live_tests` 18/18 (göçten önce kırmızı).
Paket: `docs/PHASE101_DEPLOY_PACKAGE.md`.

**phase103 (`migration_phase103_property_closures_for_sales.sql`) 19 Ekim 2026'da
test projesine ve 20 Ekim 2026'da üretime uygulandı; üretimde doğrulandı** (anon `rpc/get_property_closures` → `401 42501`, `production:readiness` BAŞARILI, `schema_migrations` 103). Satış ve izleyici rolü
arızaları okuyamadığı (phase53) için fiyat takviminde bakımla kapalı günü "Açık"
görüyordu (kullanıcı M83, L-262). `get_property_closures` yalnız
`(mülk, başlangıç, bitiş)` döndürür — başlık/açıklama/maliyet dönmez; tanım
istemcideki `isTicketBlockingOn` ile aynı. Yetki `can_read_sales`, kayıt aramadan
önce. Göç yokken takvim "kapalı günler okunamadı" der, günü sessizce açık göstermez.
Canlı süit `phase103_property_closures_live_tests` 11/11 (göçten önce 7 kırmızı).
Paket: `docs/PHASE103_DEPLOY_PACKAGE.md`.

**phase105 (`migration_phase105_guest_erasure_and_g9_followups.sql`) 26 Ekim 2026'da
test projesine ve üretime uygulandı; 27 Ekim 2026'da üretimde doğrulandı** (anon
`rpc/erase_guest_personal_data` → `401 42501`, önce `404 PGRST202`; `production:readiness`
BAŞARILI, `schema_migrations` 105). KVKK silme hakkı (L-271, kullanıcı kararı 26.10.2026:
"her şeyi temizler"): misafir kartı silinir; rezervasyon ve talepler muhasebe kaydı
oldukları için anonimleşir (tutar/tarih değişmez, kapalı ay dahil); mesaj ve bildirimler
silinir; `guest_erasure_log` kişisel verisiz. Kapalı dönem korumaları yalnız işlem içinde
sıfırlama bayrağıyla askıya alınır. Canlı süit `phase105_guest_erasure_live_tests` 24/24.
Paket: `docs/PHASE105_DEPLOY_PACKAGE.md`.

**phase107 (`migration_phase107_member_permissions.sql`) ve phase109
(`migration_phase109_snapshot_tax_reapply.sql`) 27 Ekim 2026'da test projesine,
kullanıcı tarafından üretime uygulandı; 1 Kasım 2026'da üretimde doğrulandı**
(anon `rpc/set_member_permissions`, `tenant_member_permissions`, `rpc/can_write_ledger`
→ `401 42501`; `production:readiness` BAŞARILI; `schema_migrations` 107 ve 109;
giriş sorgusunun `tenants` gömmesi `PGRST201` vermiyor). phase107 kişi bazında izin
matrisi (L-211, §3.3.1); phase109 phase97'nin sildiği vergi düşümünü ay kapanışı ve
ana sayfa anlık görüntüsüne geri getirir (L-313). Paketler: `docs/PHASE107_DEPLOY_PACKAGE.md`,
`docs/PHASE109_DEPLOY_PACKAGE.md`.

**phase111 (`migration_phase111_meta_ads_import.sql`) 5 Kasım 2026'da test projesine ve
üretime uygulandı; üretimde doğrulandı** (anon `rpc/import_ad_metric_batch` → `401 42501`,
`production:readiness` BAŞARILI, `schema_migrations` 111). Meta CSV içe aktarımı: eşleşmeyen
kampanya aynı işlemde açılır, dosyanın **tamamen** kapsadığı eski dönem giderleriyle değişir,
kısmi kapsama `ADS_PARTIAL_OVERLAP` ile durur; `results` + `extra_metrics` sütunları; yetki
`can_manage_tenant` **ve** `can_write_ledger`. Canlı süit `phase111_ads_import_live_tests` 20/20.

**phase113 (`migration_phase113_ads_daily_compact.sql`) 5 Kasım 2026'da test projesine ve
üretime uygulandı; üretimde doğrulandı** (anon `ad_metric_periods?select=daily_metrics` →
`401 42501`, `production:readiness` BAŞARILI, `schema_migrations` 113). Backend maliyeti (kullanıcı, 05.11.2026): günlük döküm
kampanya × ay başına **tek dönem satırına** toplanır (`AdsImportParser.compactDaily`), günlük
kırılım `daily_metrics` dizisinde (`d,s,i,c,r`) durur; gider de kampanya-ay başına tek satır
olur (6 kampanyalı ay: 186+186 → 6+6). Günlük toplam dönem harcamasına eşit değilse ret
(`ADS_DAILY_SPEND_MISMATCH`). Reklam verisine yeni alan eklerken gün başına satır açmayın.
Canlı süit `phase113_ads_daily_compact_live_tests` 12/12.
**Okuma da ölçülüdür:** `loadTenantAppData` reklam dönemi **çekmez** (her sayfa yüklemesinde
ve her yazmadan sonra çalışır); `marketing_ui` `hydrateAdPeriods` Pazarlama açılınca yalnız
seçili dönem + önceki eş dönemi (`adsWindow`), açık sütun listesiyle (`PERIOD_COLUMNS`, `*`
değil) çeker ve aralığı önbellekte tutar; dönem yazan işleyici `reloadAdPeriods()` çağırır.
Ağı `ads_period_service_tests`.
**Pazarlama tek sayfa (sadelik + Lex, 21.11.2026; kullanıcı: "ilk defa Airbnb kullanan biri bile
anlamalı"):** özet cümlesi · "Reklamlarınız" (kampanya · harcama → sonuç · talimat; talimat yalnız
kayıtlı hedefe göre: Koru/Düşür/Bekle, hedef yoksa nedeni) · "Airbnb ilanınız" (ilan · son dönem ·
talimat; kayıt yoksa "Yap", önceki eşit dönemle görüntülenme farkı). Üst ve alt sekme şeridi yok;
ayrıntılı tablo, rapor yükleme, kampanya/hedef ve kayıtlar ayrı sayfadır (`state.view = 'ads'`,
"← Pazarlama" ile dönülür). **Reklam verisi tek kutudan (21.11.2026):** Meta ve Google Ads kampanya
raporu aynı alana bırakılır, platform başlıktan anlaşılır (`AdsImportParser.detectPlatform`; tanınmazsa
tahmin yok, elle girişe yönlendirilir). Google: başlık satırları ve Toplam satırı atlanır, "Telefon
aramaları" varsa sonuç aramadır, yoksa dönüşüm (OTHER); TL dışı hesap reddedilir, para birimi sütunu
yoksa uyarılır. Elle giriş (`data-ads-quick-form`) kampanya açmadan aynı plan/onay yolundan geçer
(`source: MANUAL`). DB yalnız META/GOOGLE kabul eder (phase72): TikTok vb. yeni göç ister. Ağı
`ads_import_parser_tests` G1–G7, `scripts/ads_import_browser_test.js` (`npm run test:browser:ads`).
Airbnb rakam girişi: 3 ana alan (görüntülenme, favori, rezervasyona dönüşüm), diğerleri katlı; yeni
dönem tek adımda kaydedilir, var olan dönem onayla değişir. **Reklamlar ayrıntı sayfaları (Aşama 3, 05.11.2026):** Ayrıntılı tablo ·
Rapor yükle · Kampanyalar ve hedefler · Kayıtlı dönemler (`state.adsView`). İçe aktarma planı saf: `AdsImportParser.planImport`
(eşleştirme, yeni kampanya, değişecek kayıt, kısmi kapsama, kapalı ay) — onay düğmesi sunucunun
reddedeceği planda kapalıdır, sunucu yine hakemdir. Görsel referans 21st.dev, kod değil (CSP);
sınıflar uygulamanın kendi dilinden (`card`, `badge-*`, `btn-*`, `upload-dropzone`, `.form-control`).
Ağı `ads_import_parser_tests` P1–P10, `a4_ads_ui_tests`.
**Reklam metrikleri tek kaynak (Aşama 4–5):** ad, sade açıklama, formül ve iyi yön
`core/ads_metric_glossary.js`; dönem kırpma, önceki dönem, kampanya payı, huni
`core/ads_analytics_engine.js` (toplam harcama `buildAdsModel` ile aynı — `ads_analytics_engine_tests`
E12). Erişim toplanmaz, farklı sonuç türleri toplanmaz, mesaj başına ücret yalnız mesaj
kampanyalarının harcamasıyla. ChatGPT istemi `ADS_ANALYSIS` (`buildAdsChatGptContext`): misafir
verisi yok; `null` istemde "0" olmaz (girilmemiş hedef/talep yazılmaz). Ağı `ads_chatgpt_prompt_tests`.
**Genel bakış tablosu ve sütun seçici (Aşama 6):** KPI şeridi ve kampanya tablosu yalnız
`analysis` rakamlarını gösterir (eski `campaignMetrics` yalnız durum rozeti). Seçim işletme
genelidir: `tenant_settings.ads_visible_metrics` (boş = sözlüğün `DEFAULT_VISIBLE`'ı, en fazla
`MAX_VISIBLE`); özel metrikler `ads_custom_metrics` ile **tek upsert'te** yazılır. Ölçülmeyen sütun
soluk "—" ve nedenini söyler (`missingInputs` → Meta sütun adı). Talep metrikleri kampanya satırında
"—", yalnız Toplam'da (kanal düzeyi). İstem seçimden bağımsızdır, yalnız seçili özel metrikler
eklenir. Ağı `ads_campaign_table_tests`, tarayıcı kapısı 12. **Görünüm Analiz sekmesinin dilidir**
(`analytics.css` `ba-*`: `ba-kpi`, `ba-delta`, `ba-card`, `ba-table`, `ba-chip`); reklam ekranına özel
ek yalnız `style.css` `ads-*`. `innerHTML` sınırı `<svg>`'yi sildiği için KPI mini eğrisi CSS
çubuğudur ve yalnız dönemin tamamı günlük kırılımlıysa çizilir. Paketler:
`docs/PHASE111_DEPLOY_PACKAGE.md`, `docs/PHASE113_DEPLOY_PACKAGE.md`.

**phase115 (`migration_phase115_competitor_name.sql`) 8 Kasım 2026'da test projesine ve üretime uygulandı;
8 Kasım 2026'da üretimde doğrulandı** (`production:readiness` BAŞARILI, `schema_migrations` 115). `competitor_price_research.competitor_name` (NULL olabilir, 1–120 karakter,
baş/son boşluksuz). Canlı süit `phase115_competitor_name_live_tests` 13/13 (göçten önce 9 kırmızı).
Anon kapısı göçten önce de kapalı olduğundan anon sorgusu ayırt etmez; kanıt `schema_migrations` 115.
Paket: `docs/PHASE115_DEPLOY_PACKAGE.md`.

**phase123 (`migration_phase123_cleaning_live_checklist.sql`) ve phase125 (`migration_phase125_income_categories.sql`)
22 Kasım 2026'da test projesine, 24 Kasım 2026'da kullanıcı tarafından üretime uygulandı; üretimde doğrulandı** (`production:readiness` BAŞARILI, `schema_migrations` 123 ve 125). phase123: yönetici Kontrol (M)
işaretini temizlik sürerken yazar (`set_cleaning_manager_marks`, Z'ye dokunmaz) ve `cleaning_task_executions` canlı
yayına eklenir; phase125: `income_entries.category`. İkisi de göç yokken istemciyi kırmaz. Canlı süitler 16/16 ve 7/7.

**phase127 (`migration_phase127_net_booking_revenue.sql`, K-05 net rezervasyon geliri) ve düzeltmesi phase129 9 Aralık 2026'da
test projesine, aynı gün kullanıcı tarafından üretime uygulandı (önce 129, sonra 127); üretimde doğrulandı** (`schema_migrations` 127 ve 129, 83 kayıtta net tutar doğru, kapanış `schemaVersion` 6). phase127 üretimde `55006 pending trigger events` ile
durdu: geri doldurma ertelenmiş `trg_booking_finance_consistency` olaylarını kuyruğa atıyor, aynı işlemde `ALTER TABLE …
ENABLE TRIGGER` reddediliyor; test projesinde rezervasyon olmadığı için görünmedi. **Tuzak:** ertelenmiş kısıt tetikleyicisi
olan tabloda aynı işlemde DML'den sonra `ALTER TABLE` yapmayın ya da önce `SET CONSTRAINTS ALL IMMEDIATE`; göçü boş tabloda
değil verili (geri alınan) bir işlemde deneyin. phase129 aynı işi düzeltilmiş yapar ve idempotenttir. Sütunlar tetikleyiciyle dolar, rezervasyon RPC imzaları değişmez: göç yokken kayıt
kırılmaz. Sıra: **önce göç, sonra kod** (göç yokken istemci net, sunucu kapanışı brüt hesaplar; kapanış karşılaştırması
fark gösterir). Geri doldurma `trg_set_updated_at`'i kapatıp açar (içe aktarım geri alma `updated_at`'e bakar).
Rapor gövdeleri phase109 gibi yerinde yamalanır; desen bulunmazsa `PHASE127_REPORT_BODY_CHANGED` ile durur. Test
projesinde gövde farkı yalnız hedef satırlar; canlı: `executive_snapshot_tests` 24/24, `booking_finance_live_tests`
11/11, `booking_crud_tests` 50/50, `import_undo_live_tests` 23/23, phase57 25/25, ay kapanışı 11/11 + 19/19,
`tenant_backup_live_tests` 10/10. Paket: `docs/PHASE127_DEPLOY_PACKAGE.md`.

**phase121 (`migration_phase121_ads_more_platforms.sql`) 21 Kasım 2026'da test projesine, 22 Kasım 2026'da kullanıcı tarafından üretime
uygulandı; üretimde doğrulandı** (`production:readiness` BAŞARILI, `schema_migrations` 121). Reklam dönemlerinde TikTok ve "Diğer" (OTHER): `ad_metric_periods.platform`
kısıtı ve `save_ad_metric_period` / `import_ad_metric_batch` platform kapısı genişler. Fonksiyon gövdeleri
dosyaya kopyalanmaz; göç veritabanındaki gövdede yalnız platform listesini değiştirir, desen yoksa durur.
Göç yokken TikTok/Diğer kaydı "phase121 uygulanmadı" der, Meta/Google çalışır. TikTok raporu Google ile aynı
tablo motorundan okunur (`TIKTOK_COLUMNS`; resmi sayfa sütun adlarını listelemediği için "Cost"/"Spend",
"Clicks (destination)"/"Clicks" ve Türkçe karşılıklar kabul edilir; tarih "By Day" sütunundan ya da dosya
adındaki aralıktan). Canlı süit `phase121_ads_platforms_live_tests` 7/7; phase111 20/20, phase113 12/12
göçten sonra yeşil. Paket: `docs/PHASE121_DEPLOY_PACKAGE.md`.

**phase119 (`migration_phase119_unused_ledgers_cleanup.sql`, temizlik, kullanıcı 13.11.2026) test projesine
ve 13 Kasım 2026'da üretime uygulandı; üretimde doğrulandı** (`schema_migrations` 119; anon
`scheduled_messages`, `financial_transactions`, `pricing_profiles`, `expense_templates` → `404 PGRST205`, önce
`401 42501`; `production:readiness` BAŞARILI). **Tuzak (yaşandı):** readiness beklenen tabloları göçlerdeki
`CREATE TABLE`'dan çıkarıyordu ve `DROP TABLE`'ı görmüyordu; uygulanan göçten sonra 20 "eksik tablo" ile
BAŞARISIZ dedi. `schema_contract.js` artık SQL'i dosya sırasıyla okur (DROP çıkarır, sonraki CREATE geri
ekler; ağı `production_readiness_tests`). Dinamik `EXECUTE format('DROP FUNCTION …')` görünmez; RPC listesi
yalnız izin listesi olduğu için bu zararsızdır. Hiçbir ekranın/worker'ın kullanmadığı 20 tablo (phase11 fiyat motoru, phase10
mesaj otomasyonu, `financial_transactions`, `influencer_collabs`, `property_operator_notes`, gider şablonları …)
ve yalnız onlara ait 14 fonksiyon kalkar; üretimde hepsi 0 satırdı. Satır varsa göç durur
(`PHASE119_TABLE_NOT_EMPTY`), `DROP … RESTRICT`. KVKK silme, sıfırlama ve `guard_phase78_links` gövdeleri
eski göçlerden birebir alınıp daraltıldı (`phase59_context_tests` D5). Bugün'deki boş gece indirimi artık
fiyat takviminin defterine (`property_daily_prices`, MANUAL) yazar; eskiden okunmayan `daily_rates`'e yazıp
"takvime kaydedildi" diyordu. **Sıra: önce kod yayına, sonra göç.** Paket: `docs/PHASE119_DEPLOY_PACKAGE.md`.
Aynı temizlikte (claude/temizlik) yalnız testlerin yaşattığı 14 modül ve app.js'te çağıranı olmayan fonksiyonlar
silindi (52 fonksiyon; ilk commit mesajındaki "56" yanlış); yukarıdaki `saveAppData()` tablosundaki `setOtaPricingStrategy`, `saveOperatorNote`, `saveAllSettings`
artık yok (ekranları yoktu).

**Bir göçün uygulanıp uygulanmadığı, dosyaya bakarak anlaşılmaz.** Dosya repoda
durur; veritabanı uygulanmamış olabilir. Doğrulamanın yolu üretime sormaktır:

- **Yetki göçleri** → anon anahtarıyla RPC çağırın.
  `permission denied for function` = uygulanmış;
  fonksiyonun kendi hata mesajı (ör. `MARKETING_FINDING_NOT_FOUND`) = uygulanmamış.
- **Davranış göçleri** → ilgili canlı süiti koşun. `tenant_reset_tests` ve
  `account_deletion_tests` phase26'yı, `marketing_tenant_isolation_tests`
  phase23'ü böyle ölçer.
  **Ama bu süitler artık üretimi hedefleyemez** (§5.4): davranışı *test
  projesinde* ölçerler. Bir göçün **üretimde** olduğunu doğrulamak için
  yukarıdaki yetki ve sütun sorgularını kullanın — onlar salt okunurdur ve
  üretime kayıt bırakmaz.
- **Sütun/tablo göçleri** → `select=<sutun>&limit=0` ile sorun; `42703`
  dönüyorsa uygulanmamıştır.

### 4.3 Paralel çalışma (Codex / Claude / Antigravity)

Bu repoda birden fazla AI aracı **aynı anda** çalışıyor ve hepsi `app.js` (~530 KB)
ile `index.html` (~265 KB) gibi dev ortak dosyalara dokunuyor.

> **Ortak çalışma kurallarının tek kaynağı [`AGENTS.md`](AGENTS.md) dosyasıdır.**
> Worktree düzeni, commit/push kuralları, göç değişmezliği, teslim protokolü ve
> karşılıklı denetim orada tanımlıdır ve **bu repoda çalışan her araç için
> bağlayıcıdır**. Kuralları buraya kopyalamayın: iki kopya kaçınılmaz olarak
> ayrışır ve hangisinin geçerli olduğu belirsizleşir.

Özet — ayrıntı ve gerekçeler `AGENTS.md` içinde:

1. Her araç kendi worktree klasöründe çalışır; ana klasörde tek araç bulunur.
   (13.11.2026 kullanıcı kararı: dağınık klasörler `Desktop\lexbnb` altında tek klasörde
   toplandı. Araçlar yeniden paralel çalışacaksa worktree o zaman açılır.)
2. `git add -A` / `git add .` yasak — kimse başkasının dosyasını commit etmez.
3. Göç dosyaları değişmezdir; düzeltme **yeni bir göç** olarak eklenir —
   numarası `N+1` olmak zorunda değildir: phase numaraları araçlara ayrılmıştır
   (**`1000` altında Codex çift, Claude tek; Antigravity yeni göçlerde `1000+`**),
   her araç kendi sırasındaki ilk kullanılmamış numarayı alır. Eski göçler
   yeniden numaralandırılmaz; mevcut/ayrılmış numaralar yeniden kullanılmaz.
4. Teslimden önce `npm test`, `npm run verify:migrations` ve
   `node stamp_assets.js --check` yeşil olmalı.
5. `master` dalına aynı anda tek araç dokunur; diğeri haber vermeden merge/push yapmaz.

`AGENTS.md` ayrıca bir **komut sözlüğü** tanımlar — kullanıcı tek kelime yazar,
her araç aynı şeyi anlar: `TESLİM` (bitir, raporla, **push etme**), `PUSH`
(şimdi master'a gönder), `REBASE` (diğeri push etti, üstüne al), `DENETLE`
(karşılıklı denetim), `GÖÇ UYGULANDI` (üretime sorarak doğrula).
"İşi bitirmek" ile "push etmek" bilerek ayrı adımlardır.

Üretim şeması **hiçbir araç tarafından kendiliğinden değiştirilmez**: göçler
Supabase panelinden elle ve **ayrı açık onayla** uygulanır (§4.2).

---

## 5. Test altyapısı — bilinen tuzaklar

Bu tuzaklar gerçekten yaşandı; tekrar etmeyin.

1. **Supabase JS hata FIRLATMAZ**, `{ error }` döndürür. Kontrol etmezseniz temizlik
   sessizce başarısız olur — bu şekilde üretimde **525 artık test hesabı** birikmişti.
2. **`try` içindeki `return`**, `try/finally`'den sonraki özet ve `process.exit(1)` satırlarını atlar.
   Süit hatalı olduğu hâlde 0 ile çıkar. Özeti `finally` içine koyun.
3. **`execSync` yalnızca stdout döndürür.** `[FAIL]` satırları `console.error` ile stderr'e gider.
   Koşucu `2>&1` ile ikisini de yakalar — bu olmadan "sıfır çıkış koduyla [FAIL]" ağı hiç çalışmaz.
4. **Canlı süitler ayrı bir Supabase test projesine yazar; üretim kara listededir.**
   Kimlik bilgisini okuyan tek yer `core/test_env.js`. Kapı üç şey ister:
   `LEXBNB_ALLOW_DESTRUCTIVE_TESTS=1`, `SUPABASE_URL` == `TEST_SUPABASE_URL` ve uzak
   proje için `LEXBNB_CONFIRM_REMOTE_TEST_PROJECT` hostname onayı. Üretim reddi
   **kapatılamaz** — onay değişkeni onu geçmez. Kurulum: `docs/TEST_PROJECT_SETUP.md`.

   Bir zamanlar 22 süit `.env`'i kendi başına, **üç ayrı biçimde** okuyordu
   (`path.join`, `path.resolve` ve çalışma dizinine bağımlı `readFileSync('.env')`).
   Hedefi değiştirmenin tek yolu dosyayı elle takas etmekti; yani varsayılan hedef
   **üretimdi** ve aşağıdaki 525 hesap böyle birikti. Ağı `core/test_gate_tests.js`.

   Koşu sonunda sızıntı denetimi yapılır; `@lexbnb-e2e.test`, `@lexbnb.test`,
   `@lexbnbtest.com`, `@lexbnb-test.com` alan adlı hesap kalırsa koşu başarısız
   sayılır. Temizlik: `supabase/cleanup_test_accounts.sql`.
5. **Yeni bir test yazdığınızda, eski koda karşı çalıştırıp KIRILDIĞINI görün.**
   Kırılmıyorsa regresyon ağı değildir.

   **Sunucu tarafı (SQL) bir ağ için de bu geçerli** ve yapılabilir: TEST
   projesine `pg` ile bağlanın, `pg_get_functiondef('<imza>'::regprocedure)`
   ile mevcut tanımı **kaydedin**, fonksiyonu eski (hatalı) gövdeyle
   `CREATE OR REPLACE` edin, süiti koşun, sonra kaydettiğiniz metni aynen geri
   yükleyip `pg_get_functiondef` çıktısını yeniden okuyarak **birebir aynı**
   olduğunu doğrulayın. Geri yükleme `finally` içinde olmalı.
   `executive_snapshot_tests` böyle ölçüldü: phase12 gövdesine karşı 22
   iddianın 12’si kırıldı. Bu yalnızca TEST projesine dokunur; üretim şeması
   elle ve ayrı onayla değişir (§4.2).
6. **Tam koşuyu arka arkaya tekrarlamayın.** Her süit auth kullanıcısı yaratıyor;
   iki-üç ardışık tam koşudan sonra Supabase `Request rate limit reached` döner ve
   **10'a yakın süit sahte biçimde kırmızı olur**. Kod regresyonu sanmayın:
   süiti tek başına koşun, geçiyorsa hız limitidir. Birkaç dakika bekleyin.
7. **Manifest sırası, bağımlılık sırasıdır.** Dosyalar tek tek doğru görünüp
   veritabanı yine de **sıfırdan kurulamayabilir**. `change_impact`,
   `media_ai`'nin yarattığı tabloya ve unique indekse dayanıyordu ama manifest
   onu sonra listeliyordu; boş bir projede 16. dosyada duruyordu. Üretimde
   görünmemişti, çünkü göçler orada elle ve çalışan bir sırayla uygulanmıştı —
   kimse sıfırdan kurmayı denememişti. `npm run verify:migrations` artık tablo
   düzeyinde ileri referansı yakalar; kısıt/indeks düzeyinin hakemi boş bir
   projeye karşı `npm run test:bootstrap`.
8. **PostgREST sorgu nesnesinde `.catch()` YOKTUR.** `.catch(() => {})` yazmak
   hatayı yutmaz, `TypeError` fırlatır — üstelik genelde `finally` içinde, yani
   **asıl hatayı tamamen siler**. İki fiyatlandırma süiti bu yüzden yıllarca
   sebebi görünmeyen bir şekilde kırmızıydı ve canlı bölümlerini hiç
   çalıştırmamışlardı. Supabase JS fırlatmaz (madde 1): `{ error }` okunur.
9. **`{ data }` alıp `{ error }` okumamak, hatayı bir sonraki satıra taşır.**
   Belirti `Cannot read properties of null` olur ve gerçek sebep (eksik sütun,
   RLS reddi) hiçbir yerde yazmaz. Canlı süitlerde her çağrıyı hatayı yüzeye
   çıkaran bir yardımcıdan geçirin.
10. **`signUp()` ile `admin.createUser()` aynı kapıdan geçmez.** Supabase
   `signUp` adresinin alan adını teslim edilebilirlik açısından doğrular:
   `@lexbnb.test` ve `@lexbnb-test.com` MX kaydı olmadığı için reddedilir.
   `admin.createUser` bu doğrulamayı atlar — bu yüzden 21 süit etkilenmez,
   yalnızca gerçek kayıt akışını ölçen `registration_flow_tests` takılır.
    Ayrıca e-posta onayı açıkken her `signUp` bir mail tetikler ve gönderim
    limiti doğrulamadan **önce** çalışıp asıl hatayı maskeler. Test projesinde
    onay bu yüzden kapalıdır.
11. **PL/pgSQL'de `AND` kısa devre garantisi bir güvenlik veya doğruluk kapısı
    değildir.** Sağ tarafın çalışmayacağı varsayımıyla yetki kontrolü, cast,
    bölme ya da yan etkili çağrı yazmayın. Koşulları ardışık `IF` bloklarına
    ayırın; her tehlikeli ifade kendi önkoşulundan sonra çalışsın.
12. **Bir kimlik bilgisine kaçan satır sonu, 20 süiti anlaşılmaz hatayla düşürür.**
   CI'daki ilk canlı koşuda anon anahtarı GitHub secret'ına satır sonlarıyla
   yapıştırılmıştı. `supabase-js` onu `apikey` başlığına koyuyor, fetch
   `Headers.append: ... is an invalid header value` ile reddediyor, her giriş
   düşüyor ve süitler `Cannot read properties of null` ile yarılıyor. Hiçbir
   mesaj sorunun **anahtarda** olduğunu söylemiyordu; GitHub değeri
   maskelediği için hata `"***" is an invalid header value` olarak görünüyor,
   yani değeri okumak da mümkün değil. Üstüne, yarım kalan süitler temizlik
   yapamadan çıkıp hesap sızdırıyor.

   `core/test_env.js` artık kimlik bilgilerini kırpar ve içinde satır sonu
   kalırsa **hangi değişkenin** bozuk olduğunu söyleyerek, tek bir hesap bile
   yaratmadan durur. Ağı `core/test_gate_tests.js`.
13. **SQL dosyalarında UTF-8 BOM var** (`schema.sql` + üç göç). Postgres'e
   olduğu gibi gönderilirse ilk ifade sözdizimi hatası verir. Dosyadan
    silinemez: manifest hash'leri BOM dahil metin üzerinden üretildi ve göçler
    değişmezdir. `bootstrap_test_project.js` çalıştırdığı metinden ayıklar,
    hash'ten ayıklamaz.
14. **`BEGIN; ... ROLLBACK;` tek başına tetikleyici dry-run'ı değildir.**
    İşlem içinde ilgili `INSERT`/`UPDATE`/`DELETE` gerçekten çalışmadıysa
    tetikleyici gövdesi hiç yürütülmez. Dry-run kanıtı, yan etkiyi doğuran DML'i
    çalıştırıp beklenen satır/hata sonucunu işlem içinde doğrulamalı, sonra
    `ROLLBACK` etmelidir.
15. **PostgREST `upsert(..., { onConflict })` KISMİ benzersiz indeksi
    bulamaz.** `ON CONFLICT (sütunlar)` kısmi indeksi ancak WHERE yüklemiyle
    çıkarır; PostgREST yüklem gönderemez ve her çağrı `42P10` ile düşer.
    `monthly_targets` (portföy `property_id IS NULL` / mülk `IS NOT NULL`)
    bu yüzden **hiç kaydedilemiyordu** (L-174, kullanıcı Görev 9'da buldu).
    Canlı süit düz `insert` kullandığı için görmedi: istemcinin gerçekten
    gönderdiği çağrıyı ölçmeyen test ağ değildir (madde 5). Kısmi indeksli
    tabloda önce satırı arayın, sonra `update`/`insert`; ağı
    `ledger_integrity_tests` L-174.

### Kabuk tuzakları (Windows / Git Bash)
- Heredoc (`<<'SCRIPT'`) bir kaçış seviyesi yiyor: `'\\b'` dosyada `'\b'` (backspace) oluyor
  ve regex sessizce hiçbir şeyle eşleşmiyor. Ters bölü gerekiyorsa `String.fromCharCode(92)`
  kullanın ya da regex yerine `indexOf`/`startsWith` ile çalışın.
- Dosyalar **CRLF**. Çok satırlı `\n` içeren eşleşmeler tutmaz; satır bazlı gidin.
- `String.prototype.replace` replacement'ında **`$$` tek `$`'a dönüşür.** SQL/JS gövdesi
  taşırken `AS $$` bozulur. Metni birebir yerleştirmek için `slice`/`splice` kullanın.

---

## 6. Bilinen açık işler

| Konu | Durum |
|---|---|
| Rezervasyon düzenleme/silme akışı analizi | tamamlandı (phase19) |
| Ay kapatma akışı analizi | tamamlandı (phase20) |
| Demo artığı taraması | tamamlandı — ağı `demo_residue_tests` |
| Veri sıfırlama | tamamlandı (phase21) — göç uygulandı |
| Phase 17 pazarlama (Codex, PR #1) | birleştirildi; tablolar + RPC'ler üretimde |
| Phase 17 `anon` yetkisi | tamamlandı (phase22 uygulandı) — ağı `marketing_anon_grant_tests` |
| Çapraz kiracı yazma açığı | tamamlandı (phase23 uygulandı) — ağı `marketing_tenant_isolation_tests` |
| Bulgu incelemesinde yetki sırası | tamamlandı (phase25 uygulandı) |
| Mülk koruması sıfırlamayı kilitliyordu | tamamlandı (phase26 uygulandı) — ağı `tenant_reset_tests`, `account_deletion_tests` |
| Rezervasyon ekranı: temizlik gelir/gider ayrımı, komisyon oranı, tek takvimli tarih | tamamlandı — ağı `booking_form_economics_tests` |
| Ayrı Supabase test projesi | **tamamlandı** (15 Eylül 2026) — proje `pdeiorpgxetksyogrmbi`, şema bootstrap ile kuruldu, tam koşu yeşil |
| Canlı süitlerin CI’da otomatik koşması | **tamamlandı** (16 Eylül 2026) — `.github/workflows/live-tests.yml` açık, her gece 03:00 UTC. İlk yeşil koşu 17 Eylül: 120/120 süit, 1123 iddia, sızıntı temiz |
| Fotoğraf AI worker'ı | `GEMINI_API_KEY` yok; Actions adımı güvenle atlanıyor — **harici bağımlılık** |
| `get_executive_dashboard_snapshot` | **phase32 ile arayüze bağlandı** (20 Eylül 2026) — aylık ciro, gider, net kâr, doluluk, ADR ve RevPAR artık sunucu snapshot'ından geliyor; önceki ay da RPC ile alınıyor. Test projesine uygulandı; `executive_snapshot_tests` 23/23 ve `executive_snapshot_ui_tests` 7/7. Göç 21 Eylül 2026'da **üretime uygulandı ve doğrulandı** |
| Excel / CSV **içe** aktarma | **tamamlandı** (21 Eylül 2026, phase33 — göç gerektirmedi) — CSV/TSV yolu hiç yoktu ve sessizce **para bozuyordu**; ayrıntı aşağıda. Ağı `core/csv_import_tests.js` (52 iddia) |
| Excel / CSV **dışa** aktarma | **tamamlandı** (22 Eylül 2026) — tek dışa aktarım `appData`'nın ham JSON dökümüydü: rapor değildi, dönem filtresini yok sayıyordu ve **geri yüklenemiyordu**. Yerine dönem defterleri geldi; sütunlar içe aktarma şablonuyla aynı, yani tur kapanıyor. Ağı `core/finance_export_tests.js` (42 iddia) |
| "Şirket Genel Raporu" içe aktarımı | **bilerek reddediliyor** — aylık toplamdan rezervasyon üretmek uydurma veri olurdu (§3.6). Ekran bunu açıkça söylüyor ve kullanıcıyı defter şablonlarına yönlendiriyor |
| İçe aktarımı **geri alma** | **tamamlandı** (22 Eylül 2026, phase35 + phase37) — yanlış dosya aktarıldığında dönüş yolu yoktu. Göçler **22 Eylül 2026'da üretime uygulandı ve doğrulandı** — `docs/PHASE35_DEPLOY_PACKAGE.md`. Ağı `core/import_undo_tests.js` (50 iddia) + `core/import_undo_live_tests.js` (23 iddia, canlı) |
| Bildirim merkezi analizi | **tamamlandı** (17 Eylül 2026) — merkez her iki uçtan da bağlı değildi; yükleme bağlandı, "okundu" artık Postgres'e yazıyor. RPC yetki sırası phase29 ile düzeltildi; göç 20 Eylül 2026'da **üretime uygulandı ve doğrulandı** |
| phase29'un ertelenmiş `ROW_COUNT` yan etkisi | **tamamlandı** (22 Eylül 2026, phase39) — 0 satır etkilendiğinde artık `success: false`. Aynı turda `RESOLVE_ALERT` aksiyonunun **her zaman düşen** çağrısı da düzeltildi (`p_resolved_by`'a cümle gidiyordu, `22P02`). Göç **23 Eylül 2026’da üretime uygulandı ve doğrulandı** — `docs/PHASE39_DEPLOY_PACKAGE.md` |
| `saveAppData()` hiçbir şey kaydetmiyor | gövdesi yalnızca eski localStorage anahtarlarını siliyor. 17 çağıranda hiçbir Postgres yazması yoktu; **8'i 20 Eylül 2026'da bağlandı**, 1'i meşru yerel durum, 2'si kaldırıldı, **6'sı 20 Eylül 2026'da phase31 ile kapandı**; liste artık boş. Göç **21 Eylül 2026’da üretime uygulandı ve doğrulandı**. Ayrıntı aşağıda |
| Temizlik & gider defteri kalıcılığı | **tamamlandı** (20 Eylül 2026) — beş fonksiyon hiçbir şey yazmıyordu. Ayrıca `cloudUpsertCleaningTask` yeniden yüklemeden sonra **mükerrer görev satırı** açıyordu (UUID'yi `legacy_id` olarak gönderiyordu) ve `cleaningPayments` hiç yüklenmiyordu. Ağı `cleaning_ledger_persistence_tests` (34 iddia) |
| Temizlik görevi → Operasyon Kontrol Merkezi sözleşmesi | **phase34 ile düzeltildi** (21 Eylül 2026) — yeni kayıt, Postgres yüklemesi, realtime ve operasyon özeti tek `normalizeCleaningTask` modelinden geçiyor; açıklama `notes` olarak korunuyor, kayıt DB yazısını bekliyor ve bekleyen borç listesi yalnızca `!paid` gösteriyor. `paid` yalnız ödeme durumudur. `cleaning_tasks` tablosunda operasyonel tamamlanma alanı olmadığı için “hazır mülk” hesabı temizlik ödemesinden türetilemez; gerçek bir tamamlanma modeli tasarlanana kadar bu kavramsal açık bilerek açık tutulur. Ağı `cleaning_ledger_persistence_tests` ve `render_pipeline_tests`. |
| WhatsApp → talep / rezervasyon | **tamamlandı** (20 Eylül 2026) — modal "✅ rezervasyon kesinleştirildi" deyip hiçbir şey yazmıyordu. `createBooking()` / `createLead()` yoluna bağlandı. Ağı `persistence_wiring_tests` |
| Pazarlama kampanya defteri kalıcı değil | **tamamlandı** (20 Eylül 2026, phase31) — `marketing_campaigns` ve `influencer_collabs` tabloları açıldı; kayıt, düzenleme ve silme Postgres’e bağlandı. Göç **21 Eylül 2026’da üretime uygulandı ve doğrulandı** — `docs/PHASE31_DEPLOY_PACKAGE.md` |
| A3 operasyon / personel / ödeme temeli | **tamamlandı** (phase53, 55, 57, 59, 63, 65, 67, 68) — rol sınırları, iki imzalı temizlik, dar personel RPC'si, ödeme defteri ve operasyon akışları; üretim uygulama durumu dağıtım paketlerinden doğrulanır |
| A3 iş günü varsayılanları | **üretimde uygulandı ve doğrulandı** (1 Ekim 2026, phase70) — `properties.activated_on`, `expenses.expense_date`, `leads.lead_date` Europe/Istanbul iş gününü kullanır |
| A3 reklam dönemleri | **üretimde uygulandı ve doğrulandı** (1 Ekim 2026, phase72) — en fazla 31 günlük örtüşmeyen metrik dönemleri ve aylara bölünen reklam gideri |
| A3 işletme logosu Storage/RLS | **üretimde uygulandı ve doğrulandı** (1 Ekim 2026, phase74) — özel bucket, kiracı/logo yolu ve yalnız yönetim yazması; ayarlar arayüzü A5 kapsamındadır |
| A3 reklam tenant değişmezliği | **üretimde uygulandı ve doğrulandı** (1 Ekim 2026, phase76) — phase72 sonrası tam regresyonun yakaladığı eksik `tenant_id` tetikleyicisi, uygulanmış göç değiştirilmeden yeni göçle tamamlandı |
| A4 fiyat araştırması ve gider şablonları | **üretimde uygulandı ve doğrulandı** (2 Ekim 2026, phase78 + phase80) — kullanıcı uygulama onayı verdi; `production:readiness` üretim `schema_migrations` kayıtlarını ve anon sınırını doğruladı. Phase80, İstanbul iş günü düzeltmesidir |
| A3/A4 ekran denetimi düzeltmeleri | **tamamlandı** (3 Ekim 2026) — L-109, L-130…L-141 ve denetim takipleri L-150…L-156 düzeltildi; reklam içe aktarımı phase82 ile atomik, gider şablonundan aya işleme phase84 ile atomik, phase86 ile yetki-kilidi sırası güvenli, phase88 ile reklam UPDATE tetikleyicisi tek oldu. Phase82/84/86/88 test projesine bootstrap edildi. Düzeltmeler Claude A5 commit'i `4065899` üstüne rebase edildikten sonra çevrimdışı paket 198/198, gerçek tarayıcı E2E turu 9/9 geçti. **Phase82/84/86/88 üretime kullanıcı tarafından uygulandı ve `production:readiness` ile doğrulandı: `schema_migrations` kayıtlarının tamamı mevcut, kanonik şema ve anon kapıları uyumlu.** |
| `month: ‘2026-09’` sabiti | **tamamlandı** (20 Eylül 2026) — altı nokta kaldırıldı. Tek kaynak `getCurrentMonthKey()`, o da `getTodayStr()`'den türer. Başlangıç dönemi de tarayıcının yerel saatini kullanıyordu; kayıtlar Europe/Istanbul gününe yazılıyor, ay sınırında kullanıcı az önce girdiği kaydı filtrede göremiyordu. Ağı `persistence_wiring_tests` (kaynak taraması) |
| Ölü `appData.excelDb` dalları | **tamamlandı** (20 Eylül 2026) — alan yalnızca `null` atanıyordu, hiçbir yerde doldurulmuyordu. Ona bağlı **üç panel hiç çalışmıyordu**: yönetici panelinin 116 satırlık dalı, YoY karşılaştırması (her zaman "Veriler sıfırlandı" diyordu) ve gidişat radarı (ölü dalında ilk müşterinin rakamları duruyordu: skor "88", "Haziran (268k) ➔ Temmuz (467k)"). Üçü de artık gerçek kayıttan hesaplıyor; ortak taban `computeMonthActuals()` |
| Fiyat merdiveni uydurma varsayılanları | **tamamlandı** (20 Eylül 2026) — `saveAllSettings()` boş bırakılan her alana `|| 3000`, `|| 4000`, `|| 12000`, `|| 800`, `|| 350` yazıyordu ve o rakam mülkün gerçek fiyatı oluyordu. Form da girilmemiş basamakları `v.base * 1.3` ile dolduruyordu. 17 Eylül §3.6 taraması bunu **kaçırmıştı** |
| Sahte talep üreten düğme | **kaldırıldı** (20 Eylül 2026) — "⚡ Gelen Canlı Mesajı Simüle Et" müşterinin **gerçek talep defterine** sahte kayıt yazıyordu (Cemil Öz / 55.000 TL, silinmiş AZURE/OLIVE/BELLA anahtarlarıyla) ve dönüşüm oranını bozuyordu |
| Whapi "canlı bağlantı" | **kaldırıldı** (20 Eylül 2026) — özelliğin **tamamı mockup'tı**: QR elle çizilmiş bir SVG, token hiçbir yere yazılmıyor ve hiçbir yerden okunmuyordu, rozet sabit "🟢 Hazır", Whapi.cloud'a tek bir istek gitmiyordu. Müşteri gerçek API anahtarını girip çöpe atıyordu. Mesaj yapıştırıp ayrıştırma akışı korundu |
| Sahte Airbnb senkronizasyonu | **düzeltildi** (20 Eylül 2026) — `syncLiveAirbnbData()` 600 ms bekleyip `lastSync`'e "Şimdi" yazıyor ve "✅ Canlı Skorlar Güncel!" diyordu; Airbnb'ye istek gitmiyordu. Artık durumu açıkça söylüyor |
| OTA ilan analizi (`runAiListingCritic`) | veri bağlantısı yok; artık skor uydurmuyor, durumu açıkça söylüyor |
| Demo'yu Supabase'de gerçek tenant olarak yeniden kurma | yapılmadı |
| Analiz sekmesi (rezervasyon istatistikleri) | **tamamlandı** (5 Kasım 2026, göç yok) — menüde Finans ile Kanallar ve Pazarlama arasında; KPI, aylık trend (önceki dönem / geçen yıl / 2 yıl önce / portföy ortalaması / hedef), mülk tablosu, kanal, ileriye dolu, rezervasyon davranışı, talep hunisi. Kurallar §3.4 |
| Yasal metinler (L-157) | **taslak hazır, hukuki onay bekliyor** (27.10.2026) — `docs/yasal_taslak/` (yayınlanmaz). Onaydan sonra metin `yasal/*.html`'e taşınır ve `LEGAL_TEXT_VERSION` değişir; `iskelet` dışındaki sürümde onaylamamış herkese girişte bir kez sorulur (`ensureLegalConsent`, reddeden çıkar). Uydurma bilgi yazılmadı, bilinmeyenler `[köşeli parantez]` |
| Pazarlama ROAS’ı | **tamamlandı** (17 Eylül 2026) — reklam cirosu artık "girilen" olarak etiketleniyor; simülatör sabit çarpan yerine işletmenin kendi ölçülmüş ROAS'ını kullanıyor, ölçülmemiş kanal için tahmin üretmiyor |
| RGVQI denetim düzeltmeleri | phase24 ve phase25, 14 Eylül 2026'da üretime uygulandı ve readiness denetimiyle doğrulandı; uygulama/worker dağıtımı ayrıca izlenmeli |
| Misafir CRM (phase27 + phase28) | göçler **üretimde uygulandı ve doğrulandı** (15 Eylül 2026, sütun sorgusuyla); test projesinde de kurulu |
| Güvenli test kapısı | tamamlandı — canlı/çevrimdışı ayrımı artık `@supabase/supabase-js` require'ına bakıyor. Eski kaba dizgi taraması 8 çevrimdışı süiti (worker giriş noktaları) yanlışlıkla atlıyordu; güncel güvenli koşu 145 süit (25 Eylül 2026) |
| Kullanıcı davet e-postası | **worker üretimde çalışıyor** (23 Eylül 2026 kontrolü: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `LEXBNB_PUBLIC_URL` secret'ları tanımlı, `Marketing workers` her koşuda adımı çalıştırıp `{"claimed":0}` dönüyor; kuyruk o gün boştu, yani uçtan uca henüz hiç sınanmadı). Aynı gün iki kusur düzeltildi: hesabı **zaten olan** adrese davet `already registered` ile 5 kez düşüp hiç gitmiyordu (artık giriş linki gidiyor), davet linkiyle gelen **şifresiz** hesaba şifre belirletilmiyordu (`#type=invite` artık şifre formunu açıyor). Ağı `core/invitation_worker_tests.js` (14 iddia). **14 Ekim 2026:** davet Edge Function ile anında gider (phase90, Codex PR #16); şablonlar Türkçe ve bağlantı `lexbnb.space/?token_hash=` (L-180, `docs/EMAIL_TEMPLATES.md`) — kullanıcı uçtan uca doğruladı, spama düşmedi |

### `saveAppData()` — kaydetmeyen kaydedici

Adı kaydediyormuş gibi duruyor; gövdesi yalnızca `LEXBNB_DATA_*` ve
`LEXBNB_V5_MASTER_DATA` anahtarlarını siliyor. Postgres tek kaynak olduğu için
bu doğru bir temizlik — ama çağıran kodun yarısı onu **kalıcılık sanıyor.**

Çağıran 40 fonksiyonun 23’ü yanında gerçek bir bulut yazması yapıyor
(`createBooking`, `saveCleaningTask` → `cloudUpsertCleaningTask`, …) — onlarda
`saveAppData()` yalnızca artık bir çağrı. Kalan 17’sinde hiçbir yazma yoktu.

**20 Eylül 2026 durumu — 8 bağlandı, 2 kaldırıldı, 1 meşru yerel, 6 açık:**

| Durum | Fonksiyon | Nereye yazıyor |
|---|---|---|
| ✅ bağlandı | `promptEditCleaningAmount` | `cleaning_tasks` + `properties.clean_cost` |
| ✅ bağlandı | `promptEditTaskAmount` | `cleaning_tasks` |
| ✅ bağlandı | `toggleCleaningPaid` | `cleaning_tasks` + `expenses` |
| ✅ bağlandı | `toggleTaskPaid` | `cleaning_tasks` + `expenses` |
| ✅ bağlandı | `payAllPendingCleaning` | `cleaning_tasks` + `expenses` |
| ✅ bağlandı | `saveWaAsLead` | `quickCaptureLead()` → atomik talep/kaynak defteri RPC'si |
| ✅ bağlandı | `saveWaAsBooking` | `createBooking()` → `bookings` |
| ✅ bağlandı | `convertAiActionToTask` | `createMaintenanceTicket()` |
| 🗑 kaldırıldı | `saveWhapiSettings` | özelliğin tamamı mockup'tı |
| 🗑 düzeltildi | `syncLiveAirbnbData` | senkronizasyon yoktu; durumu söylüyor |
| ⚪ meşru yerel | `changeImportMode` | açık formun görünümü; iş kaydı değil |
| ✅ bağlandı (phase31, phase36 sözleşmesi) | `cycleHkStatus` / `setPropertySalesReadiness` | `housekeeping_status_overrides` |
| ✅ bağlandı (phase31) | `saveMarketingCampaign` | `marketing_campaigns` |
| ✅ bağlandı (phase31) | `saveInfluencerCollab` | `influencer_collabs` |
| ✅ bağlandı (phase31) | `setOtaPricingStrategy` | `tenant_settings` (`ota_pricing_strategy`) |
| ✅ bağlandı (phase31) | `saveOperatorNote` | `property_operator_notes` |
| ✅ bağlandı (phase31) | `saveAllSettings` | `properties` + `property_pricing_ladder` (merdiven) |

Altısı da **20 Eylül 2026’da phase31 ile kapandı** (tek numara: AGENTS.md
phase sahipliği). Hepsi aynı sebepten açıktı — yazılacak tablo yok — ve tek
bir göçle kapandı. Liste artık **boş**: `saveAppData()` çağıranlarının tamamı
ya gerçek bir Postgres yazmasından geçiyor ya da meşru yerel durum.

**Göç 21 Eylül 2026’da üretime uygulandı ve doğrulandı** (§4.2 tablo
sorgusu: altı tablo da `401 42501`, öncesinde `404 PGRST205`).

Göçten ÖNCEKİ pencerede kod zaten canlıdaydı — GitHub Pages push ile anında
yayına alır, göçler elle uygulanır — ve altı akış `PGRST205` ile düşüyordu.
İstemci bunu yutmadı: kullanıcıya "veritabanı göçü henüz uygulanmamış" dedi
ve ekranı `loadTenantAppData()` ile gerçeğe geri çekti. Okuma tarafı
`fetchTenantRowsTolerant()` ile `null` dönüp ekranı ayakta tuttu. Dağıtım
sırası tuzağının (AGENTS.md) tasarlanmış karşılığı budur ve yeni bir tabloya
bağlanan her kod aynısını yapmalıdır.

`requireCloudForWrite` (§3.3) artık bağlananların hepsinde devrede; yazma
düşerse kullanıcıya söylenir ve ekran `loadTenantAppData()` ile gerçeğe
geri çekilir — bellekteki değişiklik ekranda "kaydedilmiş" gibi kalmaz.

Bildirim merkezi bu sınıfın ilk düzeltilen üyesidir; ağı
`core/notification_wiring_tests.js`. Temizlik defteri için
`core/cleaning_ledger_persistence_tests.js`, geri kalanı için
`core/persistence_wiring_tests.js` — ikincisi ayrıca sabit `YYYY-MM` ay
literallerini tarar ve **KALICI listesi yalnızca büyür**: bağlanan bir
fonksiyon bir daha "yalnızca saveAppData()" hâline dönemez.

### Excel / CSV içe aktarma — metin yolu (phase33)

**phase33'ün SQL dosyası yoktur, aramayın.** İş tamamen istemci tarafındaydı;
numara AGENTS.md sırasına göre (Claude tek) bu iş birimine verildi. Bir sonraki
göç Claude'un ilk boş tek numarasını alır.

Dosya seçici `.csv, .tsv, .txt` kabul ediyordu, kutu "CSV Raporunuzu Buraya
Sürükleyin" diyordu — ama `app.js`'te **ne CSV yolu ne de sürükleme olayı
vardı.** Her dosya SheetJS'in bayt yoluna (`XLSX.read(bytes)`) gidiyordu.
21 Eylül 2026'da aynı örnek satırla ölçülen sonuçlar:

```
"72.500,50"        ->  72.5005      (raw:true sayıyı ABD biçimi sanıyor)
UTF-8, BOM yok     ->  "Misafir AdÄ±",  "AyÅe Åahin"
windows-1254       ->  "Misafir Ad1",  "Ay_e ^ahin"   (Türk Excel varsayılanı)
sekme ayırıcı      ->  tüm satır TEK sütun
tırnak içinde \n   ->  2 kayıt 3 kayda bölünüyor, tutar kayıyor
dosya bırakma      ->  tarayıcı uygulamadan çıkıp dosyaya gidiyor
```

**İlki bu sınıfın en tehlikelisidir çünkü sessizdir.** 72.500,50 TL'lik bir
rezervasyon 72,50 TL olarak yazılır; ekranda makul bir sayı durur, hiçbir yerde
hata görünmez ve ciro bininci katına düşer. Diğerleri gürültülüdür (sütun
eşleşmez) ama misafir adı eşleşirse bozuk metin Postgres'e gider.

Çözüm sayıyı *düzeltmek* değil, **sayıyı hiç bozmamaktır**: metin dosyası metin
olarak okunur ve hücreler **string kalır**; yorumu `normalizeAmount` /
`normalizeDate` yapar — onlar `"1.234,56"` ile `"1,234.56"` ayrımını zaten doğru
biliyor. Ayrıştırıcı asla `Number` üretmez.

- **Tür bayt imzasından belirlenir, uzantıdan değil** (`PK` → xlsx, OLE2 → xls,
  kalanı metin). OTA dışa aktarımları uzantıyı düzenli olarak yanlış verir.
- **Kod sayfası sırayla denenir:** BOM'lar → `TextDecoder('utf-8', {fatal:true})`
  sınavı → windows-1254. `fatal` şart: sessiz değiştirmeyle (U+FFFD) çözseydik
  mojibake'yi "başarılı" sayardık.
- Ayırıcı `;` `,` sekme `|`; sayım **tırnak dışında** yapılır.
- Satır sonu yalnızca **tırnak dışında** kayıt bitirir.

**Türkçe büyük İ tuzağı.** `'İ'.toLowerCase()` sonucu `'i'` **değildir**,
`'i' + U+0307` (birleştirici üstnokta) olur. Sütun eşleme sözlüğündeki
`'işlem tarihi'` ile asla tutmuyordu; banka ekstrelerinin standart sütun adı
tam olarak bu ve dosya "zorunlu sütun eksik" ile reddediliyordu. `İsim` ve
`İndirim` de aynı sınıfta. Düzeltme `autoDetectColumnMap` içindeki
normalleştirmede artık işareti atmaktır — **`toLocaleLowerCase('tr')`
kullanmayın**: o `I` harfini `ı`ya çevirir ve bu kez sözlükteki İngilizce
adları (`Invoice`, `ID`, `ISIM`) bozar.

Şirket genel raporu hâlâ **bilerek** içe aktarılmıyor (§3.6) — ama başlıktaki
"Şirket Raporlarını Otomatik Çözer" vaadi ve **"Şirket Genel Rapor Şablonu"
indirme düğmesi** kaldırıldı. Şablon indirtip dosyayı "bu dosya içe
aktarılamaz" duvarına göndermek, yapmadığımız şeyi vaat etmenin bir başka
biçimiydi.

### Defter dışa aktarma — turu kapatmak

Uygulamada tek bir dışa aktarım vardı: `exportDataJSON()`. İki düğme onu
çağırıyordu — raporlar bölümünde "💾 Raporu İndir (JSON)", üst menüde "Veri
Tabanı Yedeği İndir". Yaptığı şey `appData`'nın **tamamını** ham JSON olarak
dökmekti; misafir adları, telefonları, rıza kayıtları ve planlanmış mesajlar
dahil. Üç ayrı sorun:

- **Rapor değildi.** Düğme "Rapor" diyordu, dosya ham veri yığınıydı.
- **Dönem filtresini yok sayıyordu.** Ekranda Eylül seçiliyken dosya her ayı
  içeriyordu.
- **Yedek de değildi.** JSON'u geri okuyan hiçbir kod yok — yani geri
  yüklenemeyen bir "yedek"ti. Etiketi dürüst olan ikinci düğme bile aslında
  olmayan bir güvenlik ağı vaat ediyordu.

Yerine gelenin tek kuralı var: **dışa aktarılan dosya geri yüklenebilmeli.**
Sütunlar `FinanceImportEngine.SABLON_SUTUNLARI`'ndan gelir ve **üç yer** bu
tek sabite bağlıdır: örnek şablon üreticisi, dışa aktarma motoru ve
`autoDetectColumnMap`. Üçü ayrı yazılsaydı "dışa aktar → Excel'de toplu
düzelt → geri yükle" döngüsü sessizce kırılırdı; `finance_export_tests` C
bölümü her üç tarafı da bu sabite karşı ölçer.

**Sayı biçimi iki hedefe göre ayrışır:** XLSX'e sayı **sayı** olarak yazılır
(Excel yerel ayara göre gösterir, SheetJS geri okurken yine sayı verir);
CSV'ye **Türk ondalığıyla, binlik ayraç olmadan** yazılır (`72500,5`).
Binlik ayraç phase33'te ölçüldüğü gibi SheetJS bayt yolunda `72.5005`'e
dönüşüyordu, nokta ondalık ise Excel-TR'de yanlış okunuyor.

**Rezervasyon defterde TAM haliyle durur, aya düşen payıyla değil.** Tahakkuk
payı (§3.4) bir *raporlama* kuralıdır; defter satırı ise bütün bir
rezervasyondur. Payı yazsaydık dosya geri yüklendiğinde rezervasyon parçalanır
ve tutar kalıcı olarak bozulurdu. Sonuç: ay sınırını kesen bir kayıt dosyada
tam tutarıyla görünür, ekrandaki aylık ciro ise gecelere bölünmüş payı
gösterir — **arayüz bunu açıkça söyler.**

Temizlik sütunu `cleaning_fee`'dir (misafirden alınan **gelir**). Temizlik
**maliyeti** bilerek yoktur: o `bookings`'te değil, temizlik borç defterinde
durur (§3.4). Maliyeti bu sütuna koymak iki kalemi tek sayıya indirger ve
14 Eylül'de ayıklanan hatayı geri getirirdi.

Ağın omurgası **B bölümüdür**: dışa aktar → geri oku → her alan birebir aynı
mı. Noktalı virgül, tırnak ve Türkçe büyük İ içeren bir misafir adı, kuruşlu
tutar, iptal durumu ve portföy geneli gider (`ALL`) aynı turda ölçülür.

**CSV formül enjeksiyonu — dışa aktarmanın kendi güvenlik borcu.**
Excel, `=`, `+`, `-` veya `@` ile açılan bir CSV hücresini **formül sayar ve
dosyayı açanın makinesinde çalıştırır.** Misafir adına
`=HYPERLINK("http://kotu.site","Fatura")` yazan biri, o defteri Excel'de açan
muhasebeciye tıklanabilir bir tuzak göndermiş olur; eski Excel'lerde DDE ile
daha kötüsü mümkündür. Dosyayı **biz** ürettiğimiz için sorumluluk bizdedir —
veri kendi veritabanımızdan çıkıp müşterinin Excel'ine giriyor.

Savunma Excel'in kendi kuralıdır: başa tek tırnak koymak hücreyi metne
sabitler ve Excel o tırnağı hücre değerine **dahil etmez**. Tur bozulmasın
diye `parseCSV` aynı koruyucuyu geri okurken soyar
(`formulKoruyucusunuSoy`). Soyma **kör değildir**: yalnızca tırnaktan sonra
formül karakteri geliyorsa soyar, yani `'Ali` olduğu gibi kalır. Sayılar
tırnaklanmaz — `-500` bir formül değil, negatif tutardır ve tırnaklamak
Excel'de toplamayı bozardı. XLSX tarafı zaten güvenlidir: `aoa_to_sheet`
metni `t: 's'` hücresi yapar, formül alanı üretmez. Ağı
`finance_export_tests` E bölümü.

### İçe aktarımı geri alma (phase35 + phase37)

Biçim kontrolleri bozuk **biçimi** yakalar; **"yanlış dosyayı yükledim"
hiçbir kapıya takılmaz** — dosya geçerlidir, veri yanlıştır. 300 kayıt
defterin içindedir ve tek tek silmekten başka yol yoktu.

`finance_import_batches` her aktarımı zaten kaydediyordu ama aktarım ile
**yazdığı kayıtlar arasında bağ yoktu**. phase35 o bağı (`finance_import_batch_rows`)
ve `undo_finance_import()` RPC'sini kurar.

Üç karar:

- **`bookings`/`expenses`'e sütun eklenmedi.** Aynı dağıtım sırası tuzağı
  (§3.4). Bağ ayrı tabloda durur; göç uygulanana kadar yalnızca geri alma
  çalışmaz, içe aktarmanın kendisi çalışır ve istemci bunu kullanıcıya söyler.
- **Sonradan elle düzenlenen kayıt silinmez, atlanır.** O artık "aktarılan
  veri" değil, kullanıcının emeğidir. Kaç kaydın atlandığı ayrı raporlanır.
- **Kapanmış döneme düşen kayıt varsa işlem hiç başlamaz.** Yarısını silmek,
  düzeltilmek istenen karışıklığın daha kötüsünü üretirdi.

**phase37 — ve canlı süitin neden var olduğu.** phase35 "değişmiş kayıt"
ölçütünü `updated_at <= created_at + INTERVAL '2 seconds'` yazdı. Pay
**gereksizdi**: `set_updated_at` (phase24) yalnızca `BEFORE UPDATE` çalışır,
oluşturma anında `updated_at`'e dokunmaz — ölçüldü, `INSERT`'te iki damga
birebir aynı, `UPDATE` 82 ms ileri taşıyor. Ve pay **zararlıydı**: aktarımdan
hemen sonra — yani en olağan durumda — yapılan düzenlemeyi "değişmemiş" sayıp
kullanıcının emeğini sessizce siliyordu.

Bunu **canlı süit yakaladı, kaynak taraması değil**: ilk koşuda 23 iddianın
6'sı kırmızıydı. Kaynak taraması ölçütün dosyada ne yazdığını görür,
veritabanında ne yaptığını göremez — §5.5'in sunucu tarafı için de geçerli
olmasının sebebi budur.

**phase35 düzeltilmedi, phase37 eklendi.** Bir veritabanına uygulanmış göç
değişmezdir ve `bootstrap_test_project.js` bunu kapıda reddeder ("başka bir
içerikle uygulanmış"). Kural yalnızca üretim için değil; test projesine
uygulanmak da bağlayıcıdır.

**İkisi de 22 Eylül 2026'da üretime uygulandı ve doğrulandı** (bu sırayla;
yalnız phase35 uygulansaydı kusur üretimde kalırdı). §4.2 yöntemiyle ölçüldü:

```
finance_import_batch_rows      -> 401 42501  permission denied for table
undo_finance_import            -> 401 42501  permission denied for function
bookings.import_batch_id       -> 400 42703  column does not exist
bookings.batch_id              -> 400 42703  column does not exist
```

Son iki satır boşuna değil: tasarım kararının tuttuğunu, yani `bookings`
tablosuna hiçbir sütun eklenmediğini ve rezervasyon kaydetme akışına
dokunulmadığını gösterir.

**Bu sorgu phase37'yi ayırt etmez** — anon çağrısı phase35 ile phase37'de
aynı cevabı verir. phase37'nin kanıtı kendi doğrulama bloğudur: blok
`pg_proc.prosrc`'u okur ve zaman payı hâlâ duruyorsa
`PHASE37_TOLERANCE_STILL_PRESENT` ile durur. Dosyanın hatasız tamamlanması,
ölçümün **veritabanının içinde** yapıldığı anlamına gelir ve dışarıdan
atılacak her sorgudan güçlüdür. Bir göçün uygulandığını "aynı görünen"
bir cevaba dayanarak ilan etmek, §4.2'nin kaçınmaya çalıştığı hatadır.

Uygulama ve doğrulama adımları: `docs/PHASE35_DEPLOY_PACKAGE.md`.

### Yayınlanan örnek şablonlar

`sablonlar/` klasörü GitHub Pages ile birlikte yayınlanır, yani **giriş
gerektirmeden** indirilebilir ve link olarak paylaşılabilir:

```
https://lexbnb.space/sablonlar/lexbnb-rezervasyon-sablonu.csv   (ve .xlsx)
https://lexbnb.space/sablonlar/lexbnb-gider-sablonu.csv         (ve .xlsx)
https://lexbnb.space/sablonlar/lexbnb-temizlik-sablonu.csv      (ve .xlsx)
```

Bunlar uygulama içindeki `downloadSampleTemplate()`'in **yerine geçmez,
yanına durur**: o, müşterinin kendi mülk kodlarıyla ve bugüne göre
tarihlerle üretir ve daha kolaydır. Statik dosya bunu bilemez.

- **Yer tutucu koruması:** örnek satırlarda `MULK_KODU_1` yazar. Uydurma bir
  villa adı koymak (eskiden `AZURE`/`BELLA` vardı) müşteriyi tanımsız bir
  mülke kayıt girmeye gönderiyordu. Açık yer tutucu bunu tersine çevirir:
  şablon **değiştirilmeden** yüklenirse mülk eşleşmez ve her satır reddedilir
  — yanlışlıkla örnek veri yazılması imkânsızdır. `csv_import_tests` E10 bunu
  ölçer.
- **CSV biçimi Excel yüzünden iki karar taşır:** UTF-8 **BOM ile** (BOM'suz
  UTF-8'i Türkçe Windows'ta Excel windows-1254 sanar) ve ayırıcı **noktalı
  virgül** (Türkçe yerel ayarda Excel'in liste ayırıcısı `;`, virgüllü CSV
  tek sütun açılır). Kendi motorumuz zaten ikisini de çözüyor; çözemeyen
  müşterinin Excel'i.
- **Elle düzenlemeyin.** Dosyalar `npm run templates` ile üretilir;
  `npm run templates:check` içerikle ayrışmayı yakalar. Başlıklar eşleme
  sözlüğüne bağlı ve sözlük değişince elle yazılmış bir şablon **sessizce**
  geçersizleşir — `core/marketing_ui.js` damgalarında tam olarak bu oldu
  (§4.1). Ağı `csv_import_tests` E1–E15; **en önemlisi E6–E9: müşteriye
  verdiğimiz şablon kendi içe aktarıcımızdan geçiyor mu.**

Ağı `core/csv_import_tests.js` (52 iddia: motor, `app.js` kaynağı, gerçek
`buildImportSource` koşusu ve arayüz vaatleri). Eski gövdeye karşı ölçüldü:
**29 iddia kırılıyor.**

---

## 7. Güvenlik notları

- **Yerel sunucu (`server.js`) yalnızca `127.0.0.1`'e bağlanır ve izin listesindeki
  dosyaları verir** (`index.html`, `app.js`, `style.css`, `core/*.js` — testler ve
  `test_env.js` hariç —, `sablonlar/`, `yasal/`). Eskiden klasörün tamamını ağa açıyordu;
  `.env` de dahildi. Tarayıcıya yeni bir dosya eklerseniz izin listesine de
  ekleyin; ağı `core/local_server_tests.js`.
- **lexbnb.space de yalnız aynı izin listesini yayınlar (L-19, A6).** Pages
  eskiden deponun kökünü yayınlıyordu: bu dosya, `schema.sql`, göçler ve
  testler herkese açıktı. Artık `.github/workflows/pages.yml`,
  `scripts/build_pages.js` ile git'in izlediği dosyalardan `isAllowed` +
  `CNAME` süzgecini geçenleri yayınlar. İzin listesine eklenmeyen dosya
  **canlıda 404 verir**; ağı `core/pages_build_tests.js` (index.html'in,
  `marketing_ui` çalışma anı tablosunun ve `app.js`'in andığı her dosyanın
  yayında olduğunu ölçer).
- **`npm audit`: 0 açık; CI yüksek ve kritik açıkta birleşmeyi durdurur
  (`npm audit --audit-level=high`, 03.10.2026).** Eskiden 2 orta (uuid) "erişilemez"
  diye kabul edilmişti; sonra aynı zincire yüksek önemli bir açık eklendi
  (brace-expansion, GHSA-qhr7-859c-m2p7) ve CI audit'i kapalı kurduğu için
  kimse görmedi (Codex MVP denetimi). Üçü de yalnız `exceljs`'ten geliyordu ve
  onu kullanan tek dosya (`core/excel_generator.js`) hiçbir yerden
  çağrılmıyordu; ikisi birlikte kaldırıldı. Ders: "erişilemez" diye kabul
  edilen açık kendiliğinden kapanmaz, zincir büyür. `npm audit fix --force`
  kullanmayın; bağımlılığı kaldırın ya da sürümü bilerek yükseltin.
- **HTML'e giren her kullanıcı/misafir verisi kaçışlanır (L-15).** Metin ve
  öznitelik için `escapeHtml(...)`; işleyicideki JS dizesi için
  `decodeURIComponent('${encodeActionArg(x)}')` — orada `escapeHtml`
  **yetmez** (öznitelik çözülünce tırnak geri gelir), `encodeURIComponent` de
  yetmez (tek tırnağı ve parantezi kodlamaz: `O'Brien` dizeyi kırıyordu). HTML
  döndüren yardımcının adı `...Html` ile biter ve kendi kaçışından sorumludur.
  Ağı `core/html_injection_tests.js`: `app.js` ve tüm `core/` modüllerini
  `core/html_injection_scan.js` ile tarar.
- **Satır içi işleyici yoktur; CSP `script-src` `'unsafe-inline'` içermez
  (L-15 adım 3, 26 Eylül 2026).** Düğme `onclick="f(...)"` değil
  `data-onclick="f(...)"` taşır (`data-onchange`, `data-oninput`,
  `data-onsubmit`, `data-onkeydown` aynı). Gövde **çalıştırılmaz,
  ayrıştırılır** — `core/action_dispatch.js` (app.js'ten **önce** yüklenir):
  yalnız `ad(arg, …)` çağrısı, `;` zinciri, `return false`,
  `event.stopPropagation()`; argüman olarak dize/sayı/mantıksal, `this`,
  `this.value`, `this.checked`, `event`, `decodeURIComponent('…')`. Ad,
  modüldeki **`EYLEMLER` izin listesinde** olmalı. **Yeni düğme eklerken
  fonksiyonu oraya ekleyin**; `action_dispatch_tests` eksik, tanımsız ve
  artık kullanılmayan adı yakalar. `this`, `event.currentTarget`,
  `stopPropagation` ve `return false` satır içi işleyicidekiyle aynı çalışır.
  Global `innerHTML` temizleyicisi artık **her** `on*` özniteliğini siler.
  Tarayıcıda ölçüldü: eklenen satır içi `onclick` CSP ile reddediliyor
  (`script-src-attr`), 184 eylemin hepsi fonksiyona çözülüyor.
- **`style-src` da `'unsafe-inline'` içermez (L-15 kalan, 27.10.2026).** Satır
  içi `style=` özniteliği CSP'ye takılır ve konsola hata basar; CSSOM
  (`el.style.cssText`) takılmaz. Bu yüzden `style=` HTML'de `data-lx-style`
  olarak durur ve CSSOM ile uygulanır: index.html açılışta
  (`applyDeferredInlineStyles(document)`), her `innerHTML` güvenlik sınırında,
  yazdırma penceresi `deferInlineStyleAttributes` + `adoptedStyleSheets` ile.
  Şablona `style="…"` yazmak serbesttir (sınır çevirir); **`setAttribute('style')`
  yazmayın** (CSP reddeder) — `el.style.cssText` kullanın. index.html'e elle
  `style=` eklemeyin, `data-lx-style=` yazın. `insertAdjacentHTML`/`outerHTML`
  sınırdan geçmez; kullanmayın. Stiller uygulanana kadar
  `html:not(.lx-styles-ready) body` gizlidir. Ağı `g9_canli_tests` L-15s1–s6;
  tarayıcı kapısı konsol hatasını (CSP ihlali dahil) kırmızı sayar.
- `.env` **asla** commit edilmez (`.gitignore`'da). İçinde `service_role` anahtarı var — tam yetkili.
  Tarayıcı koduna hiç girmedi, git geçmişine hiç girmedi.
- **Supabase, `public` şemasındaki yeni fonksiyonlara varsayılan olarak `anon` rolüne EXECUTE verir.**
  `REVOKE ALL ... FROM PUBLIC` bunu **kaldırmaz** — `anon`'u ayrıca revoke etmek gerekir.
  Yeni bir SECURITY DEFINER fonksiyon eklerken:
  ```sql
  REVOKE ALL ON FUNCTION public.fn(...) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.fn(...) FROM anon;
  GRANT EXECUTE ON FUNCTION public.fn(...) TO authenticated;
  ```
  **Bu kural 2026-09-13'te yeniden ihlal edildi:** Phase 17'nin 15 göç dosyasının
  hiçbiri `anon`'u revoke etmedi. Beşi `FROM PUBLIC` yazıp doğru olanı yaptığını
  sandı. Üretimde doğrulandı — anon anahtarıyla `review_marketing_finding`
  çağrısı SECURITY DEFINER gövdesine kadar girdi.

  Kural bu yüzden **iki katlıdır**: grant'i geri alın **ve** her SECURITY DEFINER
  fonksiyonun gövdesine kendi yetki kontrolünü (`auth.uid()` + `get_tenant_role()`,
  worker'larda `SERVICE_ROLE_REQUIRED`) koyun. Phase 17'de veri sızmamasının tek
  sebebi ikinci kattı. Ağı `core/marketing_anon_grant_tests.js` tutuyor.

  Yetki kontrolünü **kayıt aramadan önce** yapın. `review_marketing_finding` önce
  `SELECT ... FOR UPDATE` yapıp sonra yetkiye bakıyor: kimliği doğrulanmamış bir
  çağrı rastgele satırlara kilit alabiliyor ve hata mesajı ("bulunamadı" ile
  "yetkisiz" farklı) bir UUID'nin var olup olmadığını sızdırıyor.

  **Bu kalıp phase25’ten sonra da iki yerde durmaya devam etti** ve 17 Eylül
  2026’da bildirim merkezi incelemesinde bulundu: phase12’den gelen
  `acknowledge_notification_atomic` ile `resolve_executive_alert_atomic`.
  Üretimde ölçüldü — **`anon` ikisini de çalıştırabiliyordu** (phase22 yalnızca
  pazarlama fonksiyonlarını kapatmıştı) ve varlık oracülü açıktı:

  ```
  var olmayan UUID -> 200 {"success": false, "error": "NOTIFICATION_NOT_FOUND"}
  VAR OLAN UUID    -> UNAUTHORIZED: Tenant membership mismatch
  ```

  Yani giriş bile yapmamış biri, tarayıcıda duran anon anahtarıyla bir
  bildirim kimliğinin var olup olmadığını öğrenebiliyordu. **Veri değişmedi**:
  gövdedeki ikinci kat (`tenant_members` kontrolü) tuttu ve kayıt UNREAD kaldı —
  iki katlı kuralın üçüncü kanıtı. Düzeltme phase29; ağı
  `core/notification_authz_tests.js`, 16 iddianın 5’i eski gövdeye karşı kırılıyor.

  Aynı göçte ikinci bir düzeltme var: `resolve_executive_alert_atomic`
  "kim çözdü" izini `COALESCE(p_resolved_by, auth.uid())` ile yazıyordu, yani
  **çağıran denetim izine başkasının kimliğini yazdırabiliyordu.** Sıra
  `COALESCE(auth.uid(), p_resolved_by)` olarak çevrildi: oturum varken izi
  oturum belirler.
- **`NULL NOT IN (...)` bir koruma DEĞİLDİR.** Phase 17'nin yetki kontrolü şuydu:

  ```sql
  IF auth.uid() IS NULL
     OR public.get_tenant_role(p_tenant_id) NOT IN ('owner','admin','manager') THEN
      RAISE EXCEPTION 'UNAUTHORIZED...';
  END IF;
  ```

  Çağıran kişi **hedef kiracının üyesi değilse** `get_tenant_role` NULL döner.
  SQL üç değerli mantığında `NULL NOT IN (...)` sonucu TRUE değil **NULL**'dır;
  `FALSE OR NULL` → NULL; `IF NULL THEN` çalışmaz. Yani koruma **tam da
  korumasi gereken anda** — yabancı kiracıdan gelen çağrıda — sessizce atlanır.

  Üretimde kanıtlandı (2026-09-14): B kiracısının sahibi, A kiracısının
  defterine kanal ilanı, kanal snapshot'ı ve pazarlama referansı yazdı.
  Okuma tarafı RLS ile korunuyordu (sızıntı yok); kırılan **yazma bütünlüğüydü**.

  Phase 16 aynı kontrolü doğru yazıyordu: `IF v_role IS NULL OR v_role NOT IN (...)`.
  Phase 17 `IS NULL` yarısını düşürdü. Doğru kalıp ikisinden biri:

  ```sql
  COALESCE(public.get_tenant_role(p_tenant_id), '') NOT IN ('owner','admin','manager')
  v_role IS NULL OR v_role NOT IN ('owner','admin','manager')
  ```

  RLS politikaları **pozitif** `IN` kullandığı için etkilenmedi (NULL → izin yok).
  Tehlike yalnızca prosedürel `IF ... NOT IN` kalıbındadır.

  İki ağ birden tutuyor: `marketing_anon_grant_tests` kaynakta kalıbı yasaklar,
  `marketing_tenant_isolation_tests` üretime karşı davranışı ölçer.
- **Yetki yükseltme:** `admin` rolü yalnızca `manager/staff/viewer` verebilir. Bir zamanlar
  doğrudan `owner` ekleyebiliyordu — işletmeyi devralma yolu.
- **Koruma tetikleyicileri cascade'i engellememeli.** Beş tetikleyici (son sahip, kapanmış dönem ×2,
  gönderilmiş mesaj, kabul edilmiş teklif) üst kayıt silinirken devreye girip hesap silmeyi
  kilitliyordu. `fn_tenant_is_being_deleted()` ile istisna tanımlı — yeni koruma eklerken aynısını yapın.
- **`auth.users`'a bağlanan FK `ON DELETE SET NULL` (ya da CASCADE) olur ve
  o sütunu koruyan tetikleyici boşalmaya izin verir.** `guard_created_by`
  UPDATE'te değeri geri yazıyordu: SET NULL etkisiz kalıyor, satır silinmiş
  kullanıcıyı göstermeye devam ediyordu (FK kontrolü değişmemiş sütunu
  atlar, yani hata bile vermez — döküm geri yüklenirken FK doğrulaması
  kırılır). Kapanış kaydı koruması ise aynı SET NULL'u reddedip hesap
  kapatmayı kilitliyordu. phase43 ikisini de "kullanıcı gerçekten yoksa
  boşalabilir" kuralına bağladı; doğrulama bloğu NO ACTION/RESTRICT FK
  kalırsa durur.
- **Yeni tablo açan her göç üç şey yapar** (phase41'den beri, makineyle zorlanır):
  `tenant_id` sütunu varsa `trg_tenant_id_immutable` tetikleyicisini kurar,
  `anon` yetkisini geri alır ve göç kendini `schema_migrations`'a yazar.
  phase24 tetikleyiciyi yalnızca o an var olan tablolara döngüyle kurmuştu;
  sonra açılan on iki tablo (phase30/31/35/40 …) bu korumadan yoksun kaldı.
  Kural bir belgede durdukça aynısı tekrar olur: `core/phase41_rules_tests.js`
  phase41'den sonra manifest'e giren her göçü tarar ve eksikte kırılır.
- **Yazma politikası rol ister, `FOR ALL` üyelik politikası yazılmaz.** phase10
  ve phase12 tablolarında rol ayırmayan üyelik politikası vardı; rol modeli o
  tablolarda fiilen işlemiyordu. Okuma
  `is_tenant_member`, yazma `COALESCE(get_tenant_role(..), '') IN (...)`.
  Aynı kural RPC'ye de uygulanır: tablo yolu kapanıp aynı işi yapan RPC açık
  kalırsa kural delinmiş olur (phase41 bildirim/uyarı RPC'lerini bu yüzden
  yeniden tanımladı).
