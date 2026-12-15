import assert from 'node:assert/strict'
import { cardTemplate, cardFont, cardAccent, accentTextColor, canUsePremiumDesign, cardThemeForPreview, cardThemeForTemplate, isExclusiveTemplate, canUseCardTemplate, publicCardTemplate, isCompanyTemplate, PERSONAL_CARD_TEMPLATES, EVENT_CARD_TEMPLATES, isEventTemplate, lockedEventTemplate } from './card-design.mjs'

assert.equal(cardTemplate(undefined), 'classic')
assert.equal(cardTemplate('dial'), 'dial')
assert.equal(cardTemplate('portrait'), 'portrait')
assert.equal(cardTemplate('voyage'), 'voyage')
assert.equal(cardTemplate('statement'), 'statement')
assert.equal(cardTemplate('neon'), 'neon')
assert.deepEqual(cardThemeForTemplate('neon', { image_filter: 'normal' }), { image_filter: 'normal', theme_mode: 'dark', primary: '#FF2E88', font_pair: 'bold', template_id: 'neon' })
assert.equal(cardFont('bold'), 'bold')
assert.equal(cardFont('condensed'), 'condensed')
assert.equal(cardTemplate('removed-template'), 'classic')
assert.equal(cardFont('editorial'), 'editorial')
assert.equal(cardFont('unknown'), 'classic')
assert.equal(cardAccent('red'), '#3B82F6')
assert.equal(cardAccent('#345648'), '#345648')
assert.equal(cardAccent('#345648; background:red'), '#3B82F6')
assert.equal(accentTextColor('#B49964'), '#111820')
assert.equal(accentTextColor('#345648'), '#FFFFFF')
assert.equal(canUsePremiumDesign('FREE', null), false)
assert.equal(canUsePremiumDesign('B2B', null), true)
assert.equal(canUsePremiumDesign('PREMIUM', '2026-10-01T00:00:00Z', Date.parse('2026-09-30T00:00:00Z')), true)
assert.equal(canUsePremiumDesign('PREMIUM', '2026-09-29T00:00:00Z', Date.parse('2026-09-30T00:00:00Z')), false)
const saved = { template_id: 'classic', welcome_word: 'Hello', view_count: 12 }
const draft = { template_id: 'dial' }
assert.equal(cardThemeForPreview(saved, draft, false).template_id, 'classic')
assert.deepEqual(cardThemeForPreview(saved, draft, true), { ...saved, ...draft })
assert.equal(cardThemeForPreview(saved, {}, true).template_id, 'classic')
assert.equal(cardThemeForPreview({ ...saved, ...draft }, {}, false).template_id, 'dial')

const custom = { template_id: 'voyage', primary: '#EC4899', font_pair: 'modern', theme_mode: 'dark', image_filter: 'grayscale', gallery: ['existing'] }
assert.deepEqual(cardThemeForPreview(saved, custom, true, 'voyage'), { ...saved, ...custom })
assert.deepEqual(cardThemeForPreview(saved, custom, true, 'statement'), { ...saved, ...custom, template_id: 'statement', primary: '#16AE69', font_pair: 'condensed', theme_mode: 'light' })
assert.deepEqual(cardThemeForPreview(saved, custom, false, 'statement'), saved)
assert.deepEqual(cardThemeForPreview(saved, custom, true, 'invalid'), { ...saved, ...custom })
assert.equal(cardThemeForTemplate('dial', custom).theme_mode, 'dark')
assert.equal(cardThemeForTemplate('classic', custom).primary, '#EC4899')

// Template eksklusif (Neon Coast) hanya untuk profil yang sudah dibuka.
const NOW = Date.parse('2026-11-24T00:00:00Z')
assert.equal(isExclusiveTemplate('neon'), true)
assert.equal(isExclusiveTemplate('dial'), false)
assert.equal(canUseCardTemplate('neon', { tier: 'PREMIUM', subscription_valid_until: null }, NOW), false)
assert.equal(canUseCardTemplate('neon', { tier: 'B2B' }, NOW), false)
assert.equal(canUseCardTemplate('neon', { tier: 'FREE', unlocked_templates: ['neon'] }, NOW), true)
assert.equal(canUseCardTemplate('dial', { tier: 'FREE', unlocked_templates: ['neon'] }, NOW), false)
assert.equal(canUseCardTemplate('dial', { tier: 'PREMIUM', subscription_valid_until: '2026-12-01T00:00:00Z' }, NOW), true)
assert.equal(canUseCardTemplate('classic', null, NOW), true)
assert.equal(publicCardTemplate('neon', { tier: 'PREMIUM' }, NOW), 'classic')
assert.equal(publicCardTemplate('neon', { tier: 'PREMIUM', unlocked_templates: ['neon'] }, NOW), 'neon')
assert.equal(publicCardTemplate('dial', { tier: 'FREE' }, NOW), 'classic')

// Tema perusahaan (CNY): tidak bisa dipilih perorangan, selalu menang lewat perusahaan.
assert.equal(isCompanyTemplate('cny'), true)
assert.equal(PERSONAL_CARD_TEMPLATES.some(t => t.id === 'cny'), false)
assert.equal(canUseCardTemplate('cny', { tier: 'B2B', unlocked_templates: ['cny'] }, NOW), false)
assert.equal(publicCardTemplate('cny', { tier: 'PREMIUM' }, NOW), 'classic')
assert.equal(publicCardTemplate('dial', { tier: 'FREE' }, NOW, 'cny'), 'cny')
assert.equal(publicCardTemplate('dial', { tier: 'PREMIUM' }, NOW, 'bogus'), 'dial')

// Tema event (mis. Rocket): tidak bisa dipilih perorangan, hanya lewat event yang masih terkunci.
assert.equal(isEventTemplate('rocket'), true)
assert.equal(PERSONAL_CARD_TEMPLATES.some(t => t.id === 'rocket'), false)
assert.equal(EVENT_CARD_TEMPLATES.some(t => t.id === 'rocket'), true)
assert.equal(EVENT_CARD_TEMPLATES.some(t => t.id === 'cny'), false)
assert.equal(canUseCardTemplate('rocket', { tier: 'B2B', unlocked_templates: ['rocket'] }, NOW), false)
assert.equal(publicCardTemplate('rocket', { tier: 'PREMIUM' }, NOW), 'classic')
const rocketEvent = { card_template: 'rocket', theme_locked_until: new Date(NOW + 86400000).toISOString() }
assert.equal(publicCardTemplate('classic', { tier: 'FREE' }, NOW, lockedEventTemplate(rocketEvent, NOW)), 'rocket')
assert.equal(lockedEventTemplate({ ...rocketEvent, theme_locked_until: new Date(NOW - 1000).toISOString() }, NOW), null)
assert.equal(lockedEventTemplate({ card_template: 'cny', theme_locked_until: rocketEvent.theme_locked_until }, NOW), null)

// Asta: template eksklusif, hanya untuk profil yang sudah membukanya (jam Asta / paket promo).
assert.equal(isExclusiveTemplate('asta'), true)
assert.equal(PERSONAL_CARD_TEMPLATES.some(t => t.id === 'asta'), true)
assert.equal(canUseCardTemplate('asta', { tier: 'PREMIUM' }, NOW), false)
assert.equal(canUseCardTemplate('asta', { tier: 'FREE', unlocked_templates: ['asta'] }, NOW), true)
assert.equal(publicCardTemplate('asta', { tier: 'FREE', unlocked_templates: ['asta'] }, NOW), 'asta')
assert.equal(cardThemeForTemplate('asta', {}).theme_mode, 'light')
assert.equal(cardThemeForTemplate('asta', {}).primary, '#EE8A2E')
