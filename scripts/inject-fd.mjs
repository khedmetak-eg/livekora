// Adds (or refreshes) the fd.js loader on every page. Skips admin/ so the editor is untouched.
// /assets/* is cached for a year by GitHub Pages, so bump V when fd.js changes.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const V = process.env.FD_V || '20261227b';
const TAG = `<script src="/livekora/assets/fd.js?v=${V}" defer></script>`;
const OLD = /<script src="\/livekora\/assets\/fd\.js[^"]*" defer><\/script>/g;
let changed = 0;
let seen = 0;

const OWNED = ['admin', 'news'];
function walk(dir, top) {
  for (const name of fs.readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules') continue;
    if (top && !OWNED.includes(name)) continue;
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) walk(full, false);
    else if (name.endsWith('.html')) {
      seen++;
      let html = fs.readFileSync(full, 'utf8');
      if (html.includes(`assets/fd.js?v=${V}`)) continue;
      if (OLD.test(html)) {
        OLD.lastIndex = 0;
        html = html.replace(OLD, TAG);
      } else {
        OLD.lastIndex = 0;
        const at = html.lastIndexOf('</body>');
        if (at < 0) continue;
        html = html.slice(0, at) + TAG + '\n' + html.slice(at);
      }
      fs.writeFileSync(full, html);
      changed++;
    }
  }
}

walk(ROOT, true);
console.log(`pages: ${seen}, updated: ${changed}, version: ${V}`);
