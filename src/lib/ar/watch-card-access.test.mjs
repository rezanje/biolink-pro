import assert from 'node:assert/strict'
import { canShowWatchCard } from './watch-card-access.mjs'

assert.equal(canShowWatchCard({ user_id: '47a89ca1-a84b-429d-a7d4-cabb92b5508e' }), true)
for (const profile of [null, undefined, {}, { user_id: null }, { user_id: '53702a75-c7b3-41f9-8ec6-7571fa4518fc', slug: 'rezanje', special_editions: ['asta'] }]) {
    assert.equal(canShowWatchCard(profile), false)
}
console.log('watch-card-access ok')
