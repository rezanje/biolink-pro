'use client'

import { motion, useReducedMotion } from 'framer-motion'

interface RocketAnimationProps {
    size?: number // lebar & tinggi dalam px
    accent?: string
}

// Ujung ekor roket setelah dimiringkan 45° (titik 100,146 diputar di 100,100).
const TAIL = { x: 67, y: 133 }

// Kepulan asap: muncul di ekor roket, membesar, melayang ke kiri-bawah, lalu memudar.
const PUFFS = [
    { delay: 0, dx: -46, dy: 40, r: 9 },
    { delay: 0.32, dx: -38, dy: 52, r: 11 },
    { delay: 0.64, dx: -56, dy: 30, r: 8 },
    { delay: 0.96, dx: -42, dy: 46, r: 12 },
    { delay: 1.28, dx: -60, dy: 44, r: 10 },
    { delay: 1.6, dx: -34, dy: 58, r: 9 },
]

// Garis kecepatan tipis di belakang roket, sejajar arah terbang (kanan-atas).
const STREAKS = [
    { x: 28, y: 92, len: 26, delay: 0 },
    { x: 46, y: 150, len: 34, delay: 0.5 },
    { x: 104, y: 168, len: 22, delay: 0.9 },
]

/**
 * Sapaan "Rocket Series": roket merah-putih terbang dengan asap bergerak.
 * Murni SVG + framer-motion, tanpa gambar, jadi tajam di layar apa pun.
 */
export default function RocketAnimation({ size = 180, accent = '#C8102E' }: RocketAnimationProps) {
    const still = useReducedMotion()

    return (
        <div
            role="img"
            aria-label="Roket terbang"
            className="relative select-none pointer-events-none"
            style={{ width: size, height: size }}
        >
            <svg viewBox="0 0 200 200" width={size} height={size} overflow="visible">
                {/* Garis kecepatan */}
                {!still && STREAKS.map((s, i) => (
                    <motion.line
                        key={i}
                        x1={s.x} y1={s.y} x2={s.x + s.len} y2={s.y - s.len}
                        stroke={accent}
                        strokeOpacity={0.35}
                        strokeWidth={1.5}
                        strokeLinecap="round"
                        initial={{ pathLength: 0, opacity: 0 }}
                        animate={{ pathLength: [0, 1, 1], opacity: [0, 1, 0] }}
                        transition={{ duration: 1.4, delay: s.delay, repeat: Infinity, ease: 'easeOut' }}
                    />
                ))}

                {/* Roket + asap ikut bergoyang pelan, seperti sedang melaju */}
                <motion.g
                    initial={still ? false : { x: -70, y: 70, opacity: 0 }}
                    animate={still ? undefined : { x: [-70, 0, 0], y: [70, 0, 0], opacity: [0, 1, 1] }}
                    transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
                >
                    <motion.g
                        animate={still ? undefined : { x: [0, 3, -2, 0], y: [0, -6, 2, 0], rotate: [0, 1.5, -1.5, 0] }}
                        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                        style={{ originX: '100px', originY: '100px' }}
                    >
                        {/* Asap dari ekor (ekor ada di sekitar 67,133 setelah roket dimiringkan) */}
                        {!still && PUFFS.map((p, i) => (
                            <motion.circle
                                key={i}
                                fill="#EFE9E7"
                                stroke="#D9CFCC"
                                strokeWidth={1}
                                initial={{ cx: TAIL.x, cy: TAIL.y, r: p.r * 0.3, opacity: 0 }}
                                animate={{
                                    cx: [TAIL.x, TAIL.x + p.dx * 0.5, TAIL.x + p.dx],
                                    cy: [TAIL.y, TAIL.y + p.dy * 0.5, TAIL.y + p.dy],
                                    r: [p.r * 0.3, p.r * 1.1, p.r * 1.8],
                                    opacity: [0, 0.95, 0],
                                }}
                                transition={{ duration: 1.9, delay: p.delay, repeat: Infinity, ease: 'easeOut' }}
                            />
                        ))}

                        {/* Roket, dimiringkan 45° menghadap kanan-atas */}
                        <g transform="rotate(45 100 100)">
                            {/* Nyala api */}
                            <motion.path
                                d="M90 146 Q100 188 110 146 Z"
                                fill={accent}
                                fillOpacity={0.85}
                                animate={still ? undefined : { scaleY: [1, 1.35, 0.9, 1.2, 1], opacity: [0.9, 1, 0.8, 1, 0.9] }}
                                transition={{ duration: 0.45, repeat: Infinity, ease: 'easeInOut' }}
                                style={{ originX: '100px', originY: '146px' }}
                            />
                            <motion.path
                                d="M95 146 Q100 170 105 146 Z"
                                fill="#FFE3DC"
                                animate={still ? undefined : { scaleY: [1, 1.4, 1] }}
                                transition={{ duration: 0.3, repeat: Infinity, ease: 'easeInOut' }}
                                style={{ originX: '100px', originY: '146px' }}
                            />

                            {/* Sirip */}
                            <path d="M86 118 L70 144 L86 140 Z" fill={accent} />
                            <path d="M114 118 L130 144 L114 140 Z" fill={accent} />
                            <path d="M97 128 L100 148 L103 128 Z" fill={accent} />

                            {/* Badan putih */}
                            <path
                                d="M100 44 C116 58 120 86 116 140 L84 140 C80 86 84 58 100 44 Z"
                                fill="#FFFFFF"
                                stroke="#1A1414"
                                strokeWidth={2}
                                strokeLinejoin="round"
                            />
                            {/* Hidung merah */}
                            <path d="M100 44 C108 51 112 60 114 70 L86 70 C88 60 92 51 100 44 Z" fill={accent} />
                            {/* Garis merah di badan */}
                            <rect x={84.5} y={124} width={31} height={6} fill={accent} />
                            {/* Jendela */}
                            <circle cx={100} cy={92} r={10} fill="#FFFFFF" stroke={accent} strokeWidth={3} />
                            <circle cx={97} cy={89} r={3} fill="#F3E3E0" />
                            {/* Mulut mesin */}
                            <path d="M88 140 L112 140 L108 146 L92 146 Z" fill="#1A1414" />
                        </g>
                    </motion.g>
                </motion.g>
            </svg>
        </div>
    )
}

/** Tanda roket kecil (statis) untuk kepala kartu tema Rocket. */
export function RocketMark({ size = 22, accent = 'currentColor' }: { size?: number; accent?: string }) {
    return (
        <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
            <g transform="rotate(45 12 12)">
                <path d="M12 2.5c2.6 2.2 3.4 6 3 13.5H9c-.4-7.5.4-11.3 3-13.5Z" fill="none" stroke={accent} strokeWidth={1.6} strokeLinejoin="round" />
                <path d="M9 12.5 6.5 17 9 16.4M15 12.5l2.5 4.5-2.5-.6" fill="none" stroke={accent} strokeWidth={1.6} strokeLinejoin="round" />
                <circle cx={12} cy={9} r={1.6} fill={accent} />
                <path d="M10.5 18.5 12 21.5l1.5-3" fill="none" stroke={accent} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
            </g>
        </svg>
    )
}
