'use client'

// Tulis NFC massal: pilih batch serial, tekan Mulai sekali, lalu tempel kartu/jam
// satu per satu. Tiap tag yang berhasil ditulis langsung dicentang dan antrean
// lompat ke link berikutnya tanpa perlu menekan apa pun.
//
// Memakai Web NFC (NDEFReader): hanya tersedia di Chrome untuk Android, lewat HTTPS.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
    ArrowLeft, CheckCircle2, Circle, Loader2, Nfc, Pause, Play, RefreshCw,
    ScanLine, SkipForward, Smartphone, AlertTriangle, XCircle, RotateCcw, Copy, Check,
} from 'lucide-react'
import { tapUrl, serialFromUrl, groupBatches, recordsToStrings, decideTagAction, mayHaveWritten, nextPending } from '@/lib/nfc-writer.mjs'
import { claimSerial, claimSerials, releaseSerial, releaseSerials } from '@/lib/nfc-claim'
import { copyDeferred, copyText } from '@/lib/clipboard'

// ─── Tipe Web NFC (belum ada di lib.dom TypeScript) ───
type NdefRecordInit = { recordType: string; data?: string }
type NdefRecord = { recordType: string; data?: DataView; encoding?: string }
type NdefReadingEvent = Event & { serialNumber?: string; message: { records: NdefRecord[] } }
interface NdefReaderLike extends EventTarget {
    scan(options?: { signal?: AbortSignal }): Promise<void>
    write(message: { records: NdefRecordInit[] }, options?: { overwrite?: boolean; signal?: AbortSignal }): Promise<void>
    onreading: ((ev: NdefReadingEvent) => void) | null
    onreadingerror: ((ev: Event) => void) | null
}
declare global {
    interface Window { NDEFReader?: new () => NdefReaderLike }
}

type Serial = {
    id: string
    serial_uuid: string
    created_at: string
    device_type_id: string | null
    event_id: string | null
    company_id: string | null
    bundle_id: string | null
    is_claimed: boolean
    nfc_written_at?: string | null
}
type Batch = {
    key: string; created_at: string; serials: Serial[]; total: number; written: number; device_type_ids: string[]
    packages: number; packageNo: Record<string, number>; unique: number
}
// held = tidak boleh ditulis: sudah dipakai di tempat lain, atau mungkin sudah masuk ke satu kartu.
type ItemStatus = 'pending' | 'done' | 'error' | 'held'
type QueueItem = { id: string; serial_uuid: string; url: string; status: ItemStatus; note?: string; label?: string; activated: boolean; rewrite: boolean }
type Flash = { tone: 'ok' | 'warn' | 'err' | 'info'; text: string }
type Mode = 'write' | 'copy' | 'read'

const PILL = 'inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2.5 text-[12.5px] font-medium text-ink shadow-row transition-colors hover:bg-white disabled:opacity-50'
const SUSPECT_NOTE = 'mungkin sudah masuk ke kartu yang gagal, tidak dipakai lagi'
const shortId = (uuid: string) => uuid.slice(0, 8)
const fmtDate = (d: string) => new Date(d).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

// Bunyi "tit" pendek tanpa file audio.
let audioCtx: AudioContext | null = null
function beep(ok: boolean) {
    try {
        audioCtx ||= new AudioContext()
        const osc = audioCtx.createOscillator()
        const gain = audioCtx.createGain()
        osc.frequency.value = ok ? 1320 : 220
        gain.gain.value = 0.08
        osc.connect(gain).connect(audioCtx.destination)
        osc.start()
        osc.stop(audioCtx.currentTime + (ok ? 0.09 : 0.25))
    } catch {
        // tanpa suara pun tetap jalan
    }
}
const buzz = (pattern: number | number[]) => { try { navigator.vibrate?.(pattern) } catch { /* abaikan */ } }

function describeError(err: unknown) {
    const name = err instanceof DOMException ? err.name : ''
    if (name === 'AbortError') return 'Tag terlepas terlalu cepat. Tempel lagi dan tahan sebentar.'
    if (name === 'NetworkError') return 'Tag terlepas saat ditulis. Tempel lagi dan tahan sebentar.'
    if (name === 'NotAllowedError') return 'Izin NFC ditolak, atau tag terkunci (read-only).'
    if (name === 'NotSupportedError') return 'Tag ini tidak bisa ditulis (bukan tag NDEF / memori tidak cukup).'
    if (name === 'NotReadableError') return 'NFC di HP sedang tidak bisa dipakai. Pastikan NFC aktif di pengaturan.'
    return err instanceof Error ? err.message : 'Gagal menulis tag'
}

export default function NfcWriterPage() {
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [serials, setSerials] = useState<Serial[]>([])
    const [deviceNames, setDeviceNames] = useState<Map<string, string>>(new Map())
    const [tracking, setTracking] = useState(true)
    const [origin, setOrigin] = useState('')
    const [nfcSupport, setNfcSupport] = useState<'checking' | 'ok' | 'no-api' | 'insecure'>('checking')

    const [mode, setMode] = useState<Mode>('write')
    const [batchKey, setBatchKey] = useState('')
    const [deviceFilter, setDeviceFilter] = useState('')
    const [skipWritten, setSkipWritten] = useState(true)
    const [includeClaimed, setIncludeClaimed] = useState(false)
    const [overwriteForeign, setOverwriteForeign] = useState(false)

    const [queue, setQueue] = useState<QueueItem[]>([])
    const [current, setCurrent] = useState(-1)
    const [running, setRunning] = useState(false)
    const [busy, setBusy] = useState(false)
    const [flash, setFlash] = useState<Flash | null>(null)
    const [copied, setCopied] = useState(false)
    const [copyFlash, setCopyFlash] = useState<Flash | null>(null)
    const [lastRead, setLastRead] = useState<{ uid: string | null; contents: string[]; at: number } | null>(null)
    // Naik tiap kali data dimuat ulang dari server; status "sudah ditulis" dari
    // sesi yang sedang berjalan tidak boleh menyusun ulang antrean.
    const [loadVersion, setLoadVersion] = useState(0)

    // Ref untuk dipakai di handler NFC (hindari closure basi).
    const queueRef = useRef<QueueItem[]>([])
    const currentRef = useRef(-1)
    const busyRef = useRef(false)
    const lastUidRef = useRef<string | null>(null)
    const lastAtRef = useRef(0)
    const overwriteRef = useRef(false)
    const readerRef = useRef<NdefReaderLike | null>(null)
    const abortRef = useRef<AbortController | null>(null)
    const wakeRef = useRef<{ release: () => Promise<void> } | null>(null)
    const modeRef = useRef<Mode>('write')
    const knownRef = useRef<Set<string>>(new Set())
    // Link yang dikunci sesi ini: id serial -> cap waktu kuncinya.
    const lockRef = useRef<Map<string, string>>(new Map())
    const lockingRef = useRef<string | null>(null)
    // Pelepasan kunci yang masih berjalan: ditunggu dulu sebelum mengunci link yang sama lagi.
    const releasingRef = useRef<Map<string, Promise<boolean>>>(new Map())
    const copyingRef = useRef(false)
    // Link yang gagal ditulis di tengah jalan: id serial -> UID kartunya. Tetap diingat
    // walau antrean disusun ulang. sameCard = admin sudah memastikan kartunya sama.
    const suspectRef = useRef<Map<string, { uid: string | null; sameCard: boolean }>>(new Map())
    const [askSameCard, setAskSameCard] = useState(false)
    const currentItemRef = useRef<HTMLLIElement | null>(null)

    useEffect(() => { overwriteRef.current = overwriteForeign }, [overwriteForeign])
    useEffect(() => { modeRef.current = mode }, [mode])

    const setQueueBoth = (q: QueueItem[]) => { queueRef.current = q; setQueue(q) }
    const setCurrentBoth = (i: number) => { currentRef.current = i; setCurrent(i) }

    // ─── Muat data ───
    const load = useCallback(async () => {
        setLoading(true)
        setLoadError('')
        try {
            const res = await fetch('/api/admin/serials/nfc', { cache: 'no-store' })
            const data = await res.json()
            if (res.status === 401) throw new Error('Silakan login sebagai admin dulu.')
            if (res.status === 403) throw new Error('Halaman ini khusus admin.')
            if (!res.ok) throw new Error(data.error || 'Gagal memuat serial')
            setSerials(data.serials || [])
            setTracking(Boolean(data.tracking))
            setDeviceNames(new Map((data.device_types || []).map((d: { id: string; name: string }) => [d.id, d.name])))
            knownRef.current = new Set((data.serials || []).map((s: Serial) => s.serial_uuid.toLowerCase()))
            setLoadVersion(v => v + 1)
        } catch (e) {
            setLoadError(e instanceof Error ? e.message : 'Gagal memuat serial')
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        setOrigin(window.location.origin)
        if (!window.isSecureContext) setNfcSupport('insecure')
        else setNfcSupport('NDEFReader' in window ? 'ok' : 'no-api')
        // iPhone / browser tanpa Web NFC: langsung ke mode salin link.
        if (!window.isSecureContext || !('NDEFReader' in window)) setMode('copy')
        void load()
    }, [load])

    // ─── Batch & antrean ───
    const batches: Batch[] = useMemo(
        () => groupBatches(serials.filter(s => includeClaimed || !s.is_claimed)) as Batch[],
        [serials, includeClaimed],
    )
    useEffect(() => {
        if (!batchKey && batches.length) setBatchKey(batches[0].key)
    }, [batches, batchKey])
    const batch = batches.find(b => b.key === batchKey) || null

    const deviceLabel = (id: string | null) => (id ? deviceNames.get(id) || 'Device' : 'Tanpa device')
    // "Paket 3 · Kartu Nama" untuk serial hasil generate berpasangan.
    const packageLabel = (s: Serial) => {
        const no = s.bundle_id && batch ? batch.packageNo[s.bundle_id] : null
        return no ? `Paket ${no} · ${deviceLabel(s.device_type_id)}` : ''
    }

    // Susun ulang antrean saat pilihan berubah (tidak saat sesi berjalan).
    useEffect(() => {
        if (running) return
        const list = (batch?.serials || [])
            .filter(s => !deviceFilter || (s.device_type_id || '') === deviceFilter)
            .filter(s => !skipWritten || !s.nfc_written_at)
        const q: QueueItem[] = list.map(s => ({ id: s.id, serial_uuid: s.serial_uuid, url: tapUrl(origin, s.serial_uuid), label: packageLabel(s), activated: s.is_claimed, rewrite: Boolean(s.nfc_written_at), ...(suspectRef.current.has(s.id) ? { status: 'held', note: SUSPECT_NOTE } : { status: 'pending' }) }))
        lockRef.current.clear() // yang masih pending harus dikunci ulang ke server
        setAskSameCard(false)
        setQueueBoth(q)
        setCurrentBoth(nextPending(q, 0))
        setFlash(null)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [batchKey, deviceFilter, skipWritten, origin, loadVersion, includeClaimed, mode])

    useEffect(() => {
        currentItemRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, [current])

    const doneCount = queue.filter(q => q.status === 'done').length
    const currentItem = current >= 0 ? queue[current] : null

    // ─── Simpan status ke server ───
    const markWritten = async (item: { id: string; serial_uuid: string }, uid: string | null) => {
        const warn = () => setFlash({ tone: 'warn', text: `Status link ${shortId(item.serial_uuid)}… gagal disimpan ke server. Cek koneksi.` })
        try {
            const res = await fetch('/api/admin/serials/nfc', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ serial_id: item.id, tag_uid: uid }),
            })
            const data = await res.json()
            if (res.ok && data.persisted) {
                setSerials(prev => prev.map(s => (s.id === item.id ? { ...s, nfc_written_at: data.nfc_written_at } : s)))
            } else if (!res.ok) warn()
        } catch {
            // Link tetap terkunci dari sebelum ditulis, jadi tidak akan dipakai ulang.
            warn()
        }
    }

    const updateItem = (id: string, patch: Partial<QueueItem>) =>
        setQueueBoth(queueRef.current.map(q => (q.id === id ? { ...q, ...patch } : q)))

    const advance = (from: number) => {
        const next = nextPending(queueRef.current, from)
        setCurrentBoth(next)
        if (next === -1) {
            setFlash({ tone: 'ok', text: `Selesai! ${queueRef.current.filter(q => q.status === 'done').length} tag berhasil ditulis.` })
            buzz([80, 60, 80, 60, 200])
            void stop(false)
        }
    }

    // ─── Kunci link sebelum ditulis ───
    // Dikunci saat link jadi giliran berikutnya, bukan saat kartu ditempel:
    // menunggu server di tengah tempel bisa membuat link masuk ke kartu yang salah.
    const isLocked = (item: QueueItem) => !tracking || item.rewrite || lockRef.current.has(item.id)

    const lockCurrent = async () => {
        const index = currentRef.current
        const item = queueRef.current[index]
        if (!item || isLocked(item) || lockingRef.current === item.id) return
        lockingRef.current = item.id
        await releasingRef.current.get(item.id)
        const result = await claimSerial(item.id, item.activated)
        if (lockingRef.current === item.id) lockingRef.current = null
        if (result.status === 'ok') {
            // Sesi dijeda atau pindah link selagi menunggu: kembalikan kuncinya.
            if (!readerRef.current || queueRef.current[currentRef.current]?.id !== item.id) {
                release(item.id, result.writtenAt)
                return
            }
            lockRef.current.set(item.id, result.writtenAt)
        } else if (result.status === 'taken') {
            const i = queueRef.current.findIndex(q => q.id === item.id)
            if (i < 0 || queueRef.current[i].status === 'done') return
            updateItem(item.id, { status: 'held', note: 'sudah dipakai di perangkat lain' })
            if (i === currentRef.current) advance(i + 1)
        } else if (result.status === 'untracked') {
            setTracking(false)
        } else {
            setFlash({ tone: 'err', text: 'Link belum bisa dikunci ke server. Cek koneksi, lalu tempel lagi.' })
        }
    }

    const release = (id: string, writtenAt: string) => {
        const pending = releaseSerial(id, writtenAt).finally(() => releasingRef.current.delete(id))
        releasingRef.current.set(id, pending)
    }

    // Kembalikan link yang terkunci tapi belum pernah dicoba ditulis.
    const unlock = (item: QueueItem | undefined) => {
        const writtenAt = item && lockRef.current.get(item.id)
        if (!item || !writtenAt || item.status === 'done' || item.status === 'held' || suspectRef.current.has(item.id)) return
        lockRef.current.delete(item.id)
        release(item.id, writtenAt)
    }
    const unlockRef = useRef(unlock)
    unlockRef.current = unlock

    useEffect(() => {
        if (running && mode === 'write') void lockCurrent()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [running, mode, current])

    useEffect(() => {
        const release = () => { if (!busyRef.current) unlockRef.current(queueRef.current[currentRef.current]) }
        window.addEventListener('pagehide', release)
        return () => { window.removeEventListener('pagehide', release); release() }
    }, [])

    // Jawaban untuk "ini kartu yang tadi gagal, atau kartu lain?"
    const answerSameCard = (same: boolean) => {
        const item = queueRef.current[currentRef.current]
        const suspect = item && suspectRef.current.get(item.id)
        setAskSameCard(false)
        lastUidRef.current = null
        lastAtRef.current = 0
        if (!suspect) return
        if (same) {
            suspect.sameCard = true
            setFlash({ tone: 'info', text: 'Tempel lagi kartu yang tadi gagal.' })
            return
        }
        updateItem(item.id, { status: 'held', note: SUSPECT_NOTE })
        setFlash({ tone: 'info', text: 'Link tadi ditahan. Tempel kartu untuk link berikutnya.' })
        advance(currentRef.current + 1)
    }

    // ─── Inti: tag ditempel ───
    const handleTag = async (uid: string | null, contents: string[]) => {
        if (modeRef.current === 'read') {
            setLastRead({ uid, contents, at: Date.now() })
            buzz(60)
            return
        }
        if (busyRef.current) return
        const index = currentRef.current
        if (index < 0) return
        const item = queueRef.current[index]

        const suspect = suspectRef.current.get(item.id)
        const decision = decideTagAction({ uid, contents }, {
            lastUid: lastUidRef.current,
            lastAt: lastAtRef.current,
            now: Date.now(),
            knownSerials: knownRef.current,
            overwriteForeign: overwriteRef.current,
            suspect: suspect && !suspect.sameCard ? suspect : null,
        })

        if (decision.action === 'ignore') return

        if (decision.action === 'skip') {
            lastUidRef.current = uid
            lastAtRef.current = Date.now()
            // Tag sudah berisi serial dari antrean ini (mis. sesi sebelumnya): anggap selesai.
            const qi = queueRef.current.findIndex(q => q.serial_uuid.toLowerCase() === decision.serial)
            if (qi >= 0 && queueRef.current[qi].status !== 'done') {
                const found = queueRef.current[qi]
                suspectRef.current.delete(found.id)
                if (qi === index) setAskSameCard(false)
                updateItem(found.id, { status: 'done', note: 'sudah tertulis sebelumnya' })
                setWrittenLocal(found.id, new Date().toISOString())
                void markWritten(found, uid)
                if (qi === index) advance(index + 1)
            } else if (qi < 0) {
                // Link-nya ada di kartu ini tapi server mengira belum dipakai: tandai juga.
                const other = serials.find(s => s.serial_uuid.toLowerCase() === decision.serial && !s.nfc_written_at)
                if (other) {
                    setWrittenLocal(other.id, new Date().toISOString())
                    void markWritten(other, uid)
                }
            }
            setFlash({ tone: 'warn', text: `Tag ini sudah berisi serial ${shortId(decision.serial || "")}… — tidak ditimpa. Ambil kartu berikutnya.` })
            buzz([40, 40, 40])
            beep(false)
            return
        }

        if (decision.action === 'confirm') {
            lastUidRef.current = uid
            lastAtRef.current = Date.now()
            setFlash({ tone: 'warn', text: `Tag berisi data lain (${decision.existing.slice(0, 60)}). Aktifkan "Timpa tag yang berisi data lain" kalau memang mau ditimpa.` })
            buzz([40, 40, 40])
            beep(false)
            return
        }

        if (decision.action === 'verify') {
            setAskSameCard(true)
            setFlash({ tone: 'warn', text: 'Penulisan sebelumnya gagal, tapi link-nya mungkin sudah masuk ke kartu itu. Ini kartu yang sama atau kartu lain?' })
            buzz([40, 40, 40])
            beep(false)
            return
        }

        // decision.action === 'write'
        const reader = readerRef.current
        if (!reader) return
        if (!isLocked(item)) {
            setFlash({ tone: 'warn', text: 'Link masih disiapkan. Angkat kartu, lalu tempel lagi.' })
            void lockCurrent()
            return
        }
        setAskSameCard(false)
        busyRef.current = true
        setBusy(true)
        const writeAbort = new AbortController()
        const timer = setTimeout(() => writeAbort.abort(), 5000)
        try {
            await reader.write({ records: [{ recordType: 'url', data: item.url }] }, { overwrite: true, signal: writeAbort.signal })
            lastUidRef.current = uid
            lastAtRef.current = Date.now()
            suspectRef.current.delete(item.id)
            updateItem(item.id, { status: 'done', note: undefined })
            // Dicoret di sini dulu, supaya tidak ditawarkan lagi walau markWritten gagal.
            setWrittenLocal(item.id, lockRef.current.get(item.id) || new Date().toISOString())
            knownRef.current.add(item.serial_uuid.toLowerCase())
            setFlash({ tone: 'ok', text: `✓ #${index + 1} tertulis (${shortId(item.serial_uuid)}…). Angkat, lalu tempel kartu berikutnya.` })
            buzz(90)
            beep(true)
            void markWritten(item, uid)
            // Antrean bisa tersusun ulang selagi menulis: cek giliran yang sekarang.
            if (queueRef.current[currentRef.current]?.id === item.id) advance(currentRef.current + 1)
        } catch (err) {
            // Jangan set lastUid: tag yang sama boleh langsung dicoba lagi.
            // Kegagalan di tengah jalan bisa saja sudah menulis link-nya.
            if (mayHaveWritten(err instanceof DOMException ? err.name : '')) {
                suspectRef.current.set(item.id, { uid, sameCard: false })
                setWrittenLocal(item.id, lockRef.current.get(item.id) || new Date().toISOString())
            }
            updateItem(item.id, { status: 'error', note: describeError(err) })
            setFlash({ tone: 'err', text: describeError(err) })
            buzz([60, 60, 60])
            beep(false)
        } finally {
            clearTimeout(timer)
            busyRef.current = false
            setBusy(false)
            // Dijeda selagi menulis: stop() belum bisa melepas kuncinya.
            if (!readerRef.current) unlock(queueRef.current.find(q => q.id === item.id))
        }
    }
    // Handler selalu memakai versi terbaru lewat ref.
    const handleTagRef = useRef(handleTag)
    handleTagRef.current = handleTag

    // ─── Mode salin link (iPhone) ───
    const setWrittenLocal = (id: string, value: string | null) =>
        setSerials(prev => prev.map(s => (s.id === id ? { ...s, nfc_written_at: value } : s)))

    const copyLink = async (s: Serial, n: number, again = false) => {
        if (s.nfc_written_at && !again) {
            setCopyFlash({ tone: 'warn', text: `Link #${n} sudah disalin sebelumnya. Pakai "Salin lagi" kalau memang perlu.` })
            return
        }
        if (again || !tracking) {
            try {
                // Harus dipanggil langsung dari tap (aturan clipboard Safari).
                await copyText(tapUrl(origin, s.serial_uuid))
            } catch {
                setCopyFlash({ tone: 'err', text: 'Gagal menyalin ke clipboard. Coba tap lagi.' })
                return
            }
            buzz(40)
            if (!again) setWrittenLocal(s.id, new Date().toISOString())
            setCopyFlash(again
                ? { tone: 'warn', text: `Link #${n} disalin lagi. Tulis hanya ke kartu yang tadi gagal, jangan ke kartu baru.` }
                : { tone: 'ok', text: `✓ Link #${n} tersalin. Tulis ke SATU kartu saja di app NFC, lalu kembali dan tap link berikutnya.` })
            return
        }

        // Kunci dulu, baru salin: kalau sudah diambil orang lain, clipboard tidak berubah.
        if (copyingRef.current) return
        copyingRef.current = true
        const claim = claimSerial(s.id, s.is_claimed)
        try {
            await copyDeferred(claim.then(r => {
                if (r.status === 'ok' || r.status === 'untracked') return tapUrl(origin, s.serial_uuid)
                throw new Error(r.status)
            }))
            const result = await claim
            if (result.status === 'untracked') setTracking(false)
            setWrittenLocal(s.id, result.status === 'ok' ? result.writtenAt : new Date().toISOString())
            buzz(40)
            setCopyFlash({ tone: 'ok', text: `✓ Link #${n} tersalin. Tulis ke SATU kartu saja di app NFC, lalu kembali dan tap link berikutnya.` })
        } catch {
            const result = await claim
            if (result.status === 'taken') {
                setWrittenLocal(s.id, new Date().toISOString())
                setCopyFlash({ tone: 'warn', text: `Link #${n} sudah dipakai di perangkat lain, jadi tidak disalin. Pakai link berikutnya.` })
            } else {
                if (result.status === 'ok' && !(await releaseSerial(s.id, result.writtenAt))) setWrittenLocal(s.id, result.writtenAt)
                setCopyFlash({ tone: 'err', text: result.status === 'error' ? `Link #${n} belum disalin karena gagal dikunci ke server. Cek koneksi, lalu tap lagi.` : 'Gagal menyalin ke clipboard. Coba tap lagi.' })
            }
        } finally {
            copyingRef.current = false
        }
    }

    const uncopyLink = async (s: Serial, n: number) => {
        const prev = s.nfc_written_at || null
        setWrittenLocal(s.id, null)
        // Hanya melepas tanda yang terlihat di layar ini, bukan milik perangkat lain.
        if (!tracking || (prev && await releaseSerial(s.id, prev))) {
            lockRef.current.delete(s.id)
            suspectRef.current.delete(s.id)
            setCopyFlash({ tone: 'info', text: `Coretan link #${n} dibatalkan.` })
        } else {
            setWrittenLocal(s.id, prev)
            setCopyFlash({ tone: 'err', text: 'Coretan tidak bisa dibatalkan. Muat ulang halaman, lalu coba lagi: link ini mungkin sudah dipakai di perangkat lain.' })
        }
    }

    // ─── Mulai / berhenti sesi NFC ───
    const start = async (forMode: 'write' | 'read') => {
        if (!window.NDEFReader) return
        if (forMode === 'write' && currentRef.current < 0) return
        try {
            const reader = new window.NDEFReader()
            const abort = new AbortController()
            reader.onreading = (ev) => { void handleTagRef.current(ev.serialNumber || null, recordsToStrings(ev.message?.records)) }
            // Tag baru/kosong yang belum berformat NDEF memicu readingerror: tetap bisa ditulis.
            reader.onreadingerror = () => { void handleTagRef.current(null, []) }
            await reader.scan({ signal: abort.signal })
            readerRef.current = reader
            abortRef.current = abort
            lastUidRef.current = null
            lastAtRef.current = 0
            setRunning(true)
            setFlash({ tone: 'info', text: forMode === 'write' ? 'Siap. Tempelkan tag pertama ke bagian belakang HP.' : 'Siap. Tempelkan tag untuk membaca isinya.' })
            try {
                const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
                wakeRef.current = (await wl?.request('screen')) || null
            } catch { /* layar tetap bisa diatur manual */ }
        } catch (err) {
            setFlash({ tone: 'err', text: `Tidak bisa mengaktifkan NFC: ${describeError(err)}` })
        }
    }

    const stop = async (announce = true) => {
        abortRef.current?.abort()
        abortRef.current = null
        readerRef.current = null
        if (!busyRef.current) unlock(queueRef.current[currentRef.current])
        setRunning(false)
        try { await wakeRef.current?.release() } catch { /* abaikan */ }
        wakeRef.current = null
        if (announce) setFlash({ tone: 'info', text: 'Dijeda. Tekan Lanjutkan untuk meneruskan dari kartu yang sama.' })
    }

    useEffect(() => () => { abortRef.current?.abort(); readerRef.current = null }, [])

    const switchMode = async (m: Mode) => {
        if (running) await stop(false)
        setMode(m)
        setFlash(null)
    }

    const skipCurrent = () => {
        const i = currentRef.current
        if (i < 0) return
        if (suspectRef.current.has(queueRef.current[i].id)) {
            answerSameCard(false)
            return
        }
        unlock(queueRef.current[i])
        updateItem(queueRef.current[i].id, { status: 'error', note: 'dilewati' })
        const next = nextPending(queueRef.current, i + 1)
        setCurrentBoth(next === i ? -1 : next)
        lastUidRef.current = null
    }

    const retryFailed = () => {
        const q = queueRef.current.map(it => (it.status === 'error' ? { ...it, status: 'pending' as const, note: undefined } : it))
        setQueueBoth(q)
        setCurrentBoth(nextPending(q, 0))
        setAskSameCard(false)
        setFlash(null)
    }

    const copyAll = async () => {
        if (copyingRef.current) return
        copyingRef.current = true
        const open = queue.filter(q => (q.status === 'pending' || q.status === 'error') && !q.rewrite && !q.activated && !suspectRef.current.has(q.id))
        const claim = open.length ? claimSerials(open.map(q => q.id)) : Promise.reject(new Error('Tidak ada link yang belum dipakai.'))
        const text = claim.then(r => {
            if (!r.ids.length) throw new Error('Semua link ini sudah dipakai di tempat lain.')
            const got = new Set(r.ids)
            return open.filter(q => got.has(q.id)).map(q => q.url).join('\n')
        })
        let failure = ''
        try {
            await copyDeferred(text)
        } catch (e) {
            failure = e instanceof Error ? e.message : 'Gagal menyalin'
        }
        try {
            const { ids, writtenAt } = await claim
            if (failure && ids.length) {
                // Terkunci tapi tidak tersalin: kembalikan.
                await releaseSerials(ids, writtenAt)
                throw new Error('Gagal menyalin ke clipboard. Coba lagi.')
            }
            const got = new Set(ids)
            const asked = new Set(open.map(q => q.id))
            const q = queueRef.current.map(it => asked.has(it.id)
                ? { ...it, status: 'held' as const, note: got.has(it.id) ? 'link sudah disalin' : 'sudah dipakai di tempat lain' }
                : it)
            setQueueBoth(q)
            setCurrentBoth(nextPending(q, 0))
            setSerials(prev => prev.map(s => (got.has(s.id) ? { ...s, nfc_written_at: writtenAt } : s)))
            if (!ids.length) throw new Error('Semua link ini sudah dipakai di tempat lain.')
            setFlash({ tone: 'ok', text: `${ids.length} link disalin dan ditandai sudah dipakai.` })
            setCopied(true)
            setTimeout(() => setCopied(false), 1800)
        } catch (e) {
            setFlash({ tone: 'err', text: e instanceof Error ? e.message : 'Gagal menyalin' })
        } finally {
            copyingRef.current = false
        }
    }

    const isRiskyOrigin = /localhost|127\.0\.0\.1|vercel\.app/.test(origin)

    // ─── Tampilan ───
    return (
        <div className="min-h-screen bg-canvas font-kabut text-ink">
            <div className="mx-auto max-w-[720px] px-5 pb-[160px] pt-5">
                <div className="flex items-center justify-between gap-3">
                    <Link href="/admin" className={PILL}><ArrowLeft className="h-4 w-4" strokeWidth={1.8} /> Admin</Link>
                    <button onClick={() => void load()} disabled={running} className={PILL} aria-label="Muat ulang">
                        <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.8} />
                    </button>
                </div>

                <header className="mt-6">
                    <h1 className="flex items-center gap-2 text-[26px] font-semibold tracking-[-0.03em]"><Nfc className="h-6 w-6" strokeWidth={1.8} /> Tulis NFC</h1>
                    <p className="mt-1.5 text-[13px] text-ink-2">
                        {mode === 'copy'
                            ? 'Tap satu link untuk menyalinnya, lalu tulis lewat app NFC di iPhone. Link yang sudah disalin otomatis dicoret.'
                            : 'Tekan Mulai sekali, lalu tempel kartu/jam satu per satu. Link berikutnya otomatis disiapkan.'}
                    </p>
                </header>

                {/* Dukungan perangkat */}
                {mode !== 'copy' && nfcSupport !== 'ok' && nfcSupport !== 'checking' && (
                    <div role="alert" className="mt-5 rounded-card-sm bg-coral-soft px-4 py-3.5 text-[12.5px] leading-relaxed text-coral-soft-ink">
                        <p className="flex items-center gap-2 font-semibold"><Smartphone className="h-4 w-4" strokeWidth={1.8} /> NFC web tidak tersedia di browser ini</p>
                        {nfcSupport === 'insecure'
                            ? <p className="mt-1">Halaman harus dibuka lewat HTTPS.</p>
                            : <p className="mt-1">Fitur ini memakai Web NFC yang <b>hanya didukung Chrome di HP Android</b>. Safari/Chrome di iPhone tidak mengizinkan web menulis NFC. Buka halaman ini di HP Android dengan Chrome, atau pakai mode <b>Salin link</b>.</p>}
                    </div>
                )}

                {!tracking && (
                    <p className="mt-4 rounded-row bg-butter/40 px-4 py-3 text-[12px] text-ink">
                        Progres belum tersimpan ke server (migrasi <code>030_nfc_written_at.sql</code> belum dijalankan). Penulisan tetap jalan, tapi tanda &quot;sudah ditulis&quot; hilang saat halaman dimuat ulang.
                    </p>
                )}

                {/* Mode */}
                <div className="mt-6 grid grid-cols-3 gap-1 rounded-full bg-fill-subtle p-1">
                    {([['write', 'Tulis (Android)'], ['copy', 'Salin link'], ['read', 'Baca tag']] as const).map(([m, label]) => (
                        <button key={m} onClick={() => void switchMode(m)}
                            className={`rounded-full px-2 py-2.5 text-[12.5px] font-medium transition-colors ${mode === m ? 'bg-ink text-white' : 'text-ink-2 hover:text-ink'}`}>
                            {label}
                        </button>
                    ))}
                </div>

                {loadError && <p role="alert" className="mt-4 rounded-row bg-coral-soft px-4 py-3 text-[12.5px] text-coral-soft-ink">{loadError}</p>}

                {mode !== 'read' ? (
                    <>
                        {/* Pilihan batch */}
                        <section className="mt-5 rounded-card-sm bg-surface p-4 shadow-row">
                            <label className="block text-[11.5px] font-medium text-ink-2">Batch serial</label>
                            <select value={batchKey} disabled={running} onChange={e => { setBatchKey(e.target.value); setDeviceFilter('') }}
                                className="mt-1.5 w-full rounded-xl bg-fill-subtle px-3 py-2.5 text-[13px] outline-none">
                                {batches.length === 0 && <option value="">{loading ? 'Memuat…' : 'Belum ada serial'}</option>}
                                {batches.map(b => (
                                    <option key={b.key} value={b.key}>
                                        {fmtDate(b.created_at)} · {b.packages ? `${b.packages} paket (${b.total} link)` : `${b.total} link`} · {b.device_type_ids.map(id => deviceLabel(id || null)).join(' + ')}{tracking ? ` · ${b.written}/${b.total} ditulis` : ''}
                                    </option>
                                ))}
                            </select>

                            {batch && batch.device_type_ids.length > 1 && (
                                <>
                                    <label className="mt-3 block text-[11.5px] font-medium text-ink-2">Jenis device (batch paket berisi lebih dari satu)</label>
                                    <select value={deviceFilter} disabled={running} onChange={e => setDeviceFilter(e.target.value)}
                                        className="mt-1.5 w-full rounded-xl bg-fill-subtle px-3 py-2.5 text-[13px] outline-none">
                                        <option value="">Semua</option>
                                        {batch.device_type_ids.map(id => <option key={id} value={id}>{deviceLabel(id || null)}</option>)}
                                    </select>
                                </>
                            )}

                            {batch && (
                                <div className="mt-3 space-y-1.5 rounded-xl bg-fill-subtle px-3.5 py-3 text-[12.5px] leading-relaxed">
                                    {batch.unique === batch.total
                                        ? <p className="flex items-center gap-2 font-medium text-success-soft-ink"><CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2} /> Semua {batch.total} link unik, tidak ada yang dobel.</p>
                                        : <p className="flex items-center gap-2 font-medium text-coral-soft-ink"><AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} /> Ada {batch.total - batch.unique} link dobel di batch ini. Jangan ditulis dulu, hubungi developer.</p>}
                                    {batch.packages > 0 && (
                                        <p className="text-ink-2">
                                            Batch ini dibuat sebagai <b className="text-ink">{batch.packages} paket</b>, jadi jumlah linknya {batch.total}: tiap paket berisi {Math.round(batch.total / batch.packages)} link berbeda ({batch.device_type_ids.map(id => deviceLabel(id || null)).join(' + ')}) untuk pelanggan yang sama. Link satu paket ditaruh berurutan, tulis keduanya ke barang dalam satu paket.
                                        </p>
                                    )}
                                    {batch.packages > 0 && (
                                        <p className="flex items-start gap-2 font-medium text-coral-soft-ink">
                                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                                            <span>Jangan dipisah: 2 link satu paket harus masuk ke barang untuk pembeli yang sama. Kalau salah satu diaktifkan, pasangannya ikut aktif atas nama orang itu.</span>
                                        </p>
                                    )}
                                </div>
                            )}

                            <div className="mt-3 space-y-2 text-[12.5px]">
                                {tracking && mode === 'write' && (
                                    <label className="flex items-center gap-2"><input type="checkbox" checked={skipWritten} disabled={running} onChange={e => setSkipWritten(e.target.checked)} /> Lewati yang sudah pernah ditulis</label>
                                )}
                                <label className="flex items-center gap-2"><input type="checkbox" checked={includeClaimed} disabled={running} onChange={e => { setIncludeClaimed(e.target.checked); setBatchKey('') }} /> Tampilkan juga serial yang sudah diaktifkan</label>
                                {mode === 'write' && <label className="flex items-center gap-2"><input type="checkbox" checked={overwriteForeign} onChange={e => setOverwriteForeign(e.target.checked)} /> Timpa tag yang berisi data lain (bukan link Gentanala)</label>}
                            </div>

                            <p className={`mt-3 break-all text-[11.5px] ${isRiskyOrigin ? 'font-semibold text-coral-soft-ink' : 'text-ink-3'}`}>
                                Link yang ditulis: {origin}/tap/…
                                {isRiskyOrigin && ' — ini bukan domain produksi! Link di kartu fisik akan mengarah ke sini. Buka halaman ini dari domain utama.'}
                            </p>
                        </section>

                        {mode === 'copy' ? (
                            <CopyList
                                serials={(batch?.serials || []).filter(s => !deviceFilter || (s.device_type_id || '') === deviceFilter)}
                                origin={origin}
                                flash={copyFlash}
                                onCopy={copyLink}
                                onUncopy={uncopyLink}
                                labelFor={packageLabel}
                            />
                        ) : (<>
                        {/* Panel sesi */}
                        <section className={`mt-4 rounded-card-sm p-5 shadow-row ${running ? 'bg-ink text-white' : 'bg-surface'}`}>
                            <div className="flex items-baseline justify-between">
                                <p className="text-[12px] font-medium opacity-70">Progres</p>
                                <p className="text-[12px] opacity-70">{doneCount} / {queue.length}</p>
                            </div>
                            <div className={`mt-2 h-2 overflow-hidden rounded-full ${running ? 'bg-white/15' : 'bg-fill-subtle'}`}>
                                <div className="h-full rounded-full bg-success-soft-ink transition-all" style={{ width: `${queue.length ? (doneCount / queue.length) * 100 : 0}%` }} />
                            </div>

                            <div className="mt-5 text-center">
                                {currentItem ? (
                                    <>
                                        <p className="text-[12px] opacity-70">{running ? (busy ? 'Menulis…' : 'Tempelkan tag untuk') : 'Berikutnya'}</p>
                                        <p className="mt-1 text-[34px] font-semibold tracking-[-0.03em]">#{current + 1}</p>
                                        <p className="font-mono text-[12px] opacity-70">{currentItem.serial_uuid}</p>
                                        {running && (
                                            <div className="mx-auto mt-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/10">
                                                {busy ? <Loader2 className="h-7 w-7 animate-spin" strokeWidth={1.8} /> : <ScanLine className="h-7 w-7 animate-pulse" strokeWidth={1.8} />}
                                            </div>
                                        )}
                                    </>
                                ) : (
                                    <p className="py-4 text-[13px] opacity-70">{queue.length ? 'Tidak ada lagi link yang bisa ditulis di antrean ini.' : 'Tidak ada serial di antrean.'}</p>
                                )}
                            </div>

                            {flash && (
                                <p role="status" className={`mt-4 rounded-xl px-3.5 py-2.5 text-[12.5px] ${{
                                    ok: 'bg-success-soft text-success-soft-ink',
                                    warn: 'bg-butter/60 text-ink',
                                    err: 'bg-coral-soft text-coral-soft-ink',
                                    info: running ? 'bg-white/10 text-white' : 'bg-fill-subtle text-ink-2',
                                }[flash.tone]}`}>{flash.text}</p>
                            )}

                            {askSameCard && (
                                <div className="mt-3 flex flex-wrap justify-center gap-2">
                                    <button onClick={() => answerSameCard(true)} className={PILL}>Kartu yang sama</button>
                                    <button onClick={() => answerSameCard(false)} className={PILL}>Kartu lain, pakai link berikutnya</button>
                                </div>
                            )}

                            <div className="mt-4 flex flex-wrap justify-center gap-2">
                                {running ? (
                                    <>
                                        <button onClick={() => void stop()} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-[13px] font-semibold text-ink"><Pause className="h-4 w-4" strokeWidth={2} /> Jeda</button>
                                        <button onClick={skipCurrent} disabled={busy || !currentItem} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-3 text-[12.5px] font-medium disabled:opacity-40"><SkipForward className="h-4 w-4" strokeWidth={1.8} /> Lewati</button>
                                    </>
                                ) : currentItem && (
                                    <button onClick={() => void start('write')} disabled={nfcSupport !== 'ok'}
                                        className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-[13px] font-semibold text-white disabled:opacity-40">
                                        <Play className="h-4 w-4" strokeWidth={2} /> {doneCount > 0 ? 'Lanjutkan' : 'Mulai tulis'}
                                    </button>
                                )}
                                {!running && queue.some(q => q.status === 'error') && (
                                    <button onClick={retryFailed} className={PILL}><RotateCcw className="h-4 w-4" strokeWidth={1.8} /> Ulangi yang gagal</button>
                                )}
                                {!running && queue.length > 0 && (
                                    <button onClick={() => void copyAll()} className={PILL}>{copied ? <Check className="h-4 w-4" strokeWidth={1.8} /> : <Copy className="h-4 w-4" strokeWidth={1.8} />} Salin semua link</button>
                                )}
                            </div>
                        </section>

                        {/* Daftar antrean */}
                        {queue.length > 0 && (
                            <ol className="mt-4 max-h-[50vh] overflow-y-auto rounded-card-sm bg-surface p-2 shadow-row">
                                {queue.map((it, i) => (
                                    <li key={it.id} ref={i === current ? currentItemRef : undefined}
                                        className={`flex items-center gap-3 rounded-xl px-3 py-2 ${i === current ? 'bg-fill-subtle' : ''}`}>
                                        <span className="w-8 shrink-0 text-right text-[11.5px] text-ink-3">#{i + 1}</span>
                                        {it.status === 'done'
                                            ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success-soft-ink" strokeWidth={2} />
                                            : it.status === 'held'
                                                ? <AlertTriangle className="h-4 w-4 shrink-0 text-ink-2" strokeWidth={2} />
                                            : it.status === 'error'
                                                ? <XCircle className="h-4 w-4 shrink-0 text-coral" strokeWidth={2} />
                                                : <Circle className="h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.8} />}
                                        <span className="min-w-0 flex-1">
                                            {it.label && <span className="block text-[11px] font-medium text-ink-2">{it.label}</span>}
                                            <span className="block truncate font-mono text-[11.5px]">{it.serial_uuid}</span>
                                            {it.note && <span className="block text-[11px] text-ink-2">{it.note}</span>}
                                        </span>
                                    </li>
                                ))}
                            </ol>
                        )}

                        <details className="mt-4 rounded-card-sm bg-surface px-4 py-3 text-[12px] leading-relaxed text-ink-2 shadow-row">
                            <summary className="cursor-pointer font-medium text-ink">Tips biar lancar</summary>
                            <ul className="mt-2 list-disc space-y-1 pl-4">
                                <li>Pakai Chrome di HP Android, NFC aktif, layar tetap menyala (halaman ini mencoba menahan layar tetap hidup).</li>
                                <li>Tempel tag ke area NFC (biasanya tengah/atas punggung HP), tahan ±1 detik sampai bergetar, lalu angkat.</li>
                                <li>Tag yang sama tidak akan ditulis dua kali: tag yang sudah berisi link serial akan dilewati otomatis.</li>
                                <li>Kalau gagal, tempel ulang tag yang <b>sama</b>. Kalau kartunya diganti, halaman ini akan bertanya dulu supaya link tidak dobel.</li>
                            </ul>
                        </details>
                        </>)}
                    </>
                ) : (
                    // ─── Mode baca ───
                    <section className={`mt-5 rounded-card-sm p-5 shadow-row ${running ? 'bg-ink text-white' : 'bg-surface'}`}>
                        <div className="flex justify-center">
                            {running ? (
                                <button onClick={() => void stop(false)} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-[13px] font-semibold text-ink"><Pause className="h-4 w-4" strokeWidth={2} /> Berhenti</button>
                            ) : (
                                <button onClick={() => void start('read')} disabled={nfcSupport !== 'ok'} className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-[13px] font-semibold text-white disabled:opacity-40"><ScanLine className="h-4 w-4" strokeWidth={2} /> Mulai baca</button>
                            )}
                        </div>
                        {running && !lastRead && <p className="mt-4 text-center text-[12.5px] opacity-70">Tempelkan tag…</p>}
                        {lastRead && <ReadResult key={lastRead.at} read={lastRead} serials={serials} deviceLabel={deviceLabel} dark={running} />}
                    </section>
                )}
            </div>
        </div>
    )
}

function ReadResult({ read, serials, deviceLabel, dark }: {
    read: { uid: string | null; contents: string[] }
    serials: Serial[]
    deviceLabel: (id: string | null) => string
    dark: boolean
}) {
    const serialUuid = read.contents.map(serialFromUrl).find(Boolean) || null
    const match = serialUuid ? serials.find(s => s.serial_uuid.toLowerCase() === serialUuid) : null
    const box = dark ? 'bg-white/10' : 'bg-fill-subtle'
    return (
        <div className={`mt-4 space-y-2 rounded-xl p-4 text-[12.5px] ${box}`}>
            <p><span className="opacity-60">UID tag:</span> <span className="font-mono">{read.uid || '—'}</span></p>
            {read.contents.length === 0
                ? <p className="flex items-center gap-2"><AlertTriangle className="h-4 w-4" strokeWidth={1.8} /> Tag kosong / belum berformat.</p>
                : read.contents.map((c, i) => <p key={i} className="break-all"><span className="opacity-60">Isi:</span> {c}</p>)}
            {serialUuid && (match ? (
                <p className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
                    Serial terdaftar · {deviceLabel(match.device_type_id)} · {match.is_claimed ? 'sudah diaktifkan' : 'belum diaktifkan'}
                </p>
            ) : (
                <p className="flex items-center gap-2"><AlertTriangle className="h-4 w-4" strokeWidth={1.8} /> Link serial Gentanala, tapi tidak ada di daftar yang bisa Anda akses.</p>
            ))}
            {read.contents[0]?.startsWith('http') && (
                <a href={read.contents[0]} target="_blank" rel="noreferrer" className="inline-block underline">Buka link</a>
            )}
        </div>
    )
}

function CopyList({ serials, origin, flash, onCopy, onUncopy, labelFor }: {
    serials: Serial[]
    origin: string
    flash: Flash | null
    onCopy: (s: Serial, n: number, again?: boolean) => void
    onUncopy: (s: Serial, n: number) => void
    labelFor: (s: Serial) => string
}) {
    const done = serials.filter(s => s.nfc_written_at).length
    const nextIndex = serials.findIndex(s => !s.nfc_written_at)
    const nextRef = useRef<HTMLLIElement | null>(null)
    useEffect(() => {
        nextRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, [nextIndex])

    if (serials.length === 0) {
        return <p className="mt-4 rounded-card-sm bg-surface p-5 text-center text-[13px] text-ink-2 shadow-row">Tidak ada serial di batch ini.</p>
    }
    return (
        <>
            <section className="sticky top-0 z-10 mt-4 rounded-card-sm bg-surface p-4 shadow-row">
                <div className="flex items-baseline justify-between">
                    <p className="text-[13px] font-semibold">{done} / {serials.length} tersalin</p>
                    {nextIndex >= 0 ? <p className="text-[12px] text-ink-2">Berikutnya: #{nextIndex + 1}</p> : <p className="text-[12px] font-medium text-success-soft-ink">Semua sudah disalin</p>}
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-fill-subtle">
                    <div className="h-full rounded-full bg-success-soft-ink transition-all" style={{ width: `${(done / serials.length) * 100}%` }} />
                </div>
                <p className="mt-3 flex items-start gap-2 rounded-xl bg-butter/60 px-3.5 py-2.5 text-[12.5px] leading-snug text-ink">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                    <span><b>1 link = 1 kartu.</b> App NFC menulis isi clipboard yang sama ke setiap kartu yang ditempel, jadi salin link berikutnya dulu sebelum menulis kartu baru.</span>
                </p>
                {flash && (
                    <p role="status" className={`mt-3 rounded-xl px-3.5 py-2.5 text-[13px] ${{
                        ok: 'bg-success-soft text-success-soft-ink',
                        warn: 'bg-butter/60 text-ink',
                        err: 'bg-coral-soft text-coral-soft-ink',
                        info: 'bg-fill-subtle text-ink-2',
                    }[flash.tone]}`}>{flash.text}</p>
                )}
            </section>

            <ol className="mt-3 space-y-2">
                {serials.map((s, i) => {
                    const n = i + 1
                    const isDone = Boolean(s.nfc_written_at)
                    const isNext = i === nextIndex
                    const url = tapUrl(origin, s.serial_uuid)
                    return (
                        <li key={s.id} ref={isNext ? nextRef : undefined}
                            className={`rounded-card-sm shadow-row transition-colors ${isDone ? 'bg-fill-subtle' : 'bg-surface'} ${isNext ? 'ring-2 ring-ink' : ''}`}>
                            <button type="button" onClick={() => onCopy(s, n)} aria-label={`Salin link nomor ${n}`}
                                className="flex w-full items-center gap-4 px-4 py-4 text-left active:scale-[0.99]">
                                <span className={`w-12 shrink-0 text-[26px] font-semibold tracking-[-0.03em] ${isDone ? 'text-ink-3 line-through' : ''}`}>{n}</span>
                                <span className="min-w-0 flex-1">
                                    {labelFor(s) && <span className={`mb-1 block text-[12.5px] font-semibold ${isDone ? 'text-ink-3' : 'text-ink'}`}>{labelFor(s)}</span>}
                                    <span className={`block break-all font-mono text-[14px] leading-snug ${isDone ? 'text-ink-3 line-through' : 'text-ink'}`}>
                                        {url.replace(/^https?:\/\//, '')}
                                    </span>
                                    <span className="mt-1 block text-[12px] text-ink-2">
                                        {isDone ? 'Sudah disalin' : isNext ? 'Tap untuk salin' : 'Belum disalin'}
                                    </span>
                                </span>
                                {isDone
                                    ? <CheckCircle2 className="h-7 w-7 shrink-0 text-success-soft-ink" strokeWidth={2} />
                                    : <Copy className="h-6 w-6 shrink-0 text-ink-2" strokeWidth={1.8} />}
                            </button>
                            {isDone && (
                                <div className="flex justify-end gap-2 px-4 pb-3">
                                    <button type="button" onClick={() => onCopy(s, n, true)} className="rounded-full bg-surface px-3.5 py-2 text-[12px] font-medium text-ink shadow-row">Salin lagi</button>
                                    <button type="button" onClick={() => onUncopy(s, n)} className="rounded-full bg-surface px-3.5 py-2 text-[12px] font-medium text-ink-2 shadow-row">Batal coret</button>
                                </div>
                            )}
                        </li>
                    )
                })}
            </ol>
        </>
    )
}
