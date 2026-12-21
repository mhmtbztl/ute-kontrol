-- Lexbnb phase141 — takvimden aktarilan tahsilatlar geri alinabilir (kullanici, 21.12.2026).
--
-- Takvimden aktarim (.ics) notta "alindi" yazan tutari rezervasyonla birlikte
-- booking_payments'a yazar (kullanici karari: odeme tarihi giris gunu, yontem
-- yazmiyorsa NULL = "Yontem belirtilmedi"; "girişte alinacak" odeme yazilmaz,
-- kalan borc gorunur). Ama phase57'nin guard_booking_delete_with_payments
-- tetikleyicisi odemesi olan rezervasyonun silinmesini reddeder: o tahsilati
-- tasiyan bir aktarim geri alinamazdi.
--
-- Bu goc:
--   * finance_import_batch_rows'a booking_payment_id (FK, ON DELETE CASCADE).
--     Hedef kurali "tam olarak biri dolu" olur.
--   * undo_finance_import aktarimin yazdigi odemeleri de geri alir:
--       - kapanmis doneme (paid_on) dusen bagli odeme varsa HIC baslamaz;
--       - rezervasyon ancak tum odemeleri bu aktarimin yazdigi ve sonradan
--         degistirilmemis odemelerse silinir; kullanicinin sonradan ekledigi
--         ya da duzenledigi odeme varsa rezervasyon ve odemeleri ATLANIR
--         (kullanicinin emegi, phase37 kurali);
--       - once odeme, sonra rezervasyon silinir (ayri ifadeler: silme
--         tetikleyicisi odemeleri ayni anlik goruntude gorurdu).
--     Imza ayni; yanit deleted_payments ekler. Yetki phase107 ile ayni
--     (can_write_ledger), kayit aranmadan once.
--
-- Dagitim sirasi: istemci bu sutun yokken tahsilat YAZMAZ (rezervasyonlar yine
-- aktarilir ve kullaniciya tahsilatlarin yazilmadigi soylenir).

BEGIN;

ALTER TABLE public.finance_import_batch_rows
    ADD COLUMN IF NOT EXISTS booking_payment_id UUID REFERENCES public.booking_payments(id) ON DELETE CASCADE;

ALTER TABLE public.finance_import_batch_rows DROP CONSTRAINT IF EXISTS chk_batch_row_single_target;
ALTER TABLE public.finance_import_batch_rows ADD CONSTRAINT chk_batch_row_single_target
    CHECK (num_nonnulls(booking_id, expense_id, cleaning_task_id, booking_payment_id) = 1);

CREATE UNIQUE INDEX IF NOT EXISTS uq_import_batch_rows_payment
    ON public.finance_import_batch_rows (booking_payment_id) WHERE booking_payment_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.undo_finance_import(
    p_tenant_id UUID,
    p_batch_id  UUID,
    p_confirm   TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id          UUID;
    v_role             TEXT;
    v_batch            RECORD;
    v_bagli_rez        INT := 0;
    v_bagli_gid        INT := 0;
    v_bagli_tem        INT := 0;
    v_bagli_ode        INT := 0;
    v_kapali_rez       INT := 0;
    v_kapali_gid       INT := 0;
    v_kapali_tem       INT := 0;
    v_kapali_ode       INT := 0;
    v_silinen_rez      INT := 0;
    v_silinen_gid      INT := 0;
    v_silinen_tem      INT := 0;
    v_silinen_ode      INT := 0;
    v_hedef_rez        UUID[];
    v_atlanan          INT := 0;
    v_parti_silindi    BOOLEAN := FALSE;
BEGIN
    -- --- Yetki: KAYIT ARANMADAN ONCE (CLAUDE.md 7) -------------------------
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED: Oturum açılmamış. Lütfen önce giriş yapın.'
            USING ERRCODE = '42501';
    END IF;

    SELECT role INTO v_role
    FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = v_user_id;

    IF NOT COALESCE(public.can_write_ledger(p_tenant_id), FALSE) THEN
        RAISE EXCEPTION 'UNAUTHORIZED: Bu işlem için işletme sahibi, yönetici veya müdür yetkisi gerekir.'
            USING ERRCODE = '42501';
    END IF;

    IF p_confirm IS DISTINCT FROM 'AKTARIMI GERI AL' THEN
        RAISE EXCEPTION 'CONFIRMATION_REQUIRED: Geri almak için onay metnini birebir yazın: AKTARIMI GERI AL'
            USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_batch
    FROM public.finance_import_batches
    WHERE id = p_batch_id AND tenant_id = p_tenant_id;

    IF v_batch.id IS NULL THEN
        RAISE EXCEPTION 'NOT_FOUND: İçe aktarım kaydı bulunamadı veya bu işletmeye ait değil.'
            USING ERRCODE = 'P0002';
    END IF;

    -- --- Bagli kayit sayisi -------------------------------------------------
    SELECT
        COUNT(*) FILTER (WHERE r.booking_id IS NOT NULL),
        COUNT(*) FILTER (WHERE r.expense_id IS NOT NULL),
        COUNT(*) FILTER (WHERE r.cleaning_task_id IS NOT NULL),
        COUNT(*) FILTER (WHERE r.booking_payment_id IS NOT NULL)
    INTO v_bagli_rez, v_bagli_gid, v_bagli_tem, v_bagli_ode
    FROM public.finance_import_batch_rows r
    WHERE r.batch_id = p_batch_id AND r.tenant_id = p_tenant_id;

    -- --- Kapanmis donem: varsa HIC BASLAMA ----------------------------------
    SELECT COUNT(*) INTO v_kapali_rez
    FROM public.finance_import_batch_rows r
    JOIN public.bookings b ON b.id = r.booking_id
    WHERE r.batch_id = p_batch_id AND r.tenant_id = p_tenant_id
      AND EXISTS (
          SELECT 1 FROM public.monthly_financial_closes c
          WHERE c.tenant_id = p_tenant_id
            AND c.year = EXTRACT(YEAR FROM b.check_in)::INT
            AND c.month = EXTRACT(MONTH FROM b.check_in)::INT
            AND c.status = 'CLOSED'
      );

    SELECT COUNT(*) INTO v_kapali_gid
    FROM public.finance_import_batch_rows r
    JOIN public.expenses e ON e.id = r.expense_id
    WHERE r.batch_id = p_batch_id AND r.tenant_id = p_tenant_id
      AND EXISTS (
          SELECT 1 FROM public.monthly_financial_closes c
          WHERE c.tenant_id = p_tenant_id
            AND c.year = EXTRACT(YEAR FROM e.expense_date)::INT
            AND c.month = EXTRACT(MONTH FROM e.expense_date)::INT
            AND c.status = 'CLOSED'
      );

    SELECT COUNT(*) INTO v_kapali_tem
    FROM public.finance_import_batch_rows r
    JOIN public.cleaning_tasks t ON t.id = r.cleaning_task_id
    WHERE r.batch_id = p_batch_id AND r.tenant_id = p_tenant_id
      AND EXISTS (
          SELECT 1 FROM public.monthly_financial_closes c
          WHERE c.tenant_id = p_tenant_id
            AND c.year = EXTRACT(YEAR FROM t.task_date)::INT
            AND c.month = EXTRACT(MONTH FROM t.task_date)::INT
            AND c.status = 'CLOSED'
      );

    SELECT COUNT(*) INTO v_kapali_ode
    FROM public.finance_import_batch_rows r
    JOIN public.booking_payments p ON p.id = r.booking_payment_id
    WHERE r.batch_id = p_batch_id AND r.tenant_id = p_tenant_id
      AND EXISTS (
          SELECT 1 FROM public.monthly_financial_closes c
          WHERE c.tenant_id = p_tenant_id
            AND c.year = EXTRACT(YEAR FROM p.paid_on)::INT
            AND c.month = EXTRACT(MONTH FROM p.paid_on)::INT
            AND c.status = 'CLOSED'
      );

    IF (v_kapali_rez + v_kapali_gid + v_kapali_tem + v_kapali_ode) > 0 THEN
        RAISE EXCEPTION 'CLOSED_PERIOD_BLOCK: Bu aktarımın % kaydı kapatılmış bir döneme ait. Geri alma yarıda bırakılamayacağı için hiçbir kayıt silinmedi. Önce ilgili dönemi açın.',
            (v_kapali_rez + v_kapali_gid + v_kapali_tem + v_kapali_ode)
            USING ERRCODE = '42501';
    END IF;

    -- --- Silinecek rezervasyonlar: SONRADAN DEGISTIRILMEMIS (phase37: tam
    -- esitlik) ve TUM odemeleri bu aktarimin yazdigi, degistirilmemis odemeler.
    SELECT COALESCE(array_agg(b.id), ARRAY[]::UUID[]) INTO v_hedef_rez
    FROM public.finance_import_batch_rows r
    JOIN public.bookings b ON b.id = r.booking_id
    WHERE r.batch_id = p_batch_id AND r.tenant_id = p_tenant_id
      AND b.tenant_id = p_tenant_id
      AND b.updated_at <= b.created_at
      AND NOT EXISTS (
          SELECT 1 FROM public.booking_payments p
          WHERE p.booking_id = b.id
            AND NOT (
                p.updated_at <= p.created_at
                AND EXISTS (
                    SELECT 1 FROM public.finance_import_batch_rows rp
                    WHERE rp.batch_id = p_batch_id AND rp.tenant_id = p_tenant_id
                      AND rp.booking_payment_id = p.id
                )
            )
      );

    -- Once odemeler (ayri ifade): rezervasyon silme tetikleyicisi odemeleri
    -- ayni anlik goruntude gorup reddederdi.
    WITH silinen AS (
        DELETE FROM public.booking_payments p
        USING public.finance_import_batch_rows r
        WHERE r.batch_id = p_batch_id AND r.tenant_id = p_tenant_id
          AND r.booking_payment_id = p.id
          AND p.tenant_id = p_tenant_id
          AND p.booking_id = ANY (v_hedef_rez)
        RETURNING 1
    )
    SELECT COUNT(*) INTO v_silinen_ode FROM silinen;

    WITH silinen AS (
        DELETE FROM public.bookings b
        WHERE b.id = ANY (v_hedef_rez) AND b.tenant_id = p_tenant_id
        RETURNING 1
    )
    SELECT COUNT(*) INTO v_silinen_rez FROM silinen;

    WITH hedef AS (
        SELECT e.id
        FROM public.finance_import_batch_rows r
        JOIN public.expenses e ON e.id = r.expense_id
        WHERE r.batch_id = p_batch_id AND r.tenant_id = p_tenant_id
          AND e.tenant_id = p_tenant_id
          AND e.updated_at <= e.created_at
    ), silinen AS (
        DELETE FROM public.expenses e
        USING hedef h
        WHERE e.id = h.id AND e.tenant_id = p_tenant_id
        RETURNING 1
    )
    SELECT COUNT(*) INTO v_silinen_gid FROM silinen;

    -- Temizlik: "Ödendi" isaretlemek de bir duzenlemedir (updated_at ileri
    -- kayar); o kayit artik kullanicinin emegidir ve silinmez.
    WITH hedef AS (
        SELECT t.id
        FROM public.finance_import_batch_rows r
        JOIN public.cleaning_tasks t ON t.id = r.cleaning_task_id
        WHERE r.batch_id = p_batch_id AND r.tenant_id = p_tenant_id
          AND t.tenant_id = p_tenant_id
          AND t.updated_at <= t.created_at
    ), silinen AS (
        DELETE FROM public.cleaning_tasks t
        USING hedef h
        WHERE t.id = h.id AND t.tenant_id = p_tenant_id
        RETURNING 1
    )
    SELECT COUNT(*) INTO v_silinen_tem FROM silinen;

    v_atlanan := (v_bagli_rez + v_bagli_gid + v_bagli_tem + v_bagli_ode)
               - (v_silinen_rez + v_silinen_gid + v_silinen_tem + v_silinen_ode);

    -- Her sey geri alindiysa parti da silinir; ayni dosya yeniden yuklenebilir.
    IF v_atlanan = 0 THEN
        DELETE FROM public.finance_import_batches
        WHERE id = p_batch_id AND tenant_id = p_tenant_id;
        v_parti_silindi := TRUE;
    END IF;

    RETURN json_build_object(
        'success', TRUE,
        'batch_id', p_batch_id,
        'filename', v_batch.filename,
        'linked_total', v_bagli_rez + v_bagli_gid + v_bagli_tem + v_bagli_ode,
        'deleted_bookings', v_silinen_rez,
        'deleted_expenses', v_silinen_gid,
        'deleted_cleaning_tasks', v_silinen_tem,
        'deleted_payments', v_silinen_ode,
        'skipped_modified', v_atlanan,
        'batch_removed', v_parti_silindi
    );
END;
$$;

REVOKE ALL ON FUNCTION public.undo_finance_import(UUID, UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.undo_finance_import(UUID, UUID, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.undo_finance_import(UUID, UUID, TEXT) TO authenticated;

DO $verify$
DECLARE
    v_src TEXT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                    AND table_name = 'finance_import_batch_rows' AND column_name = 'booking_payment_id') THEN
        RAISE EXCEPTION 'PHASE141_COLUMN_MISSING';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_batch_row_single_target'
                    AND pg_get_constraintdef(oid) LIKE '%num_nonnulls%booking_payment_id%') THEN
        RAISE EXCEPTION 'PHASE141_TARGET_CHECK';
    END IF;
    SELECT prosrc INTO v_src FROM pg_proc WHERE oid = 'public.undo_finance_import(UUID, UUID, TEXT)'::regprocedure;
    IF position('v_silinen_ode' IN v_src) = 0 OR position('v_kapali_ode' IN v_src) = 0 THEN
        RAISE EXCEPTION 'PHASE141_PAYMENT_UNDO_MISSING';
    END IF;
    -- phase35/37/95/107 kazanimlari korunmus olmali.
    IF position('b.updated_at <= b.created_at' IN v_src) = 0 OR position('e.updated_at <= e.created_at' IN v_src) = 0
       OR position('t.updated_at <= t.created_at' IN v_src) = 0 OR position('INTERVAL' IN v_src) > 0 THEN
        RAISE EXCEPTION 'PHASE141_EXACT_MATCH_LOST';
    END IF;
    IF position('AKTARIMI GERI AL' IN v_src) = 0 OR position('CLOSED_PERIOD_BLOCK' IN v_src) = 0
       OR position('can_write_ledger' IN v_src) = 0 THEN
        RAISE EXCEPTION 'PHASE141_GUARD_LOST';
    END IF;
    IF position('can_write_ledger' IN v_src) > position('finance_import_batches' IN v_src) THEN
        RAISE EXCEPTION 'PHASE141_AUTHZ_ORDER';
    END IF;
    IF has_function_privilege('anon', 'public.undo_finance_import(UUID, UUID, TEXT)', 'EXECUTE') THEN
        RAISE EXCEPTION 'PHASE141_ANON_EXECUTE';
    END IF;
    IF NOT has_function_privilege('authenticated', 'public.undo_finance_import(UUID, UUID, TEXT)', 'EXECUTE') THEN
        RAISE EXCEPTION 'PHASE141_AUTHENTICATED_EXECUTE_MISSING';
    END IF;
    RAISE NOTICE 'PHASE 141 OK — aktarilan tahsilatlar geri alinabilir.';
END
$verify$;

INSERT INTO public.schema_migrations(version, name)
VALUES (141, 'phase141_import_payments_undo')
ON CONFLICT (version) DO NOTHING;

COMMIT;
