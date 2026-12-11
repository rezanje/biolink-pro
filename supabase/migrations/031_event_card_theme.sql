-- 031: Tema kartu edisi event, dikunci selama periode event.
-- Butuh 022 dan 026 sudah jalan. Kode aplikasi (tema event) ikut dirilis
-- bersamaan; urutan aman: migrasi dulu, baru kode.
--
--   * events.card_template: tema kartu peserta event. Kosong = tanpa tema.
--   * events.theme_locked_until: sampai kapan tema dikunci. Selama terkunci,
--     kartu publik peserta selalu tampil dengan tema event (seperti tema
--     perusahaan). Setelah lewat, kartu kembali ke tema pilihan pemiliknya.
--     Kosong = tema tidak dikunci.
--   * events.badge_label: tulisan badge edisi di kartu (permanen). Kosong =
--     "Edisi <nama event>".
--   * profiles.event_id: event dari kartu/jam yang diklaim. Diisi otomatis
--     saat klaim; hanya super admin / server yang bisa mengubahnya.
--   * nfc_public_event(): data tampilan event untuk halaman publik (tabel
--     events sendiri tetap tertutup untuk anon/authenticated).
--   * Profil yang sudah mengklaim serial event sebelum migrasi ini ikut
--     ditandai.
--
-- Satu transaksi. Rollback: supabase/rollback/031_event_card_theme_rollback.sql

BEGIN;

ALTER TABLE public.events
    ADD COLUMN IF NOT EXISTS card_template text,
    ADD COLUMN IF NOT EXISTS theme_locked_until timestamptz,
    ADD COLUMN IF NOT EXISTS badge_label text;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'events_badge_label_length' AND conrelid = 'public.events'::regclass) THEN
        ALTER TABLE public.events ADD CONSTRAINT events_badge_label_length CHECK (badge_label IS NULL OR length(badge_label) <= 60);
    END IF;
END $$;

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS event_id uuid REFERENCES public.events(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS profiles_event_idx ON public.profiles(event_id);

-- Penanda event hanya diatur server (klaim) atau super admin. Perubahan dari
-- pihak lain diabaikan diam-diam, sama seperti tema perusahaan.
CREATE OR REPLACE FUNCTION public.nfc_guard_profile_event()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
    IF current_user IN ('anon', 'authenticated') AND NOT public.nfc_is_super_admin() THEN
        IF TG_OP = 'INSERT' THEN
            NEW.event_id := NULL;
        ELSE
            NEW.event_id := OLD.event_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS nfc_guard_profile_event ON public.profiles;
CREATE TRIGGER nfc_guard_profile_event
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.nfc_guard_profile_event();

-- Hanya kolom tampilan; aman dibaca siapa saja.
CREATE OR REPLACE FUNCTION public.nfc_public_event(p_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT jsonb_build_object('id', e.id, 'name', e.name, 'card_template', e.card_template,
        'theme_locked_until', e.theme_locked_until, 'badge_label', e.badge_label)
    FROM public.events e
    WHERE e.id = p_id;
$$;

REVOKE ALL ON FUNCTION public.nfc_public_event(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.nfc_public_event(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.nfc_after_claim(p_user_id uuid, p_serial_id uuid, p_new_claim boolean)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    v_bundle uuid;
    v_bundle_count int := 0;
    v_bundle_ids uuid[];
    v_editions text[];
    v_promo jsonb;
    v_slug text;
    v_company uuid;
    v_event uuid;
BEGIN
    SELECT bundle_id INTO v_bundle FROM public.serial_numbers WHERE id = p_serial_id;

    IF v_bundle IS NOT NULL THEN
        WITH c AS (
            UPDATE public.serial_numbers
            SET is_claimed = true, owner_id = p_user_id, claimed_at = now()
            WHERE bundle_id = v_bundle AND id <> p_serial_id
              AND is_claimed IS NOT TRUE AND owner_id IS NULL
            RETURNING id
        )
        SELECT count(*), coalesce(array_agg(id), '{}') INTO v_bundle_count, v_bundle_ids FROM c;

        FOR i IN 1 .. coalesce(array_length(v_bundle_ids, 1), 0) LOOP
            PERFORM public.nfc_log_claim(v_bundle_ids[i], p_user_id);
        END LOOP;
    END IF;

    PERFORM public.nfc_ensure_profile(p_user_id);

    -- Kartu/jam yang dibuat untuk perusahaan (B2B): pemiliknya otomatis jadi
    -- anggota perusahaan itu dan tier B2B. Profil yang sudah terikat ke
    -- perusahaan lain tidak dipindah.
    IF p_new_claim THEN
        SELECT company_id INTO v_company FROM public.serial_numbers WHERE id = p_serial_id;
        IF v_company IS NOT NULL THEN
            UPDATE public.profiles
            SET company_id = v_company, tier = 'B2B'
            WHERE user_id = p_user_id AND (company_id IS NULL OR company_id = v_company);
        END IF;
    END IF;

    -- Kartu/jam edisi event: profil ditandai event itu (tema dikunci selama
    -- periode event, badge edisi permanen). Klaim event terbaru yang menang.
    IF p_new_claim THEN
        SELECT s.event_id INTO v_event FROM public.serial_numbers s
        WHERE (s.id = p_serial_id OR (v_bundle IS NOT NULL AND s.bundle_id = v_bundle AND s.owner_id = p_user_id))
          AND s.event_id IS NOT NULL
        ORDER BY (s.id = p_serial_id) DESC
        LIMIT 1;
        IF v_event IS NOT NULL THEN
            UPDATE public.profiles SET event_id = v_event WHERE user_id = p_user_id;
        END IF;
    END IF;

    SELECT ARRAY(
        SELECT DISTINCT e FROM (
            SELECT jsonb_array_elements_text(public.nfc_json_array(p.special_editions)) e FROM public.profiles p WHERE p.user_id = p_user_id
            UNION SELECT p.special_edition FROM public.profiles p WHERE p.user_id = p_user_id
            UNION SELECT jsonb_array_elements_text(public.nfc_json_array(s.special_editions)) FROM public.serial_numbers s
                  WHERE s.id = p_serial_id OR (v_bundle IS NOT NULL AND s.bundle_id = v_bundle AND s.owner_id = p_user_id)
            UNION SELECT s.special_edition FROM public.serial_numbers s
                  WHERE s.id = p_serial_id OR (v_bundle IS NOT NULL AND s.bundle_id = v_bundle AND s.owner_id = p_user_id)
        ) t WHERE e IS NOT NULL AND e <> '' ORDER BY e
    ) INTO v_editions;

    IF cardinality(v_editions) > 0 THEN
        UPDATE public.profiles
        SET special_editions = to_jsonb(v_editions),
            special_edition = coalesce(special_edition, v_editions[1])
        WHERE user_id = p_user_id;
    END IF;

    IF p_new_claim THEN
        v_promo := public.nfc_apply_promo(p_user_id, p_serial_id);
    END IF;
    SELECT slug INTO v_slug FROM public.profiles WHERE user_id = p_user_id;

    RETURN jsonb_build_object('bundle_claimed', v_bundle_count, 'promo', v_promo, 'slug', v_slug);
END;
$$;

REVOKE ALL ON FUNCTION public.nfc_after_claim(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;

-- Tandai profil yang sudah mengklaim serial event (klaim terbaru menang).
UPDATE public.profiles p
SET event_id = latest.event_id
FROM (
    SELECT DISTINCT ON (s.owner_id) s.owner_id, s.event_id
    FROM public.serial_numbers s
    WHERE s.event_id IS NOT NULL AND s.is_claimed AND s.owner_id IS NOT NULL
    ORDER BY s.owner_id, s.claimed_at DESC NULLS LAST
) latest
WHERE p.user_id = latest.owner_id AND p.event_id IS NULL;

COMMIT;
