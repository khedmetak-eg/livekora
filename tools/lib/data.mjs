import fs from 'node:fs';
import path from 'node:path';

export const DIVISIONS = [
  { div: 'E0', slug: 'england-premier-league', ar: 'الدوري الإنجليزي الممتاز', short: 'البريميرليغ', en: 'Premier League', country: 'إنجلترا', countryEn: 'England', season: '2026/27' },
  { div: 'SP1', slug: 'spain-la-liga', ar: 'الدوري الإسباني', short: 'لا ليغا', en: 'LaLiga', country: 'إسبانيا', countryEn: 'Spain', season: '2026/27' },
  { div: 'I1', slug: 'italy-serie-a', ar: 'الدوري الإيطالي', short: 'سيري آ', en: 'Serie A', country: 'إيطاليا', countryEn: 'Italy', season: '2026/27' },
  { div: 'D1', slug: 'germany-bundesliga', ar: 'الدوري الألماني', short: 'بوندسليغا', en: 'Bundesliga', country: 'ألمانيا', countryEn: 'Germany', season: '2026/27' },
  { div: 'F1', slug: 'france-ligue-1', ar: 'الدوري الفرنسي', short: 'ليغ 1', en: 'Ligue 1', country: 'فرنسا', countryEn: 'France', season: '2026/27' },
  { div: 'P1', slug: 'portugal-primeira-liga', ar: 'الدوري البرتغالي', short: 'بريميرا ليغا', en: 'Primeira Liga', country: 'البرتغال', countryEn: 'Portugal', season: '2026/27' },
  { div: 'N1', slug: 'netherlands-eredivisie', ar: 'الدوري الهولندي', short: 'إريديفيزي', en: 'Eredivisie', country: 'هولندا', countryEn: 'Netherlands', season: '2026/27' },
  { div: 'E1', slug: 'england-championship', ar: 'دوري البطولة الإنجليزي', short: 'التشامبيونشيب', en: 'Championship', country: 'إنجلترا', countryEn: 'England', season: '2026/27' },
  { div: 'T1', slug: 'turkey-super-lig', ar: 'الدوري التركي', short: 'السوبر ليغ', en: 'Süper Lig', country: 'تركيا', countryEn: 'Turkey', season: '2026/27' },
];

export const DIV_BY_CODE = Object.fromEntries(DIVISIONS.map(d => [d.div, d]));

// ---- team names (Arabic) -------------------------------------------------
export const TEAMS_AR = {
  // England
  'Arsenal': 'أرسنال', 'Aston Villa': 'أستون فيلا', 'Bournemouth': 'بورنموث', 'Brentford': 'برينتفورد',
  'Brighton': 'برايتون', 'Chelsea': 'تشيلسي', 'Coventry': 'كوفنتري سيتي', 'Crystal Palace': 'كريستال بالاس',
  'Everton': 'إيفرتون', 'Fulham': 'فولهام', 'Hull': 'هال سيتي', 'Ipswich': 'إبسويتش تاون', 'Leeds': 'ليدز يونايتد',
  'Liverpool': 'ليفربول', 'Man City': 'مانشستر سيتي', 'Man United': 'مانشستر يونايتد', 'Newcastle': 'نيوكاسل يونايتد',
  "Nott'm Forest": 'نوتنغهام فورست', 'Sunderland': 'سندرلاند', 'Tottenham': 'توتنهام',
  'Birmingham': 'برمنغهام', 'Blackburn': 'بلاكبيرن روفرز', 'Bolton': 'بولتون', 'Bristol City': 'بريستول سيتي',
  'Burnley': 'بيرنلي', 'Cardiff': 'كارديف سيتي', 'Charlton': 'تشارلتون', 'Derby': 'ديربي كاونتي', 'Lincoln': 'لينكولن',
  'Middlesbrough': 'ميدلسبره', 'Millwall': 'ميلوول', 'Norwich': 'نورويتش سيتي', 'Portsmouth': 'بورتسموث',
  'Preston': 'بريستون', 'QPR': 'كوينز بارك رينجرز', 'Sheffield United': 'شيفيلد يونايتد', 'Southampton': 'ساوثهامبتون',
  'Stoke': 'ستوك سيتي', 'Swansea': 'سوانزي سيتي', 'Watford': 'واتفورد', 'West Brom': 'وست بروميتش', 'West Ham': 'وست هام',
  'Wolves': 'وولفرهامبتون', 'Wrexham': 'ريكسهام',
  // Spain
  'Alaves': 'ألافيس', 'Ath Bilbao': 'أتلتيك بلباو', 'Ath Madrid': 'أتلتيكو مدريد', 'Barcelona': 'برشلونة',
  'Betis': 'ريال بيتيس', 'Celta': 'سيلتا فيغو', 'Elche': 'إلتشي', 'Espanol': 'إسبانيول', 'Getafe': 'خيتافي',
  'La Coruna': 'ديبورتيفو لاكورونيا', 'Levante': 'ليفانتي', 'Malaga': 'مالقا', 'Osasuna': 'أوساسونا',
  'Real Madrid': 'ريال مدريد', 'Santander': 'راسينغ سانتاندير', 'Sevilla': 'إشبيلية', 'Sociedad': 'ريال سوسيداد',
  'Valencia': 'فالنسيا', 'Vallecano': 'رايو فاييكانو', 'Villarreal': 'فياريال',
  // Germany
  'Augsburg': 'أوغسبورغ', 'Bayern Munich': 'بايرن ميونخ', 'Dortmund': 'بوروسيا دورتموند',
  'Ein Frankfurt': 'أينتراخت فرانكفورت', 'Elversberg': 'إلفرسبيرغ', 'FC Koln': 'كولن', 'Freiburg': 'فرايبورغ',
  'Hamburg': 'هامبورغ', 'Hoffenheim': 'هوفنهايم', 'Leverkusen': 'باير ليفركوزن', "M'gladbach": 'بوروسيا مونشنغلادباخ',
  'Mainz': 'ماينز', 'Paderborn': 'بادربورن', 'RB Leipzig': 'لايبزيغ', 'Schalke 04': 'شالكه', 'Stuttgart': 'شتوتغارت',
  'Union Berlin': 'يونيون برلين', 'Werder Bremen': 'فيردر بريمن',
  // Italy
  'Atalanta': 'أتالانتا', 'Bologna': 'بولونيا', 'Cagliari': 'كالياري', 'Como': 'كومو', 'Fiorentina': 'فيورنتينا',
  'Frosinone': 'فروزينوني', 'Genoa': 'جنوى', 'Inter': 'إنتر ميلان', 'Juventus': 'يوفنتوس', 'Lazio': 'لاتسيو',
  'Lecce': 'ليتشي', 'Milan': 'ميلان', 'Monza': 'مونزا', 'Napoli': 'نابولي', 'Parma': 'بارما', 'Roma': 'روما',
  'Sassuolo': 'ساسولو', 'Torino': 'تورينو', 'Udinese': 'أودينيزي', 'Venezia': 'فينيسيا',
  // France
  'Angers': 'أنجيه', 'Auxerre': 'أوكسير', 'Brest': 'بريست', 'Le Havre': 'لوهافر', 'Le Mans': 'لومان', 'Lens': 'لانس',
  'Lille': 'ليل', 'Lorient': 'لوريان', 'Lyon': 'ليون', 'Marseille': 'مارسيليا', 'Monaco': 'موناكو', 'Nice': 'نيس',
  'Paris FC': 'باريس إف سي', 'Paris SG': 'باريس سان جيرمان', 'Rennes': 'رين', 'Strasbourg': 'ستراسبورغ',
  'Toulouse': 'تولوز', 'Troyes': 'تروا',
  // Netherlands
  'AZ Alkmaar': 'ألكمار', 'Ajax': 'أياكس', 'Cambuur': 'كامبور', 'Den Haag': 'دن هاخ', 'Excelsior': 'إكسلسيور',
  'Feyenoord': 'فينورد', 'For Sittard': 'فورتونا سيتارد', 'Go Ahead Eagles': 'غو أهيد إيغلز', 'Groningen': 'خرونينغن',
  'Heerenveen': 'هيرينفين', 'Nijmegen': 'نيميغن', 'PSV Eindhoven': 'آيندهوفن', 'Sparta Rotterdam': 'سبارتا روتردام',
  'Telstar': 'تيلستار', 'Twente': 'تفينتي', 'Utrecht': 'أوترخت', 'Willem II': 'فيليم الثاني', 'Zwolle': 'زفوله',
  // Portugal
  'Academico Viseu': 'أكاديميكو فيزيو', 'Alverca': 'ألفيركا', 'Arouca': 'أروكا', 'Benfica': 'بنفيكا',
  'Casa Pia': 'كازا بيا', 'Estoril': 'إستوريل', 'Estrela': 'إستريلا', 'Famalicao': 'فاماليكاو',
  'Gil Vicente': 'جيل فيسنتي', 'Guimaraes': 'فيتوريا غيماريش', 'Maritimo': 'ماريتيمو', 'Moreirense': 'موريرينسي',
  'Nacional': 'ناسيونال', 'Porto': 'بورتو', 'Rio Ave': 'ريو أفي', 'Santa Clara': 'سانتا كلارا', 'Sp Braga': 'براغا',
  'Sp Lisbon': 'سبورتينغ لشبونة',
  // Turkey
  'Alanyaspor': 'ألانيا سبور', 'Amedspor': 'أمد سبور', 'Besiktas': 'بشكتاش', 'Buyuksehyr': 'باشاك شهير',
  'Corum': 'تشوروم سبور', 'Erzurumspor': 'أرضروم سبور', 'Eyupspor': 'إيوب سبور', 'Fenerbahce': 'فنربخشة',
  'Galatasaray': 'غلطة سراي', 'Gaziantep': 'غازي عنتاب', 'Genclerbirligi': 'غنتشلربيرليغي', 'Goztep': 'غوزتبه',
  'Kasimpasa': 'قاسم باشا', 'Kocaelispor': 'كوجالي سبور', 'Konyaspor': 'قونية سبور', 'Rizespor': 'ريزة سبور',
  'Samsunspor': 'سامسون سبور', 'Trabzonspor': 'طرابزون سبور',
  // Germany — 2. Bundesliga
  '1. FC Heidenheim 1846': 'هايدنهايم', '1. FC Kaiserslautern': 'كايزرسلاوترن', '1. FC Magdeburg': 'ماغديبورغ',
  '1. FC Nürnberg': 'نورنبرغ', 'DSC Arminia Bielefeld': 'أرمينيا بيليفيلد', 'Dynamo Dresden': 'دينامو دريسدن',
  'Eintracht Braunschweig': 'أينتراخت براونشفايغ', 'Energie Cottbus': 'إنرجي كوتبوس', 'FC St. Pauli': 'سانت باولي',
  'Hannover 96': 'هانوفر 96', 'Hertha BSC': 'هيرتا برلين', 'Holstein Kiel': 'هولشتاين كيل', 'Karlsruher SC': 'كارلسروه',
  'SV Darmstadt 98': 'دارمشتات 98', 'SpVgg Greuther Fürth': 'غرويتر فورت', 'VfL Bochum': 'بوخوم',
  'VfL Osnabrück': 'أوسنابروك', 'VfL Wolfsburg': 'فولفسبورغ',
  // Germany — 3. Liga
  '1. FC Saarbrücken': 'ساربروكن', 'Alemannia Aachen': 'ألمانيا آخن', 'FC Ingolstadt 04': 'إنغولشتات',
  'Fortuna Düsseldorf': 'فورتونا دوسلدورف', 'Fortuna Köln': 'فورتونا كولن', 'Hansa Rostock': 'هانزا روستوك',
  'Jahn Regensburg': 'يان ريغنسبورغ', 'MSV Duisburg': 'دويسبورغ', 'Preußen Münster': 'برويسن مونستر',
  'Rot-Weiss Essen': 'روت فايس إيسن', 'SC Verl': 'فيرل', 'SG Sonnenhof Großaspach': 'زوننهوف غروساسباخ',
  'SV Meppen': 'ميبين', 'SV Waldhof Mannheim': 'فالدوف مانهايم', 'SV Wehen Wiesbaden': 'فيهن فيسبادن',
  'TSG 1899 Hoffenheim II': 'هوفنهايم 2', 'TSV Havelse': 'هافيلزه', 'VfB Stuttgart II': 'شتوتغارت 2',
  'Viktoria Köln': 'فيكتوريا كولن', 'Würzburger Kickers': 'فورتسبورغر كيكرز',
  // Germany — cup names
  'FC Bayern München': 'بايرن ميونخ', 'Borussia Dortmund': 'بوروسيا دورتموند', 'RB Leipzig': 'لايبزيغ',
  'Bayer 04 Leverkusen': 'باير ليفركوزن', 'Borussia Mönchengladbach': 'بوروسيا مونشنغلادباخ', 'Eintracht Frankfurt': 'أينتراخت فرانكفورت',
  'FC Augsburg': 'أوغسبورغ', 'SC Freiburg': 'فرايبورغ', 'SV Werder Bremen': 'فيردر بريمن', 'VfB Stuttgart': 'شتوتغارت',
  '1. FC Köln': 'كولن', '1. FC Union Berlin': 'يونيون برلين', '1. FSV Mainz 05': 'ماينز', 'FC Schalke 04': 'شالكه',
  'Hamburger SV': 'هامبورغ', 'SC Paderborn 07': 'بادربورن', 'SV 07 Elversberg': 'إلفرسبيرغ', 'TSG Hoffenheim': 'هوفنهايم',
  'TSV 1860 München': 'ميونخ 1860', 'Erzgebirge Aue': 'إرتسغبيرغه أوه',
};

export const teamAr = n => TEAMS_AR[n] || n;

export function slugify(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// ---- CSV ---------------------------------------------------------------
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', inQ = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c === '\r') { /* skip */ }
    else field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift().map(h => h.trim());
  return rows.filter(r => r.length > 3 && r[0]).map(r => {
    const o = {};
    header.forEach((h, i) => { o[h] = (r[i] ?? '').trim(); });
    return o;
  });
}

export function loadDivision(code) {
  const file = path.join('data/csv', code + '.csv');
  const rows = parseCsv(fs.readFileSync(file, 'utf8'));
  const matches = rows.map(r => {
    const [d, m, y] = r.Date.split('/').map(Number);
    const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const hg = r.FTHG === '' ? null : Number(r.FTHG);
    const ag = r.FTAG === '' ? null : Number(r.FTAG);
    return {
      div: code, date, time: r.Time || '', home: r.HomeTeam, away: r.AwayTeam,
      referee: (r.Referee || '').trim(),
      hg, ag, played: hg !== null && ag !== null,
      hthg: r.HTHG === '' ? null : Number(r.HTHG), htag: r.HTAG === '' ? null : Number(r.HTAG),
      hs: r.HS ? Number(r.HS) : null, as: r.AS ? Number(r.AS) : null,
      hst: r.HST ? Number(r.HST) : null, ast: r.AST ? Number(r.AST) : null,
      hc: r.HC ? Number(r.HC) : null, ac: r.AC ? Number(r.AC) : null,
      hf: r.HF ? Number(r.HF) : null, af: r.AF ? Number(r.AF) : null,
      hy: r.HY ? Number(r.HY) : null, ay: r.AY ? Number(r.AY) : null,
      hr: r.HR ? Number(r.HR) : null, ar: r.AR ? Number(r.AR) : null,
      hxg: r.HxG ? Number(r.HxG) : null, axg: r.AxG ? Number(r.AxG) : null,
    };
  }).filter(m => m.home && m.away);
  return matches;
}

export function loadFixtures() {
  const rows = parseCsv(fs.readFileSync(path.join('data/csv/fixtures.csv'), 'utf8'));
  return rows.map(r => {
    const [d, m, y] = (r.Date || '').split('/').map(Number);
    if (!y) return null;
    return {
      div: r.Div, date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      time: r.Time || '', home: r.HomeTeam, away: r.AwayTeam, hg: null, ag: null, played: false,
      referee: (r.Referee || '').trim(),
    };
  }).filter(Boolean);
}

// ---- standings ---------------------------------------------------------
export function computeStandings(matches) {
  const t = new Map();
  const get = name => {
    if (!t.has(name)) t.set(name, {
      name, ar: teamAr(name), p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0,
      form: [], homeW: 0, homeD: 0, homeL: 0, awayW: 0, awayD: 0, awayL: 0,
      cs: 0, failed: 0, results: [],
    });
    return t.get(name);
  };
  const played = matches.filter(m => m.played).sort((a, b) => a.date.localeCompare(b.date));
  for (const m of played) {
    const h = get(m.home), a = get(m.away);
    h.p++; a.p++;
    h.gf += m.hg; h.ga += m.ag;
    a.gf += m.ag; a.ga += m.hg;
    if (m.ag === 0) h.cs++;
    if (m.hg === 0) a.cs++;
    if (m.hg > m.ag) {
      h.w++; h.pts += 3; a.l++; h.homeW++; a.awayL++;
      h.form.push('W'); a.form.push('L');
      h.results.push({ date: m.date, opp: m.away, oppAr: teamAr(m.away), gf: m.hg, ga: m.ag, home: true, res: 'W' });
      a.results.push({ date: m.date, opp: m.home, oppAr: teamAr(m.home), gf: m.ag, ga: m.hg, home: false, res: 'L' });
    } else if (m.hg < m.ag) {
      a.w++; a.pts += 3; h.l++; a.awayW++; h.homeL++;
      a.form.push('W'); h.form.push('L');
      a.results.push({ date: m.date, opp: m.home, oppAr: teamAr(m.home), gf: m.ag, ga: m.hg, home: false, res: 'W' });
      h.results.push({ date: m.date, opp: m.away, oppAr: teamAr(m.away), gf: m.hg, ga: m.ag, home: true, res: 'L' });
    } else {
      h.d++; a.d++; h.pts++; a.pts++; h.homeD++; a.awayD++;
      h.form.push('D'); a.form.push('D');
      h.results.push({ date: m.date, opp: m.away, oppAr: teamAr(m.away), gf: m.hg, ga: m.ag, home: true, res: 'D' });
      a.results.push({ date: m.date, opp: m.home, oppAr: teamAr(m.home), gf: m.ag, ga: m.hg, home: false, res: 'D' });
    }
  }
  const arr = [...t.values()];
  for (const r of arr) {
    r.gd = r.gf - r.ga;
    r.form5 = r.form.slice(-5);
    r.ppg = r.p ? (r.pts / r.p) : 0;
  }
  arr.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name));
  arr.forEach((r, i) => { r.rank = i + 1; });
  return arr;
}

// ---- kickoff time zones -------------------------------------------------
const TZ_BY_DIV = { E0: 'Europe/London', E1: 'Europe/London', P1: 'Europe/Lisbon', T1: 'Europe/Istanbul', BL2: 'Europe/Berlin', BL3: 'Europe/Berlin' };
const TZ_DEFAULT = 'Europe/Paris';

function zonedWallToUtc(dateStr, timeStr, tz) {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [hh, mi] = (timeStr || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, hh || 0, mi || 0);
  const dtf = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const parts = {};
  for (const p of dtf.formatToParts(new Date(guess))) parts[p.type] = p.value;
  const asZone = Date.UTC(+parts.year, +parts.month - 1, +parts.day, (+parts.hour) % 24, +parts.minute);
  return new Date(guess - (asZone - guess));
}

export function kickoffCairo(dateStr, timeStr, div) {
  if (!timeStr) return '';
  const tz = TZ_BY_DIV[div] || TZ_DEFAULT;
  const utc = zonedWallToUtc(dateStr, timeStr, tz);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(utc);
}

// exact kickoff instant, for the browser countdown
export function kickoffUtc(dateStr, timeStr, div) {
  if (!timeStr) return '';
  const tz = TZ_BY_DIV[div] || TZ_DEFAULT;
  return zonedWallToUtc(dateStr, timeStr, tz).toISOString();
}

// 24h "HH:MM" (Cairo) -> 12h Arabic meridiem, western digits to match the rest of the page
export function fmtTime12(hhmm) {
  if (!hhmm) return '';
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm).trim());
  if (!m) return String(hhmm);
  let h = Number(m[1]);
  const mm = m[2];
  const suffix = h >= 12 ? 'م' : 'ص';
  h = h % 12; if (h === 0) h = 12;
  return `${h}:${mm} ${suffix}`;
}

// ---- dates -------------------------------------------------------------
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export function arDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${AR_MONTHS[m - 1]} ${y}`;
}
export function arDayName(iso) {
  const dt = new Date(iso + 'T12:00:00Z');
  return AR_DAYS[dt.getUTCDay()];
}
export function arLongDate(iso) {
  return `${arDayName(iso)} ${arDate(iso)}`;
}

export function zoneFor(div, rank, total) {
  if (['E0', 'SP1', 'I1', 'D1', 'F1', 'P1', 'N1', 'E1'].includes(div)) {
    if (rank <= 4) return 'ucl';
    if (rank === 5) return 'uel';
    if (rank === 6) return 'conf';
    if (rank > total - 3) return 'rel';
    return '';
  }
  return '';
}
