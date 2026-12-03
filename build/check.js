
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

  /* ---------- 清单筛选 ---------- */
  var homeFilter = 'all';
  $('homeChips').addEventListener('click', function(e){
    var c = e.target.closest ? e.target.closest('.hchip') : null;
    if(!c) return;
    homeFilter = c.getAttribute('data-f') || 'all';
    var kids = this.children;
    for(var i = 0; i < kids.length; i++){
      kids[i].classList.toggle('on', kids[i] === c);
    }
    render();
  });

  /* ---------- 已白金（PSNINE 游戏记录 + PSN 奖杯组） ---------- */
  var PLATKEY = 'ps-platinum-plat-v1';
  var plats = [], platCache = null, platBusy = false, platSeq = 0, platCbs = {};
  var platKeys = {}, platPids = {}, platTids = {};

  function loadPlatCache(){
    try{
      var v = JSON.parse(localStorage.getItem(PLATKEY) || 'null');
      var id = (localStorage.getItem(IDKEY) || '').trim();
      if(v && v.items && (!id || !v.id || v.id === id)) return v;
    }catch(e){}
    return null;
  }
  function savePlatCache(){
    try{ localStorage.setItem(PLATKEY, JSON.stringify(platCache || {ts: Date.now(), items: plats})); }catch(e){}
  }

  /**
   * psnine 的「总耗时」是首次游玩到最近一次游玩的跨度（能到「1.1个月」），
   * 不能当真实游玩时长用；这里只认 PSN 官方记录（复用 playedOf 的匹配链路）。
   */
  function autoPlayed(pid, name){
    var r = playedOf({pid: pid || '', name: name || ''});
    return (r && r.v > 0) ? r.v : 0;
  }

  /** 已白金条目手动绑定 PS App 记录：key → titleId */
  var BINDKEY = 'ps-platinum-platbind-v1';
  var bindCache = null;
  function loadBinds(){
    if(bindCache) return bindCache;
    try{ bindCache = JSON.parse(localStorage.getItem(BINDKEY) || '{}'); }
    catch(e){ bindCache = {}; }
    return bindCache;
  }
  function saveBind(k, tid){
    var b = loadBinds();
    if(tid){ b[k] = tid; } else { delete b[k]; }
    try{ localStorage.setItem(BINDKEY, JSON.stringify(b)); }catch(e){}
  }

  /** 把 psnine 条目 / PSN 奖杯组都归成同一种结构，去重后供 UI 用 */
  function buildPlats(){
    var out = [], seen = {}, keys = {}, pids = {}, tids = {};

    /**
     * 同一款游戏可能同时出现在 psnine（中文名）和 PSN（英文名）两侧：
     * 名称归一相同 → 去掉；两边都连到同一条 PSN 记录 → 也去掉，避免数量和时长翻倍。
     */
    function addPlat(o){
      var k = nmKey(o.name) || ('p' + (o.pid || ''));
      if(!k || seen[k]) return false;
      var pidKey = String(o.pidKey || o.pid || '');
      if(pidKey && pids[pidKey]) return false;
      var bkey = pidKey ? ('p' + pidKey) : (o.npwr ? ('k' + o.npwr) : ('n' + k));
      var bindTid = loadBinds()[bkey] || '';
      var list;
      if(bindTid && psnIndex().tid[bindTid]){
        // 手动绑定优先：用户点过名的就是它，不再猜
        list = [psnIndex().tid[bindTid]];
      }else{
        list = psnTitlesFor(o.name, pidKey, o.npwr || '');
        if(!list.length){
          // 中英 / 简繁都对不上时，用英文原件、繁体名做一次宽松比对
          var names = [o.name];
          if(pidKey){
            var al = aliasOf(pidKey);
            if(al && al.en) names.push(al.en);
            var g0 = npcOf('NPWR' + ('00000' + pidKey).slice(-5));
            if(g0 && g0.n) names.push(g0.n);
          }
          if(o.npwr){
            var g1 = npcOf(o.npwr);
            if(g1 && g1.n) names.push(g1.n);
          }
          var loose = looseFindOne(names, tids);
          if(loose) list = [loose];
        }
      }
      var clash = false, mins = 0, ids = [];
      list.forEach(function(t){
        var id = t.tid || t.n;
        if(id && tids[id]) clash = true;
        if(id) ids.push(id);
        mins += Number(t.min) || 0;
      });
      if(clash && bindTid){
        // 用户显式绑定这条记录：把原来占用它的条目让出来，避免重复计入
        for(var qi = out.length - 1; qi >= 0; qi--){
          var op = out[qi], ov = false;
          if(!op.tids || !op.tids.length) continue;
          for(var qj = 0; qj < ids.length; qj++){
            if(op.tids.indexOf(ids[qj]) >= 0){ ov = true; break; }
          }
          if(!ov) continue;
          op.tids.forEach(function(x){ delete tids[x]; });
          delete seen[nmKey(op.name)];
          delete keys[nmKey(op.name)];
          if(op.pid) delete pids[String(op.pid)];
          out.splice(qi, 1);
        }
        clash = false;
      }
      if(clash) return false;
      ids.forEach(function(id){ tids[id] = 1; });
      seen[k] = 1; keys[k] = 1;
      if(pidKey) pids[pidKey] = 1;
      var h = Number(o.manual) > 0 ? Number(o.manual) : mins / 60;
      var hit = list[0];
      out.push({
        pid: o.pid || '', name: o.name, cover: o.cover || '', plat: o.plat || '',
        day: o.day || '', prog: 100, white: o.white || 1, tids: ids,
        played: (h > 0 ? Math.round(h * 10) / 10 : 0),
        diff: Number(o.diff) || 0, hours: Number(o.hours) || 0,
        bkey: bkey, bound: !!bindTid,
        psnName: hit ? (hit.ln || hit.n || '') : '',
        psnEn: hit ? (hit.n || '') : '',
        src: o.src || 'psnine'
      });
      return true;
    }

    var src = (platCache && platCache.items) || [];
    src.forEach(function(p){
      if(!p || !p.name) return;
      addPlat({
        pid: p.pid || '', name: p.name, cover: p.cover || '', plat: p.plat || '',
        day: p.day || '', white: p.white || 1, diff: Number(p.diff) || 0,
        hours: Number(p.hours) || 0, src: p.src || 'psnine'
      });
    });

    // PS App 侧：奖杯组里已拿到白金杯的，按 NPWR→pid 或名字补进来
    ((psnCache && psnCache.npc) || []).forEach(function(n){
      if(!n) return;
      var white = (n.w === undefined || n.w === null) ? (Number(n.p) >= 100 ? 1 : 0) : Number(n.w);
      if(!(white > 0)) return;
      var pidKey = String(Number(String(n.k || '').replace(/\D/g, '')) || '');
      // 清单里有同名条目时，借用它的 psnine 时长估算与难度
      var ref = null;
      (items || []).forEach(function(o){
        if(ref || !o || !o.name) return;
        if(nmKey(o.name) === nmKey(n.n)) ref = o;
      });
      addPlat({
        pid: '', pidKey: pidKey, name: n.n || '', cover: n.img || '',
        white: white, npwr: n.k || '',
        diff: ref ? (Number(ref.diff) || 0) : 0,
        hours: ref ? (Number(ref.hours) || 0) : 0,
        src: 'psn'
      });
    });

    // 清单里已经白金、但 psnine 列表还没覆盖到的（比如刚白金、缓存未刷新）
    (items || []).forEach(function(o){
      if(!o || !o.name) return;
      var p = progOf(o);
      if(!p || !((Number(p.white) || 0) > 0)) return;
      addPlat({
        pid: o.pid || '', name: o.name, cover: o.cover || '', plat: o.sub || '',
        white: Number(p.white) || 1, diff: Number(o.diff) || 0,
        hours: Number(o.hours) || 0, manual: o.played || 0, src: 'mine'
      });
    });

    plats = out;
    platKeys = keys;
    platPids = pids;
    platTids = tids;
  }

  /** 这项是不是已经白金了（psnine 白 ≥ 1 / PSN 白金杯 ≥ 1 / 是否已白） */
  function isPlatItem(it){
    if(!it) return false;
    if(it.pid && platPids[String(it.pid)]) return true;
    var p = progOf(it);
    if(p && (Number(p.white) || 0) > 0) return true;
    var k = nmKey(it.name);
    if(k && platKeys[k]) return true;
    // PSN 那边已经白金（奖杯组白金杯）时，清单里同名/同记录的那款也算已白金
    var list = psnTitlesFor(it.name, it.pid || '');
    for(var i = 0; i < list.length; i++){
      var id = list[i].tid || list[i].n;
      if(id && platTids[id]) return true;
    }
    return false;
  }

  var platSig = '';
  function paintPlats(){
    var wrap = $('platWrap'), rail = $('platRail');
    if(!wrap || !rail) return;
    var sig = (platBusy ? 'b' : '') + plats.length + '#' +
      plats.map(function(p){ return (p.pid || '') + ':' + p.name + ':' + p.played + ':' + (p.psnName || ''); }).join('|');
    if(sig === platSig) return;
    platSig = sig;
    if(!plats.length){
      if(platBusy){
        wrap.hidden = false;
        $('platCount').textContent = '读取中…';
        rail.innerHTML = '<div class="platempty">正在读取 PSNINE 的白金记录…</div>';
        return;
      }
      wrap.hidden = true;
      rail.innerHTML = '';
      $('platCount').textContent = '—';
      return;
    }
    wrap.hidden = false;
    $('platCount').textContent = plats.length + ' 款';
    var html = '';
    plats.forEach(function(p, i){
      var cover = p.cover
        ? '<img src="' + esc(p.cover) + '" alt="" loading="lazy">'
        : '<em style="background:' + GRADS[i % GRADS.length] + '">' + esc(initial(p.name)) + '</em>';
      var hrs = Number(p.played) || 0;
      html += '<div class="platcard" data-pi="' + i + '" style="animation-delay:' + (i * 22) + 'ms">' +
          '<div class="pcc">' + cover +
            '<div class="pcb"><svg viewBox="0 0 24 24"><path d="M7.5 4h9v3.6a4.5 4.5 0 0 1-9 0V4Z"/>' +
              '<path d="M12 12.1V16"/><path d="M8.6 20h6.8"/></svg>白</div>' +
            (hrs > 0 ? '<div class="pct">' + fmtH(hrs) + 'h</div>' : '') +
          '</div>' +
          '<div class="pcn">' + esc(p.name) + '</div>' +
        '</div>';
    });
    rail.innerHTML = html;
  }

  $('platRail').addEventListener('click', function(e){
    var c = e.target.closest ? e.target.closest('.platcard') : null;
    if(!c) return;
    var p = plats[Number(c.getAttribute('data-pi'))];
    if(!p) return;
    if(p.pid){ openTrophies(p.pid, p.name); }
    else { toast(p.name + ' 没有 psnine 奖杯页，可在「发现」里搜索'); }
  });

  function fetchPlats(force){
    var id = (localStorage.getItem(IDKEY) || '').trim();
    if(!id || platBusy) return;
    platCache = platCache || loadPlatCache();
    var fresh = !!(platCache && platCache.ts && Date.now() - platCache.ts < 43200000);
    if(!force && fresh) return;
    if(typeof Android === 'undefined' || !Android.platGames) return;
    platBusy = true;
    paintPlats();
    var cid = 'g' + (++platSeq);
    platCbs[cid] = true;
    try{ Android.platGames(id, cid); }
    catch(e){ delete platCbs[cid]; platBusy = false; paintPlats(); return; }
    setTimeout(function(){
      if(platCbs[cid]){ delete platCbs[cid]; platBusy = false; paintPlats(); }
    }, 90000);
  }

  window.__onPlat = function(cid, json){
    if(!platCbs[cid]) return;
    delete platCbs[cid];
    platBusy = false;
    var d;
    try{ d = JSON.parse(json); }catch(e){ return; }
    if(!d.ok || !d.items) return;
    var list = [];
    d.items.forEach(function(it){
      if(!it || !it.name) return;
      list.push({
        pid: String(it.id || ''),
        name: it.name,
        cover: it.cover || '',
        plat: it.plat || '',
        day: it.day || '',
        prog: 100,
        white: Math.max(1, Number(it.white) || 0),
        played: 0,
        diff: Number(it.diff) || 0,
        hours: Number(it.hours) || 0,
        src: 'psnine'
      });
    });
    platCache = {ts: Date.now(), id: (localStorage.getItem(IDKEY) || '').trim(), items: list};
    savePlatCache();
    buildPlats();
    paintPlats();
    render();
    platAliasFill();
  };

  /* ---------- render list ---------- */
  function render(){
    buildPlats();
    var listEl = $('list');
    var head = $('listHead');
    listEl.innerHTML = '';
    if(head) listEl.appendChild(head);
    // 已白金的不再算「待白」：它们挪到上面的「已白金」区
    var pending = [];
    items.forEach(function(o, i){ if(!isPlatItem(o)) pending.push(i); });

    if(!items.length){
      listEl.innerHTML = '<div class="empty">还没有目标游戏<br>点右上角 + 添加，或去「搜索」抓取</div>';
    }
    // 排序：已玩的排前面 → 已获得奖杯数降序 → 已玩时长降序 → 原顺序（稳定）
    var order = pending.slice();
    if(homeFilter !== 'all'){
      order = order.filter(function(i){
        var o = items[i], sub = String(o.sub || '');
        if(homeFilter === 'ps5') return /ps5/i.test(sub);
        if(homeFilter === 'ps4') return /ps4/i.test(sub);
        if(homeFilter === 'hard') return (Number(o.diff) || 0) >= 7;
        return true;
      });
    }
    order.sort(function(a, b){
      var A = items[a], B = items[b];
      var pa = playedOf(A), pb = playedOf(B);
      if(!!pa !== !!pb) return pa ? -1 : 1;
      var ta = trophyTotal(A), tb = trophyTotal(B);
      if(ta !== tb) return tb - ta;
      var va = pa ? pa.v : 0, vb = pb ? pb.v : 0;
      if(va !== vb) return vb - va;
      return a - b;
    });
    if(items.length && !order.length){
      listEl.innerHTML = '<div class="empty">' + (homeFilter === 'all'
        ? '清单里的游戏都已白金<br>都放在上面的「已白金」里了'
        : '这个筛选下没有待白金游戏') + '</div>';
    }

    order.forEach(function(oi, i){
      var it = items[oi];
      var m = diffMeta(it.diff);
      var pl = playedOf(it);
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
      row.dataset.i = oi;
      row.innerHTML =
        '<div class="cover" style="background:' + (it.cover && it.cover.charAt(0) === 'h' ? '#EEF1F5' : GRADS[it.grad % GRADS.length]) + '">' + cover + '</div>' +
        '<div class="meta"><div class="name">' + esc(it.name) + '</div>' +
          '<div class="sub">' + esc(it.sub || '未填写备注') + '</div></div>' +
        '<div class="tm"><b><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.4V12l3.1 1.7"/></svg>' +
          (it.hours && it.hours !== '—' ? esc(it.hours) + '<em>h</em>' : '—') + '</b>' +
          '<b class="played' + (pl ? '' : ' na') + '">' + (pl ? '已玩 ' + fmtH(pl.v) + 'h' : '未开始') + '</b></div>' +
        '<div class="diff"><div class="bars">' + bars + '</div>' +
          '<div class="dlabel" style="color:' + m.c + '">' + m.t + '</div></div>' +
        '<div class="chev">›</div>' + progHtml(it);
      listEl.appendChild(row);
    });
    appendExtras(listEl);

    // 统计口径：待白清单（不含已白金）+ 已白金区，一起算成「我的白金目标」
    var nWish = items.length;
    var nPlat = plats.length;
    var nTotal = pending.length + nPlat;

    var totalH = 0, sumD = 0, diffN = 0, hard = 0, playedH = 0, playedN = 0;
    items.forEach(function(o){
      if(isPlatItem(o)) return;                 // 已白金的时长不会再产生
      var v = parseFloat(String(o.hours).replace(/[^\d.]/g, ''));
      if(!isNaN(v)) totalH += v;
      var dv = Number(o.diff) || 0;
      if(dv > 0){ sumD += dv; diffN++; }
      if(dv >= 7) hard++;
      var p = playedOf(o);
      if(p){ playedH += p.v; playedN++; }
    });
    plats.forEach(function(p){
      var dv = Number(p.diff) || 0;
      if(dv > 0){ sumD += dv; diffN++; }
      // 已玩时长只累加 PS App 的真实记录；一款都匹配不上就别凑数
      var real = Number(p.played) || 0;
      if(real > 0){ playedH += real; playedN++; }
      // 预计时长取 psnine 估算，没估算时用真实时长顶上（已通关）
      var est = Number(p.hours) || 0;
      if(est > 0) totalH += est;
      else if(real > 0) totalH += real;
    });
    var avg = diffN ? sumD / diffN : 0;

    var pSum = nPlat * 100, pN = nPlat;
    items.forEach(function(o){
      if(isPlatItem(o)) return;
      var p = progOf(o);
      if(!p) return;
      pN++;
      pSum += Number(p.prog) || 0;
    });
    var pct = pN ? Math.round(pSum / pN) : 0;

    $('sCount').textContent = nTotal;
    $('sHours').innerHTML = Math.round(totalH) + '<i>h</i>';
    $('sPlayed').innerHTML = playedN ? Math.round(playedH) + '<i>h</i>' : '—';
    $('sDiff').textContent = avg ? avg.toFixed(1) : '0';
    $('sDone').textContent = '已白金 ' + nPlat + ' / ' + nTotal;
    $('sPct').textContent = pct + '%';
    $('sBar').style.width = Math.max(0, Math.min(100, pct)) + '%';
    $('hsecCount').textContent = (document.querySelectorAll('#list .row').length) + ' 款';
    var note = $('hsecNote'), moved = items.length - pending.length;
    if(note){
      if(moved > 0){
        note.hidden = false;
        note.textContent = '清单里有 ' + moved + ' 款已白金，已移到上方「已白金」';
      }else{
        note.hidden = true;
      }
    }
    $('mCount').textContent = nTotal;
    $('mHours').innerHTML = Math.round(totalH) + '<i>h</i>';
    $('mDiff').textContent = avg ? avg.toFixed(1) : '0';
    $('mHard').textContent = hard;
    paintPlats();
    updatePsnCard();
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
    $('fPlayed').value = it.played || '';
    pendingTid = (i >= 0 && items[i] && items[i].psnT) ? items[i].psnT : '';
    var auto = (i >= 0) ? playedOf(items[i]) : null;
    $('fPlayed').placeholder = auto
      ? ('自动 ' + fmtH(auto.v) + 'h · ' + auto.src)
      : '留空自动读取';
    syncBindLabel();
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
    $('psnSheet').classList.remove('on');
    $('playSheet').classList.remove('on');
    $('psnPickSheet').classList.remove('on');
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
    var played = parseFloat($('fPlayed').value.replace(/[^\d.]/g, ''));
    if(!isNaN(played) && played > 0) data.played = String(played);
    if(pendingTid) data.psnT = pendingTid;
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
    if(e.target.closest('.chev')){ openAct(i); return; }
    // 点整行进「奖杯详情」：已获得/未获得、获得时间都在这里看
    if(items[i] && items[i].pid){ openTrophies(items[i].pid, items[i].name); return; }
    openSheet(i);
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
          (g.hours ? '<span class="tag">预计 ' + g.hours + 'h</span>' : '') +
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
    platCache = null;
    try{
      localStorage.removeItem(PROGKEY); localStorage.removeItem(RECOKEY);
      localStorage.removeItem(PLATKEY);
    }catch(e){}
    pickAll = []; pickPage = 0; pickMore = true;
    showLoadingProfile();
    fetchUser(true);
    fetchPlats(true);
    toast('PSNINE 已同步，正在回传最新数据');
  };

  $('saveId').addEventListener('click', function(){
    var v = $('psnId').value.trim().replace(/^@/, '');
    var cur = localStorage.getItem(IDKEY) || '';
    if(!v){
      localStorage.removeItem(IDKEY);
      try{ localStorage.removeItem(UKEY); localStorage.removeItem(PLATKEY); }catch(e){}
      userCache = null; platCache = null;
      showEmptyProfile(); render();
      toast('已清除 PSN ID');
      return;
    }
    if(v !== cur){
      localStorage.setItem(IDKEY, v);
      try{ localStorage.removeItem(UKEY); localStorage.removeItem(PLATKEY); }catch(e){}
      userCache = null; platCache = null;
      pickAll = []; pickPage = 0;
      showLoadingProfile(); render();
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

  /** 已获得的奖杯总数（白+金+银+铜）；没有进度数据时返回 -1 */
  function trophyTotal(it){
    var p = progOf(it);
    if(!p) return -1;
    return (Number(p.white) || 0) + (Number(p.gold) || 0)
         + (Number(p.silver) || 0) + (Number(p.bronze) || 0);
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

  /* ---------- PSN 官方已玩时长 ---------- */
  var PSNKEY = 'ps-platinum-psn-v1';
  var psnCache = null, psnIdx = null, npcIdx = null, psnSeq = 0, psnCbs = {},
      psnBusy = false, aliasCbs = {}, aliasCache = null;
  var ALIASKEY = 'ps-platinum-alias-v1';

  /* ---------- psnine 英文别名（pid → 英文名 + NPWR） ---------- */
  function loadAlias(){
    if(aliasCache) return aliasCache;
    try{ aliasCache = JSON.parse(localStorage.getItem(ALIASKEY) || '{}'); }
    catch(e){ aliasCache = {}; }
    return aliasCache;
  }
  function aliasOf(pid){
    if(!pid) return null;
    var a = loadAlias()[String(pid)];
    if(!a || !a.ts) return null;
    var ttl = a.en ? 604800000 : 86400000;
    return (Date.now() - a.ts > ttl) ? null : a;
  }
  function saveAlias(map){
    if(!map) return;
    var all = loadAlias();
    for(var k in map){
      if(!map.hasOwnProperty(k)) continue;
      all[k] = {en: map[k].en || '', npwr: map[k].npwr || '', ts: Date.now()};
    }
    try{ localStorage.setItem(ALIASKEY, JSON.stringify(all)); }catch(e){}
  }
  var pendingTid = '', psnLastDbg = '', psnPickData = [];

  function loadPsn(){
    try{
      var v = JSON.parse(localStorage.getItem(PSNKEY) || 'null');
      if(v && v.titles) return v;
    }catch(e){}
    return null;
  }
  function savePsn(){
    try{ localStorage.setItem(PSNKEY, JSON.stringify(psnCache)); }catch(e){}
  }
  function psnFresh(){
    return !!(psnCache && psnCache.on && psnCache.titles
              && Date.now() - (psnCache.ts || 0) < 21600000);
  }

  var EDITION = /重制版|复刻版|决定版|完全版|豪华版|终极版|年度版|导演剪辑版|高清版|remastered|remake|deluxe|ultimate|definitive|complete edition|goty/gi;

  /** 名称归一：去商标符、版本后缀、标点、空格，用于中英混排的模糊匹配 */
  function nmKey(s){
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[®™©]/g, '')
      .replace(EDITION, '')
      .replace(/[\s\u3000]+/g, '')
      .replace(/[《》「」『』【】()（）\[\]{}<>:：;；·・.\-—_~"'!！?？,，。、\/\\|+]/g, '');
  }

  /* ---------- 简繁对照：只为多出一个比对写法，不影响原 key ---------- */
  var S2T_SRC =
    '枭梟|为為|与與|万萬|个個|丰豐|临臨|举舉|乌烏|乔喬|习習|乡鄉|书書|买買|乱亂|争爭|亏虧|云雲|产產|亲親|价價|众眾|伙夥|伞傘|侥僥|倾傾|兴興|养養|兽獸|写寫|农農|凉涼|刘劉|则則|厕廁|垦墾|够夠|幂冪|岳嶽|惩懲|惫憊|愤憤|慑懾|扑撲|抚撫|抛拋|抢搶|拣揀|拦攔|拧擰|拨撥|捡撿|捣搗|搀攙|撵攆|擞擻|盐鹽|为為|';
  S2T_SRC +=
    '战戰|剑劍|侠俠|盗盜|猎獵|车車|马馬|龙龍|凤鳳|岛島|国國|团團|队隊|军軍|华華|语語|说說|记記|传傳|纪紀|录錄|罗羅|兰蘭|萨薩|尔爾|达達|维維|亚亞|欧歐|联聯|义義|无無|双雙|对對|决決|击擊|斗鬥|术術|铁鐵|钢鋼|银銀|铜銅|钱錢|贝貝|页頁|风風|飞飛|鸟鳥|鱼魚|师師|医醫|乐樂|园園|门門|关關|开開|问問|间間|闻聞|阳陽|阴陰|陆陸|随隨|险險|隐隱|难難|变變|边邊|过過|还還|进進|远遠|连連|迟遲|适適|选選|逊遜|郑鄭|释釋|劳勞|胜勝|区區|协協|单單|卖賣|卫衛|历歷|厉厲|压壓|厌厭|厅廳|县縣|参參|叙敘|叶葉|号號|听聽|启啟|员員|围圍|图圖|圆圓|场場|坏壞|垒壘|墙牆|声聲|处處|备備|复復|亿億|仅僅|从從|仪儀|们們|优優|会會|伟偉|伤傷|伦倫|伪偽|体體|余餘|侦偵|侧側|侨僑|俩倆|债債|偿償|储儲|儿兒|内內|冈岡|册冊|冯馮|冲衝|况況|冻凍|净淨|减減|几幾|凭憑|凯凱|刚剛|创創|删刪|别別|剂劑|划劃|剧劇|劝勸|办辦|务務|动動|劲勁|势勢|勋勳|卢盧|卧臥|却卻|厂廠|厨廚|发發|叠疊|叹嘆|后後|吓嚇|吕呂|吗嗎|吨噸|吴吳|呐吶|呕嘔|呛嗆|呜嗚|咏詠|响響|哑啞|哗嘩|唤喚|啸嘯|喷噴|嘱囑|嚣囂|圣聖|壮壯|壳殼|壶壺|头頭|夹夾|夺奪|奖獎|妆妝|妇婦|妈媽|娱娛|孙孫|学學|宁寧|宝寶|实實|宠寵|审審|宪憲|宫宮|宽寬|宾賓|寻尋|导導|将將|尘塵|尽盡|层層|属屬|岁歲|岗崗|峡峽|币幣|帅帥|帐帳|带帶|帮幫|广廣|庆慶|库庫|应應|废廢|异異|弃棄|张張|弥彌|弯彎|弹彈|强強|归歸|当當|彻徹|径徑|忆憶|忧憂|怀懷|态態|怜憐|总總|恋戀|恶惡|恼惱|悦悅|悬懸|惊驚|惧懼|惨慘|愿願|懒懶|戏戲|户戶|执執|扩擴|扫掃|扬揚|扰擾|护護|报報|担擔|拟擬|拥擁|择擇|挂掛|挡擋|挤擠|挥揮|损損|换換|据據|掷擲|揽攬|搁擱|搂摟|搅攪|携攜|摄攝|摆擺|摇搖|摊攤|撑撐|敌敵|数數|斋齋|断斷|旧舊|时時|显顯|晋晉|晒曬|晓曉|晕暈|暂暫|杀殺|杂雜|权權|条條|来來|杨楊|杰傑|极極|构構|枪槍|枫楓|柜櫃|标標|栏欄|树樹|样樣|梦夢|检檢|楼樓|欢歡|歼殲|残殘|殴毆|毁毀|毕畢|毙斃|气氣|汉漢|汤湯|沟溝|没沒|沥瀝|沦淪|沧滄|泪淚|泞濘|泽澤|洁潔|洒灑|浅淺|浆漿|浇澆|浊濁|测測|济濟|浏瀏|浑渾|浓濃|涂塗|涨漲|涩澀|渊淵|渍漬|渐漸|渔漁|渗滲|温溫|湾灣|湿濕|溃潰|溅濺|滚滾|滞滯|满滿|滤濾|滥濫|滨濱|滩灘|潜潛|澜瀾|濒瀕|灭滅|灯燈|灵靈|灾災|灿燦|炉爐|点點|炼煉|烁爍|烂爛|烛燭|烟煙|烦煩|烧燒|烫燙|热熱|焕煥|爱愛|爷爺|牵牽|状狀|犹猶|狈狽|狮獅|独獨|狭狹|狱獄|猪豬|猫貓|献獻|玛瑪|玮瑋|环環|现現|玺璽|珑瓏|琼瓊|瑶瑤|电電|画畫|畅暢|疗療|疮瘡|疯瘋|痒癢|瘫癱|瘾癮|癫癲|皱皺|盏盞|盐鹽|监監|盖蓋|盘盤|着著|睁睜|矫矯|矿礦|码碼|砖磚|砚硯|砺礪|砾礫|础礎|硕碩|确確|碍礙|礼禮|祷禱|祸禍|禄祿|禅禪|离離|秃禿|种種|积積|称稱|秽穢|稳穩|穷窮|窃竊|窍竅|窑窯|窜竄|窝窩|窥窺|竖豎|竞競|笃篤|笋筍|笔筆|笼籠|筑築|筛篩|筹籌|签簽|简簡|箩籮|箫簫|篓簍|篮籃|篱籬|类類|粪糞|粮糧|紧緊|纠糾|红紅|纤纖|约約|级級|纬緯|纯純|纱紗|纲綱|纳納|纵縱|纷紛|纸紙|纹紋|纺紡|纽紐|线線|练練|组組|绅紳|细細|织織|终終|绊絆|绍紹|绎繹|经經|绑綁|绒絨|结結|绕繞|绘繪|给給|绚絢|络絡|绝絕|绞絞|统統|绢絹|绣繡|绥綏|继繼|绩績|绪緒|绫綾|续續|绮綺|绯緋|绰綽|绳繩|绵綿|绷繃|绸綢|综綜|绽綻|绿綠|缀綴|缅緬|缆纜|缉緝|缎緞|缓緩|缔締|缕縷|编編|缘緣|缚縛|缝縫|缠纏|缤繽|缨纓|缩縮|缪繆|缭繚|缮繕|缰韁|缴繳|罂罌|网網|罚罰|罢罷|羁羈|翘翹|耸聳|耻恥|聂聶|聋聾|职職|聪聰|肃肅|肠腸|肤膚|肾腎|肿腫|胀脹|胁脅|胆膽|胧朧|胶膠|脉脈|脏臟|脐臍|脑腦|脓膿|脚腳|脱脫|脸臉|腊臘|腻膩|腾騰|舆輿|舰艦|舱艙|艰艱|艳艷|艺藝|节節|芜蕪|芦蘆|苇葦|苍蒼|苏蘇|苹蘋|茧繭|荐薦|荚莢|荞蕎|荡蕩|荣榮|荤葷|荧熒|荫蔭|药藥|莱萊|莲蓮|获獲|莹瑩|莺鶯|萝蘿|萤螢|营營|萧蕭|葱蔥|蒋蔣|蓝藍|蓟薊|蔷薔|虏虜|虑慮|虚虛|虫蟲|虽雖|虾蝦|蚀蝕|蚁蟻|蚂螞|蚕蠶|蛊蠱|蛮蠻|蛰蟄|蜕蛻|蜗蝸|蝇蠅|蝉蟬|蝎蠍|蝼螻|衔銜|补補|衬襯|袄襖|袜襪|袭襲|装裝|裤褲|见見|观觀|规規|览覽|觉覺|觊覬|觎覦|觐覲|触觸|誉譽|计計|订訂|认認|讥譏|讨討|让讓|讪訕|讫訖|训訓|议議|讯訊|讲講|讳諱|讴謳|讶訝|讷訥|许許|讹訛|论論|讼訟|讽諷|设設|访訪|诀訣|证證|评評|诅詛|识識|诈詐|诉訴|诊診|诋詆|词詞|译譯|试試|诗詩|诘詰|诚誠|诛誅|话話|诞誕|诟詬|诠詮|诡詭|询詢|诣詣|该該|详詳|诧詫|诫誡|诬誣|误誤|诱誘|诲誨|诵誦|请請|诸諸|诺諾|读讀|诽誹|课課|谁誰|调調|谅諒|谈談|谊誼|谋謀|谍諜|谎謊|谐諧|谓謂|谕諭|谚諺|谛諦|谜謎|谢謝|谣謠|谤謗|谦謙|谨謹|谬謬|谭譚|谱譜|谴譴|谷穀|贞貞|负負|贡貢|财財|责責|贤賢|败敗|账賬|货貨|质質|贩販|贪貪|贫貧|贬貶|购購|贮貯|贯貫|贰貳|贱賤|贴貼|贵貴|贷貸|贸貿|费費|贺賀|贻貽|贼賊|贾賈|贿賄|赁賃|赂賂|赃贓|资資|赋賦|赌賭|赎贖|赏賞|赐賜|赔賠|赖賴|赘贅|赚賺|赛賽|赞贊|赠贈|赡贍|赢贏|赣贛|赵趙|赶趕|趋趨|跃躍|践踐|跷蹺|跻躋|踊踴|踪蹤|蹑躡|蹒蹣|躯軀|轧軋|轨軌|轩軒|转轉|轮輪|软軟|轰轟|轴軸|轶軼|轻輕|载載|轿轎|较較|辅輔|辆輛|辈輩|辉輝|辍輟|辐輻|辑輯|输輸|辖轄|辗輾|辘轆|辙轍|辞辭|辩辯|辫辮|辽遼|迁遷|迈邁|运運|这這|违違|递遞|逻邏|遗遺|遥遙|邓鄧|邮郵|邹鄒|邻鄰|郁鬱|郸鄲|酝醞|酱醬|酿釀|里裡|鉴鑒|针針|钉釘|钓釣|钗釵|钙鈣|钝鈍|钞鈔|钟鐘|钠鈉|钥鑰|钦欽|钧鈞|钨鎢|钩鉤|钮鈕|钳鉗|钻鑽|钾鉀|铃鈴|铅鉛|铐銬|铝鋁|铭銘|铮錚|铲鏟|铸鑄|铺鋪|链鏈|销銷|锁鎖|锄鋤|锅鍋|锋鋒|锌鋅|锐銳|错錯|锚錨|锡錫|锣鑼|锤錘|锥錐|锦錦|锭錠|键鍵|锯鋸|锰錳|锹鍬|锻鍛|镀鍍|镁鎂|镂鏤|镇鎮|镊鑷|镍鎳|镐鎬|镑鎊|镜鏡|镣鐐|镭鐳|镰鐮|镶鑲|长長|闪閃|闭閉|闯闖|闰閏|闲閒|闷悶|闸閘|闹鬧|闺閨|闽閩|阀閥|阁閣|阅閱|阉閹|阎閻|阐闡|阑闌|阔闊|阙闕|阵陣|阶階|际際|陈陳|陕陝|陨隕|雏雛|雾霧|静靜|韩韓|韵韻|顶頂|项項|顺順|须須|顽頑|顾顧|顿頓|颁頒|颂頌|预預|颅顱|领領|颇頗|颈頸|颊頰|颌頜|频頻|颓頹|颖穎|颗顆|题題|颜顏|额額|颠顛|颤顫|颧顴|飓颶|飘飄|饥飢|饭飯|饮飲|饰飾|饱飽|饲飼|饵餌|饶饒|饺餃|饼餅|饿餓|馆館|馈饋|馒饅|驭馭|驮馱|驯馴|驰馳|驱驅|驳駁|驴驢|驶駛|驹駒|驻駐|驼駝|驾駕|驿驛|骁驍|骂罵|骄驕|骆駱|骇駭|骈駢|骊驪|骋騁|验驗|骏駿|骐騏|骑騎|骗騙|骚騷|骡騾|骤驟|骥驥|髅髏|髌髕|鬓鬢|鲁魯|鲍鮑|鲜鮮|鲨鯊|鲫鯽|鲸鯨|鳄鱷|鳖鱉|鳗鰻|鳞鱗|鸠鳩|鸡雞|鸣鳴|鸥鷗|鸦鴉|鸭鴨|鸯鴦|鸳鴛|鸽鴿|鸿鴻|鹅鵝|鹊鵲|鹏鵬|鹑鶉|鹕鶘|鹤鶴|鹦鸚|鹰鷹|麦麥|黄黃|齐齊|齿齒|龄齡|龟龜';
  var S2T_MAP = null, T2S_MAP = null;
  function s2tInit(){
    if(S2T_MAP) return;
    S2T_MAP = {}; T2S_MAP = {};
    var ps = S2T_SRC.split('|');
    for(var i = 0; i < ps.length; i++){
      var p = ps[i];
      if(p.length !== 2) continue;
      var a = p.charAt(0), b = p.charAt(1);
      if(!S2T_MAP[a]) S2T_MAP[a] = b;
      if(!T2S_MAP[b]) T2S_MAP[b] = a;
    }
  }
  function cvStr(s, map){
    s = String(s == null ? '' : s);
    var o = '', changed = false;
    for(var i = 0; i < s.length; i++){
      var c = s.charAt(i), r = map[c];
      if(r && r !== c){ o += r; changed = true; } else { o += c; }
    }
    return changed ? o : '';
  }
  function toTrad(s){ s2tInit(); return cvStr(s, S2T_MAP); }
  function toSimp(s){ s2tInit(); return cvStr(s, T2S_MAP); }

  /** 一个名称的全部比对写法：原样 / 转繁 / 转简（同一 key 只留一份） */
  function keysOf(s){
    var out = [], k = nmKey(s);
    if(k) out.push(k);
    var t = nmKey(toTrad(s));
    if(t && out.indexOf(t) < 0) out.push(t);
    var p = nmKey(toSimp(s));
    if(p && out.indexOf(p) < 0) out.push(p);
    return out;
  }

  var STOPW = {'the':1,'a':1,'an':1,'of':1,'and':1,'or':1,'to':1,'in':1,'on':1,'for':1,
    'edition':1,'remastered':1,'remaster':1,'remake':1,'definitive':1,'deluxe':1,
    'ultimate':1,'complete':1,'goty':1,'game':1,'hd':1,'ps5':1,'ps4':1,'vr':1};

  function enWords(s){
    var t = String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ');
    var out = [], seen = {};
    for(var i = 0; i < t.length; i++){
      var w = t[i];
      if(!w || w.length < 2 || STOPW[w] || seen[w]) continue;
      seen[w] = 1; out.push(w);
    }
    return out;
  }

  function lcsLen(a, b){
    var n = a.length, m = b.length;
    if(!n || !m) return 0;
    var prev = new Array(m + 1), cur = new Array(m + 1), i, j;
    for(j = 0; j <= m; j++) prev[j] = 0;
    for(i = 1; i <= n; i++){
      cur[0] = 0;
      for(j = 1; j <= m; j++){
        cur[j] = (a.charAt(i - 1) === b.charAt(j - 1))
          ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
      }
      for(j = 0; j <= m; j++) prev[j] = cur[j];
    }
    return prev[m];
  }

  /** 最长公共子串长度（连续相同的那一段，用来判断「主干」是否一样） */
  function lcSubLen(a, b){
    var n = a.length, m = b.length;
    if(!n || !m) return 0;
    var prev = new Array(m + 1), cur = new Array(m + 1), best = 0, i, j;
    for(j = 0; j <= m; j++) prev[j] = 0;
    for(i = 1; i <= n; i++){
      cur[0] = 0;
      for(j = 1; j <= m; j++){
        if(a.charAt(i - 1) === b.charAt(j - 1)){
          cur[j] = prev[j - 1] + 1;
          if(cur[j] > best) best = cur[j];
        }else{
          cur[j] = 0;
        }
      }
      for(j = 0; j <= m; j++) prev[j] = cur[j];
    }
    return best;
  }

  /** 中文按字、英文按词，给出 0~1 的相似度（先把两边归到简体，简繁差异不算差异） */
  function simScore(a, b){
    var ka = nmKey(a), kb = nmKey(b);
    if(!ka || !kb) return 0;
    if(ka === kb) return 1;
    var sa = nmKey(toSimp(a)) || ka;
    var sb = nmKey(toSimp(b)) || kb;
    if(sa === sb) return 0.99;
    var cjk = /[\u4e00-\u9fa5]/.test(sa) || /[\u4e00-\u9fa5]/.test(sb);
    if(cjk){
      if(Math.abs(sa.length - sb.length) > 6) return 0;
      // 主干相同、只是副标题写法不同（「消逝的光芒2 坚守人性」↔「消逝的光芒2 人與仁之戰」）
      var lim = Math.min(sa.length, sb.length), lcp = 0;
      while(lcp < lim && sa.charAt(lcp) === sb.charAt(lcp)) lcp++;
      if(lcp >= 6 && lcp / lim >= 0.6) return 0.86;
      // 中间某段主干一致（「最后生还者 第二幕」↔「最後生還者 二部曲 重製版」）
      var sub = lcSubLen(sa, sb);
      if(sub >= 5 && sub / lim >= 0.4) return 0.8;
      return lcsLen(sa, sb) / Math.max(sa.length, sb.length);
    }
    var wa = enWords(a), wb = enWords(b), u = {}, inter = 0, union = 0, i;
    for(i = 0; i < wa.length; i++){ if(!u[wa[i]]){ u[wa[i]] = 1; union++; } }
    for(i = 0; i < wb.length; i++){
      if(u[wb[i]] === 1){ u[wb[i]] = 2; inter++; }
      else if(!u[wb[i]]){ u[wb[i]] = 3; union++; }
    }
    return union ? inter / union : 0;
  }

  /**
   * 名称都对不上时的宽松兜底：给每个 PSN 记录打分，取最像且明显领先的一条。
   * 只在分数足够高、且第二名差距明显时才采用，避免把两款同名系列搞混。
   */
  function looseFindOne(names, used){
    var titles = (psnCache && psnCache.titles) || [];
    if(!titles.length) return null;
    var best = null, bestS = 0, secondS = 0;
    titles.forEach(function(t){
      if(!t || !(Number(t.min) > 0)) return;
      var id = t.tid || t.n;
      if(!id || (used && used[id])) return;
      var s = 0;
      for(var i = 0; i < names.length; i++){
        var nm = names[i];
        if(!nm) continue;
        var v = Math.max(simScore(nm, t.n), t.ln ? simScore(nm, t.ln) : 0);
        if(v > s) s = v;
        if(s >= 0.99) break;
      }
      if(s > bestS){ secondS = bestS; bestS = s; best = t; }
      else if(s > secondS){ secondS = s; }
    });
    if(!best) return null;
    var gap = bestS - secondS;
    if(bestS >= 0.82) return best;
    if(bestS >= 0.7 && gap >= 0.15) return best;
    return null;
  }

  function imgKey(u){
    if(!u) return '';
    var t = String(u).split('?')[0].toLowerCase();
    var i = t.lastIndexOf('/');
    return i >= 0 ? t.slice(i + 1).replace(/\.(png|jpe?g|webp|gif)$/, '') : t;
  }

  /** 奖杯组表：NPWR → {n:官方名, p:进度}，用于把 psnine 的 pid 连到 PSN 记录上 */
  function npcOf(k){
    var arr = (psnCache && psnCache.npc) || [];
    if(!arr.length) return null;
    if(!npcIdx){
      npcIdx = {};
      arr.forEach(function(o){ if(o && o.k) npcIdx[o.k] = o; });
    }
    return npcIdx[k] || null;
  }

  function psnIndex(){
    if(psnIdx) return psnIdx;
    var idx = {name: {}, npwr: {}, tid: {}, img: {}};
    ((psnCache && psnCache.titles) || []).forEach(function(t){
      keysOf(t.n).forEach(function(k){ if(k && !idx.name[k]) idx.name[k] = t; });
      keysOf(t.ln).forEach(function(k){ if(k && !idx.name[k]) idx.name[k] = t; });
      if(t.npwr && !idx.npwr[t.npwr]) idx.npwr[t.npwr] = t;
      var m = /NPWR\d+/.exec(t.img || '');
      if(m && !idx.npwr[m[0]]) idx.npwr[m[0]] = t;
      if(t.tid) idx.tid[t.tid] = t;
      var ik = imgKey(t.img);
      if(ik && !idx.img[ik]) idx.img[ik] = t;
    });
    psnIdx = idx;
    return idx;
  }

  /** 名称模糊查找：精确（含简繁变体）→ 去掉副标题 → 双向包含 */
  function nameFind(idx, name){
    var a = nmKey(name);
    if(!a) return null;
    var ks = keysOf(name);
    for(var i = 0; i < ks.length; i++){ if(idx.name[ks[i]]) return idx.name[ks[i]]; }
    var base = nmKey(String(name).split(/[:：]/)[0]);
    if(base && base !== a){
      var bs = keysOf(String(name).split(/[:：]/)[0]);
      for(var j = 0; j < bs.length; j++){ if(idx.name[bs[j]]) return idx.name[bs[j]]; }
    }
    if(a.length >= 3){
      for(var k in idx.name){
        if(!idx.name.hasOwnProperty(k) || k.length < 3) continue;
        if(Math.abs(k.length - a.length) > 6) continue;
        if(k.indexOf(a) >= 0 || a.indexOf(k) >= 0) return idx.name[k];
      }
    }
    return null;
  }

  function psnFind(it){
    if(!psnCache || !psnCache.titles || !psnCache.titles.length) return null;
    var idx = psnIndex();

    // 1. 手动绑定
    if(it.psnT && idx.tid[it.psnT]) return idx.tid[it.psnT];

    // 2. psnine 的 pid 就是 NPWR 数字：pid → NPWR → 时长
    if(it.pid){
      var kk = 'NPWR' + ('00000' + String(it.pid)).slice(-5);
      if(idx.npwr[kk]) return idx.npwr[kk];

      // 3. pid → NPWR → 奖杯组官方名 → gamelist 名称
      var g = npcOf(kk);
      if(g && g.n){
        var byNpc = nameFind(idx, g.n);
        if(byNpc) return byNpc;
      }

      // 4. pid → psnine 游戏页的英文原名（中文译名与 PSN 英文名对不上的主力方案）
      var al = aliasOf(it.pid);
      if(al){
        if(al.npwr && idx.npwr[al.npwr]) return idx.npwr[al.npwr];
        if(al.en){
          var byEn = nameFind(idx, al.en);
          if(byEn) return byEn;
        }
      }
    }

    // 5. 封面图文件名
    if(it.cover && it.cover.indexOf('http') === 0){
      var ck = imgKey(it.cover);
      if(ck && idx.img[ck]) return idx.img[ck];
    }

    // 6. 清单里的中文名 ↔ PSN 本地化名
    return nameFind(idx, it.name);
  }

  /**
   * 找出这款游戏在 PS App gamelist 里的全部记录（同一游戏 PS4/PS5 两条都算）。
   * 匹配顺序：NPWR 直配 > psnine 英文名/NPWR > 奖杯组官方名 > 名称归一 > 模糊匹配。
   */
  function psnTitlesFor(name, pid, npwr){
    var titles = (psnCache && psnCache.titles) || [];
    if(!titles.length) return [];
    var npwrs = {}, keys = {}, out = [], seen = {};
    var kAdd = function(s){
      var ks = keysOf(s);
      for(var i = 0; i < ks.length; i++) keys[ks[i]] = 1;
    };
    var nAdd = function(s){ if(s) npwrs[s] = 1; };
    kAdd(name);
    if(npwr) nAdd(npwr);
    if(pid){
      var kk = 'NPWR' + ('00000' + String(pid)).slice(-5);
      nAdd(kk);
      var al = aliasOf(pid);
      if(al){ nAdd(al.npwr); kAdd(al.en); }
      var g = npcOf(kk);
      if(g){ kAdd(g.n); nAdd(g.k); }
    }
    titles.forEach(function(t){
      if(!t) return;
      var hit = false;
      if(t.npwr && npwrs[t.npwr]) hit = true;
      if(!hit && t.img){
        var m = /NPWR\d+/.exec(t.img);
        if(m && npwrs[m[0]]) hit = true;
      }
      if(!hit){
        var as = keysOf(t.n), bs = keysOf(t.ln), i;
        for(i = 0; i < as.length; i++){ if(keys[as[i]]){ hit = true; break; } }
        if(!hit) for(i = 0; i < bs.length; i++){ if(keys[bs[i]]){ hit = true; break; } }
      }
      if(!hit) return;
      var id = t.tid || t.n;
      if(!id || seen[id]) return;
      seen[id] = 1;
      out.push(t);
    });
    if(out.length) return out;
    // 精确名 / NPWR 都没命中时，退回原有的模糊匹配链路（去副标题、双向包含）
    var one = psnFind({pid: pid || '', name: name || ''});
    return one ? [one] : [];
  }

  /** 已玩时长只认 PS App 的真实记录（gamelist 的 playDuration），不做任何估算 */
  function psnMinutes(name, pid, npwr){
    var list = psnTitlesFor(name, pid, npwr), sum = 0;
    list.forEach(function(t){ sum += Number(t.min) || 0; });
    return sum;
  }

  /** 已玩时长：手动填写 > PSN 官方记录（PS App 真实时长累加） */
  function playedOf(it){
    if(!it) return null;
    var man = parseFloat(String(it.played || '').replace(/[^\d.]/g, ''));
    if(it.played && !isNaN(man) && man > 0) return {v: man, src: '手动'};
    var m = psnMinutes(it.name, it.pid);
    if(m > 0) return {v: m / 60, src: it.psnT ? 'PSN 绑定' : 'PSN'};
    return null;
  }

  function fmtH(v){
    if(!(v > 0)) return '—';
    if(v < 1) return '&lt;1';
    if(v >= 100) return String(Math.round(v));
    return String(Math.round(v * 10) / 10).replace(/\.0$/, '');
  }

  function ago(ts){
    if(!ts) return '未同步';
    var d = Date.now() - ts;
    if(d < 60000) return '刚刚同步';
    if(d < 3600000) return Math.round(d / 60000) + ' 分钟前';
    if(d < 86400000) return Math.round(d / 3600000) + ' 小时前';
    return Math.round(d / 86400000) + ' 天前';
  }

  function updatePsnCard(){
    var badge = $('psnBadge'), desc = $('psnDesc');
    if(!badge || !desc) return;
    var has = !!(psnCache && psnCache.titles && psnCache.titles.length);
    var matched = 0;
    if(has) items.forEach(function(o){ if(playedOf(o)) matched++; });
    if(psnCache && psnCache.on){
      badge.className = 'pv';
      badge.textContent = has ? '已连接' : '同步中';
      desc.textContent = has
        ? (psnCache.titles.length + ' 个游戏 · 匹配 ' + matched + '/' + items.length + ' · ' + ago(psnCache.ts))
        : '已保存 NPSSO，正在读取…';
    }else{
      badge.className = 'pv off';
      badge.textContent = '未连接';
      desc.textContent = '未连接，点此填写 NPSSO';
    }
  }

  function psnStat(kind, text, dbg){
    var box = $('psnStatus'), main = $('psnStatMain');
    var d = $('psnStatDbg'), cp = $('psnCopyDbg');
    if(!box) return;
    box.hidden = false;
    main.className = 'psline' + (kind === 'err' ? ' err'
      : kind === 'ok' ? ' ok' : kind === 'warn' ? ' warn' : '');
    main.textContent = text;
    if(kind !== 'ok' && kind !== 'warn'){
      var ml = $('psnMatchList');
      if(ml){ ml.hidden = true; ml.innerHTML = ''; }
    }
    if(dbg){
      psnLastDbg = dbg;
      d.textContent = dbg;
      d.hidden = false;
      cp.hidden = false;
    }else{
      d.hidden = true;
      cp.hidden = true;
    }
    // 状态框在弹窗里位置靠上，但如果键盘收起/内容多，仍可能滚出视野
    try{ box.scrollIntoView({block: 'nearest'}); }catch(e){}
  }

  function psnBusyUi(on){
    var b = $('psnSync');
    if(!b) return;
    b.disabled = !!on;
    b.textContent = on ? '读取中…' : '读取时长';
    b.style.opacity = on ? '.6' : '';
  }

  function psnSync(npsso){
    if(psnBusy){ toast('正在读取，请稍候'); return; }
    if(typeof Android === 'undefined' || !Android.psn){
      psnStat('err', '当前不在 App 内，无法调用 PSN 接口');
      return;
    }
    psnBusy = true;
    psnBusyUi(true);
    psnStat('run', '正在连接 PSN…');
    var cid = 's' + (++psnSeq);
    psnCbs[cid] = true;
    try{ Android.psn(npsso || '', cid); }
    catch(e){
      delete psnCbs[cid]; psnBusy = false; psnBusyUi(false);
      psnStat('err', '调用失败：' + (e && e.message ? e.message : '未知错误'));
      return;
    }
    setTimeout(function(){
      if(psnCbs[cid]){
        delete psnCbs[cid]; psnBusy = false; psnBusyUi(false);
        psnStat('err', '读取超时（70 秒无响应），请检查网络后重试');
      }
    }, 70000);
  }

  /** 统一渲染匹配结果；allowFill=true 时对未匹配项自动去 psnine 补英文名 */
  function psnSummary(count, dbg, allowFill){
    var miss = [];
    items.forEach(function(o){ if(!playedOf(o)) miss.push(o); });
    var hitN = items.length - miss.length;
    var platMiss = [];
    plats.forEach(function(p){ if(!(Number(p.played) > 0)) platMiss.push(p); });
    var platHit = plats.length - platMiss.length;
    if(aliasDbg) dbg = (dbg || '') + aliasDbg;

    if(items.length && hitN === 0){
      psnStat('warn', '已读取 ' + (count || 0) + ' 个游戏，但清单里 0/' +
        items.length + ' 个对上名字', dbg);
    }else if(miss.length){
      psnStat('warn', '已读取 ' + (count || 0) + ' 个游戏 · 匹配 ' +
        hitN + '/' + items.length + '，还有 ' + miss.length + ' 个没对上', dbg);
    }else{
      psnStat('ok', '已读取 ' + (count || 0) + ' 个游戏 · 匹配 ' +
        hitN + '/' + items.length, dbg);
    }

    var ml = $('psnMatchList');
    if(ml){
      var html = '';
      if(miss.length){
        html += '<b>未匹配 ' + miss.length + ' 个：</b>' +
          miss.slice(0, 8).map(function(o){ return esc(o.name); }).join('、') +
          (miss.length > 8 ? ' 等' : '') +
          '<br>可点「查看 PSN 游戏列表」对照名称，或在游戏的编辑弹窗里用「PSN 匹配」手动绑定。';
      }else if(items.length){
        html += '待白金清单全部匹配成功。';
      }
      if(plats.length){
        if(platMiss.length){
          html += (html ? '<br>' : '') + '<b>已白金 ' + platHit + '/' + plats.length + ' 款对上时长，'
            + platMiss.length + ' 款 PS App 无记录或名字没对上：</b>'
            + platMiss.slice(0, 6).map(function(p){ return esc(p.name); }).join('、')
            + (platMiss.length > 6 ? ' 等' : '');
        }else{
          html += (html ? '<br>' : '') + '已白金 ' + plats.length + ' 款的时长全部对上。';
        }
      }
      if(html){ ml.innerHTML = html; ml.hidden = false; }
    }
    if(psnCache && psnCache.titles) $('psnListBtn').hidden = !psnCache.titles.length;

    if(allowFill && (miss.length || platMiss.length)){
      aliasFill(miss, count, dbg);
      platAliasFill();
    }
    return miss;
  }

  /**
   * psnine 英文名/NPWR 批量抓取（每批 12 个，串行排队）。
   * 没有这两个信息，中文译名永远连不到 PS App 的英文记录上，已玩时长就是 0。
   */
  var aliasQ = [], aliasBusy = false, aliasDone = null, aliasDbg = '';
  function aliasFetch(pids, done){
    if(typeof Android === 'undefined' || !Android.psnineAlias){
      if(done) done(false);
      return false;
    }
    var need = [];
    (pids || []).forEach(function(p){
      p = String(p || '');
      if(p && !aliasOf(p) && need.indexOf(p) < 0) need.push(p);
    });
    if(!need.length){ if(done) done(false); return false; }
    need.forEach(function(p){ if(aliasQ.indexOf(p) < 0) aliasQ.push(p); });
    if(done) aliasDone = done;
    aliasStep();
    return true;
  }
  function aliasStep(){
    if(aliasBusy) return;
    var batch = aliasQ.splice(0, 12);
    if(!batch.length){
      var d = aliasDone; aliasDone = null;
      if(d) d(true);
      return;
    }
    aliasBusy = true;
    var cid = 'a' + (++psnSeq);
    aliasCbs[cid] = true;
    try{ Android.psnineAlias(batch.join(','), cid); }
    catch(e){ delete aliasCbs[cid]; aliasBusy = false; aliasStep(); return; }
    setTimeout(function(){
      if(aliasCbs[cid]){ delete aliasCbs[cid]; aliasBusy = false; aliasStep(); }
    }, 45000);
  }

  /** 未匹配的清单项去 psnine 补英文原名，回来后自动重算一次 */
  function aliasFill(miss, count, dbg){
    var need = [];
    miss.forEach(function(it){
      if(it.pid && !aliasOf(it.pid) && need.indexOf(String(it.pid)) < 0){
        need.push(String(it.pid));
      }
    });
    if(!need.length) return;
    if(aliasFetch(need, function(){ psnSummary(count, dbg, false); })){
      psnStat('run', '正在按 psnine 英文名补齐 ' + need.length + ' 个未匹配游戏…', dbg);
    }
  }

  /** 已白金条目同样要补英文名/NPWR，否则它们的真实时长永远匹配不上 */
  var platAliasTried = {};
  function platAliasFill(){
    if(typeof Android === 'undefined' || !Android.psnineAlias) return;
    var need = [];
    plats.forEach(function(p){
      var pid = String(p.pid || '');
      if(!pid || aliasOf(pid) || platAliasTried[pid]) return;
      if(need.indexOf(pid) < 0) need.push(pid);
    });
    if(!need.length) return;
    need.forEach(function(p){ platAliasTried[p] = 1; });
    aliasFetch(need, function(){ render(); });
  }

  window.__onAlias = function(cid, json){
    if(!aliasCbs[cid]) return;
    delete aliasCbs[cid];
    aliasBusy = false;
    var data = null;
    try{ data = JSON.parse(json); }catch(e){}
    if(data && data.map) saveAlias(data.map);
    if(aliasQ.length){ aliasStep(); }
    else {
      var d = aliasDone; aliasDone = null;
      render();
      if(d) d(true);
    }
    var extra = data && data.dbg ? (' | alias:' + data.dbg) : '';
    if(extra) aliasDbg = extra;
  };

  window.__onPsn = function(cid, json){
    if(!psnCbs[cid]) return;
    delete psnCbs[cid];
    psnBusy = false;
    psnBusyUi(false);
    var data;
    try{ data = JSON.parse(json); }catch(e){ psnStat('err', '返回数据解析失败'); return; }
    if(!data.ok){
      psnStat('err', data.msg || '读取失败', data.dbg);
      if(data.needNpsso){
        $('psnBadge').className = 'pv off';
        $('psnBadge').textContent = '未连接';
      }
      return;
    }
    psnCache = {on: 1, ts: data.at || Date.now(), titles: data.titles || [],
                npc: data.npc || [], dbg: data.dbg || ''};
    psnIdx = null; npcIdx = null;
    savePsn();
    render();
    psnSummary(data.count || 0, data.dbg || '', true);
    toast('已读取 ' + (data.count || 0) + ' 个游戏');
  };

  /** 已玩时长明细：逐款看 PS App 有没有记录，方便核对哪一款没算上 */
  function openPlaySheet(){
    var rows = [];
    items.forEach(function(o){
      if(isPlatItem(o)) return;
      var p = playedOf(o);
      rows.push({name: o.name, h: p ? p.v : 0, plat: false, psn: '', bkey: ''});
    });
    plats.forEach(function(p){
      var psn = '';
      if(p.psnName && nmKey(p.psnName) !== nmKey(p.name)) psn = p.psnName;
      rows.push({name: p.name, h: Number(p.played) || 0, plat: true, psn: psn,
        bkey: p.bkey || '', bound: !!p.bound});
    });
    rows.sort(function(a, b){ return (b.h - a.h) || (a.name < b.name ? -1 : 1); });
    var sum = 0, hit = 0, missPlat = 0;
    rows.forEach(function(r){
      if(r.h > 0){ sum += r.h; hit++; }
      else if(r.plat) missPlat++;
    });

    var html = '<div class="cpsum">';
    if(!psnCache || !psnCache.titles || !psnCache.titles.length){
      html += '还没读到 PS App 的游玩记录。先去「我的 → 已玩时长」填 NPSSO 读取一次，'
        + '再回来这里核对每款游戏算进去多少。';
    }else{
      html += 'PS App 共 ' + psnCache.titles.length + ' 条记录，目标游戏 ' + rows.length +
        ' 款里对上 <b>' + hit + '</b> 款，合计 <b>' + Math.round(sum) + ' h</b>。';
      if(hit < rows.length){
        html += '<br>显示「无记录」的已白金游戏，可以点右侧「绑定」手动指到 PS App 里的对应记录，'
          + '名字是英文、繁体都不影响。';
      }
    }
    html += '</div>';

    rows.forEach(function(r){
      html += '<div class="cprow' + (r.h > 0 ? '' : ' miss') + '">' +
        '<span class="pn">' + esc(r.name) +
          (r.psn ? '<em>PSN：' + esc(r.psn) + '</em>' : '') + '</span>' +
        (r.plat ? '<span class="pt">' + (r.bound ? '已绑定' : '已白金') + '</span>' : '') +
        '<b>' + (r.h > 0 ? fmtH(r.h) + 'h' : '无记录') + '</b>' +
        (r.plat && r.bkey
          ? '<span class="cpbind" data-b="' + esc(r.bkey) + '" data-n="' + esc(r.name) + '">绑定</span>'
          : '') +
        '</div>';
    });
    $('playBody').innerHTML = html;
    $('scrim').classList.add('on');
    $('playSheet').classList.add('on');
  }
  $('playClose').addEventListener('click', closeSheet);
  $('sPlayedCell').addEventListener('click', openPlaySheet);

  /* 已白金条目：手动指到 PS App 里的某条记录 */
  var bindTarget = null;
  $('playBody').addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('.cpbind') : null;
    if(!b) return;
    if(!psnCache || !psnCache.titles || !psnCache.titles.length){ toast('先读取一次 PSN 时长'); return; }
    var key = b.getAttribute('data-b'), nm = b.getAttribute('data-n') || '';
    bindTarget = {key: key, name: nm};
    pickReadOnly = false;
    $('psnPickTitle').textContent = '绑定：' + nm;
    $('psnPickKw').value = '';
    renderPsnPick('');
    $('scrim').classList.add('on');
    $('psnPickSheet').classList.add('on');
  });

  function openPsn(){
    $('fNpsso').value = '';
    $('fNpsso').placeholder = (psnCache && psnCache.on) ? '已保存，留空则用现有凭据刷新' : '64 位字符串';
    if(psnCache && psnCache.titles && psnCache.titles.length){
      psnSummary(psnCache.titles.length, psnCache.dbg || '', false);
    }
    $('scrim').classList.add('on');
    $('psnSheet').classList.add('on');
  }
  $('psnRow').addEventListener('click', openPsn);
  $('psnClose').addEventListener('click', closeSheet);
  $('psnOpen').addEventListener('click', function(){
    openExternal('https://ca.account.sony.com/api/v1/ssocookie');
  });
  $('psnCopyDbg').addEventListener('click', function(){
    if(!psnLastDbg){ toast('还没有诊断信息'); return; }
    if(typeof Android !== 'undefined' && Android.copy){ try{ Android.copy(psnLastDbg); }catch(e){} }
    toast('诊断信息已复制');
  });
  $('psnSync').addEventListener('click', function(){
    var v = $('fNpsso').value.trim();
    if(!v && !(psnCache && psnCache.on)){ toast('请先粘贴 NPSSO'); $('fNpsso').focus(); return; }
    psnSync(v);
  });
  $('psnForget').addEventListener('click', function(){
    psnCache = null; psnIdx = null; npcIdx = null;
    try{ localStorage.removeItem(PSNKEY); }catch(e){}
    if(typeof Android !== 'undefined' && Android.psnForget){
      try{ Android.psnForget(); }catch(e){}
    }
    $('psnStatus').hidden = true;
    $('psnMatchList').hidden = true;
    $('psnListBtn').hidden = true;
    render(); closeSheet(); toast('已断开 PSN');
  });

  /* ---------- 手动绑定 PSN 游戏 ---------- */
  var pickReadOnly = false;

  function syncBindLabel(){
    var el = $('psnBind');
    if(!el) return;
    if(!pendingTid){ el.textContent = 'PSN 匹配'; return; }
    var t = psnIndex().tid[pendingTid];
    el.textContent = t ? ('已绑定 ' + fmtH(t.min / 60) + 'h') : '已绑定';
  }

  function openPsnPick(){
    if(!psnCache || !psnCache.titles || !psnCache.titles.length){
      toast('先在「我的 → 已玩时长」读取一次');
      closeSheet();
      setTimeout(openPsn, 120);
      return;
    }
    pickReadOnly = false;
    bindTarget = null;
    $('psnPickTitle').textContent = '匹配 PSN 游戏';
    $('psnPickKw').value = '';
    renderPsnPick('');
    $('scrim').classList.add('on');
    $('psnPickSheet').classList.add('on');
  }

  /** 只读浏览：从「我的 → 已玩时长」进入，用来对照 PSN 里到底叫什么 */
  function openPsnList(){
    if(!psnCache || !psnCache.titles || !psnCache.titles.length){
      toast('先读取一次 PSN 时长'); return;
    }
    pickReadOnly = true;
    bindTarget = null;
    $('psnPickTitle').textContent = 'PSN 游戏 ' + psnCache.titles.length + ' 个';
    $('psnPickKw').value = '';
    renderPsnPick('');
    $('scrim').classList.add('on');
    $('psnPickSheet').classList.add('on');
  }

  function renderPsnPick(kw){
    var cur = pickReadOnly ? null : (bindTarget || items[editing]);
    var raw = cur ? String(cur.name || '') : '';
    var target = nmKey(raw);
    var list = psnCache.titles.slice();
    list.forEach(function(t){
      var sc = 0;
      if(raw){
        sc = Math.max(simScore(raw, t.n), t.ln ? simScore(raw, t.ln) : 0);
        if(!sc && target){
          var all = nmKey((t.ln || '') + (t.n || ''));
          if(all.indexOf(target) >= 0) sc = 0.6;
        }
      }
      t._sc = sc;
      t._hit = sc >= 0.6 ? 1 : 0;
    });
    list.sort(function(a, b){
      if(a._hit !== b._hit) return b._hit - a._hit;
      if(a._sc !== b._sc) return b._sc - a._sc;
      return b.min - a.min;
    });
    var k = nmKey(kw);
    if(k){
      list = list.filter(function(t){
        return nmKey((t.n || '') + (t.ln || '') + (t.npwr || '')).indexOf(k) >= 0;
      });
    }
    psnPickData = list.slice(0, 80);
    var html = psnPickData.map(function(t, i){
      var sel = (pendingTid && pendingTid === t.tid) ? ' sel' : '';
      var main = t.ln || t.n || t.tid;
      var bits = [];
      if(t.n && t.n !== main) bits.push(t.n);
      if(t.npwr) bits.push(t.npwr);
      else if(t.tid && t.tid !== main) bits.push(t.tid);
      return '<div class="pkrow' + sel + '" data-pk="' + i + '">' +
        '<div class="pki"><div class="pkn">' + esc(main) + '</div>' +
        '<div class="pks">' + esc(bits.join(' · ')) + '</div></div>' +
        '<div class="pkh">' + fmtH(t.min / 60) + '<em>h</em></div></div>';
    }).join('');
    $('psnPickList').innerHTML = html ||
      '<div class="empty">没找到对应的 PSN 记录<br>换个关键词试试</div>';
  }

  $('psnPickKw').addEventListener('input', function(){ renderPsnPick(this.value); });
  $('psnPickClose').addEventListener('click', function(){
    bindTarget = null;
    $('psnPickSheet').classList.remove('on');
    $('scrim').classList.toggle('on',
      $('sheet').classList.contains('on') || $('playSheet').classList.contains('on'));
  });
  $('psnPickList').addEventListener('click', function(e){
    var row = e.target.closest('[data-pk]');
    if(!row) return;
    var t = psnPickData[Number(row.dataset.pk)];
    if(!t) return;
    if(pickReadOnly){
      toast((t.ln || t.n) + ' · ' + fmtH(t.min / 60) + 'h');
      return;
    }
    if(bindTarget){
      var bk = bindTarget.key, bn = bindTarget.name;
      bindTarget = null;
      saveBind(bk, t.tid);
      $('psnPickSheet').classList.remove('on');
      $('scrim').classList.remove('on');
      $('playSheet').classList.remove('on');
      render();
      openPlaySheet();
      toast(bn + ' 已绑定 · ' + fmtH(t.min / 60) + 'h');
      return;
    }
    pendingTid = t.tid;
    syncBindLabel();
    var auto = t.min / 60;
    // 手填值优先级高于绑定，绑定后清空避免"绑了没变"
    $('fPlayed').value = '';
    $('fPlayed').placeholder = '自动 ' + fmtH(auto) + 'h · PSN 绑定';
    $('psnPickSheet').classList.remove('on');
    $('scrim').classList.toggle('on', $('sheet').classList.contains('on'));
    toast('已绑定：' + (t.ln || t.n));
  });
  $('psnBind').addEventListener('click', openPsnPick);
  $('psnListBtn').addEventListener('click', openPsnList);

  /* ---------- 单游戏奖杯详情 ---------- */
  var TRKEY = 'ps-platinum-trophy-v2';
  var trSeq = 0, trCbs = {}, trOpen = '', trData = null, trFilter = 'all';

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
    trData = null;
    trFilter = 'all';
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
    var psnId = (localStorage.getItem(IDKEY) || '').trim();
    try{ Android.trophies(pid, psnId, cid); }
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
    trData = data;
    var c = data.counts || {};
    var items = (data.items || []).slice();
    var total = Number(c.t) || items.length;
    var got = Number(data.got);
    if(isNaN(got)) got = items.filter(function(t){ return t.e; }).length;
    $('trSum').innerHTML =
      '<b style="color:#4C6076">白' + (c.p || 0) + '</b>' +
      '<b style="color:#B4861F">金' + (c.g || 0) + '</b>' +
      '<b style="color:#7C8794">银' + (c.s || 0) + '</b>' +
      '<b style="color:#A9703F">铜' + (c.b || 0) + '</b>' +
      '<span class="trgot">已获得 ' + got + ' / ' + total + '</span>';

    // 已获得按时间倒序在前，未获得的排在后面
    items.sort(function(a, b){
      var ea = a.e ? 1 : 0, eb = b.e ? 1 : 0;
      if(ea !== eb) return eb - ea;
      if(ea && eb) return String(b.et || '').localeCompare(String(a.et || ''));
      return 0;
    });

    var chips = '<div class="trchips">' +
      chipHtml('all', '全部 ' + total) +
      chipHtml('got', '已获得 ' + got) +
      chipHtml('miss', '未获得 ' + Math.max(0, total - got)) + '</div>';

    var ch = {platinum: '白', gold: '金', silver: '银', bronze: '铜'};
    var html = '';
    items.forEach(function(t){
      if(trFilter === 'got' && !t.e) return;
      if(trFilter === 'miss' && t.e) return;
      var when = '';
      if(t.e){
        when = t.et
          ? '<div class="trwhen">' + esc(String(t.et).slice(0, 10)) + '</div>' +
            '<div class="trtime">' + esc(String(t.et).slice(11) || '') + '</div>'
          : '<div class="trwhen">已获得</div>';
      }else{
        when = '<div class="trmiss">未获得</div>';
      }
      html += '<div class="trrow' + (t.e ? ' got' : ' dim') + '" data-tid="' + esc(t.id) + '">' +
        '<div class="trdot ' + esc(t.ty) + '">' + (ch[t.ty] || '铜') + '</div>' +
        '<div class="trmain"><div class="trn">' + esc(t.n) +
          (t.pct ? '<span class="trr">' + esc(t.pct) + '%</span>' : '') + '</div>' +
          '<div class="trd">' + esc(t.d || '') + '</div></div>' +
        '<div class="trmeta">' + when + '</div>' +
      '</div>';
    });
    if(!html){
      html = '<div class="trend">' + (trFilter === 'got' ? '还没有获得任何奖杯' : '这里没有奖杯') + '</div>';
    }else{
      html += '<div class="trend">点任意奖杯查看 PSNINE 攻略</div>';
    }
    $('trList').innerHTML = chips + html;
  }
  function chipHtml(k, label){
    return '<span class="trchip' + (trFilter === k ? ' on' : '') + '" data-f="' + k + '">' + label + '</span>';
  }

  $('trList').addEventListener('click', function(e){
    var ch = e.target.closest('.trchip');
    if(ch){ trFilter = ch.dataset.f || 'all'; if(trData) paintTrophies(trData); return; }
  });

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
          '<span>预计 ' + (g.hours || '—') + 'h</span></div>' +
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
       || $('trophySheet').classList.contains('on')
       || $('psnSheet').classList.contains('on')
       || $('psnPickSheet').classList.contains('on')){ closeSheet(); return true; }
    if(!$('page-home').classList.contains('on')){ goPage('home'); return true; }
    return false;
  };

  /* ---------- clock ---------- */
  function clock(){} 

  items = load();
  progMap = loadProgCache();
  recoData = loadRecoCache();
  psnCache = loadPsn();
  platCache = loadPlatCache();
  psnIdx = null;
  render();
  renderProfile();
  setTimeout(function(){
    syncProgress();
    fetchPlats(false);
    // 已白金条目可能还没补过英文名/NPWR（老缓存），补一轮才能算到真实已玩时长
    if(plats.length) platAliasFill();
    var cached = recoData;
    if(!cached) buildRecos();
    if(psnCache && psnCache.on && !psnFresh()) psnSync('');
  }, 500);
})();
