/* لايف كورة — progressive live refresh (falls back to baked data) */
(function () {
  'use strict';
  var body = document.body;
  var div = body.getAttribute('data-div');
  var note = document.getElementById('live-note');

  function parseCsv(text) {
    var rows = [], row = [], field = '', q = false;
    text = text.replace(/^\uFEFF/, '');
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else { q = false; } }
        else { field += c; }
      } else if (c === '"') { q = true; }
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (c !== '\r') { field += c; }
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    var head = rows.shift();
    return rows.filter(function (r) { return r.length > 3; }).map(function (r) {
      var o = {};
      head.forEach(function (h, i) { o[h.trim()] = (r[i] || '').trim(); });
      return o;
    });
  }

  function setText(el, v) { if (el && el.textContent !== String(v)) el.textContent = v; }

  // 12-hour Arabic clock, western digits to match the rest of the page
  function time12(d) {
    var h = d.getHours(), m = String(d.getMinutes()).padStart(2, '0');
    var suffix = h >= 12 ? 'م' : 'ص';
    h = h % 12; if (h === 0) h = 12;
    return h + ':' + m + ' ' + suffix;
  }

  function markFresh() {
    if (!note) return;
    note.textContent = 'تم التحديث ' + time12(new Date());
    note.classList.add('is-live');
  }

  function fetchCsv(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('bad status');
      return r.text();
    });
  }

  // 1) score / kickoff refresh for match rows
  function refreshMatches() {
    var rows = document.querySelectorAll('a.match[data-home]');
    if (!rows.length) return Promise.resolve();
    return fetchCsv('/api/fixtures.csv').then(function (txt) {
      var fx = parseCsv(txt);
      var map = {};
      fx.forEach(function (r) {
        var p = (r.Date || '').split('/');
        if (p.length < 3) return;
        var iso = p[2] + '-' + p[1].padStart(2, '0') + '-' + p[0].padStart(2, '0');
        map[r.HomeTeam + '|' + r.AwayTeam + '|' + iso] = r;
      });
      var changed = false;
      Array.prototype.forEach.call(rows, function (a) {
        var key = a.getAttribute('data-home') + '|' + a.getAttribute('data-away') + '|' + a.getAttribute('data-date');
        var r = map[key];
        var ko = a.querySelector('.kickoff');
        if (r && r.Time && ko) { setText(ko, r.Time); changed = true; }
      });
      if (changed) markFresh();
    }).catch(function () {});
  }

  // 2) standings refresh for league pages
  function refreshTable() {
    if (!div) return Promise.resolve();
    var table = document.querySelector('table.standings');
    if (!table) return Promise.resolve();
    return fetchCsv('/api/' + div + '.csv').then(function (txt) {
      var rows = parseCsv(txt);
      var t = {};
      function get(n) {
        if (!t[n]) t[n] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
        return t[n];
      }
      rows.forEach(function (r) {
        if (r.FTHG === '' || r.FTAG === '') return;
        var hg = +r.FTHG, ag = +r.FTAG, h = get(r.HomeTeam), a = get(r.AwayTeam);
        h.p++; a.p++; h.gf += hg; h.ga += ag; a.gf += ag; a.ga += hg;
        if (hg > ag) { h.w++; h.pts += 3; a.l++; }
        else if (hg < ag) { a.w++; a.pts += 3; h.l++; }
        else { h.d++; a.d++; h.pts++; a.pts++; }
      });
      var changed = false;
      Array.prototype.forEach.call(table.querySelectorAll('tr[data-team]'), function (tr) {
        var s = t[tr.getAttribute('data-team')];
        if (!s) return;
        var gd = s.gf - s.ga;
        var vals = { p: s.p, w: s.w, d: s.d, l: s.l, gf: s.gf, ga: s.ga, gd: (gd > 0 ? '+' : '') + gd, pts: s.pts };
        Object.keys(vals).forEach(function (k) {
          var cell = tr.querySelector('[data-f="' + k + '"]');
          if (cell && cell.textContent !== String(vals[k])) { setText(cell, vals[k]); changed = true; }
        });
      });
      if (changed) markFresh();
    }).catch(function () {});
  }

  var conn = navigator.connection || {};
  var slow = conn.saveData === true || /(^|-)2g$|(^|-)3g$/.test(conn.effectiveType || '');
  // heavy CSV refreshes are skipped on slow connections; the small JSON layers below always run

  // 3) official watch links: Supabase table first, static JSON only if the table is unreachable
  var SB_URL = 'https://kcflbapeptqeqfbpttcd.supabase.co';
  var SB_KEY = 'sb_publishable_BMoO80qwoOzTt18sOSxB3w_zaXuZ_yX';

  function badLink(url) {
    var u;
    try { u = new URL(url); } catch (e) { return true; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return true;
    var p = (u.pathname + u.search).toLowerCase();
    if (/\.(m3u8|mpd|m4s|ts)(\?|$)/.test(p)) return true;
    if (/(^|\.)omxx\.net$/.test(u.hostname.toLowerCase())) return true;
    return false;
  }

  function normChannel(v) { return String(v || '').toLowerCase().replace(/\s+/g, ' ').trim(); }

  function leagueSlugFor(el) {
    var scope = (el.closest && el.closest('.live-row')) || (el.closest && el.closest('main')) || document;
    var a = scope.querySelector ? scope.querySelector('a[href*="/league/"]') : null;
    if (!a) return '';
    var m = /\/league\/([^\/"?#]+)/.exec(a.getAttribute('href') || '');
    return m ? m[1] : '';
  }

  function paintWatch(bySlug, lib, leagueDefault) {
    leagueDefault = leagueDefault || {};
    Array.prototype.forEach.call(document.querySelectorAll('.watch-slot[data-match]'), function (el) {
      var b = bySlug[el.getAttribute('data-match')] || null;
      var channel = (b && b.channel) ? String(b.channel).trim() : '';
      if (!channel) {
        var def = leagueDefault[leagueSlugFor(el)];
        if (def) channel = String(def).trim();
      }
      if (!channel) channel = el.getAttribute('data-channel') || '';
      // القناة تظهر كاسم فقط: مفيش رابط مشاهدة ولا بث على الموقع خالص
      if (!channel) return;
      el.textContent = '';
      var span = document.createElement('span');
      span.className = 'watch';
      span.textContent = 'القناة الناقلة: ' + channel;
      el.appendChild(span);
    });
  }

  function watchFromJson(base) {
    return fetch(base + '/data/broadcasts.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('bad status');
      return r.json();
    }).then(function (d) {
      paintWatch((d && d.matches) || {}, {});
    }).catch(function () {});
  }

  function sbGet(path) {
    return fetch(SB_URL + path, {
      cache: 'no-store',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }
    }).then(function (r) {
      if (!r.ok) throw new Error('bad status');
      return r.json();
    });
  }

  // per-match channel (broadcasts) resolved against the links library; a manual per-match url wins
  function hydrateBroadcasts() {
    if (!document.querySelector('.watch-slot[data-match]')) return Promise.resolve();
    var base = (window.LK_BASE || '');
    return Promise.all([
      sbGet('/rest/v1/broadcasts?select=slug,channel,url,league,updated_at'),
      sbGet('/rest/v1/library?select=channel,url').catch(function () { return []; })
    ]).then(function (res) {
      var bySlug = {}, lib = {}, leagueDefault = {}, seen = {};
      (res[0] || []).forEach(function (r) {
        bySlug[r.slug] = r;
        if (r.league && r.channel) {
          var cur = seen[r.league];
          if (!cur || String(r.updated_at || '') > String(cur.updated_at || '')) { seen[r.league] = r; leagueDefault[r.league] = r.channel; }
        }
      });
      (res[1] || []).forEach(function (r) { if (r.channel) lib[normChannel(r.channel)] = r; });
      paintWatch(bySlug, lib, leagueDefault);
    }).catch(function () {
      return watchFromJson(base);
    });
  }

  // 4) site settings: name, tagline, contact line, live-section switch
  function applySettings() {
    return fetch(SB_URL + '/rest/v1/settings?select=site_name,tagline,contact_line,live_enabled,lineups_enabled&id=eq.site', {
      cache: 'no-store',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }
    }).then(function (r) {
      if (!r.ok) throw new Error('bad status');
      return r.json();
    }).then(function (rows) {
      var s = rows && rows[0];
      if (!s) return;
      if (s.site_name) {
        Array.prototype.forEach.call(document.querySelectorAll('.brand-text'), function (el) { el.textContent = s.site_name; });
        document.title = document.title.replace('لايف كورة', s.site_name);
      }
      if (s.tagline) {
        var note = document.querySelector('.foot-note');
        if (note) note.textContent = s.tagline;
      }
      if (s.contact_line) {
        var prose = document.querySelectorAll('.prose p, .prose li');
        Array.prototype.forEach.call(prose, function (el) {
          if (el.textContent.indexOf('amre4036@gmail.com') >= 0 && !el.hasAttribute('data-lk-contact')) {
            el.setAttribute('data-lk-contact', '1');
            el.textContent = s.contact_line;
          }
        });
      }
      // The lineup kill switch: one flag, read here on every page load, removes the
      // block everywhere without a rebuild. Off means off, whatever the JSON holds.
      if (s.lineups_enabled === false) {
        Array.prototype.forEach.call(document.querySelectorAll('[data-lineups]'), function (el) {
          if (el.parentNode) el.parentNode.removeChild(el);
        });
      }
      if (s.live_enabled === false) {
        Array.prototype.forEach.call(document.querySelectorAll('a[href$="/live/"]'), function (a) {
          var li = a.closest('li, nav a');
          var item = a.closest('li') || a;
          item.style.display = 'none';
          if (li && li.parentNode && li.parentNode.children.length === 1) li.parentNode.style.display = 'none';
        });
        var liveMain = document.querySelector('main .live-row');
        if (liveMain) {
          var wrap = document.querySelector('main .wrap');
          if (wrap) {
            wrap.textContent = '';
            var p = document.createElement('p');
            p.className = 'muted';
            p.style.padding = '30px 0';
            p.textContent = 'قسم «بث مباشر» متوقف حالياً.';
            wrap.appendChild(p);
          }
        }
      }
    }).catch(function () {});
  }

  // 5) news: owner-written items appended, hidden generated items removed
  function applyNews() {
    var list = document.querySelector('.news-list');
    if (!list) return Promise.resolve();
    var db = fetch(SB_URL + '/rest/v1/news?select=title,body,created_at&source=eq.manual&hidden=eq.false&order=created_at.desc', {
      cache: 'no-store',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }
    }).then(function (r) { if (!r.ok) throw new Error('bad status'); return r.json(); }).catch(function () { return []; });
    var hid = fetch(SB_URL + '/rest/v1/news_hidden?select=key,hidden', {
      cache: 'no-store',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }
    }).then(function (r) { if (!r.ok) throw new Error('bad status'); return r.json(); }).catch(function () { return []; });
    return Promise.all([db, hid]).then(function (res) {
      (res[1] || []).forEach(function (h) {
        if (h.hidden === false) return;
        var el = document.getElementById(h.key);
        if (el) el.style.display = 'none';
      });
      (res[0] || []).forEach(function (it) {
        var art = document.createElement('article');
        art.className = 'card card-pad news-item';
        var kick = document.createElement('div');
        kick.className = 'news-kicker';
        kick.textContent = 'من الموقع';
        var h2 = document.createElement('h2');
        h2.className = 'news-title';
        h2.textContent = it.title;
        var body = document.createElement('div');
        body.className = 'news-body';
        body.style.whiteSpace = 'pre-line';
        body.textContent = it.body;
        art.appendChild(kick); art.appendChild(h2); art.appendChild(body);
        list.insertBefore(art, list.firstChild);
      });
    });
  }

  if ('requestIdleCallback' in window) {
    requestIdleCallback(function () { hydrateBroadcasts(); applySettings(); applyNews(); if (!slow) { refreshMatches(); refreshTable(); } }, { timeout: 2500 });
  } else {
    setTimeout(function () { hydrateBroadcasts(); applySettings(); applyNews(); if (!slow) { refreshMatches(); refreshTable(); } }, 1200);
  }
})();
