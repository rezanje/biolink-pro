// Uji 031 (tema kartu edisi event), 032 (Rocket Series otomatis nyala) dan 033 (Asta otomatis nyala) di Postgres lokal, data dummy saja.
// Usage: NFC_PG_TOOLS=<folder dengan embedded-postgres dan pg terpasang> node supabase/tests/event-theme/run.mjs .
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const here = path.dirname(new URL(import.meta.url).pathname)
const require = createRequire(path.join(process.env.NFC_PG_TOOLS || here, 'package.json'))
const EmbeddedPostgres = require('embedded-postgres').default
const pg = require('pg')

const repo = process.argv[2]
const read = (f) => fs.readFileSync(path.join(repo, f), 'utf8')
const FIXTURE = read('supabase/tests/nfc-access/fixture.sql')
const M023 = read('supabase/migrations/023_nfc_public_functions.sql')
const M024 = read('supabase/migrations/024_lock_nfc_data_access.sql')
const M025 = read('supabase/migrations/025_promo_bundle_entitlements.sql')
const M026 = read('supabase/migrations/026_company_card_theme.sql')
const M028 = read('supabase/migrations/028_profile_read_scope.sql')
const M022 = read('supabase/migrations/022_device_types_and_events.sql')
const M031 = read('supabase/migrations/031_event_card_theme.sql')
const RB031 = read('supabase/rollback/031_event_card_theme_rollback.sql')
const M032 = read('supabase/migrations/032_rocket_greeting_auto.sql')
const RB032 = read('supabase/rollback/032_rocket_greeting_auto_rollback.sql')
const M033 = read('supabase/migrations/033_asta_edition_auto.sql')
const RB033 = read('supabase/rollback/033_asta_edition_auto_rollback.sql')

const U = { owner: 'a0000000-0000-0000-0000-000000000001', other: 'a0000000-0000-0000-0000-000000000002', admin: 'a0000000-0000-0000-0000-000000000003',
  newbie: 'a0000000-0000-0000-0000-000000000006', fresh: 'a0000000-0000-0000-0000-000000000008', b2b: 'a0000000-0000-0000-0000-000000000009',
  promo: 'a0000000-0000-0000-0000-000000000010', late: 'a0000000-0000-0000-0000-000000000011' }
const S = (n) => `50000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`

const port = 54343
const dataDir = path.join(here, 'data')
fs.rmSync(dataDir, { recursive: true, force: true })
const db = new EmbeddedPostgres({ databaseDir: dataDir, user: 'postgres', password: 'postgres', port, persistent: false })
await db.initialise(); await db.start(); await db.createDatabase('nfc')
const c = new pg.Client({ host: 'localhost', port, user: 'postgres', password: 'postgres', database: 'nfc' })
await c.connect()

async function as(role, uid, sql, params = [], keep = true) {
  await c.query('BEGIN')
  try {
    await c.query(`SET LOCAL ROLE ${role}`)
    await c.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [uid || ''])
    const r = await c.query(sql, params)
    await c.query(keep ? 'COMMIT' : 'ROLLBACK')
    return { rows: r.rows, count: r.rowCount }
  } catch (e) { await c.query('ROLLBACK'); return { error: e.message, rows: [], count: 0 } }
}
const q = async (sql, params = []) => (await c.query(sql, params)).rows
const results = []
const check = (phase, name, ok, note = '') => results.push({ phase, name, ok: !!ok, note })
const prof = async (uid) => (await q(`SELECT slug, bio, display_name, tier::text tier, subscription_valid_until v, unlocked_templates t, feature_grants f, special_editions e FROM public.profiles WHERE user_id = $1`, [uid]))[0]
const days = (d) => d ? Math.round((new Date(d) - Date.now()) / 86400000) : null

// ---------- Lingkungan: fixture 024 + kolom/tabel versi produksi ----------
await c.query(FIXTURE)
await c.query(`
  ALTER TABLE auth.users ADD COLUMN raw_user_meta_data jsonb DEFAULT '{}'::jsonb;
  CREATE TYPE public.user_tier AS ENUM ('FREE', 'PREMIUM', 'B2B');
  ALTER TABLE public.profiles ALTER COLUMN tier DROP DEFAULT;
  ALTER TABLE public.profiles ALTER COLUMN tier TYPE public.user_tier USING tier::public.user_tier;
  ALTER TABLE public.profiles ALTER COLUMN tier SET DEFAULT 'FREE';
  ALTER TABLE public.profiles ADD COLUMN theme jsonb DEFAULT '{}'::jsonb, ADD COLUMN social_links jsonb DEFAULT '[]'::jsonb, ADD COLUMN avatar_url text;
  -- Sama dengan produksi: tidak ada ownership_logs, special_editions jsonb.
  DROP TABLE public.ownership_logs;
  ALTER TABLE public.profiles ALTER COLUMN special_editions TYPE jsonb USING coalesce(to_jsonb(special_editions), '[]'::jsonb);
  ALTER TABLE public.profiles ALTER COLUMN special_editions SET DEFAULT '[]'::jsonb;
  ALTER TABLE public.serial_numbers ALTER COLUMN special_editions TYPE jsonb USING coalesce(to_jsonb(special_editions), '[]'::jsonb);
  ALTER TABLE public.serial_numbers ALTER COLUMN special_editions SET DEFAULT '[]'::jsonb;
  CREATE TABLE public.tier_configs (tier public.user_tier PRIMARY KEY, features jsonb NOT NULL DEFAULT '{}', updated_at timestamptz DEFAULT now());
  ALTER TABLE public.tier_configs ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "Allow public read-only access" ON public.tier_configs FOR SELECT USING (true);
  CREATE POLICY "Allow update access to admins" ON public.tier_configs FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
  GRANT ALL ON public.tier_configs TO anon, authenticated, service_role;
  INSERT INTO public.tier_configs (tier, features) VALUES ('FREE', '{"sync": false}'), ('PREMIUM', '{"sync": true}'), ('B2B', '{"sync": true}');
  INSERT INTO auth.users (id, email, email_confirmed_at, created_at, raw_user_meta_data) VALUES
   ('${U.fresh}', 'rani.putri@example.test', now(), now(), '{"full_name": "Rani Dummy"}'),
   ('${U.b2b}', 'b2b@example.test', now(), now() - interval '9 days', '{}'),
   ('${U.promo}', 'promo@example.test', now(), now(), '{}'),
   ('${U.late}', 'late@example.test', now(), now(), '{}');
  INSERT INTO public.profiles (user_id, slug, display_name, email, tier) VALUES ('${U.b2b}', 'b2b-dummy', 'B2B', 'b2b@example.test', 'B2B');
  UPDATE public.profiles SET bio = 'Bio lama owner' WHERE user_id = '${U.owner}';
  INSERT INTO public.serial_numbers (serial_uuid, product_id, special_editions) VALUES
   ('${S(10)}', 'd0000000-0000-0000-0000-000000000001', '[]'), ('${S(11)}', 'd0000000-0000-0000-0000-000000000001', '[]'),
   ('${S(12)}', 'd0000000-0000-0000-0000-000000000001', '["aruna"]'), ('${S(13)}', 'd0000000-0000-0000-0000-000000000001', '[]'),
   ('${S(14)}', 'd0000000-0000-0000-0000-000000000001', '[]'), ('${S(15)}', 'd0000000-0000-0000-0000-000000000001', '[]'),
   ('${S(16)}', 'd0000000-0000-0000-0000-000000000001', '[]'), ('${S(17)}', 'd0000000-0000-0000-0000-000000000001', '[]');
`)
await c.query(M023)
await c.query(M024)
await c.query(M025)
await c.query(M026)
// Dari 028 cukup fungsi baca kartu publik (sisanya butuh tabel yang tidak ada di fixture).
for (const fn of ['nfc_profile_visible', 'nfc_public_profile_by_owner']) {
  const m = M028.match(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fn}\\([\\s\\S]*?\\$\\$;`))
  await c.query(m[0])
  await c.query(`GRANT EXECUTE ON FUNCTION public.${fn} TO anon, authenticated`)
}
// Kolom sapaan spesial versi produksi (009, 011).
await c.query(`ALTER TABLE public.profiles ADD COLUMN enable_special_greeting_anim boolean DEFAULT false, ADD COLUMN selected_special_greeting_anim text`)
await c.query(M022)
check('setup', 'migrasi 022–026 (+ fungsi kartu publik 028) jalan', true)

const EV_A = 'e0000000-0000-0000-0000-00000000000a', EV_B = 'e0000000-0000-0000-0000-00000000000b'
const CO_A = 'c0000000-0000-0000-0000-00000000000a'
await q(`INSERT INTO public.events (id, name) VALUES ($1, 'Event Lama'), ($2, 'Jakarta Fashion Week')`, [EV_A, EV_B])
// Sebelum 031: owner sudah mengklaim serial event A.
await q(`UPDATE public.serial_numbers SET event_id = $1, is_claimed = true, owner_id = $2, claimed_at = now() WHERE serial_uuid = $3`, [EV_A, U.owner, S(13)])
await q(`UPDATE public.serial_numbers SET event_id = $1 WHERE serial_uuid IN ($2, $3)`, [EV_B, S(10), S(11)])
await q(`UPDATE public.serial_numbers SET company_id = $1 WHERE serial_uuid = $2`, [CO_A, S(14)])

await c.query(M031)
check('setup', 'migrasi 031 jalan di atas 026', true)
const ev = async (uid) => (await q(`SELECT event_id::text e FROM public.profiles WHERE user_id = $1`, [uid]))[0]?.e ?? null
check('backfill', 'profil yang sudah klaim serial event ikut ditandai', await ev(U.owner) === EV_A)

// Klaim baru kartu event
let r = await as('authenticated', U.fresh, `SELECT public.nfc_claim_serial($1) j`, [S(10)])
check('claim', 'klaim kartu event menandai profil dengan event itu', r.rows[0]?.j?.success && await ev(U.fresh) === EV_B, JSON.stringify(r))
r = await as('authenticated', U.fresh, `SELECT public.nfc_claim_serial($1) j`, [S(15)])
check('claim', 'klaim kartu personal setelahnya tidak menghapus event', r.rows[0]?.j?.success && await ev(U.fresh) === EV_B)
r = await as('authenticated', U.promo, `SELECT public.nfc_claim_serial($1) j`, [S(14)])
const co = (await q(`SELECT company_id::text c, event_id e FROM public.profiles WHERE user_id = $1`, [U.promo]))[0]
check('claim', 'klaim kartu perusahaan tetap jalan dan tanpa event', r.rows[0]?.j?.success && co.c === CO_A && co.e === null, JSON.stringify(co))

// Penjaga
r = await as('authenticated', U.fresh, `UPDATE public.profiles SET event_id = NULL, bio = 'halo' WHERE user_id = $1`, [U.fresh])
check('guard', 'pemilik tidak bisa melepas/mengubah event sendiri (perubahan lain tetap tersimpan)', r.count === 1 && await ev(U.fresh) === EV_B, r.error)
r = await as('authenticated', U.late, `UPDATE public.profiles SET event_id = $1 WHERE user_id = $2`, [EV_B, U.late])
check('guard', 'pengguna lain tidak bisa menempelkan event ke profilnya', await ev(U.late) === null)
r = await as('authenticated', U.admin, `UPDATE public.profiles SET event_id = $1 WHERE user_id = $2`, [EV_A, U.fresh])
check('guard', 'super admin bisa memindah event profil', r.count === 1 && await ev(U.fresh) === EV_A, r.error)
await q(`UPDATE public.profiles SET event_id = $1 WHERE user_id = $2`, [EV_B, U.fresh])

// Baca publik
await q(`UPDATE public.events SET card_template = 'neon', theme_locked_until = now() + interval '3 days', badge_label = 'Edisi JFW 2026' WHERE id = $1`, [EV_B])
r = await as('anon', null, `SELECT public.nfc_public_event($1) j`, [EV_B])
const pub = r.rows[0]?.j
check('public', 'halaman publik bisa membaca tema & badge event', pub?.card_template === 'neon' && pub?.badge_label === 'Edisi JFW 2026' && !!pub?.theme_locked_until, JSON.stringify(r))
check('public', 'data publik event hanya kolom tampilan', pub && Object.keys(pub).sort().join(',') === 'badge_label,card_template,id,name,theme_locked_until', JSON.stringify(pub))
r = await as('anon', null, `SELECT * FROM public.events`)
check('public', 'tabel events tetap tertutup untuk anon', !!r.error)
r = await as('anon', null, `SELECT public.nfc_public_profile_by_owner($1) j`, [U.fresh])
check('public', 'kartu publik membawa event_id', r.rows[0]?.j?.event_id === EV_B, JSON.stringify(r.rows[0]))
let badgeErr = ''
try { await q(`UPDATE public.events SET badge_label = repeat('x', 61) WHERE id = $1`, [EV_B]) } catch (e) { badgeErr = e.message }
check('public', 'badge maksimal 60 karakter', badgeErr.includes('events_badge_label_length'), badgeErr)

// Rollback
await c.query(RB031)
r = await as('authenticated', U.late, `SELECT public.nfc_claim_serial($1) j`, [S(11)])
check('rollback', 'rollback: klaim kembali ke perilaku 026 (tanpa tandai event)', r.rows[0]?.j?.success && await ev(U.late) === null, JSON.stringify(r))
r = await as('anon', null, `SELECT public.nfc_public_event($1) j`, [EV_B])
check('rollback', 'rollback: fungsi publik event dilepas', !!r.error)
await c.query(M031)
check('rollback', 'migrasi 031 bisa diterapkan lagi', await ev(U.late) === EV_B)

// ---------- 032: Rocket Series otomatis nyala ----------
const U5 = { member: 'a0000000-0000-0000-0000-000000000005', coadmin: 'a0000000-0000-0000-0000-000000000004' }
const greet = async (uid) => (await q(`SELECT enable_special_greeting_anim is_on, selected_special_greeting_anim sel, special_editions e FROM public.profiles WHERE user_id = $1`, [uid]))[0]
await q(`INSERT INTO public.serial_numbers (serial_uuid, product_id, special_edition, special_editions, event_id) VALUES
  ($1, 'd0000000-0000-0000-0000-000000000001', 'rocket', '["rocket"]', $4), ($2, 'd0000000-0000-0000-0000-000000000001', 'rocket', '["rocket"]', $4),
  ($3, 'd0000000-0000-0000-0000-000000000001', 'rocket', '["rocket"]', $4)`, [S(20), S(21), S(22), EV_B])
// Sebelum 032: profil sudah punya edisi rocket tapi sapaannya mati; profil lain memakai sapaan Aruna.
await q(`UPDATE public.profiles SET special_editions = '["rocket"]', enable_special_greeting_anim = false WHERE user_id = $1`, [U.b2b])
await q(`UPDATE public.profiles SET special_editions = '["aruna"]', enable_special_greeting_anim = true, selected_special_greeting_anim = 'aruna' WHERE user_id = $1`, [U.other])
await c.query(M032)
check('rocket', 'migrasi 032 jalan di atas 031', true)
let g = await greet(U.b2b)
check('rocket', 'profil lama dengan edisi rocket: sapaan roket dinyalakan', g.is_on === true && g.sel === 'rocket', JSON.stringify(g))

r = await as('authenticated', U5.member, `SELECT public.nfc_claim_serial($1) j`, [S(20)])
g = await greet(U5.member)
check('rocket', 'klaim kartu Rocket Series: sapaan roket langsung nyala', r.rows[0]?.j?.success && g.is_on === true && g.sel === 'rocket' && JSON.stringify(g.e).includes('rocket'), JSON.stringify({ r, g }))
check('rocket', 'peserta tetap ditandai event', await ev(U5.member) === EV_B)

r = await as('authenticated', U.other, `SELECT public.nfc_claim_serial($1) j`, [S(21)])
g = await greet(U.other)
check('rocket', 'sapaan spesial lain yang sudah aktif tidak diganti', r.rows[0]?.j?.success && g.is_on === true && g.sel === 'aruna' && JSON.stringify(g.e).includes('rocket'), JSON.stringify(g))

r = await as('authenticated', U.fresh, `UPDATE public.profiles SET enable_special_greeting_anim = false WHERE user_id = $1`, [U5.member])
g = await greet(U5.member)
check('rocket', 'tidak membuka akses: pengguna lain tidak bisa mengubah sapaan peserta', g.is_on === true)

await c.query(RB032)
r = await as('authenticated', U5.coadmin, `SELECT public.nfc_claim_serial($1) j`, [S(22)])
g = await greet(U5.coadmin)
check('rocket', 'rollback: klaim kembali ke perilaku 031 (sapaan tidak dinyalakan)', r.rows[0]?.j?.success && g.is_on !== true && await ev(U5.coadmin) === EV_B, JSON.stringify({ r, g }))
await c.query(M032)
check('rocket', 'migrasi 032 bisa diterapkan lagi', (await greet(U5.coadmin)).sel === 'rocket')

// ---------- 033: Asta otomatis nyala ----------
const UA = { owner: 'a0000000-0000-0000-0000-000000000021', styled: 'a0000000-0000-0000-0000-000000000022', old: 'a0000000-0000-0000-0000-000000000023', late: 'a0000000-0000-0000-0000-000000000024' }
await q(`INSERT INTO auth.users (id, email, email_confirmed_at, created_at, raw_user_meta_data) VALUES
  ($1, 'asta1@example.test', now(), now(), '{}'), ($2, 'asta2@example.test', now(), now(), '{}'),
  ($3, 'asta3@example.test', now(), now(), '{}'), ($4, 'asta4@example.test', now(), now(), '{}')`, [UA.owner, UA.styled, UA.old, UA.late])
await q(`INSERT INTO public.serial_numbers (serial_uuid, product_id, special_edition, special_editions) VALUES
  ($1, 'd0000000-0000-0000-0000-000000000001', 'asta', '["asta"]'), ($2, 'd0000000-0000-0000-0000-000000000001', 'asta', '["asta"]'),
  ($3, 'd0000000-0000-0000-0000-000000000001', 'asta', '["asta"]')`, [S(30), S(31), S(32)])
// Sebelum 033: profil lama sudah punya edisi asta, kartu Classic, sapaan mati.
await q(`INSERT INTO public.profiles (user_id, slug, display_name, email, special_editions, theme) VALUES ($1, 'asta-lama', 'Asta Lama', 'asta3@example.test', '["asta"]', '{"welcome_word": "halo"}')`, [UA.old])
// Pemilik yang sudah memilih tema sendiri (Dial).
await q(`INSERT INTO public.profiles (user_id, slug, display_name, email, tier, theme) VALUES ($1, 'asta-gaya', 'Asta Gaya', 'asta2@example.test', 'PREMIUM', '{"template_id": "dial", "theme_mode": "dark"}')`, [UA.styled])
const asta = async (uid) => (await q(`SELECT enable_special_greeting_anim is_on, selected_special_greeting_anim sel, unlocked_templates t, theme FROM public.profiles WHERE user_id = $1`, [uid]))[0]
await c.query(M033)
check('asta', 'migrasi 033 jalan di atas 032', true)
let a = await asta(UA.old)
check('asta', 'profil lama edisi asta: tema dibuka, sapaan nyala, kartu Classic jadi Asta', a.t.includes('asta') && a.is_on === true && a.sel === 'asta' && a.theme.template_id === 'asta' && a.theme.primary === '#EE8A2E', JSON.stringify(a))
check('asta', 'isi tema lain tetap ada (kata sapaan)', a.theme.welcome_word === 'halo', JSON.stringify(a.theme))

r = await as('authenticated', UA.owner, `SELECT public.nfc_claim_serial($1) j`, [S(30)])
a = await asta(UA.owner)
check('asta', 'klaim jam Asta baru: tema dibuka + dipasang, sapaan jarum Asta nyala', r.rows[0]?.j?.success && a.t.includes('asta') && a.is_on === true && a.sel === 'asta' && a.theme?.template_id === 'asta' && a.theme?.theme_mode === 'light', JSON.stringify({ r, a }))

r = await as('authenticated', UA.styled, `SELECT public.nfc_claim_serial($1) j`, [S(31)])
a = await asta(UA.styled)
check('asta', 'tema pilihan sendiri (Dial) tidak ditimpa, tapi tema Asta tetap dibuka', r.rows[0]?.j?.success && a.theme.template_id === 'dial' && a.theme.theme_mode === 'dark' && a.t.includes('asta') && a.sel === 'asta', JSON.stringify(a))

r = await as('authenticated', UA.owner, `UPDATE public.profiles SET unlocked_templates = '{}' WHERE user_id = $1`, [UA.owner])
check('asta', 'pemilik tidak bisa mencabut/menambah tema terbuka sendiri', (await asta(UA.owner)).t.includes('asta'), r.error)

r = await as('authenticated', UA.owner, `SELECT public.nfc_claim_serial($1) j`, [S(30)])
a = await asta(UA.owner)
check('asta', 'klaim ulang jam yang sama tidak menggandakan tema terbuka', a.t.filter((x) => x === 'asta').length === 1, JSON.stringify(a.t))

await c.query(RB033)
r = await as('authenticated', UA.late, `SELECT public.nfc_claim_serial($1) j`, [S(32)])
a = await asta(UA.late)
check('asta', 'rollback: klaim kembali ke perilaku 032 (tema & sapaan Asta tidak dinyalakan)', r.rows[0]?.j?.success && !(a.t || []).includes('asta') && a.is_on !== true, JSON.stringify({ r, a }))
await c.query(M033)
a = await asta(UA.late)
check('asta', 'migrasi 033 bisa diterapkan lagi (backfill menangkap klaim saat rollback)', a.t.includes('asta') && a.sel === 'asta' && a.theme?.template_id === 'asta', JSON.stringify(a))

await c.end(); await db.stop()
fs.rmSync(dataDir, { recursive: true, force: true })
const failed = results.filter((x) => !x.ok)
for (const x of results) console.log(`${x.ok ? 'PASS' : 'FAIL'} [${x.phase}] ${x.name}${x.note && !x.ok ? ' — ' + x.note : ''}`)
console.log(`\n${results.length - failed.length}/${results.length} lulus`)
process.exit(failed.length ? 1 : 0)
