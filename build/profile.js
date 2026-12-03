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

  function paintUser(u, recent){
    if(!u) return;
    $('refreshBtn').classList.remove('spin');
    $('mName').textContent = u.name || 'PSN 用户';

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
    }else{
      $('hAvatarImg').hidden = true;
      $('hAvatarTxt').hidden = false;
      $('hAvatarTxt').textContent = initial(u.name || 'P');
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
    if(v === cur){ fetchUser(true); return; }
    localStorage.setItem(IDKEY, v);
    try{ localStorage.removeItem(UKEY); }catch(e){}
    userCache = null;
    showLoadingProfile();
    fetchUser(true);
  });

  $('refreshBtn').addEventListener('click', function(){ fetchUser(true); });
