// Refresh every source file the build reads. Safe to run from cron/CI:
// writes only into data/csv and data/open.
import fs from 'node:fs';
import path from 'node:path';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const SEASON_DIR = '2627';
const DIVS = ['E0', 'E1', 'SP1', 'I1', 'D1', 'F1', 'P1', 'N1', 'T1'];
const OPEN = [['dfb', 'dfb'], ['bl2', 'bl2'], ['bl3', 'bl3'], ['BLSupercup', 'BLSupercup']];

fs.mkdirSync('data/csv', { recursive: true });
fs.mkdirSync('data/open', { recursive: true });

async function grab(url, dest, opts = {}) {
  const res = await fetch(url, {
    headers: { 'user-agent': UA, referer: 'https://www.football-data.co.uk/downloadm.php', ...(opts.headers || {}) },
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw new Error(`empty ${url}`);
  fs.writeFileSync(dest, buf);
  return buf.length;
}

const report = { csv: {}, open: {}, failed: [] };

for (const div of DIVS) {
  const dest = path.join('data/csv', div + '.csv');
  try {
    report.csv[div] = await grab(`https://www.football-data.co.uk/mmz4281/${SEASON_DIR}/${div}.csv`, dest);
  } catch (e) {
    // keep the previous file rather than shipping an empty season
    report.failed.push(`${div}: ${e.message}`);
  }
}

try {
  report.csv.fixtures = await grab('https://www.football-data.co.uk/fixtures.csv', 'data/csv/fixtures.csv');
} catch (e) {
  report.failed.push(`fixtures: ${e.message}`);
}

for (const [shortcut, name] of OPEN) {
  try {
    const body = await fetch(`https://api.openligadb.de/getmatchdata/${shortcut}/2026`, {
      signal: AbortSignal.timeout(45000),
    });
    if (!body.ok) throw new Error(String(body.status));
    const text = await body.text();
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed) || !parsed.length) throw new Error('empty');
    fs.writeFileSync(path.join('data/open', name + '.json'), text);
    report.open[name] = parsed.length;
  } catch (e) {
    report.failed.push(`${name}: ${e.message}`);
  }
}


// Scores land in Supabase minutes after full time, well before the season CSV catches up.
// Build-time snapshot only: the pages never call Supabase themselves.
const SB_URL = 'https://kcflbapeptqeqfbpttcd.supabase.co';
const SB_KEY = 'sb_publishable_BMoO80qwoOzTt18sOSxB3w_zaXuZ_yX';
try {
  const r = await fetch(`${SB_URL}/rest/v1/fd_scores?select=slug,status,home,away,utc_date`, {
    headers: { apikey: SB_KEY, authorization: `Bearer ${SB_KEY}` },
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw new Error(String(r.status));
  const rows = await r.json();
  const map = {};
  for (const row of rows) if (row && row.slug) map[row.slug] = row;
  fs.writeFileSync('data/open/scores.json', JSON.stringify(map));
  report.scores = Object.keys(map).length;
} catch (e) {
  report.failed.push('scores: ' + e.message);
}
try {
  const r = await fetch(`${SB_URL}/rest/v1/fd_state?id=eq.1&select=fired_at`, {
    headers: { apikey: SB_KEY, authorization: `Bearer ${SB_KEY}` },
    signal: AbortSignal.timeout(20000),
  });
  if (r.ok) {
    const rows = await r.json();
    if (rows && rows[0] && rows[0].fired_at) {
      fs.writeFileSync('data/open/state.json', JSON.stringify({ fired_at: rows[0].fired_at }));
      report.sourceCheckedAt = rows[0].fired_at;
    }
  }
} catch (e) {
  report.failed.push('state: ' + e.message);
}


// Channel per match, set by the admin. Name only: the library URLs are stream links and
// this site does not publish or play streams.
try {
  const r = await fetch(`${SB_URL}/rest/v1/broadcasts?select=slug,channel,league`, {
    headers: { apikey: SB_KEY, authorization: `Bearer ${SB_KEY}` },
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw new Error(String(r.status));
  const rows = await r.json();
  const map = {};
  for (const row of rows) if (row && row.slug && row.channel) map[row.slug] = { channel: row.channel, league: row.league || '' };
  fs.writeFileSync('data/open/broadcasts.json', JSON.stringify(map));
  report.broadcasts = Object.keys(map).length;
} catch (e) {
  report.failed.push('broadcasts: ' + e.message);
}


// Referee and matchday per fixture, published by the data agent's pipeline.
try {
  const r = await fetch(`${SB_URL}/rest/v1/fd_match_info?select=slug,referee,matchday,stage,kickoff`, {
    headers: { apikey: SB_KEY, authorization: `Bearer ${SB_KEY}` },
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw new Error(String(r.status));
  const rows = await r.json();
  const map = {};
  for (const row of rows) {
    if (!row || !row.slug) continue;
    map[row.slug] = { referee: row.referee || '', matchday: row.matchday || null, stage: row.stage || '', kickoff: row.kickoff || '' };
  }
  fs.writeFileSync('data/open/matchinfo.json', JSON.stringify(map));
  report.matchInfo = Object.keys(map).length;
} catch (e) {
  report.failed.push('matchinfo: ' + e.message);
}

console.log(JSON.stringify(report));
if (report.failed.length) process.exitCode = 1;
