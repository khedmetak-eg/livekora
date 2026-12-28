// Pulls lineups for our published fixtures from the football data API and writes
// data/lineups.json, the file the match pages and the app read. One request per
// league per run, plus one per fixture that is inside the lineup window.
//
//   PITCHAPI_KEY=... node scripts/lineups-build.mjs [--dry]
//
// Window: a lineup is worth fetching from 48 hours before kickoff. Nothing is
// written for a fixture outside it, so the file never carries a stale sheet.
// The API's own confirmed flag and lineup_type are stored exactly as they arrive:
// the renderer decides what to show, this script only records.

import fs from 'node:fs';
import path from 'node:path';

const KEY = process.env.PITCHAPI_KEY;
if (!KEY) {
  console.error('PITCHAPI_KEY missing');
  process.exit(1);
}
const API = 'https://api.pitchapi.dev/v1';
const DRY = process.argv.includes('--dry');
const ROOT = process.cwd();
const DATA = path.join(ROOT, 'data');
const OUT = path.join(DATA, 'lineups.json');
const WINDOW_MS = 48 * 3600 * 1000;

// our competition code -> [league name as the API lists it, country code]
const LEAGUES = {
  PL: ['Premier League', 'ENG'],
  ELC: ['Championship', 'ENG'],
  PD: ['LaLiga', 'ESP'],
  SA: ['Serie A', 'ITA'],
  BL1: ['Bundesliga', 'GER'],
  FL1: ['Ligue 1', 'FRA'],
  DED: ['Eredivisie', 'NED'],
  PPL: ['Liga Portugal', 'POR'],
};

async function api(p) {
  const res = await fetch(API + p, { headers: { 'X-API-KEY': KEY }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${p} -> ${res.status}`);
  return res.json();
}

const norm = (s) => String(s || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/\b(fc|cf|sc|ac|cd|ud|sv|vfb|vfl|tsg|as|ss|ssc|rc|rcd|club|de|futebol|football|calcio|atletico|athletic)\b/g, ' ')
  .replace(/[^a-z0-9 ]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

function score(a, b) {
  const A = norm(a).split(' ').filter(Boolean);
  const B = norm(b).split(' ').filter(Boolean);
  if (!A.length || !B.length) return 0;
  let hit = 0;
  for (const w of A) if (B.includes(w) || B.some((x) => x.startsWith(w) || w.startsWith(x))) hit++;
  return hit / Math.max(A.length, B.length);
}

// The kill switch: when the flag is off, this script stops refreshing the file at
// all, so the data drains out of the next publish instead of being served again.
const SB = 'https://kcflbapeptqeqfbpttcd.supabase.co';
const SB_KEY = 'sb_publishable_BMoO80qwoOzTt18sOSxB3w_zaXuZ_yX';
try {
  const r = await fetch(`${SB}/rest/v1/settings?select=lineups_enabled&id=eq.site`, { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY } });
  const rows = await r.json();
  if (rows && rows[0] && rows[0].lineups_enabled === false) {
    console.log('lineups switch is off: nothing fetched, file left alone');
    process.exit(0);
  }
} catch (e) { console.error('switch check failed, continuing:', e.message); }

const fd = JSON.parse(fs.readFileSync(path.join(DATA, 'fd-matches.json'), 'utf8')).matches || {};
const teams = JSON.parse(fs.readFileSync(path.join(DATA, 'fd.json'), 'utf8')).teams || {};
const now = Date.now();
const upcoming = [];
for (const [slug, m] of Object.entries(fd)) {
  const t = Date.parse(m.utcDate || '');
  if (!t || t < now - 3 * 3600 * 1000) continue; // keep a little after kickoff: the sheet stays useful
  if (t - now > WINDOW_MS) continue;             // too early: no lineup exists worth fetching
  const bits = slug.replace(/-\d{4}-\d{2}-\d{2}$/, '').split('-');
  let home = null, away = null;
  for (let i = 1; i < bits.length; i++) {
    const h = bits.slice(0, i).join('-'), a = bits.slice(i).join('-');
    if (teams[h] && teams[a]) { home = h; away = a; break; }
  }
  if (!home) continue;
  upcoming.push({ slug, m, home, away, t });
}

const leagues = (await api('/leagues')).data.leagues;
const leagueId = {};
for (const [code, [name, country]] of Object.entries(LEAGUES)) {
  const hit = leagues.find((l) => l.name === name && l.country_code === country);
  if (hit) leagueId[code] = hit.id;
  else report0.push(`${code}: league ${name}/${country} not found`);
}

const byLeague = {};
const report0 = [];
for (const f of upcoming) (byLeague[f.m.comp] = byLeague[f.m.comp] || []).push(f);

// Their schedule publishes a fixture on the day it is played: the season list for a
// league stops at the last played match, and the day feed is empty until then. So the
// day feed is the primary source and the league list is the fallback.
const dayCache = {};
async function dayMatches(day) {
  if (dayCache[day]) return dayCache[day];
  try { dayCache[day] = ((await api(`/date/${day}`)).data || {}).matches || []; }
  catch (e) { report0.push(`${day}: day feed ${e.message}`); dayCache[day] = []; }
  return dayCache[day];
}

// Player portraits: the lineup payload carries ids only, so the image comes from the
// player endpoint and is cached by id across runs. A player fetched once is reused for
// every later match, so a normal run costs a handful of calls. No image, no field.
// Portraits are mirrored into the site instead of hot-linked: the CDN sends no
// Access-Control-Allow-Origin, so a cross-origin <img> cannot be painted by the
// web build and every face falls back to a number disc. Files live in
// assets/players/<player id>.webp and the lineup file carries the site URL.
const SITE_ORIGIN = process.env.SITE_ORIGIN || 'https://khedmetak-eg.github.io/livekora';
const PORTRAIT_DIR = path.join(ROOT, 'assets/players');
const PORTRAIT_MAX = 800;        // hard cap, whatever the ages say
const PORTRAIT_KEEP_DAYS = 30;   // a face nobody has needed for this long can go
const seenPlayers = new Set();

async function mirrorPortrait(id, cdnUrl) {
  if (!id || !cdnUrl) return null;
  const file = path.join(PORTRAIT_DIR, `${id}.webp`);
  const url = `${SITE_ORIGIN}/assets/players/${id}.webp`;
  if (!fs.existsSync(file)) {
    try {
      const res = await fetch(cdnUrl, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`cdn ${res.status}`);
      const type = res.headers.get('content-type') || '';
      if (!type.startsWith('image/')) throw new Error(`not an image (${type})`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 512) throw new Error(`too small (${buf.length} bytes)`);
      fs.mkdirSync(PORTRAIT_DIR, { recursive: true });
      fs.writeFileSync(file, buf);
    } catch (e) {
      console.error(`portrait ${id}: ${e.message}`);
      return fs.existsSync(file) ? url : null;
    }
  }
  return url;
}

function prunePortraits() {
  let files = [];
  try { files = fs.readdirSync(PORTRAIT_DIR); } catch (e) { return; }
  const cutoff = Date.now() - PORTRAIT_KEEP_DAYS * 86400000;
  const kept = [];
  let removed = 0;
  for (const f of files) {
    if (!f.endsWith('.webp')) continue;
    const id = f.slice(0, -5);
    const full = path.join(PORTRAIT_DIR, f);
    let lastSeen = 0;
    try { lastSeen = fs.statSync(full).mtimeMs; } catch (e) { continue; }
    const stamp = Date.parse((playerCache[id] && playerCache[id].seen) || '');
    if (stamp) lastSeen = Math.max(lastSeen, stamp);
    if (!seenPlayers.has(id) && lastSeen < cutoff) { fs.rmSync(full, { force: true }); removed++; continue; }
    kept.push({ full, lastSeen });
  }
  if (kept.length > PORTRAIT_MAX) {
    kept.sort((a, b) => a.lastSeen - b.lastSeen);
    for (const k of kept.slice(0, kept.length - PORTRAIT_MAX)) { fs.rmSync(k.full, { force: true }); removed++; }
  }
  if (removed) console.log('pruned portraits:', removed);
}

const CACHE_FILE = path.join(DATA, 'lineup-players.json');
let playerCache = {};
try { playerCache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')).players || {}; } catch (e) { playerCache = {}; }
let newPlayerCalls = 0;
async function portrait(id) {
  if (!id) return null;
  if (Object.prototype.hasOwnProperty.call(playerCache, id)) return playerCache[id].image_url || null;
  try {
    const d = (await api(`/players/${id}`)).data || {};
    newPlayerCalls++;
    playerCache[id] = { name: d.name || null, image_url: d.image_url || null };
    return playerCache[id].image_url || null;
  } catch (e) {
    playerCache[id] = { name: null, image_url: null };
    return null;
  }
}

const out = { updated: new Date().toISOString(), matches: {} };
const report = [];
for (const [code, fixtures] of Object.entries(byLeague)) {
  const id = leagueId[code];
  if (!id) { report.push(`${code}: no league id`); continue; }
  let season;
  try { season = (await api(`/leagues/${id}/matches`)).data.matches || []; }
  catch (e) { report.push(`${code}: league fetch ${e.message}`); continue; }
  for (const f of fixtures) {
    const hs = teams[f.home].short || teams[f.home].apiName || f.home;
    const as = teams[f.away].short || teams[f.away].apiName || f.away;
    const day = f.m.utcDate.slice(0, 10);
    let best = null, bestScore = 0;
    const pool = (await dayMatches(day)).concat(season);
    for (const s of pool) {
      if ((s.date || '').slice(0, 10) !== day) continue;
      const sc = Math.min(score(hs, s.home_team?.name), score(as, s.away_team?.name));
      if (sc > bestScore) { bestScore = sc; best = s; }
    }
    if (!best || bestScore < 0.5) { report.push(`${f.slug}: no match id (best ${bestScore.toFixed(2)})`); continue; }
    let lu;
    try { lu = (await api(`/matches/${best.id}/lineups`)).data; }
    catch (e) { report.push(`${f.slug}: lineups ${e.message}`); continue; }
    const side = (s) => {
      if (!s || !Array.isArray(s.starters) || !s.starters.length) return null;
      return {
        formation: s.formation || null,
        confirmed: s.confirmed === true,
        lineup_type: s.lineup_type || null,
        coach: (s.coach && s.coach.name) || null,
        // Coordinates are kept so a pitch can be drawn without guessing: x runs 0 (own goal)
        // to 1 (opponent goal), y runs 0..1 across the pitch. position is the formation slot
        // for a starter and the role category for a substitute (0 keeper, 1 def, 2 mid, 3 att).
        starters: s.starters.map((p) => ({
          id: p.player_id || null,
          name: p.name,
          shirt: p.shirt_number || null,
          position: p.position_id,
          captain: !!p.is_captain,
          x: typeof p.pitch_x === 'number' ? Math.round(p.pitch_x * 1000) / 1000 : null,
          y: typeof p.pitch_y === 'number' ? Math.round(p.pitch_y * 1000) / 1000 : null,
        })),
        subs: (s.subs || []).map((p) => ({
          id: p.player_id || null,
          name: p.name,
          shirt: p.shirt_number || null,
          position: p.position_id,
          captain: !!p.is_captain,
        })),
      };
    };
    const home = side(lu.home), away = side(lu.away);
    if (!home && !away) { report.push(`${f.slug}: empty sheet`); continue; }
    for (const sd of [home, away]) {
      if (!sd) continue;
      for (const pl of (sd.starters || []).concat(sd.subs || [])) {
        const img = await portrait(pl.id);
        if (!img) continue;
        if (pl.id) {
          seenPlayers.add(pl.id);
          if (playerCache[pl.id]) playerCache[pl.id].seen = out.updated;
        }
        const site = await mirrorPortrait(pl.id, img);
        if (site) pl.image_url = site;
      }
    }
    out.matches[f.slug] = { match_id: best.id, kickoff: f.m.utcDate, home, away };
    report.push(`${f.slug}: ok (${bestScore.toFixed(2)}) home ${home ? (home.confirmed ? 'confirmed' : home.lineup_type || 'unconfirmed') : '-'} away ${away ? (away.confirmed ? 'confirmed' : away.lineup_type || 'unconfirmed') : '-'}`);
  }
}

console.log(report0.concat(report).join('\n'));
console.log(`fixtures in window: ${upcoming.length}, written: ${Object.keys(out.matches).length}`);
if (!DRY) {
  prunePortraits();
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  fs.writeFileSync(CACHE_FILE, JSON.stringify({ updated: out.updated, players: playerCache }, null, 1));
  console.log('wrote', OUT, '| new player calls:', newPlayerCalls);
}
