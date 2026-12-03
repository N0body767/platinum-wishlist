const fs = require('fs');
const p = 'app/assets/www/index.html';
let h = fs.readFileSync(p, 'utf8');
const css = fs.readFileSync('build/profile.css', 'utf8');
const js = fs.readFileSync('build/profile.js', 'utf8');

// 1. CSS 插到 /* sheet */ 之前
const cssMark = '  /* sheet */';
if (h.indexOf(cssMark) < 0) { console.error('css mark missing'); process.exit(1); }
h = h.replace(cssMark, css + '\n' + cssMark);

// 2. JS 替换 me 段
const jsStart = '  /* ---------- me ---------- */';
const jsEnd = '  /* ---------- back ---------- */';
const i = h.indexOf(jsStart), j = h.indexOf(jsEnd);
if (i < 0 || j < 0 || j < i) { console.error('js marks missing'); process.exit(1); }
h = h.slice(0, i) + js + '\n' + h.slice(j);

// 3. 切到「我的」时若无缓存则拉取
const tabHook = `      $('page-' + t.dataset.page).classList.add('on');
      closeSheet();`;
const tabHookNew = `      $('page-' + t.dataset.page).classList.add('on');
      closeSheet();
      if(t.dataset.page === 'me' && localStorage.getItem(IDKEY) && !userCache){
        showLoadingProfile();
        fetchUser(false);
      }`;
if (h.indexOf(tabHook) < 0) { console.error('tab hook missing'); process.exit(1); }
h = h.replace(tabHook, tabHookNew);

fs.writeFileSync(p, h);
console.log('spliced, len =', h.length);
