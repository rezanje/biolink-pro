import test from 'node:test'
import assert from 'node:assert/strict'
import { tapUrl, serialFromUrl, groupBatches, recordsToStrings, decideTagAction, nextPending, mayHaveWritten } from './nfc-writer.mjs'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333'

test('tapUrl builds the same link the admin copies', () => {
    assert.equal(tapUrl('https://genhub.pro/', A), `https://genhub.pro/tap/${A}`)
})

test('serialFromUrl reads our tap links only', () => {
    assert.equal(serialFromUrl(`https://genhub.pro/tap/${A.toUpperCase()}`), A)
    assert.equal(serialFromUrl(`https://genhub.pro/tap/${A}?x=1`), A)
    assert.equal(serialFromUrl('https://example.com/abc'), null)
    assert.equal(serialFromUrl(null), null)
})

test('groupBatches groups by exact created_at, newest first, with progress', () => {
    const t1 = '2026-12-01T10:00:00.123+00:00'
    const t2 = '2026-12-11T10:00:00.456+00:00'
    const batches = groupBatches([
        { serial_uuid: B, created_at: t1, device_type_id: 'card', nfc_written_at: null },
        { serial_uuid: C, created_at: t2, device_type_id: 'card', nfc_written_at: '2026-12-11' },
        { serial_uuid: A, created_at: t2, device_type_id: 'watch', nfc_written_at: null },
    ])
    assert.equal(batches.length, 2)
    assert.equal(batches[0].created_at, t2)
    assert.deepEqual(batches[0].serials.map(s => s.serial_uuid), [A, C])
    assert.equal(batches[0].written, 1)
    assert.deepEqual(batches[0].device_type_ids.sort(), ['card', 'watch'])
})

test('recordsToStrings decodes url and text records', () => {
    const enc = new TextEncoder()
    const out = recordsToStrings([
        { recordType: 'url', data: new DataView(enc.encode('https://x.id/tap/1').buffer) },
        { recordType: 'mime', data: new DataView(enc.encode('ignored').buffer) },
    ])
    assert.deepEqual(out, ['https://x.id/tap/1'])
})

const base = { lastUid: null, lastAt: 0, now: 10_000, knownSerials: new Set([A, B]), overwriteForeign: false }

test('blank tag gets written', () => {
    assert.deepEqual(decideTagAction({ uid: '04:aa', contents: [] }, base), { action: 'write' })
})

test('the tag just written is ignored while it stays on the phone', () => {
    assert.equal(decideTagAction({ uid: '04:aa', contents: [] }, { ...base, lastUid: '04:aa' }).action, 'ignore')
    assert.equal(decideTagAction({ uid: null, contents: [] }, { ...base, lastAt: 9_000 }).action, 'ignore')
    assert.equal(decideTagAction({ uid: null, contents: [] }, { ...base, lastAt: 1_000 }).action, 'write')
})

test('a tag that already holds one of our serials is never overwritten', () => {
    const r = decideTagAction({ uid: '04:bb', contents: [`https://genhub.pro/tap/${A}`] }, base)
    assert.equal(r.action, 'skip')
    assert.equal(r.reason, 'already-ours')
    assert.equal(decideTagAction({ uid: '04:bb', contents: [`https://genhub.pro/tap/${C}`] }, base).reason, 'other-serial')
    assert.equal(decideTagAction({ uid: '04:bb', contents: [`https://genhub.pro/tap/${A}`] }, { ...base, overwriteForeign: true }).action, 'skip')
})

test('foreign content asks first unless overwrite is allowed', () => {
    assert.equal(decideTagAction({ uid: '04:cc', contents: ['https://example.com'] }, base).action, 'confirm')
    assert.equal(decideTagAction({ uid: '04:cc', contents: ['https://example.com'] }, { ...base, overwriteForeign: true }).action, 'write')
})

test('nextPending walks forward then wraps around', () => {
    const q = [{ status: 'done' }, { status: 'pending' }, { status: 'done' }, { status: 'error' }]
    assert.equal(nextPending(q, 0), 1)
    assert.equal(nextPending(q, 2), 3)
    assert.equal(nextPending([{ status: 'pending' }, { status: 'done' }], 1), 0)
    assert.equal(nextPending([{ status: 'done' }], 0), -1)
})

test('groupBatches keeps bundle pairs together and numbers packages', () => {
    const t = '2026-12-11T10:00:00.000+00:00'
    const [b] = groupBatches([
        { serial_uuid: C, created_at: t, device_type_id: 'watch', bundle_id: 'p1' },
        { serial_uuid: B, created_at: t, device_type_id: 'card', bundle_id: 'p2' },
        { serial_uuid: A, created_at: t, device_type_id: 'card', bundle_id: 'p1' },
        { serial_uuid: '44444444-4444-4444-8444-444444444444', created_at: t, device_type_id: 'watch', bundle_id: 'p2' },
    ])
    assert.deepEqual(b.serials.map(s => s.bundle_id), ['p1', 'p1', 'p2', 'p2'])
    assert.equal(b.packages, 2)
    assert.equal(b.packageNo.p2, 2)
    assert.equal(b.unique, 4)
})

test('tulis gagal: kartu lain tidak boleh langsung dapat link yang sama', () => {
    const state = { lastUid: null, lastAt: 0, now: 0, knownSerials: new Set([A]), overwriteForeign: false }
    const act = (uid, suspect, contents = []) => decideTagAction({ uid, contents }, { ...state, suspect }).action
    assert.equal(act('t2', { uid: 't1' }), 'verify')
    assert.equal(act(null, { uid: null }), 'verify')
    assert.equal(act('t1', { uid: 't1' }), 'write')
    assert.equal(act('t2', null), 'write')
    // Ternyata sudah masuk: dikenali dari isinya.
    assert.equal(act('t1', { uid: 't1' }, [`https://x.id/tap/${A}`]), 'skip')
    assert.equal(mayHaveWritten('NetworkError'), true)
    assert.equal(mayHaveWritten('AbortError'), true)
    assert.equal(mayHaveWritten('NotSupportedError'), false)
})

test('nextPending melewati link yang ditahan', () => {
    assert.equal(nextPending([{ status: 'held' }, { status: 'done' }, { status: 'error' }], 0), 2)
    assert.equal(nextPending([{ status: 'held' }, { status: 'done' }], 0), -1)
})
