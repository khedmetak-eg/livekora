// Refresh every source file the build reads. Safe to run from cron/CI:
// writes only into data/csv and data/open.
import fs from 'node:fs';
import path from 'node:path';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const SEASON_DIR = '2627';
const DIVS = ['E0', 'E1', 'SP1', 'I1', 'D1', 'F1', 'P1', 'N1', 'T1'];
const OPEN = [['dfb', 'dfb'], ['bl2', 'bl2'], ['bl3', 'bl3'], ['BLSupercup', 'BLSupercup']];

fs.mkdirSync('data/csv', { recursive: true });
fs.mkdirSync('data/open', { recursive: true });

async function grab(url, dest, opts = {}) {
  const res = await fetch(url, {
    headers: { 'user-agent': UA, referer: 'https://www.football-data.co.uk/downloadm.php', ...(opts.headers || {}) },
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw new Error(`empty ${url}`);
  fs.writeFileSync(dest, buf);
  return buf.length;
}

const report = { csv: {}, open: {}, failed: [] };

for (const div of DIVS) {
  const dest = path.join('data/csv', div + '.csv');
  try {
    report.csv[div] = await grab(`https://www.football-data.co.uk/mmz4281/${SEASON_DIR}/${div}.csv`, dest);
  } catch (e) {
    // keep the previous file rather than shipping an empty season
    report.failed.push(`${div}: ${e.message}`);
  }
}

try {
  report.csv.fixtures = await grab('https://www.football-data.co.uk/fixtures.csv', 'data/csv/fixtures.csv');
} catch (e) {
  report.failed.push(`fixtures: ${e.message}`);
}

for (const [shortcut, name] of OPEN) {
  try {
    const body = await fetch(`https://api.openligadb.de/getmatchdata/${shortcut}/2026`, {
      signal: AbortSignal.timeout(45000),
    });
    if (!body.ok) throw new Error(String(body.status));
    const text = await body.text();
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed) || !parsed.length) throw new Error('empty');
    fs.writeFileSync(path.join('data/open', name + '.json'), text);
    report.open[name] = parsed.length;
  } catch (e) {
    report.failed.push(`${name}: ${e.message}`);
  }
}

console.log(JSON.stringify(report));
if (report.failed.length) process.exitCode = 1;
