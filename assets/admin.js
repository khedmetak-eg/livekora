/* إدارة روابط المشاهدة — يقرأ البطاقات من الصفحة ويولّد ملف JSON */
(function () {
  'use strict';
  var box = document.getElementById('out');
  var statusEl = document.getElementById('status');
  var genBtn = document.getElementById('gen');
  if (!box || !genBtn) return;

  var README = 'روابط المشاهدة الرسمية. المفتاح هو معرّف المباراة. ضع channel اسم القناة و url رابط المشاهدة الرسمي فقط.';

  function isHttp(u) {
    try {
      var p = new URL(u);
      return p.protocol === 'http:' || p.protocol === 'https:';
    } catch (e) { return false; }
  }

  function setStatus(kind, html) {
    if (!statusEl) return;
    statusEl.className = 'admin-status ' + kind;
    statusEl.innerHTML = html;
    statusEl.style.display = 'block';
  }

  genBtn.addEventListener('click', function () {
    var cards = document.querySelectorAll('#editor [data-slug]');
    var out = { _readme: README, matches: {} };
    var errors = [], added = 0, empty = 0;

    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var slug = card.getAttribute('data-slug');
      var name = card.getAttribute('data-name') || slug;
      var ch = (card.querySelector('.ch').value || '').trim();
      var url = (card.querySelector('.url').value || '').trim();

      if (!ch && !url) { empty++; continue; }
      if (url && !isHttp(url)) {
        errors.push(name + ': الرابط لازم يبدأ بـ http:// أو https://');
        continue;
      }
      out.matches[slug] = { channel: ch, url: url };
      added++;
    }

    box.value = JSON.stringify(out, null, 2);
    box.focus();
    box.select();

    if (errors.length) {
      setStatus('bad', '<b>الملف اتولد، بس فيه روابط مرفوضة:</b><ul>' +
        errors.map(function (e) { return '<li>' + e + '</li>'; }).join('') + '</ul>');
      return;
    }
    if (!added) {
      setStatus('warn', '<b>مفيش روابط في الصفحة.</b> اكتب اسم القناة أو الرابط في بطاقة مباراة واحدة على الأقل، وبعدها اضغط «توليد الملف». لو سيبت مباراة فاضية، هتفضل على الموقع برسالة «سيتم الإعلان عن القناة».');
      return;
    }
    setStatus('ok', '<b>تم توليد الملف.</b> ' + added + ' مباراة ببيانات' +
      (empty ? '، و' + empty + ' بدون روابط (هتفضل على رسالة «سيتم الإعلان عن القناة»)' : '') +
      '. انسخ الناتج من الصندوق، والصقه في <code>data/broadcasts.json</code> على GitHub، واضغط Commit. التغيير يظهر على الموقع خلال دقيقة.');
  });
})();
