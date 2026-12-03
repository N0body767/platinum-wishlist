const fs = require('fs');
let h = fs.readFileSync('app/assets/www/index.html', 'utf8');

const dbg = `
<div id="pr" style="position:fixed;left:0;top:0;right:0;z-index:999;background:#fff;color:#000;font:11px monospace;padding:3px;white-space:pre"></div>
<script>
setTimeout(function(){
  var a = document.querySelector('.appbar').getBoundingClientRect();
  var t = document.querySelector('.appbar h1').getBoundingClientRect();
  var p = document.querySelector('.page.on').getBoundingClientRect();
  document.querySelector('.appbar h1').style.outline = '2px solid red';
  document.querySelector('.appbar').style.outline = '1px solid lime';
  var d = document.getElementById('pr');
  d.textContent = 'page.top=' + p.top.toFixed(1) + ' page.h=' + p.height.toFixed(1)
    + ' | appbar.top=' + a.top.toFixed(1) + ' h=' + a.height.toFixed(1)
    + ' | h1.top=' + t.top.toFixed(1) + ' h=' + t.height.toFixed(1)
    + ' | docScroll=' + document.documentElement.scrollTop
    + ' vh=' + innerHeight + ' docH=' + document.documentElement.scrollHeight;
}, 700);
</script>
`;

h = h.replace('</body>', dbg + '</body>');
fs.writeFileSync('shots/probe.html', h);
console.log('probe written');
