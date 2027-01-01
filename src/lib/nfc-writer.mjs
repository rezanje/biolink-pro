// Logika murni untuk penulisan NFC massal di /admin/nfc.
// Dipisah dari halaman supaya bisa dites tanpa browser.

/** Link yang ditanam ke tag NFC untuk satu serial. */
export function tapUrl(origin, serialUuid) {
    return `${String(origin).replace(/\/+$/, '')}/tap/${serialUuid}`
}

/** Ambil UUID serial dari link /tap/<uuid> (atau null kalau bukan link kita). */
export function serialFromUrl(url) {
    if (typeof url !== 'string') return null
    const match = url.match(/\/tap\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i)
    return match ? match[1].toLowerCase() : null
}

/**
 * Kelompokkan serial per "batch": satu kali generate memasukkan semua baris
 * dalam satu statement, jadi created_at-nya sama persis.
 * Hasil diurutkan dari batch terbaru.
 */
export function groupBatches(serials) {
    const map = new Map()
    for (const s of serials) {
        const key = s.created_at
        if (!map.has(key)) map.set(key, { key, created_at: s.created_at, serials: [] })
        map.get(key).serials.push(s)
    }
    const batches = [...map.values()]
    for (const b of batches) {
        // Serial satu paket (bundle_id sama) diletakkan berdampingan supaya
        // tag-nya bisa dipasangkan ke barang yang sama.
        const groupKey = s => s.bundle_id || s.serial_uuid
        b.serials.sort((a, z) => groupKey(a).localeCompare(groupKey(z))
            || (a.device_type_id || '').localeCompare(z.device_type_id || '')
            || a.serial_uuid.localeCompare(z.serial_uuid))
        b.total = b.serials.length
        b.written = b.serials.filter(s => s.nfc_written_at).length
        b.device_type_ids = [...new Set(b.serials.map(s => s.device_type_id || ''))]
        const bundles = [...new Set(b.serials.map(s => s.bundle_id).filter(Boolean))]
        b.packages = bundles.length
        b.packageNo = Object.fromEntries(bundles.map((id, i) => [id, i + 1]))
        b.unique = new Set(b.serials.map(s => s.serial_uuid.toLowerCase())).size
    }
    return batches.sort((a, z) => new Date(z.created_at).getTime() - new Date(a.created_at).getTime())
}

/** Ubah record NDEF (format Web NFC) jadi daftar string URL/teks. */
export function recordsToStrings(records) {
    const out = []
    for (const r of records || []) {
        if (!r || !r.data) continue
        if (r.recordType === 'url' || r.recordType === 'absolute-url' || r.recordType === 'text') {
            try {
                out.push(new TextDecoder(r.encoding || 'utf-8').decode(r.data))
            } catch {
                // record rusak: abaikan
            }
        }
    }
    return out
}

/**
 * Putuskan apa yang dilakukan saat sebuah tag ditempel dalam mode tulis massal.
 *
 * tag:    { uid: string|null, contents: string[] }  isi tag saat ini
 * state:  { lastUid: string|null, lastAt: number, now: number, knownSerials: Set<string>, overwriteForeign: boolean,
 *           suspect?: { uid: string|null } | null }  suspect = kartu yang penulisan link ini-nya gagal di tengah jalan
 *
 * Hasil:
 *   { action: 'write' }                     tulis link berikutnya
 *   { action: 'ignore', reason }            tag yang sama masih menempel / baru saja ditulis
 *   { action: 'skip', reason, serial? }     tag ini sudah berisi link serial kita, jangan ditimpa
 *   { action: 'verify', reason }            link ini mungkin sudah masuk ke kartu lain, tanya dulu
 *   { action: 'confirm', reason, existing } tag berisi link lain (bukan kartu kosong)
 */
export function decideTagAction(tag, state) {
    const uid = tag.uid || null
    const cooldownMs = 2500

    // Tag yang barusan ditulis biasanya terbaca lagi selama masih menempel.
    if (uid && state.lastUid && uid === state.lastUid) return { action: 'ignore', reason: 'same-tag' }
    if (!uid && state.lastAt && state.now - state.lastAt < cooldownMs) return { action: 'ignore', reason: 'cooldown' }

    const contents = (tag.contents || []).filter(Boolean)
    for (const text of contents) {
        const serial = serialFromUrl(text)
        if (serial && state.knownSerials.has(serial)) return { action: 'skip', reason: 'already-ours', serial }
        if (serial) return { action: 'skip', reason: 'other-serial', serial }
    }
    if (state.suspect && !(uid && uid === state.suspect.uid)) return { action: 'verify', reason: 'maybe-written' }
    if (contents.length > 0 && !state.overwriteForeign) {
        return { action: 'confirm', reason: 'foreign-content', existing: contents[0] }
    }
    return { action: 'write' }
}

/** Apakah link mungkin sudah masuk ke tag walau penulisannya error? */
export function mayHaveWritten(errorName) {
    return !['NotAllowedError', 'NotSupportedError', 'NotReadableError'].includes(errorName)
}

const isOpen = item => item.status !== 'done' && item.status !== 'held'

/** Index item berikutnya yang boleh ditulis, mulai dari `from`. -1 kalau habis. */
export function nextPending(queue, from = 0) {
    for (let i = Math.max(0, from); i < queue.length; i++) if (isOpen(queue[i])) return i
    for (let i = 0; i < Math.min(from, queue.length); i++) if (isOpen(queue[i])) return i
    return -1
}
