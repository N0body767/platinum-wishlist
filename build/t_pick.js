
var psnIdx = null, npcIdx = null;
function aliasOf(){ return null; }
var psnCache = {titles:[
 {tid:'T1', n:'Dead Island 2', ln:'死亡之島2', min:600},
 {tid:'T2', n:"Assassin's Creed Syndicate", ln:'刺客教條：梟雄', min:500},
 {tid:'T3', n:'The Last of Us Part II Remastered', ln:'最後生還者 二部曲 重製版', min:800},
 {tid:'T4', n:'Horizon Forbidden West', ln:'地平線 西之絕境', min:700},
 {tid:'T5', n:'FINAL FANTASY VII REMAKE', ln:'', min:1100}
]};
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

  
function t(n){ console.log(n, '->', (looseFindOne([n],{})||{}).tid || 'MISS'); }
t('最后生还者 第二幕 Remastered');
t('死亡岛2'); t('刺客信条 枭雄');
t('地平线 零之曙光');
t('地平线 西之绝境');
t('最终幻想7 重生');
console.log('sim 最后生还者:', simScore('最后生还者 第二幕','最後生還者 二部曲 重製版').toFixed(3));
