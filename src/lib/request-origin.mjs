/**
 * Origin publik dari sebuah request. Di Docker (Next standalone) `request.url`
 * berisi alamat bind container (https://0.0.0.0:3000), bukan domain yang dibuka
 * pengunjung, jadi host diambil dari header Host yang diteruskan Traefik/Vercel.
 */
export function requestOrigin(request) {
    const url = new URL(request.url)
    const host = request.headers.get('host')
    if (!host) return url.origin
    const forwarded = (request.headers.get('x-forwarded-proto') || '').split(',')[0].trim()
    const protocol = forwarded === 'https' || forwarded === 'http' ? forwarded : url.protocol.replace(':', '')
    try { return new URL(`${protocol}://${host}`).origin } catch { return url.origin }
}

/** Tanpa header Origin (bukan panggilan lintas situs dari browser) dianggap aman. */
export function isSameOriginRequest(request) {
    const origin = request.headers.get('origin')
    if (!origin) return true
    try { return new URL(origin).host === new URL(requestOrigin(request)).host } catch { return false }
}
