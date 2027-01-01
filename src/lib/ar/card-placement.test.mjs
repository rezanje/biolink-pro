import assert from 'node:assert/strict'
import { cardTarget, cardTilt, facePoint, flatPose, guideRing, makeView, poseInVideo, screenToVideo, topHole } from './card-placement.mjs'

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`)
const view = makeView(390, 844, 1080, 1920)

// pose datar di titik layar -> kembali ke titik layar yang sama
const pose = flatPose(view, 120, 300, 200)
near(facePoint(view, pose, 0, 0).x, 120)
near(facePoint(view, pose, 0, 0).y, 300)
near(facePoint(view, pose, 1, 0).x - facePoint(view, pose, -1, 0).x, 200)
// dan cocok dengan letak di video
const seen = poseInVideo(view, pose), video = screenToVideo(view, 120, 300)
near(seen.x, video.x); near(seen.y, video.y); near(seen.d, 200 / view.scale)

// lubang 9 ada di sudut 270 derajat = atas layar
assert.equal(topHole(view, pose, 0.74, 12), 9)

// miring: atas jam menjauh -> atas kartu ikut menjauh (rotateX positif), tapi dibatasi
const tilt = deg => { const a = deg * Math.PI / 180, c = Math.cos(a), s = -Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c] }
assert.deepEqual(cardTilt(tilt(0)), { x: 0, y: 0 })
near(cardTilt(tilt(20)).x, 10 * Math.PI / 180)
near(cardTilt(tilt(60)).x, 18 * Math.PI / 180)

// putaran jam di bidang layar tidak memutar kartu
const roll = [0, -1, 0, 1, 0, 0, 0, 0, 1]
assert.deepEqual(cardTilt(roll), { x: 0, y: 0 })

// kartu selalu di dalam area aman dan cukup besar, di HP kecil sampai desktop
for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1280, 800]]) {
    const area = { width, height, top: 64, bottom: 150, ratio: height > width ? 1.45 : 0.5 }
    const ring = guideRing(width, height)
    for (const watch of [null, { ...ring, R: tilt(0) }, { x: 0, y: 0, d: 60, R: tilt(30) }, { x: width, y: height, d: 900, R: tilt(0) }]) {
        const c = cardTarget(watch, area), h = c.w * area.ratio
        assert.ok(c.x - c.w / 2 >= 0 && c.x + c.w / 2 <= width, `x ${width}`)
        assert.ok(c.y - h / 2 >= area.top - 1e-6 && c.y + h / 2 <= height - area.bottom + 1e-6, `y ${width}x${height}`)
        if (height > width) assert.ok(c.w >= 195, `w ${c.w}`)
    }
}
// di lingkaran penunjuk, kartu ada di atas pusat jam
const ring = guideRing(390, 844)
const c = cardTarget({ ...ring, R: tilt(0) }, { width: 390, height: 844, top: 70, bottom: 160, ratio: 1.45 })
assert.ok(c.y + (c.w * 1.45) / 2 < ring.y)
assert.ok(c.w >= 270)
console.log('card-placement ok')
