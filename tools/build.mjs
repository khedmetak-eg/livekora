import fs from 'node:fs';
import path from 'node:path';
import {
  DIVISIONS, DIV_BY_CODE, teamAr, TEAMS_AR, slugify, loadDivision, loadFixtures,
  computeStandings, arDate, arLongDate, arDayName, zoneFor, kickoffCairo, kickoffUtc, fmtTime12,
} from './lib/data.mjs';
import { page, header, footer, matchRow, standingsTable, monogram, teamLink, formDots, matchSlug, SITE, esc, setInlineCss, setCrestResolver, ASSET_V } from './lib/render.mjs';
import { buildArticles } from './lib/articles.mjs';
import { buildNews } from './lib/news.mjs';
import { loadOpenLeague, loadOpenCup } from './lib/opendata.mjs';

const DIST = 'dist';
const BASE = process.env.BASE || '';
// a team badge is printed only when its file is really in the build
setCrestResolver(name => {
  const slug = slugify(name);
  return fs.existsSync(path.join(DIST, 'assets/crests', slug + '.png')) ? `/assets/crests/${slug}.png` : null;
});
const FONTS_CSS = fs.readFileSync('static/fonts/fonts.css', 'utf8');
if (BASE) SITE.url = 'https://khedmetak-eg.github.io' + BASE;
setInlineCss((FONTS_CSS + '\n' + fs.readFileSync('static/style.css', 'utf8')).replace(/url\(\//g, 'url(' + BASE + '/'));
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());

function isoAdd(iso, days) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function write(rel, html) {
  if (isProtected(rel)) return;
  const p = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  if (BASE) html = html.replace(/(href|src)="\/(?!\/)/g, `$1="${BASE}/`);
  fs.writeFileSync(p, html);
}
// Files owned by other agents. This build must never create or overwrite them,
// not through a template, not through a copy, not through a future refactor.
const PROTECTED = new Set([
  'admin/index.html',
  'admin/library/index.html',
  'assets/app.js',
  'assets/fd.js',
  'assets/library.js',
  'news/index.html',
]);
function isProtected(rel) {
  const r = String(rel).replace(/^\/+/, '');
  return PROTECTED.has(r) || r.startsWith('admin/');
}

function writeRaw(rel, text) {
  if (isProtected(rel)) return;
  const p = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text);
}
function copy(src, rel) {
  if (isProtected(rel)) return;
  const p = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.copyFileSync(src, p);
}

// ---------------------------------------------------------------- data
const leagues = DIVISIONS.map(d => {
  const matches = loadDivision(d.div).map(m => ({ ...m, timeCairo: kickoffCairo(m.date, m.time, d.div) }));
  const standings = computeStandings(matches);
  const byTeam = new Map(standings.map(r => [r.name, r]));
  return { ...d, matches, standings, byTeam };
}).filter(l => l.matches.length);

// ---- OpenLigaDB competitions (free, ODbL): German 2. Bundesliga and 3. Liga
const OPEN_LEAGUES = [
  {
    div: 'BL2', slug: 'germany-bundesliga-2', ar: 'دوري الدرجة الثانية الألماني', short: 'بوندسليغا 2',
    en: '2. Bundesliga', country: 'ألمانيا', countryEn: 'Germany', season: '2026/27',
    file: 'data/open/bl2.json', source: 'OpenLigaDB',
  },
  {
    div: 'BL3', slug: 'germany-3-liga', ar: 'دوري الدرجة الثالثة الألماني', short: 'ليغا 3',
    en: '3. Liga', country: 'ألمانيا', countryEn: 'Germany', season: '2026/27',
    file: 'data/open/bl3.json', source: 'OpenLigaDB',
  },
];
for (const o of OPEN_LEAGUES) {
  let matches = [];
  try { matches = loadOpenLeague(o.div, o.file); } catch (e) { matches = []; }
  if (!matches.length) continue;
  const standings = computeStandings(matches);
  leagues.push({
    ...o, matches, standings,
    byTeam: new Map(standings.map(r => [r.name, r])),
    open: true,
  });
}

const leagueByDiv = Object.fromEntries(leagues.map(l => [l.div, l]));

// fixtures from fixtures.csv, enriched with results where already played
const playedKey = new Map();
for (const l of leagues) for (const m of l.matches) if (m.played) playedKey.set(`${m.div}|${m.date}|${m.home}|${m.away}`, m);

const fixtures = loadFixtures()
  .filter(f => leagueByDiv[f.div])
  .map(f => {
    const p = playedKey.get(`${f.div}|${f.date}|${f.home}|${f.away}`);
    const league = leagueByDiv[f.div];
    const base = p ? { ...f, ...p, league } : { ...f, league, played: false, hg: null, ag: null };
    return { ...base, timeCairo: kickoffCairo(base.date, base.time, base.div) };
  })
  .sort((a, b) => a.date.localeCompare(b.date) || (a.timeCairo || a.time || '').localeCompare(b.timeCairo || b.time || ''));

// Fill results the season CSV has not published yet from the fast scores table.
let fastScores = {};
try { fastScores = JSON.parse(fs.readFileSync('data/open/scores.json', 'utf8')); } catch (e) { fastScores = {}; }
let fastFilled = 0;
for (const f of fixtures) {
  const s = fastScores[matchSlug(f)];
  if (!s || s.status !== 'FINISHED' || s.home === null || s.away === null) continue;
  if (f.played) continue;
  f.hg = s.home; f.ag = s.away; f.played = true; f.fromScores = true; fastFilled++;
}
if (fastFilled) console.error('results filled from scores table: ' + fastFilled);

// Live state comes from the scores table, fetched at build time into data/open/scores.json.
// A match in play is published as live with its current score instead of collapsing to
// "today" with no score: without this the build has no way to say a match has started.
const LIVE = fastScores || {};
const liveOf = (m) => LIVE[matchSlug(m)] || null;
const isLive = (m) => { const l = liveOf(m); return !!(l && (l.status === 'IN_PLAY' || l.status === 'PAUSED')); };
const liveScore = (m) => { const l = liveOf(m); return (l && typeof l.home === 'number' && typeof l.away === 'number') ? { home: l.home, away: l.away } : null; };

// ---- fixtures still to be played, from the football-data.org feed ---------
// fixtures.csv (football-data.co.uk) lags the calendar: this week it carries no Premier
// League fixture after 27 Dec although the round resumes on 29 Dec, which left /live/
// with nothing to show. The pipeline's feed carries an exact UTC instant per fixture, so
// anything not yet played comes from there. One conversion, from the instant to Cairo:
// never a wall clock read out of some other zone.
const FD_DIV = { PL: 'E0', PD: 'SP1', BL1: 'D1', SA: 'I1', FL1: 'F1' };
// the feed names clubs in English, often with a suffix the Arabic table does not carry
const AR_ALIAS = {
  'Hull City': 'Hull', 'Leeds United': 'Leeds', 'Brighton Hove': 'Brighton', 'Brighton & Hove Albion': 'Brighton',
  'Coventry City': 'Coventry', 'Ipswich Town': 'Ipswich', 'Newcastle United': 'Newcastle',
  'Nottingham Forest': "Nott'm Forest", 'Nottingham': "Nott'm Forest", 'Manchester City': 'Man City', 'Manchester United': 'Man United',
  'Tottenham Hotspur': 'Tottenham', 'Wolverhampton Wanderers': 'Wolves', 'West Ham United': 'West Ham',
  'AFC Bournemouth': 'Bournemouth', 'West Bromwich Albion': 'West Brom', 'Bayer 04 Leverkusen': 'Leverkusen',
  'Paris Saint-Germain': 'Paris SG', 'Paris Saint Germain': 'Paris SG', 'Bayern München': 'Bayern Munich',
  'Borussia Mönchengladbach': "M'gladbach", 'Eintracht Frankfurt': 'Ein Frankfurt', '1. FC Köln': 'FC Koln',
  'Athletic Club': 'Ath Bilbao', 'Atlético de Madrid': 'Ath Madrid', 'Real Betis': 'Betis',
  'Real Sociedad': 'Sociedad', 'Deportivo Alavés': 'Alaves', 'Celta de Vigo': 'Celta',
  'Sporting Clube de Portugal': 'Sp Lisbon', 'Sporting CP': 'Sp Lisbon', 'SC Braga': 'Sp Braga',
  'Vitória de Guimarães': 'Guimaraes', 'Estrela da Amadora': 'Estrela',
};
const cairoHhmm = iso => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
const cairoYmd = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(iso));
let feedAdded = 0;
{
  let fdm = {}, fdTeams = {};
  try { fdm = JSON.parse(fs.readFileSync(path.join(DIST, 'data/fd-matches.json'), 'utf8')).matches || {}; } catch (e) { fdm = {}; }
  try { fdTeams = JSON.parse(fs.readFileSync(path.join(DIST, 'data/fd.json'), 'utf8')).teams || {}; } catch (e) { fdTeams = {}; }
  const have = new Set(fixtures.map(matchSlug));
  for (const [slug, v] of Object.entries(fdm)) {
    const div = FD_DIV[v.comp];
    if (!div || !v.utcDate || have.has(slug)) continue;
    if (v.status && v.status !== 'SCHEDULED' && v.status !== 'TIMED') continue;
    const league = leagueByDiv[div];
    if (!league) continue;
    const date = cairoYmd(v.utcDate);
    if (date < TODAY) continue;
    // names: both halves of the slug must be teams the feed knows, otherwise skip the fixture
    const body = slug.slice(0, -11);
    const homeSlug = Object.keys(fdTeams).find(t => body.startsWith(t + '-') && fdTeams[body.slice(t.length + 1)]);
    if (!homeSlug) continue;
    const awaySlug = body.slice(homeSlug.length + 1);
    const nm = s => (fdTeams[s] && (fdTeams[s].short || fdTeams[s].apiName)) || '';
    const home = nm(homeSlug), away = nm(awaySlug);
    if (!home || !away) continue;
    const arHome = AR_ALIAS[home] || home, arAway = AR_ALIAS[away] || away;
    fixtures.push({
      div, date, time: '', timeCairo: cairoHhmm(v.utcDate), utcInstant: v.utcDate,
      home: arHome, away: arAway, hg: null, ag: null, played: false, referee: '', fromFeed: true, league,
    });
    have.add(slug);
    feedAdded++;
  }
  if (feedAdded) console.error('upcoming fixtures added from the feed: ' + feedAdded);
}

const upcoming = fixtures.filter(f => !f.played && f.date >= TODAY);
// matches from the OpenLigaDB competitions: full season schedule, so upcoming comes from them
const openPending = leagues.filter(l => l.open).flatMap(l => l.matches.filter(m => !m.played).map(m => ({ ...m, league: l })));
const upcomingFor = l => (l.open ? openPending.filter(m => m.date >= TODAY) : upcoming.filter(f => f.div === l.div));
const upcomingAll = upcoming.concat(openPending.filter(m => m.date >= TODAY));

// match pages: upcoming + results in the last 14 days
const pageDates = new Set();
for (let i = 0; i <= 14; i++) pageDates.add(isoAdd(TODAY, -i));
const generated = new Set();
for (const f of upcoming) generated.add(matchSlug(f));
// yesterday's and the day before's fixtures whose result has not landed yet still deserve a page
for (const f of fixtures) if (!f.played && f.date >= isoAdd(TODAY, -2)) generated.add(matchSlug(f));
for (const l of leagues) for (const m of l.matches) if ((m.played || isLive(m)) && pageDates.has(m.date)) generated.add(matchSlug(m));

const pendingRecent = fixtures.filter(f => !f.played && f.date >= isoAdd(TODAY, -2) && f.date < TODAY);
const resultsAll = leagues.flatMap(l => l.matches.filter(m => m.played).map(m => ({ ...m, league: l })))
  .sort((a, b) => b.date.localeCompare(a.date));
// matches whose result came from the fast scores table are not in the CSV yet: treat them
// as results so they get pages, rows and a place in the results lists
const fastPlayed = fixtures.filter(f => f.fromScores && f.played && pageDates.has(f.date))
  .map(f => ({ ...f, league: leagueByDiv[f.div] }));
for (const m of fastPlayed) generated.add(matchSlug(m));
resultsAll.push(...fastPlayed);
resultsAll.sort((a, b) => b.date.localeCompare(a.date));

const latestResults = resultsAll.slice(0, 12);

const todayMatches = [
  ...resultsAll.filter(m => m.date === TODAY),
  ...upcomingAll.filter(f => f.date === TODAY),
];

let broadcasts = { matches: {} };
try { broadcasts = JSON.parse(fs.readFileSync('data/broadcasts.json', 'utf8')); } catch (e) {}
const BIG5 = ['E0', 'SP1', 'I1', 'D1', 'F1'];
const liveMatches = upcoming.filter(f => BIG5.includes(f.div)).sort((a, b) => a.date.localeCompare(b.date) || (a.timeCairo || a.time || '').localeCompare(b.timeCairo || b.time || ''));

// مين بيملك حقوق البث في مصر والشرق الأوسط، لكل مسابقة (مش لكل مباراة،
// لأن ده اللي معروف فعلاً). بنكتب اسم مالك الحقوق مش رقم القناة.
const RIGHTS = {
  E0: 'beIN SPORTS',      // البريميرليغ
  SP1: 'beIN SPORTS',     // الليغا
  F1: 'beIN SPORTS',      // الدوري الفرنسي
  I1: 'STARZPLAY',        // الكالتشيو
  D1: 'MBC',              // البوندسليغا: MBC Action مجاناً لثلاث مباريات والشاهد للباقي
  // كؤوس أوروبا وأفريقيا: المالك في الشرق الأوسط هو beIN، والصفوف جاهزة
  // لأول ما تدخل مباريات الكؤوس في البيانات
  UCL: 'beIN SPORTS', UEL: 'beIN SPORTS', UECL: 'beIN SPORTS',
  AFCON: 'beIN SPORTS', AFC: 'beIN SPORTS',
};
const rightsFor = div => RIGHTS[div] || '';

// ملعب كل نادي: من خريطة مجمّعة مسبقاً (ويكي بيانات، خاصية P115)، مش استعلام وقت البناء.
// بننشر الملف زي ما هو في data/ عشان التطبيق يقرأ منه.
// الملف بيتقرأ من جوه المستودع (DIST) الأول، لأن البناء في CI بيشتغل من مكان تاني
let VENUES = {};
for (const cand of [path.join(DIST, 'data/venues-wikidata.json'), 'data/venues-wikidata.json']) {
  try { const v = JSON.parse(fs.readFileSync(cand, 'utf8')).venues || {}; if (Object.keys(v).length) { VENUES = v; break; } } catch (e) {}
}
const venueFor = slug => (VENUES[slug] && String(VENUES[slug]).trim()) || '';
// ما نكتبش ملف فاضي فوق النسخة اللي في المستودع
if (Object.keys(VENUES).length) {
  try { writeRaw('data/venues-wikidata.json', JSON.stringify({ source: 'wikidata', property: 'P115 home venue', venues: VENUES }, null, 1)); } catch (e) {}
}

// القناة الناقلة تظهر كاسم فقط — مفيش أي رابط مشاهدة أو بث على الموقع
const watchBlock = (m, compact) => {
  const slug = matchSlug(m);
  const b = (broadcasts.matches || {})[slug];
  const manual = b && b.channel ? String(b.channel).trim() : '';
  const ch = manual || rightsFor(m.div);
  const label = ch
    ? `<span class="watch">القناة الناقلة: ${esc(ch)}</span>`
    : `<span class="watch">سيتم الإعلان عن القناة</span>`;
  return `<span class="watch-slot" data-match="${slug}" data-channel="${esc(ch)}">${label}</span>`;
};

const liveRow = m => {
  const slug = matchSlug(m);
  const ko = m.timeCairo || m.time || '';
  const teams = `${esc(teamAr(m.home))} × ${esc(teamAr(m.away))}`;
  // link the match page only when this build actually wrote one
  const teamsHtml = generated.has(slug) ? `<a href="/match/${slug}/">${teams}</a>` : `<span>${teams}</span>`;
  return `<div class="live-row" data-match="${slug}" data-league="${m.div}" data-league-name="${esc(m.league.ar)}" data-date="${m.date}" data-time="${ko}">
  <div class="lr-top"><a class="match-league" href="/league/${m.league.slug}/">${esc(m.league.ar)}</a><span>·</span><span>${arDate(m.date)}${ko ? ' · ' + fmtTime12(ko) : ''}</span></div>
  <div class="lr-teams">${teamsHtml}</div>
  <div class="lr-foot">${watchBlock(m)}</div>
</div>`;
};

const articles = buildArticles(leagues, TODAY);
const news = buildNews(leagues, TODAY, todayMatches);
const newsCard = (n, i) => `<article class="card card-pad news-item" id="${n.id}">
  <div class="news-kicker">${esc(n.league)} · ${arDate(n.date)}</div>
  <h2 class="news-title">${n.title}</h2>
  <div class="news-body">${n.body}</div>
  <div class="news-source">${esc(n.sourceName)}</div>
</article>`;


const heroLeague = leagueByDiv['E0'] || leagues[0];
const totalTeams = leagues.reduce((s, l) => s + l.standings.length, 0);

// ---------------------------------------------------------------- shared bits
const zoneLegend = `<div class="zone-legend">
  <span><i style="background:#0f7a3d"></i>دوري الأبطال</span>
  <span><i style="background:#2f7fbf"></i>الدوري الأوروبي</span>
  <span><i style="background:#7a5cd6"></i>دوري المؤتمر</span>
  <span><i style="background:#c62828"></i>هبوط</span>
</div>`;

const leagueCard = l => {
  const top = l.standings.slice(0, 3).map((r, i) =>
    `<div class="lg-row"><span class="lg-pos">${i + 1}</span><span>${esc(r.ar)}</span><b>${r.pts}</b></div>`).join('');
  return `<a class="card league-card" href="/league/${l.slug}/">
  <div class="lg-top">
    <span class="lg-badge">${esc(l.country.slice(0, 2))}</span>
    <div><h3>${esc(l.ar)}</h3><div class="lg-meta">${esc(l.country)} · موسم ${l.season} · ${l.standings.length} فريقاً</div></div>
  </div>
  <div class="lg-table">${top}</div>
</a>`;
};

const matchListHtml = (list) => list.length
  ? `<div class="card match-list">${list.map(m => matchRow(m, { today: TODAY, league: m.league?.ar, leagueSlug: m.league?.slug, linked: generated.has(matchSlug(m)) })).join('')}</div>`
  : `<div class="card card-pad muted">لا توجد مباريات مبرمجة في هذا اليوم.</div>`;

const articleCard = a => `<a class="card article-card" href="/articles/${a.slug}/">
  <span class="eyebrow">${esc(a.tag)}</span>
  <h3>${esc(a.title)}</h3>
  <p>${esc(a.excerpt)}</p>
  <div class="a-meta">${arDate(a.date)}</div>
</a>`;

// ---------------------------------------------------------------- home
const homeBody = `
<div class="wrap">
  <section class="hero">
    <div class="hero-copy">
      <h1>مباريات اليوم، النتائج، وجداول الدوريات — بالعربية</h1>
      <p>لايف كورة يتابع لك الدوريات الأوروبية الكبرى: نتائج المباريات، ترتيب الفرق، والمباريات القادمة، مع تحليلات مكتوبة أصلاً بالعربية. لا بث ولا فيديو — أرقام ومحتوى فقط.</p>
      <div class="hero-stats">
        <span class="stat-pill"><b>${todayMatches.length}</b> مباراة اليوم</span>
        <span class="stat-pill"><b>${leagues.length}</b> دوريات</span>
        <span class="stat-pill"><b>${totalTeams}</b> فريقاً</span>
        <span class="stat-pill">موسم 2026/27</span>
      </div>
    </div>
    <div class="card card-pad">
      <div class="section-head" style="margin-bottom:8px"><h2 style="font-size:15px">صدارة ${esc(heroLeague.ar)}</h2>
        <a class="more" href="/league/${heroLeague.slug}/">الجدول</a></div>
      <div class="lg-table">${heroLeague.standings.slice(0, 5).map((r, i) =>
        `<div class="lg-row"><span class="lg-pos">${i + 1}</span>${monogram(r.name, 'mono-xs')}<span>${esc(r.ar)}</span><b>${r.pts}</b></div>`).join('')}</div>
    </div>
  </section>

  <section class="section">
    <div class="section-head"><h2>مباريات اليوم</h2><span class="muted small" data-today-heading>${arLongDate(TODAY)}</span>
      <a class="more" href="/matches/">كل المباريات</a></div>
    <div data-today-only>${matchListHtml(todayMatches)}</div>
    <div class="card card-pad muted" data-today-stale hidden>لم تُحدَّث مباريات اليوم بعد. القائمة تُحدَّث كل ساعة، وتظهر هنا بعد التحديث القادم.</div>
  </section>

  <section class="section">
    <div class="section-head"><h2>آخر النتائج</h2><a class="more" href="/matches/">المزيد</a></div>
    ${matchListHtml(latestResults.slice(0, 8))}
  </section>

  <section class="section">
    <div class="section-head"><h2>الدوريات</h2><a class="more" href="/leagues/">كل الدوريات</a></div>
    <div class="league-grid">${leagues.slice(0, 6).map(leagueCard).join('')}</div>
  </section>

  <section class="section">
    <a class="card card-pad news-pointer" href="/news/">
      <div>
        <div class="news-kicker">أخبار</div>
        <h2 style="font-size:17px;margin:2px 0 4px">آخر أخبار الدوريات</h2>
        <p class="muted small" style="margin:0">موجزات نتائج الجولات وجداول الترتيب، مع ذكر المصدر في كل خبر.</p>
      </div>
      <span class="news-pointer-go" aria-hidden="true">←</span>
    </a>
  </section>

  <section class="section">
    <div class="section-head"><h2>مقالات</h2><a class="more" href="/articles/">كل المقالات</a></div>
    <div class="article-list">${articles.map(articleCard).join('')}</div>
  </section>
</div>`;

write('index.html', page({
  title: '', desc: SITE.desc, path: '/', active: '/', body: homeBody,
  jsonLd: {
    '@context': 'https://schema.org', '@type': 'WebSite', name: SITE.name, url: SITE.url,
    inLanguage: 'ar', description: SITE.desc,
    potentialAction: { '@type': 'SearchAction', target: SITE.url + '/matches/', 'query-input': 'required name=query' },
  },
}));

// ---------------------------------------------------------------- matches
const pendingAll = fixtures.filter(f => !f.played).concat(openPending);
const dayBlocks = [isoAdd(TODAY, -1), TODAY, isoAdd(TODAY, 1)].map(date => {
  const list = [
    ...resultsAll.filter(m => m.date === date),
    ...pendingAll.filter(f => f.date === date),
  ];
  const label = date === TODAY ? 'اليوم' : date === isoAdd(TODAY, -1) ? 'أمس' : 'غداً';
  return `<section class="section" data-day="${date}">
    <div class="section-head"><h2 data-day-label>${label}</h2><span class="muted small">${arLongDate(date)}</span></div>
    ${matchListHtml(list)}
  </section>`;
}).join('');

const matchesBody = `<div class="wrap">
  <div class="section-head"><h1 style="font-size:24px">مباريات اليوم والنتائج</h1></div>
  <p class="muted" style="max-width:60ch">مباريات اليوم وأمس وغداً في الدوريات التي نغطيها، مع النتيجة أو موعد انطلاق المباراة. تُحدَّث النتائج بعد نهاية المباريات.</p>
  ${dayBlocks}
</div>`;

write('matches/index.html', page({
  title: 'مباريات اليوم والنتائج',
  desc: `مباريات اليوم ${arLongDate(TODAY)} ونتائج أمس ومباريات الغد في الدوريات الأوروبية الكبرى، بتوقيت القاهرة.`,
  path: '/matches/', active: '/matches/', body: matchesBody,
}));

// ---------------------------------------------------------------- prune stale match pages
// Match pages fall out of the window as days pass. Delete the ones this build did not
// generate so the site never serves last week's fixture as if it were current.
(function pruneMatchPages() {
  const dir = path.join(DIST, 'match');
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  let removed = 0;
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    if (generated.has(e.name)) continue;
    fs.rmSync(path.join(dir, e.name), { recursive: true, force: true });
    removed++;
  }
  if (removed) console.error('pruned match pages: ' + removed);
})();

// ---------------------------------------------------------------- cups (OpenLigaDB)
const CUP_ROUNDS_AR = {
  '1. Runde': 'الدور الأول', '2. Runde': 'الدور الثاني', 'Achtelfinale': 'دور الـ16',
  'Viertelfinale': 'ربع النهائي', 'Halbfinale': 'نصف النهائي', 'Finale': 'النهائي',
};
const CUPS = [
  {
    slug: 'dfb-pokal', file: 'data/open/dfb.json', ar: 'كأس ألمانيا', en: 'DFB-Pokal',
    intro: 'كأس ألمانيا تقام بنظام خروج المغلوب من مباراة واحدة، ويشارك فيها أندية الدرجتين الأولى والثانية مع أندية الهواة المتأهلة من كؤوس الولايات. من هنا تخرج مفاجآت كل موسم.',
  },
  {
    slug: 'german-supercup', file: 'data/open/BLSupercup.json', ar: 'كأس السوبر الألماني', en: 'DFL-Supercup',
    intro: 'مباراة واحدة تجمع بطل الدوري ببطل الكأس قبل انطلاق الموسم، وتُحسم في مباراة واحدة على ملعب أحد الطرفين.',
  },
];
const cupPages = [];
for (const c of CUPS) {
  let cup;
  try { cup = loadOpenCup(c.file); } catch (e) { continue; }
  if (!cup.matches.length) continue;
  const played = cup.matches.filter(m => m.played).length;
  const sections = cup.rounds.map(r => {
    const rows = r.matches.map(m => `<tr>
        <td class="muted small" style="white-space:nowrap">${arDate(m.dateCairo)} · ${fmtTime12(m.timeCairo)}</td>
        <td class="team-cell">${esc(teamAr(m.home))} × ${esc(teamAr(m.away))}</td>
        <td style="text-align:center;white-space:nowrap">${m.played ? `<b>${m.hg} مقابل ${m.ag}</b>` : '<span class="muted">—</span>'}</td>
      </tr>`).join('');
    return `<section class="section">
    <div class="section-head"><h2>${esc(CUP_ROUNDS_AR[r.name] || r.name)}</h2><span class="muted small">${r.matches.length} مباراة</span></div>
    <div class="table-wrap"><table class="standings" style="min-width:0">
      <thead><tr><th>التاريخ</th><th class="team-cell">المباراة</th><th>النتيجة</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
  </section>`;
  }).join('');
  const body = `<div class="wrap">
  <nav class="crumbs muted small" style="margin-bottom:10px"><a href="/">الرئيسية</a> / <a href="/leagues/">الدوريات</a> / ${esc(c.ar)}</nav>
  <div class="section-head" style="align-items:flex-start"><div>
    <h1 style="font-size:24px">${esc(c.ar)} <span class="muted" style="font-size:15px;font-weight:500">${esc(c.en)} · 2026/27</span></h1>
    <div class="muted small">ألمانيا · ${cup.matches.length} مباراة · ${played} نتيجة · المواعيد بتوقيت القاهرة</div>
  </div></div>
  <p style="max-width:70ch;color:var(--ink-2)">${esc(c.intro)}</p>
  <p class="muted small">البيانات من OpenLigaDB بترخيص ODbL.</p>
  ${sections}
</div>`;
  write(`cup/${c.slug}/index.html`, page({
    title: `${c.ar} — ${c.en} 2026/27`,
    desc: `${c.ar} ${c.en} موسم 2026/27: المواعيد والنتائج بالعربية وبتوقيت القاهرة، دوراً بدور.`,
    path: `/cup/${c.slug}/`, active: '/leagues/', body,
  }));
  cupPages.push({ slug: c.slug, ar: c.ar, en: c.en, count: cup.matches.length, played, rounds: cup.rounds.length });
}

// ---------------------------------------------------------------- leagues index
const leaguesBody = `<div class="wrap">
  <h1 style="font-size:24px;margin-bottom:6px">الدوريات</h1>
  <p class="muted" style="max-width:62ch">جداول الترتيب الكاملة، المباريات القادمة، والنتائج الأخيرة لكل دوري. اضغط على أي دوري لعرض الجدول كاملاً.</p>
  <div class="section"></div>
  <div class="league-grid">${leagues.map(leagueCard).join('')}</div>
  ${cupPages.length ? `<div class="section"></div>
  <div class="section-head"><h2>الكؤوس</h2></div>
  <div class="league-grid">${cupPages.map(c => `<a class="card league-card" href="/cup/${c.slug}/">
    <div class="lg-top"><span class="lg-badge">أل</span>
      <div><h3>${esc(c.ar)}</h3><div class="lg-meta">${esc(c.en)} · موسم 2026/27 · ${c.count} مباراة</div></div>
    </div>
    <div class="lg-table"><div class="lg-row"><span>الأدوار</span><b>${c.rounds}</b></div><div class="lg-row"><span>نتائج مسجلة</span><b>${c.played}</b></div></div>
  </a>`).join('')}</div>` : ''}
</div>`;
write('leagues/index.html', page({
  title: 'جداول ترتيب الدوريات', desc: 'جداول ترتيب الدوريات الإنجليزية والإسبانية والإيطالية والألمانية والفرنسية والبرتغالية والهولندية موسم 2026/27.',
  path: '/leagues/', active: '/leagues/', body: leaguesBody,
}));

// ---------------------------------------------------------------- league pages
const LEAGUE_INTRO = {
  E0: 'الدوري الإنجليزي الممتاز هو الأكثر متابعة في العالم العربي: 20 فريقاً يلعبون 38 جولة، والفارق بين اللقب والهبوط يُحسم غالباً بفارق أهداف. الجدول هنا محدّث بعد كل جولة، ومعه المباريات القادمة ونتائج الجولات الماضية.',
  SP1: 'الدوري الإسباني يعتمد على الاستحواذ والتمرير القصير، وفيه واحد من أقوى ثنائيات القمة في أوروبا. 20 فريقاً و38 جولة، وثلاثة مراكز هبوط تجعل النصف الثاني من الجدول مشتعلاً حتى الجولة الأخيرة.',
  I1: 'الدوري الإيطالي مدرسة في التكتيك والدفاع المنظم، لكنه في السنوات الأخيرة أصبح أكثر هجومية. 20 فريقاً و38 جولة، والمنافسة على المراكز الأوروبية فيه لا تقل حدة عن المنافسة على اللقب.',
  D1: 'الدوري الألماني معروف بالمدرجات الممتلئة والأهداف الكثيرة والاعتماد على اللاعب الشاب. 18 فريقاً و34 جولة، ما يعني أن كل مباراة تعني الكثير في جدول قصير لا يترك مجالاً للتعويض المتأخر.',
  F1: 'الدوري الفرنسي أصبح مصنعاً للمواهب: لاعبون صغار ينتقلون منه إلى أندية أوروبا الكبرى كل صيف. 18 فريقاً و34 جولة، مع ملحق هبوط يمنح المركز السادس عشر فرصة أخيرة للبقاء.',
  P1: 'الدوري البرتغالي من أفضل دوريات العالم في تصدير المواهب، وفيه ثلاثة أندية تتنافس تقليدياً على اللقب. 18 فريقاً و34 جولة، والمنافسة على المراكز الأوروبية قوية في كل موسم.',
  N1: 'الدوري الهولندي مدرسة الهجوم والأداء الجماعي، وأنديته معتادة على الظهور الأوروبي. 18 فريقاً و34 جولة، وفيه مباريات كثيرة الأهداف تجعله من أمتع الدوريات للمتابعة.',
  BL2: 'دوري الدرجة الثانية الألماني بوابة الصعود إلى البوندسليغا: 18 فريقاً و34 جولة، وأول فريقين يصعدان مباشرة بينما يلعب الثالث ملحقاً. مبارياته معروفة بالجماهير الغفيرة والأجواء القريبة من المدرجات.',
  BL3: 'دوري الدرجة الثالثة الألماني: 20 فريقاً و38 جولة، وفيه فرق جماهيرية كبيرة تحاول العودة إلى الدرجة الثانية. الصعود مباشر للاثنين الأولين مع ملحق للثالث، والهبوط يبتلع ثلاثة فرق.',
  E1: 'دوري البطولة الإنجليزي هو أقسى دوري في إنجلترا: 24 فريقاً و46 مباراة في الموسم، وصعود إلى البريميرليغ يساوي مئات الملايين. الجدول هنا محدّث، مع النتائج والمباريات القادمة.',
};

for (const l of leagues) {
  const up = upcomingFor(l).slice(0, 10);
  const recent = l.matches.filter(m => m.played).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10)
    .map(m => ({ ...m, league: l }));
  const body = `<div class="wrap">
  <nav class="crumbs muted small" style="margin-bottom:10px"><a href="/">الرئيسية</a> / <a href="/leagues/">الدوريات</a> / ${esc(l.ar)}</nav>
  <div class="section-head" style="align-items:flex-start">
    <div>
      <h1 style="font-size:24px">${esc(l.ar)} <span class="muted" style="font-size:15px;font-weight:500">${l.season}</span></h1>
      <div class="muted small">${esc(l.country)} · ${l.standings.length} فريقاً · ${l.matches.filter(m => m.played).length} مباراة لعبت</div>
    </div>
  </div>
  <p style="max-width:70ch;color:var(--ink-2)">${esc(LEAGUE_INTRO[l.div] || '')}</p>

  <section class="section">
    <div class="section-head"><h2>جدول الترتيب</h2><span class="muted small" id="live-note">البيانات محدّثة</span></div>
    <div class="card">${zoneLegend}${standingsTable(l.standings, l.div)}</div>
  </section>

  <section class="section">
    <div class="section-head"><h2>المباريات القادمة</h2></div>
    ${up.length ? matchListHtml(up) : `<div class="card card-pad muted">مصدر بيانات هذا الدوري لا يوفر مواعيد المباريات القادمة، لكن النتائج وجدول الترتيب محدّثان بعد كل جولة.</div>`}
  </section>

  <section class="section">
    <div class="section-head"><h2>آخر النتائج</h2></div>
    ${matchListHtml(recent)}
  </section>

  <section class="section">
    <div class="section-head"><h2>أندية الدوري</h2></div>
    <div class="card card-pad" style="display:flex;flex-wrap:wrap;gap:8px">
      ${l.standings.map(r => `<a class="stat-pill" href="/team/${slugify(r.name)}/">${esc(r.ar)}</a>`).join('')}
    </div>
  </section>
</div>`;

  write(`league/${l.slug}/index.html`, page({
    title: `${l.ar} ${l.season} — جدول الترتيب والمباريات`,
    desc: `جدول ترتيب ${l.ar} موسم ${l.season} كاملاً، المباريات القادمة، وآخر النتائج. ${l.standings[0] ? l.standings[0].ar + ' في الصدارة برصيد ' + l.standings[0].pts + ' نقطة.' : ''}`,
    path: `/league/${l.slug}/`, active: '/leagues/', body, bodyAttrs: `data-div="${l.div}"`,
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'SportsOrganization',
      name: l.ar, sport: 'Football', url: SITE.url + `/league/${l.slug}/`,
    },
  }));
}

// ---------------------------------------------------------------- team pages
for (const l of leagues) {
  for (const r of l.standings) {
    const slug = slugify(r.name);
    const teamUp = upcomingFor(l).filter(f => f.home === r.name || f.away === r.name).slice(0, 5);
    const recent = r.results.slice(-6).reverse();
    const ppg = r.p ? (r.pts / r.p).toFixed(2) : '0.00';
    const intro = `${esc(r.ar)} يحتل المركز ${r.rank} في ${esc(l.ar)} برصيد ${r.pts} نقطة من ${r.p} مباراة، بمعدل ${ppg} نقطة في المباراة. سجّل ${r.gf} هدفاً واستقبل ${r.ga} (فارق ${r.gd > 0 ? '+' : ''}${r.gd})، وحقّق ${r.w} فوزاً و${r.d} تعادلاً و${r.l} خسارة.`;

    const resultsTable = recent.length ? `<div class="table-wrap"><table class="standings" style="min-width:0">
      <thead><tr><th>التاريخ</th><th class="team-cell">الخصم</th><th>النتيجة</th><th>الملعب</th></tr></thead>
      <tbody>${recent.map(x => `<tr><td>${arDate(x.date)}</td>
        <td class="team-cell"><a href="/team/${slugify(x.opp)}/">${esc(x.oppAr)}</a></td>
        <td style="white-space:nowrap">${x.gf} مقابل ${x.ga}</td><td class="muted">${x.home ? 'على أرضه' : 'خارج الأرض'}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="card card-pad muted">لا توجد نتائج مسجلة بعد.</div>';

    const body = `<div class="wrap">
  <nav class="crumbs muted small" style="margin-bottom:10px"><a href="/">الرئيسية</a> / <a href="/league/${l.slug}/">${esc(l.ar)}</a> / ${esc(r.ar)}</nav>
  <div class="card team-head">
    ${monogram(r.name, 'mono-lg')}
    <div>
      <h1>${esc(r.ar)}</h1>
      <div class="sub"><a href="/league/${l.slug}/">${esc(l.ar)}</a> · المركز ${r.rank} من ${l.standings.length}</div>
    </div>
    <div style="margin-inline-start:auto">${formDots(r.form5)}</div>
  </div>

  <section class="section">
    <div class="stat-grid">
      <div class="stat"><div class="k">النقاط</div><div class="v">${r.pts}</div></div>
      <div class="stat"><div class="k">مباريات</div><div class="v">${r.p}</div></div>
      <div class="stat"><div class="k">فوز / تعادل / خسارة</div><div class="v">${r.w} / ${r.d} / ${r.l}</div></div>
      <div class="stat"><div class="k">له / عليه</div><div class="v">${r.gf} / ${r.ga}</div></div>
    </div>
  </section>

  <p style="max-width:70ch">${intro}</p>

  <section class="section">
    <div class="section-head"><h2>المباريات القادمة</h2></div>
    ${matchListHtml(teamUp)}
  </section>

  <section class="section">
    <div class="section-head"><h2>آخر النتائج</h2></div>
    <div class="card">${resultsTable}</div>
  </section>
</div>`;

    write(`team/${slug}/index.html`, page({
      title: `${r.ar} — المركز ${r.rank} في ${l.ar}`,
      desc: `${r.ar}: ${r.pts} نقطة من ${r.p} مباراة في ${l.ar} ${l.season}، المركز ${r.rank}. النتائج الأخيرة والمباريات القادمة.`,
      path: `/team/${slug}/`, active: '/leagues/', body,
    }));
  }
}

// ---------------------------------------------------------------- match extras
let broadcastsMap = {};
try { broadcastsMap = JSON.parse(fs.readFileSync('data/open/broadcasts.json', 'utf8')); } catch (e) { broadcastsMap = {}; }
const channelFor = (slug, div) => (broadcastsMap[slug] && broadcastsMap[slug].channel) || rightsFor(div) || '';
// referee + matchday from the pipeline's table; the season CSV only carries English referees
// Primary: the pipeline's table (fetched at build time). Fallback: data/fd-matches.json,
// which the data agent's build writes with ref / refNat / md / stage per fixture.
let matchInfo = {};
try { matchInfo = JSON.parse(fs.readFileSync('data/open/matchinfo.json', 'utf8')); } catch (e) { matchInfo = {}; }
if (!Object.keys(matchInfo).length) {
  try {
    const fd = JSON.parse(fs.readFileSync(path.join(DIST, 'data/fd-matches.json'), 'utf8'));
    for (const [slug, v] of Object.entries(fd.matches || {})) {
      matchInfo[slug] = { referee: v.ref || '', matchday: v.md || null, stage: v.stage || '', kickoff: '' };
    }
    console.error('match info: table unavailable, using data/fd-matches.json fallback (' + Object.keys(matchInfo).length + ')');
  } catch (e) { /* nothing to fall back to */ }
}
const infoFor = m => matchInfo[matchSlug(m)] || {};
const refereeFor = m => (infoFor(m).referee || m.referee || '').trim();
const matchdayFor = m => infoFor(m).matchday || m.matchday || null;

// ---------------------------------------------------------------- lineups
// Written by scripts/lineups-build.mjs. Only a match that has a sheet in the file
// gets a block: no sheet, no section, no heading, nothing to fill in later.
let LINEUPS = {};
try { LINEUPS = JSON.parse(fs.readFileSync(path.join(DIST, 'data/lineups.json'), 'utf8')).matches || {}; } catch (e) { LINEUPS = {}; }
function lineupSide(side, name) {
  if (!side) return '';
  const tag = side.confirmed ? '' : '<span class="lu-tag">متوقع</span>';
  const rows = list => list.map(p => `<div class="lu-row"><span class="lu-num">${esc(p.shirt || '')}</span><span class="lu-name">${esc(p.name)}</span>${p.captain ? '<span class="lu-cap">(ك)</span>' : ''}</div>`).join('');
  return `<div class="lu-side">
    <div class="lu-head"><b>${esc(name)}</b>${tag}${side.formation ? `<span class="lu-form">${esc(side.formation)}</span>` : ''}</div>
    ${side.coach ? `<div class="small muted lu-coach">المدرب: ${esc(side.coach)}</div>` : ''}
    <div class="lu-list">${rows(side.starters || [])}</div>
    ${side.subs && side.subs.length ? `<div class="lu-subhead small muted">البدلاء</div><div class="lu-list lu-subs">${rows(side.subs)}</div>` : ''}
  </div>`;
}
function lineupBlock(m) {
  const lu = LINEUPS[matchSlug(m)];
  if (!lu || (!lu.home && !lu.away)) return '';
  return `<section class="section card card-pad" data-lineups>
    <h2 class="lu-title">التشكيل</h2>
    <div class="lu-grid">${lineupSide(lu.home, teamAr(m.home))}${lineupSide(lu.away, teamAr(m.away))}</div>
    <div class="small muted lu-credit">تم سحب المصدر: PitchAPI</div>
  </section>`;
}

// ---------------------------------------------------------------- match pages
function matchPage(m) {
  const l = m.league;
  const hs = l.byTeam.get(m.home), as = l.byTeam.get(m.away);
  const played = m.played;
  const live = isLive(m);
  const lsc = liveScore(m);
  const title = played
    ? `${teamAr(m.home)} ${m.hg} مقابل ${m.ag} ${teamAr(m.away)}`
    : (live && lsc ? `${teamAr(m.home)} ${lsc.home} مقابل ${lsc.away} ${teamAr(m.away)} — مباشر` : `${teamAr(m.home)} × ${teamAr(m.away)} — ${arDate(m.date)}`);

  const summary = played
    ? `<p>${m.hg === m.ag ? 'انتهت المباراة بالتعادل' : 'فاز ' + (m.hg > m.ag ? esc(teamAr(m.home)) : esc(teamAr(m.away)))} ${m.hg === m.ag ? esc(`${m.hg} مقابل ${m.ag}`) : 'بنتيجة ' + Math.max(m.hg, m.ag) + ' مقابل ' + Math.min(m.hg, m.ag)} في مباراة ${esc(l.ar)} أقيمت يوم ${arLongDate(m.date)}${m.hthg != null && m.htag != null ? '، وكان الشوط الأول قد انتهى ' + m.hthg + ' مقابل ' + m.htag : ''}.</p>`
    : (live && lsc
      ? `<p>المباراة جارية الآن في ${esc(l.ar)}: ${esc(teamAr(m.home))} ${lsc.home} مقابل ${lsc.away} ${esc(teamAr(m.away))}، انطلقت الساعة ${fmtTime12(m.timeCairo || m.time)} بتوقيت القاهرة. النتيجة تتغيّر مع كل هدف، وهذه الصفحة تُحدَّث مع التحديث القادم.</p>`
      : `<p>مباراة في ${esc(l.ar)} تجمع ${esc(teamAr(m.home))} و${esc(teamAr(m.away))} يوم ${arLongDate(m.date)}${(m.timeCairo || m.time) ? ' الساعة ' + fmtTime12(m.timeCairo || m.time) : ''} بتوقيت القاهرة.${hs ? ' ' + esc(teamAr(m.home)) + ' في المركز ' + hs.rank + ' برصيد ' + hs.pts + ' نقطة،' : ''}${as ? ' و' + esc(teamAr(m.away)) + ' في المركز ' + as.rank + ' برصيد ' + as.pts + ' نقطة.' : ''}</p>`);

  const sideBox = (r, name) => r ? `<div class="stat"><div class="k">${esc(r.ar)}</div><div class="v">${r.rank}<span class="muted" style="font-size:13px;font-weight:500"> · ${r.pts} نقطة</span></div>
    <div class="small muted">${r.p} مباراة · ${r.w} فوز · ${r.gf} هدفاً</div></div>` : '';

  // Only rows we actually have data for. No blanks, no filler.
  const channel = channelFor(matchSlug(m), m.div);
  const kickoffIso = m.utcInstant || kickoffUtc(m.date, m.time, m.div);
  const venue = venueFor(slugify(m.home));
  const factRows = [
    channel ? ['القناة الناقلة', esc(channel)] : null,
    venue ? ['الملعب', esc(venue)] : null,
    refereeFor(m) ? ['الحكم', esc(refereeFor(m))] : null,
    matchdayFor(m) ? ['الجولة', esc(String(matchdayFor(m)))] : null,
  ].filter(Boolean);

  const pair = (label, a, b) => (a != null && b != null) ? `${label}: ${a} مقابل ${b}` : null;
  const statRows = [
    pair('الأهداف المتوقعة', m.hxg, m.axg),
    pair('التسديدات', m.hs, m.as),
    pair('على المرمى', m.hst, m.ast),
    pair('الركنيات', m.hc, m.ac),
    pair('الأخطاء', m.hf, m.af),
    pair('البطاقات الصفراء', m.hy, m.ay),
    pair('البطاقات الحمراء', m.hr, m.ar),
  ].filter(Boolean);

  const body = `<div class="wrap">
  <nav class="crumbs muted small" style="margin-bottom:10px"><a href="/">الرئيسية</a> / <a href="/league/${l.slug}/">${esc(l.ar)}</a> / المباراة</nav>
  <div class="card match-hero">
    <div class="mh-league"><a href="/league/${l.slug}/">${esc(l.ar)}</a> · ${arDate(m.date)}</div>
    <div class="mh-score">
      <div class="mh-team"><a href="/team/${slugify(m.home)}/">${monogram(m.home, 'mono-lg')}<span>${esc(teamAr(m.home))}</span></a></div>
      <div>${played ? `<div class="mh-num" style="unicode-bidi:isolate"><b dir="ltr">${m.hg}</b><i>-</i><b dir="ltr">${m.ag}</b></div>` : (live && lsc ? `<div class="mh-num" style="unicode-bidi:isolate"><b dir="ltr">${lsc.home}</b><i>-</i><b dir="ltr">${lsc.away}</b></div><div class="mh-vs" style="color:#c0392b;font-weight:700">مباشر الآن</div>` : `<div class="mh-num" style="font-size:22px">${fmtTime12(m.timeCairo || m.time) || '—'}</div><div class="mh-vs">${m.date === TODAY ? 'اليوم' : (m.date < TODAY ? 'النتيجة لم تُحدَّث بعد' : 'لم تبدأ')}</div>`)}</div>
      <div class="mh-team"><a href="/team/${slugify(m.away)}/">${monogram(m.away, 'mono-lg')}<span>${esc(teamAr(m.away))}</span></a></div>
    </div>
    <div class="mh-when">${arLongDate(m.date)}${(m.timeCairo || m.time) ? ' · ' + fmtTime12(m.timeCairo || m.time) + ' بتوقيت القاهرة' : ''}</div>
    ${!played && !live && kickoffIso ? `<div class="countdown" data-kickoff="${kickoffIso}" style="margin-top:10px;font-size:15px;font-weight:600;color:var(--ink-2)"><span class="cd-label">تبدأ بعد</span> <span class="cd-value" data-cd style="unicode-bidi:isolate;font-variant-numeric:tabular-nums"></span></div>` : ''}
  </div>

  ${factRows.length ? `<div class="card card-pad" style="margin-top:14px"><div class="facts">${factRows.map(([k, v]) => `<div class="fact-row" style="display:flex;gap:10px;padding:5px 0;border-bottom:1px solid #eef0ea"><span class="muted small" style="min-width:96px">${k}</span><span style="font-weight:600">${v}</span></div>`).join('')}</div></div>` : ''}

  ${BIG5.includes(m.div) && !played ? `<div class="card card-pad" style="margin-top:14px;text-align:center">${watchBlock(m)}</div>` : ''}

  <section class="section">
    <div class="stat-grid">${sideBox(hs, m.home)}${sideBox(as, m.away)}</div>
  </section>

  <div class="section">${summary}</div>

  ${statRows.length ? `<div class="section card card-pad"><h2 style="font-size:16px;margin-bottom:8px">أرقام المباراة</h2>
    <div class="small muted">${statRows.join(' · ')}</div></div>` : ''}

  ${lineupBlock(m)}

  <script>
  (function () {
    var el = document.querySelector('[data-kickoff]');
    if (!el) return;
    var at = Date.parse(el.getAttribute('data-kickoff'));
    var out = el.querySelector('[data-cd]');
    if (!out || !at) return;
    function tick() {
      var ms = at - Date.now();
      if (!(ms > 0)) { el.style.display = 'none'; return; }
      var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
      out.textContent = (d ? d + ' يوم ' : '') + h + ' س ' + m + ' د ' + sec + ' ث';
      setTimeout(tick, 1000);
    }
    tick();
  })();
  </script>

  <section class="section">
    <div class="section-head"><h2>آخر مباريات الفريقين</h2></div>
    <div class="grid grid-2">
      ${[hs, as].filter(Boolean).map(r => `<div class="card card-pad">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">${monogram(r.name, 'mono-xs')}<b>${esc(r.ar)}</b>${formDots(r.form5)}</div>
        ${r.results.slice(-5).reverse().map(x => `<div class="fr-row"><span class="fr-res fr-${x.res.toLowerCase()}">${x.res === 'W' ? 'ف' : x.res === 'D' ? 'ت' : 'خ'}</span>
          <span class="tn">${esc(x.oppAr)}</span><b>${x.gf} مقابل ${x.ga}</b><span class="muted small">${x.home ? 'أرضه' : 'خارج'}</span></div>`).join('')}
      </div>`).join('')}
    </div>
  </section>

  <div class="section"><a class="today-pill" href="/league/${l.slug}/">جدول ${esc(l.short || l.ar)} كاملاً</a></div>
</div>`;

  write(`match/${matchSlug(m)}/index.html`, page({
    title, desc: summary.replace(/<[^>]+>/g, '').slice(0, 155), path: `/match/${matchSlug(m)}/`, active: '/matches/', body,
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'SportsEvent',
      name: `${teamAr(m.home)} × ${teamAr(m.away)}`,
      startDate: `${m.date}T${m.timeCairo || m.time || '00:00'}:00+02:00`,
      eventStatus: 'https://schema.org/EventScheduled',
      sport: 'Football',
      competitor: [{ '@type': 'SportsTeam', name: teamAr(m.home) }, { '@type': 'SportsTeam', name: teamAr(m.away) }],
      superEvent: { '@type': 'SportsEvent', name: l.ar },
    },
  }));
}

for (const f of upcoming) matchPage(f);
for (const f of pendingRecent) matchPage(f);
for (const f of fastPlayed) matchPage(f);
for (const l of leagues) for (const m of l.matches) if ((m.played || isLive(m)) && pageDates.has(m.date)) matchPage({ ...m, league: l });

// ---------------------------------------------------------------- articles
const articlesIndexBody = `<div class="wrap">
  <h1 style="font-size:24px;margin-bottom:6px">مقالات</h1>
  <p class="muted" style="max-width:62ch">تحليلات وأدلة مكتوبة بالعربية اعتماداً على أرقام الموسم الحالي.</p>
  <div class="section"></div>
  <div class="article-list">${articles.map(articleCard).join('')}</div>
</div>`;
write('articles/index.html', page({
  title: 'مقالات وتحليلات', desc: 'تحليلات دوريات كرة القدم الأوروبية بالعربية: قراءة الجداول، صراع الهبوط، وأدلة المتابعة.',
  path: '/articles/', active: '/articles/', body: articlesIndexBody,
}));

for (const a of articles) {
  const body = `<div class="wrap"><article class="post">
    <nav class="crumbs muted small" style="margin-bottom:10px"><a href="/">الرئيسية</a> / <a href="/articles/">مقالات</a></nav>
    <span class="eyebrow">${esc(a.tag)}</span>
    <h1>${esc(a.title)}</h1>
    <div class="post-meta">${arDate(a.date)} · بقلم فريق لايف كورة</div>
    ${a.body}
  </article></div>`;
  write(`articles/${a.slug}/index.html`, page({
    title: a.title, desc: a.desc, path: `/articles/${a.slug}/`, active: '/articles/', body,
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'Article', headline: a.title,
      datePublished: a.date, inLanguage: 'ar', author: { '@type': 'Organization', name: SITE.name },
      publisher: { '@type': 'Organization', name: SITE.name },
    },
  }));
}

// ---------------------------------------------------------------- static pages
const aboutBody = `<div class="wrap"><div class="prose">
  <h1>عن لايف كورة</h1>
  <p>لايف كورة موقع عربي مستقل لمتابعة كرة القدم الأوروبية: نتائج المباريات، جداول الترتيب، المباريات القادمة، ومقالات تحليلية مكتوبة بالعربية.</p>
  <h2>ماذا نعرض؟</h2>
  <ul>
    <li>جداول ترتيب كاملة لثمانية دوريات: الإنجليزي الممتاز، البطولة الإنجليزي، الإسباني، الإيطالي، الألماني، الفرنسي، البرتغالي، والهولندي.</li>
    <li>نتائج المباريات الماضية والمباريات القادمة، بتوقيت القاهرة.</li>
    <li>صفحة لكل فريق فيها مركزه ونقاطه ونتائجه الأخيرة ومبارياته القادمة.</li>
    <li>مقالات تحليلية تعتمد على أرقام الموسم نفسه.</li>
  </ul>
  <h2>ما لا نعرضه</h2>
  <p>لا يعرض الموقع أي بث مباشر، ولا أي فيديو أو صورة متحركة للمباريات. كل المحتوى المرئي هنا أرقام ونصوص. أسماء الأندية وشعاراتها مملوكة لأصحابها، وتُستخدم هنا لأغراض التعريف فقط.</p>
  <h2>مصادر البيانات</h2>
  <p>بيانات النتائج والجداول تُجمع من مصادر بيانات كرة قدم عامة وتُحسب جداول الترتيب منها آلياً: النقاط، فارق الأهداف، الترتيب، والنتائج الأخيرة. تُحدَّث الصفحات دورياً، وقد تظهر النتائج بتأخير بعد نهاية المباريات.</p>
  <h2>من نحن</h2>
  <p>الموقع يديره فريق صغير في مصر، ويعمل بالعربية فقط. للتواصل: <a href="/contact/">صفحة الاتصال</a>.</p>
</div></div>`;
write('about/index.html', page({ title: 'من نحن', desc: 'لايف كورة: موقع عربي لمتابعة نتائج وجداول الدوريات الأوروبية، بدون بث أو فيديو.', path: '/about/', body: aboutBody }));

const privacyBody = `<div class="wrap"><div class="prose">
  <h1>سياسة الخصوصية</h1>
  <p>آخر تحديث: ${arDate(TODAY)}</p>
  <p>توضح هذه الصفحة ما نجمعه من بيانات عند زيارتك لموقع لايف كورة وكيف نستخدمه.</p>
  <h2>البيانات التي نجمعها</h2>
  <p>لا نطلب منك تسجيل حساب، ولا نطلب بريدك الإلكتروني لاستخدام الموقع. نجمع بيانات تقنية عامة عبر أدوات التحليل: الصفحات التي تزورها، نوع الجهاز والمتصفح، والبلد التقريبي. هذه البيانات مجمّعة ولا تُستخدم للتعرف عليك شخصياً.</p>
  <h2>ملفات تعريف الارتباط (Cookies)</h2>
  <p>يستخدم الموقع ملفات تعريف ارتباط ضرورية لتشغيل الصفحات. وعند تفعيل الإعلانات، قد يستخدم مزودو الإعلانات، بما في ذلك Google، ملفات تعريف ارتباط لعرض إعلانات مناسبة لك.</p>
  <h2>إعلانات Google</h2>
  <p>الموقع لا يعرض إعلانات ولا يستخدم ملفات تعريف ارتباط للإعلانات الشخصية، ولا يشارك بيانات الزوار مع أي شبكة إعلانية.</p>
  <h2>روابط لمواقع أخرى</h2>
  <p>قد تحتوي صفحاتنا على روابط لمواقع خارجية. لسنا مسؤولين عن سياسات الخصوصية أو المحتوى في تلك المواقع.</p>
  <h2>حقوقك</h2>
  <p>يمكنك مراسلتنا في أي وقت لطلب معلومات عن البيانات المتعلقة بزيارتك أو للاعتراض على استخدامها: <a href="/contact/">صفحة الاتصال</a>.</p>
</div></div>`;
write('privacy/index.html', page({ title: 'سياسة الخصوصية', desc: 'سياسة الخصوصية في لايف كورة: البيانات التي نجمعها، ملفات تعريف الارتباط، وإعلانات Google.', path: '/privacy/', body: privacyBody }));

const termsBody = `<div class="wrap"><div class="prose">
  <h1>شروط الاستخدام</h1>
  <p>آخر تحديث: ${arDate(TODAY)}</p>
  <p>باستخدامك موقع لايف كورة فإنك توافق على الشروط التالية.</p>
  <h2>طبيعة المحتوى</h2>
  <p>المحتوى المعروض للأغراض المعلوماتية فقط: نتائج، جداول، ومقالات. نبذل جهداً ليكون كل رقم صحيحاً، لكننا لا نضمن دقة البيانات في كل لحظة، وقد تختلف النتائج الرسمية عنها هنا. المرجع دائماً هو الجهة المنظمة للمسابقة.</p>
  <h2>الملكية الفكرية</h2>
  <p>المقالات والنصوص المنشورة هنا مكتوبة لموقع لايف كورة. أسماء الأندية والمسابقات وشعاراتها مملوكة لأصحابها. لا يجوز نسخ محتوى الموقع ونشره على موقع آخر دون إشارة واضحة إلى المصدر.</p>
  <h2>البث والفيديو</h2>
  <p>الموقع لا يوفر بثاً مباشراً ولا فيديو لأي مباراة، ولا روابط لمحتوى غير مرخّص. أي روابط خارجية تُعرض هي روابط لصفحات معلوماتية فقط.</p>
  <h2>حدود المسؤولية</h2>
  <p>لا يتحمل الموقع مسؤولية أي قرار يُتخذ بناءً على البيانات المعروضة، بما في ذلك القرارات المتعلقة بالمراهنات أو التوقعات الرياضية. الموقع لا يقدم نصائح مالية ولا يشجع على المراهنة.</p>
  <h2>التغييرات</h2>
  <p>قد نحدّث هذه الشروط من وقت لآخر، ويسري التحديث من تاريخ نشره على هذه الصفحة.</p>
</div></div>`;
write('terms/index.html', page({ title: 'شروط الاستخدام', desc: 'شروط استخدام موقع لايف كورة.', path: '/terms/', body: termsBody }));

const contactBody = `<div class="wrap"><div class="prose">
  <h1>اتصل بنا</h1>
  <p>لأي استفسار، تصحيح رقم أو نتيجة، أو ملاحظة على مقال، راسلنا على البريد التالي:</p>
  <p style="font-size:18px"><a href="mailto:${SITE.email}">${SITE.email}</a></p>
  <p>نقرأ الرسائل ونرد على ما يحتاج رداً، عادةً في غضون يومين عمل.</p>
  <h2>تصحيح بيانات</h2>
  <p>إذا لاحظت نتيجة أو ترتيباً غير صحيح، أرسل لنا رابط الصفحة واسم المباراة، وسنراجعها مع مصدر البيانات لدينا.</p>
</div></div>`;
write('contact/index.html', page({ title: 'اتصل بنا', desc: 'التواصل مع فريق لايف كورة وتصحيح البيانات.', path: '/contact/', body: contactBody }));

const notFoundBody = `<div class="wrap"><div class="prose">
  <h1>الصفحة غير موجودة</h1>
  <p>الرابط الذي فتحته غير متاح. جرّب من هنا:</p>
  <ul><li><a href="/">الرئيسية</a></li><li><a href="/matches/">مباريات اليوم</a></li><li><a href="/leagues/">الدوريات</a></li></ul>
</div></div>`;
write('404.html', page({ title: 'الصفحة غير موجودة', desc: 'الصفحة المطلوبة غير متاحة.', path: '/404.html', body: notFoundBody }));

// ---------------------------------------------------------------- news
// ---------------------------------------------------------------- live page
const liveBody = `<div class="wrap">
  <h1 style="font-size:24px;margin-bottom:6px">بث مباشر</h1>
  <p class="muted" style="max-width:64ch">مباريات الدوريات الخمسة الكبرى القادمة، ومع كل مباراة اسم القناة الناقلة فقط. لا نعرض بثاً ولا مشغّلات فيديو ولا روابط مشاهدة.</p>
  <div class="section"></div>
  <div class="card">
    ${liveMatches.length ? liveMatches.map(liveRow).join('') : '<div class="card-pad muted">لا توجد مباريات قادمة مسجلة حالياً في الدوريات الخمسة الكبرى.</div>'}
  </div>
  <p class="muted small" style="margin-top:14px">تُحدَّث أسماء القنوات يدوياً من إدارة الموقع. المباراة التي لم يُحدَّد لها ناقل تظهر برسالة «سيتم الإعلان عن القناة».</p>
</div>`;

write('live/index.html', page({
  title: 'بث مباشر — القنوات الناقلة',
  desc: 'مباريات الدوريات الخمسة الكبرى القادمة واسم القناة الناقلة لكل مباراة.',
  path: '/live/', active: '/live/', body: liveBody,
}));


// ---------------------------------------------------------------- data endpoints
// ---------------------------------------------------------------- kickoff guard
// One fixture, one kickoff time. Every page that shows a match must show the same
// Cairo time for it; if two pages ever disagree the build fails instead of shipping
// a site that tells a reader two different times for the same match.
function assertKickoffs() {
  const live = fs.readFileSync(path.join(DIST, 'live/index.html'), 'utf8');
  const matches = fs.readFileSync(path.join(DIST, 'matches/index.html'), 'utf8');
  const seen = new Map();   // slug -> [{page, text}]
  const add = (slug, page, text) => {
    if (!slug || !text) return;
    if (!seen.has(slug)) seen.set(slug, []);
    seen.get(slug).push({ page, text: String(text).trim() });
  };
  for (const m of live.matchAll(/<div class="live-row"[^>]*data-match="([^"]+)"[^>]*data-time="([^"]*)"/g)) {
    add(m[1], '/live/', fmtTime12(m[2]));
  }
  for (const a of matches.matchAll(/<a[^>]*href="[^"]*\/match\/([^/"]+)\/"[^>]*>([\s\S]*?)<\/a>/g)) {
    const ko = /<span class="kickoff">([^<]*)<\/span>/.exec(a[2]);
    if (ko) add(a[1], '/matches/', ko[1]);
  }
  const bad = [];
  for (const [slug, list] of seen) {
    const texts = new Set(list.map(x => x.text));
    if (texts.size > 1) bad.push({ slug, list });
  }
  if (bad.length) {
    for (const b of bad) console.error('KICKOFF DISAGREES ' + b.slug + ': ' + b.list.map(x => x.page + '=' + x.text).join(' vs '));
    throw new Error('kickoff times disagree between pages (' + bad.length + ' fixture(s))');
  }
  const compared = [...seen.values()].filter(l => l.length > 1).length;
  console.error('kickoff guard: ' + seen.size + ' fixtures indexed, ' + compared + ' shown on more than one page, all agreeing');
}
assertKickoffs();

const GEN_AT = new Date().toISOString();
const SEASON = '2026/27';
// Crests are optional: only 156 of the 212 clubs have a badge file (the ones football-data.org
// publishes). Emit an explicit null for the rest so an app never builds a path to a missing image
// and falls back to the letter monogram instead.
const crestFile = slug => path.join(DIST, 'assets/crests', slug + '.png');
const hasCrest = slug => { try { return fs.existsSync(crestFile(slug)); } catch (e) { return false; } };
const crestUrl = slug => hasCrest(slug) ? `${SITE.url}/assets/crests/${slug}.png` : null;
const teamObj = (name) => {
  const slug = slugify(name);
  return { name, name_ar: teamAr(name), slug, url: `${SITE.url}/team/${slug}/`, crest: crestUrl(slug) };
};
const matchStatus = m => isLive(m) ? 'live' : m.played ? 'finished' : (m.date === TODAY ? 'today' : (m.date > TODAY ? 'scheduled' : 'pending'));

writeRaw('data/leagues.json', JSON.stringify({
  generated_at: GEN_AT, season: SEASON,
  leagues: leagues.map(l => ({ id: l.div, name_ar: l.ar, name_en: l.en, slug: l.slug, country: l.country, teams: l.standings.length, url: `${SITE.url}/league/${l.slug}/` })),
}, null, 1));

for (const l of leagues) {
  writeRaw(`data/standings/${l.slug}.json`, JSON.stringify({
    generated_at: GEN_AT, season: SEASON,
    league: { id: l.div, name_ar: l.ar, slug: l.slug, url: `${SITE.url}/league/${l.slug}/` },
    table: l.standings.map(r => ({
      rank: r.rank, team: teamObj(r.name), played: r.p, won: r.w, drawn: r.d, lost: r.l,
      goals_for: r.gf, goals_against: r.ga, goal_diff: r.gd, points: r.pts, form: r.form5,
    })),
  }, null, 1));
}

const WIN_FROM = isoAdd(TODAY, -7), WIN_TO = isoAdd(TODAY, 14);
const byDate = {};
for (const m of [...resultsAll, ...upcoming, ...pendingRecent]) {
  if (m.date < WIN_FROM || m.date > WIN_TO) continue;
  (byDate[m.date] = byDate[m.date] || []).push(m);
}
const dateKeys = Object.keys(byDate).sort();
writeRaw('data/fixtures.json', JSON.stringify({
  generated_at: GEN_AT, season: SEASON, timezone: 'Africa/Cairo', timezone_note: 'kickoff is Cairo time; kickoff_local is the stadium local time', today: TODAY,
  window: { from: WIN_FROM, to: WIN_TO },
  days: dateKeys.map(d => ({
    date: d,
    matches: byDate[d]
      .sort((a, b) => (a.timeCairo || a.time || '').localeCompare(b.timeCairo || b.time || ''))
      .map(m => ({
        slug: matchSlug(m), league_slug: m.league ? m.league.slug : (DIV_BY_CODE[m.div] || {}).slug || '',
        league_name: m.league ? m.league.ar : (DIV_BY_CODE[m.div] || {}).ar || '',
        home: teamObj(m.home), away: teamObj(m.away),
        date: m.date, kickoff: m.timeCairo || m.time || '', kickoff_display: fmtTime12(m.timeCairo || m.time),
        kickoff_local: m.time || '', kickoff_local_display: fmtTime12(m.time), status: matchStatus(m),
        score: m.played ? { home: m.hg, away: m.ag } : (isLive(m) ? liveScore(m) : null),
        url: `${SITE.url}/match/${matchSlug(m)}/`,
      })),
  })),
}, null, 1));

const watchOf = (m) => {
  const b = (broadcasts.matches || {})[matchSlug(m)];
  const manual = b && b.channel ? String(b.channel).trim() : '';
  const ch = manual || rightsFor(m.div);
  if (!ch && !(b && b.url)) return null;
  return { channel: ch, url: (b && b.url) || null, source: manual ? 'manual' : (ch ? 'competition' : null) };
};

for (const m of [...resultsAll, ...upcoming, ...pendingRecent]) {
  if (!generated.has(matchSlug(m))) continue;
  const l = m.league;
  writeRaw(`data/matches/${matchSlug(m)}.json`, JSON.stringify({
    generated_at: GEN_AT, season: SEASON, slug: matchSlug(m),
    league: l ? { id: l.div, name_ar: l.ar, slug: l.slug } : null,
    home: teamObj(m.home), away: teamObj(m.away),
    date: m.date, kickoff: m.timeCairo || m.time || '', kickoff_display: fmtTime12(m.timeCairo || m.time),
    kickoff_local: m.time || '', kickoff_local_display: fmtTime12(m.time), kickoff_iso: m.utcInstant || kickoffUtc(m.date, m.time, m.div),
    status: matchStatus(m),
    referee: refereeFor(m) || null, matchday: matchdayFor(m), channel: channelFor(matchSlug(m), m.div) || null,
    venue: venueFor(slugify(m.home)) || null,
    score: m.played ? { home: m.hg, away: m.ag } : (isLive(m) ? liveScore(m) : null),
    halftime: (m.hthg != null && m.htag != null) ? { home: m.hthg, away: m.htag } : null,
    stats: (m.hs != null || m.hxg != null) ? {
      xg: (m.hxg != null) ? { home: m.hxg, away: m.axg } : null,
      shots: { home: m.hs, away: m.as }, on_target: { home: m.hst, away: m.ast }, corners: { home: m.hc, away: m.ac },
      fouls: (m.hf != null) ? { home: m.hf, away: m.af } : null,
      yellow: (m.hy != null) ? { home: m.hy, away: m.ay } : null,
      red: (m.hr != null) ? { home: m.hr, away: m.ar } : null,
    } : null,
    watch: watchOf(m),
    url: `${SITE.url}/match/${matchSlug(m)}/`,
  }, null, 1));
}

// fd.js paints the scorers block in the browser, so the Arabic club name has to
// travel with the team data it already reads: add name_ar to data/fd.json.
try {
  const fdPath = path.join(DIST, 'data/fd.json');
  const fd = JSON.parse(fs.readFileSync(fdPath, 'utf8'));
  let fdChanged = false;
  // feed short names differ from the map keys (Leeds United, Alaves, Angers SCO,
  // Barca...): normalise before looking up, plus an explicit alias for the few that
  // share no letters with their map key. Unmapped stays null on purpose.
  const strip = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const AR = new Map();
  for (const [k, v] of Object.entries(TEAMS_AR)) { AR.set(strip(k), v); AR.set(strip(k).toLowerCase(), v); }
  const ALIAS = { 'barca': 'Barcelona', 'az': 'AZ Alkmaar', 'amadora': 'Estrela', 'braga': 'Sp Braga', 'espanyol': 'Espanol', 'sporting': 'Sp Lisbon', 'sporting cp': 'Sp Lisbon', 'sl benfica': 'Benfica', 'leeds united': 'Leeds', 'psg': 'Paris SG', 'psv': 'PSV Eindhoven', 'stade rennais': 'Rennes', 'wolverhampton': 'Wolves' };
  const drop = /\b(fc|cf|sco|sad|sc|ac|fk|sk|club|1907|1905|1904|1906|1903|1899|05|04)\b/gi;
  const look = name => {
    const base = strip(name).trim();
    const cands = [base, base.toLowerCase(), base.replace(drop, ' ').replace(/\s+/g, ' ').trim(), (ALIAS[base.toLowerCase()] || '')];
    for (const c of cands) {
      if (!c) continue;
      const hit = AR.get(c) || AR.get(strip(c)) || AR.get(c.toLowerCase());
      if (hit) return hit;
    }
    return null;
  };
  for (const t of Object.values(fd.teams || {})) {
    const ar = look(t.short) || look(t.apiName) || null;
    if (ar && t.name_ar !== ar) { t.name_ar = ar; fdChanged = true; }
  }
  if (fdChanged) fs.writeFileSync(fdPath, JSON.stringify(fd, null, 1));
} catch (e) { console.log('fd.json name_ar: skipped (' + e.message + ')'); }

// Older match JSON files are not rebuilt on every run (their page may no longer be
// generated), so bring them back in step with the current team map and crest files:
// a stale file would otherwise serve an old Arabic name or a null crest to the app.
for (const f of fs.readdirSync(path.join(DIST, 'data/matches'))) {
  if (!f.endsWith('.json')) continue;
  const rel = `data/matches/${f}`;
  let d;
  try { d = JSON.parse(fs.readFileSync(path.join(DIST, rel), 'utf8')); } catch { continue; }
  let changed = false;
  for (const side of ['home', 'away']) {
    const t = d[side];
    if (!t || !t.name) continue;
    const ar = teamAr(t.name);
    if (ar && t.name_ar !== ar) { t.name_ar = ar; changed = true; }
    const c = crestUrl(t.slug || slugify(t.name));
    if ((t.crest || null) !== c) { t.crest = c; changed = true; }
  }
  if (changed) writeRaw(rel, JSON.stringify(d, null, 1));
}

for (const l of leagues) {
  for (const r of l.standings) {
    const teamUp = upcomingFor(l).filter(f => f.home === r.name || f.away === r.name).slice(0, 5);
    const recent = r.results.slice(-6).reverse();
    writeRaw(`data/teams/${slugify(r.name)}.json`, JSON.stringify({
      generated_at: GEN_AT, season: SEASON, slug: slugify(r.name),
      name: r.name, name_ar: r.ar, url: `${SITE.url}/team/${slugify(r.name)}/`, crest: crestUrl(slugify(r.name)),
      league: { id: l.div, name_ar: l.ar, slug: l.slug },
      standing: { rank: r.rank, points: r.pts, played: r.p, won: r.w, drawn: r.d, lost: r.l, goals_for: r.gf, goals_against: r.ga, goal_diff: r.gd, form: r.form5 },
      recent: recent.map(x => ({ date: x.date, opponent: teamObj(x.opp), home: x.home, goals_for: x.gf, goals_against: x.ga, result: x.res })),
      next: teamUp.map(f => ({ slug: matchSlug(f), date: f.date, kickoff: f.timeCairo || f.time || '', kickoff_display: fmtTime12(f.timeCairo || f.time), home: teamObj(f.home), away: teamObj(f.away), url: `${SITE.url}/match/${matchSlug(f)}/` })),
    }, null, 1));
  }
}

// news.json mirrors whatever the live /news/ page shows, in page order
function stripTags(html) {
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}
let newsItems = null;
try {
  const newsHtml = fs.readFileSync(path.join(DIST, 'news/index.html'), 'utf8');
  const blocks = newsHtml.split('<article class="card card-pad news-item"').slice(1);
  newsItems = blocks.map(b => {
    const id = (b.match(/id="([^"]+)"/) || [])[1] || '';
    const kicker = stripTags((b.match(/class="news-kicker">([\s\S]*?)<\/div>/) || [])[1] || '');
    const title = stripTags((b.match(/class="news-title">([\s\S]*?)<\/h2>/) || [])[1] || '');
    const body = stripTags((b.match(/class="news-body">([\s\S]*?)<\/div>\s*<div class="news-source"/) || [])[1] || '');
    const src = (b.match(/class="news-source">[\s\S]*?<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/) || []);
    const dateMatch = kicker.match(/(\d{4})$/);
    return {
      id, title, kicker,
      league: kicker.split('·')[0].trim(),
      date: dateMatch ? dateMatch[1] : null,
      source: { name: stripTags(src[2] || ''), url: src[1] || '' },
      body_text: body,
      url: `${SITE.url}/news/#${id}`,
    };
  }).filter(x => x.id && x.title);
} catch (e) { newsItems = null; }

writeRaw('data/news.json', JSON.stringify({
  generated_at: GEN_AT, season: SEASON,
  source: newsItems ? 'page' : 'generated',
  note: 'نفس ترتيب صفحة /news/ كما هي منشورة. الأخبار المخزنة في قاعدة البيانات تُقرأ من الموقع مباشرة، وهذه نسخة ثابتة للقراءة السريعة.',
  items: newsItems || news.map(n => ({
    id: n.id, title: n.title, league: n.league, date: n.date,
    source: { name: n.sourceName, url: n.sourceUrl },
    body_text: stripTags(n.body),
    url: `${SITE.url}/news/#${n.id}`,
  })),
}, null, 1));

// ---------------------------------------------------------------- assets & files
copy('static/style.css', 'assets/style.css');
for (const f of fs.readdirSync('static/fonts').filter(f => f.endsWith('.woff2'))) copy('static/fonts/' + f, 'assets/fonts/' + f);

fs.writeFileSync(path.join(DIST, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0f7a3d"/><circle cx="32" cy="32" r="18" fill="none" stroke="#fff" stroke-width="3"/><path d="M32 19l9 6.5-3.5 10.5h-11L23 25.5z" fill="#fff"/><path d="M32 9v10M12 25l11 3M52 25l-11 3M18 55l8-8M46 55l-8-8" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>`);

fs.writeFileSync(path.join(DIST, 'ads.txt'), `# لايف كورة\n# بعد الموافقة على AdSense، ضع سطر الناشر هنا بالشكل التالي (مع استبدال pub-XXXX بمعرّفك):\n# google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0\n`);

fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE.url}/sitemap.xml\n`);

const urls = ['/', '/matches/', '/live/', '/news/', '/leagues/', '/articles/', '/about/', '/privacy/', '/terms/', '/contact/']
  .concat(leagues.map(l => `/league/${l.slug}/`))
  .concat(leagues.flatMap(l => l.standings.map(r => `/team/${slugify(r.name)}/`)))
  .concat([...generated].map(s => `/match/${s}/`))
  .concat(cupPages.map(c => `/cup/${c.slug}/`))
  .concat(articles.map(a => `/articles/${a.slug}/`));

fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `<url><loc>${SITE.url}${u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}
</urlset>`);

// ---------------------------------------------------------------- prose guard
// A score written as "3 - 1" inside an Arabic sentence reads backwards. Fail loudly.
try {
  const { execFileSync } = await import('node:child_process');
  execFileSync(process.execPath, ['scripts/news-prose.mjs', '--check'], { stdio: 'inherit', cwd: DIST });
} catch (e) {
  console.error('prose check failed: a score inside Arabic text still uses a dash');
  process.exitCode = 1;
}

// ---------------------------------------------------------------- keep tools/ in step
// CI builds from tools/, so the copy there must always be this exact source. Syncing at the
// end of every build means the published builder can never drift from what produced the pages.
try {
  const srcFiles = [['build.mjs', 'build.mjs'], ['fetch-data.mjs', 'fetch-data.mjs']];
  for (const [from, to] of srcFiles) {
    if (fs.existsSync(from)) {
      fs.mkdirSync(path.join(DIST, 'tools'), { recursive: true });
      fs.copyFileSync(from, path.join(DIST, 'tools', to));
    }
  }
  for (const f of fs.readdirSync('lib')) {
    if (!f.endsWith('.mjs')) continue;
    fs.mkdirSync(path.join(DIST, 'tools/lib'), { recursive: true });
    fs.copyFileSync(path.join('lib', f), path.join(DIST, 'tools/lib', f));
  }
  const copyTree = (from, to) => {
    fs.mkdirSync(to, { recursive: true });
    for (const e of fs.readdirSync(from, { withFileTypes: true })) {
      const a = path.join(from, e.name), b = path.join(to, e.name);
      if (e.isDirectory()) copyTree(a, b);
      else fs.copyFileSync(a, b);
    }
  };
  if (fs.existsSync('static')) copyTree('static', path.join(DIST, 'tools/static'));
} catch (e) {
  console.error('tools sync failed: ' + e.message);
}

const toml = ['[build]', '  publish = "."', '', '[functions]', '  directory = "netlify/functions"', ''];
for (const l of leagues) {
  toml.push('[[redirects]]', `  from = "/api/${l.div}.csv"`, `  to = "https://www.football-data.co.uk/mmz4281/2627/${l.div}.csv"`, '  status = 200', '  force = true', '');
}
toml.push('[[redirects]]', '  from = "/api/fixtures.csv"', '  to = "https://www.football-data.co.uk/fixtures.csv"', '  status = 200', '  force = true', '');
toml.push('[[redirects]]', '  from = "/*"', '  to = "/404.html"', '  status = 404', '');
fs.writeFileSync(path.join(DIST, 'netlify.toml'), toml.join('\n'));

fs.writeFileSync(path.join(DIST, '_headers'), `/data/*
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=300
/assets/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/*.html
  Cache-Control: public, max-age=0, must-revalidate
/
  Cache-Control: public, max-age=0, must-revalidate
/*
  Cache-Control: public, max-age=0, must-revalidate
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
`);

console.log(JSON.stringify({
  today: TODAY, leagues: leagues.length, teams: totalTeams,
  matches: leagues.reduce((s, l) => s + l.matches.length, 0),
  matchPages: generated.size, articlePages: articles.length, urls: urls.length,
  assetTokens: ASSET_V, tokenCensus: (() => {
    const c = { app: {}, fd: {} };
    const walk = (dir, depth) => {
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const e of entries) {
        if (e.name === '.git') continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory() && depth < 3) walk(full, depth + 1);
        else if (e.name.endsWith('.html')) {
          let t = ''; try { t = fs.readFileSync(full, 'utf8'); } catch (err) { continue; }
          const a = /assets\/app\.js\?v=([^"'&\s]+)/.exec(t); if (a) c.app[a[1]] = (c.app[a[1]] || 0) + 1;
          const f = /assets\/fd\.js\?v=([^"'&\s]+)/.exec(t); if (f) c.fd[f[1]] = (c.fd[f[1]] || 0) + 1;
        }
      }
    };
    walk(DIST, 0);
    return c;
  })(),
  todayMatches: todayMatches.length, upcoming: upcoming.length,
}));
