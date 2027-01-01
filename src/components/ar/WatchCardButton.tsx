'use client'

import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { ScanLine } from 'lucide-react'
import { useUiLanguage } from '@/components/UiLanguageProvider'
import { openBackCamera, stopCamera } from '@/lib/ar/open-camera'

export interface WatchCard {
    name: string
    role?: string
    company?: string
    handle?: string
    bio?: string
    photo?: string
}

export interface WatchCardAction {
    id: string
    label: string
    icon: ReactNode
    href?: string
    onClick?: () => void
}

export interface WatchCardStageProps {
    card: WatchCard
    /** Aksi utama (Simpan kontak): tombol lebar di bawah layar. */
    primary: WatchCardAction
    /** WhatsApp dan tautan lain: tombol ikon di bawah layar. */
    actions: WatchCardAction[]
    stream: MediaStream
    /** Tampilkan angka pelacak (halaman tes). */
    debug?: boolean
    onClose: (failed?: boolean) => void
}

type Stage = { view: ComponentType<WatchCardStageProps>; stream: MediaStream }

/**
 * Tombol "Munculin dari jam". Kamera diminta langsung dari sentuhan; pelacak
 * dan layarnya baru dimuat saat itu juga. Selama menunggu, dan kalau gagal,
 * kartu nama biasa di belakangnya tetap utuh.
 */
export default function WatchCardButton({ className = '', ...props }: Omit<WatchCardStageProps, 'stream' | 'onClose'> & { className?: string }) {
    const { t } = useUiLanguage()
    const [waiting, setWaiting] = useState(false)
    const [stage, setStage] = useState<Stage | null>(null)
    const [notice, setNotice] = useState('')
    const button = useRef<HTMLButtonElement>(null)
    const alive = useRef(true)
    const live = useRef<MediaStream | null>(null)

    useEffect(() => {
        alive.current = true
        return () => {
            alive.current = false
            stopCamera(live.current)
            live.current = null
        }
    }, [])

    const open = async () => {
        if (waiting || stage) return
        setNotice('')
        setWaiting(true)
        const camera = openBackCamera()
        try {
            const [stream, view] = await Promise.all([camera, import('./WatchCardStage')])
            if (!alive.current) return stopCamera(stream)
            live.current = stream
            setStage({ stream, view: view.default })
        } catch (error) {
            // Izin datang tapi layarnya gagal dimuat: kamera jangan sampai tetap nyala.
            camera.then(stopCamera, () => {})
            const denied = ['NotAllowedError', 'SecurityError'].includes((error as Error)?.name)
            setNotice(denied
                ? 'Camera access was not allowed. The full card is still here.'
                : 'The camera could not be opened here. The full card is still here.')
        } finally {
            setWaiting(false)
        }
    }

    const close = useCallback((failed?: boolean) => {
        stopCamera(live.current)
        live.current = null
        setStage(null)
        setNotice(failed ? 'The camera stopped. The full card is still here.' : '')
        requestAnimationFrame(() => button.current?.focus({ preventScroll: true }))
    }, [])

    return (
        <div className={className} data-watch-card="">
            <button
                ref={button}
                type="button"
                onClick={open}
                aria-disabled={waiting}
                className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full border-[1.5px] border-[#EE8A2E] bg-[#EE8A2E]/10 px-5 text-base font-semibold text-inherit transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EE8A2E]"
            >
                <ScanLine className="h-5 w-5 text-[#C2660F]" aria-hidden="true" />
                {t(waiting ? 'Allow the camera first' : 'Bring it out of the watch')}
            </button>
            <p className="mt-2 text-center text-[13px] leading-snug opacity-75">
                {t('Uses your camera. The picture is only processed on your phone, never sent or saved.')}
            </p>
            <p role="status" className={notice ? 'mt-2 rounded-2xl bg-black/5 px-4 py-3 text-center text-sm' : 'sr-only'}>{notice && t(notice)}</p>
            {stage && <stage.view {...props} stream={stage.stream} onClose={close} />}
        </div>
    )
}
