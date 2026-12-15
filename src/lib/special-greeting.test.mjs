import assert from 'node:assert/strict'
import {
    getAvailableSpecialEditions,
    getSelectedSpecialGreetingAnimation,
    shouldShowSpecialGreetingAnimation,
    getWelcomeCloseDelay,
    getWelcomeWord
} from './special-greeting.mjs'

assert.deepEqual(
    getAvailableSpecialEditions({ special_editions: ['aruna', 'prabowo'], special_edition: 'aruna' }),
    ['aruna', 'prabowo']
)

assert.deepEqual(
    getAvailableSpecialEditions({ special_edition: 'aruna' }),
    ['aruna']
)

assert.equal(
    getSelectedSpecialGreetingAnimation({
        special_editions: ['aruna', 'prabowo'],
        selected_special_greeting_anim: 'prabowo',
    }),
    'prabowo'
)

assert.equal(
    getSelectedSpecialGreetingAnimation({
        special_editions: ['aruna', 'prabowo'],
        selected_special_greeting_anim: 'bukan-series',
    }),
    null
)

assert.equal(
    getSelectedSpecialGreetingAnimation({
        special_editions: [],
        special_edition: 'aruna',
    }),
    'aruna'
)

assert.equal(
    shouldShowSpecialGreetingAnimation({ special_edition: 'aruna', enable_special_greeting_anim: false }),
    false
)

assert.equal(
    shouldShowSpecialGreetingAnimation({
        special_editions: ['aruna', 'prabowo'],
        selected_special_greeting_anim: 'aruna',
        enable_special_greeting_anim: true
    }),
    true
)

assert.equal(
    shouldShowSpecialGreetingAnimation({ special_edition: 'prabowo', enable_special_greeting_anim: true }),
    true
)

assert.equal(
    shouldShowSpecialGreetingAnimation({ special_edition: null, enable_special_greeting_anim: true }),
    false
)

assert.equal(
    getWelcomeCloseDelay({ special_edition: 'aruna', enable_special_greeting_anim: false }),
    3000
)

assert.equal(
    getWelcomeCloseDelay({ special_edition: 'aruna', enable_special_greeting_anim: true }),
    3000
)

assert.equal(getWelcomeCloseDelay({ welcome_duration: 2 }), 2000)
assert.equal(getWelcomeCloseDelay({ welcome_duration: 5 }), 5000)
assert.equal(getWelcomeCloseDelay({}), 3000)

// Rocket Series: sapaan bawaan jadi "Let's connect", kata sapaan buatan pemilik tetap dipakai.
const rocket = { special_editions: ['rocket'], selected_special_greeting_anim: 'rocket', enable_special_greeting_anim: true }
assert.equal(getWelcomeWord(rocket, undefined), "Let's connect")
assert.equal(getWelcomeWord(rocket, 'Hello'), "Let's connect")
assert.equal(getWelcomeWord(rocket, 'Halo bos'), 'Halo bos')
assert.equal(getWelcomeWord({ ...rocket, enable_special_greeting_anim: false }, 'hello'), 'hello')
assert.equal(getWelcomeWord({ special_editions: ['aruna'], enable_special_greeting_anim: true }, ''), 'hello')

// Asta: sapaan jarum Asta, kata sapaan tetap milik pemilik.
assert.equal(
    getSelectedSpecialGreetingAnimation({ special_editions: ['asta'], selected_special_greeting_anim: 'asta' }),
    'asta'
)
assert.equal(
    shouldShowSpecialGreetingAnimation({ special_editions: ['asta'], selected_special_greeting_anim: 'asta', enable_special_greeting_anim: true }),
    true
)
assert.equal(getWelcomeWord({ special_editions: ['asta'], selected_special_greeting_anim: 'asta', enable_special_greeting_anim: true }, ''), 'hello')
