'use client'

import { Download, Globe, Instagram, Linkedin, Mail, MessageCircle } from 'lucide-react'
import WatchCardButton, { type WatchCardAction } from '@/components/ar/WatchCardButton'
import { UiLanguageProvider } from '@/components/UiLanguageProvider'
import { AstaTimeStrip, AstaWaves, GentanalaWordmark } from '@/components/special/AstaAnimation'
import { downloadVCard } from '@/lib/vcard'

// Orang dan perusahaannya karangan. Fotonya gambar vektor, dan WhatsApp-nya
// tanpa nomor, supaya tes ini tidak pernah menghubungi orang sungguhan.
const PHOTO = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300">
<defs><linearGradient id="b" x2="0" y2="1"><stop stop-color="#f0a050"/><stop offset="1" stop-color="#c9621a"/></linearGradient></defs>
<rect width="240" height="300" fill="url(#b)"/>
<path d="M20 300c4-62 44-84 100-84s96 22 100 84z" fill="#2c1e16"/>
<path d="M98 180h44v44c0 14-44 14-44 0z" fill="#b97a50"/>
<ellipse cx="120" cy="138" rx="45" ry="56" fill="#d19468"/>
<path d="M72 140c-8-58 20-86 52-84 34 0 54 30 44 84-4-26-14-40-26-48-22 12-46 10-58 8-6 10-10 22-12 40z" fill="#1e140f"/>
<path d="M92 222l28 30 28-30 10 6-38 72-38-72z" fill="#f4f2ec"/></svg>`)}`

const CARD = { name: 'Raka Wirasena', role: 'Direktur Kreatif', company: 'Studio Lintang', handle: 'kartu-contoh', bio: 'Merancang identitas merek dan ruang pamer untuk jenama lokal. Senang ngobrol soal kayu, cahaya, dan kopi.', photo: PHOTO }

const SAVE: WatchCardAction = {
    id: 'save',
    label: 'Simpan kontak',
    icon: <Download aria-hidden="true" />,
    onClick: () => downloadVCard({ displayName: CARD.name, job_title: CARD.role, company: CARD.company, email: 'raka@example.com', bio: 'Kartu contoh untuk tes', slug: 'kartu-contoh' }),
}

const ACTIONS: WatchCardAction[] = [
    { id: 'whatsapp', label: 'WhatsApp', icon: <MessageCircle aria-hidden="true" />, href: 'https://wa.me/?text=Halo%2C%20ini%20tes%20kartu%20Gentanala' },
    { id: 'email', label: 'Email', icon: <Mail aria-hidden="true" />, href: 'mailto:raka@example.com' },
    { id: 'instagram', label: 'Instagram', icon: <Instagram aria-hidden="true" />, href: 'https://www.instagram.com/' },
    { id: 'linkedin', label: 'LinkedIn', icon: <Linkedin aria-hidden="true" />, href: 'https://www.linkedin.com/' },
    { id: 'website', label: 'Situs web', icon: <Globe aria-hidden="true" />, href: 'https://example.com/' },
]

export default function SampleCard() {
    return <UiLanguageProvider mode="visitor"><Sample /></UiLanguageProvider>
}

function Sample() {
    return (
        <div
            className="public-card relative min-h-screen font-sans md:mx-auto md:my-8 md:min-h-0 md:max-w-[430px] md:overflow-hidden md:rounded-[40px] md:border md:shadow-2xl"
            data-card-template="asta"
            data-card-mode="light"
        >
            <header className="card-asta-header">
                <GentanalaWordmark className="text-[17px]" />
                <span className="text-sm text-[#6b5d52]">Kartu contoh</span>
            </header>
            <div className="card-hero w-full" style={{ height: 'min(48vh, 370px)' }}>
                <div className="card-asta-hero relative h-full w-full">
                    <AstaWaves className="card-asta-waves absolute inset-x-0 top-[-56px] h-[300px] w-full" />
                    <div className="card-asta-photo">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={CARD.photo} alt={CARD.name} className="h-full w-full object-cover object-top" />
                    </div>
                </div>
            </div>
            <div className="card-content relative z-10">
                <div className="card-info">
                    <div className="card-asta-strip"><AstaTimeStrip /><span>Di-tap dari Asta</span></div>
                    <h1 className="card-title">{CARD.name}</h1>
                    <div className="card-role flex items-center gap-2">
                        <span>{CARD.role}</span><span className="opacity-50">•</span><span>{CARD.company}</span>
                    </div>
                </div>
                <div className="card-socials flex">
                    {ACTIONS.map(action => (
                        <a key={action.id} href={action.href} target="_blank" rel="noopener noreferrer" aria-label={action.label} className="flex items-center justify-center [&>svg]:h-6 [&>svg]:w-6">{action.icon}</a>
                    ))}
                </div>
                <WatchCardButton className="mb-4" card={CARD} primary={SAVE} actions={ACTIONS} debug />
                <div className="card-actions flex gap-2">
                    <button type="button" onClick={SAVE.onClick} className="flex flex-1 items-center justify-center gap-3 py-4 text-base">
                        <Download className="h-5 w-5" aria-hidden="true" /> {SAVE.label}
                    </button>
                </div>
            </div>
        </div>
    )
}
