-- =============================================================================
-- LEXBNB PHASE 131 — SADE REZERVASYON GIRISI, ILK TAHSILAT, FATURA DURUMU
-- =============================================================================
-- Kullanici istegi (15.12.2026): "rezervasyon girisini sadelestir, tahsilati
-- kolaylastir, fatura durumunu rezervasyon bazinda takip et".
--
-- 1. KISI SAYISI ISTEGE BAGLI. Rezervasyon alinirken kac kisi gelecegi cogu
--    zaman bilinmez. bookings.pax NULL olabilir ve varsayilani kalkar: sistem
--    1 kisi ya da mulk kapasitesi UYDURMAZ (3.6). Bilinen sayilar korunur
--    (mevcut satirlara dokunulmaz). create/update_booking_atomic zaten
--    "p_pax < 1 OR p_pax > 100" denetler; NULL bu denetimden gecer, govdeler
--    degismedi. Talepten donusum "COALESCE(p_pax, v_lead.pax, 2)" ile 2 kisi
--    uyduruyordu: veritabanindaki govdede yalniz bu ifade degisir (phase109
--    deseni; bulunamazsa goc durur). guest_count/adults esitlemesi pax NULL
--    iken de calisir (eskiden varsayilan 2 kaliyordu).
--
-- 2. REZERVASYON + ILK TAHSILAT TEK ISLEMDE: save_booking_finance_with_payment.
--    Rezervasyon save_booking_finance ile (ayni yetki, ayni finans kurallari)
--    yazilir, ayni islemde booking_payments satiri acilir. Odeme kimligi
--    istemcide uretilir ve tekrar denemenin anahtaridir: ayni kimlikle ikinci
--    cagri (cift tiklama, ag hatasindan sonra yeniden deneme) yeni rezervasyon
--    ya da ikinci tahsilat ACMAZ, ilk rezervasyonu dondurur. Es zamanli iki
--    cagri danisma kilidinde (pg_advisory_xact_lock) sira bekler.
--    Odeme nakit hareketidir, ciroyu degistirmez (phase57).
--
-- 3. FATURA DURUMU: booking_invoice_status (rezervasyon basina en fazla bir
--    satir). Satir yok = "Belirtilmedi". NOT_ISSUED = Kesilmedi, ISSUED =
--    Kesildi (tarih ve numara istege bagli). Tahsilattan BAGIMSIZDIR: odeme
--    tamamlaninca durum degismez, "Kesildi" odeme kaydi olusturmaz, ciroya ve
--    kalan tahsilata girmez. Takip alanidir; vergi faturasinin kendisi degildir.
--    bookings'e sutun eklenmedi (3.4 dagitim sirasi tuzagi). Rezervasyon
--    silinince ya da isletme sifirlaninca cascade ile gider. Okuma
--    can_read_sales, yazma can_write_sales (rezervasyonu giren rol).
--
-- Dagitim sirasi: istemci goc yokken kisi sayisi bos kayitta "goc
-- uygulanmadi" der, tahsilati iki adimda (rezervasyon, sonra ayni kimlikle
-- odeme) yazar ve fatura durumunu "kaydedilemedi" diye soyler. Hicbiri
-- rezervasyon kaydini kirmaz.
-- =============================================================================

BEGIN;

DO $pre$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = 107) THEN
        RAISE EXCEPTION 'PHASE131_REQUIRES_PHASE107';
    END IF;
    IF to_regprocedure('public.save_booking_finance(jsonb,jsonb,uuid)') IS NULL THEN
        RAISE EXCEPTION 'PHASE131_REQUIRES_PHASE92';
    END IF;
END
$pre$;

-- -----------------------------------------------------------------------------
-- 1. Kisi sayisi istege bagli
-- -----------------------------------------------------------------------------
ALTER TABLE public.bookings ALTER COLUMN pax DROP NOT NULL;
ALTER TABLE public.bookings ALTER COLUMN pax DROP DEFAULT;

CREATE OR REPLACE FUNCTION public.fn_sync_booking_guest_count()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' OR NEW.pax IS DISTINCT FROM OLD.pax THEN
        NEW.guest_count := NEW.pax;
        NEW.adults := CASE WHEN NEW.pax IS NULL THEN NULL
                           ELSE GREATEST(NEW.pax - COALESCE(NEW.children, 0), 1) END;
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.fn_sync_booking_guest_count() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_sync_booking_guest_count() FROM anon;

DO $lead$
DECLARE
    v_imza  TEXT := 'public.convert_lead_to_booking_atomic(uuid,uuid,uuid,text,date,date,integer,numeric,numeric,numeric,numeric,text)';
    v_govde TEXT;
    v_eski  TEXT := 'v_pax := COALESCE(p_pax, v_lead.pax, 2);';
    v_yeni  TEXT := 'v_pax := COALESCE(p_pax, v_lead.pax); -- phase131: bilinmeyen kisi sayisi uydurulmaz';
BEGIN
    v_govde := pg_get_functiondef(v_imza::regprocedure);
    IF strpos(v_govde, v_yeni) > 0 THEN
        RETURN;  -- daha once uygulanmis
    END IF;
    IF (length(v_govde) - length(replace(v_govde, v_eski, ''))) / length(v_eski) <> 1 THEN
        RAISE EXCEPTION 'PHASE131_LEAD_BODY_CHANGED';
    END IF;
    EXECUTE replace(v_govde, v_eski, v_yeni);
END
$lead$;

-- -----------------------------------------------------------------------------
-- 2. Rezervasyon + ilk tahsilat tek islemde, tekrar denemeye dayanikli
-- -----------------------------------------------------------------------------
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

    INSERT INTO public.booking_payments(id, tenant_id, booking_id, paid_on, amount, kind, method, note)
    VALUES (v_pid, v_tid, v_bid, v_tarih, v_tutar, v_tur,
            NULLIF(p_payment->>'method', ''), NULLIF(btrim(COALESCE(p_payment->>'note', '')), ''));

    RETURN v_saved;
END;
$$;
REVOKE ALL ON FUNCTION public.save_booking_finance_with_payment(JSONB, JSONB, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_booking_finance_with_payment(JSONB, JSONB, JSONB) FROM anon;
GRANT EXECUTE ON FUNCTION public.save_booking_finance_with_payment(JSONB, JSONB, JSONB) TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. Fatura durumu
-- -----------------------------------------------------------------------------
CREATE TABLE public.booking_invoice_status (
    booking_id      UUID PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
    tenant_id       UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    status          TEXT NOT NULL CHECK (status IN ('NOT_ISSUED', 'ISSUED')),
    invoice_date    DATE,
    invoice_number  TEXT CHECK (invoice_number IS NULL OR (invoice_number = btrim(invoice_number) AND char_length(invoice_number) BETWEEN 1 AND 60)),
    updated_by      UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT booking_invoice_status_issued_fields CHECK (
        status = 'ISSUED' OR (invoice_date IS NULL AND invoice_number IS NULL)
    )
);
CREATE INDEX booking_invoice_status_tenant_idx ON public.booking_invoice_status(tenant_id, status);

COMMENT ON TABLE public.booking_invoice_status IS
    'Rezervasyonun fatura takibi. Satir yok = Belirtilmedi. Tahsilattan ve cirodan bagimsizdir.';

CREATE OR REPLACE FUNCTION public.guard_booking_invoice_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.bookings b WHERE b.id = NEW.booking_id AND b.tenant_id = NEW.tenant_id) THEN
        RAISE EXCEPTION 'CROSS_TENANT_BOOKING: Rezervasyon bu isletmeye ait degil.' USING ERRCODE = '42501';
    END IF;
    IF auth.uid() IS NOT NULL THEN
        NEW.updated_by := auth.uid();
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_booking_invoice_status() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_booking_invoice_status() FROM anon;

CREATE TRIGGER booking_invoice_status_guard
    BEFORE INSERT OR UPDATE ON public.booking_invoice_status
    FOR EACH ROW EXECUTE FUNCTION public.guard_booking_invoice_status();

DROP TRIGGER IF EXISTS trg_tenant_id_immutable ON public.booking_invoice_status;
CREATE TRIGGER trg_tenant_id_immutable
    BEFORE UPDATE OF tenant_id ON public.booking_invoice_status
    FOR EACH ROW EXECUTE FUNCTION public.guard_tenant_id_immutable();

CREATE TRIGGER trg_set_updated_at
    BEFORE UPDATE ON public.booking_invoice_status
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.booking_invoice_status ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.booking_invoice_status FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.booking_invoice_status TO authenticated;

CREATE POLICY booking_invoice_status_select ON public.booking_invoice_status FOR SELECT TO authenticated
    USING (public.can_read_sales(tenant_id));
CREATE POLICY booking_invoice_status_insert ON public.booking_invoice_status FOR INSERT TO authenticated
    WITH CHECK (public.can_write_sales(tenant_id));
CREATE POLICY booking_invoice_status_update ON public.booking_invoice_status FOR UPDATE TO authenticated
    USING (public.can_write_sales(tenant_id)) WITH CHECK (public.can_write_sales(tenant_id));
CREATE POLICY booking_invoice_status_delete ON public.booking_invoice_status FOR DELETE TO authenticated
    USING (public.can_write_sales(tenant_id));

-- -----------------------------------------------------------------------------
-- Dogrulama
-- -----------------------------------------------------------------------------
DO $verify$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'pax'
                  AND (is_nullable <> 'YES' OR column_default IS NOT NULL)) THEN
        RAISE EXCEPTION 'PHASE131_PAX_STILL_REQUIRED';
    END IF;
    IF strpos(pg_get_functiondef('public.convert_lead_to_booking_atomic(uuid,uuid,uuid,text,date,date,integer,numeric,numeric,numeric,numeric,text)'::regprocedure),
              'COALESCE(p_pax, v_lead.pax, 2)') > 0 THEN
        RAISE EXCEPTION 'PHASE131_LEAD_PAX_DEFAULT_REMAINS';
    END IF;
    IF has_function_privilege('anon', 'public.save_booking_finance_with_payment(jsonb,jsonb,jsonb)', 'EXECUTE') THEN
        RAISE EXCEPTION 'PHASE131_ANON_CAN_EXECUTE';
    END IF;
    IF has_table_privilege('anon', 'public.booking_invoice_status', 'SELECT') THEN
        RAISE EXCEPTION 'PHASE131_ANON_CAN_SELECT';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.booking_invoice_status'::regclass AND relrowsecurity) THEN
        RAISE EXCEPTION 'PHASE131_RLS_OFF';
    END IF;
    RAISE NOTICE 'PHASE 131 OK — kisi sayisi istege bagli, ilk tahsilat tek islemde, fatura durumu.';
END
$verify$;

INSERT INTO public.schema_migrations(version, name)
VALUES (131, 'phase131_booking_entry_collection_invoice')
ON CONFLICT (version) DO NOTHING;

COMMIT;
