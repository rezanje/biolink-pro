'use client'

import { CalendarCheck, ChevronRight, X } from 'lucide-react'
import type { CatalogItem } from '@/components/admin/CatalogSettings'

interface EventSerial { event_id: string | null; is_claimed: boolean; claimed_at: string | null }

interface EventStat { id: string; name: string; is_active: boolean; total: number; claimed: number; lastClaimedAt: string | null }

/** Hitung aktivasi per event dari serial yang ditandai event saat dibuat. */
export function eventActivationStats<T extends EventSerial>(events: CatalogItem[], serials: T[]): EventStat[] {
    const byEvent = new Map<string, EventStat>(events.map(e => [e.id, { ...e, total: 0, claimed: 0, lastClaimedAt: null }]))
    for (const s of serials) {
        const stat = s.event_id ? byEvent.get(s.event_id) : undefined
        if (!stat) continue
        stat.total += 1
        if (!s.is_claimed) continue
        stat.claimed += 1
        if (s.claimed_at && (!stat.lastClaimedAt || s.claimed_at > stat.lastClaimedAt)) stat.lastClaimedAt = s.claimed_at
    }
    return [...byEvent.values()].filter(s => s.total > 0).sort((a, b) => Number(b.is_active) - Number(a.is_active) || b.total - a.total)
}

const percent = (s: EventStat) => Math.round((s.claimed / s.total) * 100)
const date = (iso: string) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })

export function EventActivationSummary<T extends EventSerial>({ events, serials, selectedId, onSelect }: { events: CatalogItem[]; serials: T[]; selectedId: string; onSelect: (id: string) => void }) {
    const stats = eventActivationStats(events, serials)
    if (stats.length === 0) return null
    const selected = stats.find(s => s.id === selectedId)

    return (
        <section className="mt-5 rounded-card bg-surface p-5 shadow-card">
            <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-row bg-fill-subtle text-ink-2"><CalendarCheck className="h-[18px] w-[18px]" strokeWidth={1.8} /></span>
                <div className="min-w-0 flex-1">
                    <h2 className="text-[15px] font-semibold">Aktivasi per event</h2>
                    <p className="text-[12px] text-ink-2">{selected ? 'Daftar di bawah hanya menampilkan serial event ini' : 'Pilih event untuk melihat siapa saja yang sudah aktivasi'}</p>
                </div>
                {selected && (
                    <button onClick={() => onSelect('')} className="inline-flex items-center gap-1.5 rounded-full bg-fill-subtle px-3.5 py-2 text-[12px] font-medium hover:bg-track">
                        <X className="h-3.5 w-3.5" strokeWidth={1.8} /> Semua event
                    </button>
                )}
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {(selected ? [selected] : stats).map(s => (
                    <button
                        key={s.id}
                        onClick={() => onSelect(s.id === selectedId ? '' : s.id)}
                        aria-pressed={s.id === selectedId}
                        className={`group rounded-card-sm p-4 text-left transition-colors ${s.id === selectedId ? 'bg-ink text-white shadow-ink' : 'bg-fill-subtle hover:bg-track'}`}
                    >
                        <div className="flex items-center gap-2">
                            <p className="min-w-0 flex-1 truncate text-[13px] font-semibold" title={s.name}>{s.name}</p>
                            {!s.is_active && <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${s.id === selectedId ? 'bg-white/15' : 'bg-surface text-ink-2'}`}>Nonaktif</span>}
                            {s.id !== selectedId && <ChevronRight className="h-4 w-4 text-ink-3 transition-transform group-hover:translate-x-0.5" strokeWidth={1.8} />}
                        </div>
                        <p className="mt-2 text-[22px] font-semibold leading-none tracking-[-0.03em]">
                            {s.claimed}<span className={`text-[13px] font-medium tracking-normal ${s.id === selectedId ? 'text-white/70' : 'text-ink-2'}`}> / {s.total} aktivasi · {percent(s)}%</span>
                        </p>
                        <div className={`mt-3 h-1.5 overflow-hidden rounded-full ${s.id === selectedId ? 'bg-white/20' : 'bg-surface'}`}>
                            <div className={`h-full rounded-full ${s.id === selectedId ? 'bg-white' : 'bg-success-soft-ink'}`} style={{ width: `${percent(s)}%` }} />
                        </div>
                        <p className={`mt-2 text-[11px] ${s.id === selectedId ? 'text-white/70' : 'text-ink-2'}`}>
                            {s.lastClaimedAt ? `Terakhir aktivasi ${date(s.lastClaimedAt)}` : 'Belum ada yang aktivasi'}
                        </p>
                    </button>
                ))}
            </div>
        </section>
    )
}
