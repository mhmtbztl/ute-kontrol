-- =============================================================================
-- LEXBNB PHASE 137 — TCMB DOVIZ KURLARI (DOVIZLI REZERVASYON, ASAMA 2)
-- =============================================================================
-- Kullanici (16.12.2026): "dovizi direkt internetten cekemez miyiz? hesaba
-- yattigindaki kurla hesaplayabiliriz".
--
-- Tarayici TCMB'ye baglanamaz (CSP connect-src yalniz Supabase; TCMB CORS
-- vermez). Kurlari zamanlanmis worker (scripts/fx_rates_worker.js, GitHub
-- Actions, service_role) TCMB gunluk bulteninden bu tabloya yazar; istemci
-- yalniz OKUR. Tablo isletmeye ait degildir (tenant_id yok): herkese ayni
-- referans veri. Bu yuzden kiraci sifirlama/yedek listelerine girmez.
--
-- Kur turu: TCMB doviz ALIS (ForexBuying) — dovizle tahsil edilen gelirin TL
-- karsiligi icin kullanilan kur. Hafta sonu ve tatilde bulten yoktur; istemci
-- tarihten onceki en yakin bulteni kullanir ve bulten tarihini yazar.
-- Kur yoksa istemci uydurmaz: alan bos kalir, elle girilir (Asama 1).
-- =============================================================================

BEGIN;

CREATE TABLE public.fx_rates (
    bulletin_date DATE          NOT NULL,
    currency      CHAR(3)       NOT NULL CHECK (currency IN ('EUR', 'USD', 'GBP')),
    forex_buying  NUMERIC(14,6) NOT NULL CHECK (forex_buying > 0),
    forex_selling NUMERIC(14,6) CHECK (forex_selling IS NULL OR forex_selling > 0),
    source        TEXT          NOT NULL DEFAULT 'TCMB' CHECK (source = 'TCMB'),
    fetched_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    PRIMARY KEY (bulletin_date, currency)
);

COMMENT ON TABLE public.fx_rates IS 'TCMB gunluk kur bulteni (doviz alis/satis). Worker yazar (service_role), oturumlu kullanici okur. Isletmeye ait degildir.';

ALTER TABLE public.fx_rates ENABLE ROW LEVEL SECURITY;

-- Okuma: oturumu olan herkes (referans veri). Yazma politikasi YOK: yalniz
-- service_role (RLS'i atlar) yazar.
CREATE POLICY fx_rates_read ON public.fx_rates FOR SELECT TO authenticated USING (true);

REVOKE ALL ON TABLE public.fx_rates FROM PUBLIC;
REVOKE ALL ON TABLE public.fx_rates FROM anon;
REVOKE ALL ON TABLE public.fx_rates FROM authenticated;
GRANT SELECT ON TABLE public.fx_rates TO authenticated;

-- -----------------------------------------------------------------------------
-- Dogrulama
-- -----------------------------------------------------------------------------
DO $verify$
BEGIN
    IF to_regclass('public.fx_rates') IS NULL THEN
        RAISE EXCEPTION 'PHASE137_TABLE_MISSING';
    END IF;
    IF has_table_privilege('anon', 'public.fx_rates', 'SELECT') THEN
        RAISE EXCEPTION 'PHASE137_ANON_CAN_READ';
    END IF;
    IF has_table_privilege('authenticated', 'public.fx_rates', 'INSERT')
       OR has_table_privilege('authenticated', 'public.fx_rates', 'UPDATE')
       OR has_table_privilege('authenticated', 'public.fx_rates', 'DELETE') THEN
        RAISE EXCEPTION 'PHASE137_AUTHENTICATED_CAN_WRITE';
    END IF;
    IF NOT has_table_privilege('authenticated', 'public.fx_rates', 'SELECT') THEN
        RAISE EXCEPTION 'PHASE137_AUTHENTICATED_CANNOT_READ';
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.fx_rates'::regclass) THEN
        RAISE EXCEPTION 'PHASE137_RLS_OFF';
    END IF;
    RAISE NOTICE 'PHASE 137 OK — TCMB kur tablosu (salt okunur, worker yazar).';
END
$verify$;

INSERT INTO public.schema_migrations(version, name)
VALUES (137, 'phase137_fx_rates')
ON CONFLICT (version) DO NOTHING;

COMMIT;
