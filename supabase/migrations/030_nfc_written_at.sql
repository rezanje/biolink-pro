-- 030: Catat serial mana yang link-nya sudah ditulis ke tag NFC fisik
-- (fitur "Tulis NFC massal" di /admin/nfc). Hanya ditulis lewat API admin
-- (service role), jadi tidak butuh aturan RLS baru.
--
--   serial_numbers.nfc_written_at  kapan link terakhir ditulis ke tag
--   serial_numbers.nfc_tag_uid     UID tag fisik (kalau terbaca oleh browser)
--
-- Rollback: supabase/rollback/030_nfc_written_at_rollback.sql

BEGIN;

ALTER TABLE public.serial_numbers ADD COLUMN IF NOT EXISTS nfc_written_at timestamptz;
ALTER TABLE public.serial_numbers ADD COLUMN IF NOT EXISTS nfc_tag_uid text;

COMMIT;
