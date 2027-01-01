'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { AstaTimeStrip, AstaWaves, GentanalaWordmark } from '@/components/special/AstaAnimation'
import { useUiLanguage } from '@/components/UiLanguageProvider'
import { TOUCH_AFTER, WatchScene, type SceneInfo, type SceneStatus } from '@/lib/ar/watch-scene'
import type { WatchCardAction, WatchCardStageProps } from './WatchCardButton'
import styles from './WatchCardStage.module.css'

function hintFor({ phase, attached, seconds }: SceneStatus, manual: boolean) {
    if (phase === 'light') return ''
    if (phase === 'card') return attached || manual ? '' : 'Point back at the watch'
    if (attached) return 'Got it. Hold still'
    if (seconds >= TOUCH_AFTER) return 'Not found yet. Touch the watch on screen'
    if (seconds >= 9) return 'Try a brighter spot, away from reflections'
    if (seconds >= 5) return 'Fit the watch in the circle, about 20 cm away'
    return 'Point at the watch'
}

function Action({ action, className }: { action: WatchCardAction; className: string }) {
    const wide = className === styles.primary
    const content = <>{action.icon}{wide && <span>{action.label}</span>}</>
    const label = wide ? undefined : action.label
    return action.href
        ? <a className={className} href={action.href} onClick={action.onClick} aria-label={label} title={label} {...(/^https?:/i.test(action.href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{content}</a>
        : <button type="button" className={className} onClick={action.onClick} aria-label={label} title={label}>{content}</button>
}

/** Layar kamera: jam dicari, 12 lubangnya menyala, lalu kartu lengkapnya diproyeksikan sebagai hologram di atasnya. */
export default function WatchCardStage({ card, primary, actions, stream, debug, onClose }: WatchCardStageProps) {
    const { t } = useUiLanguage()
    const root = useRef<HTMLDivElement>(null)
    const video = useRef<HTMLVideoElement>(null)
    const backdrop = useRef<HTMLCanvasElement>(null)
    const light = useRef<HTMLCanvasElement>(null)
    const cardBox = useRef<HTMLDivElement>(null)
    const top = useRef<HTMLDivElement>(null)
    const bar = useRef<HTMLDivElement>(null)
    const scene = useRef<WatchScene | null>(null)
    const [status, setStatus] = useState<SceneStatus>({ phase: 'search', attached: false, seconds: 0 })
    const [touched, setTouched] = useState(false)
    const [info, setInfo] = useState<SceneInfo | null>(null)

    useEffect(() => {
        const live = new WatchScene({
            stream,
            video: video.current!,
            backdrop: backdrop.current!,
            light: light.current!,
            card: cardBox.current!,
            insets: () => ({ top: top.current!.offsetHeight + 8, bottom: bar.current!.offsetHeight + 12 }),
            onStatus: next => {
                setStatus(next)
                // Sesudah jamnya benar-benar kebaca, kartu tidak lagi dianggap ditaruh dengan jari.
                if (next.attached) setTouched(false)
            },
            onInfo: debug ? setInfo : undefined,
            onFail: () => onClose(true),
        })
        scene.current = live
        live.start()

        // Kamera mati juga kalau halaman ditinggalkan (termasuk tombol kembali).
        const leave = () => onClose()
        const key = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
        addEventListener('pagehide', leave)
        addEventListener('keydown', key)
        const overflow = document.documentElement.style.overflow
        document.documentElement.style.overflow = 'hidden'
        root.current?.focus({ preventScroll: true })
        return () => {
            live.stop()
            removeEventListener('pagehide', leave)
            removeEventListener('keydown', key)
            document.documentElement.style.overflow = overflow
        }
    }, [stream, debug, onClose])

    const out = status.phase === 'card'
    const hint = hintFor(status, touched)
    const place = [card.role, card.company].filter(Boolean)
    // Di kartu hanya ditampilkan; yang disentuh tetap tombol di bawah layar.
    const shown = actions.length > 6 ? actions.slice(0, 5) : actions

    return createPortal(
        <div ref={root} className={styles.stage} role="dialog" aria-modal="true" aria-label={t("{name}'s card from the watch", { name: card.name })} tabIndex={-1} data-phase={status.phase} data-attached={status.attached}>
            <video ref={video} className={styles.video} playsInline muted aria-hidden="true" />
            <canvas ref={backdrop} className={styles.layer} aria-hidden="true" />
            <canvas
                ref={light}
                className={styles.layer}
                aria-hidden="true"
                onClick={event => {
                    if (status.phase !== 'search' || status.attached || status.seconds < TOUCH_AFTER) return
                    setTouched(true)
                    scene.current?.touch(event.clientX, event.clientY)
                }}
            />

            <div ref={cardBox} className={styles.card} aria-hidden={!out}>
                <div className={styles.holo}>
                    <div className={styles.plate}><AstaWaves className={styles.waves} /></div>
                    <div className={styles.photo}>
                        {card.photo
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={card.photo} alt="" />
                            : <span>{card.name.trim()[0]?.toUpperCase() || 'G'}</span>}
                    </div>
                    <div className={styles.head}><GentanalaWordmark /><AstaTimeStrip className={styles.strip} /></div>
                    <div className={styles.text}>
                        <p className={styles.name}>{card.name}</p>
                        {card.handle && <p className={styles.handle}>@{card.handle}</p>}
                        {place.length > 0 && <p className={styles.place}>{place.join(' · ')}</p>}
                        {card.bio && <p className={styles.bio}>{card.bio}</p>}
                        {shown.length > 0 && <ul className={styles.links}>
                            {shown.map(link => <li key={link.id}>{link.icon}<span>{link.label}</span></li>)}
                            {actions.length > shown.length && <li className={styles.more}>+{actions.length - shown.length}</li>}
                        </ul>}
                    </div>
                    <div className={styles.lines} />
                    <div className={styles.frame} />
                </div>
                <div className={styles.scan} />
            </div>

            <div ref={top} className={styles.top}>
                <p role="status" className={styles.hint} data-empty={!hint}>{hint && t(hint)}</p>
                <button type="button" className={styles.close} onClick={() => onClose()} aria-label={t('Close the camera and go back to the card')}><X aria-hidden="true" /></button>
            </div>

            <div ref={bar} className={styles.bar}>
                {debug && info && <p className={styles.info}>
                    {`cocok ${Math.round(info.score * 100)}% · jam ${Math.round(info.watchWidth)}px · miring ${Math.round(info.tilt)}° · ${info.fps} fps · ${info.ms.toFixed(0)} ms · ${info.video}`}
                </p>}
                {out
                    ? <div className={styles.actions}>
                        <Action action={primary} className={styles.primary} />
                        {actions.length > 0 && <div className={styles.icons}>{actions.map(action => <Action key={action.id} action={action} className={styles.icon} />)}</div>}
                    </div>
                    : <p className={styles.privacy}>{t('Uses your camera. The picture is only processed on your phone, never sent or saved.')}</p>}
            </div>
        </div>,
        document.body,
    )
}
