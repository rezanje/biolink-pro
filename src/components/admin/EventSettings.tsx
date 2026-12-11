'use client'

import { useState } from 'react'
import { Palette, Sparkles } from 'lucide-react'
import type { CatalogItem } from '@/components/admin/CatalogSettings'
import { PERSONAL_CARD_TEMPLATES, lockedEventTemplate } from '@/lib/card-design.mjs'

export interface EventItem extends CatalogItem {
    card_template?: string | null
    theme_locked_until?: string | null
    badge_label?: string | null
}

const FIELD = 'w-full rounded-row bg-fill-subtle px-4 py-3 text-[13px] text-ink outline-none focus:bg-surface focus:ring-1 focus:ring-ink/15 disabled:opacity-50'
const LABEL = 'text-[11px] font-medium uppercase tracking-wider text-ink-2'
const templateName = (id?: string | null) => PERSONAL_CARD_TEMPLATES.find((t: { id: string; name: string }) => t.id === id)?.name || id

/** yyyy-mm-dd di zona waktu browser, untuk input tanggal. */
function dateInput(iso?: string | null) {
    if (!iso) return ''
    const d = new Date(iso)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const longDate = (iso: string) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })

function themeSummary(item: EventItem) {
    if (!item.card_template) return 'Tanpa tema event'
    if (lockedEventTemplate(item)) return `Tema ${templateName(item.card_template)} terkunci sampai ${longDate(item.theme_locked_until!)}`
    return `Tema ${templateName(item.card_template)} · periode kunci sudah lewat`
}

function EventRow({ item, busy, save }: { item: EventItem; busy: boolean; save: (body: Record<string, unknown>) => Promise<boolean> }) {
    const [open, setOpen] = useState(false)
    const [name, setName] = useState(item.name)
    const [template, setTemplate] = useState(item.card_template || '')
    const [until, setUntil] = useState(dateInput(item.theme_locked_until))
    const [badge, setBadge] = useState(item.badge_label || '')
    const locked = Boolean(lockedEventTemplate(item))

    const submit = async () => {
        // Terkunci sampai akhir hari yang dipilih (zona waktu admin).
        const lockedUntil = template && until ? new Date(`${until}T23:59:59`).toISOString() : null
        if (await save({ id: item.id, name, is_active: item.is_active, card_template: template || null, theme_locked_until: lockedUntil, badge_label: badge.trim() || null })) setOpen(false)
    }

    return <div className="border-t border-hairline py-3">
        <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold">{item.name}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-ink-2">
                    <Palette className="h-3 w-3 shrink-0" strokeWidth={1.8} />
                    <span className="truncate">{themeSummary(item)}</span>
                </p>
            </div>
            {locked && <span className="rounded-full bg-coral-soft px-2 py-0.5 text-[10.5px] font-medium text-coral-soft-ink">Terkunci</span>}
            <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${item.is_active ? 'bg-success-soft text-success-soft-ink' : 'bg-fill-subtle text-ink-2'}`}>{item.is_active ? 'Aktif' : 'Nonaktif'}</span>
            <button disabled={busy} onClick={() => save({ id: item.id, name: item.name, is_active: !item.is_active })} className="rounded-full bg-fill-subtle px-3.5 py-2 text-[12px] font-medium hover:bg-track disabled:opacity-50">{item.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
            <button disabled={busy} onClick={() => setOpen(!open)} aria-expanded={open} className="rounded-full bg-ink px-3.5 py-2 text-[12px] font-medium text-white disabled:opacity-50">{open ? 'Tutup' : 'Atur'}</button>
        </div>

        {open && (
            <form onSubmit={e => { e.preventDefault(); void submit() }} className="mt-3 grid gap-3 rounded-card-sm bg-fill-subtle/60 p-4 sm:grid-cols-2">
                <label className={LABEL}>Nama event
                    <input required maxLength={100} value={name} onChange={e => setName(e.target.value)} className={`${FIELD} mt-1.5 normal-case tracking-normal`} />
                </label>
                <label className={LABEL}>Tulisan badge
                    <input maxLength={60} value={badge} onChange={e => setBadge(e.target.value)} placeholder={`Edisi ${name || 'event'}`} className={`${FIELD} mt-1.5 normal-case tracking-normal`} />
                </label>
                <label className={LABEL}>Tema kartu peserta
                    <select value={template} onChange={e => setTemplate(e.target.value)} className={`${FIELD} mt-1.5 normal-case tracking-normal`}>
                        <option value="">Tanpa tema event</option>
                        {PERSONAL_CARD_TEMPLATES.map((t: { id: string; name: string }) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                </label>
                <label className={LABEL}>Tema dikunci sampai
                    <input type="date" required={Boolean(template)} disabled={!template} value={until} onChange={e => setUntil(e.target.value)} className={`${FIELD} mt-1.5 normal-case tracking-normal`} />
                </label>
                <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-ink-2 sm:col-span-2">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
                    Selama periode kunci, kartu publik semua peserta tampil dengan tema ini. Setelah lewat, kartu kembali ke tema pilihan masing-masing. Badge edisi tetap tampil selamanya.
                </p>
                <div className="flex justify-end gap-2 sm:col-span-2">
                    <button type="button" onClick={() => setOpen(false)} className="rounded-full px-4 py-2.5 text-[12.5px] font-medium text-ink-2">Batal</button>
                    <button disabled={busy || !name.trim() || (Boolean(template) && !until)} className="rounded-full bg-ink px-5 py-2.5 text-[12.5px] font-medium text-white shadow-ink disabled:opacity-40">Simpan</button>
                </div>
            </form>
        )}
    </div>
}

export function EventSettings({ items, onSaved }: { items: EventItem[]; onSaved: () => Promise<void> }) {
    const [name, setName] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const save = async (body: Record<string, unknown>) => {
        setBusy(true)
        setError('')
        try {
            const res = await fetch('/api/admin/catalogs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'events', ...body }) })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'Gagal menyimpan')
            if (!body.id) setName('')
            await onSaved()
            return true
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menyimpan')
            return false
        } finally { setBusy(false) }
    }
    return <section className="rounded-card bg-surface p-5 shadow-card">
        <h2 className="text-[15px] font-semibold">Events</h2>
        <p className="mt-1 text-[12px] text-ink-2">Tambah event, lalu atur tema kartu dan badge edisinya. Event nonaktif tetap tersimpan pada akun peserta.</p>
        <form onSubmit={e => { e.preventDefault(); void save({ name, is_active: true }) }} className="my-4 flex gap-2">
            <input aria-label="Tambah Events" placeholder="Nama event baru" required maxLength={100} value={name} onChange={e => setName(e.target.value)} className="min-w-0 flex-1 rounded-full bg-fill-subtle px-4 py-3 text-[13px] outline-none focus:bg-surface focus:ring-1 focus:ring-ink/15" />
            <button disabled={busy || !name.trim()} className="rounded-full bg-ink px-5 py-3 text-[13px] font-medium text-white shadow-ink disabled:opacity-40">Tambah</button>
        </form>
        {error && <p role="alert" className="mb-3 rounded-row bg-coral-soft px-4 py-2.5 text-[12.5px] text-coral-soft-ink">{error}</p>}
        {items.map(item => <EventRow key={`${item.id}-${item.name}-${item.card_template}-${item.theme_locked_until}-${item.badge_label}`} item={item} busy={busy} save={save} />)}
        {!items.length && <p className="text-[13px] text-ink-3">Belum ada event.</p>}
    </section>
}
