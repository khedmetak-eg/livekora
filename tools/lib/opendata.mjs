import fs from 'node:fs';

// OpenLigaDB (https://api.openligadb.de, ODbL) — free, no key, German competitions.
// Their match objects carry a UTC timestamp, so no stadium-time guessing is needed.

const CAIRO = 'Africa/Cairo';
const BERLIN = 'Europe/Berlin';

const hhmm = (tz, d) => new Intl.DateTimeFormat('en-GB', {
  timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false,
}).format(d);

const ymd = (tz, d) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d);

function finalScore(m) {
  const results = m.matchResults || [];
  const end = results.find(r => r.resultTypeID === 2) || results[results.length - 1];
  if (!end || end.pointsTeam1 === null || end.pointsTeam2 === null) return { hg: null, ag: null };
  return { hg: end.pointsTeam1, ag: end.pointsTeam2 };
}

function base(m) {
  const utc = new Date(m.matchDateTimeUTC || m.matchDateTime);
  const { hg, ag } = finalScore(m);
  const played = Boolean(m.matchIsFinished) && hg !== null && ag !== null;
  return {
    utc,
    // stadium wall clock (Berlin) — the equivalent of the CSV "time" column
    date: ymd(BERLIN, utc),
    time: hhmm(BERLIN, utc),
    // Cairo, for anything shown to a reader
    dateCairo: ymd(CAIRO, utc),
    timeCairo: hhmm(CAIRO, utc),
    home: (m.team1 && m.team1.teamName ? m.team1.teamName : '').trim(),
    away: (m.team2 && m.team2.teamName ? m.team2.teamName : '').trim(),
    hg, ag, played,
    round: m.group ? m.group.groupName : '',
    roundOrder: m.group ? m.group.groupOrderID : 0,
    venue: m.location && m.location.locationStadium ? m.location.locationStadium : '',
  };
}

const sortKey = m => m.utc.getTime();

// League season: one entry per match, shaped like the CSV pipeline expects.
export function loadOpenLeague(div, file) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  return raw
    .map(m => ({ ...base(m), div }))
    .filter(m => m.home && m.away)
    .sort((a, b) => sortKey(a) - sortKey(b));
}

// Cup season: same matches, grouped by round.
export function loadOpenCup(file) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const matches = raw.map(base).filter(m => m.home && m.away).sort((a, b) => sortKey(a) - sortKey(b));
  const rounds = [];
  for (const m of matches) {
    let r = rounds.find(x => x.order === m.roundOrder);
    if (!r) { r = { order: m.roundOrder, name: m.round, matches: [] }; rounds.push(r); }
    r.matches.push(m);
  }
  rounds.sort((a, b) => a.order - b.order);
  return { matches, rounds };
}
