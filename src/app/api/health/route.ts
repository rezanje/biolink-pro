import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

// Dipakai healthcheck Docker dan pengecekan setelah deploy. Tanpa akses database.
export function GET() {
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
}
