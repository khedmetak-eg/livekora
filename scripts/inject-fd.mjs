// Adds the fd.js loader to every page (idempotent). Skips admin/ so the editor is untouched.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TAG = '<script src="/livekora/assets/fd.js" defer></script>';
let changed = 0;
let seen = 0;

function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules' || name === 'admin') continue;
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) walk(full);
    else if (name.endsWith('.html')) {
      seen++;
      let html = fs.readFileSync(full, 'utf8');
      if (html.includes('assets/fd.js')) continue;
      const at = html.lastIndexOf('</body>');
      if (at < 0) continue;
      html = html.slice(0, at) + TAG + '\n' + html.slice(at);
      fs.writeFileSync(full, html);
      changed++;
    }
  }
}

walk(ROOT);
console.log(`pages: ${seen}, updated: ${changed}`);
