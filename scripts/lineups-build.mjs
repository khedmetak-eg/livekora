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

// A played match keeps its lineup. The fetch window only decides what is worth
// fetching; once a sheet is in the file it stays until the match itself ages out.
// The horizon matches the match pages: build.mjs publishes a page for results in the
// last 14 days, so a lineup lives exactly as long as the page that shows it.
const RETENTION_DAYS = 14;
const RETENTION_MS = RETENTION_DAYS * 86400000;
const BACKFILL_MS = 72 * 3600 * 1000;   // one-off catch-up for matches played before this rule
let prevLineups = {};
try { prevLineups = JSON.parse(fs.readFileSync(OUT, 'utf8')).matches || {}; } catch (e) { prevLineups = {}; }

const upcoming = [];
for (const [slug, m] of Object.entries(fd)) {
  const t = Date.parse(m.utcDate || '');
  if (!t) continue;
  if (t - now > WINDOW_MS) continue;                            // too early: no lineup exists worth fetching
  if (t < now - BACKFILL_MS) continue;                          // too old to fetch at all
  if (t < now - 3 * 3600 * 1000 && prevLineups[slug]) continue; // played, and its sheet is already kept
  const bits = slug.replace(/-\d{4}-\d{2}-\d{2}$/, '').split('-');
  let home = null, away = null;
  for (let i = 1; i < bits.length; i++) {
    const h = bits.slice(0, i).join('-'), a = bits.slice(i).join('-');
    if (teams[h] && teams[a]) { home = h; away = a; break; }
  }
  if (!home) continue;
  upcoming.push({ slug, m, home, away, t });
}

// Backfill is bounded per run so one rebuild never turns into a hundred calls: the
// newest played matches go first, and the next run picks up where this one stopped.
const BACKFILL_PER_RUN = 12;
const preMatch = upcoming.filter((f) => f.t >= now - 3 * 3600 * 1000);
const backfill = upcoming.filter((f) => f.t < now - 3 * 3600 * 1000).sort((a, b) => b.t - a.t).slice(0, BACKFILL_PER_RUN);
upcoming.length = 0;
upcoming.push(...preMatch, ...backfill);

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
const PORTRAIT_MAX = 4000;       // hard cap, whatever the ages say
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

// Carry over the sheets already fetched for matches inside the retention horizon, and
// drop the ones whose match has aged out. Without this a lineup vanished the moment the
// fixture left the look-ahead window, which is exactly when a reader opens the match.
// Portraits are not re-stamped here: their age is what decides what the cache can keep.
let carried = 0, agedOut = 0;
for (const [slug, entry] of Object.entries(prevLineups)) {
  if (out.matches[slug]) continue;
  const t = Date.parse((entry && entry.kickoff) || '');
  if (!t || now - t > RETENTION_MS) { agedOut++; continue; }
  out.matches[slug] = entry;
  carried++;
}

console.log(report0.concat(report).join('\n'));
console.log(`fixtures in window: ${upcoming.length}, written: ${Object.keys(out.matches).length} (carried ${carried}, aged out ${agedOut}, retention ${RETENTION_DAYS}d)`);

// ---------------------------------------------------------------- match events
// Goals, cards and substitutions for matches that are finished or being played.
// The shape is deliberately blunt, because the app draws it without judging:
//   * type is one of goal, penalty, own_goal, yellow, red, substitution, so a plain
//     goal, a penalty and an own goal are three different markers;
//   * minute and minute_added are separate fields, and display_minute is the ready
//     string ("45+2"), so nothing has to be recomputed to print it;
//   * a substitution is one record per change, carrying off and on, and every change
//     the source stamps with the same minute shares a batch_id and shared_minute, so
//     five changes at 62 print as one group rather than five separate minutes;
//   * a red card is a red card: the payload does not say straight red or second
//     yellow, so neither does this file;
//   * assists are absent on purpose. The API has no per-goal assist, only per-player
//     totals on another endpoint, and those are not carried here.
// A finished match never changes, so an entry already in the file is reused instead
// of being fetched again: a normal run costs a call or two, not one per fixture.
const EVENTS_OUT = path.join(DATA, 'match-events.json');
const EVENTS_WINDOW_MS = 72 * 3600 * 1000;

function slugSides(slug) {
  const bits = slug.replace(/-\d{4}-\d{2}-\d{2}$/, '').split('-');
  for (let i = 1; i < bits.length; i++) {
    const h = bits.slice(0, i).join('-'), a = bits.slice(i).join('-');
    if (teams[h] && teams[a]) return { home: h, away: a };
  }
  return null;
}

let prevEvents = {};
try { prevEvents = JSON.parse(fs.readFileSync(EVENTS_OUT, 'utf8')).matches || {}; } catch (e) { prevEvents = {}; }

const eventsOut = { updated: new Date().toISOString(), window_hours: 72, matches: {} };
const eventsReport = [];
const recent = [];
for (const [slug, m] of Object.entries(fd)) {
  const t = Date.parse(m.utcDate || '');
  if (!t) continue;
  if (t < now - EVENTS_WINDOW_MS) continue;   // older than the window: let it drain
  if (t > now + 3 * 3600 * 1000) continue;    // not kicked off yet
  const sides = slugSides(slug);
  if (!sides) continue;
  recent.push({ slug, m, ...sides, t });
}

const minuteText = (e) => (e.minute_added ? `${e.minute}+${e.minute_added}` : String(e.minute));

async function person(p) {
  if (!p || !p.id) return null;
  const out = { id: p.id, name: p.name || null };
  if (playerCache[p.id]) playerCache[p.id].seen = eventsOut.updated;
  const cdn = p.image_url || (playerCache[p.id] && playerCache[p.id].image_url) || null;
  if (cdn) {
    const site = await mirrorPortrait(p.id, cdn);
    if (site) out.image_url = site;
  }
  return out;
}

// One marker per thing that happened, with own goals and penalties split out of goal.
function eventType(e) {
  if (e.event_type === 'goal') {
    if (e.is_own_goal === true) return 'own_goal';
    if (e.is_penalty === true) return 'penalty';
    return 'goal';
  }
  if (e.event_type === 'yellowcard') return 'yellow';
  if (e.event_type === 'redcard') return 'red';
  return e.event_type;
}

for (const f of recent) {
  const cached = prevEvents[f.slug];
  if (cached && cached.status === 'finished' && cached.match_id && Array.isArray(cached.events)) {
    eventsOut.matches[f.slug] = cached;   // a finished match is settled
    continue;
  }
  const day = f.m.utcDate.slice(0, 10);
  const hs = teams[f.home].short || teams[f.home].apiName || f.home;
  const as = teams[f.away].short || teams[f.away].apiName || f.away;
  let best = null, bestScore = 0;
  try {
    const season = (await api(`/leagues/${leagueId[f.m.comp]}/matches`)).data.matches || [];
    const pool = (await dayMatches(day)).concat(season);
    for (const s of pool) {
      if ((s.date || '').slice(0, 10) !== day) continue;
      const sc = Math.min(score(hs, s.home_team?.name), score(as, s.away_team?.name));
      if (sc > bestScore) { bestScore = sc; best = s; }
    }
  } catch (e) { eventsReport.push(`${f.slug}: lookup ${e.message}`); continue; }
  if (!best || bestScore < 0.5) { eventsReport.push(`${f.slug}: no match id`); continue; }

  let det, ev;
  try {
    det = (await api(`/matches/${best.id}`)).data || {};
    const status = String(det.status || '').toLowerCase();
    if (status === 'scheduled' || status === 'postponed' || status === 'cancelled' || status === 'abandoned') {
      eventsReport.push(`${f.slug}: ${status}, no events`); continue;
    }
    ev = ((await api(`/matches/${best.id}/events`)).data || {}).events || [];
  } catch (e) { eventsReport.push(`${f.slug}: events ${e.message}`); continue; }

  const homeId = det.home_team && det.home_team.id;
  const awayId = det.away_team && det.away_team.id;
  const sideOf = (teamId) => (teamId && teamId === homeId ? 'home' : teamId && teamId === awayId ? 'away' : null);

  const subs = ev.filter((e) => e.event_type === 'substitution');
  // How many changes the source puts on each minute: a batch of two or more shares a
  // batch_id and is flagged, so the app prints one group instead of repeating a minute.
  const subMinuteCount = new Map();
  for (const s of subs) { const k = minuteText(s); subMinuteCount.set(k, (subMinuteCount.get(k) || 0) + 1); }

  const list = [];
  for (const e of ev) {
    const base = {
      type: eventType(e),
      side: sideOf(e.team_id),
      team_id: e.team_id || null,
      minute: e.minute,
      minute_added: e.minute_added || 0,
      display_minute: minuteText(e),
    };
    if (e.event_type === 'substitution') {
      const key = minuteText(e);
      const batchCount = subMinuteCount.get(key) || 1;
      list.push({
        ...base,
        batch_id: `${f.slug}-sub-${key}`,
        shared_minute: batchCount > 1,
        batch_count: batchCount,
        off: await person(e.player),
        on: await person(e.sub_in_player),
      });
    } else if (e.event_type === 'goal') {
      list.push({
        ...base,
        player: await person(e.player),
        score_home: typeof e.score_home === 'number' ? e.score_home : null,
        score_away: typeof e.score_away === 'number' ? e.score_away : null,
      });
    } else {
      list.push({ ...base, player: await person(e.player) });
    }
  }
  list.sort((a, b) => (a.minute + a.minute_added / 100) - (b.minute + b.minute_added / 100));

  const entry = {
    match_id: best.id,
    kickoff: f.m.utcDate,
    status: det.status || null,
    score: { home: det.score_home ?? null, away: det.score_away ?? null },
    teams: {
      home: { id: homeId || null, name: (det.home_team && det.home_team.name) || null },
      away: { id: awayId || null, name: (det.away_team && det.away_team.name) || null },
    },
    referee: det.referee || null,
    stadium: det.stadium || null,
    round_name: det.round_name || null,
    events: list,
  };
  eventsOut.matches[f.slug] = entry;
  const byType = {};
  for (const e of list) byType[e.type] = (byType[e.type] || 0) + 1;
  eventsReport.push(`${f.slug}: ${entry.status} ${entry.score.home}-${entry.score.away} | ${Object.entries(byType).map(([k, v]) => `${k} ${v}`).join(', ') || 'no events'}`);
}

let carriedEvents = 0, agedOutEvents = 0;
for (const [slug, entry] of Object.entries(prevEvents)) {
  if (eventsOut.matches[slug]) continue;
  if (!entry || entry.status !== 'finished') continue;   // an unfinished match is refetched, not frozen
  const t = Date.parse(entry.kickoff || '');
  if (!t || now - t > RETENTION_MS) { agedOutEvents++; continue; }
  eventsOut.matches[slug] = entry;
  carriedEvents++;
}

console.log('--- match events');
console.log(eventsReport.join('\n') || 'nothing in the window');
console.log(`events matches written: ${Object.keys(eventsOut.matches).length} (carried ${carriedEvents}, aged out ${agedOutEvents})`);

// Never publish a URL to a file the cache no longer holds: if the cap or the age rule
// took a face away, the field goes with it and the app falls back to the shirt number.
function stripMissingPortraits(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { for (const v of node) stripMissingPortraits(v); return; }
  if (typeof node.image_url === 'string') {
    const id = String(node.id || '').replace(/[^A-Za-z0-9_]/g, '');
    if (!id || !fs.existsSync(path.join(PORTRAIT_DIR, `${id}.webp`))) delete node.image_url;
  }
  for (const v of Object.values(node)) stripMissingPortraits(v);
}

if (!DRY) {
  prunePortraits();
  stripMissingPortraits(out);
  stripMissingPortraits(eventsOut);
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  fs.writeFileSync(EVENTS_OUT, JSON.stringify(eventsOut, null, 1));
  fs.writeFileSync(CACHE_FILE, JSON.stringify({ updated: out.updated, players: playerCache }, null, 1));
  console.log('wrote', OUT, 'and', EVENTS_OUT, '| new player calls:', newPlayerCalls);
}
