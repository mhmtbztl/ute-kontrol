-- =============================================================================
-- LEXBNB PHASE 145 — REZERVASYON TAKIBI (PR 2: yazma, operasyon detayi, gecmis)
-- =============================================================================
-- Kullanici onayi 25.12.2026 (docs/REZERVASYON_TAKIBI_PLAN.md).
--
-- 1. booking_ops_status: rezervasyon basina ev hazir (Phase 36 mulk satis
--    hazirligindan BAGIMSIZ), yorum talebi (kim/ne zaman), misafir
--    degerlendirmesi (Iyi/Orta/Kotu + not). Satir yok = bilinmiyor.
-- 2. booking_special_requests: rezervasyon basina cok sayida ozel istek
--    (Acik / Tamamlandi / Iptal); silinmez, iptal edilir (gecmis kalir).
-- 3. booking_ops_notes: operasyon notu (Acik / Cozuldu); metin degismez.
-- 4. booking_ops_events: islem gecmisi. YALNIZ tetikleyici yazar (istemci
--    yazamaz); mevcut temizlik ve fatura degisiklikleri dahil. Her olgu tek
--    yoldan yazilir: temizlikcinin imzasi (CLEANED) ve yoneticinin onayi
--    (gorev DONE) ayri satirdir; INSPECTED ayrica yazilmaz (cift kayit olmaz).
-- 5. booking_ops_settings: isletme basina takip baslangici ve varsayilan
--    giris/cikis saati; yalniz yonetim degistirir. Satir yoksa baslangic =
--    bu gocun uygulandigi gun ile isletmenin acildigi gunun buyugu (canlida
--    etkinlestirme tarihi), Europe/Istanbul.
-- 6. booking_invoice_status: not sutunu ve surum. Fatura durumu yazma yetkisi
--    can_write_ledger'a da acilir — YALNIZ bu tabloda (kullanici onayi);
--    baska satis/rezervasyon yetkisi genislemez. Silme satis yetkisinde kalir.
-- 7. property_guest_settings: saat sutunlarinin '15:00' / '11:00' varsayilani
--    kaldirilir (yeni satirda girilmeyen saat NULL kalir). MEVCUT SATIRLARA
--    DOKUNULMAZ: bilerek 15:00 yazilmis kayit varsayilandan ayirt edilemez.
--    times_confirmed_at: kullanici saati gordukten sonra onayladi.
--
-- Yazmalar surum denetimli RPC'lerle yapilir (eszamanli duzenlemede veri
-- kaybi yok): beklenen surum tutmazsa islem YAPILMAZ ve guncel satir doner
-- ({success:false, error:'VERSION_CONFLICT', current}). Istisna yerine sonuc:
-- phase102 dersi (40001 tekrar denemelerle zaman asimina donuyordu).
--
-- Temizlik onayi bu gocte DEGISMEZ: gider ve personel borcu mevcut iki imzali
-- akistan (inspect_cleaning / "yapildi") dogar; takip ekrani ayni yollari
-- kullanir, personel imzasi uydurmaz.
--
-- Yeni tablolar rezervasyona ON DELETE CASCADE ile baglidir: rezervasyon
-- silme ve isletme sifirlama (bookings silinir) bunlari da temizler; ayar
-- tablosu ayar oldugu icin sifirlamada kalir (tenant_settings gibi).
-- KVKK silme (erase_guest_personal_data) degerlendirme, ozel istek, not ve
-- ilgili gecmisi temizler; govde phase119'dan birebir alinip genisletildi.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Tablolar
-- -----------------------------------------------------------------------------
CREATE TABLE public.booking_ops_settings (
    tenant_id          UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    tracking_start     DATE NOT NULL,
    default_check_in   TEXT CHECK (default_check_in IS NULL OR default_check_in ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    default_check_out  TEXT CHECK (default_check_out IS NULL OR default_check_out ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    version            INT NOT NULL DEFAULT 1,
    updated_by         UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.booking_ops_status (
    booking_id         UUID PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
    tenant_id          UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    ready_state        TEXT CHECK (ready_state IN ('READY', 'NOT_READY')),
    ready_changed_at   TIMESTAMPTZ,
    ready_changed_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    review_state       TEXT CHECK (review_state IN ('REQUESTED', 'NOT_REQUESTED')),
    review_changed_at  TIMESTAMPTZ,
    review_changed_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    guest_rating       TEXT CHECK (guest_rating IN ('GOOD', 'OK', 'BAD')),
    guest_rating_note  TEXT CHECK (guest_rating_note IS NULL OR (guest_rating_note = btrim(guest_rating_note) AND char_length(guest_rating_note) BETWEEN 1 AND 500)),
    rating_changed_at  TIMESTAMPTZ,
    rating_changed_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    version            INT NOT NULL DEFAULT 1,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX booking_ops_status_tenant_idx ON public.booking_ops_status(tenant_id);

CREATE TABLE public.booking_special_requests (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id          UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    booking_id         UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    description        TEXT NOT NULL CHECK (description = btrim(description) AND char_length(description) BETWEEN 1 AND 300),
    state              TEXT NOT NULL DEFAULT 'OPEN' CHECK (state IN ('OPEN', 'DONE', 'CANCELLED')),
    due_at             TIMESTAMPTZ,
    note               TEXT CHECK (note IS NULL OR (note = btrim(note) AND char_length(note) BETWEEN 1 AND 500)),
    completed_at       TIMESTAMPTZ,
    completed_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_by         UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_by         UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
    version            INT NOT NULL DEFAULT 1,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX booking_special_requests_booking_idx ON public.booking_special_requests(tenant_id, booking_id);

CREATE TABLE public.booking_ops_notes (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id          UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    booking_id         UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    body               TEXT NOT NULL CHECK (body = btrim(body) AND char_length(body) BETWEEN 1 AND 1000),
    state              TEXT NOT NULL DEFAULT 'OPEN' CHECK (state IN ('OPEN', 'RESOLVED')),
    resolved_at        TIMESTAMPTZ,
    resolved_by        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_by         UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
    version            INT NOT NULL DEFAULT 1,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX booking_ops_notes_booking_idx ON public.booking_ops_notes(tenant_id, booking_id);

CREATE TABLE public.booking_ops_events (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id          UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    booking_id         UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    cleaning_task_id   UUID REFERENCES public.cleaning_tasks(id) ON DELETE SET NULL,
    ref_id             UUID,
    kind               TEXT NOT NULL CHECK (kind IN ('READY', 'REVIEW', 'RATING', 'REQUEST', 'NOTE', 'CLEANING', 'CLEANING_EXECUTION', 'INVOICE')),
    action             TEXT NOT NULL CHECK (char_length(action) BETWEEN 1 AND 40),
    old_value          TEXT CHECK (old_value IS NULL OR char_length(old_value) <= 40),
    new_value          TEXT CHECK (new_value IS NULL OR char_length(new_value) <= 40),
    actor              UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX booking_ops_events_booking_idx ON public.booking_ops_events(tenant_id, booking_id, created_at DESC);
CREATE INDEX booking_ops_events_task_idx ON public.booking_ops_events(cleaning_task_id) WHERE cleaning_task_id IS NOT NULL;

COMMENT ON TABLE public.booking_ops_status IS 'Rezervasyon takibi: ev hazir (Phase 36 mulk durumundan bagimsiz), yorum talebi, misafir degerlendirmesi. Satir yok = bilinmiyor.';
COMMENT ON TABLE public.booking_ops_events IS 'Rezervasyon takibi islem gecmisi. Yalniz tetikleyici yazar; istemci yazamaz.';

-- Rezervasyon ayni isletmede mi (tablo korumasi; RPC disi yazma zaten kapali).
CREATE OR REPLACE FUNCTION public.guard_booking_ops_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.bookings b WHERE b.id = NEW.booking_id AND b.tenant_id = NEW.tenant_id) THEN
        RAISE EXCEPTION 'CROSS_TENANT_BOOKING: Rezervasyon bu isletmeye ait degil.' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_booking_ops_row() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_booking_ops_row() FROM anon;

CREATE TRIGGER booking_ops_status_guard BEFORE INSERT OR UPDATE OF booking_id, tenant_id ON public.booking_ops_status
    FOR EACH ROW EXECUTE FUNCTION public.guard_booking_ops_row();
CREATE TRIGGER booking_special_requests_guard BEFORE INSERT OR UPDATE OF booking_id, tenant_id ON public.booking_special_requests
    FOR EACH ROW EXECUTE FUNCTION public.guard_booking_ops_row();
CREATE TRIGGER booking_ops_notes_guard BEFORE INSERT OR UPDATE OF booking_id, tenant_id ON public.booking_ops_notes
    FOR EACH ROW EXECUTE FUNCTION public.guard_booking_ops_row();
CREATE TRIGGER booking_ops_events_guard BEFORE INSERT OR UPDATE OF booking_id, tenant_id ON public.booking_ops_events
    FOR EACH ROW EXECUTE FUNCTION public.guard_booking_ops_row();

CREATE TRIGGER trg_tenant_id_immutable BEFORE UPDATE OF tenant_id ON public.booking_ops_settings
    FOR EACH ROW EXECUTE FUNCTION public.guard_tenant_id_immutable();
CREATE TRIGGER trg_tenant_id_immutable BEFORE UPDATE OF tenant_id ON public.booking_ops_status
    FOR EACH ROW EXECUTE FUNCTION public.guard_tenant_id_immutable();
CREATE TRIGGER trg_tenant_id_immutable BEFORE UPDATE OF tenant_id ON public.booking_special_requests
    FOR EACH ROW EXECUTE FUNCTION public.guard_tenant_id_immutable();
CREATE TRIGGER trg_tenant_id_immutable BEFORE UPDATE OF tenant_id ON public.booking_ops_notes
    FOR EACH ROW EXECUTE FUNCTION public.guard_tenant_id_immutable();
CREATE TRIGGER trg_tenant_id_immutable BEFORE UPDATE OF tenant_id ON public.booking_ops_events
    FOR EACH ROW EXECUTE FUNCTION public.guard_tenant_id_immutable();

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.booking_ops_settings
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.booking_ops_status
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.booking_special_requests
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.booking_ops_notes
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Okuma: rezervasyonu okuyabilen (can_read_sales). Yazma YALNIZ RPC: istemciye
-- INSERT/UPDATE/DELETE verilmez (surum denetimi atlanamasin, gecmis uydurulamasin).
ALTER TABLE public.booking_ops_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_ops_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_special_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_ops_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_ops_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.booking_ops_settings, public.booking_ops_status, public.booking_special_requests,
    public.booking_ops_notes, public.booking_ops_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.booking_ops_settings, public.booking_ops_status, public.booking_special_requests,
    public.booking_ops_notes, public.booking_ops_events TO authenticated;
GRANT ALL ON TABLE public.booking_ops_settings, public.booking_ops_status, public.booking_special_requests,
    public.booking_ops_notes, public.booking_ops_events TO service_role;

CREATE POLICY booking_ops_settings_select ON public.booking_ops_settings FOR SELECT TO authenticated
    USING (public.can_read_sales(tenant_id));
CREATE POLICY booking_ops_status_select ON public.booking_ops_status FOR SELECT TO authenticated
    USING (public.can_read_sales(tenant_id));
CREATE POLICY booking_special_requests_select ON public.booking_special_requests FOR SELECT TO authenticated
    USING (public.can_read_sales(tenant_id));
CREATE POLICY booking_ops_notes_select ON public.booking_ops_notes FOR SELECT TO authenticated
    USING (public.can_read_sales(tenant_id));
CREATE POLICY booking_ops_events_select ON public.booking_ops_events FOR SELECT TO authenticated
    USING (public.can_read_sales(tenant_id));

-- -----------------------------------------------------------------------------
-- 2. Fatura durumu: not, surum, ledger yazma (yalniz bu tablo)
-- -----------------------------------------------------------------------------
ALTER TABLE public.booking_invoice_status
    ADD COLUMN note TEXT CHECK (note IS NULL OR (note = btrim(note) AND char_length(note) BETWEEN 1 AND 500)),
    ADD COLUMN version INT NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION public.bump_booking_invoice_status_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.version := OLD.version + 1;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.bump_booking_invoice_status_version() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bump_booking_invoice_status_version() FROM anon;
CREATE TRIGGER booking_invoice_status_version BEFORE UPDATE ON public.booking_invoice_status
    FOR EACH ROW EXECUTE FUNCTION public.bump_booking_invoice_status_version();

DROP POLICY booking_invoice_status_insert ON public.booking_invoice_status;
DROP POLICY booking_invoice_status_update ON public.booking_invoice_status;
CREATE POLICY booking_invoice_status_insert ON public.booking_invoice_status FOR INSERT TO authenticated
    WITH CHECK (public.can_write_sales(tenant_id) OR public.can_write_ledger(tenant_id));
CREATE POLICY booking_invoice_status_update ON public.booking_invoice_status FOR UPDATE TO authenticated
    USING (public.can_write_sales(tenant_id) OR public.can_write_ledger(tenant_id))
    WITH CHECK (public.can_write_sales(tenant_id) OR public.can_write_ledger(tenant_id));

-- -----------------------------------------------------------------------------
-- 3. Giris/cikis saati varsayilani (mevcut satirlara dokunulmaz)
-- -----------------------------------------------------------------------------
ALTER TABLE public.property_guest_settings
    ALTER COLUMN check_in_time DROP DEFAULT,
    ALTER COLUMN check_out_time DROP DEFAULT,
    ADD COLUMN times_confirmed_at TIMESTAMPTZ;

-- -----------------------------------------------------------------------------
-- 4. Islem gecmisi tetikleyicileri
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_booking_ops_event(
    p_tenant_id UUID, p_booking_id UUID, p_task_id UUID, p_ref_id UUID,
    p_kind TEXT, p_action TEXT, p_old TEXT, p_new TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    -- Sifirlama ve KVKK silme sirasinda gecmis yazilmaz (islem kendi izini birakir).
    IF COALESCE(current_setting('lexbnb.tenant_reset', true), '') = 'on' THEN RETURN; END IF;
    IF p_booking_id IS NULL THEN RETURN; END IF;
    -- Rezervasyon silinirken (cascade) ya da baska isletmeye aitse yazilmaz.
    IF NOT EXISTS (SELECT 1 FROM public.bookings b WHERE b.id = p_booking_id AND b.tenant_id = p_tenant_id) THEN RETURN; END IF;
    INSERT INTO public.booking_ops_events (tenant_id, booking_id, cleaning_task_id, ref_id, kind, action, old_value, new_value, actor)
    VALUES (p_tenant_id, p_booking_id, p_task_id, p_ref_id, p_kind, p_action, p_old, p_new, auth.uid());
END;
$$;
REVOKE ALL ON FUNCTION public.fn_booking_ops_event(UUID, UUID, UUID, UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_booking_ops_event(UUID, UUID, UUID, UUID, TEXT, TEXT, TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.fn_booking_ops_event(UUID, UUID, UUID, UUID, TEXT, TEXT, TEXT, TEXT) FROM authenticated;

CREATE OR REPLACE FUNCTION public.log_booking_ops_status_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF (TG_OP = 'INSERT' AND NEW.ready_state IS NOT NULL) OR (TG_OP = 'UPDATE' AND NEW.ready_state IS DISTINCT FROM OLD.ready_state) THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NULL, NULL, 'READY', 'SET',
            CASE WHEN TG_OP = 'UPDATE' THEN OLD.ready_state END, NEW.ready_state);
    END IF;
    IF (TG_OP = 'INSERT' AND NEW.review_state IS NOT NULL) OR (TG_OP = 'UPDATE' AND NEW.review_state IS DISTINCT FROM OLD.review_state) THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NULL, NULL, 'REVIEW', 'SET',
            CASE WHEN TG_OP = 'UPDATE' THEN OLD.review_state END, NEW.review_state);
    END IF;
    -- Degerlendirme notunun METNI gecmise yazilmaz (kisisel veri); yalniz notun degistigi.
    IF (TG_OP = 'INSERT' AND (NEW.guest_rating IS NOT NULL OR NEW.guest_rating_note IS NOT NULL))
       OR (TG_OP = 'UPDATE' AND NEW.guest_rating IS DISTINCT FROM OLD.guest_rating) THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NULL, NULL, 'RATING', 'SET',
            CASE WHEN TG_OP = 'UPDATE' THEN OLD.guest_rating END, NEW.guest_rating);
    ELSIF TG_OP = 'UPDATE' AND NEW.guest_rating_note IS DISTINCT FROM OLD.guest_rating_note THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NULL, NULL, 'RATING', 'NOTE', NULL, NULL);
    END IF;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.log_booking_special_request_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NULL, NEW.id, 'REQUEST', 'CREATED', NULL, NEW.state);
    ELSIF NEW.state IS DISTINCT FROM OLD.state THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NULL, NEW.id, 'REQUEST', 'STATE', OLD.state, NEW.state);
    ELSIF NEW.description IS DISTINCT FROM OLD.description OR NEW.due_at IS DISTINCT FROM OLD.due_at OR NEW.note IS DISTINCT FROM OLD.note THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NULL, NEW.id, 'REQUEST', 'UPDATED', NULL, NULL);
    END IF;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.log_booking_ops_note_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NULL, NEW.id, 'NOTE', 'CREATED', NULL, NEW.state);
    ELSIF NEW.state IS DISTINCT FROM OLD.state THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NULL, NEW.id, 'NOTE', 'STATE', OLD.state, NEW.state);
    END IF;
    RETURN NULL;
END;
$$;

-- Mevcut temizlik akisi: rezervasyona bagli gorevin olusmasi ve durum degisimi.
CREATE OR REPLACE FUNCTION public.log_cleaning_task_ops_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.booking_id IS NULL THEN RETURN NULL; END IF;
    IF TG_OP = 'INSERT' THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NEW.id, NULL, 'CLEANING', 'CREATED', NULL, NEW.status);
    ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NEW.id, NULL, 'CLEANING', 'STATUS', OLD.status, NEW.status);
    END IF;
    RETURN NULL;
END;
$$;

-- Temizlikcinin imzasi (CLEANED) ve yeniden acma (REOPENED). Yonetici onayi
-- gorevin DONE olmasiyla yukaridan yazilir; INSPECTED ayrica yazilmaz.
CREATE OR REPLACE FUNCTION public.log_cleaning_execution_ops_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_booking UUID;
BEGIN
    IF NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.status NOT IN ('CLEANED', 'REOPENED') THEN RETURN NULL; END IF;
    SELECT t.booking_id INTO v_booking FROM public.cleaning_tasks t WHERE t.id = NEW.cleaning_task_id;
    PERFORM public.fn_booking_ops_event(NEW.tenant_id, v_booking, NEW.cleaning_task_id, NEW.id, 'CLEANING_EXECUTION', NEW.status, OLD.status, NEW.status);
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.log_booking_invoice_ops_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NULL, NULL, 'INVOICE', 'SET', NULL, NEW.status);
    ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NULL, NULL, 'INVOICE', 'SET', OLD.status, NEW.status);
    ELSIF NEW.invoice_number IS DISTINCT FROM OLD.invoice_number OR NEW.invoice_date IS DISTINCT FROM OLD.invoice_date
          OR NEW.note IS DISTINCT FROM OLD.note THEN
        PERFORM public.fn_booking_ops_event(NEW.tenant_id, NEW.booking_id, NULL, NULL, 'INVOICE', 'UPDATED', NULL, NULL);
    END IF;
    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.log_booking_ops_status_event() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_booking_ops_status_event() FROM anon;
REVOKE ALL ON FUNCTION public.log_booking_special_request_event() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_booking_special_request_event() FROM anon;
REVOKE ALL ON FUNCTION public.log_booking_ops_note_event() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_booking_ops_note_event() FROM anon;
REVOKE ALL ON FUNCTION public.log_cleaning_task_ops_event() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_cleaning_task_ops_event() FROM anon;
REVOKE ALL ON FUNCTION public.log_cleaning_execution_ops_event() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_cleaning_execution_ops_event() FROM anon;
REVOKE ALL ON FUNCTION public.log_booking_invoice_ops_event() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_booking_invoice_ops_event() FROM anon;

CREATE TRIGGER booking_ops_status_event AFTER INSERT OR UPDATE ON public.booking_ops_status
    FOR EACH ROW EXECUTE FUNCTION public.log_booking_ops_status_event();
CREATE TRIGGER booking_special_requests_event AFTER INSERT OR UPDATE ON public.booking_special_requests
    FOR EACH ROW EXECUTE FUNCTION public.log_booking_special_request_event();
CREATE TRIGGER booking_ops_notes_event AFTER INSERT OR UPDATE ON public.booking_ops_notes
    FOR EACH ROW EXECUTE FUNCTION public.log_booking_ops_note_event();
CREATE TRIGGER cleaning_tasks_ops_event AFTER INSERT OR UPDATE OF status ON public.cleaning_tasks
    FOR EACH ROW EXECUTE FUNCTION public.log_cleaning_task_ops_event();
CREATE TRIGGER cleaning_task_executions_ops_event AFTER UPDATE OF status ON public.cleaning_task_executions
    FOR EACH ROW EXECUTE FUNCTION public.log_cleaning_execution_ops_event();
CREATE TRIGGER booking_invoice_status_ops_event AFTER INSERT OR UPDATE ON public.booking_invoice_status
    FOR EACH ROW EXECUTE FUNCTION public.log_booking_invoice_ops_event();

-- -----------------------------------------------------------------------------
-- 5. RPC'ler (yetki kayit aramadan once; NULL rol izin degildir)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_booking_ops_booking_check(p_tenant_id UUID, p_booking_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_status TEXT;
BEGIN
    SELECT b.status INTO v_status FROM public.bookings b WHERE b.id = p_booking_id AND b.tenant_id = p_tenant_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'BOOKING_NOT_FOUND: Rezervasyon bulunamadi.' USING ERRCODE = 'P0002';
    END IF;
    IF upper(COALESCE(v_status, '')) = 'CANCELLED' THEN
        RAISE EXCEPTION 'BOOKING_CANCELLED: Iptal edilen rezervasyon takip edilmez.' USING ERRCODE = '22023';
    END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.fn_booking_ops_booking_check(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_booking_ops_booking_check(UUID, UUID) FROM anon;
REVOKE ALL ON FUNCTION public.fn_booking_ops_booking_check(UUID, UUID) FROM authenticated;

-- Ev hazir / yorum talebi / misafir degerlendirmesi. p_expected_version = 0:
-- henuz satir yok. Tutmazsa yazilmaz, guncel satir doner.
CREATE OR REPLACE FUNCTION public.set_booking_ops_status(
    p_tenant_id UUID, p_booking_id UUID, p_field TEXT, p_value TEXT, p_note TEXT, p_expected_version INT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_row     public.booking_ops_status%ROWTYPE;
    v_allowed BOOLEAN;
    v_note    TEXT := NULLIF(btrim(COALESCE(p_note, '')), '');
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED: Oturum acilmamis.' USING ERRCODE = '28000';
    END IF;
    IF p_field = 'ready' THEN
        v_allowed := COALESCE(public.can_manage_operations(p_tenant_id), false);
    ELSIF p_field IN ('review', 'rating') THEN
        v_allowed := COALESCE(public.can_write_sales(p_tenant_id), false);
    ELSE
        RAISE EXCEPTION 'INVALID_FIELD: Bilinmeyen alan.' USING ERRCODE = '22023';
    END IF;
    IF NOT v_allowed THEN
        RAISE EXCEPTION 'FORBIDDEN_ROLE: Bu durumu degistirme yetkiniz yok.' USING ERRCODE = '42501';
    END IF;
    IF (p_field = 'ready' AND p_value IS NOT NULL AND p_value NOT IN ('READY', 'NOT_READY'))
       OR (p_field = 'review' AND p_value IS NOT NULL AND p_value NOT IN ('REQUESTED', 'NOT_REQUESTED'))
       OR (p_field = 'rating' AND p_value IS NOT NULL AND p_value NOT IN ('GOOD', 'OK', 'BAD')) THEN
        RAISE EXCEPTION 'INVALID_VALUE: Gecersiz durum.' USING ERRCODE = '22023';
    END IF;
    IF p_field <> 'rating' AND v_note IS NOT NULL THEN
        RAISE EXCEPTION 'INVALID_VALUE: Not yalniz misafir degerlendirmesinde tutulur.' USING ERRCODE = '22023';
    END IF;
    IF p_field = 'rating' AND p_value IS NULL THEN v_note := NULL; END IF;
    PERFORM public.fn_booking_ops_booking_check(p_tenant_id, p_booking_id);

    SELECT * INTO v_row FROM public.booking_ops_status WHERE booking_id = p_booking_id FOR UPDATE;
    IF NOT FOUND THEN
        IF COALESCE(p_expected_version, 0) <> 0 THEN
            RETURN jsonb_build_object('success', false, 'error', 'VERSION_CONFLICT', 'current', NULL);
        END IF;
        BEGIN
            INSERT INTO public.booking_ops_status (booking_id, tenant_id,
                ready_state, ready_changed_at, ready_changed_by,
                review_state, review_changed_at, review_changed_by,
                guest_rating, guest_rating_note, rating_changed_at, rating_changed_by)
            VALUES (p_booking_id, p_tenant_id,
                CASE WHEN p_field = 'ready' THEN p_value END,
                CASE WHEN p_field = 'ready' THEN now() END,
                CASE WHEN p_field = 'ready' THEN auth.uid() END,
                CASE WHEN p_field = 'review' THEN p_value END,
                CASE WHEN p_field = 'review' THEN now() END,
                CASE WHEN p_field = 'review' THEN auth.uid() END,
                CASE WHEN p_field = 'rating' THEN p_value END,
                CASE WHEN p_field = 'rating' THEN v_note END,
                CASE WHEN p_field = 'rating' THEN now() END,
                CASE WHEN p_field = 'rating' THEN auth.uid() END)
            RETURNING * INTO v_row;
        EXCEPTION WHEN unique_violation THEN
            SELECT * INTO v_row FROM public.booking_ops_status WHERE booking_id = p_booking_id;
            RETURN jsonb_build_object('success', false, 'error', 'VERSION_CONFLICT', 'current', to_jsonb(v_row));
        END;
        RETURN jsonb_build_object('success', true, 'row', to_jsonb(v_row));
    END IF;

    IF v_row.version IS DISTINCT FROM p_expected_version THEN
        RETURN jsonb_build_object('success', false, 'error', 'VERSION_CONFLICT', 'current', to_jsonb(v_row));
    END IF;
    UPDATE public.booking_ops_status SET
        ready_state       = CASE WHEN p_field = 'ready' THEN p_value ELSE ready_state END,
        ready_changed_at  = CASE WHEN p_field = 'ready' THEN now() ELSE ready_changed_at END,
        ready_changed_by  = CASE WHEN p_field = 'ready' THEN auth.uid() ELSE ready_changed_by END,
        review_state      = CASE WHEN p_field = 'review' THEN p_value ELSE review_state END,
        review_changed_at = CASE WHEN p_field = 'review' THEN now() ELSE review_changed_at END,
        review_changed_by = CASE WHEN p_field = 'review' THEN auth.uid() ELSE review_changed_by END,
        guest_rating      = CASE WHEN p_field = 'rating' THEN p_value ELSE guest_rating END,
        guest_rating_note = CASE WHEN p_field = 'rating' THEN v_note ELSE guest_rating_note END,
        rating_changed_at = CASE WHEN p_field = 'rating' THEN now() ELSE rating_changed_at END,
        rating_changed_by = CASE WHEN p_field = 'rating' THEN auth.uid() ELSE rating_changed_by END,
        version = version + 1
    WHERE booking_id = p_booking_id
    RETURNING * INTO v_row;
    RETURN jsonb_build_object('success', true, 'row', to_jsonb(v_row));
END;
$$;

-- Ozel istek: p_request_id NULL = yeni. Guncellemede tum alanlar gonderilir.
CREATE OR REPLACE FUNCTION public.save_booking_special_request(
    p_tenant_id UUID, p_booking_id UUID, p_request_id UUID, p_description TEXT,
    p_due_at TIMESTAMPTZ, p_note TEXT, p_state TEXT, p_expected_version INT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_row   public.booking_special_requests%ROWTYPE;
    v_desc  TEXT := NULLIF(btrim(COALESCE(p_description, '')), '');
    v_note  TEXT := NULLIF(btrim(COALESCE(p_note, '')), '');
    v_state TEXT := COALESCE(p_state, 'OPEN');
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED: Oturum acilmamis.' USING ERRCODE = '28000';
    END IF;
    IF NOT (COALESCE(public.can_write_sales(p_tenant_id), false) OR COALESCE(public.can_manage_operations(p_tenant_id), false)) THEN
        RAISE EXCEPTION 'FORBIDDEN_ROLE: Ozel istek yazma yetkiniz yok.' USING ERRCODE = '42501';
    END IF;
    IF v_desc IS NULL OR char_length(v_desc) > 300 THEN
        RAISE EXCEPTION 'INVALID_VALUE: Istek 1-300 karakter olmali.' USING ERRCODE = '22023';
    END IF;
    IF v_state NOT IN ('OPEN', 'DONE', 'CANCELLED') THEN
        RAISE EXCEPTION 'INVALID_VALUE: Gecersiz istek durumu.' USING ERRCODE = '22023';
    END IF;
    PERFORM public.fn_booking_ops_booking_check(p_tenant_id, p_booking_id);

    IF p_request_id IS NULL THEN
        INSERT INTO public.booking_special_requests (tenant_id, booking_id, description, state, due_at, note,
            completed_at, completed_by, created_by, updated_by)
        VALUES (p_tenant_id, p_booking_id, v_desc, v_state, p_due_at, v_note,
            CASE WHEN v_state = 'DONE' THEN now() END, CASE WHEN v_state = 'DONE' THEN auth.uid() END, auth.uid(), auth.uid())
        RETURNING * INTO v_row;
        RETURN jsonb_build_object('success', true, 'row', to_jsonb(v_row));
    END IF;

    SELECT * INTO v_row FROM public.booking_special_requests
     WHERE id = p_request_id AND tenant_id = p_tenant_id AND booking_id = p_booking_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'REQUEST_NOT_FOUND: Istek bulunamadi.' USING ERRCODE = 'P0002';
    END IF;
    IF v_row.version IS DISTINCT FROM p_expected_version THEN
        RETURN jsonb_build_object('success', false, 'error', 'VERSION_CONFLICT', 'current', to_jsonb(v_row));
    END IF;
    UPDATE public.booking_special_requests SET
        description  = v_desc,
        due_at       = p_due_at,
        note         = v_note,
        state        = v_state,
        completed_at = CASE WHEN v_state = 'DONE' THEN COALESCE(CASE WHEN state = 'DONE' THEN completed_at END, now()) END,
        completed_by = CASE WHEN v_state = 'DONE' THEN COALESCE(CASE WHEN state = 'DONE' THEN completed_by END, auth.uid()) END,
        updated_by   = auth.uid(),
        version      = version + 1
    WHERE id = p_request_id
    RETURNING * INTO v_row;
    RETURN jsonb_build_object('success', true, 'row', to_jsonb(v_row));
END;
$$;

-- Operasyon notu: yeni not ya da durum (Acik/Cozuldu). Metin sonradan degismez.
CREATE OR REPLACE FUNCTION public.save_booking_ops_note(
    p_tenant_id UUID, p_booking_id UUID, p_note_id UUID, p_body TEXT, p_state TEXT, p_expected_version INT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_row  public.booking_ops_notes%ROWTYPE;
    v_body TEXT := NULLIF(btrim(COALESCE(p_body, '')), '');
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED: Oturum acilmamis.' USING ERRCODE = '28000';
    END IF;
    IF NOT (COALESCE(public.can_write_sales(p_tenant_id), false) OR COALESCE(public.can_manage_operations(p_tenant_id), false)) THEN
        RAISE EXCEPTION 'FORBIDDEN_ROLE: Operasyon notu yazma yetkiniz yok.' USING ERRCODE = '42501';
    END IF;
    IF p_state IS NOT NULL AND p_state NOT IN ('OPEN', 'RESOLVED') THEN
        RAISE EXCEPTION 'INVALID_VALUE: Gecersiz not durumu.' USING ERRCODE = '22023';
    END IF;
    PERFORM public.fn_booking_ops_booking_check(p_tenant_id, p_booking_id);

    IF p_note_id IS NULL THEN
        IF v_body IS NULL OR char_length(v_body) > 1000 THEN
            RAISE EXCEPTION 'INVALID_VALUE: Not 1-1000 karakter olmali.' USING ERRCODE = '22023';
        END IF;
        INSERT INTO public.booking_ops_notes (tenant_id, booking_id, body, state, created_by)
        VALUES (p_tenant_id, p_booking_id, v_body, 'OPEN', auth.uid())
        RETURNING * INTO v_row;
        RETURN jsonb_build_object('success', true, 'row', to_jsonb(v_row));
    END IF;

    SELECT * INTO v_row FROM public.booking_ops_notes
     WHERE id = p_note_id AND tenant_id = p_tenant_id AND booking_id = p_booking_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOTE_NOT_FOUND: Not bulunamadi.' USING ERRCODE = 'P0002';
    END IF;
    IF v_row.version IS DISTINCT FROM p_expected_version THEN
        RETURN jsonb_build_object('success', false, 'error', 'VERSION_CONFLICT', 'current', to_jsonb(v_row));
    END IF;
    IF p_state IS NULL THEN
        RAISE EXCEPTION 'INVALID_VALUE: Not metni degistirilemez; yalniz durum.' USING ERRCODE = '22023';
    END IF;
    UPDATE public.booking_ops_notes SET
        state       = p_state,
        resolved_at = CASE WHEN p_state = 'RESOLVED' THEN now() END,
        resolved_by = CASE WHEN p_state = 'RESOLVED' THEN auth.uid() END,
        version     = version + 1
    WHERE id = p_note_id
    RETURNING * INTO v_row;
    RETURN jsonb_build_object('success', true, 'row', to_jsonb(v_row));
END;
$$;

-- Fatura durumu (takip ekrani): satis ya da finans yazma yetkisi; surum denetimli.
CREATE OR REPLACE FUNCTION public.set_booking_invoice_status(
    p_tenant_id UUID, p_booking_id UUID, p_status TEXT, p_invoice_date DATE,
    p_invoice_number TEXT, p_note TEXT, p_expected_version INT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_row    public.booking_invoice_status%ROWTYPE;
    v_number TEXT := NULLIF(btrim(COALESCE(p_invoice_number, '')), '');
    v_note   TEXT := NULLIF(btrim(COALESCE(p_note, '')), '');
    v_date   DATE := p_invoice_date;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED: Oturum acilmamis.' USING ERRCODE = '28000';
    END IF;
    IF NOT (COALESCE(public.can_write_sales(p_tenant_id), false) OR COALESCE(public.can_write_ledger(p_tenant_id), false)) THEN
        RAISE EXCEPTION 'FORBIDDEN_ROLE: Fatura durumunu degistirme yetkiniz yok.' USING ERRCODE = '42501';
    END IF;
    IF p_status IS NULL OR p_status NOT IN ('NOT_ISSUED', 'ISSUED') THEN
        RAISE EXCEPTION 'INVALID_VALUE: Gecersiz fatura durumu.' USING ERRCODE = '22023';
    END IF;
    IF p_status = 'NOT_ISSUED' THEN v_number := NULL; v_date := NULL; END IF;
    PERFORM public.fn_booking_ops_booking_check(p_tenant_id, p_booking_id);

    SELECT * INTO v_row FROM public.booking_invoice_status WHERE booking_id = p_booking_id FOR UPDATE;
    IF NOT FOUND THEN
        IF COALESCE(p_expected_version, 0) <> 0 THEN
            RETURN jsonb_build_object('success', false, 'error', 'VERSION_CONFLICT', 'current', NULL);
        END IF;
        BEGIN
            INSERT INTO public.booking_invoice_status (booking_id, tenant_id, status, invoice_date, invoice_number, note)
            VALUES (p_booking_id, p_tenant_id, p_status, v_date, v_number, v_note)
            RETURNING * INTO v_row;
        EXCEPTION WHEN unique_violation THEN
            SELECT * INTO v_row FROM public.booking_invoice_status WHERE booking_id = p_booking_id;
            RETURN jsonb_build_object('success', false, 'error', 'VERSION_CONFLICT', 'current', to_jsonb(v_row));
        END;
        RETURN jsonb_build_object('success', true, 'row', to_jsonb(v_row));
    END IF;
    IF v_row.version IS DISTINCT FROM p_expected_version THEN
        RETURN jsonb_build_object('success', false, 'error', 'VERSION_CONFLICT', 'current', to_jsonb(v_row));
    END IF;
    UPDATE public.booking_invoice_status SET status = p_status, invoice_date = v_date, invoice_number = v_number, note = v_note
     WHERE booking_id = p_booking_id
     RETURNING * INTO v_row;
    RETURN jsonb_build_object('success', true, 'row', to_jsonb(v_row));
END;
$$;

-- Ayarlar: satir yoksa canlida etkinlestirme tarihi (bu goc / isletmenin acilisi).
CREATE OR REPLACE FUNCTION public.get_booking_ops_settings(p_tenant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_row     public.booking_ops_settings%ROWTYPE;
    v_live    DATE;
    v_created DATE;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED: Oturum acilmamis.' USING ERRCODE = '28000';
    END IF;
    IF NOT COALESCE(public.can_read_sales(p_tenant_id), false) THEN
        RAISE EXCEPTION 'FORBIDDEN_ROLE: Takip ayarlarini okuma yetkiniz yok.' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_row FROM public.booking_ops_settings WHERE tenant_id = p_tenant_id;
    IF FOUND THEN
        RETURN jsonb_build_object('tracking_start', v_row.tracking_start, 'default_check_in', v_row.default_check_in,
            'default_check_out', v_row.default_check_out, 'version', v_row.version, 'source', 'saved');
    END IF;
    SELECT (m.applied_at AT TIME ZONE 'Europe/Istanbul')::date INTO v_live FROM public.schema_migrations m WHERE m.version = 145;
    SELECT (t.created_at AT TIME ZONE 'Europe/Istanbul')::date INTO v_created FROM public.tenants t WHERE t.id = p_tenant_id;
    RETURN jsonb_build_object(
        'tracking_start', GREATEST(COALESCE(v_live, (now() AT TIME ZONE 'Europe/Istanbul')::date),
                                   COALESCE(v_created, (now() AT TIME ZONE 'Europe/Istanbul')::date)),
        'default_check_in', NULL, 'default_check_out', NULL, 'version', 0, 'source', 'default');
END;
$$;

CREATE OR REPLACE FUNCTION public.set_booking_ops_settings(
    p_tenant_id UUID, p_tracking_start DATE, p_default_check_in TEXT, p_default_check_out TEXT, p_expected_version INT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_row public.booking_ops_settings%ROWTYPE;
    v_in  TEXT := NULLIF(btrim(COALESCE(p_default_check_in, '')), '');
    v_out TEXT := NULLIF(btrim(COALESCE(p_default_check_out, '')), '');
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED: Oturum acilmamis.' USING ERRCODE = '28000';
    END IF;
    IF NOT COALESCE(public.can_manage_tenant(p_tenant_id), false) THEN
        RAISE EXCEPTION 'FORBIDDEN_ROLE: Takip ayarlarini yalniz yonetim degistirir.' USING ERRCODE = '42501';
    END IF;
    IF p_tracking_start IS NULL OR p_tracking_start > (now() AT TIME ZONE 'Europe/Istanbul')::date THEN
        RAISE EXCEPTION 'INVALID_VALUE: Takip baslangici bugunden sonra olamaz.' USING ERRCODE = '22023';
    END IF;
    IF (v_in IS NOT NULL AND v_in !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') OR (v_out IS NOT NULL AND v_out !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') THEN
        RAISE EXCEPTION 'INVALID_VALUE: Saat SS:DD olmali.' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v_row FROM public.booking_ops_settings WHERE tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        IF COALESCE(p_expected_version, 0) <> 0 THEN
            RETURN jsonb_build_object('success', false, 'error', 'VERSION_CONFLICT', 'current', NULL);
        END IF;
        BEGIN
            INSERT INTO public.booking_ops_settings (tenant_id, tracking_start, default_check_in, default_check_out, updated_by)
            VALUES (p_tenant_id, p_tracking_start, v_in, v_out, auth.uid())
            RETURNING * INTO v_row;
        EXCEPTION WHEN unique_violation THEN
            SELECT * INTO v_row FROM public.booking_ops_settings WHERE tenant_id = p_tenant_id;
            RETURN jsonb_build_object('success', false, 'error', 'VERSION_CONFLICT', 'current', to_jsonb(v_row));
        END;
        RETURN jsonb_build_object('success', true, 'row', to_jsonb(v_row));
    END IF;
    IF v_row.version IS DISTINCT FROM p_expected_version THEN
        RETURN jsonb_build_object('success', false, 'error', 'VERSION_CONFLICT', 'current', to_jsonb(v_row));
    END IF;
    UPDATE public.booking_ops_settings SET tracking_start = p_tracking_start, default_check_in = v_in,
        default_check_out = v_out, updated_by = auth.uid(), version = version + 1
     WHERE tenant_id = p_tenant_id
     RETURNING * INTO v_row;
    RETURN jsonb_build_object('success', true, 'row', to_jsonb(v_row));
END;
$$;

-- Eski varsayilandan gelmis olabilecek saati kullanici "dogru" diye onaylar.
-- Saat DEGISMEZ; yalniz onay zamani yazilir.
CREATE OR REPLACE FUNCTION public.confirm_property_guest_times(p_tenant_id UUID, p_property_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_at TIMESTAMPTZ;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED: Oturum acilmamis.' USING ERRCODE = '28000';
    END IF;
    IF NOT COALESCE(public.can_manage_tenant(p_tenant_id), false) THEN
        RAISE EXCEPTION 'FORBIDDEN_ROLE: Mulk saatlerini yalniz yonetim onaylar.' USING ERRCODE = '42501';
    END IF;
    UPDATE public.property_guest_settings SET times_confirmed_at = now()
     WHERE tenant_id = p_tenant_id AND property_id = p_property_id
     RETURNING times_confirmed_at INTO v_at;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'SETTINGS_NOT_FOUND: Mulkun giris bilgisi kaydi yok.' USING ERRCODE = 'P0002';
    END IF;
    RETURN jsonb_build_object('success', true, 'times_confirmed_at', v_at);
END;
$$;

REVOKE ALL ON FUNCTION public.set_booking_ops_status(UUID, UUID, TEXT, TEXT, TEXT, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_booking_ops_status(UUID, UUID, TEXT, TEXT, TEXT, INT) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_booking_ops_status(UUID, UUID, TEXT, TEXT, TEXT, INT) TO authenticated;
REVOKE ALL ON FUNCTION public.save_booking_special_request(UUID, UUID, UUID, TEXT, TIMESTAMPTZ, TEXT, TEXT, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_booking_special_request(UUID, UUID, UUID, TEXT, TIMESTAMPTZ, TEXT, TEXT, INT) FROM anon;
GRANT EXECUTE ON FUNCTION public.save_booking_special_request(UUID, UUID, UUID, TEXT, TIMESTAMPTZ, TEXT, TEXT, INT) TO authenticated;
REVOKE ALL ON FUNCTION public.save_booking_ops_note(UUID, UUID, UUID, TEXT, TEXT, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_booking_ops_note(UUID, UUID, UUID, TEXT, TEXT, INT) FROM anon;
GRANT EXECUTE ON FUNCTION public.save_booking_ops_note(UUID, UUID, UUID, TEXT, TEXT, INT) TO authenticated;
REVOKE ALL ON FUNCTION public.set_booking_invoice_status(UUID, UUID, TEXT, DATE, TEXT, TEXT, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_booking_invoice_status(UUID, UUID, TEXT, DATE, TEXT, TEXT, INT) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_booking_invoice_status(UUID, UUID, TEXT, DATE, TEXT, TEXT, INT) TO authenticated;
REVOKE ALL ON FUNCTION public.get_booking_ops_settings(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_booking_ops_settings(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_booking_ops_settings(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.set_booking_ops_settings(UUID, DATE, TEXT, TEXT, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_booking_ops_settings(UUID, DATE, TEXT, TEXT, INT) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_booking_ops_settings(UUID, DATE, TEXT, TEXT, INT) TO authenticated;
REVOKE ALL ON FUNCTION public.confirm_property_guest_times(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.confirm_property_guest_times(UUID, UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.confirm_property_guest_times(UUID, UUID) TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. KVKK silme: govde phase119'dan birebir; yalniz "phase145" blogu eklendi.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.erase_guest_personal_data(p_tenant_id UUID, p_guest_id UUID, p_confirm TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_anon CONSTANT TEXT := 'Silinmiş misafir';
    v_guest    public.guests%ROWTYPE;
    v_phone    TEXT;
    v_email    TEXT;
    v_bookings UUID[];
    v_leads    UUID[];
    v_ids      TEXT[];
    v_names    TEXT[];
    v_name     TEXT;
    c_book INT := 0; c_lead INT := 0; c_msg INT := 0; c_notif INT := 0;
BEGIN
    -- Yetki kayit aramadan once (CLAUDE.md 7); NULL rol izin degildir.
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED: Oturum acilmamis.' USING ERRCODE = '28000';
    END IF;
    IF NOT COALESCE(public.can_manage_tenant(p_tenant_id), false) THEN
        RAISE EXCEPTION 'FORBIDDEN_ROLE: Misafir verisini silme yetkiniz yok.' USING ERRCODE = '42501';
    END IF;
    IF p_confirm IS DISTINCT FROM 'MISAFIRI SIL' THEN
        RAISE EXCEPTION 'CONFIRMATION_REQUIRED: Onay metni MISAFIRI SIL olmali.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_guest FROM public.guests WHERE id = p_guest_id AND tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'GUEST_NOT_FOUND: Misafir bulunamadi.' USING ERRCODE = 'P0002';
    END IF;

    v_phone := NULLIF(public.fn_normalize_phone(v_guest.phone), '');
    v_email := NULLIF(lower(btrim(COALESCE(v_guest.email, ''))), '');

    SELECT COALESCE(array_agg(b.id), '{}'::UUID[]),
           COALESCE(array_agg(DISTINCT btrim(b.guest_name)) FILTER (WHERE length(btrim(COALESCE(b.guest_name, ''))) >= 3), '{}'::TEXT[])
      INTO v_bookings, v_names
      FROM public.bookings b
     WHERE b.tenant_id = p_tenant_id
       AND (b.primary_guest_id = p_guest_id
            OR (v_phone IS NOT NULL AND public.fn_normalize_phone(b.guest_phone) = v_phone));

    SELECT COALESCE(array_agg(l.id), '{}'::UUID[])
      INTO v_leads
      FROM public.leads l
     WHERE l.tenant_id = p_tenant_id
       AND ((v_phone IS NOT NULL AND public.fn_normalize_phone(l.guest_phone) = v_phone)
            OR (v_email IS NOT NULL AND lower(btrim(COALESCE(l.guest_email, ''))) = v_email)
            OR l.converted_booking_id = ANY(v_bookings));

    SELECT v_names || COALESCE(array_agg(DISTINCT btrim(l.guest_name)) FILTER (WHERE length(btrim(COALESCE(l.guest_name, ''))) >= 3), '{}'::TEXT[])
      INTO v_names FROM public.leads l WHERE l.id = ANY(v_leads);
    v_name := btrim(concat_ws(' ', v_guest.first_name, v_guest.last_name));
    IF length(v_name) >= 3 THEN v_names := v_names || v_name; END IF;
    v_names := ARRAY(SELECT DISTINCT x FROM unnest(v_names) x WHERE x IS NOT NULL AND x <> v_anon ORDER BY 1 DESC);

    SELECT ARRAY(SELECT x::TEXT FROM unnest(v_bookings) x UNION ALL SELECT y::TEXT FROM unnest(v_leads) y) INTO v_ids;

    -- Korumalar yalniz bu islem icin askiya alinir; asagidaki guncellemeler
    -- yalniz kisisel alanlara dokunur (tutar, tarih, durum, mulk degismez).
    PERFORM set_config('lexbnb.tenant_reset', 'on', true);

    DELETE FROM public.user_notifications n
     WHERE n.tenant_id = p_tenant_id
       AND EXISTS (SELECT 1 FROM unnest(v_ids) x
                    WHERE position(x IN COALESCE(n.event_key, '')) > 0 OR position(x IN COALESCE(n.deep_link, '')) > 0);
    GET DIAGNOSTICS c_notif = ROW_COUNT;

    -- phase119: planli mesaj defteri kaldirildi; mesaj sayisi 0 kalir (sozlesme ayni).
    c_msg := 0;

    UPDATE public.booking_payments SET note = NULL
     WHERE tenant_id = p_tenant_id AND booking_id = ANY(v_bookings) AND note IS NOT NULL;

    -- phase145: rezervasyon takibinin kisisel alanlari. Ozel istek ve notlar
    -- serbest metin (ad, saglik, aile bilgisi icerebilir): silinir. Misafir
    -- degerlendirmesi ve notu kisiye dairdir: silinir. Fatura notu bosalir.
    -- Ev hazir / yorum talebi / temizlik / fatura durumu kisisel degildir, kalir.
    DELETE FROM public.booking_special_requests WHERE tenant_id = p_tenant_id AND booking_id = ANY(v_bookings);
    DELETE FROM public.booking_ops_notes WHERE tenant_id = p_tenant_id AND booking_id = ANY(v_bookings);
    UPDATE public.booking_ops_status
       SET guest_rating = NULL, guest_rating_note = NULL, rating_changed_at = NULL, rating_changed_by = NULL
     WHERE tenant_id = p_tenant_id AND booking_id = ANY(v_bookings)
       AND (guest_rating IS NOT NULL OR guest_rating_note IS NOT NULL);
    DELETE FROM public.booking_ops_events
     WHERE tenant_id = p_tenant_id AND booking_id = ANY(v_bookings) AND kind IN ('RATING', 'REQUEST', 'NOTE');
    UPDATE public.booking_invoice_status SET note = NULL
     WHERE tenant_id = p_tenant_id AND booking_id = ANY(v_bookings) AND note IS NOT NULL;

    FOREACH v_name IN ARRAY v_names LOOP
        UPDATE public.cleaning_tasks SET description = replace(description, v_name, v_anon)
         WHERE tenant_id = p_tenant_id AND booking_id = ANY(v_bookings) AND position(v_name IN COALESCE(description, '')) > 0;
        UPDATE public.expenses SET description = replace(description, v_name, v_anon)
         WHERE tenant_id = p_tenant_id AND booking_id = ANY(v_bookings) AND position(v_name IN COALESCE(description, '')) > 0;
        UPDATE public.maintenance_tickets SET title = replace(title, v_name, v_anon), description = replace(description, v_name, v_anon)
         WHERE tenant_id = p_tenant_id AND booking_id = ANY(v_bookings)
           AND (position(v_name IN COALESCE(title, '')) > 0 OR position(v_name IN COALESCE(description, '')) > 0);
        UPDATE public.operational_tasks SET title = replace(title, v_name, v_anon), description = replace(description, v_name, v_anon),
               evidence_note = replace(evidence_note, v_name, v_anon)
         WHERE tenant_id = p_tenant_id AND booking_id = ANY(v_bookings)
           AND (position(v_name IN COALESCE(title, '')) > 0 OR position(v_name IN COALESCE(description, '')) > 0
                OR position(v_name IN COALESCE(evidence_note, '')) > 0);
    END LOOP;

    UPDATE public.bookings
       SET guest_name = v_anon, guest_phone = NULL, notes = NULL, primary_guest_id = NULL
     WHERE tenant_id = p_tenant_id AND id = ANY(v_bookings);
    GET DIAGNOSTICS c_book = ROW_COUNT;

    UPDATE public.leads
       SET guest_name = v_anon, guest_phone = NULL, guest_email = NULL, notes = NULL
     WHERE tenant_id = p_tenant_id AND id = ANY(v_leads);
    GET DIAGNOSTICS c_lead = ROW_COUNT;

    DELETE FROM public.guests WHERE id = p_guest_id AND tenant_id = p_tenant_id;

    PERFORM set_config('lexbnb.tenant_reset', 'off', true);

    INSERT INTO public.guest_erasure_log (tenant_id, erased_by, booking_count, lead_count, message_count, notification_count)
    VALUES (p_tenant_id, auth.uid(), c_book, c_lead, c_msg, c_notif);

    RETURN jsonb_build_object('success', true, 'bookings', c_book, 'leads', c_lead,
                              'messages', c_msg, 'notifications', c_notif);
END;
$$;

REVOKE ALL ON FUNCTION public.erase_guest_personal_data(UUID, UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.erase_guest_personal_data(UUID, UUID, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.erase_guest_personal_data(UUID, UUID, TEXT) TO authenticated;

-- -----------------------------------------------------------------------------
-- Dogrulama
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['booking_ops_settings', 'booking_ops_status', 'booking_special_requests', 'booking_ops_notes', 'booking_ops_events'] LOOP
        IF has_table_privilege('anon', 'public.' || v_t, 'SELECT') THEN
            RAISE EXCEPTION 'PHASE145_ANON_CAN_READ %', v_t;
        END IF;
        IF has_table_privilege('authenticated', 'public.' || v_t, 'INSERT')
           OR has_table_privilege('authenticated', 'public.' || v_t, 'UPDATE')
           OR has_table_privilege('authenticated', 'public.' || v_t, 'DELETE') THEN
            RAISE EXCEPTION 'PHASE145_CLIENT_CAN_WRITE %', v_t;
        END IF;
        IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('public.' || v_t)::regclass) THEN
            RAISE EXCEPTION 'PHASE145_RLS_OFF %', v_t;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_tenant_id_immutable' AND tgrelid = ('public.' || v_t)::regclass) THEN
            RAISE EXCEPTION 'PHASE145_TENANT_TRIGGER_MISSING %', v_t;
        END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'property_guest_settings'
               AND column_name IN ('check_in_time', 'check_out_time') AND column_default IS NOT NULL) THEN
        RAISE EXCEPTION 'PHASE145_TIME_DEFAULT_STILL_PRESENT';
    END IF;
    IF has_function_privilege('anon', 'public.set_booking_ops_status(uuid, uuid, text, text, text, integer)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.set_booking_invoice_status(uuid, uuid, text, date, text, text, integer)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.fn_booking_ops_event(uuid, uuid, uuid, uuid, text, text, text, text)', 'EXECUTE') THEN
        RAISE EXCEPTION 'PHASE145_FUNCTION_GRANT';
    END IF;
    IF position('booking_special_requests' IN pg_get_functiondef('public.erase_guest_personal_data(uuid, uuid, text)'::regprocedure)) = 0 THEN
        RAISE EXCEPTION 'PHASE145_ERASURE_NOT_EXTENDED';
    END IF;
    RAISE NOTICE 'PHASE 145 OK — rezervasyon takibi yazma, gecmis, fatura notu, saat varsayilani.';
END;
$$;

INSERT INTO public.schema_migrations(version, name)
VALUES (145, 'phase145_booking_ops_tracking')
ON CONFLICT (version) DO NOTHING;

COMMIT;
