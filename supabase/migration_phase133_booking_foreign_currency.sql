-- =============================================================================
-- LEXBNB PHASE 133 — DOVIZLI REZERVASYON TAHSILATI (ASAMA 1)
-- =============================================================================
-- Kullanici istegi (16.12.2026): "bazi rezervasyonlar euro ve dolar kurundan
-- giris oluyor".
--
-- Defter TL KALIR. Rezervasyonun TL tutarlari (gross_amount, ota_commission,
-- discount, cleaning_fee ...) bugunku gibi TL'dir; ciro, kar, hedef, ay kapanisi
-- ve Analiz degismez. Dovizli rezervasyonun para birimi, kuru, kur tarihi ve
-- doviz cinsinden girilen rakamlari bookings.financial_details.input.fx icinde
-- durur (phase92 girdisi); bookings'e SUTUN EKLENMEDI (3.4 dagitim sirasi
-- tuzagi) ve save_booking_finance degismedi.
--
-- Bu goc yalniz TAHSILATI dovize acar: booking_payments'a uc istege bagli alan.
--   currency        EUR / USD / GBP (NULL = TL odeme, eski davranis)
--   original_amount odemenin doviz tutari
--   fx_rate         odemenin kuru (1 birim doviz = kac TL)
-- amount yine TL'dir ve = round(original_amount * fx_rate, 2) olmak zorundadir:
-- nakit hareketi TL defterde dogru kalir, rezervasyonun kalani istemcide doviz
-- uzerinden hesaplanir (kur oynadi diye misafir sahte borclu gorunmez). Odeme
-- kuru ile rezervasyon kuru arasindaki fark "kur farki"dir; ciroya girmez.
--
-- save_booking_finance_with_payment (phase131) ayni govdeyle yeniden tanimlanir;
-- yalniz INSERT uc alani da yazar. Imza degismedi.
--
-- Dagitim sirasi: goc yokken istemci dovizli odemeyi "phase133 uygulanmadi" diye
-- reddeder; TL rezervasyon ve TL odeme aynen calisir.
-- =============================================================================

BEGIN;

DO $pre$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = 131) THEN
        RAISE EXCEPTION 'PHASE133_REQUIRES_PHASE131';
    END IF;
END
$pre$;

ALTER TABLE public.booking_payments
    ADD COLUMN currency        CHAR(3),
    ADD COLUMN original_amount NUMERIC(12,2),
    ADD COLUMN fx_rate         NUMERIC(14,6);

ALTER TABLE public.booking_payments
    ADD CONSTRAINT booking_payments_currency_known
        CHECK (currency IS NULL OR currency IN ('EUR', 'USD', 'GBP')),
    ADD CONSTRAINT booking_payments_fx_all_or_none
        CHECK ((currency IS NULL AND original_amount IS NULL AND fx_rate IS NULL)
            OR (currency IS NOT NULL AND original_amount > 0 AND fx_rate > 0)),
    ADD CONSTRAINT booking_payments_fx_amount_matches
        CHECK (currency IS NULL OR amount = round(original_amount * fx_rate, 2));

COMMENT ON COLUMN public.booking_payments.currency IS 'Dovizli odeme: EUR/USD/GBP. NULL = TL odeme.';
COMMENT ON COLUMN public.booking_payments.original_amount IS 'Odemenin doviz tutari. amount = round(original_amount * fx_rate, 2) TL.';
COMMENT ON COLUMN public.booking_payments.fx_rate IS 'Odemenin kuru: 1 birim doviz kac TL.';

CREATE OR REPLACE FUNCTION public.save_booking_finance_with_payment(p_booking JSONB, p_input JSONB, p_payment JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_tid     UUID := (p_booking->>'tenant_id')::uuid;
    v_pid     UUID;
    v_mevcut  UUID;
    v_saved   JSONB;
    v_bid     UUID;
    v_tutar   NUMERIC;
    v_tarih   DATE;
    v_tur     TEXT := p_payment->>'kind';
BEGIN
    -- Yetki kayit aramadan once (CLAUDE.md 7).
    IF auth.uid() IS NULL OR NOT public.can_write_sales(v_tid) THEN
        RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '42501';
    END IF;
    IF p_payment IS NULL OR NULLIF(p_payment->>'id', '') IS NULL THEN
        RAISE EXCEPTION 'PAYMENT_ID_REQUIRED' USING ERRCODE = '22023';
    END IF;
    v_pid := (p_payment->>'id')::uuid;
    v_tutar := (p_payment->>'amount')::numeric;
    v_tarih := (p_payment->>'paid_on')::date;
    IF v_tutar IS NULL OR v_tutar <= 0 OR v_tarih IS NULL
       OR v_tur IS NULL OR v_tur NOT IN ('DEPOSIT', 'INTERIM', 'BALANCE') THEN
        RAISE EXCEPTION 'PAYMENT_INVALID: Tutar, tarih ve odeme turu gerekli.' USING ERRCODE = '22023';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended('lexbnb.booking_payment:' || v_pid::text, 0));
    SELECT booking_id INTO v_mevcut FROM public.booking_payments WHERE id = v_pid AND tenant_id = v_tid;
    IF v_mevcut IS NOT NULL THEN
        -- Ayni istek ikinci kez geldi: ilk rezervasyon doner, hicbir sey yazilmaz.
        SELECT to_jsonb(b) INTO v_saved FROM public.bookings b WHERE b.id = v_mevcut AND b.tenant_id = v_tid;
        RETURN v_saved;
    END IF;

    v_saved := public.save_booking_finance(p_booking, p_input, NULL);
    v_bid := (v_saved->>'id')::uuid;

    -- Doviz alanlari tablo kisitlariyla denetlenir (hepsi ya da hicbiri; amount = doviz x kur).
    INSERT INTO public.booking_payments(id, tenant_id, booking_id, paid_on, amount, kind, method, note,
                                        currency, original_amount, fx_rate)
    VALUES (v_pid, v_tid, v_bid, v_tarih, v_tutar, v_tur,
            NULLIF(p_payment->>'method', ''), NULLIF(btrim(COALESCE(p_payment->>'note', '')), ''),
            NULLIF(p_payment->>'currency', ''),
            NULLIF(p_payment->>'original_amount', '')::numeric,
            NULLIF(p_payment->>'fx_rate', '')::numeric);

    RETURN v_saved;
END;
$$;
REVOKE ALL ON FUNCTION public.save_booking_finance_with_payment(JSONB, JSONB, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_booking_finance_with_payment(JSONB, JSONB, JSONB) FROM anon;
GRANT EXECUTE ON FUNCTION public.save_booking_finance_with_payment(JSONB, JSONB, JSONB) TO authenticated;

-- -----------------------------------------------------------------------------
-- Dogrulama
-- -----------------------------------------------------------------------------
DO $verify$
BEGIN
    IF (SELECT count(*) FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'booking_payments'
           AND column_name IN ('currency', 'original_amount', 'fx_rate') AND is_nullable = 'YES') <> 3 THEN
        RAISE EXCEPTION 'PHASE133_COLUMNS_MISSING';
    END IF;
    IF strpos(pg_get_functiondef('public.save_booking_finance_with_payment(jsonb,jsonb,jsonb)'::regprocedure), 'original_amount') = 0 THEN
        RAISE EXCEPTION 'PHASE133_RPC_NOT_UPDATED';
    END IF;
    IF has_function_privilege('anon', 'public.save_booking_finance_with_payment(jsonb,jsonb,jsonb)', 'EXECUTE') THEN
        RAISE EXCEPTION 'PHASE133_ANON_CAN_EXECUTE';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'booking_payments_fx_amount_matches') THEN
        RAISE EXCEPTION 'PHASE133_CONSTRAINT_MISSING';
    END IF;
    RAISE NOTICE 'PHASE 133 OK — dovizli tahsilat alanlari ve tek islemli ilk tahsilat.';
END
$verify$;

INSERT INTO public.schema_migrations(version, name)
VALUES (133, 'phase133_booking_foreign_currency')
ON CONFLICT (version) DO NOTHING;

COMMIT;
