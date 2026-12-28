// Builds the Live Kora data layer from football-data.org (free tier).
//   FOOTBALL_DATA_TOKEN=... node scripts/fd-build.mjs               # full: teams, crests, tables, scorers, matches
//   FOOTBALL_DATA_TOKEN=... node scripts/fd-build.mjs --matches-only # scores only (1 API call)
//   add --no-crests to skip crest downloads
// Writes data/fd.json (teams + tables + scorers) and data/fd-matches.json (fixtures/scores).

import fs from 'node:fs';
import path from 'node:path';

const TOKEN = process.env.FOOTBALL_DATA_TOKEN;
if (!TOKEN) {
  console.error('FOOTBALL_DATA_TOKEN missing');
  process.exit(1);
}
const ROOT = process.cwd();
const API = 'https://api.football-data.org/v4';
const MIN_GAP_MS = 6600; // free tier: 10 requests / minute
const MATCHES_ONLY = process.argv.includes('--matches-only');
const CRESTS_ONLY = process.argv.includes('--crests-only');
const WANT_CRESTS = !process.argv.includes('--no-crests') && !MATCHES_ONLY;
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const WITH_MATCHES = process.argv.includes('--with-matches');

const LEAGUES = [
  ['PL', 'england-premier-league'],
  ['PD', 'spain-la-liga'],
  ['BL1', 'germany-bundesliga'],
  ['SA', 'italy-serie-a'],
  ['FL1', 'france-ligue-1'],
  ['ELC', 'england-championship'],
  ['DED', 'netherlands-eredivisie'],
  ['PPL', 'portugal-primeira-liga'],
];

let lastCall = 0;
async function api(p, tries = 3) {
  for (let attempt = 1; attempt <= tries; attempt++) {
    const wait = MIN_GAP_MS - (Date.now() - lastCall);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall = Date.now();
    try {
      const res = await fetch(API + p, {
        headers: { 'X-Auth-Token': TOKEN },
        signal: AbortSignal.timeout(25000),
      });
      const left = res.headers.get('x-requests-available-minute');
      if (res.status === 429) {
        process.stderr.write(`429 on ${p}, waiting 20s\n`);
        await new Promise((r) => setTimeout(r, 20000));
        continue;
      }
      if (!res.ok) throw new Error(`${p} -> ${res.status} (left/min ${left}) ${await res.text()}`);
      process.stderr.write(`ok ${p} (left/min ${left})\n`);
      return res.json();
    } catch (e) {
      process.stderr.write(`retry ${attempt} ${p}: ${e.message}\n`);
      if (attempt === tries) throw e;
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
}

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/\b(fc|afc|cf|sc|ac|ss|as|us|cd|sv|vfb|vfl|tsg|fsv|bsc|club|calcio|de|futebol|clube)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function siteTeams(dir) {
  const file = path.join(ROOT, 'league', dir, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const out = new Map();
  const re = /<tr[^>]*data-team="([^"]+)"[\s\S]{0,500}?href="\/livekora\/team\/([^/"]+)\//g;
  let m;
  while ((m = re.exec(html))) {
    if (!out.has(m[2])) out.set(m[2], { name: m[1] });
  }
  return out;
}

function matchTeams(site, teams) {
  const pairs = [];
  for (const [slug, info] of site) {
    for (const t of teams) {
      let score = 0;
      const a = norm(info.name);
      const s = norm(t.shortName);
      const n = norm(t.name);
      if (a && (a === s || a === n)) score = 100;
      else if (norm(slug) === s || norm(slug) === n) score = 95;
      else {
        const at = new Set(a.split(' ').filter(Boolean));
        const bt = new Set(s.split(' ').filter(Boolean));
        let common = 0;
        at.forEach((w) => bt.has(w) && common++);
        if (common && at.size && bt.size) score = 40 * (common / Math.max(at.size, bt.size));
      }
      if (score > 0) pairs.push({ slug, id: t.id, score, api: t });
    }
  }
  pairs.sort((x, y) => y.score - x.score);
  const usedSlug = new Set();
  const usedId = new Set();
  const map = new Map();
  for (const p of pairs) {
    if (usedSlug.has(p.slug) || usedId.has(p.id)) continue;
    usedSlug.add(p.slug);
    usedId.add(p.id);
    map.set(p.slug, p);
  }
  return map;
}

// site slug -> API team name, for the clubs the fuzzy matcher misses
const MANUAL = {
  'ath-madrid': 'Club Atlético de Madrid',
  'ath-bilbao': 'Athletic Club',
  'espanol': 'RCD Espanyol de Barcelona',
  'la-coruna': 'RC Deportivo La Coruña',
  'hamburg': 'Hamburger SV',
  'paris-sg': 'Paris Saint-Germain FC',
  'rennes': 'Stade Rennais FC 1901',
  'wolves': 'Wolverhampton Wanderers FC',
  'nijmegen': 'NEC',
  'sp-lisbon': 'Sporting Clube de Portugal',
  'guimaraes': 'Vitória SC',
  'estrela': 'CF Estrela da Amadora',
  'nottm-forest': 'Nottingham Forest FC',
  'man-united': 'Manchester United FC',
  'man-city': 'Manchester City FC',
  'newcastle': 'Newcastle United FC',
  'tottenham': 'Tottenham Hotspur FC',
  'brighton': 'Brighton & Hove Albion FC',
  'hull': 'Hull City AFC',
  'leeds': 'Leeds United FC',
  'ipswich': 'Ipswich Town FC',
  'coventry': 'Coventry City FC',
};

function iso(d) {
  return d.toISOString().slice(0, 10);
}

async function buildMatches(slugs) {
  const today = new Date();
  const from = new Date(today.getTime() - 4 * 864e5);
  const to = new Date(today.getTime() + 4 * 864e5); // free tier caps a range at 10 days
  const md = await api(`/matches?dateFrom=${iso(from)}&dateTo=${iso(to)}`);
  const out = { updated: new Date().toISOString(), source: 'football-data.org', matches: {} };
  for (const m of md.matches || []) {
    const hs = slugs.get(m.homeTeam.id);
    const as = slugs.get(m.awayTeam.id);
    if (!hs || !as) continue;
    const key = `${hs}-${as}-${m.utcDate.slice(0, 10)}`;
    out.matches[key] = {
      id: m.id,
      status: m.status,
      minute: m.minute || null,
      utcDate: m.utcDate,
      comp: m.competition.code,
      home: m.score.fullTime.home,
      away: m.score.fullTime.away,
      ht: m.score.halfTime.home === null ? null : [m.score.halfTime.home, m.score.halfTime.away],
      ref: (m.referees && m.referees[0] && m.referees[0].name) || null,
      refNat: (m.referees && m.referees[0] && m.referees[0].nationality) || null,
      md: m.matchday || null,
      stage: m.stage || null,
    };
  }
  return out;
}

const dataDir = path.join(ROOT, 'data');
fs.mkdirSync(dataDir, { recursive: true });

// the API id -> site slug map lives in data/fd.json; needed by --matches-only runs too
const fdPath = path.join(dataDir, 'fd.json');
const prev = fs.existsSync(fdPath) ? JSON.parse(fs.readFileSync(fdPath, 'utf8')) : null;

if (MATCHES_ONLY) {
  const slugs = new Map();
  if (prev) for (const [slug, t] of Object.entries(prev.teams)) slugs.set(t.id, slug);
  if (!slugs.size) {
    console.error('no team map yet; run a full build first');
    process.exit(1);
  }
  const m = await buildMatches(slugs);
  fs.writeFileSync(path.join(dataDir, 'fd-matches.json'), JSON.stringify(m));
  process.stderr.write(`matches: ${Object.keys(m.matches).length}\n`);
  process.exit(0);
}

const out = prev && prev.teams
  ? { ...prev, updated: new Date().toISOString(), teams: { ...prev.teams }, names: { ...prev.names }, leagues: { ...prev.leagues } }
  : { updated: new Date().toISOString(), source: 'football-data.org (free tier)', teams: {}, names: {}, leagues: {} };
const apiIdToSlug = new Map(Object.entries(out.teams).map(([slug, t]) => [t.id, slug]));

for (const [code, dir] of (CRESTS_ONLY ? [] : LEAGUES)) {
  if (ONLY.length && !ONLY.includes(code)) continue;
  const site = siteTeams(dir);
  const t = await api(`/competitions/${code}/teams`);
  const map = matchTeams(site, t.teams || []);

  const byName = new Map((t.teams || []).map((x) => [x.name.toLowerCase(), x]));
  for (const slug of site.keys()) {
    if (map.has(slug)) continue;
    const want = MANUAL[slug];
    const hit = want ? byName.get(want.toLowerCase()) : null;
    if (hit && ![...map.values()].some((p) => p.id === hit.id)) {
      map.set(slug, { slug, id: hit.id, score: 100, api: hit });
    }
  }

  const missing = [...site.keys()].filter((s) => !map.has(s));
  const extra = (t.teams || []).filter((x) => ![...map.values()].some((p) => p.id === x.id));
  if (missing.length || extra.length) {
    process.stderr.write(`!! ${code} unmatched site=[${missing.join(', ')}] api=[${extra.map((x) => x.name).join(', ')}]\n`);
  }

  for (const [slug, p] of map) {
    apiIdToSlug.set(p.id, slug);
    out.teams[slug] = { id: p.id, crest: `assets/crests/${slug}.png`, apiName: p.api.name, short: p.api.shortName };
    out.names[norm(site.get(slug).name)] = slug;
    out.names[norm(p.api.shortName)] = slug;
    out.names[norm(p.api.name)] = slug;
  }

  const st = await api(`/competitions/${code}/standings`);
  const table = (st.standings && st.standings[0] && st.standings[0].table) || [];
  out.leagues[dir] = {
    code,
    standings: table.map((r) => ({
      slug: apiIdToSlug.get(r.team.id) || null,
      team: r.team.shortName || r.team.name,
      pos: r.position, p: r.playedGames, w: r.won, d: r.draw, l: r.lost,
      gf: r.goalsFor, ga: r.goalsAgainst, pts: r.points, form: r.form || '',
    })),
    scorers: [],
  };

  const sc = await api(`/competitions/${code}/scorers?limit=10`);
  out.leagues[dir].scorers = (sc.scorers || []).map((s) => ({
    player: s.player.name,
    slug: apiIdToSlug.get(s.team.id) || null,
    team: s.team.shortName || s.team.name,
    goals: s.goals, assists: s.assists, penalties: s.penalties,
  }));
}

if (!CRESTS_ONLY) fs.writeFileSync(fdPath, JSON.stringify(out));
let m = { matches: {} };
if (!CRESTS_ONLY && (WITH_MATCHES || !ONLY.length)) {
  m = await buildMatches(apiIdToSlug);
  fs.writeFileSync(path.join(dataDir, 'fd-matches.json'), JSON.stringify(m));
}

process.stderr.write(`\nteams mapped: ${Object.keys(out.teams).length}, matches: ${Object.keys(m.matches).length}\n`);

if (WANT_CRESTS) {
  const crestDir = path.join(ROOT, 'assets/crests');
  fs.mkdirSync(crestDir, { recursive: true });
  let i = 0;
  for (const [slug, info] of Object.entries(out.teams)) {
    const dest = path.join(crestDir, `${slug}.png`);
    try {
      if (fs.existsSync(dest) && fs.statSync(dest).size > 500) { i++; continue; }
      const r = await fetch(`https://crests.football-data.org/${info.id}.png`, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(String(r.status));
      fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
      i++;
    } catch (e) {
      process.stderr.write(`crest fail ${slug}: ${e.message}\n`);
    }
  }
  process.stderr.write(`crests: ${i}\n`);
}
