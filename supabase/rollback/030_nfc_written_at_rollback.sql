-- Rollback 030: hapus catatan penulisan tag NFC.
-- Kode /admin/nfc tetap jalan tanpa kolom ini (progres tidak tersimpan di server).

BEGIN;

ALTER TABLE public.serial_numbers DROP COLUMN IF EXISTS nfc_tag_uid;
ALTER TABLE public.serial_numbers DROP COLUMN IF EXISTS nfc_written_at;

COMMIT;
