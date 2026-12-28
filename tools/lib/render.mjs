import fs from 'node:fs';
import { teamAr, arLongDate, arDate, slugify, zoneFor, fmtTime12 } from './data.mjs';

// asset cache-bust tokens are owned by the admin/site agent's inject script; inherit the
// tokens already on disk so a rebuild does not strip them.
// The admin agent owns assets/app.js, assets/fd.js and their ?v= tokens.
// Single source of truth: the admin-owned pages, which the injector always keeps current.
// Reading those instead of scanning the tree means a rebuild can only propagate the
// current token, never an older one it happened to find somewhere else.
export const ASSET_V = (() => {
  const best = { app: '', fd: '' };
  const sources = ['../dist/news/index.html', '../dist/admin/index.html', '../dist/admin/library/index.html'];
  for (const rel of sources) {
    let t;
    try { t = fs.readFileSync(new URL(rel, import.meta.url), 'utf8'); } catch (e) { continue; }
    const a = /assets\/app\.js\?v=([^"'&\s]+)/.exec(t); if (a && a[1] > best.app) best.app = a[1];
    const f = /assets\/fd\.js\?v=([^"'&\s]+)/.exec(t); if (f && f[1] > best.fd) best.fd = f[1];
  }
  return best;
})();

export let INLINE_CSS = '';
export function setInlineCss(css) { INLINE_CSS = css; }

export const SITE = {
  name: 'لايف كورة',
  url: 'https://livekora.netlify.app',
  tagline: 'نتائج ومباريات وجداول الدوريات',
  desc: 'لايف كورة: مباريات اليوم، النتائج، جداول ترتيب الدوريات الأوروبية الكبرى وتحليلات مكتوبة بالعربية.',
  email: 'amre4036@gmail.com',
};

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const COLORS = ['#0f7a3d', '#125a8a', '#8a1f1f', '#5b2a86', '#a35a00', '#0b6b6b', '#7a3b12', '#2c3e50', '#6d1b4c', '#1d4d2b', '#4a4a1f', '#1b3a6b'];

function colorFor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 100000;
  return COLORS[h % COLORS.length];
}

// A crest file that exists is rendered into the page itself, so the badge does not
// depend on a script running after load. Teams without a file keep the letter.
let crestResolver = () => null;
export function setCrestResolver(fn) { crestResolver = fn; }

export function monogram(team, cls = '') {
  const ar = teamAr(team);
  let rest = ar.startsWith('ال') && ar.length > 4 ? ar.slice(2) : ar;
  if ('اأإآ'.includes(rest[0]) && rest.length > 1) rest = rest.slice(1);
  const letter = rest[0] || ar[0];
  const c = colorFor(team);
  const src = crestResolver(team);
  if (src) {
    const size = cls === 'mono-lg' ? ' crest-lg' : cls === 'mono-sm' ? ' crest-sm' : cls === 'mono-xs' ? ' crest-xs' : '';
    return `<span class="mono ${cls}" style="--mc:${c};background:transparent;border:0;width:auto;height:auto" aria-hidden="true"><img class="crest${size}" src="${esc(src)}" alt="" loading="lazy" decoding="async"></span>`;
  }
  return `<span class="mono ${cls}" style="--mc:${c}" aria-hidden="true">${esc(letter)}</span>`;
}

export function teamLink(team, cls = '') {
  return `<a class="team-link ${cls}" href="/team/${slugify(team)}/">${monogram(team)}<span>${esc(teamAr(team))}</span></a>`;
}

export function formDots(form) {
  if (!form || !form.length) return '<span class="form-empty">—</span>';
  return `<span class="form">${form.map(f => `<i class="f f-${f.toLowerCase()}" title="${f === 'W' ? 'فوز' : f === 'D' ? 'تعادل' : 'خسارة'}">${f === 'W' ? 'ف' : f === 'D' ? 'ت' : 'خ'}</i>`).join('')}</span>`;
}

export function statusChip(match, today) {
  if (match.played) return '<span class="chip chip-done">انتهت</span>';
  if (match.date === today) return '<span class="chip chip-today">اليوم</span>';
  if (match.date > today) return '<span class="chip">قادمة</span>';
  // past match with no result yet: say so, never imply it has not started
  return '<span class="chip">النتيجة لم تُحدَّث بعد</span>';
}

export function matchRow(m, opts = {}) {
  const today = opts.today;
  const linked = opts.linked !== false;
  const tag = linked ? 'a' : 'div';
  const hrefAttr = linked ? ` href="/match/${matchSlug(m)}/"` : '';
  const scoreOrTime = m.played
    ? `<span class="score" style="unicode-bidi:isolate"><b dir="ltr">${m.hg}</b><i>-</i><b dir="ltr">${m.ag}</b></span>`
    : `<span class="kickoff">${fmtTime12(m.timeCairo || m.time) || '—'}</span>`;
  const league = opts.league ? `<span class="match-league">${esc(opts.league)}</span>` : '';
  return `<${tag} class="match"${hrefAttr} data-home="${esc(m.home)}" data-away="${esc(m.away)}" data-date="${m.date}">
  <span class="match-meta">${league}${statusChip(m, today)}</span>
  <span class="match-teams">
    <span class="side side-home"><span class="tn">${esc(teamAr(m.home))}</span>${monogram(m.home, 'mono-sm')}</span>
    ${scoreOrTime}
    <span class="side side-away">${monogram(m.away, 'mono-sm')}<span class="tn">${esc(teamAr(m.away))}</span></span>
  </span>
  <span class="match-date">${arDate(m.date)}${(m.timeCairo || m.time) ? ' · ' + fmtTime12(m.timeCairo || m.time) : ''}</span>
</${tag}>`;
}

export function matchSlug(m) {
  return `${slugify(m.home)}-${slugify(m.away)}-${m.date}`;
}

export function standingsTable(rows, div, opts = {}) {
  const limit = opts.limit || rows.length;
  const show = rows.slice(0, limit);
  const body = show.map(r => {
    const z = zoneFor(div, r.rank, rows.length);
    return `<tr class="${z ? 'zone-' + z : ''}" data-team="${esc(r.name)}">
  <td class="rank">${r.rank}</td>
  <td class="team-cell"><a href="/team/${slugify(r.name)}/">${monogram(r.name, 'mono-xs')}<span>${esc(r.ar)}</span></a></td>
  <td data-f="p">${r.p}</td><td class="hide-sm" data-f="w">${r.w}</td><td class="hide-sm" data-f="d">${r.d}</td><td class="hide-sm" data-f="l">${r.l}</td>
  <td class="hide-sm" data-f="gf">${r.gf}</td><td class="hide-sm" data-f="ga">${r.ga}</td>
  <td dir="ltr" class="${r.gd > 0 ? 'pos' : r.gd < 0 ? 'neg' : ''}" data-f="gd">${r.gd > 0 ? '+' : ''}${r.gd}</td>
  <td class="pts" data-f="pts">${r.pts}</td>
  <td class="hide-sm">${formDots(r.form5)}</td>
</tr>`;
  }).join('\n');
  return `<div class="table-wrap"><table class="standings">
<thead><tr><th>#</th><th class="team-cell">الفريق</th><th>لعب</th><th class="hide-sm">ف</th><th class="hide-sm">ت</th><th class="hide-sm">خ</th><th class="hide-sm">له</th><th class="hide-sm">عليه</th><th>+/-</th><th>نقاط</th><th class="hide-sm">آخر 5</th></tr></thead>
<tbody>${body}</tbody></table></div>`;
}

const NAV = [
  ['/', 'الرئيسية'],
  ['/matches/', 'مباريات اليوم'],
  ['/live/', 'بث مباشر'],
  ['/news/', 'أخبار'],
  ['/leagues/', 'الدوريات'],
  ['/articles/', 'مقالات'],
];

export function header(active) {
  const links = NAV.map(([href, label]) =>
    `<a href="${href}" class="${active === href ? 'on' : ''}">${label}</a>`).join('');
  return `<header class="site-head">
  <div class="wrap head-in">
    <a class="brand" href="/"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.2l3.1 2.3-1.2 3.7h-3.8L9 9.5z" fill="currentColor"/><path d="M12 3v4.2M4.2 9.5l4.8 1M19.8 9.5l-4.8 1M7 20l3.1-3M17 20l-3.1-3" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></span><span class="brand-text">لايف كورة</span></a>
    <nav class="main-nav">${links}</nav>
    <a class="today-pill" href="/matches/">مباريات اليوم</a>
  </div>
</header>`;
}

export function bottomNav(active) {
  const icons = {
    '/': '<svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
    '/matches/': '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 7.2l3.1 2.3-1.2 3.7h-3.8L9 9.5z" fill="currentColor"/></svg>',
    '/leagues/': '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="1.8"/></svg>',
    '/live/': '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="13" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M16 10.5l5-3v9l-5-3z" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
    '/news/': '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M7 9h6M7 12h10M7 15h10" stroke="currentColor" stroke-width="1.7"/></svg>',
    '/articles/': '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8 9h8M8 13h8M8 17h5" stroke="currentColor" stroke-width="1.7"/></svg>',
  };
  const short = { '/': 'الرئيسية', '/matches/': 'المباريات', '/live/': 'بث', '/news/': 'أخبار', '/leagues/': 'الدوريات', '/articles/': 'مقالات' };
  // خمسة أزرار بس على الموبايل، كل واحد في متناول الإبهام
  const tabs = ['/', '/matches/', '/leagues/', '/live/', '/news/'];
  return `<nav class="bottom-nav">${tabs.map(href =>
    `<a href="${href}" class="${active === href ? 'on' : ''}">${icons[href]}<span>${short[href]}</span></a>`).join('')}</nav>`;
}

export function footer() {
  return `<footer class="site-foot">
  <div class="wrap foot-grid">
    <div>
      <div class="foot-brand">لايف كورة</div>
      <p class="foot-note">موقع عربي مستقل لمتابعة مباريات ونتائج وجداول الدوريات الأوروبية. المحتوى مكتوب أصلاً بالعربية، وبيانات النتائج من مصادر بيانات كرة قدم عامة.</p>
    </div>
    <div>
      <h4>الموقع</h4>
      <a href="/matches/">مباريات اليوم</a>
      <a href="/live/">بث مباشر</a>
      <a href="/news/">أخبار</a>
      <a href="/leagues/">الدوريات</a>
      <a href="/articles/">مقالات</a>
    </div>
    <div>
      <h4>عن الموقع</h4>
      <a href="/about/">من نحن</a>
      <a href="/contact/">اتصل بنا</a>
      <a href="/privacy/">سياسة الخصوصية</a>
      <a href="/terms/">شروط الاستخدام</a>
      <a href="/admin/">لوحة التحكم</a>
    </div>
  </div>
  <div class="wrap foot-bottom">
    <span>© ${new Date().getFullYear()} لايف كورة. جميع الحقوق محفوظة.</span>
    <span>أسماء الأندية وشعاراتها ملك لأصحابها. الموقع لا يبث أي مباريات ولا يعرض فيديو.</span>
  </div>
</footer>`;
}

export function page({ title, desc, path, body, active = '', jsonLd = null, bodyClass = '', bodyAttrs = '', extraHead = '' }) {
  const fullTitle = title ? `${title} | ${SITE.name}` : `${SITE.name} — ${SITE.tagline}`;
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc || SITE.desc)}">
<link rel="canonical" href="${SITE.url}${path}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE.name}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(desc || SITE.desc)}">
<meta property="og:url" content="${SITE.url}${path}">
<meta property="og:locale" content="ar_EG">
<meta name="theme-color" content="#0f7a3d">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/assets/fonts/plex-ar-400-arabic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/plex-ar-700-arabic.woff2" as="font" type="font/woff2" crossorigin>
<style>${INLINE_CSS}</style>
${extraHead}
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ''}
</head>
<body class="${bodyClass}" ${bodyAttrs}>
${header(active)}
<main>
${body}
</main>
${footer()}
${bottomNav(active)}
<script>window.LK_BASE=${JSON.stringify(process.env.BASE || "")}</script>
<script>
/* A recovery link carries its token in the hash, and the auth service can drop the visitor on any
   page of the site. Forward that token to the admin page, hash intact, once. The admin page is
   skipped so it can never bounce back to itself, and a page without a token does nothing. */
(function () {
  var h = location.hash || '';
  if (h.indexOf('access_token=') < 0) return;
  if (/\/admin\/?$/.test(location.pathname)) return;
  location.replace((window.LK_BASE || '') + '/admin/' + h);
})();
</script>
<script>
/* Today is whatever the visitor's clock says in Cairo, never the day the page was built.
   The build bakes three days around its own "today"; this keeps the labels honest when the
   build is hours (or a day) old, and hides days that fall outside the visitor's window. */
(function () {
  var TZ = 'Africa/Cairo';
  var MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  function isoToday() {
    var p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    var o = {}; for (var i = 0; i < p.length; i++) o[p[i].type] = p[i].value;
    return o.year + '-' + o.month + '-' + o.day;
  }
  function shift(iso, n) {
    var d = new Date(iso + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function ar(iso) {
    var a = iso.split('-');
    return (+a[2]) + ' ' + MONTHS[(+a[1]) - 1] + ' ' + a[0];
  }
  function label(iso, today) {
    if (iso === today) return 'اليوم';
    if (iso === shift(today, -1)) return 'أمس';
    if (iso === shift(today, 1)) return 'غداً';
    return ar(iso);
  }
  function hide(el, on) { if (el) el.style.display = on ? 'none' : ''; }

  var today = isoToday();
  var window3 = [shift(today, -1), today, shift(today, 1)];

  var sections = [].slice.call(document.querySelectorAll('[data-day]'));
  var visible = [];
  sections.forEach(function (sec) {
    var d = sec.getAttribute('data-day');
    var keep = window3.indexOf(d) > -1;
    hide(sec, !keep);
    if (keep) {
      visible.push(sec);
      var h = sec.querySelector('[data-day-label]');
      if (h) h.textContent = label(d, today);
    }
  });
  // nothing for the visitor's window (build is older than the data): show the newest day, labelled honestly
  if (!visible.length && sections.length) {
    var newest = sections.slice().sort(function (a, b) {
      return a.getAttribute('data-day') < b.getAttribute('data-day') ? 1 : -1;
    })[0];
    hide(newest, false);
    var hh = newest.querySelector('[data-day-label]');
    if (hh) hh.textContent = ar(newest.getAttribute('data-day'));
  }

  var heading = document.querySelector('[data-today-heading]');
  if (heading) heading.textContent = ar(today);

  var lists = [].slice.call(document.querySelectorAll('[data-today-only]'));
  lists.forEach(function (box) {
    var rows = [].slice.call(box.querySelectorAll('.match[data-date]'));
    var any = false;
    rows.forEach(function (row) {
      var keep = row.getAttribute('data-date') === today;
      row.style.display = keep ? '' : 'none';
      if (keep) any = true;
    });
    var stale = box.parentNode ? box.parentNode.querySelector('[data-today-stale]') : null;
    if (stale) stale.hidden = any || !rows.length;
    if (rows.length && !any) hide(box, true);
  });
})();
</script>
<script src="/assets/app.js${ASSET_V.app ? '?v=' + ASSET_V.app : ''}" defer></script>
<script src="/assets/fd.js${ASSET_V.fd ? '?v=' + ASSET_V.fd : ''}" defer></script>
</body>
</html>`;
}

export { esc };
