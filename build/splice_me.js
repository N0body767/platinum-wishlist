const fs = require('fs');
const p = 'app/assets/www/index.html';
let h = fs.readFileSync(p, 'utf8');
const block = fs.readFileSync('build/me_page.html', 'utf8');

const startMark = '<!-- ============ 我的 ============ -->';
const endMark = '<!-- ============ 底部栏 ============ -->';
const i = h.indexOf(startMark);
const j = h.indexOf(endMark);
if (i < 0 || j < 0 || j < i) { console.error('markers not found'); process.exit(1); }

h = h.slice(0, i) + block + h.slice(j);
fs.writeFileSync(p, h);
console.log('me page replaced, len =', h.length);
