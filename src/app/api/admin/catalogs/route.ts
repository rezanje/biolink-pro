import { NextResponse } from 'next/server'
import { adminSession } from '@/lib/admin-session'
import { EVENT_CARD_TEMPLATES } from '@/lib/card-design.mjs'

const EVENT_COLUMNS = 'id, name, is_active, card_template, theme_locked_until, badge_label'

/** Kolom tema event yang dikirim (hanya yang ada di body ikut diubah). */
function eventThemeFields(body: Record<string, unknown>): { value: Record<string, string | null> } | { error: string } {
    const value: Record<string, string | null> = {}
    if ('card_template' in body) {
        const template = body.card_template
        if (template !== null && !EVENT_CARD_TEMPLATES.some((t: { id: string }) => t.id === template)) return { error: 'Tema tidak dikenal' }
        value.card_template = template as string | null
    }
    if ('theme_locked_until' in body) {
        const until = body.theme_locked_until
        if (until !== null && (typeof until !== 'string' || Number.isNaN(Date.parse(until)))) return { error: 'Tanggal kunci tema tidak valid' }
        value.theme_locked_until = until === null ? null : new Date(until as string).toISOString()
    }
    if ('badge_label' in body) {
        const badge = typeof body.badge_label === 'string' ? body.badge_label.trim() : body.badge_label
        if (badge !== null && (typeof badge !== 'string' || badge.length > 60)) return { error: 'Tulisan badge maksimal 60 karakter' }
        value.badge_label = badge || null
    }
    if (value.card_template && !value.theme_locked_until) return { error: 'Isi tanggal sampai kapan tema dikunci' }
    return { value }
}

export async function GET() {
    try {
        const session = await adminSession()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!['super_admin', 'company_admin'].includes(session.actor.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        const [devices, eventsWithTheme] = await Promise.all([
            session.admin.from('device_types').select('id, name, is_active').order('created_at'),
            session.admin.from('events').select(EVENT_COLUMNS).order('created_at'),
        ])
        // Sebelum migrasi 031 kolom tema event belum ada: tampilkan daftar event tanpa tema.
        const events = eventsWithTheme.error?.code === '42703'
            ? await session.admin.from('events').select('id, name, is_active').order('created_at')
            : eventsWithTheme
        if (devices.error || events.error) return NextResponse.json({ error: 'Gagal memuat daftar device/event. Coba refresh.' }, { status: 500 })
        return NextResponse.json({ device_types: devices.data, events: events.data })
    } catch {
        return NextResponse.json({ error: 'Gagal memuat pengaturan' }, { status: 500 })
    }
}

export async function POST(req: Request) {
    try {
        const session = await adminSession()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (session.actor.role !== 'super_admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        const body = await req.json()
        const { kind, id, name, is_active } = body
        if (!['device_types', 'events'].includes(kind) || typeof name !== 'string' || !name.trim() || name.trim().length > 100 || typeof is_active !== 'boolean') {
            return NextResponse.json({ error: 'Nama wajib diisi (maksimal 100 karakter)' }, { status: 400 })
        }
        let value: Record<string, unknown> = { name: name.trim(), is_active }
        if (kind === 'events') {
            const theme = eventThemeFields(body)
            if ('error' in theme) return NextResponse.json({ error: theme.error }, { status: 400 })
            value = { ...value, ...theme.value }
        }
        const query = id ? session.admin.from(kind).update(value).eq('id', id) : session.admin.from(kind).insert(value)
        const { data, error } = await query.select(kind === 'events' ? EVENT_COLUMNS : 'id, name, is_active').single()
        if (error) return NextResponse.json({ error: error.code === '23505' ? 'Nama sudah digunakan' : 'Gagal menyimpan pengaturan' }, { status: 400 })
        return NextResponse.json({ item: data })
    } catch {
        return NextResponse.json({ error: 'Gagal menyimpan pengaturan' }, { status: 500 })
    }
}
