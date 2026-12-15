'use client'

import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

// Dial jam Asta: kayu, 12 lubang, satu titik oren (jam) dan satu titik krem
// (menit) yang berpindah antar-lubang, plus ukiran ombak di separuh bawah.
// Murni SVG + framer-motion, tanpa gambar, jadi tajam di layar apa pun.

const HOLES = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6
    return { x: 100 + 78 * Math.sin(a), y: 100 - 78 * Math.cos(a) }
})

const WAVES = [
    'M16 124 C44 116 60 100 80 88 S116 76 132 88 S168 100 192 92',
    'M12 134 C40 126 60 110 82 100 S116 88 132 100 S168 112 194 104',
    'M12 144 C40 136 60 122 84 112 S116 100 134 112 S168 124 196 116',
    'M14 154 C42 146 62 134 86 124 S118 112 136 124 S168 136 196 128',
    'M18 164 C46 158 66 146 88 136 S120 126 138 136 S170 148 194 140',
    'M26 174 C52 168 72 158 92 148 S122 140 140 148 S172 160 190 154',
    'M38 184 C60 178 78 170 96 162 S124 154 142 162 S170 172 180 168',
]

/** Lubang (0–11) yang ditunjuk titik oren (jam) dan titik krem (menit). */
export function astaHandHoles(date: Date) {
    const hour = Math.round((date.getHours() % 12) + date.getMinutes() / 60) % 12
    const minute = Math.round(date.getMinutes() / 5) % 12
    return { hour, minute }
}

/** Posisi jarum sekarang, diperbarui tiap 30 detik. */
function useAstaTime() {
    const [holes, setHoles] = useState(() => astaHandHoles(new Date()))
    useEffect(() => {
        const timer = setInterval(() => setHoles(astaHandHoles(new Date())), 30000)
        return () => clearInterval(timer)
    }, [])
    return holes
}

function Dot({ hole, color, turns, spin, delay = 0 }: { hole: number; color: 'orange' | 'cream'; turns: number; spin: boolean; delay?: number }) {
    const angle = hole * 30
    return (
        <motion.div
            className="absolute inset-0"
            initial={spin ? { rotate: angle - turns * 360 } : false}
            animate={{ rotate: angle }}
            transition={spin ? { duration: 2.1, delay, ease: [0.5, 0, 0.15, 1] } : { duration: 0.6, ease: 'easeInOut' }}
        >
            <span
                className="absolute left-1/2 top-[11%] h-[12.4%] w-[12.4%] -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                    background: color === 'orange'
                        ? 'radial-gradient(circle at 40% 35%, #FFA54D, #E57F22)'
                        : 'radial-gradient(circle at 40% 35%, #FFFAF0, #E8E0CF)',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.5)',
                }}
            />
        </motion.div>
    )
}

interface AstaDialProps {
    size?: number
    /** true: titik berputar cepat lalu berhenti di jam sekarang (sapaan saat di-tap). */
    spin?: boolean
    className?: string
}

/** Dial Asta. Titik oren = jam, titik krem = menit, mengikuti jam pengunjung. */
export function AstaDial({ size = 180, spin = false, className = '' }: AstaDialProps) {
    const still = useReducedMotion()
    const { hour, minute } = useAstaTime()
    const animate = spin && !still

    return (
        <div
            role="img"
            aria-label="Dial jam Asta"
            data-asta-dial=""
            className={`relative shrink-0 select-none overflow-hidden rounded-full ${className}`}
            style={{
                width: size,
                height: size,
                background: 'repeating-linear-gradient(100deg, rgba(0,0,0,0.07) 0 1px, rgba(0,0,0,0) 1px 4px), radial-gradient(circle at 35% 28%, #5C4031 0%, #3D2A1F 62%, #2C1E16 100%)',
                boxShadow: '0 18px 36px rgba(58,39,29,0.28), 0 2px 4px rgba(58,39,29,0.3), inset 0 1px 1px rgba(255,255,255,0.12)',
            }}
        >
            <svg viewBox="0 0 200 200" width={size} height={size} className="absolute inset-0" aria-hidden="true">
                <g fill="none" strokeLinecap="round">
                    <g stroke="#241710" strokeWidth={2.2}>
                        {WAVES.map(d => <path key={d} d={d} />)}
                    </g>
                    <g stroke="rgba(255,235,215,0.1)" strokeWidth={1.2} transform="translate(0 -1.8)">
                        {WAVES.slice(0, 6).map(d => <path key={d} d={d} />)}
                    </g>
                </g>
                {HOLES.map(({ x, y }, i) => (
                    <g key={i}>
                        <circle cx={x} cy={y + 0.8} r={13} fill="rgba(255,235,215,0.12)" />
                        <circle cx={x} cy={y} r={13} fill="#0C0907" />
                        <circle cx={x} cy={y + 2.5} r={10.5} fill="none" stroke="#000" strokeOpacity={0.55} strokeWidth={3} />
                    </g>
                ))}
            </svg>
            <Dot hole={minute} color="cream" turns={animate ? 4 : 0} spin={animate} />
            <Dot hole={hour} color="orange" turns={animate ? 2 : 0} spin={animate} delay={0.05} />
        </div>
    )
}

/**
 * Sapaan "Asta": riak tipis seperti HP baru menempel ke jam, lalu titik oren
 * dan krem berputar dan berhenti di jam tap.
 */
export default function AstaAnimation({ size = 200 }: { size?: number }) {
    const still = useReducedMotion()
    return (
        <div className="relative" style={{ width: size, height: size }}>
            {!still && [0, 0.3].map(delay => (
                <motion.span
                    key={delay}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border-[1.5px]"
                    style={{ borderColor: delay ? '#EE8A2E' : '#3A271D' }}
                    initial={{ scale: 1, opacity: 0.6 }}
                    animate={{ scale: 1.7, opacity: 0 }}
                    transition={{ duration: 2.2, delay, ease: [0.2, 0.7, 0.3, 1] }}
                />
            ))}
            <motion.div
                initial={still ? false : { scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.6, ease: [0.2, 1.3, 0.4, 1] }}
            >
                <AstaDial size={size} spin />
            </motion.div>
        </div>
    )
}

/** Tulisan Gentanala untuk kepala kartu Asta. */
export function GentanalaWordmark({ className = '' }: { className?: string }) {
    return <span className={`font-bold tracking-[-0.01em] ${className}`}>Gentanala</span>
}

const ENGRAVING = Array.from({ length: 9 }, (_, i) => {
    const y = 70 + i * 22
    return `M-10 ${y} C60 ${y - 30} 110 ${y - 50} 170 ${y - 40} S280 ${y + 10} 400 ${y - 30}`
})

/** Ukiran ombak dial Asta, untuk latar kepala kartu. Warna ikut currentColor. */
export function AstaWaves({ className = '' }: { className?: string }) {
    return (
        <svg viewBox="0 0 390 300" preserveAspectRatio="xMidYMin slice" className={className} aria-hidden="true">
            <g fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round">
                {ENGRAVING.map(d => <path key={d} d={d} />)}
            </g>
        </svg>
    )
}

/**
 * Strip 12 lubang Asta: titik oren di lubang jam, titik krem di lubang menit
 * (jam pengunjung), sebagai tanda kartu dibuka dari jam Asta.
 */
export function AstaTimeStrip({ className = '' }: { className?: string }) {
    const { hour, minute } = useAstaTime()
    return (
        <span className={`inline-flex items-center gap-[5px] rounded-full bg-[#3A271D] px-2.5 py-[7px] ${className}`} aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
                <span
                    key={i}
                    className="h-2 w-2 rounded-full"
                    style={{ background: i === hour ? '#EE8A2E' : i === minute ? '#F2ECDF' : '#1E140F' }}
                />
            ))}
        </span>
    )
}
