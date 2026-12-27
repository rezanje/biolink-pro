// Kunci link NFC di server SEBELUM dipakai (ditulis, disalin, atau diekspor),
// supaya satu link tidak bisa masuk ke dua kartu.

export type ClaimResult =
    | { status: 'ok'; writtenAt: string }
    | { status: 'taken' }
    | { status: 'untracked' } // migrasi 030 belum dijalankan: tidak bisa mengunci
    | { status: 'error' }

const post = (body: unknown, keepalive = false) => fetch('/api/admin/serials/nfc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive,
})

/** Kunci satu link. Hanya satu pemanggil yang mendapat 'ok'. */
export async function claimSerial(id: string, allowActivated = false): Promise<ClaimResult> {
    try {
        const res = await post({ serial_id: id, claim: true, allow_activated: allowActivated })
        if (res.status === 409) return { status: 'taken' }
        if (!res.ok) return { status: 'error' }
        const data = await res.json()
        return data.persisted ? { status: 'ok', writtenAt: data.nfc_written_at } : { status: 'untracked' }
    } catch {
        return { status: 'error' }
    }
}

/** Lepas kunci yang tidak jadi dipakai. Kunci milik orang lain tidak tersentuh. */
export async function releaseSerial(id: string, writtenAt: string): Promise<boolean> {
    try {
        return (await post({ serial_id: id, reset: true, if_written_at: writtenAt }, true)).ok
    } catch {
        return false
    }
}

/** Kunci banyak link. Hasilnya hanya link yang benar-benar belum dipakai. */
export async function claimSerials(ids: string[]): Promise<{ ids: string[]; writtenAt: string }> {
    const res = await post({ serial_ids: ids, claim: true })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Gagal mengunci link')
    return { ids: data.claimed_ids, writtenAt: data.nfc_written_at }
}

/** Lepas banyak kunci sekaligus (hasil claimSerials yang tidak jadi dipakai). */
export async function releaseSerials(ids: string[], writtenAt: string): Promise<boolean> {
    try {
        return (await post({ serial_ids: ids, reset: true, if_written_at: writtenAt })).ok
    } catch {
        return false
    }
}
