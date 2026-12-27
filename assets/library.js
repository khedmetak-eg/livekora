/* مكتبة الروابط — يضيف القنوات مرة واحدة، والموقع يوزّعها على المباريات */
(function () {
  'use strict';
  var SB = 'https://kcflbapeptqeqfbpttcd.supabase.co';
  var KEY = 'sb_publishable_BMoO80qwoOzTt18sOSxB3w_zaXuZ_yX';
  var BASE = (window.LK_BASE || '');
  var SESS = 'lk_admin_session';
  var RULES = 'lk_lib_rules';
  var state = { s: null, matches: [], rules: [], db: {} };

  function $(id) { return document.getElementById(id); }
  function msg(text, ok) {
    var el = $('lib-msg');
    if (!el) return;
    el.innerHTML = text || '';
    el.className = 'admin-status ' + (ok ? 'ok' : 'bad');
    el.style.display = text ? 'block' : 'none';
  }
  function isHttp(u) { try { var p = new URL(u); return p.protocol === 'http:' || p.protocol === 'https:'; } catch (e) { return false; } }
  function loadSess() { try { return JSON.parse(localStorage.getItem(SESS) || 'null'); } catch (e) { return null; } }
  function saveSess(s) { localStorage.setItem(SESS, JSON.stringify(s)); }
  function dropSess() { localStorage.removeItem(SESS); }
  function loadRules() { try { return JSON.parse(localStorage.getItem(RULES) || '[]'); } catch (e) { return []; } }
  function saveRules(r) { localStorage.setItem(RULES, JSON.stringify(r)); }

  function authFetch(path, opts) {
    opts = opts || {};
    var headers = { 'apikey': KEY, 'Content-Type': 'application/json' };
    if (opts.token) headers['Authorization'] = 'Bearer ' + opts.token;
    return fetch(SB + '/auth/v1' + path, { method: opts.method || 'GET', headers: headers, body: opts.body })
      .then(function (r) {
        return r.text().then(function (t) {
          var b = null; try { b = t ? JSON.parse(t) : null; } catch (e) {}
          if (!r.ok) {
            var m = (b && (b.msg || b.message || b.error_description || b.error)) || ('HTTP ' + r.status);
            var err = new Error(m); err.status = r.status; throw err;
          }
          return b;
        });
      });
  }
  function store(d) {
    var s = {
      access_token: d.access_token, refresh_token: d.refresh_token,
      expires_at: Date.now() + (((d.expires_in || 3600) * 1000) - 60000),
      email: (d.user && d.user.email) || ''
    };
    saveSess(s); state.s = s; return s;
  }
  function validSession() {
    var s = loadSess();
    if (!s || !s.access_token) return Promise.resolve(null);
    if (s.expires_at && s.expires_at > Date.now()) { state.s = s; return Promise.resolve(s); }
    return authFetch('/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: s.refresh_token }) })
      .then(store).catch(function () { dropSess(); return null; });
  }

  function loadMatches() {
    return fetch(BASE + '/live/', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        return Array.prototype.map.call(doc.querySelectorAll('.live-row[data-match]'), function (el) {
          return {
            slug: el.getAttribute('data-match'),
            league: el.getAttribute('data-league') || '',
            leagueName: el.getAttribute('data-league-name') || '',
            date: el.getAttribute('data-date') || '',
            time: el.getAttribute('data-time') || '',
            teams: (el.querySelector('.lr-teams') || {}).textContent || ''
          };
        });
      });
  }

  function loadDb() {
    var token = state.s ? state.s.access_token : null;
    return fetch(SB + '/rest/v1/broadcasts?select=slug,channel,url,updated_at', {
      headers: { 'apikey': KEY, 'Authorization': 'Bearer ' + (token || KEY) }, cache: 'no-store'
    }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
      var m = {};
      rows.forEach(function (r) { m[r.slug] = r; });
      state.db = m;
    }).catch(function () { state.db = {}; });
  }

  function ruleMatches(rule, m) {
    if (rule.league && rule.league !== 'any' && rule.league !== m.league) return false;
    if (rule.from && rule.to) {
      var t = m.time || '00:00';
      if (!(t >= rule.from && t < rule.to)) return false;
    }
    return true;
  }

  function assign(m) {
    for (var i = 0; i < state.rules.length; i++) {
      var r = state.rules[i];
      if (ruleMatches(r, m)) return { rule: r, index: i };
    }
    return null;
  }

  function ruleLabel(r) {
    var parts = [];
    parts.push(r.league === 'any' || !r.league ? 'كل الدوريات' : (r.leagueName || r.league));
    if (r.from && r.to) parts.push('من ' + r.from + ' إلى ' + r.to);
    return parts.join(' · ');
  }

  function render() {
    var box = $('lib-table');
    if (!box) return;
    if (!state.matches.length) { box.innerHTML = '<div class="card-pad muted">لا توجد مباريات قادمة في الصفحة الآن.</div>'; return; }
    var rows = state.matches.map(function (m) {
      var a = assign(m);
      var dbRow = state.db[m.slug];
      var assigned = a ? (a.rule.channel || 'قناة بدون اسم') : '—';
      var why = a ? ('قاعدة ' + (a.index + 1) + ': ' + ruleLabel(a.rule)) : 'لا قاعدة مطابقة';
      var current = dbRow && dbRow.url ? ('<a href="' + dbRow.url + '" target="_blank" rel="noopener nofollow">' + (dbRow.channel || 'رابط') + '</a>') : '<span class="muted">سيتم الإعلان عن القناة</span>';
      return '<tr><td class="team-cell"><b>' + m.teams + '</b><div class="muted small">' + (m.leagueName || m.league) + ' · ' + m.date + ' ' + m.time + '</div></td>' +
        '<td>' + assigned + '<div class="muted small">' + why + '</div></td>' +
        '<td>' + current + '</td></tr>';
    }).join('');
    box.innerHTML = '<div class="table-wrap"><table class="standings" style="min-width:0"><thead><tr><th class="team-cell">المباراة</th><th>هيتعين لها</th><th>الموجود الآن</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function renderRules() {
    var box = $('lib-rules');
    if (!box) return;
    if (!state.rules.length) { box.innerHTML = '<div class="card-pad muted">لا توجد قواعد بعد. أضف قناة ورابط من الأعلى.</div>'; return; }
    box.innerHTML = state.rules.map(function (r, i) {
      return '<div class="card card-pad" style="margin-bottom:8px;display:flex;gap:10px;align-items:flex-start">' +
        '<div style="flex:1"><b>' + (r.channel || 'بدون اسم') + '</b>' +
        '<div class="muted small">' + ruleLabel(r) + '</div>' +
        '<div class="small" style="direction:ltr;text-align:right;word-break:break-all">' + (r.url || '') + '</div></div>' +
        '<button type="button" class="lk-del" data-i="' + i + '" style="border:0;background:#fdecec;color:#8a1f1f;border-radius:8px;padding:6px 10px;cursor:pointer;font-family:inherit">حذف</button>' +
        '</div>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('.lk-del'), function (b) {
      b.addEventListener('click', function () {
        state.rules.splice(Number(b.getAttribute('data-i')), 1);
        saveRules(state.rules); renderRules(); render();
      });
    });
  }

  function addRule() {
    var ch = ($('r-channel').value || '').trim();
    var url = ($('r-url').value || '').trim();
    var lg = $('r-league').value;
    var from = ($('r-from').value || '').trim();
    var to = ($('r-to').value || '').trim();
    if (!ch) { msg('اكتب اسم القناة أولاً.', false); return; }
    if (!isHttp(url)) { msg('الرابط لازم يبدأ بـ <bdi dir="ltr">https://</bdi>', false); return; }
    if ((from && !to) || (!from && to)) { msg('لو حددت وقت البداية لازم تحدد النهاية والعكس.', false); return; }
    if (from && to && from >= to) { msg('وقت البداية لازم يكون قبل النهاية.', false); return; }
    var lgName = $('r-league').selectedOptions[0].textContent;
    state.rules.push({ channel: ch, url: url, league: lg, leagueName: lgName, from: from, to: to });
    saveRules(state.rules);
    $('r-channel').value = ''; $('r-url').value = ''; $('r-from').value = ''; $('r-to').value = '';
    msg('تمت إضافة القاعدة. شوف الجدول تحت عشان تتأكد إن كل مباراة واخدة القناة الصح.', true);
    renderRules(); render();
  }

  function publish() {
    var token = state.s && state.s.access_token;
    if (!token) { msg('لازم تسجل دخول الأول.', false); return; }
    var rows = [];
    state.matches.forEach(function (m) {
      var a = assign(m);
      if (a && a.rule.url) rows.push({ slug: m.slug, channel: a.rule.channel || '', url: a.rule.url });
    });
    if (!rows.length) { msg('مفيش مباريات هتتعين لها روابط بالقواعد الحالية.', false); return; }
    fetch(SB + '/rest/v1/broadcasts', {
      method: 'POST',
      headers: { 'apikey': KEY, 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(rows)
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error('HTTP ' + r.status + (t ? ' — ' + t.slice(0, 120) : '')); });
      return r.json();
    }).then(function () {
      msg('تم نشر ' + rows.length + ' رابط على الموقع.', true);
      return loadDb().then(render);
    }).catch(function (e) { msg('فشل النشر: ' + e.message, false); });
  }

  function boot() {
    $('lib-login').addEventListener('submit', function (e) {
      e.preventDefault();
      var email = ($('lib-email').value || '').trim();
      var pass = $('lib-pass').value || '';
      authFetch('/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: email, password: pass }) })
        .then(function (d) { store(d); afterAuth(); })
        .catch(function (err) { msg('تعذر الدخول: ' + err.message, false); });
    });
    $('lib-logout').addEventListener('click', function () { dropSess(); state.s = null; afterAuth(); });
    $('r-add').addEventListener('click', addRule);
    $('lib-publish').addEventListener('click', publish);
    $('lib-publish').disabled = true;

    state.rules = loadRules();
    renderRules();
    loadMatches().then(function (ms) {
      state.matches = ms;
      return loadDb();
    }).then(render).catch(function (e) { msg('تعذر تحميل المباريات: ' + e.message, false); });
  }

  function afterAuth() {
    var on = !!(state.s && state.s.access_token);
    $('lib-authbox').style.display = on ? 'none' : 'block';
    $('lib-work').style.display = 'block';
    $('lib-logout').style.display = on ? 'inline-block' : 'none';
    $('lib-publish').disabled = !on;
    $('lib-publish').style.opacity = on ? '1' : '.5';
    $('lib-who').textContent = on ? ('مسجل كـ ' + (state.s.email || '')) : 'مش مسجل دخول — تقدر تجهز القواعد، والنشر يحتاج دخول.';
    if (on) loadDb().then(render);
  }

  validSession().then(function (s) { state.s = s; }).catch(function () {}).then(function () {
    boot();
    afterAuth();
  });
})();
