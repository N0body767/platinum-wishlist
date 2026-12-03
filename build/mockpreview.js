const fs = require('fs');
let h = fs.readFileSync('app/assets/www/index.html', 'utf8');

const GAMES = {
  ok: true, page: 1, hasMore: true,
  items: [
    { id: '13822', name: '刺客信条 奥德赛', plat: 'PS4', pct: '21.52', label: '麻烦', prog: 29, total: 32, diff: 6, hours: 50, day: '7天前 00:22', time: '16.6天',
      cover: 'https://image.api.playstation.com/trophy/np/NPWR13822_00_00E63FD8AB71E35431D284C875D26290C020A6ED1A/DEE0D4E5A10A52EA06309E73E38FDA92B759C1DC.PNG' },
    { id: '25716', name: '模拟山羊3', plat: 'PS5', pct: '2.02', label: '极难', prog: 58, total: 12, diff: 9, hours: 55, day: '11天前 23:42', time: '10.1天',
      cover: 'https://psnobj.prod.dl.playstation.net/psnobj/NPWR25716_00/582a0e08-68ee-403b-862a-8f61e45a4201.png' },
    { id: '15600', name: '乐高 DC超级反派', plat: 'PS4', pct: '9.14', label: '困难', prog: 100, total: 76, diff: 7, hours: 85, day: '10-31 00:10', time: '1.1个月',
      cover: 'https://image.api.playstation.com/trophy/np/NPWR15600_00_00AEDDE496F8522F61DFA88E4CCBFAC91A6A265F64/F746151E82C1895AE72620AF8712F7303722077A.PNG' }
  ]
};

const PROGRESS = {
  ok: true,
  map: {
    '13822': { id: '13822', name: '刺客信条 奥德赛', prog: 29, white: 0, gold: 0, silver: 4, bronze: 28, total: 32, pct: '21.52', diff: 6, hours: 50 },
    '25716': { id: '25716', name: '模拟山羊3', prog: 58, white: 0, gold: 0, silver: 7, bronze: 5, total: 12, pct: '2.02', diff: 9, hours: 55 },
    '15600': { id: '15600', name: '乐高 DC超级反派', prog: 100, white: 1, gold: 2, silver: 10, bronze: 63, total: 76, pct: '9.14', diff: 7, hours: 85 },
    '25264': { id: '25264', name: '艾尔登法环', prog: 76, white: 1, gold: 3, silver: 9, bronze: 18, total: 31, pct: '66.12', diff: 8, hours: 80 },
    '21166': { id: '21166', name: '只狼：影逝二度', prog: 41, white: 0, gold: 1, silver: 5, bronze: 12, total: 18, pct: '58.59', diff: 9, hours: 60 }
  }
};

const SEARCH = {
  ok: true,
  items: [
    { id: '25900', name: '刺客信条 幻景', pct: '31.20', plat: 'PS5', total: 51, diff: 6, hours: 35,
      cover: 'https://image.api.playstation.com/trophy/np/NPWR25900_00_00A1/AAA.PNG' },
    { id: '24123', name: '刺客信条 英灵殿', pct: '12.40', plat: 'PS4', total: 51, diff: 7, hours: 100,
      cover: 'https://image.api.playstation.com/trophy/np/NPWR24123_00_00A1/BBB.PNG' },
    { id: '18899', name: '刺客信条 起源', pct: '38.10', plat: 'PS4', total: 51, diff: 5, hours: 55, cover: '' },
    { id: '30001', name: '模拟山羊 重制版', pct: '44.00', plat: 'PS5', total: 30, diff: 6, hours: 20, cover: '' }
  ]
};

const TROPHY = JSON.parse(fs.readFileSync('build/mock_trophies.json', 'utf8'));

const MOCK = {
  ok: true,
  user: {
    name: 'SkyFantasyHong', level: 'Lv 542', exp: '75', rank: '80',
    avatar: 'https://psn-rsc.prod.dl.playstation.net/psn-rsc/avatar/HP9000/CUSA07350_00-AVATAR0000000001_7A2E1D30618C4FC3E084_l.png',
    platinum: 255, gold: 1423, silver: 2422, bronze: 5645,
    games: 264, perfect: 259, pit: 0, rate: '99.34', trophies: 9745
  },
  recent: [
    { name: '刺客信条 奥德赛', cover: GAMES.items[0].cover, plat: 'PS4', pct: '21.53', prog: 29, day: '7天前 00:22', time: '16.6' },
    { name: '模拟山羊3', cover: GAMES.items[1].cover, plat: 'PS5', pct: '2.02', prog: 58, day: '11天前 23:42', time: '10.1' },
    { name: '乐高 DC超级反派', cover: GAMES.items[2].cover, plat: 'PS4', pct: '9.14', prog: 100, day: '10-31 00:10', time: '' }
  ]
};

const seedList = [
  { name: '艾尔登法环', sub: 'PS5 · 白金率 66%', hours: '80', diff: 8, grad: 0, cover: '', pid: '25264' },
  { name: '只狼：影逝二度', sub: 'PS5 · 动作', hours: '60', diff: 9, grad: 8, cover: '', pid: '21166' },
  { name: '宇宙机器人', sub: 'PS5 · 白金率 61%', hours: '20', diff: 3, grad: 5, cover: '' },
  { name: '战神：诸神黄昏', sub: 'PS5 · 白金率 48%', hours: '50', diff: 6, grad: 1, cover: '', pid: '25716' },
  { name: '地平线 西之绝境', sub: 'PS5 · 开放世界', hours: '45', diff: 5, grad: 3, cover: '' },
  { name: '最后生还者 第二部', sub: 'PS5 · 剧情', hours: '35', diff: 7, grad: 6, cover: '' }
];

const mock = `
<script>
(function(){
  try{
    localStorage.setItem('ps-platinum-psnid', 'skyfantasyhong');
    localStorage.removeItem('ps-platinum-user-v1');
    localStorage.removeItem('ps-platinum-progress-v1');
    localStorage.removeItem('ps-platinum-reco-v1');
    localStorage.setItem('ps-platinum-wishlist-v2', ${JSON.stringify(JSON.stringify(seedList))});
  }catch(e){}
  var MOCK = ${JSON.stringify(MOCK)};
  var GAMES = ${JSON.stringify(GAMES)};
  var PROG = ${JSON.stringify(PROGRESS)};
  var SEARCH = ${JSON.stringify(SEARCH)};
  var TROPHY = ${JSON.stringify(TROPHY)};
  window.Android = {
    user: function(id, cid){ setTimeout(function(){ window.__onUser(cid, JSON.stringify(MOCK)); }, 200); },
    games: function(id, page, cid){ setTimeout(function(){ window.__onGames(cid, JSON.stringify(GAMES)); }, 260); },
    progress: function(id, csv, cid){ setTimeout(function(){ window.__onProgress(cid, JSON.stringify(PROG)); }, 260); },
    trophies: function(pid, cid){ setTimeout(function(){ window.__onTrophies(cid, JSON.stringify(TROPHY)); }, 260); },
    search: function(kw, cid){ setTimeout(function(){ window.__onResults(cid, JSON.stringify(SEARCH)); }, 220); },
    openUrl: function(u){ document.title = 'OPEN:' + u; },
    copy: function(){}, toast: function(){}
  };
})();
</script>
`;

const hook = `
<script>
var st = new URLSearchParams(location.search).get('state');
setTimeout(function(){
  try{
    if(st === 'pick'){ document.getElementById('importBtn').click(); }
    if(st === 'act'){ var c = document.querySelector('.row .chev'); if(c) c.click(); }
    if(st === 'edit'){ var nm = document.querySelector('.row .name'); if(nm) nm.click(); }
    if(st === 'me'){ document.querySelector('.tab[data-page="me"]').click(); }
    if(st === 'search'){ document.querySelector('.tab[data-page="search"]').click(); }
    if(st === 'trophy'){ var m = document.querySelector('.row .mine'); if(m) m.click(); }
    if(st === 'rec'){ var sc = document.querySelector('#list'); if(sc) sc.scrollTop = sc.scrollHeight; }
  }catch(e){}
}, 1100);
</script>
`;

h = h.replace('<body>', '<body>' + mock).replace('</body>', hook + '</body>');
fs.writeFileSync('shots/preview.html', h);
console.log('preview written');
