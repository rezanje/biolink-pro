import { NextResponse } from 'next/server'
import { adminSession } from '@/lib/admin-session'
import { isMissingColumn } from '@/lib/nfc-tracking'

// Daftar serial untuk penulisan NFC massal (/admin/nfc) + penanda "sudah ditulis".
// Lewat service role karena serial yang belum diklaim tidak terlihat oleh RLS admin perusahaan.

const BASE_COLUMNS = 'id, serial_uuid, created_at, device_type_id, event_id, company_id, bundle_id, is_claimed'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_BULK = 5000
const CHUNK = 100

async function authorize() {
    const session = await adminSession()
    if (!session) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
    if (session.actor.role !== 'super_admin' && session.actor.role !== 'company_admin') {
        return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
    }
    if (session.actor.role === 'company_admin' && !session.actor.companyId) {
        return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
    }
    return { session }
}

export async function GET() {
    try {
        const { session, error } = await authorize()
        if (error) return error
        const { admin, actor } = session

        const query = (columns: string) => {
            let q = admin.from('serial_numbers').select(columns).order('created_at', { ascending: false }).limit(5000)
            if (actor.role === 'company_admin') q = q.eq('company_id', actor.companyId)
            return q
        }

        let tracking = true
        let result = await query(`${BASE_COLUMNS}, nfc_written_at`)
        if (isMissingColumn(result.error)) {
            // Migrasi 030 belum dijalankan: tetap bisa menulis, hanya progres tidak tersimpan.
            tracking = false
            result = await query(BASE_COLUMNS)
        }
        if (result.error) return NextResponse.json({ error: 'Gagal memuat serial' }, { status: 500 })

        const { data: devices } = await admin.from('device_types').select('id, name')
        return NextResponse.json({
            role: actor.role,
            tracking,
            serials: result.data,
            device_types: devices || [],
        })
    } catch (e) {
        console.error('NFC serial list error:', e)
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
}

export async function POST(req: Request) {
    try {
        const { session, error } = await authorize()
        if (error) return error
        const { admin, actor } = session

        const { serial_id, serial_ids, tag_uid, reset, claim, allow_activated, if_written_at } = await req.json()

        // Kunci massal (export vendor / salin semua): hanya link yang belum ditulis
        // dan belum diaktifkan yang ikut. Syaratnya ada di UPDATE, jadi dua
        // permintaan bersamaan tidak bisa mendapat link yang sama.
        if (Array.isArray(serial_ids)) {
            const releasing = reset === true && typeof if_written_at === 'string'
            if ((claim !== true && !releasing) || !serial_ids.length || serial_ids.length > MAX_BULK
                || !serial_ids.every(id => typeof id === 'string' && UUID_RE.test(id))) {
                return NextResponse.json({ error: 'Invalid serial_ids' }, { status: 400 })
            }
            // Lepas kunci massal yang tidak jadi dipakai (mis. gagal menyalin).
            if (releasing) {
                for (let i = 0; i < serial_ids.length; i += CHUNK) {
                    let q = admin.from('serial_numbers').update({ nfc_written_at: null, nfc_tag_uid: null })
                        .in('id', serial_ids.slice(i, i + CHUNK)).eq('nfc_written_at', if_written_at)
                    if (actor.role === 'company_admin') q = q.eq('company_id', actor.companyId)
                    const { error: releaseError } = await q
                    if (releaseError) return NextResponse.json({ error: 'Gagal melepas link' }, { status: 500 })
                }
                return NextResponse.json({ ok: true })
            }
            const writtenAt = new Date().toISOString()
            const claimed: string[] = []
            for (let i = 0; i < serial_ids.length; i += CHUNK) {
                let q = admin.from('serial_numbers').update({ nfc_written_at: writtenAt, nfc_tag_uid: null })
                    .in('id', serial_ids.slice(i, i + CHUNK)).is('nfc_written_at', null).eq('is_claimed', false)
                if (actor.role === 'company_admin') q = q.eq('company_id', actor.companyId)
                const { data, error: bulkError } = await q.select('id')
                if (bulkError) {
                    // Lepas lagi yang sudah terkunci supaya tidak ada link yang hangus.
                    for (let j = 0; j < claimed.length; j += CHUNK) {
                        await admin.from('serial_numbers').update({ nfc_written_at: null })
                            .in('id', claimed.slice(j, j + CHUNK)).eq('nfc_written_at', writtenAt)
                    }
                    return isMissingColumn(bulkError)
                        ? NextResponse.json({ error: 'Migrasi 030_nfc_written_at.sql belum dijalankan, link belum bisa dikunci' }, { status: 503 })
                        : NextResponse.json({ error: 'Gagal mengunci link' }, { status: 500 })
                }
                claimed.push(...(data || []).map(row => row.id as string))
            }
            return NextResponse.json({ ok: true, claimed_ids: claimed, nfc_written_at: writtenAt })
        }

        if (typeof serial_id !== 'string' || !UUID_RE.test(serial_id)) {
            return NextResponse.json({ error: 'Invalid serial_id' }, { status: 400 })
        }
        if (tag_uid != null && (typeof tag_uid !== 'string' || tag_uid.length > 64)) {
            return NextResponse.json({ error: 'Invalid tag_uid' }, { status: 400 })
        }

        let q = admin.from('serial_numbers')
            .update(reset
                ? { nfc_written_at: null, nfc_tag_uid: null }
                : { nfc_written_at: new Date().toISOString(), nfc_tag_uid: tag_uid || null })
            .eq('id', serial_id)
        if (actor.role === 'company_admin') q = q.eq('company_id', actor.companyId)
        if (claim === true) {
            q = q.is('nfc_written_at', null)
            if (allow_activated !== true) q = q.eq('is_claimed', false)
        }
        // Lepas kunci hanya kalau tandanya masih milik pemanggil.
        if (reset && typeof if_written_at === 'string') q = q.eq('nfc_written_at', if_written_at)
        const { data, error: updateError } = await q.select('id, nfc_written_at').maybeSingle()

        if (isMissingColumn(updateError)) return NextResponse.json({ ok: true, persisted: false })
        if (updateError) return NextResponse.json({ error: 'Gagal menyimpan status' }, { status: 500 })
        if (!data && claim === true) return NextResponse.json({ error: 'Link sudah dipakai' }, { status: 409 })
        if (!data) return NextResponse.json({ error: 'Serial tidak ditemukan' }, { status: 404 })
        return NextResponse.json({ ok: true, persisted: true, nfc_written_at: data.nfc_written_at })
    } catch (e) {
        console.error('NFC mark written error:', e)
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
}
