import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import SampleCard from './sample-card'

// Halaman tes "kartu keluar dari jam": satu kartu contoh fiktif, tanpa
// database. Hanya ada di deployment preview Vercel dan `next dev`; di production
// (Vercel maupun server lain) halaman ini 404.
const IS_TEST = process.env.VERCEL_ENV === 'preview' || process.env.NODE_ENV === 'development'

export const metadata: Metadata = {
    title: 'Tes kartu dari jam · Gentanala',
    robots: { index: false, follow: false },
}

export default function WatchCardTestPage() {
    if (!IS_TEST) notFound()
    return <SampleCard />
}
