-- Lexbnb phase129 — phase127'nin duzeltilmis, kendi basina yeterli surumu (K-05, 09.12.2026).
--
-- NEDEN: phase127 uretimde "55006: cannot ALTER TABLE bookings because it has
-- pending trigger events" ile durdu (islem geri alindi, hicbir sey degismedi).
-- Geri doldurma UPDATE'i her satir icin ertelenmis (DEFERRABLE INITIALLY
-- DEFERRED) trg_booking_finance_consistency olayi kuyruga atiyor; ayni islemdeki
-- ENABLE TRIGGER (ALTER TABLE) kuyruk doluyken reddediliyor. Test projesinde o
-- an hic rezervasyon yoktu, kuyruk bos kaldi ve hata gorunmedi.
-- Duzeltme: geri doldurma sirasinda tutarlilik denetimi de kapatilir (UPDATE
-- financial_details'e dokunmaz; ALTER TABLE kilidi islem boyunca baska yazmayi
-- engeller) ve ENABLE'dan once kuyruk bosaltilir (SET CONSTRAINTS ALL IMMEDIATE).
-- phase127 degismez (test projesine uygulandi). Uretimde SIRA: once phase129,
-- sonra phase127 (geri doldurulacak satir kalmaz; phase127 hatasiz biter ve
-- kendini kaydeder). Sifirdan kurulumda 127 -> 129 sirasi da calisir: 129 her
-- adimda idempotenttir.
--
-- Asagisi phase127'nin aciklamasidir; davranis birebir aynidir.
--
-- Temel prensip (kullanici): isletmenin performansi OTA komisyonu dusuldukten
-- sonra kalan NET rezervasyon geliri uzerinden olculur.
--
--   Brut rezervasyon       = gross_amount - discount
--   Net rezervasyon geliri = brut rezervasyon - ota_commission
--   Ciro (room_revenue)    = gross_amount - cleaning_fee - discount - ota_commission
--   OPEX                   = elle giderler + odeme (POS) komisyonu + yapilmis temizlik
--                            (OTA komisyonu artik OPEX'te DEGIL; iki kez dusulmez)
--   Net kar                = sayisal olarak K-04 ile ayni (komisyon gelirden duser)
--
-- Kararlar:
--   * Mevcut tutarlara DOKUNULMAZ. gross_amount daima "brut"tu (form komisyonu
--     brut x oran ile hesapliyordu); net yeni formulle kendiliginden bulunur.
--   * Uc yeni sutun, ucu de tetikleyiciyle dolar: istemci bunlari GONDERMEZ.
--     Rezervasyon RPC imzalari degismez; goc yayindan once ya da sonra
--     uygulansa da rezervasyon kaydi kirilmaz (CLAUDE.md 3.4 dagitim tuzagi).
--       net_booking_amount  = gross_amount - discount - ota_commission
--       commission_rate     = formda oranla hesaplandiysa o oran, degilse
--                             gercek kesinti / brut rezervasyon x 100
--       amount_entry_mode   = 'GROSS' | 'NET' | NULL (belirsiz). Form
--                             financial_details.input.entryMode ile bildirir.
--   * Eski kayitlarin giris yontemi tahmin edilmez, kanittan cikarilir:
--       komisyon > 0                        -> GROSS (form brutten hesapladi)
--       komisyon 0 ve kanal orani 0         -> NET   (brut = net, fark yok)
--       komisyon 0 ama kanal orani > 0      -> NULL  (belirsiz; donusum YOK,
--                                              Rezervasyonlar'da isaretlenir)
--   * Geri doldurma updated_at'e dokunmaz: iceri aktarim geri almasi
--     (phase37) "sonradan duzenlenmis" ayrimini updated_at ile yapar.
--   * Kapatilmis aylarin kayitli kapanis anlik goruntusu degismez; yeni formul
--     acik aylara ve yeni kapanislara uygulanir.
--   * Tahsil edilecek (booking_payment_balances.amount_due) = beklenen net gelir.
--     OTA kanalinda platform komisyonu keserek oder; direkt kanalda komisyon 0.

BEGIN;

DO $pre$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = 109) THEN
        RAISE EXCEPTION 'PHASE129_REQUIRES_PHASE109';
    END IF;
    IF to_regclass('public.booking_payment_balances') IS NULL THEN
        RAISE EXCEPTION 'PHASE129_REQUIRES_PHASE57';
    END IF;
END
$pre$;

-- -----------------------------------------------------------------------------
-- 1. Sutunlar
-- -----------------------------------------------------------------------------
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS amount_entry_mode TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(7,3);
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS net_booking_amount NUMERIC(14,2);

DO $constraints$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_amount_entry_mode_check'
                    AND conrelid = 'public.bookings'::regclass) THEN
        ALTER TABLE public.bookings ADD CONSTRAINT bookings_amount_entry_mode_check
            CHECK (amount_entry_mode IS NULL OR amount_entry_mode IN ('GROSS', 'NET'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_commission_rate_check'
                    AND conrelid = 'public.bookings'::regclass) THEN
        ALTER TABLE public.bookings ADD CONSTRAINT bookings_commission_rate_check
            CHECK (commission_rate IS NULL OR (commission_rate >= 0 AND commission_rate <= 100));
    END IF;
END
$constraints$;

COMMENT ON COLUMN public.bookings.net_booking_amount IS
    'K-05: brut - indirim - OTA komisyonu. Tetikleyici yazar (trg_booking_net_fields); istemci gondermez.';
COMMENT ON COLUMN public.bookings.commission_rate IS
    'K-05: formda oranla hesaplandiysa o oran, degilse gercek kesinti / (brut - indirim) x 100. Tetikleyici yazar.';
COMMENT ON COLUMN public.bookings.amount_entry_mode IS
    'K-05: tutar brut (GROSS) mu net (NET) mi girildi; NULL = belirsiz (eski kayit, donusturulmez).';

-- -----------------------------------------------------------------------------
-- 2. Kanal orani (giris yontemi cikarimi icin) ve tetikleyici
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_booking_channel_rate(p_tenant_id UUID, p_channel TEXT)
RETURNS NUMERIC
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_rate NUMERIC;
BEGIN
    SELECT c.default_commission_rate INTO v_rate
      FROM public.tenant_booking_channels c
     WHERE c.tenant_id = p_tenant_id AND upper(c.code) = upper(btrim(COALESCE(p_channel, '')))
     LIMIT 1;
    IF v_rate IS NOT NULL THEN
        RETURN v_rate;
    END IF;
    -- Istemcinin varsayilan kanal katalogu (DEFAULT_BOOKING_CHANNELS) ile ayni.
    RETURN CASE upper(btrim(COALESCE(p_channel, '')))
        WHEN 'AIRBNB' THEN 15
        WHEN 'BOOKING' THEN 18
        ELSE 0 END;
END;
$$;
REVOKE ALL ON FUNCTION public.fn_booking_channel_rate(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_booking_channel_rate(UUID, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.fn_booking_channel_rate(UUID, TEXT) FROM authenticated;

CREATE OR REPLACE FUNCTION public.derive_booking_net_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_base NUMERIC := COALESCE(NEW.gross_amount, 0) - COALESCE(NEW.discount, 0);
    v_ota NUMERIC := COALESCE(NEW.ota_commission, 0);
    v_mode TEXT := upper(COALESCE(NEW.financial_details #>> '{input,entryMode}', ''));
    v_rate_text TEXT := NEW.financial_details #>> '{input,commissionRate}';
BEGIN
    NEW.net_booking_amount := round(v_base - v_ota, 2);

    IF NEW.financial_details #>> '{input,commissionMode}' = 'rate'
       AND v_rate_text ~ '^[0-9]+(\.[0-9]+)?$' THEN
        NEW.commission_rate := LEAST(100, round(v_rate_text::numeric, 3));
    ELSIF v_base > 0 THEN
        NEW.commission_rate := LEAST(100, round(v_ota / v_base * 100, 3));
    ELSE
        NEW.commission_rate := NULL;
    END IF;

    IF v_mode IN ('GROSS', 'NET') THEN
        NEW.amount_entry_mode := v_mode;
    ELSIF NEW.amount_entry_mode IS NULL THEN
        IF v_ota > 0 THEN
            NEW.amount_entry_mode := 'GROSS';
        ELSIF public.fn_booking_channel_rate(NEW.tenant_id, NEW.channel) = 0 THEN
            NEW.amount_entry_mode := 'NET';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.derive_booking_net_fields() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.derive_booking_net_fields() FROM anon;

DROP TRIGGER IF EXISTS trg_booking_net_fields ON public.bookings;
CREATE TRIGGER trg_booking_net_fields
    BEFORE INSERT OR UPDATE ON public.bookings
    FOR EACH ROW EXECUTE FUNCTION public.derive_booking_net_fields();

-- -----------------------------------------------------------------------------
-- 3. Mevcut kayitlar: veri kaybi yok, tutar degismez, updated_at degismez
-- -----------------------------------------------------------------------------
ALTER TABLE public.bookings DISABLE TRIGGER trg_set_updated_at;
ALTER TABLE public.bookings DISABLE TRIGGER trg_booking_finance_consistency;
UPDATE public.bookings b
   SET net_booking_amount = NULL
 WHERE b.net_booking_amount IS NULL;   -- satir basina tetikleyici yukaridaki kurali uygular
SET CONSTRAINTS ALL IMMEDIATE;          -- bekleyen ertelenmis olay kalmasin (55006)
ALTER TABLE public.bookings ENABLE TRIGGER trg_booking_finance_consistency;
ALTER TABLE public.bookings ENABLE TRIGGER trg_set_updated_at;

-- -----------------------------------------------------------------------------
-- 4. Sunucu raporlari: komisyon gelirden duser, gidere eklenmez
--    (phase92/109 gibi: guncel govdede yalniz ilgili ifadeler degisir)
-- -----------------------------------------------------------------------------
DO $reports$
DECLARE
    v_imza TEXT;
    v_govde TEXT;
    v_eski TEXT;
    v_yeni TEXT;

    v_ciftler TEXT[][];
    i INT;
BEGIN
    FOREACH v_imza IN ARRAY ARRAY['public.compute_month_close_snapshot(uuid,integer,integer)',
                                  'public.get_executive_dashboard_snapshot(uuid,text,uuid)'] LOOP
        v_govde := pg_get_functiondef(v_imza::regprocedure);
        IF strpos(v_govde, 'K-05') > 0 THEN
            CONTINUE;
        END IF;
        v_ciftler := ARRAY[
            ARRAY['COALESCE(SUM((gross_amount - cleaning_fee - discount) / total_nights),0)',
                  'COALESCE(SUM((gross_amount - cleaning_fee - discount - ota_commission /* K-05 */) / total_nights),0)'],
            ARRAY['COALESCE(SUM((gross_amount - discount) / total_nights),0)',
                  'COALESCE(SUM((gross_amount - discount - ota_commission /* K-05 */) / total_nights),0)']
        ];
        IF v_imza LIKE 'public.compute_month_close_snapshot%' THEN
            v_ciftler := v_ciftler || ARRAY[
                ARRAY['v_total_opex := v_opex + v_ota + v_payment + v_cleaning_cost;',
                      'v_total_opex := v_opex + v_payment + v_cleaning_cost; -- K-05: OTA gelirden duser'],
                ARRAY['''schemaVersion'',5', '''schemaVersion'',6']
            ];
        ELSE
            v_ciftler := v_ciftler || ARRAY[
                ARRAY['v_operating := v_manual_opex + v_ota + v_payment + v_cleaning_cost;',
                      'v_operating := v_manual_opex + v_payment + v_cleaning_cost; -- K-05: OTA gelirden duser']
            ];
        END IF;
        FOR i IN 1 .. array_length(v_ciftler, 1) LOOP
            v_eski := v_ciftler[i][1];
            v_yeni := v_ciftler[i][2];
            IF (length(v_govde) - length(replace(v_govde, v_eski, ''))) / length(v_eski) <> 1 THEN
                RAISE EXCEPTION 'PHASE129_REPORT_BODY_CHANGED: % / %', v_imza, v_eski;
            END IF;
            v_govde := replace(v_govde, v_eski, v_yeni);
        END LOOP;
        EXECUTE v_govde;
    END LOOP;
END
$reports$;

-- -----------------------------------------------------------------------------
-- 5. Tahsil edilecek = beklenen net gelir (sutunlar ve sira ayni)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.booking_payment_balances
WITH (security_invoker = true) AS
SELECT b.id                                                     AS booking_id,
       b.tenant_id,
       (b.gross_amount - b.discount - b.ota_commission)         AS amount_due,
       COALESCE(p.paid_total, 0)                                AS paid_total,
       COALESCE(p.payment_count, 0)                             AS payment_count,
       (b.gross_amount - b.discount - b.ota_commission) - COALESCE(p.paid_total, 0) AS remaining,
       p.last_paid_on
FROM public.bookings b
LEFT JOIN (
    SELECT booking_id, sum(amount) AS paid_total, count(*) AS payment_count, max(paid_on) AS last_paid_on
    FROM public.booking_payments
    GROUP BY booking_id
) p ON p.booking_id = b.id;

COMMENT ON VIEW public.booking_payment_balances IS
    'K-05: Tahsil edilecek = beklenen net gelir = gross_amount - discount - ota_commission (OTA kanalinda platform komisyonu keserek oder). remaining < 0 fazla odemedir; uydurulmaz, gosterilir.';
REVOKE ALL ON public.booking_payment_balances FROM PUBLIC;
REVOKE ALL ON public.booking_payment_balances FROM anon;
GRANT SELECT ON public.booking_payment_balances TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. Dogrulama
-- -----------------------------------------------------------------------------
DO $verify$
DECLARE
    v_imza TEXT;
    v_def TEXT;
    v_eksik BIGINT;
BEGIN
    FOREACH v_imza IN ARRAY ARRAY['public.compute_month_close_snapshot(uuid,integer,integer)',
                                  'public.get_executive_dashboard_snapshot(uuid,text,uuid)'] LOOP
        v_def := pg_get_functiondef(v_imza::regprocedure);
        IF strpos(v_def, 'discount - ota_commission /* K-05 */') = 0
           OR strpos(v_def, '+ v_ota +') > 0 THEN
            RAISE EXCEPTION 'PHASE129_REPORT_NOT_NET %', v_imza;
        END IF;
        -- phase92/109 vergi dusumu yamanin altinda korunmali (snapshot_tax_rule_tests).
        IF strpos(v_def, 'result,taxTotal') = 0 OR strpos(v_def, 'result,cleaningTax') = 0 THEN
            RAISE EXCEPTION 'PHASE129_TAX_PROJECTION_LOST %', v_imza;
        END IF;
        IF has_function_privilege('anon', v_imza, 'EXECUTE') THEN
            RAISE EXCEPTION 'PHASE129_ANON_FUNCTION_PRIVILEGE %', v_imza;
        END IF;
    END LOOP;
    IF strpos(pg_get_functiondef('public.compute_month_close_snapshot(uuid,integer,integer)'::regprocedure), '''schemaVersion'',6') = 0 THEN
        RAISE EXCEPTION 'PHASE129_SCHEMA_VERSION';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_booking_net_fields'
                    AND tgrelid = 'public.bookings'::regclass AND NOT tgisinternal) THEN
        RAISE EXCEPTION 'PHASE129_TRIGGER_MISSING';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname IN ('trg_set_updated_at', 'trg_booking_finance_consistency')
                AND tgrelid = 'public.bookings'::regclass AND tgenabled = 'D') THEN
        RAISE EXCEPTION 'PHASE129_TRIGGER_LEFT_DISABLED';
    END IF;
    SELECT count(*) INTO v_eksik FROM public.bookings
     WHERE net_booking_amount IS DISTINCT FROM round(gross_amount - discount - ota_commission, 2);
    IF v_eksik > 0 THEN
        RAISE EXCEPTION 'PHASE129_NET_BACKFILL_INCOMPLETE: % satir', v_eksik;
    END IF;
    IF EXISTS (SELECT 1 FROM public.bookings WHERE ota_commission > 0 AND amount_entry_mode IS DISTINCT FROM 'GROSS'
                AND (financial_details #>> '{input,entryMode}') IS NULL) THEN
        RAISE EXCEPTION 'PHASE129_GROSS_INFERENCE';
    END IF;
    IF strpos(pg_get_viewdef('public.booking_payment_balances'::regclass), 'ota_commission') = 0 THEN
        RAISE EXCEPTION 'PHASE129_BALANCE_VIEW_NOT_NET';
    END IF;
    IF has_table_privilege('anon', 'public.booking_payment_balances', 'SELECT')
       OR has_table_privilege('anon', 'public.bookings', 'SELECT')
       OR has_function_privilege('anon', 'public.fn_booking_channel_rate(uuid,text)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.fn_booking_channel_rate(uuid,text)', 'EXECUTE') THEN
        RAISE EXCEPTION 'PHASE129_PRIVILEGE_OPEN';
    END IF;
    RAISE NOTICE 'PHASE 129 OK — net rezervasyon geliri (K-05, phase127 duzeltmesi).';
END
$verify$;

INSERT INTO public.schema_migrations(version, name)
VALUES (129, 'phase129_net_booking_revenue_fix')
ON CONFLICT (version) DO NOTHING;

COMMIT;
