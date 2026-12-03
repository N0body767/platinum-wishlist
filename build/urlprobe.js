const fs = require('fs');
let h = fs.readFileSync('app/assets/www/index.html', 'utf8');

const seed = `<script>
try{
  localStorage.setItem('ps-platinum-wishlist-v2', JSON.stringify([
    {name:'艾尔登法环', sub:'PS5', hours:'80', diff:8, grad:0, cover:'', pid:'25264'}
  ]));
}catch(e){}
window.Android = { openUrl: function(u){ document.title = 'OPEN:' + u; } };
</script>`;

const hook = `<script>
setTimeout(function(){
  var c = document.querySelector('.row .chev'); if(c) c.click();
  setTimeout(function(){ var g = document.getElementById('actGuide'); if(g) g.click(); }, 250);
}, 350);
</script>`;

h = h.replace('<body>', '<body>' + seed).replace('</body>', hook + '</body>');
fs.writeFileSync('shots/urlprobe2.html', h);
console.log('written');
