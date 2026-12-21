# phase143 — Takvim eşitleme: dağıtım paketi

**Dosya:** `supabase/migration_phase143_calendar_feeds.sql`

## Ne yapar

`calendar_feeds` tablosunu açar: her mülkün Google Takvim gizli iCal adresi, başlangıç tarihi
(`import_from`), otomatik ekleme (`auto_import`), yoksayılan kontroller ve worker'ın okuduğu takvim
metni (`ics_text`, durum sütunları).

- Okuma/yazma yalnız yönetim rolü (`can_manage_tenant`); satış, izleyici ve anon göremez.
- `ics_text`, `ics_hash`, `last_*` sütunlarını yalnız service_role (worker) yazar (sütun yetkisi).
- Adres yalnız `https://calendar.google.com/calendar/ical/…/basic.ics` olabilir (CHECK).
- Adres değişince eski takvimin içeriği silinir, otomatik ekleme kapanır (tetikleyici).
- Mevcut tablolara dokunmaz; rezervasyon RPC'leri değişmez.

## Sıra

1. **Önce göç** (Supabase SQL Editor, üretim).
2. Sonra PR birleşir. Kod göçsüz kırılmaz (Ayarlar "göç uygulanmadı" der), ama `calendar-sync.yml`
   worker'ı tablo yokken her 15 dakikada düşer.

## Doğrulama (salt okunur)

- SQL Editor hatasız biter (blok `PHASE 143 OK` bildirir; bildirim görünmeyebilir).
- `npm run production:readiness` BAŞARILI, `schema_migrations` 143 mevcut.
- anon ile `calendar_feeds?select=id&limit=0` → `401 42501` (önce `404 PGRST205`).

## Test projesi

`npm run test:bootstrap` ile uygulandı. `phase143_calendar_feeds_live_tests` 17/17,
`tenant_backup_live_tests` 10/10. Worker test projesinde gerçek ağla koşuldu (geçersiz adres →
satırına 404 hatası yazıldı).

## Üretim

21 Aralık 2026: kullanıcı SQL Editor'de uyguladı. Doğrulama (salt okunur): `production:readiness` BAŞARILI, `schema_migrations` 143 mevcut, anon `calendar_feeds` → `401 42501`.
