// Salin teks yang baru didapat setelah link terkunci di server. Safari hanya
// mengizinkannya kalau clipboard.write dipanggil langsung dari tap dengan Promise.
export async function copyDeferred(text: Promise<string>): Promise<void> {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const blob = text.then(t => new Blob([t], { type: 'text/plain' }))
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
        return
    }
    await copyText(await text)
}

// Salin teks; cadangan execCommand untuk browser lama / tanpa izin clipboard.
export function copyText(text: string): Promise<void> {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text)
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    ta.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    ta.remove()
    return ok ? Promise.resolve() : Promise.reject(new Error('copy failed'))
}
