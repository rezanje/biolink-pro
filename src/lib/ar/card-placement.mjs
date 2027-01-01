// Hitungan letak kartu yang keluar dari jam: dari hasil pelacak (lacak.js) ke
// piksel layar. Murni angka, tanpa DOM, supaya bisa dites di Node.

/** Kamera diperbesar supaya HP tidak perlu terlalu dekat (lensa buram < 15-20 cm). */
export const ZOOM = 1.7
/** Panjang fokus kamera HP, dibanding sisi terpanjang videonya. */
const FOCAL = 0.785
/** Kartu hanya ikut sebagian miringnya jam; sisanya selalu condong ke layar. */
const TILT_SHARE = 0.5
const TILT_MAX = (18 * Math.PI) / 180

const clamp = (v, lo, hi) => (hi < lo ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)))

/** Ukuran bersama layar + video. Video memenuhi layar (cover), lalu diperbesar. */
export function makeView(width, height, videoWidth, videoHeight) {
    const scale = Math.max(width / videoWidth, height / videoHeight) * ZOOM
    const focal = Math.max(videoWidth, videoHeight) * FOCAL
    return { width, height, videoWidth, videoHeight, scale, focal }
}

/** Lingkaran penunjuk: tempat menaruh jam di layar. Di HP tegak agak ke bawah, supaya hologramnya muat di atas jam. */
export function guideRing(width, height) {
    return { x: width / 2, y: height * (height > width ? 0.62 : 0.42), d: Math.min(width * 0.5, height * 0.3) }
}

export function screenToVideo(view, x, y) {
    return {
        x: (x - view.width / 2) / view.scale + view.videoWidth / 2,
        y: (y - view.height / 2) / view.scale + view.videoHeight / 2,
    }
}

/** Titik tengah dan lebar jam di video, dari pose pelacak. */
export function poseInVideo(view, pose) {
    const [x, y, z] = pose.t
    return {
        x: (x / z) * view.focal + view.videoWidth / 2,
        y: (y / z) * view.focal + view.videoHeight / 2,
        d: (2 * view.focal) / z,
    }
}

/** Titik (u, v) di muka jam ke layar. */
export function facePoint(view, pose, u, v) {
    const { R, t } = pose
    const z = R[6] * u + R[7] * v + t[2]
    const k = (view.focal * view.scale) / z
    return {
        x: (R[0] * u + R[1] * v + t[0]) * k + view.width / 2,
        y: (R[3] * u + R[4] * v + t[1]) * k + view.height / 2,
    }
}

/** Pose jam yang lurus menghadap layar di titik tertentu (dipakai saat jam ditunjuk dengan jari). */
export function flatPose(view, x, y, d) {
    const F = view.focal * view.scale
    const z = (2 * F) / d
    return {
        R: [1, 0, 0, 0, 1, 0, 0, 0, 1],
        t: [((x - view.width / 2) / F) * z, ((y - view.height / 2) / F) * z, z],
    }
}

/** Lubang yang paling atas di layar. Pelacak tidak tahu arah jam 12. */
export function topHole(view, pose, radius, count) {
    let best = 0
    let bestY = Infinity
    for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2
        const { y } = facePoint(view, pose, radius * Math.cos(a), radius * Math.sin(a))
        if (y < bestY) { bestY = y; best = k }
    }
    return best
}

/**
 * Miring kartu untuk CSS rotate3d (x, y; sudutnya panjang vektor, radian).
 * Tanpa putaran di bidang layar: arah atas kartu selalu ikut layar.
 */
export function cardTilt(R) {
    const nx = R[2], ny = R[5], flat = Math.hypot(nx, ny)
    if (flat < 1e-6) return { x: 0, y: 0 }
    const angle = Math.min(TILT_MAX, Math.atan2(flat, R[8]) * TILT_SHARE)
    return { x: (ny / flat) * angle, y: (-nx / flat) * angle }
}

/**
 * Tujuan kartu di layar. Kartu melayang di atas jam dan muka jamnya tetap
 * kelihatan sebisanya, tapi kartu tidak pernah mengecil sampai susah dibaca
 * dan tidak pernah keluar dari area aman.
 * @param {{x:number,y:number,d:number,R:number[]}|null} watch null = jam hilang, kartu ke tengah layar
 * @param {{width:number,height:number,top:number,bottom:number,ratio:number}} area ratio = tinggi/lebar kartu
 */
export function cardTarget(watch, area) {
    const { width, height, top, bottom, ratio } = area
    const room = height - top - bottom
    const widest = Math.min(width - 40, ratio < 1 ? 420 : 330, room / ratio)
    if (!watch) return { x: width / 2, y: top + room / 2, w: widest, tilt: { x: 0, y: 0 } }
    const edge = watch.y - watch.d * 0.26
    const w = clamp((edge - top) / ratio, widest * 0.84, widest)
    const h = w * ratio
    return {
        x: clamp(watch.x - watch.R[2] * h * 0.25, w / 2 + 12, width - w / 2 - 12),
        y: clamp(edge - h / 2, top + h / 2, height - bottom - h / 2),
        w,
        tilt: cardTilt(watch.R),
    }
}

/** Faktor pelunakan gerak yang tidak bergantung pada kecepatan bingkai. */
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt)
