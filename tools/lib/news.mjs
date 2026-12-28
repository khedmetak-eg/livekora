import { arDate, arLongDate, teamAr, fmtTime12 } from './data.mjs';
import { esc } from './render.mjs';

function scoreLine(m) {
  const home = esc(teamAr(m.home));
  const away = esc(teamAr(m.away));
  return `<li><b>${home}</b> <span class="score-inline"><b>${m.hg}</b><i>-</i><b>${m.ag}</b></span> <b>${away}</b></li>`;
}

export function buildNews(leagues, today, todaysMatches) {
  const items = [];
  const big5 = ['E0', 'SP1', 'I1', 'D1', 'F1'];

  for (const l of leagues.filter(x => big5.includes(x.div))) {
    const played = l.matches.filter(m => m.played).sort((a, b) => a.date.localeCompare(b.date));
    if (!played.length) continue;
    const lastDate = played[played.length - 1].date;
    const dates = [...new Set(played.map(m => m.date))].sort().reverse();
    const picked = [];
    for (const d of dates) {
      const group = played.filter(m => m.date === d);
      group.forEach(m => picked.push(m));
      if (picked.length >= 8 || picked.length >= dates.length) break;
    }
    const round = picked.sort((a, b) => a.date.localeCompare(b.date));
    const firstDate = round[0].date;
    const span = firstDate === lastDate ? arDate(lastDate) : `مباريات ${arDate(firstDate)} إلى ${arDate(lastDate)}`;
    const leader = l.standings[0];
    const second = l.standings[1];
    const gap = leader.pts - second.pts;
    const topScorer = [...round].sort((a, b) => (b.hg + b.ag) - (a.hg + a.ag))[0];
    const goals = round.reduce((s, m) => s + m.hg + m.ag, 0);

    const notable = topScorer ? `${esc(teamAr(topScorer.home))} و${esc(teamAr(topScorer.away))} قدّما أعلى نتيجة في الجولة (${topScorer.hg} مقابل ${topScorer.ag})` : '';

    items.push({
      id: `${l.div.toLowerCase()}-round-${lastDate}`,
      league: l.ar,
      leagueSlug: l.slug,
      title: `${l.ar}: ${esc(leader.ar)} في الصدارة بفارق ${gap} ${gap === 1 ? 'نقطة' : 'نقاط'}`,
      body: `<p>آخر ما لُعب في ${esc(l.ar)}: ${span}، ${round.length} مباراة سُجّل فيها ${goals} هدفاً${notable ? '، و' + notable : ''}.</p>
        <ul>${round.slice(-4).map(scoreLine).join('')}</ul>
        <p>النتائج أبقت ${esc(leader.ar)} في القمة برصيد ${leader.pts} نقطة من ${leader.p} مباراة، أمام ${esc(second.ar)} (${second.pts} نقطة). والجدول الكامل والمباريات القادمة على <a href="/league/${l.slug}/">صفحة ${esc(l.ar)}</a>.</p>`,
      sourceName: 'بيانات النتائج: football-data.co.uk',
      sourceUrl: 'https://www.football-data.co.uk/',
      date: lastDate,
    });
  }

  if (todaysMatches && todaysMatches.length) {
    const list = todaysMatches.slice(0, 6);
    items.push({
      id: `today-${today}`,
      league: 'مباريات اليوم',
      leagueSlug: '',
      title: `مباريات اليوم: ${list.length} مواجهة في الدوريات التي نغطيها`,
      body: `<p>تُلعب اليوم ${arLongDate(today)} ${list.length} مباراة في الدوريات التي يغطيها الموقع، وأبرزها:</p>
        <ul>${list.map(m => `<li>${esc(teamAr(m.home))} × ${esc(teamAr(m.away))}${(m.timeCairo || m.time) ? ' — ' + fmtTime12(m.timeCairo || m.time) : ''} <span class="muted">(${esc(m.league ? m.league.ar : '')})</span></li>`).join('')}</ul>
        <p>المواعيد بتوقيت القاهرة، وتُحدَّث النتائج بعد نهاية كل مباراة. تابعها مباشرة من <a href="/matches/">صفحة المباريات</a>.</p>`,
      sourceName: 'جدول المباريات: football-data.co.uk',
      sourceUrl: 'https://www.football-data.co.uk/fixtures.csv',
      date: today,
    });
  }

  // relegation watch across the big five, from the tables
  const bottom = leagues.filter(x => big5.includes(x.div)).map(l => {
    const b = l.standings[l.standings.length - 1];
    return `<li><b>${esc(l.ar)}:</b> ${esc(b.ar)} في المركز ${b.rank} برصيد ${b.pts} نقطة (${b.p} مباراة)</li>`;
  }).join('');
  items.push({
    id: `bottom-${today}`,
    league: 'تحليل',
    leagueSlug: '',
    title: 'من يقف في قاع الجداول؟ قراءة سريعة في الدوريات الخمسة',
    body: `<p>مع اقتراب منتصف الموسم، هذه أندية المؤخرة في الدوريات الخمسة الكبرى حسب آخر تحديث للجداول:</p><ul>${bottom}</ul>
      <p>الفارق بين البقاء والهبوط لا يُقاس بالمركز وحده: عدد المباريات المتبقية ومعدل النقاط وفارق الأهداف كلها تدخل الحساب في الجولات الأخيرة.</p>`,
    sourceName: 'جداول محسوبة من نتائج الموسم: football-data.co.uk',
    sourceUrl: 'https://www.football-data.co.uk/',
    date: today,
  });

  return items;
}
