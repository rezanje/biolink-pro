/** Tipe untuk lacak.js (pelacak jam 12 lubang). Satuan pose: jari-jari cakram = 1. */
export interface WatchPose {
    /** Putaran 3x3, baris demi baris. x kanan, y bawah, z menjauhi kamera. */
    R: number[]
    t: number[]
}
export class Pelacak {
    pose: WatchPose | null
    skor: number
    hilang: number
    lupa(): void
    gambar(gray: Float32Array, w: number, h: number, f: number, cx: number, cy: number): void
    cari(center: [number, number], diameters: number[], reach?: number): boolean
    ikuti(): boolean
}
export const BENTUK: { r: number; j: number }
export const LUB: number
declare const Lacak: { Pelacak: typeof Pelacak; BENTUK: typeof BENTUK; LUB: number }
export default Lacak
