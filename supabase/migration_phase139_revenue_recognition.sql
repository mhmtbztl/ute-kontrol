-- =============================================================================
-- LEXBNB PHASE 139 — CIRO YONTEMI: GECE BAZINDA YA DA CIKIS TARIHINE GORE
-- =============================================================================
-- Kullanici (18.12.2026): "Bazi firmalar aylik olarak degil, faturalarin
-- kesildigi tarih, yani cikislari hesaba katmak istiyor. 31 Aralik giris,
-- 2 Ocak cikisli seylerde 2 Ocak hesaba katilip ocaga eklensin. Iki secenek
-- de olsun."
--
-- Kararlar (18.12.2026):
--   * Isletme ayaridir (tenant_settings 'revenue_recognition'), yalniz SAHIP
--     degistirir. Deger: {"method": "NIGHTLY" | "CHECKOUT", "from": null | "YYYY-MM-01"}.
--     Satir yoksa NIGHTLY (bugunku davranis, hicbir rakam degismez).
--   * CHECKOUT: rezervasyonun geliri (ciro, temizlik geliri, indirim, OTA ve
--     odeme komisyonu) cikis gununun ayina yazilir. "from" doluysa o aydan
--     ONCEKI geceler gece bazinda kalir (gecis ayinda cift sayim olmaz);
--     null = bastan itibaren.
--   * Doluluk ve RevPAR fiziksel olcudur: gece bazinda kalir. ADR = yonteme
--     gore oda geliri / yonteme gore gece.
--   * Kapali ay muhurludur: yontem degisikligi kapali bir ayin rakamini
--     degistirecekse REDDEDILIR (once ay yeniden acilir, sonra kapatilir).
--
-- Ne degisir:
--   1. public.fn_revenue_recognition_date(tenant, gece, cikis): gecenin
--      gelirinin yazildigi gun. Tek tanim; istemcide core/ledger_contract.js
--      recognizedShareInRange ayni kurali uygular.
--   2. tenant_settings 'revenue_recognition' dogrulama tetikleyicisi.
--   3. compute_month_close_snapshot: gelir satirlari tanima gunune gore
--      secilir; doluluk/RevPAR fiziksel gecelerden; schemaVersion 7.
--      phase109/129 gibi YERINDE yama (guncel govdede yalniz ilgili satirlar);
--      desen bulunmazsa PHASE139_REPORT_BODY_CHANGED ile durur.
--   4. guard_booking_closed_period: CHECKOUT yonteminde cikis gununun ayi da
--      kapaliysa kayit degismez (30 Ara-1 Oca: geceler Aralik'ta, gelir Ocak'ta).
--
-- get_executive_dashboard_snapshot BILEREK degismez: arayuz 21.11.2026'dan
-- beri onu cagirmiyor (CLAUDE.md "Ana sayfa sunucu anlik goruntusu tutmaz").
--
-- Siralama: once GOC, sonra kod. Goc yokken istemci ayari kaydetmeye calisirsa
-- dogrulama yoktur ve kapanis gece bazinda hesaplar; istemci yontem secimini
-- bu yuzden goc uygulanmadan acmaz (fn_revenue_recognition_date yoklamasi).
-- =============================================================================

BEGIN;

DO $pre$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = 129) THEN
        RAISE EXCEPTION 'PHASE139_REQUIRES_PHASE129';
    END IF;
END
$pre$;

-- -----------------------------------------------------------------------------
-- 1. Tanima gunu — tek tanim
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_revenue_recognition_date(
    p_tenant_id UUID,
    p_night     DATE,
    p_check_out DATE
)
RETURNS DATE
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
    SELECT CASE
             WHEN s.value ->> 'method' = 'CHECKOUT'
              AND (NULLIF(s.value ->> 'from', '') IS NULL OR p_night >= (s.value ->> 'from')::date)
             THEN p_check_out
             ELSE p_night
           END
      FROM (SELECT 1) AS bir
      LEFT JOIN public.tenant_settings s
        ON s.tenant_id = p_tenant_id AND s.key = 'revenue_recognition';
$fn$;

COMMENT ON FUNCTION public.fn_revenue_recognition_date(UUID, DATE, DATE) IS
    'phase139: gecenin gelirinin yazildigi gun. NIGHTLY (varsayilan) = gecenin kendisi; CHECKOUT = cikis gunu (from oncesi geceler haric).';

REVOKE ALL ON FUNCTION public.fn_revenue_recognition_date(UUID, DATE, DATE) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_revenue_recognition_date(UUID, DATE, DATE) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_revenue_recognition_date(UUID, DATE, DATE) TO authenticated, service_role;

-- Bir ayarin etkiledigi ilk gun: NIGHTLY hicbir ayi degistirmez (+infinity),
-- CHECKOUT from'dan itibaren (from yoksa -infinity, yani her ay).
CREATE OR REPLACE FUNCTION public.fn_revenue_recognition_effect_start(p_value JSONB)
RETURNS DATE
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $fn$
    SELECT CASE
             WHEN p_value IS NULL OR COALESCE(p_value ->> 'method', 'NIGHTLY') <> 'CHECKOUT' THEN 'infinity'::date
             WHEN NULLIF(p_value ->> 'from', '') IS NULL THEN '-infinity'::date
             ELSE (p_value ->> 'from')::date
           END;
$fn$;

REVOKE ALL ON FUNCTION public.fn_revenue_recognition_effect_start(JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_revenue_recognition_effect_start(JSONB) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_revenue_recognition_effect_start(JSONB) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Ayar dogrulamasi: bicim, yalniz sahip, kapali ay muhru
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_revenue_recognition_setting()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_tenant  UUID := CASE WHEN TG_OP = 'DELETE' THEN OLD.tenant_id ELSE NEW.tenant_id END;
    v_old     JSONB := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.value END;
    v_new     JSONB := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE NEW.value END;
    v_baslangic DATE;
    v_aylar   TEXT;
BEGIN
    IF (CASE WHEN TG_OP = 'DELETE' THEN OLD.key ELSE NEW.key END) <> 'revenue_recognition'
       AND (TG_OP <> 'UPDATE' OR OLD.key <> 'revenue_recognition') THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
    END IF;

    -- Sifirlama, isletme silme ve yedekten geri yukleme (service_role) muaf.
    IF public.fn_tenant_reset_in_progress()
       OR public.fn_tenant_is_being_deleted(v_tenant)
       OR COALESCE(auth.role(), '') = 'service_role' THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' AND OLD.key <> NEW.key THEN
        RAISE EXCEPTION 'REVENUE_RECOGNITION_KEY_IMMUTABLE' USING ERRCODE = '22023';
    END IF;

    IF v_new IS NOT NULL THEN
        IF jsonb_typeof(v_new) <> 'object'
           OR COALESCE(v_new ->> 'method', '') NOT IN ('NIGHTLY', 'CHECKOUT')
           OR (SELECT count(*) FROM jsonb_object_keys(v_new) k WHERE k NOT IN ('method', 'from')) > 0 THEN
            RAISE EXCEPTION 'REVENUE_RECOGNITION_INVALID: method NIGHTLY ya da CHECKOUT olmali.' USING ERRCODE = '22023';
        END IF;
        IF NULLIF(v_new ->> 'from', '') IS NOT NULL
           AND (v_new ->> 'from' !~ '^\d{4}-\d{2}-01$') THEN
            RAISE EXCEPTION 'REVENUE_RECOGNITION_INVALID: from bir ayin ilk gunu (YYYY-MM-01) olmali.' USING ERRCODE = '22023';
        END IF;
        PERFORM NULLIF(v_new ->> 'from', '')::date; -- 2026-13-01 gibi gecersiz tarih burada durur
    END IF;

    IF public.get_tenant_role(v_tenant) IS DISTINCT FROM 'owner' THEN
        RAISE EXCEPTION 'UNAUTHORIZED: Ciro yontemini yalniz isletme sahibi degistirebilir.' USING ERRCODE = '42501';
    END IF;

    -- Kapali ay muhru: eski ve yeni ayarin etkiledigi ilk gunden sonraki
    -- (o gun dahil) kapali her ayin rakami degisir.
    IF public.fn_revenue_recognition_effect_start(v_old) IS DISTINCT FROM public.fn_revenue_recognition_effect_start(v_new)
       OR COALESCE(v_old ->> 'method', 'NIGHTLY') IS DISTINCT FROM COALESCE(v_new ->> 'method', 'NIGHTLY') THEN
        v_baslangic := LEAST(public.fn_revenue_recognition_effect_start(v_old), public.fn_revenue_recognition_effect_start(v_new));
        SELECT string_agg(to_char(make_date(c.year, c.month, 1), 'YYYY-MM'), ', ' ORDER BY c.year, c.month)
          INTO v_aylar
          FROM public.monthly_financial_closes c
         WHERE c.tenant_id = v_tenant AND c.status = 'CLOSED'
           AND make_date(c.year, c.month, 1) >= v_baslangic;
        IF v_aylar IS NOT NULL THEN
            RAISE EXCEPTION 'REVENUE_RECOGNITION_CLOSED_PERIOD: Kapali aylarin rakami degisirdi: %', v_aylar
                USING ERRCODE = '42501';
        END IF;
    END IF;

    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_revenue_recognition_setting() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_revenue_recognition_setting() FROM anon;

DROP TRIGGER IF EXISTS trg_guard_revenue_recognition ON public.tenant_settings;
CREATE TRIGGER trg_guard_revenue_recognition
    BEFORE INSERT OR UPDATE OR DELETE ON public.tenant_settings
    FOR EACH ROW EXECUTE FUNCTION public.guard_revenue_recognition_setting();

-- -----------------------------------------------------------------------------
-- 3. Ay kapanisi: gelir tanima gunune gore, doluluk/RevPAR fiziksel
-- -----------------------------------------------------------------------------
DO $reports$
DECLARE
    v_imza  TEXT := 'public.compute_month_close_snapshot(uuid,integer,integer)';
    v_govde TEXT;
    v_eski  TEXT;
    v_yeni  TEXT;
    v_ciftler TEXT[][];
    i INT;
BEGIN
    v_govde := pg_get_functiondef(v_imza::regprocedure);
    IF strpos(v_govde, 'phase139') = 0 THEN
        v_ciftler := ARRAY[
            ARRAY['v_other_income NUMERIC := 0; v_capital_in NUMERIC := 0;',
                  'v_other_income NUMERIC := 0; v_capital_in NUMERIC := 0; v_occ_nights BIGINT := 0; v_occ_room NUMERIC := 0; /* phase139 */'],
            -- Gelir satirlari: gecenin tanima gunu bu ayda mi. On suzgec (cikis >= ay basi,
            -- gece <= ay sonu) tanima gunu gece ile cikis arasinda oldugu icin sonucu degistirmez.
            ARRAY['AND g.night::date BETWEEN v_start AND v_end',
                  'AND b.check_out >= v_start AND g.night::date <= v_end AND public.fn_revenue_recognition_date(p_tenant_id, g.night::date, b.check_out) BETWEEN v_start AND v_end /* phase139 */'],
            -- Fiziksel geceler ve o gecelerin oda geliri (doluluk, RevPAR). Oda geliri ifadesi
            -- phase109 (vergi) + phase129 (K-05) ile ayni.
            ARRAY['v_available := GREATEST(0, v_available - v_downtime);',
                  'v_available := GREATEST(0, v_available - v_downtime); SELECT COUNT(*), COALESCE(SUM(((b.gross_amount - COALESCE((b.financial_details #>> ''{result,taxTotal}'')::numeric,0)) - (b.cleaning_fee - COALESCE((b.financial_details #>> ''{result,cleaningTax}'')::numeric,0)) - b.discount - b.ota_commission) / (b.check_out - b.check_in)::numeric),0) INTO v_occ_nights, v_occ_room FROM public.bookings b CROSS JOIN LATERAL generate_series(b.check_in, b.check_out - 1, interval ''1 day'') g(night) WHERE b.tenant_id = p_tenant_id AND b.status <> ''CANCELLED'' AND g.night::date BETWEEN v_start AND v_end; /* phase139 fiziksel */'],
            ARRAY['''bookingCount'',v_bookings,''soldNights'',v_sold,',
                  '''bookingCount'',v_bookings,''soldNights'',v_occ_nights,''recognizedNights'',v_sold,''revenueMethod'',COALESCE((SELECT s.value ->> ''method'' FROM public.tenant_settings s WHERE s.tenant_id = p_tenant_id AND s.key = ''revenue_recognition''),''NIGHTLY''),'],
            ARRAY['''occupancy'',CASE WHEN v_available > 0 THEN round(v_sold::numeric/v_available*100,2) ELSE NULL END',
                  '''occupancy'',CASE WHEN v_available > 0 THEN round(v_occ_nights::numeric/v_available*100,2) ELSE NULL END'],
            ARRAY['''revpar'',CASE WHEN v_available > 0 THEN round(v_room/v_available,2) ELSE NULL END',
                  '''revpar'',CASE WHEN v_available > 0 THEN round(v_occ_room/v_available,2) ELSE NULL END'],
            ARRAY['''schemaVersion'',6', '''schemaVersion'',7']
        ];
        FOR i IN 1 .. array_length(v_ciftler, 1) LOOP
            v_eski := v_ciftler[i][1];
            v_yeni := v_ciftler[i][2];
            IF (length(v_govde) - length(replace(v_govde, v_eski, ''))) / length(v_eski) <> 1 THEN
                RAISE EXCEPTION 'PHASE139_REPORT_BODY_CHANGED: %', v_eski;
            END IF;
            v_govde := replace(v_govde, v_eski, v_yeni);
        END LOOP;
        EXECUTE v_govde;
    END IF;
END
$reports$;

-- -----------------------------------------------------------------------------
-- 4. Kapali ay korumasi: CHECKOUT yonteminde cikis gunu de korunur
-- -----------------------------------------------------------------------------
-- Rezervasyonun raporlara girdigi son gun: NIGHTLY'de son gece, CHECKOUT'ta
-- cikis gunu (from'dan bagimsiz: korumada fazlasi zararsiz, eksigi muhru deler).
CREATE OR REPLACE FUNCTION public.fn_booking_report_last_day(p_tenant_id UUID, p_check_out DATE)
RETURNS DATE
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
    SELECT CASE WHEN EXISTS (
               SELECT 1 FROM public.tenant_settings s
                WHERE s.tenant_id = p_tenant_id AND s.key = 'revenue_recognition'
                  AND s.value ->> 'method' = 'CHECKOUT')
           THEN p_check_out ELSE p_check_out - 1 END;
$fn$;

REVOKE ALL ON FUNCTION public.fn_booking_report_last_day(UUID, DATE) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_booking_report_last_day(UUID, DATE) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_booking_report_last_day(UUID, DATE) TO authenticated, service_role;

DO $guard$
DECLARE
    v_imza  TEXT := 'public.guard_booking_closed_period()';
    v_govde TEXT;
    v_eski  TEXT;
    v_ciftler TEXT[][];
    i INT;
BEGIN
    v_govde := pg_get_functiondef(v_imza::regprocedure);
    IF strpos(v_govde, 'fn_booking_report_last_day') = 0 THEN
        v_ciftler := ARRAY[
            ARRAY['fn_range_touches_closed_period(OLD.tenant_id, OLD.check_in, OLD.check_out - 1)',
                  'fn_range_touches_closed_period(OLD.tenant_id, OLD.check_in, public.fn_booking_report_last_day(OLD.tenant_id, OLD.check_out))'],
            ARRAY['fn_range_touches_closed_period(NEW.tenant_id, NEW.check_in, NEW.check_out - 1)',
                  'fn_range_touches_closed_period(NEW.tenant_id, NEW.check_in, public.fn_booking_report_last_day(NEW.tenant_id, NEW.check_out))']
        ];
        FOR i IN 1 .. array_length(v_ciftler, 1) LOOP
            v_eski := v_ciftler[i][1];
            IF (length(v_govde) - length(replace(v_govde, v_eski, ''))) / length(v_eski) <> 1 THEN
                RAISE EXCEPTION 'PHASE139_GUARD_BODY_CHANGED: %', v_eski;
            END IF;
            v_govde := replace(v_govde, v_eski, v_ciftler[i][2]);
        END LOOP;
        EXECUTE v_govde;
    END IF;
END
$guard$;

-- -----------------------------------------------------------------------------
-- 5. Dogrulama
-- -----------------------------------------------------------------------------
DO $verify$
DECLARE
    v_def TEXT;
    v_fn  TEXT;
BEGIN
    v_def := pg_get_functiondef('public.compute_month_close_snapshot(uuid,integer,integer)'::regprocedure);
    IF strpos(v_def, 'fn_revenue_recognition_date(p_tenant_id, g.night::date, b.check_out)') = 0
       OR strpos(v_def, '''schemaVersion'',7') = 0
       OR strpos(v_def, 'round(v_occ_nights::numeric/v_available*100,2)') = 0
       OR strpos(v_def, 'round(v_occ_room/v_available,2)') = 0 THEN
        RAISE EXCEPTION 'PHASE139_SNAPSHOT_NOT_PATCHED';
    END IF;
    -- Onceki yamalar korunmali.
    IF strpos(v_def, 'discount - ota_commission /* K-05 */') = 0
       OR strpos(v_def, 'result,taxTotal') = 0 OR strpos(v_def, 'result,cleaningTax') = 0 THEN
        RAISE EXCEPTION 'PHASE139_PREVIOUS_PATCH_LOST';
    END IF;
    v_def := pg_get_functiondef('public.guard_booking_closed_period()'::regprocedure);
    IF (length(v_def) - length(replace(v_def, 'fn_booking_report_last_day', ''))) / length('fn_booking_report_last_day') <> 2 THEN
        RAISE EXCEPTION 'PHASE139_GUARD_NOT_PATCHED';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_guard_revenue_recognition'
                    AND tgrelid = 'public.tenant_settings'::regclass AND NOT tgisinternal) THEN
        RAISE EXCEPTION 'PHASE139_SETTING_TRIGGER_MISSING';
    END IF;
    FOREACH v_fn IN ARRAY ARRAY['public.fn_revenue_recognition_date(uuid,date,date)',
                                'public.fn_revenue_recognition_effect_start(jsonb)',
                                'public.fn_booking_report_last_day(uuid,date)',
                                'public.compute_month_close_snapshot(uuid,integer,integer)'] LOOP
        IF has_function_privilege('anon', v_fn, 'EXECUTE') THEN
            RAISE EXCEPTION 'PHASE139_ANON_FUNCTION_PRIVILEGE %', v_fn;
        END IF;
    END LOOP;
    -- Kural: ayar yokken (bugunku butun isletmeler) tanima gunu gecenin kendisidir.
    IF public.fn_revenue_recognition_date('00000000-0000-0000-0000-000000000000'::uuid, DATE '2026-12-31', DATE '2027-01-02') <> DATE '2026-12-31' THEN
        RAISE EXCEPTION 'PHASE139_DEFAULT_NOT_NIGHTLY';
    END IF;
    RAISE NOTICE 'PHASE 139 OK — ciro yontemi (gece bazinda / cikis tarihine gore).';
END
$verify$;

INSERT INTO public.schema_migrations(version, name)
VALUES (139, 'phase139_revenue_recognition')
ON CONFLICT (version) DO NOTHING;

COMMIT;
