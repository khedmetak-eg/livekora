/* لايف كورة — طبقة بيانات football-data.org: الشعارات، النتايج، الهدافين */
(function () {
  'use strict';
  var BASE = window.LK_BASE || '';
  var path = location.pathname.replace(/\/+$/, '/');
  if (BASE && path.indexOf(BASE + '/') === 0) path = path.slice(BASE.length);

  var css =
    '.crest{display:inline-block;flex:0 0 auto;width:26px;height:26px;object-fit:contain;vertical-align:middle}' +
    '.crest-sm{width:20px;height:20px}' +
    '.crest-xs{width:16px;height:16px}' +
    '.crest-lg{width:44px;height:44px}' +
    '.mh-team .crest-lg{width:52px;height:52px}' +
    '.kickoff.is-score,.lr-score{font-weight:700;display:inline-flex;align-items:center;gap:5px;direction:rtl}' +
    '.kickoff.is-score i,.lr-score i{font-style:normal;font-weight:400;color:#8a8f84}' +
    '.kickoff.is-score b,.lr-score b{unicode-bidi:isolate;font-weight:700}' +
    '.kickoff.is-live{color:#c62828}' +
    '.scorers-list{display:flex;flex-direction:column;gap:2px}' +
    '.scorers-row{display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid #eceee8}' +
    '.scorers-row:last-child{border-bottom:0}' +
    '.scorers-row .n{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.scorers-row .g{font-weight:700;font-variant-numeric:tabular-nums}' +
    '.scorers-row .r{color:#8a8f84;font-size:12px;min-width:18px;text-align:center}' +
    '.fd-note{font-size:12px;color:#8a8f84;margin-top:8px}';
  var st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  }

  var D = null;

  function teamSlugFromHref(href) {
    var m = /\/team\/([^\/"?#]+)/.exec(href || '');
    return m ? m[1] : null;
  }

  function slugFromMatchHref(href) {
    var m = /\/match\/([^\/"?#]+)/.exec(href || '');
    return m ? m[1] : null;
  }

  function crest(slug) {
    if (!D || !slug || !D.teams[slug]) return null;
    var t = D.teams[slug];
    return t.crest ? BASE + '/' + String(t.crest).replace(/^\/+/, '') : null;
  }

  // استبدال الحرف المختصر بشعار النادي، والحرف يفضل لو الصورة مش موجودة
  function paintMono(el, slug) {
    var src = crest(slug);
    if (!src || el.getAttribute('data-crested') === '1') return;
    var size = el.classList.contains('mono-lg') ? 'crest-lg'
      : el.classList.contains('mono-sm') ? 'crest-sm'
        : el.classList.contains('mono-xs') ? 'crest-xs' : '';
    var letter = el.textContent;
    var img = new Image();
    img.alt = '';
    img.className = 'crest ' + size;
    img.decoding = 'async';
    img.onerror = function () {
      el.style.background = '';
      el.style.border = '';
      el.style.width = '';
      el.style.height = '';
      el.textContent = letter;
      el.removeAttribute('data-crested');
    };
    img.onload = function () { el.setAttribute('data-crested', '1'); };
    el.textContent = '';
    el.appendChild(img);
    el.style.background = 'transparent';
    el.style.border = '0';
    el.style.width = 'auto';
    el.style.height = 'auto';
    img.src = src;
  }

  function teamFromRow(row, sideEl) {
    if (!row || !D || !D.names) return null;
    var away = sideEl && sideEl.classList && sideEl.classList.contains('side-away');
    var name = row.getAttribute(away ? 'data-away' : 'data-home');
    return name ? (D.names[norm(name)] || null) : null;
  }

  function slugForMono(el) {
    var mrow = el.closest ? el.closest('.match[data-home]') : null;
    if (mrow) {
      var mside = el.closest ? el.closest('.side') : null;
      var ms = teamFromRow(mrow, mside);
      if (ms) return ms;
    }
    var a = el.closest ? el.closest('a[href*="/team/"]') : null;
    if (a) return teamSlugFromHref(a.getAttribute('href'));
    var row = el.closest ? el.closest('tr[data-team]') : null;
    if (row && D && D.names) return D.names[norm(row.getAttribute('data-team'))] || null;
    var link = el.closest ? el.closest('a.match[href*="/match/"]') : null;
    if (link) {
      var slug = slugFromMatchHref(link.getAttribute('href'));
      var side = el.closest ? el.closest('.side') : null;
      if (slug && side) {
        var parts = slug.split('-');
        var home = link.getAttribute('data-home');
        var away = link.getAttribute('data-away');
        var isHome = side.classList.contains('side-home');
        var name = isHome ? home : away;
        if (D && D.names && name) return D.names[norm(name)] || null;
      }
    }
    var m = /^\/team\/([^\/]+)\//.exec(path) || /\/team\/([^\/]+)\//.exec(path);
    if (m && el.closest && el.closest('.team-head')) return m[1];
    return null;
  }

  function paintCrests() {
    var monos = document.querySelectorAll('.mono');
    for (var i = 0; i < monos.length; i++) {
      var slug = slugForMono(monos[i]);
      if (slug) paintMono(monos[i], slug);
    }
  }

  // home number, dash, away number as separate elements: in the RTL flow the
  // home number lands next to the home team, so no bidi reordering can swap them
  // home number and away number as separate isolated elements inside the RTL
  // flow, so the home number always sits next to the home team
  function paintScore(el, m, prefix) {
    el.textContent = '';
    if (prefix) el.appendChild(document.createTextNode(prefix));
    var h = document.createElement('b');
    h.setAttribute('dir', 'ltr');
    h.className = 'sc-home';
    h.textContent = m.home;
    var d = document.createElement('i');
    d.textContent = '-';
    var a = document.createElement('b');
    a.setAttribute('dir', 'ltr');
    a.className = 'sc-away';
    a.textContent = m.away;
    el.appendChild(h);
    el.appendChild(d);
    el.appendChild(a);
  }

  function fmtScore(m) {
    if (!m || m.home === null || m.away === null || m.home === undefined) return null;
    return m.home + ' - ' + m.away;
  }

  var LIVE = { IN_PLAY: 1, PAUSED: 1, EXTRA_TIME: 1, PENALTY_SHOOTOUT: 1 };
  var DONE = { FINISHED: 1, AWARDED: 1 };

  function isStarted(m) {
    return m && (LIVE[m.status] || DONE[m.status] || (m.home !== null && m.home !== undefined));
  }

  // 1) صفوف المباريات: تحديث النتيجة والوقت
  function refreshRows() {
    var rows = document.querySelectorAll('a.match[href*="/match/"]');
    var changed = false;
    for (var i = 0; i < rows.length; i++) {
      var a = rows[i];
      var slug = slugFromMatchHref(a.getAttribute('href'));
      var m = slug && D.matches ? D.matches[slug] : null;
      if (!m) continue;
      var ko = a.querySelector('.kickoff');
      var s = fmtScore(m);
      if (!s || !ko) continue;
      if (ko.getAttribute('data-sc') !== s) { paintScore(ko, m); ko.setAttribute('data-sc', s); changed = true; }
      ko.classList.add('is-score');
      if (LIVE[m.status]) ko.classList.add('is-live');
      var chip = a.querySelector('.chip-live');
      if (LIVE[m.status] && !chip) {
        var meta = a.querySelector('.match-meta');
        if (meta) {
          var c = document.createElement('span');
          c.className = 'chip chip-live chip-live-now';
          c.textContent = 'مباشر';
          meta.appendChild(c);
        }
      }
    }
    return changed;
  }

  // 2) صفحة المباراة: النتيجة في الهيرو
  function refreshHero() {
    var num = document.querySelector('.mh-num');
    if (!num) return false;
    var slug = slugFromMatchHref(path);
    var m = slug && D.matches ? D.matches[slug] : null;
    if (!m) return false;
    var s = fmtScore(m);
    if (!s || !isStarted(m)) return false;
    var changed = false;
    var b = num.querySelectorAll('b');
    if (b.length >= 2) {
      if (b[0].textContent.trim() !== String(m.home)) { b[0].textContent = m.home; changed = true; }
      if (b[1].textContent.trim() !== String(m.away)) { b[1].textContent = m.away; changed = true; }
    } else {
      num.innerHTML = '<b>' + m.home + '</b><i>-</i><b>' + m.away + '</b>';
      changed = true;
    }
    var vs = document.querySelector('.mh-vs');
    if (vs) {
      var label = LIVE[m.status] ? 'مباشر' : (DONE[m.status] ? 'انتهت' : '');
      if (label && vs.textContent.trim() !== label) { vs.textContent = label; changed = true; }
    }
    var hero = document.querySelector('.match-hero');
    if (LIVE[m.status] && hero && !hero.querySelector('.chip-live-now')) {
      var chip = document.createElement('span');
      chip.className = 'chip chip-live chip-live-now';
      chip.textContent = 'مباشر';
      var meta = hero.querySelector('.mh-league');
      if (meta) meta.appendChild(chip);
    }
    return changed;
  }

  // 3) صفحة البث: نتيجة المباراة اللي بدأت
  function refreshLiveRows() {
    var rows = document.querySelectorAll('.live-row[data-match]');
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var m = D.matches ? D.matches[row.getAttribute('data-match')] : null;
      if (!m || !isStarted(m)) continue;
      var teams = row.querySelector('.lr-teams a');
      var s = fmtScore(m);
      if (!teams || !s) continue;
      var badge = row.querySelector('.lr-score');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'lr-score';
        badge.dir = 'ltr';
        badge.style.fontWeight = '700';
        badge.style.marginInlineStart = '8px';
        teams.appendChild(badge);
      }
      badge.setAttribute('data-sc', s);
      paintScore(badge, m, ' · ');
    }
  }

  // 4) صفحة الدوري: كارت الهدافين
  function addScorers() {
    var m = /^\/league\/([^\/]+)\//.exec(path);
    if (!m) return;
    var L = D.leagues ? D.leagues[m[1]] : null;
    if (!L || !L.scorers || !L.scorers.length) return;
    if (document.getElementById('fd-scorers')) return;
    var table = document.querySelector('table.standings');
    if (!table) return;
    var host = table.closest('.section') || table.parentNode;
    var sec = document.createElement('section');
    sec.className = 'section';
    sec.id = 'fd-scorers';
    var html = '<div class="section-head"><h2>هدافو الدوري</h2></div><div class="card card-pad"><div class="scorers-list">';
    L.scorers.slice(0, 6).forEach(function (s, i) {
      var src = crest(s.slug);
      // اسم النادي بالعربي من خريطة الفرق؛ لو مش موجود ما نكتبش الاسم الإنجليزي
      var tAr = (D.teams[s.slug] && D.teams[s.slug].name_ar) || '';
      html += '<div class="scorers-row"><span class="r">' + (i + 1) + '</span>'
        + (src ? '<img class="crest crest-sm" src="' + src + '" alt="" loading="lazy">' : '')
        + '<span class="n">' + esc(s.player) + '</span>'
        + (tAr ? '<span class="muted small">' + esc(tAr) + '</span>' : '')
        + '<span class="g">' + s.goals + '</span></div>';
    });
    html += '</div><div class="fd-note">أرقام الهدافين من football-data.org</div></div>';
    sec.innerHTML = html;
    if (host && host.parentNode) host.parentNode.insertBefore(sec, host.nextSibling);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }

  function cairoTime(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return null;
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        timeZone: 'Africa/Cairo', hour: 'numeric', minute: '2-digit', hour12: true
      }).format(d);
    } catch (e) { return null; }
  }

  function matchKey(row) {
    var home = teamFromRow(row, null);
    var away = teamFromRow(row, { classList: { contains: function (c) { return c === 'side-away'; } } });
    var date = row.getAttribute('data-date');
    if (!home || !away || !date) return null;
    return home + '-' + away + '-' + date;
  }

  function paintMatchScores() {
    if (!D || !D.matches) return;
    var rows = document.querySelectorAll('.match[data-home][data-away]');
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var key = matchKey(row);
      var m = key && D.matches[key];
      if (!m || !isStarted(m)) continue;
      var sc = fmtScore(m);
      if (!sc) continue;
      var ko = row.querySelector('.kickoff');
      if (ko && ko.textContent.trim() !== sc) {
        ko.textContent = sc;
        ko.classList.add('is-score');
        ko.setAttribute('dir', 'ltr');
        if (LIVE[m.status]) ko.classList.add('is-live');
      }
      var dt = row.querySelector('.match-date');
      if (dt) {
        var clean = dt.textContent.replace(/\s*[·|]\s*\d{1,2}:\d{2}\s*[صم]?\s*$/, '').trim();
        if (clean && clean !== dt.textContent.trim()) dt.textContent = clean;
      }
    }
  }

  function stampNote() {
    if (document.getElementById('fd-stamp')) return;
    if (!document.querySelector('a.match[data-home], .live-row')) return;
    var t = D.checked ? cairoTime(D.checked) : null;
    var n = document.createElement('div');
    n.id = 'fd-stamp';
    n.className = 'fd-note';
    n.style.textAlign = 'center';
    n.style.margin = '18px auto 6px';
    n.textContent = 'النتايج من football-data.org' + (t ? ' — آخر فحص للمصدر ' + t + ' بتوقيت القاهرة' : '');
    var main = document.querySelector('main') || document.body;
    main.appendChild(n);
  }

  function run() {
    try { paintCrests(); } catch (e) { }
    try { paintMatchScores(); } catch (e) { }
    try { refreshRows(); } catch (e) { }
    try { refreshHero(); } catch (e) { }
    try { refreshLiveRows(); } catch (e) { }
    try { addScorers(); } catch (e) { }
    try { stampNote(); } catch (e) { }
  }

  var SB_URL = 'https://kcflbapeptqeqfbpttcd.supabase.co';
  var SB_KEY = 'sb_publishable_BMoO80qwoOzTt18sOSxB3w_zaXuZ_yX';

  function sbScores() {
    return fetch(SB_URL + '/rest/v1/fd_scores?select=slug,status,minute,home,away,utc_date,updated_at', {
      cache: 'no-store',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }
    }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }

  function sbStatus() {
    return fetch(SB_URL + '/rest/v1/fd_state?id=eq.1&select=fired_at', {
      cache: 'no-store',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }
    }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }

  function get(path) {
    return fetch(BASE + path, { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  Promise.all([get('/data/fd.json'), get('/data/fd-matches.json'), sbScores(), sbStatus()]).then(function (res) {
    var base = res[0] || {};
    var live = res[1] || {};
    var sb = res[2];
    if (!base.teams && !live.matches && !sb) return;
    var matches = live.matches || base.matches || {};
    var updated = live.updated || base.updated || null;
    // the database is refreshed every couple of minutes; the JSON is the fallback
    if (sb && sb.length) {
      var newest = null;
      for (var i = 0; i < sb.length; i++) {
        var r = sb[i];
        if (!r || !r.slug) continue;
        matches[r.slug] = {
          status: r.status, minute: r.minute, home: r.home, away: r.away, utcDate: r.utc_date
        };
        if (r.updated_at && (!newest || r.updated_at > newest)) newest = r.updated_at;
      }
      if (newest) updated = newest;
    }
    D = {
      teams: base.teams || {},
      names: base.names || {},
      leagues: base.leagues || {},
      matches: matches,
      updated: updated,
      checked: (res[3] && res[3][0] && res[3][0].fired_at) || null
    };
    if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 1500 });
    else setTimeout(run, 60);
  });
})();
