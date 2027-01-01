'use client'

import { useState, useEffect, useRef, type CSSProperties } from 'react'
import { notFound, useParams } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import Link from 'next/link'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/client'
import { Instagram, Twitter, Linkedin, Globe, ChevronRight, Mail, Phone, Download, Share2, Copy, Check, X, FileText, Image as ImageIcon, ExternalLink, QrCode, Gift, Heart, HelpCircle, Briefcase, ChevronDown, Send, Sparkles, MapPin, Search } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { generateVCard } from '@/lib/vcard'
import LeadCaptureModal from '@/components/LeadCaptureModal'
import { trackProfileView, trackLinkClick } from '@/lib/analytics'
import ArunaAnimation from '@/components/special/ArunaAnimation'
import PrabowoAnimation from '@/components/special/PrabowoAnimation'
import RocketAnimation, { RocketMark } from '@/components/special/RocketAnimation'
import AstaAnimation, { AstaTimeStrip, AstaWaves, GentanalaWordmark } from '@/components/special/AstaAnimation'
import AIAssistant from '@/components/profile/AIAssistant'
import PortraitGallery from '@/components/profile/PortraitGallery'
import Concierge from '@/components/assistant/Concierge'
import WatchCardButton from '@/components/ar/WatchCardButton'
import PublicInterpreter from '@/components/interpreter/PublicInterpreter'
import SaveCardButton from '@/components/profile/SaveCardButton'
import PetBuddy from '@/components/pet/PetBuddy'
import PetGreeting from '@/components/pet/PetGreeting'
import { usePetSpriteReady } from '@/components/pet/PetSprite'
import { PET_FEATURE_ENABLED, selectPetCharacter } from '@/lib/pet/pet-selection.mjs'
import { getSelectedSpecialGreetingAnimation, getWelcomeCloseDelay, getWelcomeWord, shouldShowSpecialGreetingAnimation } from '@/lib/special-greeting.mjs'
import { activeRedirectUrl, normalizeUrl } from '@/lib/redirect-mode.mjs'
import { NeonSkyline } from '@/components/profile/NeonSkyline'
import { cardTemplate, cardFont, cardAccent, accentTextColor, canUsePremiumDesign, cardThemeForPreview, cardThemeForTemplate, publicCardTemplate, isExclusiveTemplate, lockedEventTemplate } from '@/lib/card-design.mjs'
import { canUsePublicTranslate } from '@/lib/profile-display.mjs'
import { canShowWatchCard } from '@/lib/ar/watch-card-access.mjs'
import { UiLanguageProvider, UiLanguageSelect, useUiLanguage } from '@/components/UiLanguageProvider'

// WhatsApp SVG Icon
function WhatsAppIcon({ className = "w-5 h-5" }: { className?: string }) {
    return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
        </svg>
    )
}

function WeChatIcon({ className = "w-5 h-5" }: { className?: string }) {
    return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3.5c-4.4 0-8 2.9-8 6.5 0 1.8.9 3.5 2.5 4.7L5.7 18l3.8-1.7c.8.2 1.6.3 2.5.3" />
            <path d="M13 14c0-2.5 2.2-4.5 5-4.5s5 2 5 4.5c0 1.1-.5 2.1-1.3 2.9l.7 2.4-2.6-1.1c-.6.2-1.2.3-1.8.3-2.8 0-5-2-5-4.5Z" />
            <circle cx="9" cy="9.5" r=".7" fill="currentColor" stroke="none" />
            <circle cx="13" cy="9.5" r=".7" fill="currentColor" stroke="none" />
            <circle cx="17" cy="13.8" r=".6" fill="currentColor" stroke="none" />
            <circle cx="20" cy="13.8" r=".6" fill="currentColor" stroke="none" />
        </svg>
    )
}

export default function PublicProfile() {
    return <UiLanguageProvider mode="visitor"><PublicProfileInner /></UiLanguageProvider>
}

function PublicProfileInner() {
    const { t } = useUiLanguage()
    const params = useParams()
    const designPreview = typeof window !== 'undefined'
        && window.self !== window.top
        && new URLSearchParams(window.location.search).has('design-preview')
        && sessionStorage.getItem(`gentanala_design_preview_${params?.slug}`) !== null
    const supabase = createClient()
    const [profile, setProfile] = useState<any>(null)
    const [loading, setLoading] = useState(true)
    const [activeTab, setActiveTab] = useState('links')
    const [showShare, setShowShare] = useState(false)
    const [copied, setCopied] = useState(false)
    const [selectedImage, setSelectedImage] = useState<string | null>(null)
    const [bioExpanded, setBioExpanded] = useState(false)
    const [portraitExpanded, setPortraitExpanded] = useState(false)
    const cardScrollRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        cardScrollRef.current?.scrollTo({ top: 0 })
    }, [portraitExpanded])
    const [showWelcome, setShowWelcome] = useState(true)
    const [welcomeText, setWelcomeText] = useState('')
    const [welcomeComplete, setWelcomeComplete] = useState(false)
    const [showQR, setShowQR] = useState(false)
    const [showLeadModal, setShowLeadModal] = useState(false)
    // Pilot hologram AR: server yang menentukan (pemilik kartu terdaftar pilot).
    const [arMode, setArMode] = useState<'pilot' | 'preview' | null>(null)
    // Pet asisten. Urutan layar pembuka: pet keluar dari kartu dan melambai
    // dulu (babak `petIntro`), baru layar hello — animasi edisi spesial dan
    // kata sapaan yang diketik — lalu pet mendarat di pojok.
    const [petIntroDone, setPetIntroDone] = useState(false)
    const [showBuddy, setShowBuddy] = useState(false)
    const [chatOpen, setChatOpen] = useState(false)
    const petSpriteReady = usePetSpriteReady(
        PET_FEATURE_ENABLED && profile && !activeRedirectUrl(profile)
            ? (selectPetCharacter(profile)?.id ?? null)
            : null
    )

    // State untuk fitur Pintasan Link dengan efek Intro Typewriter
    const [introTypewriterText, setIntroTypewriterText] = useState('')
    const [isIntroTypingDone, setIsIntroTypingDone] = useState(false)

    useEffect(() => {
        const fetchProfile = async () => {
            const slug = params?.slug as string
            if (!slug) return

            // Kartu publik dibaca lewat fungsi (satu profil, tanpa kolom privat).
            const { data: dbProfile, error } = await supabase
                .rpc('nfc_public_profile', { p_slug: slug })

            if (dbProfile) {
                // Anggota perusahaan B2B: tema kartu perusahaan (mis. CNY) dipakai untuk semua anggotanya.
                const { data: company } = dbProfile.company_id
                    ? await supabase.from('companies').select('name, logo_url, card_template').eq('id', dbProfile.company_id).maybeSingle()
                    : { data: null }
                // Peserta event: tema event dikunci selama periode event, badge edisi permanen.
                const { data: event } = dbProfile.event_id
                    ? await supabase.rpc('nfc_public_event', { p_id: dbProfile.event_id })
                    : { data: null }
                const uiTheme = dbProfile.theme || {}
                let draftTheme: Record<string, string> = {}
                if (designPreview) {
                    try {
                        draftTheme = JSON.parse(sessionStorage.getItem(`gentanala_design_preview_${slug}`) || '{}')
                    } catch { /* Ignore malformed preview data. */ }
                }
                const thumbnailTemplate = designPreview ? new URLSearchParams(window.location.search).get('template-preview') : null
                const renderedTheme = cardThemeForPreview(uiTheme, draftTheme, designPreview, thumbnailTemplate)
                // Locked layouts can be demonstrated in the picker; saved public cards retain tier restrictions.
                const canPreviewLayout = designPreview && thumbnailTemplate !== null && cardTemplate(thumbnailTemplate) === thumbnailTemplate
                // Template eksklusif (mis. Neon Coast) hanya tampil kalau dibuka untuk profil ini.
                // Tema yang dipaksakan: perusahaan dulu, lalu event yang masih terkunci.
                const forcedTemplate: string | null = company?.card_template || lockedEventTemplate(event)
                const shownTemplate = canPreviewLayout ? cardTemplate(renderedTheme.template_id) : publicCardTemplate(renderedTheme.template_id, dbProfile, Date.now(), forcedTemplate)
                const themeForced = !canPreviewLayout && Boolean(forcedTemplate) && shownTemplate === forcedTemplate
                const companyPreset = themeForced ? cardThemeForTemplate(shownTemplate, {}) : null
                const processedProfile = {
                    ...dbProfile,
                    whatsapp: renderedTheme.whatsapp || '',
                    wechat_id: renderedTheme.wechat_id || '',
                    image_filter: renderedTheme.image_filter || 'normal',
                    theme_mode: renderedTheme.theme_mode || 'dark',
                    gallery: uiTheme.gallery || [],
                    files: uiTheme.files || [],
                    links: dbProfile.social_links || uiTheme.links || [],
                    welcome_word: getWelcomeWord(dbProfile, uiTheme.welcome_word),
                    welcome_duration: uiTheme.welcome_duration,
                    primary_color: cardAccent(companyPreset ? companyPreset.primary : renderedTheme.primary),
                    company_brand: company ? { name: company.name, logo_url: company.logo_url } : null,
                    event_badge: event ? { name: event.name as string, label: (event.badge_label as string | null)?.trim() || null } : null,
                    template_id: shownTemplate,
                    font_pair: companyPreset ? cardFont(companyPreset.font_pair) : canUsePremiumDesign(dbProfile.tier, dbProfile.subscription_valid_until) || canPreviewLayout || isExclusiveTemplate(shownTemplate) ? cardFont(renderedTheme.font_pair) : 'classic',
                    active_mode: designPreview ? 'profile' : uiTheme.active_mode || 'profile',
                    redirect_url: uiTheme.redirect_url || '',
                    redirect_type: uiTheme.redirect_type || 'direct',
                    redirect_message: uiTheme.redirect_message || '',
                    redirect_until: uiTheme.redirect_until || null,
                }
                setProfile(processedProfile)
                setLoading(false)

                if (designPreview) {
                    setShowWelcome(false)
                    setPetIntroDone(true)
                    return
                }

                // Analytics: Track Page View
                trackProfileView(dbProfile.id)

                // Analytics: increment view count (Legacy)
                const sessionKey = `viewed_${slug}`
                if (!sessionStorage.getItem(sessionKey)) {
                    try {
                        const currentViews = (uiTheme.view_count || 0) + 1
                        await supabase
                            .from('profiles')
                            .update({ theme: { ...uiTheme, view_count: currentViews } })
                            .eq('slug', slug)
                    } catch (err) {
                        console.error('Analytics error:', err)
                    }
                    sessionStorage.setItem(sessionKey, 'true')
                }
                return
            }

            // Link lama (sebelum pemilik mengganti link profilnya) diarahkan ke link baru.
            if (!designPreview) {
                const { data: currentSlug } = await supabase.rpc('nfc_resolve_old_slug', { p_slug: slug })
                if (typeof currentSlug === 'string' && currentSlug && currentSlug !== slug) {
                    window.location.replace(`/${encodeURIComponent(currentSlug)}${window.location.search}`)
                    return
                }
            }

            // DEV NOTE: We removed localStorage fallback here.
            // Public pages should ONLY reflect what is in the database.
            // If it's deleted in DB, it must 404 here, even for the owner.

            setLoading(false)
        }

        fetchProfile()
    }, [params?.slug, designPreview])

    useEffect(() => {
        if (!profile?.slug || designPreview) return
        let live = true
        fetch(`/api/ar/profile?slug=${encodeURIComponent(profile.slug)}`, { cache: 'no-store' })
            .then(res => res.ok ? res.json() : { enabled: false })
            .then(data => { if (live) setArMode(data?.enabled === true ? (data.mode === 'preview' ? 'preview' : 'pilot') : null) })
            .catch(() => {})
        return () => { live = false }
    }, [profile?.slug, designPreview])

    // Check if we should show the lead capture modal
    useEffect(() => {
        if (!profile || designPreview) return

        // Check if lead capture is enabled for this profile
        const leadCaptureEnabled = profile.lead_capture_enabled || false

        // REVISION: Only allow lead capture for non-FREE users
        if (profile.tier === 'FREE') return

        // Check if user has already submitted a lead for this profile
        const hasSubmitted = localStorage.getItem(`has_submitted_lead_${profile.id}`)

        // Show modal if enabled and user hasn't submitted yet
        if (leadCaptureEnabled && !hasSubmitted) {
            // Delay showing the modal (default 4s if not set)
            const delaySeconds = profile.lead_capture_delay || 4
            const timer = setTimeout(() => {
                setShowLeadModal(true)
            }, delaySeconds * 1000)

            return () => clearTimeout(timer)
        }
    }, [profile, designPreview])

    // Handwriting animation — letter by letter typewriter
    useEffect(() => {
        if (!profile || !showWelcome || !petIntroDone) return

        const word = profile.welcome_word || 'hello'
        let i = 0
        let closeTimer: ReturnType<typeof setTimeout> | undefined
        const typeInterval = setInterval(() => {
            if (i < word.length) {
                setWelcomeText(word.slice(0, i + 1))
                i++
            } else {
                clearInterval(typeInterval)
                setWelcomeComplete(true)
                const delay = getWelcomeCloseDelay(profile)
                closeTimer = setTimeout(() => setShowWelcome(false), delay)
            }
        }, 150)

        return () => {
            clearInterval(typeInterval)
            if (closeTimer) clearTimeout(closeTimer)
        }
    }, [profile, showWelcome, petIntroDone])

    // Babak sapaan pet: pet memanjat keluar kartu (1,1 detik) lalu melambai
    // sebentar sebelum menyerahkan layar ke hello.
    // Tanpa pet (sprite gagal / pet dimatikan / mode redirect) babak ini
    // dilewati seketika, jadi profil tanpa pet tidak kehilangan sepersekian
    // detik pun. Pengaman 2,5 detik menjaga layar tetap jalan seandainya
    // status sprite tidak pernah terjawab.
    useEffect(() => {
        if (!profile || petIntroDone) return

        const character = PET_FEATURE_ENABLED && !activeRedirectUrl(profile) ? selectPetCharacter(profile) : null
        if (!character || petSpriteReady === false) {
            setPetIntroDone(true)
            return
        }
        if (petSpriteReady === true) {
            const play = setTimeout(() => setPetIntroDone(true), 2600)
            return () => clearTimeout(play)
        }
        const guard = setTimeout(() => setPetIntroDone(true), 2500)
        return () => clearTimeout(guard)
    }, [profile, petSpriteReady, petIntroDone])

    // Pet mendarat di pojok 200 ms setelah layar sapaan tertutup.
    useEffect(() => {
        if (!profile || showWelcome) return
        const timer = setTimeout(() => setShowBuddy(true), 200)
        return () => clearTimeout(timer)
    }, [profile, showWelcome])

    // Logika Redirect Pintasan Fungsi (Auto Redirect / Intro Effect)
    useEffect(() => {
        if (!profile || designPreview) return;

        const redirectUrl = activeRedirectUrl(profile);
        if (redirectUrl) {
            // Track view before redirecting
            trackProfileView(profile.id);

            // Validasi format URL (tambah http jika belum ada)
            const finalUrl = normalizeUrl(redirectUrl);

            if (profile.redirect_type === 'direct') {
                // Langsung redirect tanpa babibu
                window.location.replace(finalUrl);
            } else if (profile.redirect_type === 'intro') {
                // Jalankan efek Typewriter untuk pesan redirect
                const message = profile.redirect_message || 'Mengarahkan ke halaman tujuan...';
                let i = 0;
                setIntroTypewriterText('');
                setIsIntroTypingDone(false);

                const typeInterval = setInterval(() => {
                    if (i < message.length) {
                        setIntroTypewriterText(message.slice(0, i + 1));
                        i++;
                    } else {
                        clearInterval(typeInterval);
                        setIsIntroTypingDone(true);
                    }
                }, 100); // Kecepatan ngetik

                return () => clearInterval(typeInterval);
            }
        }
    }, [profile, designPreview]);

    if (loading) return <div className="min-h-screen bg-black flex items-center justify-center text-white"><div className="w-8 h-8 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" /></div>
    if (!profile) return notFound()

    // ----------------------------------------------------
    // RENDER: REDIRECT MODE (Jika Tipe Redirect = "Direct", layar dibiarkan putih ngeblank saat transit)
    const pendingRedirectUrl = activeRedirectUrl(profile)
    if (pendingRedirectUrl) {
        if (profile.redirect_type === 'direct') {
            return <div className="min-h-screen bg-white" /> // Blank screen while throwing to URL
        }

        const isLight = profile.theme_mode === 'light' || profile.theme_mode === 'liquid_glass';
        const finalUrl = normalizeUrl(pendingRedirectUrl);

        return (
            <div className={`min-h-screen flex flex-col items-center justify-center p-6 text-center ${isLight ? 'bg-zinc-100 text-zinc-900' : 'bg-zinc-950 text-white'}`}>
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                    className="w-full max-w-sm"
                >
                    <div className="w-24 h-24 mb-8 mx-auto rounded-full overflow-hidden shadow-2xl ring-4 ring-blue-500/20">
                        {profile.avatar_url ? (
                            <img src={profile.avatar_url} alt="Profile" className="w-full h-full object-cover" />
                        ) : (
                            <div className="w-full h-full bg-blue-500 flex items-center justify-center text-4xl font-bold text-white">
                                {profile.display_name?.[0]?.toUpperCase() || 'U'}
                            </div>
                        )}
                    </div>

                    {/* Header Name */}
                    <h1 className="text-2xl font-black mb-4">{profile.display_name}</h1>

                    {/* Typewriter Effect Box */}
                    <div className={`min-h-[80px] mb-10 p-6 rounded-2xl flex items-center justify-center border backdrop-blur-sm ${isLight ? 'bg-white/50 border-zinc-200' : 'bg-white/5 border-white/10'}`}>
                        <p className={`text-lg font-medium tracking-wide font-mono ${isLight ? 'text-zinc-700' : 'text-zinc-200'}`}>
                            {introTypewriterText}
                            {!isIntroTypingDone && (
                                <motion.span
                                    animate={{ opacity: [1, 0] }}
                                    transition={{ repeat: Infinity, duration: 0.5 }}
                                    className="inline-block ml-1 opacity-50"
                                >
                                    ▌
                                </motion.span>
                            )}
                        </p>
                    </div>

                    {/* Button Muncul kalau udah selesai ngetik */}
                    <AnimatePresence>
                        {isIntroTypingDone && (
                            <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.4 }}
                            >
                                <a
                                    href={finalUrl}
                                    className="w-full inline-flex items-center justify-center gap-2 px-8 py-4 bg-blue-600 hover:bg-blue-700 transition-all text-white text-base font-bold rounded-2xl shadow-[0_8px_30px_rgb(37,99,235,0.2)] hover:shadow-[0_8px_30px_rgb(37,99,235,0.4)] active:scale-95 group"
                                >
                                    <span>{t('Continue to Link')}</span>
                                    <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                </a>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </motion.div>
            </div>
        )
    }
    // ----------------------------------------------------

    const templateId = cardTemplate(profile.template_id)
    const isPortrait = templateId === 'portrait'
    const isVoyage = templateId === 'voyage'
    const isStatement = templateId === 'statement'
    const isCny = templateId === 'cny'
    const cnyCompanyName: string = profile.company_brand?.name || profile.company || profile.display_name || ''
    const hasCnyIdentity = ['candra naya lestari', 'pt candra naya lestari', 'cny'].includes(cnyCompanyName.trim().toLowerCase())
    const cnyLogo: string | null = profile.company_brand?.logo_url || (hasCnyIdentity ? '/cny-logo.png' : null)
    const showCompanyInRole = profile.company && (!isCny || profile.company.trim().toLowerCase() !== profile.display_name?.trim().toLowerCase())
    const isNeon = templateId === 'neon'
    // Rocket: tema event merah-putih, selalu terang.
    const isRocket = templateId === 'rocket'
    // Asta: dial kayu jam Asta. Terang = krem, gelap = kayu.
    const isAsta = templateId === 'asta'
    const isPosterTheme = isVoyage || isStatement
    const isLightMode = !isCny && (isRocket || profile.theme_mode === 'light' || profile.theme_mode === 'liquid_glass')
    const isLiquidGlass = !isRocket && profile.theme_mode === 'liquid_glass'
    const isGrayscale = profile.image_filter === 'grayscale'
    const primaryColor = cardAccent(profile.primary_color)
    const fontPair = cardFont(profile.font_pair)

    // Track link clicks
    const handleLinkClick = async (linkId: string, trackedLink?: { id: string; url?: string; title?: string }) => {
        // Analytics: Track Click
        try {
            const allLinks = [...(profile.links || []), ...(profile.files || []), ...(profile.gallery || [])]
            const link = allLinks.find((l: any) => l.id === linkId) || trackedLink || { id: linkId, url: 'unknown', title: 'Unknown Link' }

            if (profile?.id) {
                trackLinkClick(profile.id, link.url || 'unknown', link.title || link.id)
            }
        } catch (err) {
            // Non-blocking error
            console.error('Analytics tracking error:', err)
        }

        // Legacy Tracking (kept for compatibility)
        try {
            const { data: currentProfile } = await supabase
                .from('profiles')
                .select('theme')
                .eq('slug', profile.slug)
                .single()
            if (currentProfile?.theme) {
                const theme = currentProfile.theme
                const currentClicks = (theme.link_clicks || 0) + 1
                await supabase
                    .from('profiles')
                    .update({ theme: { ...theme, link_clicks: currentClicks } })
                    .eq('slug', profile.slug)
            }
        } catch (err) {
            console.error('Link click tracking error:', err)
        }
    }

    const handleSaveContact = () => {
        const vcard = generateVCard({
            displayName: profile.display_name,
            bio: profile.bio || '',
            email: profile.email || '',
            phone: profile.phone,
            whatsapp: profile.whatsapp,
            wechat_id: profile.wechat_id,
            company: profile.company,
            job_title: profile.job_title,
            slug: profile.slug,
            links: profile.links
        })
        const blob = new Blob([vcard], { type: 'text/vcard' })
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${profile.slug}.vcf`
        a.click()
        window.URL.revokeObjectURL(url)
    }

    const handleShare = async () => {
        if (navigator.share) {
            try {
                await navigator.share({ title: profile.display_name, text: profile.bio, url: window.location.href })
            } catch (err) { console.log('Share:', err) }
        } else {
            setShowShare(true)
        }
    }

    const copyLink = () => {
        navigator.clipboard.writeText(window.location.href)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
    }

    // Filter social icons
    const mainSocials = [...(profile.links || [])]
    if (profile.whatsapp && !mainSocials.find((l: any) => l.icon === 'whatsapp')) {
        const cleanPhone = profile.whatsapp.replace(/\D/g, '')
        const waNumber = cleanPhone.startsWith('0') ? '62' + cleanPhone.slice(1) : cleanPhone
        mainSocials.push({ id: 'synthetic-wa', icon: 'whatsapp', url: `https://wa.me/${waNumber}`, title: 'WhatsApp' })
    }
    if (profile.email && !mainSocials.find((l: any) => l.icon === 'email')) {
        mainSocials.push({ id: 'synthetic-email', icon: 'email', url: `mailto:${profile.email}`, title: 'Email' })
    }
    const wechatId = profile.wechat_id?.trim()
    if (wechatId && !mainSocials.some(l => l.icon === 'wechat')) {
        mainSocials.push({ id: 'synthetic-wechat', icon: 'wechat', url: `weixin://dl/chat?username=${encodeURIComponent(wechatId)}`, title: 'WeChat' })
    }
    const filteredSocials = mainSocials.filter((l: any) => ['instagram', 'linkedin', 'twitter', 'whatsapp', 'email', 'website', 'wechat'].includes(l.icon))

    const textPrimary = isLightMode ? 'text-zinc-900' : 'text-white'
    const textSecondary = isLightMode ? 'text-zinc-700' : 'text-white/90'
    const textMuted = isLightMode ? 'text-zinc-500' : 'text-white/60'
    const selectedSpecialAnimation = getSelectedSpecialGreetingAnimation(profile)
    const isRocketGreeting = shouldShowSpecialGreetingAnimation(profile) && selectedSpecialAnimation === 'rocket'
    // Sapaan Asta: layar polos krem (atau kayu gelap), jarum berputar, tulisan sans tebal.
    const isAstaGreeting = shouldShowSpecialGreetingAnimation(profile) && selectedSpecialAnimation === 'asta'
    // Sapaan Rocket Series: tulisan serif merah, bukan gaya mesin ketik hijau.
    const welcomeTone = isRocketGreeting ? 'text-[#C8102E]' : isAstaGreeting ? isLightMode ? 'text-[#1A1613]' : 'text-[#F4F2EC]' : isLightMode ? 'text-zinc-900' : 'text-emerald-400'

    // ── Pet asisten ─────────────────────────────────────────────────────
    // Tidak tampil saat profil sedang mode redirect (pengunjung memang sedang
    // dilempar), dan tidak tampil kalau sprite-nya gagal dimuat — dalam kasus
    // itu tombol chat bulat cadangan yang mengambil alih.
    const petCharacter = PET_FEATURE_ENABLED && !activeRedirectUrl(profile) ? selectPetCharacter(profile) : null
    const petActive = Boolean(petCharacter) && petSpriteReady === true
    const petFallbackChat = Boolean(petCharacter) && petSpriteReady === false

    // Liquid glass card styles
    const glassCard = isLiquidGlass
        ? 'lg-card'
        : isLightMode
            ? 'bg-white/70 backdrop-blur-xl border border-white/40'
            : 'bg-white/5 backdrop-blur-xl border border-white/10'

    const glassItem = isLiquidGlass
        ? 'lg-item'
        : isLightMode
            ? 'bg-white/60 backdrop-blur-md border border-white/40 hover:bg-white/80'
            : 'bg-zinc-900/75 backdrop-blur-md hover:bg-zinc-900/90 shadow-[0_12px_28px_rgba(0,0,0,0.24)]'

    // Tab style with liquid glass
    const getTabStyle = (tab: string) => {
        if (activeTab === tab) {
            if (isLiquidGlass) return 'text-zinc-900 lg-tab-active shadow-lg'
            return isLightMode
                ? 'text-zinc-900 bg-white/70 backdrop-blur-xl border border-white/50 shadow-lg'
                : 'text-white bg-zinc-800/90 backdrop-blur-xl shadow-[0_10px_24px_rgba(0,0,0,0.24)]'
        }
        return isLightMode
            ? 'text-zinc-400 hover:text-zinc-600 border border-transparent'
            : 'text-white/30 hover:text-white/60'
    }

    return (
        <>
            {/* Desktop background */}
            <div className={`hidden md:block fixed inset-0 -z-10 ${isCny ? 'bg-[#111811]' : isRocket ? 'bg-[#efe7e4]' : isAsta ? isLightMode ? 'bg-[#e6e0d4]' : 'bg-[#1b130e]' : isNeon ? 'bg-[radial-gradient(circle_at_50%_0%,#5b1a6e_0%,#1a0830_55%,#0d0418_100%)]' : isVoyage ? isLightMode ? 'bg-[#a7b58c]' : 'bg-[#15281c]' : isStatement ? isLightMode ? 'bg-[#40ce7a]' : 'bg-[#103526]' : isPortrait ? isLightMode ? 'bg-[#f1eadb]' : 'bg-[#24211e]' : 'bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-900'}`} />

            <div
                data-card-template={templateId}
                data-card-expanded={isPortrait && portraitExpanded ? 'true' : 'false'}
                style={isPortrait || isPosterTheme || isCny || isRocket || isAsta ? { '--portrait-accent': primaryColor, '--poster-accent': primaryColor, '--cny-accent': primaryColor, '--rocket-accent': primaryColor, '--asta-accent': primaryColor } as CSSProperties : undefined}
                data-card-font={fontPair}
                data-card-mode={profile.theme_mode}
                onClickCapture={designPreview ? event => {
                    const target = event.target as Element
                    if (target.closest('a, button, input, select, [role="button"]') && !target.closest('.card-tabs, .card-portrait-toggle')) {
                        event.preventDefault()
                        event.stopPropagation()
                    }
                } : undefined}
                onKeyDownCapture={designPreview ? event => {
                    if ((event.key === 'Enter' || event.key === ' ') && (event.target as Element).closest('a, button, input, select, [role="button"]') && !(event.target as Element).closest('.card-tabs, .card-portrait-toggle')) {
                        event.preventDefault()
                        event.stopPropagation()
                    }
                } : undefined}
                className={`public-card relative font-sans selection:bg-purple-500/30 md:max-w-[430px] md:mx-auto md:my-8 md:rounded-[40px] md:overflow-hidden md:shadow-2xl md:border ${isLiquidGlass ? 'md:border-white/30' : isLightMode ? 'md:border-zinc-200' : 'md:border-transparent'}`}
            >

                {/* Welcome Animation — Frosted Glass Background, Handwriting */}
                <AnimatePresence>
                    {showWelcome && (
                        <motion.div
                            initial={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.6 }}
                            className="fixed md:absolute inset-0 z-[200] flex items-center justify-center"
                            style={isAstaGreeting ? {
                                background: isLightMode ? '#F4F2EC' : '#2C1E16',
                            } : {
                                background: isLightMode
                                    ? 'rgba(255, 255, 255, 0.6)'
                                    : 'rgba(0, 0, 0, 0.4)',
                                backdropFilter: 'blur(30px) saturate(1.5)',
                                WebkitBackdropFilter: 'blur(30px) saturate(1.5)',
                            }}
                        >
                            <div className="relative flex w-full flex-col items-center justify-center gap-6 px-6">
                                {petActive && !petIntroDone && (
                                    <PetGreeting characterId={petCharacter!.id} />
                                )}
                                {petIntroDone && shouldShowSpecialGreetingAnimation(profile) && selectedSpecialAnimation === 'aruna' && (
                                    <ArunaAnimation mode="loop" size={180} />
                                )}
                                {petIntroDone && shouldShowSpecialGreetingAnimation(profile) && selectedSpecialAnimation === 'prabowo' && (
                                    <PrabowoAnimation mode="loop" size={180} />
                                )}
                                {petIntroDone && isRocketGreeting && (
                                    <RocketAnimation size={200} />
                                )}
                                {petIntroDone && isAstaGreeting && (
                                    <AstaAnimation size={220} />
                                )}

                                {petIntroDone && (
                                <motion.span
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    className={`block max-w-full text-center text-4xl leading-tight break-words md:text-5xl ${welcomeTone}`}
                                    style={isRocketGreeting ? {
                                        fontFamily: "Georgia, 'Times New Roman', serif",
                                        fontWeight: 400,
                                        fontStyle: 'italic',
                                        letterSpacing: '-0.02em',
                                    } : isAstaGreeting ? {
                                        fontFamily: "var(--font-inter), system-ui, sans-serif",
                                        fontWeight: 700,
                                        fontStyle: 'normal',
                                        letterSpacing: '-0.02em',
                                    } : {
                                        fontFamily: "var(--font-mono), 'JetBrains Mono', 'Fira Code', 'Courier New', monospace",
                                        fontWeight: 500,
                                        fontStyle: 'normal',
                                        letterSpacing: '0.05em',
                                    }}
                                >
                                    {welcomeText}
                                    {!welcomeComplete && (
                                        <motion.span
                                            animate={{ opacity: [1, 0] }}
                                            transition={{ repeat: Infinity, duration: 0.5 }}
                                            className={`inline-block ml-0.5 ${welcomeTone}`}
                                        >
                                            ▌
                                        </motion.span>
                                    )}
                                </motion.span>
                                )}
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Scrollable container */}
                <div ref={cardScrollRef} className={`card-scroll h-screen md:h-[calc(100vh-4rem)] overflow-y-auto overflow-x-hidden relative ${isLiquidGlass ? 'bg-[radial-gradient(circle_at_20%_0%,rgba(125,211,252,0.24),transparent_34%),radial-gradient(circle_at_85%_22%,rgba(216,180,254,0.20),transparent_30%),linear-gradient(180deg,#edf7ff_0%,#f7fbff_48%,#eaf1f8_100%)]' : isLightMode ? 'bg-zinc-100' : 'bg-zinc-950'}`}>

                    {isVoyage && <header className="card-voyage-header"><span title={profile.company || profile.display_name}>{profile.company || profile.display_name}</span><UiLanguageSelect /></header>}
                    {isCny && <header className="card-cny-header">
                        {cnyLogo
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={cnyLogo} alt={cnyCompanyName} width={126} height={103} style={{ objectFit: 'contain' }} />
                            : <span className="card-cny-wordmark">{cnyCompanyName}</span>}
                        <UiLanguageSelect />
                    </header>}
                    {isAsta && <header className="card-asta-header">
                        <GentanalaWordmark className="text-[17px]" />
                        <UiLanguageSelect />
                    </header>}
                    {isRocket && <header className="card-rocket-header">
                        <span className="card-rocket-wordmark">
                            <RocketMark size={22} />
                        </span>
                        <UiLanguageSelect />
                    </header>}

                    {/* Hero Photo — STICKY, stays fixed while card scrolls over it */}
                    <div className="card-hero sticky top-0 w-full z-0" style={{ height: isCny ? 'min(32vh, 300px)' : isRocket ? 'min(44vh, 380px)' : isAsta ? 'min(48vh, 370px)' : '55vh' }}>
                        {isAsta ? (
                            // Asta: foto dibingkai di atas kertas berukir ombak dial Asta.
                            <div className="card-asta-hero relative h-full w-full">
                                <AstaWaves className="card-asta-waves absolute inset-x-0 top-[-56px] h-[300px] w-full" />
                                <div className="card-asta-photo">
                                    {profile.avatar_url
                                        // eslint-disable-next-line @next/next/no-img-element
                                        ? <img src={profile.avatar_url} alt={profile.display_name} className={`h-full w-full object-cover object-top ${isGrayscale ? 'grayscale' : ''}`} />
                                        : <span>{profile.display_name?.[0]?.toUpperCase() || 'G'}</span>}
                                </div>
                            </div>
                        ) : profile.avatar_url ? (
                            <div className="relative w-full h-full">
                                <img
                                    src={profile.avatar_url}
                                    alt={profile.display_name}
                                    className={`w-full h-full object-cover object-top ${isGrayscale ? 'grayscale' : ''}`}
                                />
                                {/* Subtle bottom gradient */}
                                {!(isPortrait || isPosterTheme) && <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />}
                                {isNeon && <NeonSkyline />}
                            </div>
                        ) : isCny && hasCnyIdentity ? (
                            <div className="relative h-full w-full">
                                <Image src="/cny-sprouts.jpg" alt="" fill sizes="(min-width: 768px) 430px, 100vw" className="object-cover" priority />
                            </div>
                        ) : (
                            <div className={`relative w-full h-full flex items-center justify-center ${isLightMode ? 'bg-zinc-200' : 'bg-zinc-900'}`}>
                                {isNeon && <NeonSkyline withSky />}
                                <span className="relative text-[200px] font-bold opacity-5">{profile.display_name?.[0]?.toUpperCase() || 'U'}</span>
                            </div>
                        )}
                    </div>

                    {/* Content Card — scrolls OVER the hero photo */}
                    <motion.div
                        initial={{ opacity: 0, y: 40 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, ease: "easeOut" }}
                        className={`card-content relative z-10 -mt-8 rounded-t-[32px] px-6 py-8 min-h-screen transition-colors duration-300 ${isLiquidGlass
                            ? 'lg-content-card'
                            : isLightMode
                                ? 'bg-white/40 backdrop-blur-xl shadow-[0_-10px_40px_rgba(0,0,0,0.04)] border-t border-white/40'
                                : 'bg-zinc-950/55 backdrop-blur-xl shadow-[0_-16px_42px_rgba(0,0,0,0.36)]'
                            }`}
                    >
                        {/* Pull indicator */}
                        <div className="card-pull-indicator flex justify-center mb-6">
                            {isPortrait ? <button type="button" className="card-portrait-toggle flex h-9 w-12 items-center justify-center rounded-full hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2" onClick={() => setPortraitExpanded(current => !current)} aria-label={portraitExpanded ? t('Show portrait') : t('Expand profile')} aria-expanded={portraitExpanded}><ChevronDown className={`h-5 w-5 ${portraitExpanded ? '' : 'rotate-180'}`} /></button> : <div className={`w-10 h-1 rounded-full ${isLightMode ? 'bg-zinc-300' : 'bg-white/20'}`} />}
                        </div>

                        {!isVoyage && !isCny && !isRocket && !isAsta && <div className="card-language mb-5 flex justify-end"><UiLanguageSelect /></div>}

                        {/* Profile Info */}
                        <div className="card-info text-center mb-8">
                            {isPortrait && <div className="card-portrait-avatar" aria-hidden="true">
                                {profile.avatar_url ? (
                                    // Uploaded portraits use the same image handling as the hero.
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={profile.avatar_url} alt="" className={`h-full w-full rounded-full object-cover ${isGrayscale ? 'grayscale' : ''}`} />
                                ) : <span>{profile.display_name?.[0]?.toUpperCase() || 'G'}</span>}
                            </div>}
                            {isAsta && (
                                <div className="card-asta-strip">
                                    <AstaTimeStrip />
                                    <span>{t('Tapped from Asta')}</span>
                                </div>
                            )}
                            {templateId === 'dial' && (
                                <div className="card-dial-portrait" aria-hidden="true">
                                    {profile.avatar_url ? <img src={profile.avatar_url} alt="" className={`h-full w-full rounded-full object-cover ${isGrayscale ? 'grayscale' : ''}`} /> : <span>{profile.display_name?.[0]?.toUpperCase() || 'G'}</span>}
                                </div>
                            )}
                            {isStatement && <p className="card-statement-intro">{t('Hello,')}</p>}
                            <h1 className={`card-title text-3xl font-bold mb-2 ${textPrimary}`}>{isStatement && <span className="card-statement-prefix">{t('I’m')}{' '}</span>}{profile.display_name}</h1>
                            <p className={`card-handle text-sm font-medium tracking-widest uppercase mb-4 ${textMuted}`}>@{profile.slug}</p>

                            {(profile.job_title || profile.company) && (
                                <div className={`card-role flex items-center justify-center gap-2 text-sm mb-4 ${textSecondary}`}>
                                    {isPortrait && <Briefcase className="h-3.5 w-3.5 shrink-0" />}
                                    {profile.job_title && <span>{profile.job_title}</span>}
                                    {profile.job_title && showCompanyInRole && <span className="opacity-50">•</span>}
                                    {showCompanyInRole && <span>{profile.company}</span>}
                                </div>
                            )}

                            {profile.bio && (
                                <div className="px-2">
                                    <p className={`text-base leading-relaxed ${textSecondary} ${!(bioExpanded || isPosterTheme || isCny || (isPortrait && portraitExpanded)) ? 'line-clamp-3' : ''}`}>{profile.bio}</p>
                                    {profile.bio.length > 150 && !isPosterTheme && !isCny && !(isPortrait && portraitExpanded) && (
                                        <button onClick={() => setBioExpanded(!bioExpanded)} className={`mt-2 text-sm font-medium ${textMuted} underline underline-offset-2`}>
                                            {bioExpanded ? t('Show Less') : t('Read More')}
                                        </button>
                                    )}
                                </div>
                            )}
                            {isStatement && profile.avatar_url && <div className="card-statement-portrait">
                                {/* Reuse the owner's uploaded portrait below the typographic introduction. */}
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={profile.avatar_url} alt={profile.display_name || ''} className={isGrayscale ? 'grayscale' : ''} loading="lazy" />
                            </div>}
                        </div>

                        {isPortrait && <PortraitGallery items={profile.gallery || []} onOpen={setSelectedImage} />}

                        {/* Social Icons Row */}
                        {filteredSocials.length > 0 && (
                            <div className="card-social-section">
                            {isPortrait && <h2 className="mb-3 text-base font-bold">{t('Profiles')}</h2>}
                            <div className="card-socials flex justify-center flex-wrap gap-4 mb-8">
                                {filteredSocials.map((link: any) => (
                                    <a
                                        href={link.url}
                                        target={link.icon === 'wechat' ? undefined : '_blank'}
                                        rel={link.icon === 'wechat' ? undefined : 'noopener noreferrer'}
                                        aria-label={link.title || t('Open social profile')}
                                        title={link.title || undefined}
                                        key={link.id}
                                        data-social={link.icon}
                                        onClick={() => handleLinkClick(link.id, link)}
                                        className={`w-14 h-14 rounded-full flex items-center justify-center transition-all duration-300 hover:scale-110 ${isLiquidGlass
                                            ? 'lg-social text-zinc-800'
                                            : isLightMode
                                                ? 'bg-white/50 border border-white/50 text-zinc-800 hover:bg-white/70 backdrop-blur-md'
                                                : 'bg-zinc-900/75 text-white hover:bg-zinc-800/90 backdrop-blur-md shadow-[0_10px_24px_rgba(0,0,0,0.24)]'
                                            }`}
                                    >
                                        {renderIcon(link.icon, "w-6 h-6")}
                                    </a>
                                ))}
                            </div>
                            </div>
                        )}

                        <Concierge
                            profile={profile}
                            onConnect={() => setShowLeadModal(true)}
                        />

                        {canUsePublicTranslate(profile) && (
                            <PublicInterpreter profileSlug={profile.slug} displayName={profile.display_name} />
                        )}

                        {/* Di dalam iframe (mis. contoh kartu di beranda) kamera memang tidak diizinkan. */}
                        {canShowWatchCard(profile) && !designPreview && window.self === window.top && (
                            <WatchCardButton
                                className="mb-5"
                                card={{ name: profile.display_name || '', role: profile.job_title, company: profile.company, handle: profile.slug, bio: profile.bio, photo: profile.avatar_url }}
                                primary={{ id: 'save', label: t('SAVE CONTACT'), icon: <Download aria-hidden="true" />, onClick: handleSaveContact }}
                                actions={mainSocials.filter(link => link.url).map(link => ({
                                    id: link.id,
                                    label: link.title || t('Open social profile'),
                                    icon: renderIcon(link.icon),
                                    href: link.url,
                                    onClick: () => handleLinkClick(link.id, link),
                                }))}
                            />
                        )}

                        {arMode && (
                            <a
                                href={`/ar/hologram.html?u=${encodeURIComponent(profile.slug)}`}
                                className={`card-hologram mb-3 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold tracking-wide transition-all active:scale-[0.98] ${isLightMode ? 'bg-white/60 text-zinc-800 border border-white/60' : 'bg-zinc-900/75 text-white border border-white/10'}`}
                            >
                                <Sparkles className="h-4 w-4" /> {t('View hologram')}{arMode === 'preview' && <span className="ml-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] uppercase tracking-wider">Preview</span>}
                            </a>
                        )}

                        {/* CTA: Save Contact + QR + Share */}
                        <div className="card-actions flex gap-2 mb-6">
                            <button
                                onClick={handleSaveContact}
                                className={`flex-1 py-4 rounded-2xl font-bold text-base tracking-wide flex items-center justify-center gap-3 active:scale-[0.98] transition-all text-white ${isLiquidGlass ? 'lg-cta' : ''}`}
                                style={{
                                    background: `linear-gradient(135deg, ${primaryColor}dd, ${primaryColor}99)`,
                                    color: accentTextColor(primaryColor),
                                    ...(!isLiquidGlass ? {
                                        border: `1px solid ${primaryColor}40`,
                                        boxShadow: `0 8px 32px ${primaryColor}30`,
                                        backdropFilter: 'blur(12px)',
                                    } : {}),
                                }}
                            >
                                <Download className="w-5 h-5" style={{ position: 'relative', zIndex: 2 }} />
                                <span style={{ position: 'relative', zIndex: 2 }}>{t('SAVE CONTACT')}</span>
                            </button>
                            <button
                                onClick={() => setShowQR(!showQR)}
                                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 active:scale-95 transition-all ${isLiquidGlass
                                    ? 'lg-social text-zinc-700'
                                    : isLightMode
                                        ? 'bg-white/50 text-zinc-700 border border-white/50 hover:bg-white/70 backdrop-blur-md'
                                        : 'bg-zinc-900/75 text-white hover:bg-zinc-800/90 backdrop-blur-md shadow-[0_10px_24px_rgba(0,0,0,0.24)]'
                                    }`}
                                title={t('Show QR Code')}
                                aria-label={t('Show QR Code')}
                            >
                                <QrCode className="w-5 h-5" />
                            </button>
                            <SaveCardButton
                                profileId={profile.id}
                                profileSlug={profile.slug}
                                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 active:scale-95 transition-all ${isLiquidGlass
                                    ? 'lg-social text-zinc-700'
                                    : isLightMode
                                        ? 'bg-white/50 text-zinc-700 border border-white/50 hover:bg-white/70 backdrop-blur-md'
                                        : 'bg-zinc-900/75 text-white hover:bg-zinc-800/90 backdrop-blur-md shadow-[0_10px_24px_rgba(0,0,0,0.24)]'
                                    }`}
                            />
                            <button
                                onClick={handleShare}
                                aria-label={t('Share Profile')}
                                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 active:scale-95 transition-all ${isLiquidGlass
                                    ? 'lg-social text-zinc-700'
                                    : isLightMode
                                        ? 'bg-white/50 text-zinc-700 border border-white/50 hover:bg-white/70 backdrop-blur-md'
                                        : 'bg-zinc-900/75 text-white hover:bg-zinc-800/90 backdrop-blur-md shadow-[0_10px_24px_rgba(0,0,0,0.24)]'
                                    }`}
                            >
                                <Share2 className="w-5 h-5" />
                            </button>
                        </div>

                        {/* QR Code Display */}
                        <AnimatePresence>
                            {showQR && (
                                <motion.div
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    className="overflow-hidden mb-8"
                                >
                                    <div className={`p-6 rounded-2xl text-center backdrop-blur-xl ${isLightMode ? 'bg-white/50 border border-white/50' : 'bg-zinc-900/75 shadow-[0_12px_28px_rgba(0,0,0,0.24)]'}`}>
                                        <div className="bg-white p-4 rounded-xl inline-block shadow-sm">
                                            <QRCodeSVG value={typeof window !== 'undefined' ? window.location.href : ''} size={160} level="M" />
                                        </div>
                                        <p className={`text-sm mt-3 ${textMuted}`}>{t('Scan to open profile')}</p>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {/* Tabs — Liquid Glass Indicator */}
                        <div className={`card-tabs flex items-center justify-center gap-2 mb-8 rounded-2xl p-1.5 ${isLiquidGlass ? 'lg-tabs' : isLightMode ? 'bg-zinc-100/80' : 'bg-zinc-900/70'}`}>
                            {['links', 'gallery', 'files'].map(tab => (
                                <button
                                    key={tab}
                                    data-active={activeTab === tab ? 'true' : undefined}
                                    onClick={() => setActiveTab(tab)}
                                    className={`text-sm font-bold uppercase tracking-widest transition-all duration-300 rounded-xl px-4 py-2.5 ${getTabStyle(tab)}`}
                                >
                                    {t(tab === 'links' ? 'Links' : tab === 'gallery' ? 'Gallery' : 'Files')}
                                </button>
                            ))}
                        </div>

                        {/* Tab: Links */}
                        {activeTab === 'links' && (
                            <div className="space-y-3">
                                {profile.links && profile.links.map((link: any) => (
                                    <a
                                        key={link.id}
                                        href={link.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={() => handleLinkClick(link.id)}
                                        className={`card-link block w-full p-5 rounded-2xl flex items-center justify-between group transition-all active:scale-[0.99] ${glassItem}`}
                                    >
                                        <div className="flex items-center gap-4">
                                            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${isLiquidGlass ? 'bg-white/30 text-zinc-700' : isLightMode ? 'bg-zinc-100/80 text-zinc-700' : 'bg-white/10 text-white/90'}`} style={{ position: 'relative', zIndex: 2 }}>
                                                {renderIcon(link.icon, "w-6 h-6")}
                                            </div>
                                            <div className="text-left" style={{ position: 'relative', zIndex: 2 }}>
                                                <h4 className={`font-bold text-base ${isLightMode ? 'text-zinc-900' : 'text-white'}`}>{link.title || t('Untitled Link')}</h4>
                                                <p className={`text-xs font-medium uppercase tracking-wider mt-1 ${isLightMode ? 'text-zinc-400' : 'text-white/40'}`}>{t(getLinkSubtitle(link))}</p>
                                            </div>
                                        </div>
                                        <ChevronRight className={`w-5 h-5 transition-all group-hover:translate-x-1 ${isLightMode ? 'text-zinc-300' : 'text-white/20'}`} />
                                    </a>
                                ))}
                            </div>
                        )}

                        {/* Tab: Gallery */}
                        {activeTab === 'gallery' && (
                            <div className="grid grid-cols-2 gap-3">
                                {profile.gallery && profile.gallery.length > 0 ? (
                                    profile.gallery.map((item: any) => (
                                        <div key={item.id} className={`aspect-square rounded-2xl overflow-hidden cursor-zoom-in backdrop-blur-md ${isLiquidGlass ? 'lg-item' : isLightMode ? 'bg-white/50 border border-white/40' : 'bg-zinc-900/75 shadow-[0_12px_28px_rgba(0,0,0,0.24)]'}`} onClick={() => setSelectedImage(item.url)}>
                                            <img src={item.url} alt={item.caption} className="w-full h-full object-cover hover:scale-110 transition-transform duration-500" />
                                        </div>
                                    ))
                                ) : (
                                    <div className={`col-span-2 text-center py-12 ${textMuted}`}>
                                        <ImageIcon className="w-12 h-12 mx-auto mb-2 opacity-20" />
                                        <p className="text-sm">{t('No photos available')}</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Tab: Files */}
                        {activeTab === 'files' && (
                            <div className="space-y-3">
                                {profile.files && profile.files.length > 0 ? (
                                    profile.files.map((file: any) => (
                                        <a key={file.id} href={file.url} target="_blank" rel="noopener noreferrer"
                                            onClick={() => handleLinkClick(file.id)}
                                            className={`block w-full p-5 rounded-2xl flex items-center gap-4 transition-all active:scale-[0.99] ${glassItem}`}
                                        >
                                            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${isLiquidGlass ? 'bg-white/30 text-zinc-600' : isLightMode ? 'bg-zinc-100/80 text-zinc-600' : 'bg-amber-500/10 text-amber-400'}`} style={{ position: 'relative', zIndex: 2 }}>
                                                <FileText className="w-6 h-6" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <h4 className={`font-bold text-base ${isLightMode ? 'text-zinc-900' : 'text-white'}`}>{file.title}</h4>
                                                <p className={`text-xs mt-1 ${isLightMode ? 'text-zinc-400' : 'text-white/40'}`}>{t('Open Link')}</p>
                                            </div>
                                            <ExternalLink className={`w-5 h-5 ${isLightMode ? 'text-zinc-300' : 'text-white/20'}`} />
                                        </a>
                                    ))
                                ) : (
                                    <div className={`text-center py-12 ${textMuted}`}>
                                        <FileText className="w-12 h-12 mx-auto mb-2 opacity-20" />
                                        <p className="text-sm">{t('No documents available')}</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Footer */}
                        <div className="mt-12 pb-8 text-center">
                            {profile.event_badge && (
                                <p data-event-badge className={`mx-auto mb-4 inline-flex max-w-full items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold tracking-wide ${isLightMode ? 'bg-zinc-900/[0.06] text-zinc-600' : 'bg-white/10 text-white/70'}`}>
                                    <Sparkles className="h-3 w-3 shrink-0" />
                                    <span className="truncate">{profile.event_badge.label || t('{event} Edition', { event: profile.event_badge.name })}</span>
                                </p>
                            )}
                            <p className={`text-[10px] font-bold uppercase tracking-[0.2em] ${isLightMode ? 'text-zinc-300' : 'text-white/15'}`}>{t('Powered by Gentanala')}</p>
                        </div>
                    </motion.div>
                </div>

                {/* Share Modal */}
                {showShare && (
                    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowShare(false)}>
                        <motion.div initial={{ y: "100%" }} animate={{ y: 0 }}
                            className={`w-full max-w-sm rounded-3xl p-6 backdrop-blur-xl ${isLightMode
                                ? 'bg-white/80 text-zinc-900 border border-white/50'
                                : 'bg-zinc-900/80 text-white border border-white/10'
                                }`}
                            onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-lg font-bold">{t('Share Profile')}</h3>
                                <button onClick={() => setShowShare(false)} aria-label={t('Close')} className={`p-2 rounded-full backdrop-blur-sm ${isLightMode ? 'bg-zinc-100/80 hover:bg-zinc-200' : 'bg-white/10 hover:bg-white/20'}`}>
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="grid grid-cols-4 gap-4 mb-6">
                                <button className="flex flex-col items-center gap-2">
                                    <div className="w-12 h-12 rounded-full bg-green-500 flex items-center justify-center text-white"><WhatsAppIcon className="w-6 h-6" /></div>
                                    <span className={`text-xs ${isLightMode ? 'text-zinc-500' : 'text-zinc-400'}`}>WhatsApp</span>
                                </button>
                                <button className="flex flex-col items-center gap-2">
                                    <div className="w-12 h-12 rounded-full bg-blue-500 flex items-center justify-center text-white"><Linkedin className="w-6 h-6" /></div>
                                    <span className={`text-xs ${isLightMode ? 'text-zinc-500' : 'text-zinc-400'}`}>LinkedIn</span>
                                </button>
                                <button className="flex flex-col items-center gap-2">
                                    <div className="w-12 h-12 rounded-full bg-sky-500 flex items-center justify-center text-white"><Twitter className="w-6 h-6" /></div>
                                    <span className={`text-xs ${isLightMode ? 'text-zinc-500' : 'text-zinc-400'}`}>Twitter</span>
                                </button>
                                <button className="flex flex-col items-center gap-2">
                                    <div className="w-12 h-12 rounded-full bg-pink-500 flex items-center justify-center text-white"><Instagram className="w-6 h-6" /></div>
                                    <span className={`text-xs ${isLightMode ? 'text-zinc-500' : 'text-zinc-400'}`}>Instagram</span>
                                </button>
                            </div>
                            <div className="relative">
                                <input type="text" value={typeof window !== 'undefined' ? window.location.href : ''} readOnly
                                    className={`w-full rounded-xl py-3 pl-4 pr-12 text-sm backdrop-blur-sm ${isLightMode ? 'bg-zinc-100/80 border border-zinc-200 text-zinc-600' : 'bg-white/5 border border-white/10 text-zinc-400'}`} />
                                <button onClick={copyLink} className={`absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg ${isLightMode ? 'hover:bg-zinc-200' : 'hover:bg-white/10'}`}>
                                    {copied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4 text-zinc-400" />}
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}

                {/* Lightbox */}
                <AnimatePresence>
                    {selectedImage && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                            className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 cursor-zoom-out"
                            onClick={() => setSelectedImage(null)}>
                            <button onClick={() => setSelectedImage(null)} aria-label={t('Close')} className="absolute top-6 right-6 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white">
                                <X className="w-8 h-8" />
                            </button>
                            <motion.img initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
                                src={selectedImage} alt={t('Gallery')} className="max-w-full max-h-[90vh] rounded-2xl shadow-2xl object-contain" onClick={e => e.stopPropagation()} />
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Lead Capture Modal */}
                <LeadCaptureModal
                    isOpen={showLeadModal}
                    onClose={() => setShowLeadModal(false)}
                    profileId={profile.id}
                    profileName={profile.display_name || profile.slug}
                />

                {/* Pet asisten di pojok + panel chat yang dia buka.
                    Sprite gagal dimuat -> pet disembunyikan seluruhnya dan
                    tombol bulat cadangan AIAssistant yang tampil. */}
                {petActive && showBuddy && (
                    <PetBuddy
                        profile={profile}
                        characterId={petCharacter!.id}
                        chatOpen={chatOpen}
                        onToggleChat={() => setChatOpen(!chatOpen)}
                    />
                )}
                {(petActive || petFallbackChat) && (
                    <AIAssistant
                        profile={profile}
                        open={chatOpen}
                        onOpenChange={setChatOpen}
                        showFallbackTrigger={petFallbackChat}
                    />
                )}
            </div>
        </>
    )
}

function renderIcon(iconName: string, className = "w-5 h-5") {
    switch (iconName) {
        case 'instagram': return <Instagram className={className} />
        case 'twitter': return <Twitter className={className} />
        case 'linkedin': return <Linkedin className={className} />
        case 'whatsapp': return <WhatsAppIcon className={className} />
        case 'email': return <Mail className={className} />
        case 'website': return <Globe className={className} />
        case 'wechat': return <WeChatIcon className={className} />
        case 'phone': return <Phone className={className} />
        default: return <Globe className={className} />
    }
}

function getLinkSubtitle(link: any) {
    if (!link.url) return 'NO URL'
    const url = link.url.toLowerCase()
    if (url.includes('instagram')) return 'Open Instagram'
    if (url.includes('linkedin')) return 'Professional Profile'
    if (url.includes('twitter') || url.includes('x.com')) return 'Follow on X'
    if (url.includes('wa.me') || url.includes('whatsapp')) return 'Chat on WhatsApp'
    return 'Visit Website'
}
