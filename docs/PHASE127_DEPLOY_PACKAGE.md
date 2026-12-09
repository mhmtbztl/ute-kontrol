# phase127 + phase129 — net rezervasyon geliri (K-05)

**Dosyalar:** `supabase/migration_phase129_net_booking_revenue_fix.sql` (önce), `supabase/migration_phase127_net_booking_revenue.sql` (sonra)
**Durum:** ikisi de test projesine uygulandı (09.12.2026); üretim **kullanıcı onayı bekliyor**.

> **phase127 üretimde tek başına çalışmaz (09.12.2026'da denendi, geri alındı):** `55006 cannot ALTER TABLE "bookings"
> because it has pending trigger events`. Geri doldurma, ertelenmiş `trg_booking_finance_consistency` olaylarını
> kuyruğa bırakıyor; aynı işlemdeki `ENABLE TRIGGER` reddediliyor. Test projesinde o an rezervasyon yoktu.
> phase129 aynı işi düzeltilmiş geri doldurmayla yapar. Test projesinde verili, geri alınan bir işlemde ölçüldü:
> phase127 tek başına 55006 verdi; phase129 geçti, ardından phase127 hatasız bitti; `updated_at` değişmedi.

## Ne yapar
- `bookings`'e üç sütun: `net_booking_amount` (brüt − indirim − OTA komisyonu), `commission_rate`,
  `amount_entry_mode` (`GROSS` / `NET` / NULL = belirsiz). Üçünü de tetikleyici `trg_booking_net_fields` yazar;
  istemci göndermez, rezervasyon RPC imzaları değişmez.
- Mevcut kayıtlar: tutarlar değişmez. Komisyonu olan → GROSS; komisyonsuz kanal → NET;
  OTA kanalında komisyon 0 → NULL (dönüştürülmez). Geri doldurma `updated_at`'e dokunmaz.
- `compute_month_close_snapshot` ve `get_executive_dashboard_snapshot`: ciro ve toplam gelirden OTA komisyonu düşer,
  OPEX'ten çıkar. Net kâr sayısal olarak aynı kalır. Gövde dosyaya kopyalanmaz; güncel gövdede yalnız bu ifadeler
  değişir (phase109 gibi), desen yoksa `PHASE127_REPORT_BODY_CHANGED` ile durur. Kapanış `schemaVersion` 6.
- `booking_payment_balances.amount_due` = beklenen net gelir (brüt − indirim − OTA komisyonu). Sütunlar aynı.

## Sıra
**Önce göç, sonra kod.** Göç yokken yeni istemci ciroyu net, sunucu kapanışı brüt hesaplar ve ay kapanışında
karşılaştırma fark gösterir. Rezervasyon kaydı iki durumda da kırılmaz.

## Uygulama
1. SQL Editor → `supabase/migration_phase129_net_booking_revenue_fix.sql` dosyasının **tamamı** → çalıştır.
2. Aynı şekilde `supabase/migration_phase127_net_booking_revenue.sql` → çalıştır (geri dolduracak satır kalmadığı için
   hatasız biter ve kendini `schema_migrations`'a yazar).
3. Beklenen: ikisi de "Success". Hata olursa işlem geri alınır, hiçbir şey değişmez.

## Doğrulama (salt okunur)
- `schema_migrations` içinde `127 phase127_net_booking_revenue` ve `129 phase129_net_booking_revenue_fix`.
- `bookings?select=net_booking_amount&limit=0` → 42703 değil.
- `npm run production:readiness` BAŞARILI.

## Ağ
- Canlı (test projesi): `executive_snapshot_tests` 24/24, `booking_finance_live_tests` 11/11 (sütunlar, giriş yöntemi,
  net tahsilat), `booking_crud_tests` 50/50, `import_undo_live_tests` 23/23, `phase57_booking_payments_live_tests` 25/25,
  `month_close_tests` 11/11, `month_close_integrity_tests` 19/19, `tenant_backup_live_tests` 10/10.
- Çevrimdışı: `ledger_contract_tests` (K-05), `usali_revenue_treatment_tests` 7–8, `snapshot_tax_rule_tests`.
