import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Kolom dari migrasi 030 belum ada? Membaca kolom yang hilang ditolak Postgres
 * (42703), tapi menulisnya ditolak lebih dulu oleh PostgREST (PGRST204).
 */
export const isMissingColumn = (error: { code?: string } | null | undefined) =>
    error?.code === '42703' || error?.code === 'PGRST204'

/**
 * Tandai link sebagai sudah dipakai sebelum kartunya dilepas dari pemiliknya.
 * Serial yang pernah aktif sudah ada di kartu fisik; tanpa tanda ini, setelah
 * dilepas ia terlihat seperti link baru dan bisa ikut export vendor.
 */
export async function markUsedBeforeDetach(admin: SupabaseClient, column: 'id' | 'owner_id', value: string) {
    const { error } = await admin.from('serial_numbers')
        .update({ nfc_written_at: new Date().toISOString() })
        .eq(column, value).eq('is_claimed', true).is('nfc_written_at', null)
    if (error && !isMissingColumn(error)) console.error('Gagal menandai link NFC sebelum dilepas:', error)
}
