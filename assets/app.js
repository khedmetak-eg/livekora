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

  function markFresh() {
    if (!note) return;
    var d = new Date();
    var hh = String(d.getHours()).padStart(2, '0');
    var mm = String(d.getMinutes()).padStart(2, '0');
    note.textContent = 'تم التحديث ' + hh + ':' + mm;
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
  if (slow) { return; }

  // 3) official watch links: Supabase table first, static JSON only if the table is unreachable
  var SB_URL = 'https://kcflbapeptqeqfbpttcd.supabase.co';
  var SB_KEY = 'sb_publishable_BMoO80qwoOzTt18sOSxB3w_zaXuZ_yX';

  function paintWatch(map) {
    Array.prototype.forEach.call(document.querySelectorAll('.watch-slot[data-match]'), function (el) {
      var b = map[el.getAttribute('data-match')];
      var url = (b && typeof b.url === 'string') ? b.url : '';
      var ok = false;
      if (url) {
        try { var u = new URL(url); ok = (u.protocol === 'http:' || u.protocol === 'https:'); } catch (e) { ok = false; }
      }
      if (!ok) return;
      var a = document.createElement('a');
      a.className = 'watch-on';
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener nofollow';
      a.textContent = 'شاهد رسمي' + (b.channel ? ' · ' + b.channel : '');
      el.textContent = '';
      el.appendChild(a);
    });
  }

  function watchFromJson(base) {
    return fetch(base + '/data/broadcasts.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('bad status');
      return r.json();
    }).then(function (d) {
      paintWatch((d && d.matches) || {});
    }).catch(function () {});
  }

  function hydrateBroadcasts() {
    if (!document.querySelector('.watch-slot[data-match]')) return Promise.resolve();
    var base = (window.LK_BASE || '');
    return fetch(SB_URL + '/rest/v1/broadcasts?select=slug,channel,url', {
      cache: 'no-store',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }
    }).then(function (r) {
      if (!r.ok) throw new Error('bad status');
      return r.json();
    }).then(function (rows) {
      var map = {};
      (rows || []).forEach(function (r) { map[r.slug] = { channel: r.channel, url: r.url }; });
      paintWatch(map);
    }).catch(function () {
      return watchFromJson(base);
    });
  }

  if ('requestIdleCallback' in window) {
    requestIdleCallback(function () { hydrateBroadcasts(); refreshMatches(); refreshTable(); }, { timeout: 2500 });
  } else {
    setTimeout(function () { hydrateBroadcasts(); refreshMatches(); refreshTable(); }, 1200);
  }
})();
