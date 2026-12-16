-- =============================================================================
-- LEXBNB PHASE 135 — DOVIZLI TAHSILAT "HEP YA DA HIC" KISITININ DUZELTMESI
-- =============================================================================
-- phase133 booking_payments_fx_all_or_none kisitini su sekilde yazdi:
--   (currency IS NULL AND original_amount IS NULL AND fx_rate IS NULL)
--   OR (currency IS NOT NULL AND original_amount > 0 AND fx_rate > 0)
-- fx_rate NULL iken "fx_rate > 0" NULL olur; FALSE OR NULL = NULL ve CHECK
-- NULL'u GECER sayar. Kuru eksik dovizli odeme (EUR, 30, kur yok) kabul
-- ediliyordu. phase133_booking_fx_live_tests 7. iddiasi test projesinde yakaladi.
-- (CLAUDE.md 7: NULL uc degerli mantik bir koruma degildir.)
--
-- Duzeltme: dovizli dalda iki alan acikca IS NOT NULL. phase133 degistirilmedi
-- (test projesine uygulandi; goc degismezdir), bu goc kisiti yeniden kurar.
-- Var olan satir kurali ihlal ediyorsa goc durur (veri sessizce degistirilmez).
-- =============================================================================

BEGIN;

DO $pre$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = 133) THEN
        RAISE EXCEPTION 'PHASE135_REQUIRES_PHASE133';
    END IF;
    IF EXISTS (SELECT 1 FROM public.booking_payments
                WHERE currency IS NOT NULL AND (original_amount IS NULL OR fx_rate IS NULL)) THEN
        RAISE EXCEPTION 'PHASE135_INCOMPLETE_FX_ROWS: kuru ya da doviz tutari eksik odeme var; once duzeltin.';
    END IF;
END
$pre$;

ALTER TABLE public.booking_payments
    DROP CONSTRAINT booking_payments_fx_all_or_none;

ALTER TABLE public.booking_payments
    ADD CONSTRAINT booking_payments_fx_all_or_none
        CHECK ((currency IS NULL AND original_amount IS NULL AND fx_rate IS NULL)
            OR (currency IS NOT NULL
                AND original_amount IS NOT NULL AND original_amount > 0
                AND fx_rate IS NOT NULL AND fx_rate > 0));

-- -----------------------------------------------------------------------------
-- Dogrulama
-- -----------------------------------------------------------------------------
DO $verify$
DECLARE
    v_def TEXT;
BEGIN
    SELECT pg_get_constraintdef(oid) INTO v_def FROM pg_constraint
     WHERE conname = 'booking_payments_fx_all_or_none' AND conrelid = 'public.booking_payments'::regclass;
    IF v_def IS NULL THEN
        RAISE EXCEPTION 'PHASE135_CONSTRAINT_MISSING';
    END IF;
    IF strpos(v_def, 'fx_rate IS NOT NULL') = 0 OR strpos(v_def, 'original_amount IS NOT NULL') = 0 THEN
        RAISE EXCEPTION 'PHASE135_CONSTRAINT_NOT_FIXED: %', v_def;
    END IF;
    RAISE NOTICE 'PHASE 135 OK — dovizli odemede kur ve doviz tutari zorunlu.';
END
$verify$;

INSERT INTO public.schema_migrations(version, name)
VALUES (135, 'phase135_booking_fx_all_or_none_fix')
ON CONFLICT (version) DO NOTHING;

COMMIT;
