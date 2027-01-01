// Kecil dan ikut halaman kartu: kamera harus diminta langsung dari sentuhan
// orang, sementara pelacak dan layarnya masih dimuat.

export const cameraSupported = () =>
    typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'

export function openBackCamera(): Promise<MediaStream> {
    if (!cameraSupported()) return Promise.reject(new DOMException('Camera API missing', 'NotSupportedError'))
    return navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            frameRate: { ideal: 30 },
        },
    })
}

export const stopCamera = (stream: MediaStream | null | undefined) =>
    stream?.getTracks().forEach(track => track.stop())
