-- Lexbnb phase143 — takvim esitleme (kullanici, 21.12.2026).
--
-- "Bunu her seferinde indirip yapmam lazim ... gunluk olarak yeni
-- rezervasyonlar geliyor veya iptaller geliyor." Her mulkun Google Takvim
-- "iCal bicimindeki gizli adresi" bir kez kaydedilir; LexBnB takvimi kendisi
-- okur.
--
-- Bolunmus is:
--   * OKUMA sunucudadir: Google bu adresi tarayicidan okutmaz (CORS). Zamanli
--     worker (scripts/run_calendar_sync_worker.js, service_role) her takvimi
--     indirip ics_text'e yazar. Worker REZERVASYON YAZMAZ.
--   * YAZMA istemcidedir ve bugunku ice aktarma yolundan gecer (mukerrer
--     engeli, kapali donem, tahsilat kurali, geri alma — phase35/141). Ikinci
--     bir yazma yolu acilmadi, bilerek.
--
-- Kurallar (kullanici kararlari 21.12.2026):
--   * import_from: bu tarihten ONCE girisi olan etkinlik hic alinmaz ve
--     kontrol listesine de dusmez ("Aralik'tan baslasin").
--   * auto_import: ilk aktarim onizlemeyle onaylanana kadar kapali; takvim
--     adresi degisirse yeniden kapanir.
--   * Iptal ve tarih degisikligi kendiliginden UYGULANMAZ; istemci "Kontrol
--     et" listesinde gosterir. Yoksayilanlar dismissed_reviews'da durur.
--
-- Gizli adres bir anahtardir (adresi bilen takvimi, misafir telefonlari
-- dahil, okur): tablo yalniz yonetim rolune acik. Takvim icerigi (ics_text,
-- durum) yalniz service_role tarafindan yazilir — sutun yetkisi.
-- Adres yalniz Google Takvim iCal adresi olabilir: worker baska sunucuya
-- istek atmaz.

BEGIN;

CREATE TABLE public.calendar_feeds (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id         UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    property_id       UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
    feed_url          TEXT NOT NULL CHECK (
        length(feed_url) <= 1000
        AND feed_url ~ '^https://calendar\.google\.com/calendar/ical/[A-Za-z0-9%._@+-]+/(private-[A-Za-z0-9]+|public)/basic\.ics$'
    ),
    import_from       DATE NOT NULL,
    auto_import       BOOLEAN NOT NULL DEFAULT false,
    is_active         BOOLEAN NOT NULL DEFAULT true,
    dismissed_reviews JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (
        jsonb_typeof(dismissed_reviews) = 'array' AND jsonb_array_length(dismissed_reviews) <= 2000
    ),
    -- Yalniz worker (service_role) yazar:
    ics_text          TEXT CHECK (ics_text IS NULL OR octet_length(ics_text) <= 5242880),
    ics_hash          TEXT,
    last_fetched_at   TIMESTAMPTZ,
    last_changed_at   TIMESTAMPTZ,
    last_status       TEXT CHECK (last_status IS NULL OR last_status IN ('OK', 'ERROR')),
    last_error        TEXT CHECK (last_error IS NULL OR length(last_error) <= 500),
    created_by        UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_calendar_feeds_property UNIQUE (tenant_id, property_id)
);

CREATE INDEX calendar_feeds_active_idx ON public.calendar_feeds(is_active, last_fetched_at);

-- Mulk ayni kiracida; adres degisirse eski takvimin icerigi silinir ve
-- otomatik ekleme kapanir (yeni takvim once onizlenir).
CREATE OR REPLACE FUNCTION public.guard_calendar_feed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public.properties p WHERE p.id = NEW.property_id AND p.tenant_id = NEW.tenant_id
    ) THEN
        RAISE EXCEPTION 'CROSS_TENANT_PROPERTY: Mulk bu isletmeye ait degil.' USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW.feed_url IS DISTINCT FROM OLD.feed_url OR NEW.property_id IS DISTINCT FROM OLD.property_id) THEN
        NEW.ics_text := NULL;
        NEW.ics_hash := NULL;
        NEW.last_fetched_at := NULL;
        NEW.last_changed_at := NULL;
        NEW.last_status := NULL;
        NEW.last_error := NULL;
        NEW.auto_import := false;
        NEW.dismissed_reviews := '[]'::jsonb;
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_calendar_feed() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_calendar_feed() FROM anon;

CREATE TRIGGER calendar_feed_guard
    BEFORE INSERT OR UPDATE ON public.calendar_feeds
    FOR EACH ROW EXECUTE FUNCTION public.guard_calendar_feed();

DROP TRIGGER IF EXISTS trg_tenant_id_immutable ON public.calendar_feeds;
CREATE TRIGGER trg_tenant_id_immutable
    BEFORE UPDATE OF tenant_id ON public.calendar_feeds
    FOR EACH ROW EXECUTE FUNCTION public.guard_tenant_id_immutable();

CREATE TRIGGER trg_set_updated_at
    BEFORE UPDATE ON public.calendar_feeds
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_guard_created_by
    BEFORE INSERT OR UPDATE OF created_by ON public.calendar_feeds
    FOR EACH ROW EXECUTE FUNCTION public.guard_created_by();

-- Yetki: yalniz yonetim (gizli adres). Worker sutunlari istemciye kapali.
ALTER TABLE public.calendar_feeds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.calendar_feeds FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.calendar_feeds TO authenticated;
GRANT INSERT (tenant_id, property_id, feed_url, import_from, auto_import, is_active, dismissed_reviews)
    ON TABLE public.calendar_feeds TO authenticated;
GRANT UPDATE (feed_url, import_from, auto_import, is_active, dismissed_reviews)
    ON TABLE public.calendar_feeds TO authenticated;
GRANT ALL ON TABLE public.calendar_feeds TO service_role;

CREATE POLICY calendar_feeds_select ON public.calendar_feeds FOR SELECT TO authenticated
    USING (public.can_manage_tenant(tenant_id));
CREATE POLICY calendar_feeds_insert ON public.calendar_feeds FOR INSERT TO authenticated
    WITH CHECK (public.can_manage_tenant(tenant_id));
CREATE POLICY calendar_feeds_update ON public.calendar_feeds FOR UPDATE TO authenticated
    USING (public.can_manage_tenant(tenant_id)) WITH CHECK (public.can_manage_tenant(tenant_id));
CREATE POLICY calendar_feeds_delete ON public.calendar_feeds FOR DELETE TO authenticated
    USING (public.can_manage_tenant(tenant_id));

-- -----------------------------------------------------------------------------
-- Dogrulama
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF has_table_privilege('anon', 'public.calendar_feeds', 'SELECT') THEN
        RAISE EXCEPTION 'PHASE143_ANON_CAN_READ';
    END IF;
    IF has_column_privilege('authenticated', 'public.calendar_feeds', 'ics_text', 'UPDATE')
       OR has_column_privilege('authenticated', 'public.calendar_feeds', 'ics_text', 'INSERT')
       OR has_column_privilege('authenticated', 'public.calendar_feeds', 'last_status', 'UPDATE') THEN
        RAISE EXCEPTION 'PHASE143_SNAPSHOT_WRITABLE_BY_CLIENT';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_tenant_id_immutable'
                   AND tgrelid = 'public.calendar_feeds'::regclass) THEN
        RAISE EXCEPTION 'PHASE143_TENANT_TRIGGER_MISSING';
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.calendar_feeds'::regclass) THEN
        RAISE EXCEPTION 'PHASE143_RLS_OFF';
    END IF;
    RAISE NOTICE 'PHASE 143 OK';
END;
$$;

INSERT INTO public.schema_migrations(version, name)
VALUES (143, 'phase143_calendar_feeds')
ON CONFLICT (version) DO NOTHING;

COMMIT;
