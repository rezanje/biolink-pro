// Siapa yang kartunya punya tombol "Munculin dari jam". Masa percobaan: hanya
// kartu pendiri Gentanala, dicek dari id akun pemilik kartu (link bisa
// diganti, id tidak).
const PILOT_OWNERS = new Set(['47a89ca1-a84b-429d-a7d4-cabb92b5508e'])

/** @param {{user_id?: unknown}|null|undefined} profile */
export function canShowWatchCard(profile) {
    return PILOT_OWNERS.has(/** @type {string} */ (profile?.user_id))
}
