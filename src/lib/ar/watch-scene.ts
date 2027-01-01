import Lacak, { type WatchPose } from './lacak.js'
import { cardTarget, ease, facePoint, flatPose, guideRing, makeView, poseInVideo, screenToVideo, topHole } from './card-placement.mjs'

// Mesin layar "kartu keluar dari jam": kamera, pelacak, cahaya lubang, dan
// letak kartu. React hanya menggambar tombol dan teksnya. Gambar kamera
// diolah di sini saja, tidak pernah dikirim atau disimpan.

export type ScenePhase = 'search' | 'light' | 'card'
export interface SceneStatus {
    phase: ScenePhase
    /** Jam sedang terbaca dan kartu menempel. */
    attached: boolean
    /** Detik sejak pencarian pertama dimulai (dibulatkan ke bawah). */
    seconds: number
}
export interface SceneInfo { score: number; watchWidth: number; tilt: number; fps: number; ms: number; video: string }

interface SceneParts {
    video: HTMLVideoElement
    backdrop: HTMLCanvasElement
    light: HTMLCanvasElement
    card: HTMLElement
    stream: MediaStream
    /** Ruang untuk tombol tutup (atas) dan tombol tetap (bawah), piksel. */
    insets: () => { top: number; bottom: number }
    onStatus: (status: SceneStatus) => void
    onInfo?: (info: SceneInfo) => void
    onFail: (error: Error) => void
}

/** Sesudah ini orang boleh menyentuh jam di layar. */
export const TOUCH_AFTER = 14
const LOCK_FRAMES = 7
const ATTACH_FRAMES = 3
const LOST_MS = 450
const HOLE_MS = 85
/** Hologram terbentuk: sinar dulu, lalu kartu dipindai dari bawah ke atas. */
const RISE_MS = 2300
const ORANGE = '238,138,46'
const CREAM = '255,244,224'

const easeOut = (t: number) => 1 - (1 - t) ** 3
const unit = (v: number) => Math.min(1, Math.max(0, v))

export class WatchScene {
    private p: SceneParts
    private tracker = new Lacak.Pelacak()
    private crop = document.createElement('canvas')
    private cropCtx = this.crop.getContext('2d', { willReadFrequently: true })!
    private gray = new Float32Array(0)
    private back: CanvasRenderingContext2D
    private glow: CanvasRenderingContext2D
    private raf = 0
    private stopped = false
    private still = matchMedia('(prefers-reduced-motion: reduce)').matches
    private clock = 0
    private last = 0
    private started = 0
    private frameTime = -1
    private dpr = 1

    private phase: ScenePhase = 'search'
    private phaseAt = 0
    private attached = false
    private manual = false
    private steady = 0
    private lostAt = 0
    private stick = 0
    private ring = 1
    private dim = 0
    private beam = 0
    private firstHole = 0
    private turn = 0
    /** Tempat terakhir jam terlihat (atau ditunjuk), piksel video. */
    private guess: { x: number; y: number; d: number } | null = null
    private pose: WatchPose | null = null
    private at: { x: number; y: number; w: number; tx: number; ty: number } | null = null

    /** Kartu seperti yang terakhir tampil di layar, untuk pangkal dan ujung sinarnya. */
    private shown: { x: number; y: number; w: number; h: number } | null = null

    private sent = ''
    private frames = 0
    private framesAt = 0
    private slow = 0
    private info: SceneInfo = { score: 0, watchWidth: 0, tilt: 0, fps: 0, ms: 0, video: '' }

    constructor(parts: SceneParts) {
        this.p = parts
        this.back = parts.backdrop.getContext('2d', { alpha: false })!
        this.glow = parts.light.getContext('2d')!
    }

    async start() {
        const { video, stream } = this.p
        try {
            stream.getVideoTracks()[0]?.addEventListener('ended', this.ended)
            video.srcObject = stream
            await video.play().catch(() => {})
            if (!video.videoWidth) await new Promise<void>((done, fail) => {
                const timer = setTimeout(() => (video.videoWidth ? done() : fail(new Error('Camera has no picture'))), 8000)
                video.addEventListener('loadedmetadata', () => { clearTimeout(timer); done() }, { once: true })
            })
        } catch (error) {
            if (!this.stopped) this.p.onFail(error as Error)
            return
        }
        if (this.stopped) return
        this.dpr = Math.min(2, devicePixelRatio || 1)
        this.resize()
        addEventListener('resize', this.resize)
        document.addEventListener('visibilitychange', this.visible)
        this.last = this.started = this.framesAt = performance.now()
        this.raf = requestAnimationFrame(this.tick)
    }

    /** Hentikan gambar dan pelacak. Kameranya sendiri dimatikan WatchCardButton, yang membukanya. */
    stop() {
        this.stopped = true
        cancelAnimationFrame(this.raf)
        removeEventListener('resize', this.resize)
        document.removeEventListener('visibilitychange', this.visible)
        this.p.stream.getVideoTracks()[0]?.removeEventListener('ended', this.ended)
        this.p.video.pause()
        this.p.video.srcObject = null
        this.tracker.lupa()
    }

    /** Jam ditunjuk dengan jari. Pencarian tetap jalan, sekarang juga di titik ini. */
    touch(x: number, y: number) {
        if (this.phase !== 'search' || this.attached || this.searchSeconds() < TOUCH_AFTER) return
        const view = this.view(), ring = guideRing(view.width, view.height)
        this.manual = true
        this.pose = flatPose(view, x, y, ring.d)
        this.guess = { ...screenToVideo(view, x, y), d: ring.d / view.scale }
        this.enter('light')
    }

    private ended = () => { if (!this.stopped) this.p.onFail(new Error('Camera stopped')) }
    private visible = () => { if (!document.hidden) this.p.video.play().catch(() => {}) }
    private searchSeconds = () => (performance.now() - this.started) / 1000

    private resize = () => {
        for (const canvas of [this.p.backdrop, this.p.light]) {
            canvas.width = Math.round(innerWidth * this.dpr)
            canvas.height = Math.round(innerHeight * this.dpr)
        }
        this.frameTime = -1
    }

    private view() {
        const { video } = this.p
        return makeView(innerWidth, innerHeight, video.videoWidth, video.videoHeight)
    }

    private enter(phase: ScenePhase) {
        this.phase = phase
        this.phaseAt = performance.now()
        if (phase === 'light') this.firstHole = topHole(this.view(), this.pose!, Lacak.BENTUK.r, Lacak.LUB)
    }

    private tick = (now: number) => {
        if (this.stopped) return
        this.raf = requestAnimationFrame(this.tick)
        const dt = Math.min(0.1, (now - this.last) / 1000)
        this.last = now
        this.clock += dt
        this.measure(now)
        const { video } = this.p
        if (video.videoWidth && video.currentTime !== this.frameTime) {
            this.frameTime = video.currentTime
            this.frame()
        }
        const wait = performance.now() - this.phaseAt
        if (this.phase === 'light' && wait > (this.still ? 200 : HOLE_MS * Lacak.LUB + 260)) this.enter('card')
        this.drawLight(dt)
        this.placeCard(dt)
        this.report()
    }

    private report() {
        const seconds = this.phase === 'search' ? Math.floor(this.searchSeconds()) : 0
        const key = `${this.phase}|${this.attached}|${seconds}`
        if (key === this.sent) return
        this.sent = key
        this.p.onStatus({ phase: this.phase, attached: this.attached, seconds })
    }

    /** Kecepatan gambar. HP yang kewalahan diberi kanvas yang lebih ringan. */
    private measure(now: number) {
        this.frames++
        if (now - this.framesAt < 1000) return
        this.info.fps = Math.round((this.frames * 1000) / (now - this.framesAt))
        this.frames = 0
        this.framesAt = now
        this.slow = this.info.fps < 20 ? this.slow + 1 : 0
        if (this.slow > 4 && this.dpr > 1.3) { this.dpr = 1.3; this.resize() }
        const { video } = this.p
        this.info.video = `${video.videoWidth}x${video.videoHeight}`
        this.p.onInfo?.({ ...this.info })
    }

    /** Potongan video persegi di sekitar (x, y), dikecilkan ke n piksel abu-abu, untuk pelacak. */
    private look(x: number, y: number, size: number, n: number, focal: number) {
        const { video } = this.p, ctx = this.cropCtx
        if (this.crop.width !== n) this.crop.width = this.crop.height = n
        const x0 = x - size / 2, y0 = y - size / 2, k = n / size
        ctx.fillStyle = '#808080'
        ctx.fillRect(0, 0, n, n)
        ctx.drawImage(video, x0, y0, size, size, 0, 0, n, n)
        const px = ctx.getImageData(0, 0, n, n).data
        if (this.gray.length !== n * n) this.gray = new Float32Array(n * n)
        for (let i = 0, j = 0; j < n * n; i += 4, j++) this.gray[j] = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11
        this.tracker.gambar(this.gray, n, n, focal * k, (video.videoWidth / 2 - x0) * k, (video.videoHeight / 2 - y0) * k)
        return k
    }

    /** Satu bingkai video baru: gambar latar, lalu ikuti atau cari jamnya. */
    private frame() {
        const { video, backdrop } = this.p, view = this.view(), tracker = this.tracker
        const w = view.width / view.scale, h = view.height / view.scale
        this.back.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, backdrop.width, backdrop.height)

        const began = performance.now()
        let ok = false
        if (tracker.pose) {
            const seen = poseInVideo(view, tracker.pose)
            this.look(seen.x, seen.y, seen.d * 1.8, 320, view.focal)
            ok = tracker.ikuti()
        }
        if (!tracker.pose) {
            // Bergantian: lingkaran penunjuk, lalu tempat terakhir jam terlihat.
            const ring = guideRing(view.width, view.height)
            const spot = this.guess && this.turn++ % 2 ? this.guess : { ...screenToVideo(view, ring.x, ring.y), d: ring.d / view.scale }
            const d = spot.d * this.look(spot.x, spot.y, spot.d * 2.1, 380, view.focal)
            ok = tracker.cari([190, 190], [d, d * 0.82, d * 1.16, d * 0.66], 0.3)
        }
        this.info.ms += (performance.now() - began - this.info.ms) * 0.1

        const pose = tracker.pose
        if (ok && pose) {
            const seen = poseInVideo(view, pose)
            this.guess = seen
            this.info.score = tracker.skor
            this.info.watchWidth = seen.d
            this.info.tilt = (Math.acos(Math.min(1, pose.R[8])) * 180) / Math.PI
            if (++this.steady >= ATTACH_FRAMES) {
                this.attached = true
                this.manual = false
                this.lostAt = 0
                this.pose = pose
            }
        } else {
            if (!pose || tracker.hilang > 2) this.steady = 0
            if (this.attached && !this.lostAt) this.lostAt = performance.now()
        }
        if (this.attached && this.lostAt && performance.now() - this.lostAt > LOST_MS) this.attached = false
        if (this.phase === 'search' && this.attached && this.steady >= LOCK_FRAMES) this.enter('light')
    }

    private drawLight(dt: number) {
        const ctx = this.glow, view = this.view(), { light } = this.p
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, light.width, light.height)
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
        this.ring += ((this.phase === 'search' ? 1 : 0) - this.ring) * ease(9, dt)
        if (this.ring > 0.02) this.drawGuide(ctx)
        const held = this.attached || this.manual || this.phase === 'light'
        this.dim += ((this.phase === 'search' ? 0 : 1) - this.dim) * ease(3.5, dt)
        this.beam += ((this.phase === 'card' && held ? 1 : 0) - this.beam) * ease(4.5, dt)
        if (this.dim > 0.01) this.drawDim(ctx, view, held)
        if (this.beam > 0.01 && this.pose && this.shown) this.drawBeam(ctx, view, this.pose, this.shown)
        if (this.phase !== 'search' && this.pose && held) this.drawHoles(ctx, view, this.pose)
    }

    private drawGuide(ctx: CanvasRenderingContext2D) {
        const ring = guideRing(innerWidth, innerHeight), r = (ring.d / 2) * (1 + 0.25 * (1 - this.ring))
        ctx.save()
        ctx.globalAlpha = this.ring
        ctx.shadowColor = 'rgba(26,22,19,.55)'
        ctx.shadowBlur = 6
        ctx.lineWidth = 1.5
        ctx.strokeStyle = this.attached ? `rgb(${ORANGE})` : `rgba(${CREAM},.9)`
        ctx.beginPath()
        ctx.arc(ring.x, ring.y, r + 7, 0, Math.PI * 2)
        ctx.stroke()
        for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2 - Math.PI / 2
            const behind = this.still ? 1 : (((this.clock * 0.55 - k / 12) % 1) + 1) % 1
            const on = this.attached ? 1 : Math.max(0, 1 - behind * 3.5)
            ctx.beginPath()
            ctx.arc(ring.x + Math.cos(a) * r * 0.74, ring.y + Math.sin(a) * r * 0.74, 3 + on * 2, 0, Math.PI * 2)
            ctx.fillStyle = on > 0.05 ? `rgba(${ORANGE},${0.55 + on * 0.45})` : `rgba(${CREAM},.85)`
            ctx.fill()
        }
        ctx.restore()
    }

    /** Ruangan meredup supaya cahaya hologramnya kelihatan; muka jamnya tetap terang. */
    private drawDim(ctx: CanvasRenderingContext2D, view: ReturnType<typeof makeView>, held: boolean) {
        const shade = (a: number) => `rgba(14,8,5,${(a * this.dim).toFixed(3)})`
        if (held && this.pose) {
            const c = facePoint(view, this.pose, 0, 0), e = facePoint(view, this.pose, 1, 0)
            const r = Math.hypot(e.x - c.x, e.y - c.y)
            const g = ctx.createRadialGradient(c.x, c.y, r * 0.7, c.x, c.y, r * 2.6)
            g.addColorStop(0, shade(0.12))
            g.addColorStop(1, shade(0.62))
            ctx.fillStyle = g
        } else ctx.fillStyle = shade(0.62)
        ctx.fillRect(0, 0, view.width, view.height)
    }

    /** Sinar proyektor: dari 12 lubang ke badan kartu, dengan cincin dan butir cahaya yang naik. */
    private drawBeam(ctx: CanvasRenderingContext2D, view: ReturnType<typeof makeView>, pose: WatchPose, to: { x: number; y: number; w: number; h: number }) {
        const { r } = Lacak.BENTUK, count = Lacak.LUB
        const t = this.phase === 'card' ? (performance.now() - this.phaseAt) / RISE_MS : 1
        // Kuat waktu kartunya terbentuk, lalu tinggal tipis supaya kartunya enak dibaca.
        const power = this.beam * (0.42 + 0.58 * (1 - unit((t - 0.75) / 0.5)))
        const holes = Array.from({ length: count }, (_, k) => {
            const a = (k / count) * Math.PI * 2
            return facePoint(view, pose, r * Math.cos(a), r * Math.sin(a))
        })
        const c = facePoint(view, pose, 0, 0)
        const radius = Math.max(...holes.map(h => Math.abs(h.x - c.x)))
        const foot = to.y + to.h / 2, high = to.y - to.h * 0.1
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'

        const cone = ctx.createLinearGradient(0, c.y, 0, high)
        cone.addColorStop(0, `rgba(${ORANGE},${0.5 * power})`)
        cone.addColorStop(0.45, `rgba(${ORANGE},${0.22 * power})`)
        cone.addColorStop(1, `rgba(${ORANGE},0)`)
        ctx.fillStyle = cone
        ctx.beginPath()
        ctx.moveTo(c.x - radius, c.y)
        ctx.lineTo(to.x - to.w * 0.56, high)
        ctx.lineTo(to.x + to.w * 0.56, high)
        ctx.lineTo(c.x + radius, c.y)
        ctx.fill()

        // Satu berkas tipis per lubang, menyebar ke lebar kartu.
        for (const h of holes) {
            const side = radius ? (h.x - c.x) / radius : 0
            const x = to.x + side * to.w * 0.5, y = foot - to.h * 0.35
            const ray = ctx.createLinearGradient(h.x, h.y, x, y)
            ray.addColorStop(0, `rgba(${CREAM},${0.6 * power})`)
            ray.addColorStop(1, `rgba(${ORANGE},0)`)
            ctx.strokeStyle = ray
            ctx.lineWidth = 1.4
            ctx.beginPath()
            ctx.moveTo(h.x, h.y)
            ctx.lineTo(x, y)
            ctx.stroke()
        }

        if (!this.still) {
            // Cincin lepas dari muka jam, memipih, dan melebar ke kaki kartu.
            for (let i = 0; i < 3; i++) {
                const q = (this.clock * 0.42 + i / 3) % 1, e = easeOut(q)
                const rx = radius + (to.w * 0.5 - radius) * e
                ctx.strokeStyle = `rgba(${CREAM},${0.5 * power * Math.sin(Math.PI * q)})`
                ctx.lineWidth = 1.5
                ctx.beginPath()
                ctx.ellipse(c.x + (to.x - c.x) * e, c.y + (foot - c.y) * e, rx, rx * (1 - 0.86 * e), 0, 0, Math.PI * 2)
                ctx.stroke()
            }
            for (let i = 0; i < 30; i++) {
                const h = holes[(i * 5) % count]
                const q = (this.clock * (0.3 + (i % 5) * 0.05) + i * 0.377) % 1
                const x = to.x + (((i * 0.618) % 1) - 0.5) * to.w * 1.05, y = foot - to.h * ((i * 0.271) % 1) * 0.8
                const e = q * q * (3 - 2 * q)
                ctx.fillStyle = `rgba(${CREAM},${0.9 * power * Math.sin(Math.PI * q)})`
                ctx.beginPath()
                ctx.arc(h.x + (x - h.x) * e + Math.sin(this.clock * 2 + i) * 3, h.y + (y - h.y) * e, 1 + (i % 3) * 0.5, 0, Math.PI * 2)
                ctx.fill()
            }
        }
        ctx.restore()
    }

    /** 12 lubang jam menyala searah jarum jam, mulai dari yang paling atas di layar. */
    private drawHoles(ctx: CanvasRenderingContext2D, view: ReturnType<typeof makeView>, pose: WatchPose) {
        const { r, j } = Lacak.BENTUK, count = Lacak.LUB
        const since = performance.now() - this.phaseAt
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        for (let i = 0; i < count; i++) {
            const a = (((this.firstHole + i) % count) / count) * Math.PI * 2
            const t = this.phase === 'card' || this.still ? 1 : unit((since - i * HOLE_MS) / 260)
            if (!t) continue
            const u = r * Math.cos(a), v = r * Math.sin(a)
            const c = facePoint(view, pose, u, v), x = facePoint(view, pose, u + j, v), y = facePoint(view, pose, u, v + j)
            const calm = this.phase === 'card' ? 0.62 + (this.still ? 0 : 0.12 * Math.sin(this.clock * 1.8 + i * 0.5)) : 1
            const flash = this.phase === 'card' ? 0 : Math.sin(Math.PI * unit(t)) * 0.8
            ctx.save()
            ctx.transform(x.x - c.x, x.y - c.y, y.x - c.x, y.y - c.y, c.x, c.y)
            const size = 1.9 + flash
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size)
            const power = easeOut(t) * calm
            g.addColorStop(0, `rgba(${CREAM},${0.95 * power})`)
            g.addColorStop(0.32, `rgba(${ORANGE},${0.9 * power})`)
            g.addColorStop(0.58, `rgba(${ORANGE},${0.28 * power})`)
            g.addColorStop(1, `rgba(${ORANGE},0)`)
            ctx.fillStyle = g
            ctx.beginPath()
            ctx.arc(0, 0, size, 0, Math.PI * 2)
            ctx.fill()
            ctx.restore()
        }
        ctx.restore()
    }

    private placeCard(dt: number) {
        const { card } = this.p
        if (this.phase !== 'card') return
        const view = this.view(), inset = this.p.insets()
        const held = this.attached || this.manual
        const seen = poseInVideo(view, this.pose!)
        const watch = {
            x: (seen.x - view.videoWidth / 2) * view.scale + view.width / 2,
            y: (seen.y - view.videoHeight / 2) * view.scale + view.height / 2,
            d: seen.d * view.scale,
            R: this.pose!.R,
        }
        const to = cardTarget(held ? watch : null, { width: view.width, height: view.height, ...inset, ratio: card.offsetHeight / card.offsetWidth })
        // Baru menempel: meluncur pelan. Sudah menempel: rapat mengikuti jam.
        this.stick = this.attached ? Math.min(1, this.stick + dt * 3.2) : 0
        const now = (this.at ??= { x: to.x, y: to.y, w: to.w, tx: to.tilt.x, ty: to.tilt.y })
        const move = this.still && !held ? 1 : ease(this.attached ? 10 + 60 * this.stick : 5, dt)
        now.x += (to.x - now.x) * move
        now.y += (to.y - now.y) * move
        now.w += (to.w - now.w) * ease(7, dt)
        now.tx += (to.tilt.x - now.tx) * ease(5, dt)
        now.ty += (to.tilt.y - now.ty) * ease(5, dt)

        // Hologram: sinar keluar dari jam, lalu kartu naik sambil dipindai dari bawah ke atas.
        const t = this.still ? 1 : unit((performance.now() - this.phaseAt) / RISE_MS)
        const rise = easeOut(unit((t - 0.12) / 0.6)), build = unit((t - 0.18) / 0.78)
        const from = held ? watch : now
        const x = from.x + (now.x - from.x) * rise, y = from.y + (now.y - from.y) * rise
        const scale = (now.w / card.offsetWidth) * (0.3 + 0.7 * rise)
        this.shown = { x, y, w: card.offsetWidth * scale, h: card.offsetHeight * scale }
        // Goyang pelan supaya lapisan hologramnya terasa berongga.
        const sway = this.still ? 0 : t
        const tx = now.tx + Math.sin(this.clock * 0.9) * 0.035 * sway
        const ty = now.ty + Math.sin(this.clock * 0.65) * 0.085 * sway
        const angle = Math.hypot(tx, ty)
        card.style.opacity = t < 0.18 ? '0' : '1'
        card.style.setProperty('--build', build.toFixed(4))
        card.dataset.built = String(build >= 1)
        card.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) translate(-50%,-50%) perspective(900px) `
            + `rotate3d(${(angle ? tx / angle : 1).toFixed(4)},${(angle ? ty / angle : 0).toFixed(4)},0,${angle.toFixed(4)}rad) scale(${scale.toFixed(4)})`
    }
}
