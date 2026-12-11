import { NextResponse } from 'next/server'
import { adminSession } from '@/lib/admin-session'

// Daftar serial untuk penulisan NFC massal (/admin/nfc) + penanda "sudah ditulis".
// Lewat service role karena serial yang belum diklaim tidak terlihat oleh RLS admin perusahaan.

const BASE_COLUMNS = 'id, serial_uuid, created_at, device_type_id, event_id, company_id, bundle_id, is_claimed'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MISSING_COLUMN = '42703'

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
        if (result.error?.code === MISSING_COLUMN) {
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

        const { serial_id, tag_uid, reset } = await req.json()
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
        const { data, error: updateError } = await q.select('id, nfc_written_at').maybeSingle()

        if (updateError?.code === MISSING_COLUMN) return NextResponse.json({ ok: true, persisted: false })
        if (updateError) return NextResponse.json({ error: 'Gagal menyimpan status' }, { status: 500 })
        if (!data) return NextResponse.json({ error: 'Serial tidak ditemukan' }, { status: 404 })
        return NextResponse.json({ ok: true, persisted: true, nfc_written_at: data.nfc_written_at })
    } catch (e) {
        console.error('NFC mark written error:', e)
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
}
