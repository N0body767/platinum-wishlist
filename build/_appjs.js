
(function(){
  'use strict';
  var KEY = 'ps-platinum-wishlist-v2';
  var IDKEY = 'ps-platinum-psnid';

  var GRADS = [
    'linear-gradient(160deg,#1E3C72,#2A5298)',
    'linear-gradient(160deg,#2B1055,#7597DE)',
    'linear-gradient(160deg,#4E342E,#A1887F)',
    'linear-gradient(160deg,#0F2027,#2C5364)',
    'linear-gradient(160deg,#42275A,#734B6D)',
    'linear-gradient(160deg,#1A2980,#26D0CE)',
    'linear-gradient(160deg,#3A1C71,#D76D77)',
    'linear-gradient(160deg,#0B486B,#F56217)',
    'linear-gradient(160deg,#200122,#6F0000)',
    'linear-gradient(160deg,#141E30,#243B55)'
  ];

  var DEFAULT = [
    {name:'艾尔登法环', sub:'PS5 · 白金率 66%', hours:'80', diff:8, grad:0, cover:''},
    {name:'只狼：影逝二度', sub:'PS5 · 动作', hours:'60', diff:9, grad:8, cover:''},
    {name:'宇宙机器人', sub:'PS5 · 白金率 61%', hours:'20', diff:3, grad:5, cover:''},
    {name:'战神：诸神黄昏', sub:'PS5 · 白金率 48%', hours:'50', diff:6, grad:1, cover:''},
    {name:'地平线 西之绝境', sub:'PS5 · 开放世界', hours:'45', diff:5, grad:3, cover:''},
    {name:'最后生还者 第二部', sub:'PS5 · 剧情', hours:'35', diff:7, grad:6, cover:''}
  ];

  var items, editing = -1, curGrad = 0, addedIds = {}, pendingPid = '', actIndex = -1;

  function $(id){ return document.getElementById(id); }
  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  function load(){
    try{
      var raw = localStorage.getItem(KEY);
      if(raw){ var v = JSON.parse(raw); if(v && v.length !== undefined) return v; }
    }catch(e){}
    return DEFAULT.map(function(o){ return JSON.parse(JSON.stringify(o)); });
  }
  function persist(){
    try{ localStorage.setItem(KEY, JSON.stringify(items)); }catch(e){}
  }
  function diffMeta(d){
    if(d <= 3) return {c:'#3DD68C', t:'轻松'};
    if(d <= 6) return {c:'#FFC043', t:'适中'};
    if(d <= 8) return {c:'#FF8A3D', t:'困难'};
    return {c:'#FF4D5E', t:'极限'};
  }
  function initial(n){ return (n || '?').trim().charAt(0).toUpperCase(); }

  var toastTimer;
  function toast(msg){
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ t.classList.remove('on'); }, 1900);
  }

  /* ---------- render list ---------- */
  function render(){
    var listEl = $('list');
    listEl.innerHTML = '';
    if(!items.length){
      listEl.innerHTML = '<div class="empty">还没有目标游戏<br>点右上角 + 添加，或去「搜索」抓取</div>';
    }
    items.forEach(function(it, i){
      var m = diffMeta(it.diff);
      var filled = Math.round(it.diff / 10 * 6);
      var bars = '';
      for(var k = 0; k < 6; k++){
        bars += '<i style="background:' + (k < filled ? m.c : 'rgba(15,23,42,.1)') + '"></i>';
      }
      var cover = it.cover
        ? (it.cover.charAt(0) === 'h'
            ? '<img src="' + esc(it.cover) + '" alt="">'
            : '<span style="background:' + esc(it.cover) + ';position:absolute;inset:0"></span>' + esc(initial(it.name)))
        : esc(initial(it.name));
      var row = document.createElement('div');
      row.className = 'row';
      row.style.animationDelay = (i * 26) + 'ms';
      row.dataset.i = i;
      row.innerHTML =
        '<div class="idx">' + ('0' + (i+1)).slice(-2) + '</div>' +
        '<div class="cover" style="background:' + (it.cover && it.cover.charAt(0) === 'h' ? '#EEF1F5' : GRADS[it.grad % GRADS.length]) + '">' + cover + '</div>' +
        '<div class="meta"><div class="name">' + esc(it.name) + '</div>' +
          '<div class="sub">' + esc(it.sub || '未填写备注') + '</div></div>' +
        '<div class="hours">' + esc(it.hours || '—') + '<em>h</em></div>' +
        '<div class="diff"><div class="bars">' + bars + '</div>' +
          '<div class="dlabel" style="color:' + m.c + '">' + m.t + '</div></div>' +
        '<div class="chev">›</div>' + progHtml(it);
      listEl.appendChild(row);
    });
    appendExtras(listEl);

    var n = items.length;
    var totalH = 0, sumD = 0, hard = 0;
    items.forEach(function(o){
      var v = parseFloat(String(o.hours).replace(/[^\d.]/g, ''));
      if(!isNaN(v)) totalH += v;
      sumD += (Number(o.diff) || 0);
      if((Number(o.diff) || 0) >= 7) hard++;
    });
    var avg = n ? sumD / n : 0;
    $('sCount').textContent = n;
    $('sHours').innerHTML = Math.round(totalH) + '<i>h</i>';
    $('sDiff').textContent = avg ? avg.toFixed(1) : '0';
    $('mCount').textContent = n;
    $('mHours').innerHTML = Math.round(totalH) + '<i>h</i>';
    $('mDiff').textContent = avg ? avg.toFixed(1) : '0';
    $('mHard').textContent = hard;
  }

  /* ---------- swatches ---------- */
  var swWrap = $('swatches');
  GRADS.forEach(function(g, i){
    var d = document.createElement('div');
    d.className = 'sw';
    d.style.background = g;
    d.dataset.g = i;
    d.addEventListener('click', function(){
      curGrad = i;
      markSwatch();
      $('fCover').value = '';
      updatePreview();
    });
    swWrap.appendChild(d);
  });
  function markSwatch(){
    Array.prototype.forEach.call(swWrap.children, function(el, i){
      el.classList.toggle('on', i === curGrad);
    });
  }
  function updatePreview(){
    var p = $('preview');
    var url = $('fCover').value.trim();
    p.style.background = url ? '#EEF1F5' : GRADS[curGrad % GRADS.length];
    if(url) p.innerHTML = '<img src="' + esc(url) + '" alt="">';
    else p.textContent = initial($('fName').value || 'A');
  }
  $('fName').addEventListener('input', function(){ if(!$('fCover').value.trim()) updatePreview(); });
  $('fCover').addEventListener('input', updatePreview);

  /* ---------- sheet ---------- */
  function openSheet(i, preset){
    editing = (i === undefined ? -1 : i);
    pendingPid = '';
    var it = (i >= 0) ? items[i] : (preset || {name:'', sub:'', hours:'', diff:6, grad:curGrad, cover:''});
    $('sheetTitle').textContent = (i >= 0) ? '编辑目标' : '添加目标';
    $('fName').value = it.name || '';
    $('fSub').value = it.sub || '';
    $('fHours').value = it.hours || '';
    $('fDiff').value = it.diff || 6;
    $('fCover').value = it.cover || '';
    curGrad = Number(it.grad) || 0;
    $('delBtn').style.display = (i >= 0) ? 'block' : 'none';
    markSwatch(); syncDiff(); updatePreview();
    $('scrim').classList.add('on');
    $('sheet').classList.add('on');
  }
  function closeSheet(){
    $('scrim').classList.remove('on');
    $('sheet').classList.remove('on');
    $('actSheet').classList.remove('on');
    $('pickSheet').classList.remove('on');
    $('trophySheet').classList.remove('on');
    editing = -1;
    actIndex = -1;
  }
  function syncDiff(){
    var d = Number($('fDiff').value);
    var m = diffMeta(d);
    $('fDiffOut').textContent = d + ' · ' + m.t;
    $('fDiffOut').style.color = m.c;
    var p = ((d - 1) / 9 * 100).toFixed(0);
    $('fDiff').style.background = 'linear-gradient(90deg,' + m.c + ' ' + p + '%,#DDE3EA ' + p + '%)';
  }
  $('fDiff').addEventListener('input', syncDiff);
  $('addBtn').addEventListener('click', function(){ openSheet(-1); });
  $('closeBtn').addEventListener('click', closeSheet);
  $('scrim').addEventListener('click', closeSheet);

  $('saveBtn').addEventListener('click', function(){
    var name = $('fName').value.trim();
    if(!name){ $('fName').focus(); toast('请填写游戏名称'); return; }
    var wasEditing = editing >= 0;
    var data = {
      name: name,
      sub: $('fSub').value.trim(),
      hours: $('fHours').value.trim() || '—',
      diff: Number($('fDiff').value),
      grad: curGrad,
      cover: $('fCover').value.trim()
    };
    if(pendingPid) data.pid = pendingPid;
    else if(wasEditing && items[editing] && items[editing].pid) data.pid = items[editing].pid;
    pendingPid = '';

    if(wasEditing) items[editing] = data;
    else items.push(data);
    persist(); render(); closeSheet();
    toast(wasEditing ? '已保存' : '已添加');
  });

  $('delBtn').addEventListener('click', function(){
    if(editing >= 0){
      items.splice(editing, 1);
      persist(); render(); closeSheet(); toast('已删除');
    }
  });

  $('list').addEventListener('click', function(e){
    var tr = e.target.closest('[data-tr]');
    if(tr){
      var pi = Number(tr.closest('.row').dataset.i);
      if(items[pi]) openTrophies(items[pi].pid, items[pi].name);
      return;
    }
    var rec = e.target.closest('[data-rec]');
    if(rec){ addReco(Number(rec.dataset.rec)); return; }
    var row = e.target.closest('.row');
    if(!row) return;
    var i = Number(row.dataset.i);
    if(e.target.closest('.chev')) openAct(i);
    else openSheet(i);
  });

  /* ---------- 行操作：攻略 / 编辑 ---------- */
  function guideUrl(it){
    if(it && it.pid) return 'https://www.psnine.com/psngame/' + it.pid + '/topic';
    return 'https://www.psnine.com/psngame?title=' + encodeURIComponent((it && it.name) || '');
  }
  function openExternal(url){
    if(typeof Android !== 'undefined' && Android.openUrl){
      try{ Android.openUrl(url); return; }catch(e){}
    }
    window.open(url, '_blank');
  }
  function openAct(i){
    var it = items[i];
    if(!it) return;
    actIndex = i;
    $('actTitle').textContent = it.name;
    $('actGuideSub').textContent = it.pid
      ? 'psnine.com/psngame/' + it.pid + '/topic'
      : '按游戏名在 PSNINE 搜索';
    $('scrim').classList.add('on');
    $('actSheet').classList.add('on');
  }
  $('actGuide').addEventListener('click', function(){
    var it = items[actIndex];
    if(!it) return;
    openExternal(guideUrl(it));
    closeSheet();
  });
  $('actEdit').addEventListener('click', function(){
    var i = actIndex;
    $('actSheet').classList.remove('on');
    setTimeout(function(){ openSheet(i); }, 60);
  });
  $('actClose').addEventListener('click', closeSheet);

  /* ---------- 从 PSN 账号导入未完成 ---------- */
  var gSeq = 0, gCbs = {}, pickPage = 0, pickMore = false, pickBusy = false, pickAll = [];

  function nativeGames(id, page){
    return new Promise(function(resolve, reject){
      if(typeof Android === 'undefined' || !Android.games){
        reject(new Error('请在 App 内使用此功能'));
        return;
      }
      var cid = 'g' + (++gSeq);
      gCbs[cid] = {resolve: resolve, reject: reject};
      try{ Android.games(id, String(page), cid); }
      catch(e){ delete gCbs[cid]; reject(e); }
      setTimeout(function(){
        if(gCbs[cid]){ delete gCbs[cid]; reject(new Error('请求超时，请检查网络')); }
      }, 34000);
    });
  }
  window.__onGames = function(cid, json){
    var cb = gCbs[cid];
    if(!cb) return;
    delete gCbs[cid];
    var data;
    try{ data = JSON.parse(json); }catch(e){ cb.reject(new Error('数据解析失败')); return; }
    if(!data.ok){ cb.reject(new Error(data.msg || '读取失败')); return; }
    cb.resolve(data);
  };

  function openPick(){
    var id = (localStorage.getItem(IDKEY) || '').trim();
    if(!id){
      toast('请先在「我的」填写 PSN ID');
      closeSheet();
      goPage('me');
      setTimeout(function(){ $('psnId').focus(); }, 340);
      return;
    }
    pickPage = 0; pickMore = true; pickBusy = false; pickAll = [];
    $('pickList').innerHTML = '<div class="loading"><span class="spin"></span>正在读取 PSNINE 游戏记录…</div>';
    $('scrim').classList.add('on');
    $('pickSheet').classList.add('on');
    loadPick();
  }

  function loadPick(){
    if(pickBusy) return;
    pickBusy = true;
    var id = (localStorage.getItem(IDKEY) || '').trim();
    nativeGames(id, pickPage + 1).then(function(res){
      pickBusy = false;
      pickPage = res.page || (pickPage + 1);
      pickMore = !!res.hasMore;
      var fresh = (res.items || []).filter(function(g){ return (g.prog || 0) < 100; });
      pickAll = pickAll.concat(fresh);
      renderPick();
    }).catch(function(err){
      pickBusy = false;
      if(!pickAll.length){
        $('pickList').innerHTML = '<div class="empty">' + esc(err.message || '读取失败') +
          '<br>点这里重试</div>';
        $('pickList').querySelector('.empty').addEventListener('click', function(){ loadPick(); });
      }else{
        toast(err.message || '加载失败');
      }
    });
  }

  function renderPick(){
    if(!pickAll.length){
      $('pickList').innerHTML = '<div class="empty">没有未完成的游戏<br>你的游戏都白金了</div>';
      return;
    }
    var html = '';
    pickAll.forEach(function(g, i){
      var added = items.some(function(o){ return o.pid === g.id; });
      var bits = [];
      if(g.plat) bits.push(g.plat);
      if(g.pct) bits.push('完美率 ' + g.pct + '%');
      bits.push('我的进度 ' + (g.prog || 0) + '%');
      html += '<div class="prow">' +
        '<div class="rcover">' + (g.cover ? '<img src="' + esc(g.cover) + '" alt="">' : '') + '</div>' +
        '<div class="pmeta"><div class="rname">' + esc(g.name) + '</div>' +
          '<div class="psub">' + esc(bits.join(' · ')) + '</div>' +
          '<div class="pbar"><i style="width:' + Math.max(2, g.prog || 0) + '%"></i></div>' +
        '</div>' +
        '<div class="padd"><div class="addmini' + (added ? ' done' : '') + '" data-pack="' + i + '">' +
          (added ? '✓' : '+') + '</div></div>' +
      '</div>';
    });
    html += pickMore
      ? '<button class="morebtn" id="pickMoreBtn">加载更多（第 ' + (pickPage + 1) + ' 页）</button>'
      : '<div class="note" style="text-align:center;padding:14px 0 6px">已经到底了</div>';
    $('pickList').innerHTML = html;
  }

  $('pickList').addEventListener('click', function(e){
    var more = e.target.closest('#pickMoreBtn');
    if(more){
      more.textContent = '加载中…';
      more.disabled = true;
      loadPick();
      return;
    }
    var btn = e.target.closest('[data-pack]');
    if(!btn || btn.classList.contains('done')) return;
    var g = pickAll[Number(btn.dataset.pack)];
    if(!g) return;
    addFromPick(g, btn);
  });

  function addFromPick(g, btn){
    items.push({
      name: g.name,
      sub: (g.plat ? g.plat + ' · ' : '') + (g.pct ? '白金率 ' + g.pct + '%' : 'PSNINE'),
      hours: String(g.hours || ''),
      diff: g.diff || 6,
      grad: curGrad,
      cover: g.cover || '',
      pid: g.id
    });
    persist(); render();
    btn.classList.add('done');
    btn.textContent = '✓';
    toast('已加入：' + g.name);
  }

  $('importBtn').addEventListener('click', openPick);
  $('pickClose').addEventListener('click', closeSheet);

  /* ---------- pages ---------- */
  var tabs = document.querySelectorAll('.tab');
  Array.prototype.forEach.call(tabs, function(t){
    t.addEventListener('click', function(){
      Array.prototype.forEach.call(tabs, function(x){ x.classList.remove('on'); });
      t.classList.add('on');
      Array.prototype.forEach.call(document.querySelectorAll('.page'), function(p){ p.classList.remove('on'); });
      $('page-' + t.dataset.page).classList.add('on');
      closeSheet();
      if(t.dataset.page === 'me' && localStorage.getItem(IDKEY) && !userCache){
        showLoadingProfile();
        fetchUser(false);
      }
    });
  });
  function goPage(name){
    var t = document.querySelector('.tab[data-page="' + name + '"]');
    if(t) t.click();
  }

  /* ---------- psnine search ---------- */
  var cbSeq = 0, cbs = {};
  function nativeSearch(kw){
    return new Promise(function(resolve, reject){
      if(typeof Android === 'undefined' || !Android.search){
        reject(new Error('请在 App 内使用搜索功能'));
        return;
      }
      var id = 'c' + (++cbSeq);
      cbs[id] = {resolve: resolve, reject: reject};
      try{ Android.search(kw, id); }catch(e){ delete cbs[id]; reject(e); }
      setTimeout(function(){
        if(cbs[id]){ delete cbs[id]; reject(new Error('请求超时，请检查网络')); }
      }, 34000);
    });
  }
  window.__onResults = function(id, json){
    var cb = cbs[id];
    if(!cb) return;
    delete cbs[id];
    try{
      var data = JSON.parse(json);
      if(data.ok) cb.resolve(data.items || []);
      else cb.reject(new Error(data.msg || '抓取失败'));
    }catch(e){ cb.reject(e); }
  };

  function renderResults(list){
    var box = $('sres');
    if(!list.length){
      box.innerHTML = '<div class="empty">没有找到相关游戏<br>换个关键词试试</div>';
      return;
    }
    var html = '';
    list.forEach(function(g, i){
      var added = addedIds[g.id] || items.some(function(o){ return o.pid === g.id; });
      html += '<div class="res" data-i="' + i + '">' +
        '<div class="cover" style="background:#EEF1F5">' +
          (g.cover ? '<img src="' + esc(g.cover) + '" alt="">' : esc(initial(g.name))) + '</div>' +
        '<div class="meta"><div class="name">' + esc(g.name) + '</div>' +
        '<div class="tags">' +
          (g.plat ? '<span class="tag plat">' + esc(g.plat) + '</span>' : '') +
          (g.pct ? '<span class="tag pct">白金率 ' + esc(g.pct) + '%</span>' : '') +
          (g.total ? '<span class="tag">' + g.total + ' 奖杯</span>' : '') +
          (g.hours ? '<span class="tag">约 ' + g.hours + 'h</span>' : '') +
        '</div></div>' +
        '<div class="addmini' + (added ? ' done' : '') + '" data-add="' + i + '">' + (added ? '✓' : '+') + '</div>' +
      '</div>';
    });
    box.innerHTML = html;

    box.querySelectorAll('[data-add]').forEach(function(btn){
      btn.addEventListener('click', function(ev){
        ev.stopPropagation();
        var g = list[Number(btn.dataset.add)];
        if(btn.classList.contains('done')) return;
        openSheet(-1, {
          name: g.name,
          sub: (g.plat ? g.plat + ' · ' : '') + (g.pct ? '白金率 ' + g.pct + '%' : 'PSNINE'),
          hours: String(g.hours || ''),
          diff: g.diff || 6,
          grad: curGrad,
          cover: g.cover || ''
        });
        pendingPid = g.id;
      });
    });
  }

  function doSearch(){
    var kw = $('kw').value.trim();
    if(!kw){ toast('请输入游戏名'); return; }
    $('sres').innerHTML = '<div class="loading"><span class="spin"></span>正在从 PSNINE 抓取…</div>';
    nativeSearch(kw).then(function(list){
      renderResults(list);
      if(!list.length) toast('没有匹配结果');
    }).catch(function(err){
      $('sres').innerHTML = '<div class="empty">' + esc(err.message || '抓取失败') +
        '<br><span style="font-size:11px">可手动点右上角 + 添加游戏</span></div>';
    });
  }
  $('goBtn').addEventListener('click', doSearch);
  $('kw').addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); doSearch(); } });

  var HOT = ['艾尔登法环','只狼','宇宙机器人','战神','最终幻想','生化危机','怪物猎人','地平线'];
  $('chips').innerHTML = HOT.map(function(k){ return '<span class="chip">' + k + '</span>'; }).join('');
  $('chips').addEventListener('click', function(e){
    var c = e.target.closest('.chip');
    if(!c) return;
    $('kw').value = c.textContent;
    doSearch();
  });

  /* ---------- me / psnine profile ---------- */
  var UKEY = 'ps-platinum-user-v1';
  var userCache = null, loadingUser = false, uSeq = 0;
  var cbUser = {};

  function loadUCache(){
    try{
      var raw = localStorage.getItem(UKEY);
      if(raw){ var v = JSON.parse(raw); if(v && v.id) return v; }
    }catch(e){}
    return null;
  }
  function saveUCache(o){
    try{ localStorage.setItem(UKEY, JSON.stringify(o)); }catch(e){}
  }

  function showEmptyProfile(){
    $('mName').textContent = '未设置 PSN ID';
    $('importSub').textContent = '读取 PSNINE 游戏记录，一键加入未完成的';
    $('mSub').textContent = '填写 PSN ID 后自动同步 PSNINE 资料';
    $('mLv').hidden = true;
    $('mTrophies').hidden = true;
    $('mHStats').hidden = true;
    $('recentWrap').hidden = true;
    $('hAvatarImg').hidden = true;
    $('hAvatarImg').removeAttribute('src');
    $('hAvatarTxt').hidden = false;
    $('hAvatarTxt').textContent = 'P';
    $('refreshBtn').classList.remove('spin');
    var hi = $('homeAvatarImg');
    if(hi){ hi.hidden = true; hi.removeAttribute('src'); }
    $('homeAvatarTxt').hidden = false;
    $('homeAvatarTxt').textContent = 'MF';
  }

  function showLoadingProfile(){
    $('mName').textContent = '正在同步…';
    $('mSub').textContent = '读取 PSNINE 个人主页';
    $('mLv').hidden = true;
    $('mTrophies').hidden = true;
    $('mHStats').hidden = true;
    $('recentWrap').hidden = true;
    $('hAvatarImg').hidden = true;
    $('hAvatarTxt').hidden = false;
    $('hAvatarTxt').textContent = '…';
    $('refreshBtn').classList.add('spin');
  }

  /* 首页左上角头像与「我的」PSNINE 头像保持一致 */
  function setHomeAvatar(url, name){
    var img = $('homeAvatarImg'), txt = $('homeAvatarTxt');
    if(!img || !txt) return;
    if(url){
      img.hidden = false;
      img.onerror = function(){
        img.hidden = true;
        txt.hidden = false;
        txt.textContent = initial(name || 'P');
      };
      img.src = url;
      txt.hidden = true;
    }else{
      img.hidden = true;
      img.removeAttribute('src');
      txt.hidden = false;
      txt.textContent = initial(name || 'P');
    }
  }

  function paintUser(u, recent){
    if(!u) return;
    $('refreshBtn').classList.remove('spin');
    $('mName').textContent = u.name || 'PSN 用户';
    $('importSub').textContent = '已绑定 ' + (u.name || 'PSN') + ' · 挑选未完成的游戏';

    var bits = [];
    if(u.rank && u.rank !== '0') bits.push('排名 ' + u.rank);
    if(u.exp) bits.push('经验 ' + u.exp + '%');
    if(u.pit && u.pit !== '0') bits.push(u.pit + ' 个坑');
    $('mSub').textContent = bits.length ? bits.join(' · ') : 'PSNINE 个人主页';

    if(u.level){ $('mLv').hidden = false; $('mLv').textContent = u.level; }

    if(u.avatar){
      var img = $('hAvatarImg');
      img.hidden = false;
      img.onerror = function(){ img.hidden = true; $('hAvatarTxt').hidden = false; };
      img.src = u.avatar;
      $('hAvatarTxt').hidden = true;
      setHomeAvatar(u.avatar, u.name);
    }else{
      $('hAvatarImg').hidden = true;
      $('hAvatarTxt').hidden = false;
      $('hAvatarTxt').textContent = initial(u.name || 'P');
      setHomeAvatar('', u.name);
    }

    $('tP').textContent = u.platinum || 0;
    $('tG').textContent = u.gold || 0;
    $('tS').textContent = u.silver || 0;
    $('tB').textContent = u.bronze || 0;
    $('mTrophies').hidden = false;

    $('hGames').textContent = u.games || 0;
    $('hPerfect').textContent = u.perfect || 0;
    $('hRate').innerHTML = (u.rate || '0') + '<i>%</i>';
    $('hTrophies').textContent = u.trophies || 0;
    $('mHStats').hidden = false;

    var box = $('recentList');
    if(recent && recent.length){
      var html = '';
      recent.slice(0, 4).forEach(function(g){
        var sub = [];
        if(g.plat) sub.push(g.plat);
        if(g.pct) sub.push('完美 ' + g.pct + '%');
        if(g.day) sub.push(g.day);
        html += '<div class="rrow">' +
          '<div class="rcover">' + (g.cover ? '<img src="' + esc(g.cover) + '" alt="">' : '') + '</div>' +
          '<div class="rmeta"><div class="rname">' + esc(g.name) + '</div>' +
          '<div class="rsub">' + esc(sub.join(' · ')) + '</div></div>' +
          '<div class="rprog"><div class="rbar"><i style="width:' + (g.prog || 0) + '%"></i></div>' +
          '<div class="rpct">' + (g.prog || 0) + '%</div></div>' +
        '</div>';
      });
      box.innerHTML = html;
      $('recentWrap').hidden = false;
    }else{
      box.innerHTML = '<div class="rrow" style="color:var(--dim);font-size:11.5px">暂无公开的游玩记录</div>';
      $('recentWrap').hidden = false;
    }
  }

  function failUser(msg){
    loadingUser = false;
    $('refreshBtn').classList.remove('spin');
    $('mName').textContent = localStorage.getItem(IDKEY) || '未设置 PSN ID';
    $('mSub').textContent = msg || '同步失败，点右上角重试';
  }

  function fetchUser(force){
    var id = (localStorage.getItem(IDKEY) || '').trim();
    if(!id || loadingUser) return;
    if(typeof Android === 'undefined' || !Android.user){
      $('mSub').textContent = '请在 App 内使用同步功能';
      return;
    }
    loadingUser = true;
    $('refreshBtn').classList.add('spin');
    if(!force && !(userCache && userCache.id === id)) showLoadingProfile();

    var cid = 'u' + (++uSeq);
    cbUser[cid] = true;
    try{ Android.user(id, cid); }catch(e){ delete cbUser[cid]; loadingUser = false; failUser('调用失败'); return; }

    setTimeout(function(){
      if(cbUser[cid]){
        delete cbUser[cid];
        loadingUser = false;
        failUser('请求超时，请检查网络');
      }
    }, 34000);
  }

  window.__onUser = function(cid, json){
    if(!cbUser[cid]) return;
    delete cbUser[cid];
    loadingUser = false;
    var data;
    try{ data = JSON.parse(json); }catch(e){ failUser('数据解析失败'); return; }
    if(!data.ok){ failUser(data.msg || '同步失败'); return; }

    var id = localStorage.getItem(IDKEY) || '';
    userCache = {id: id, ts: Date.now(), user: data.user, recent: data.recent || []};
    saveUCache(userCache);
    paintUser(data.user, data.recent);
    toast('已同步 PSNINE 资料');
  };

  function renderProfile(){
    var id = localStorage.getItem(IDKEY) || '';
    $('psnId').value = id;
    userCache = loadUCache();
    if(!id){ showEmptyProfile(); return; }
    if(userCache && userCache.id === id){
      paintUser(userCache.user, userCache.recent);
      if(Date.now() - userCache.ts > 600000) fetchUser(false);
    }else{
      showLoadingProfile();
      fetchUser(false);
    }
  }

  /* 打开 PSNINE 站内同步页：登录态在 WebView 里，同步完回传数据 */
  function startP9Sync(){
    var id = (localStorage.getItem(IDKEY) || '').trim();
    if(!id){ toast('请先填写 PSN ID'); return; }
    if(typeof Android !== 'undefined' && Android.syncProfile){
      toast('正在打开 PSNINE 同步页…');
      try{ Android.syncProfile(id); return; }catch(e){}
    }
    fetchUser(true);
  }

  window.__onSyncDone = function(ok){
    loadingUser = false;
    $('refreshBtn').classList.remove('spin');
    if(!ok){ toast('已取消，数据未更新'); return; }
    try{ localStorage.removeItem(UKEY); }catch(e){}
    userCache = null;
    progMap = null; recoData = null;
    try{ localStorage.removeItem(PROGKEY); localStorage.removeItem(RECOKEY); }catch(e){}
    pickAll = []; pickPage = 0; pickMore = true;
    showLoadingProfile();
    fetchUser(true);
    toast('PSNINE 已同步，正在回传最新数据');
  };

  $('saveId').addEventListener('click', function(){
    var v = $('psnId').value.trim().replace(/^@/, '');
    var cur = localStorage.getItem(IDKEY) || '';
    if(!v){
      localStorage.removeItem(IDKEY);
      try{ localStorage.removeItem(UKEY); }catch(e){}
      userCache = null;
      showEmptyProfile();
      toast('已清除 PSN ID');
      return;
    }
    if(v !== cur){
      localStorage.setItem(IDKEY, v);
      try{ localStorage.removeItem(UKEY); }catch(e){}
      userCache = null;
      pickAll = []; pickPage = 0;
      showLoadingProfile();
    }
    startP9Sync();
  });

  $('refreshBtn').addEventListener('click', function(){ fetchUser(true); });


  /* ---------- 我的进度（按 pid 反查账号游戏记录） ---------- */
  var PROGKEY = 'ps-platinum-progress-v1';
  var progMap = null, progBusy = false, progSeq = 0, progCbs = {};

  function loadProgCache(){
    try{
      var v = JSON.parse(localStorage.getItem(PROGKEY) || 'null');
      if(v && v.map && Date.now() - v.ts < 1800000) return v.map;
    }catch(e){}
    return null;
  }
  function saveProgCache(){
    try{ localStorage.setItem(PROGKEY, JSON.stringify({ts: Date.now(), map: progMap || {}})); }catch(e){}
  }

  function progOf(it){
    if(!it || !it.pid) return null;
    if(!progMap) progMap = loadProgCache();
    return progMap ? (progMap[it.pid] || null) : null;
  }

  function chip(cls, label, n){
    return '<b class="' + cls + (n ? '' : ' z') + '">' + label + (n || 0) + '</b>';
  }

  function progHtml(it){
    if(!it.pid) return '';
    var p = progOf(it);
    if(!p){
      return progBusy ? '<div class="rowprog"><span class="noprog">同步我的进度…</span></div>' : '';
    }
    return '<div class="rowprog">' +
      '<div class="pbar"><i style="width:' + Math.max(2, Math.min(100, p.prog || 0)) + '%"></i></div>' +
      '<span class="ppct">' + (p.prog || 0) + '%</span>' +
      '<span class="mine" data-tr="' + esc(it.pid) + '">' +
        chip('p', '白', p.white) + chip('g', '金', p.gold) +
        chip('s', '银', p.silver) + chip('b', '铜', p.bronze) +
      '</span></div>';
  }

  function syncProgress(){
    if(!progMap) progMap = loadProgCache();
    var pids = [], seen = {};
    items.forEach(function(o){
      if(!o.pid || seen[o.pid]) return;
      seen[o.pid] = 1;
      if(!progMap || !progMap[o.pid]) pids.push(o.pid);
    });
    if(!pids.length || progBusy) return;
    var id = (localStorage.getItem(IDKEY) || '').trim();
    if(!id) return;
    if(typeof Android === 'undefined' || !Android.progress){
      if(!progMap) progMap = loadProgCache();
      return;
    }
    progBusy = true;
    var cid = 'p' + (++progSeq);
    progCbs[cid] = true;
    try{ Android.progress(id, pids.join(','), cid); }
    catch(e){ delete progCbs[cid]; progBusy = false; return; }
    setTimeout(function(){
      if(progCbs[cid]){ delete progCbs[cid]; progBusy = false; }
    }, 90000);
  }

  window.__onProgress = function(cid, json){
    if(!progCbs[cid]) return;
    delete progCbs[cid];
    progBusy = false;
    var data;
    try{ data = JSON.parse(json); }catch(e){ return; }
    if(!data.ok || !data.map) return;
    progMap = progMap || {};
    for(var k in data.map){ if(data.map.hasOwnProperty(k)) progMap[k] = data.map[k]; }
    saveProgCache();
    render();
  };

  /* ---------- 单游戏奖杯详情 ---------- */
  var TRKEY = 'ps-platinum-trophy-v1';
  var trSeq = 0, trCbs = {}, trOpen = '';

  function trLoad(pid){
    try{
      var all = JSON.parse(localStorage.getItem(TRKEY) || '{}');
      var v = all[pid];
      if(v && Date.now() - v.ts < 86400000) return v.data;
    }catch(e){}
    return null;
  }
  function trSave(pid, data){
    try{
      var all = JSON.parse(localStorage.getItem(TRKEY) || '{}');
      all[pid] = {ts: Date.now(), data: data};
      var ks = Object.keys(all);
      if(ks.length > 10){ for(var i = 0; i < ks.length - 10; i++) delete all[ks[i]]; }
      localStorage.setItem(TRKEY, JSON.stringify(all));
    }catch(e){}
  }

  function openTrophies(pid, name){
    if(!pid){ toast('这条是手动添加的，没有奖杯数据'); return; }
    trOpen = pid;
    $('trTitle').textContent = name || '奖杯列表';
    $('trSum').textContent = '读取中…';
    $('trList').innerHTML = '<div class="loading"><span class="spin"></span>正在读取奖杯列表…</div>';
    $('scrim').classList.add('on');
    $('trophySheet').classList.add('on');

    var cached = trLoad(pid);
    if(cached){ paintTrophies(cached); return; }
    if(typeof Android === 'undefined' || !Android.trophies){
      $('trSum').textContent = '';
      $('trList').innerHTML = '<div class="trend">请在 App 内查看奖杯</div>';
      return;
    }
    var cid = 't' + (++trSeq);
    trCbs[cid] = pid;
    try{ Android.trophies(pid, cid); }
    catch(e){ delete trCbs[cid]; $('trSum').textContent = '读取失败'; }
    setTimeout(function(){
      if(trCbs[cid]){ delete trCbs[cid]; $('trSum').textContent = '读取超时，请重试'; }
    }, 34000);
  }

  window.__onTrophies = function(cid, json){
    var pid = trCbs[cid];
    if(!pid) return;
    delete trCbs[cid];
    var data;
    try{ data = JSON.parse(json); }catch(e){ return; }
    if(!data.ok){
      if(cid && trOpen === pid){
        $('trSum').textContent = '';
        $('trList').innerHTML = '<div class="trend">' + esc(data.msg || '读取失败') + '</div>';
      }
      return;
    }
    trSave(pid, data);
    if(trOpen === pid) paintTrophies(data);
  };

  function paintTrophies(data){
    var c = data.counts || {};
    $('trSum').innerHTML =
      '<b style="color:#4C6076">白' + (c.p || 0) + '</b>' +
      '<b style="color:#B4861F">金' + (c.g || 0) + '</b>' +
      '<b style="color:#7C8794">银' + (c.s || 0) + '</b>' +
      '<b style="color:#A9703F">铜' + (c.b || 0) + '</b>';
    var ch = {platinum: '白', gold: '金', silver: '银', bronze: '铜'};
    var html = '';
    (data.items || []).forEach(function(t){
      html += '<div class="trrow" data-tid="' + esc(t.id) + '">' +
        '<div class="trdot ' + esc(t.ty) + '">' + (ch[t.ty] || '铜') + '</div>' +
        '<div class="trmain"><div class="trn">' + esc(t.n) + '</div>' +
          '<div class="trd">' + esc(t.d || '') + '</div></div>' +
        '<div class="trmeta"><div class="trtips">' + (t.tips || 0) + ' 攻略</div>' +
          '<div class="trpct">' + esc(t.pct ? t.pct + '%' : '') + ' ' + esc(t.r || '') + '</div></div>' +
      '</div>';
    });
    html = html
      ? html + '<div class="trend">点任意奖杯查看 PSNINE 攻略</div>'
      : '<div class="trend">这个游戏还没有奖杯资料</div>';
    $('trList').innerHTML = html;
  }

  $('trList').addEventListener('click', function(e){
    var row = e.target.closest('[data-tid]');
    if(!row) return;
    openExternal('https://www.psnine.com/trophy/' + row.dataset.tid);
  });
  $('trClose').addEventListener('click', closeSheet);

  /* ---------- 同类推荐 ---------- */
  var RECOKEY = 'ps-platinum-reco-v1';
  var recoData = null, recoBusy = false;

  function seriesKey(n){
    var s = String(n || '').replace(/[（(【\[][^)）】\]]*[)）】\]]/g, ' ').replace(/[™®]/g, ' ');
    s = s.split(/[:：]/)[0];
    s = s.split(/[\s·]+/)[0];
    return s.trim();
  }

  function recoSig(){
    return items.filter(function(o){ return o.pid; })
                .map(function(o){ return o.pid; }).sort().join(',');
  }

  function loadRecoCache(){
    try{
      var v = JSON.parse(localStorage.getItem(RECOKEY) || 'null');
      if(v && v.sig === recoSig() && Date.now() - v.ts < 21600000) return v.items;
    }catch(e){}
    return null;
  }
  function saveRecoCache(){
    try{ localStorage.setItem(RECOKEY, JSON.stringify({sig: recoSig(), ts: Date.now(), items: recoData || []})); }catch(e){}
  }

  function buildRecos(){
    if(recoBusy) return;
    var seeds = items.filter(function(o){ return o.pid; }).slice(0, 4);
    if(!seeds.length) return;
    if(typeof Android === 'undefined' || !Android.search) return;
    recoBusy = true;

    var have = {};
    items.forEach(function(o){ if(o.pid) have[o.pid] = 1; });
    var pool = {}, order = [];
    var chain = Promise.resolve();

    seeds.forEach(function(seed){
      chain = chain.then(function(){
        var kw = seriesKey(seed.name);
        if(!kw || kw.length < 2) return null;
        return nativeSearch(kw).then(function(res){
          var arr = (res && res.items) || res || [];
          arr.forEach(function(g){
            if(!g.id || have[g.id]) return;
            var score = 0, why = [];
            if(g.name && g.name.indexOf(kw) >= 0){ score += 6; why.push('同系列'); }
            var dd = Math.abs((g.diff || 0) - (seed.diff || 0));
            if(dd <= 1){ score += 3; why.push('难度相近'); }
            else if(dd <= 2){ score += 1; }
            var h1 = Number(g.hours) || 0, h2 = Number(seed.hours) || 0;
            if(h1 && h2 && Math.abs(h1 - h2) <= h2 * 0.35){ score += 2; why.push('时长相近'); }
            if(score <= 0) return;
            var prev = pool[g.id];
            if(prev){ if(score > prev.score){ prev.score = score; prev.why = why; } return; }
            pool[g.id] = {g: g, score: score, why: why, from: seed.name};
            order.push(g.id);
          });
        }).catch(function(){ return null; });
      });
    });

    chain.then(function(){
      recoData = order.map(function(k){ return pool[k]; })
                      .sort(function(a, b){ return b.score - a.score; })
                      .slice(0, 10);
      recoBusy = false;
      saveRecoCache();
      appendExtras($('list'));

    });
  }

  function whyText(list){
    if(!list || !list.length) return '相近';
    for(var i = 0; i < list.length; i++){ if(list[i] === '同系列') return '同系列'; }
    return list[0];
  }

  function recoBlock(){
    if(!items.length) return '';
    var data = recoData || loadRecoCache();
    if(!data){
      return '<div class="rechead"><b>同类推荐</b><span>正在分析…</span></div>';
    }
    if(!data.length) return '';
    var html = '<div class="rechead"><b>同类推荐</b><span>按系列与难度挑的</span></div>' +
               '<div class="recrow">';
    data.forEach(function(r, i){
      var g = r.g;
      var cover = g.cover
        ? '<div style="width:116px;height:64px;border-radius:9px;background:#EEF1F5 url(' + esc(g.cover) + ') center/cover no-repeat"></div>'
        : '<div class="ph" style="background:' + GRADS[i % GRADS.length] + '">' + esc(initial(g.name)) + '</div>';
      html += '<div class="rec" data-rec="' + i + '">' + cover +
        '<div class="rn">' + esc(g.name) + '</div>' +
        '<div class="rm"><span>' + esc(g.pct || '—') + '%</span>' +
          '<i>' + esc(diffMeta(g.diff || 6).t) + '</i>' +
          '<span>' + (g.hours || '—') + 'h</span></div>' +
        '<div class="why">' + esc(whyText(r.why)) + '</div>' +
        '<div class="add">+</div>' +
      '</div>';
    });
    return html + '</div>';
  }

  function appendExtras(listEl){
    var old = listEl.querySelector('.extra');
    if(old) old.parentNode.removeChild(old);
    var html = recoBlock();
    if(!html) return;
    var box = document.createElement('div');
    box.className = 'extra';
    box.innerHTML = html;
    listEl.appendChild(box);
  }

  function addReco(i){
    var data = recoData || loadRecoCache();
    var r = data && data[i];
    if(!r) return;
    if(items.some(function(o){ return o.pid === r.g.id; })){ toast('已经在清单里了'); return; }
    items.push({
      name: r.g.name,
      sub: (r.g.plat ? r.g.plat + ' · ' : '') + (r.g.pct ? '白金率 ' + r.g.pct + '%' : 'PSNINE'),
      hours: String(r.g.hours || ''),
      diff: r.g.diff || 6,
      grad: curGrad,
      cover: r.g.cover || '',
      pid: r.g.id
    });
    persist(); render(); syncProgress();
    toast('已加入：' + r.g.name);
  }

  /* ---------- back ---------- */
  window.__onBack = function(){
    if($('sheet').classList.contains('on') || $('actSheet').classList.contains('on')
       || $('pickSheet').classList.contains('on')
       || $('trophySheet').classList.contains('on')){ closeSheet(); return true; }
    if(!$('page-home').classList.contains('on')){ goPage('home'); return true; }
    return false;
  };

  /* ---------- clock ---------- */
  function clock(){} 

  items = load();
  progMap = loadProgCache();
  recoData = loadRecoCache();
  render();
  renderProfile();
  setTimeout(function(){
    syncProgress();
    var cached = recoData;
    if(!cached) buildRecos();
  }, 500);
})();
