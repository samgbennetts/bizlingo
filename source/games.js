const GMODES=[
 {id:'nb',name:"Galileo's notebook",sub:'',wide:true,ic:'<path d="M5 3h11a3 3 0 0 1 3 3v15H8a3 3 0 0 1-3-3z M8 21a3 3 0 0 1-3-3 M9 8h6M9 12h6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>'},
 {id:'sort',name:'Sort it',sub:'Put each card in the right group',ic:'<path d="M4 5h7v6H4zM13 5h7v6h-7zM8 14v5M16 14v5M5 19h6M13 19h6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>'},
 {id:'order',name:'Put it in order',sub:'Life cycles, processes and statements',ic:'<path d="M9 6h11M9 12h11M9 18h11M4 5l1-1v4M3.5 12.5a1 1 0 0 1 2 0c0 1-2 1.5-2 2.5h2M3.5 17h2l-1 1.2a1 1 0 1 1-1 1.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>'},
 {id:'odd',name:'Odd one out',sub:'Spot the one that does not belong',ic:'<circle cx="7" cy="7" r="3" fill="currentColor"/><circle cx="17" cy="7" r="3" fill="currentColor"/><circle cx="7" cy="17" r="3" fill="currentColor"/><rect x="14" y="14" width="6" height="6" rx="1" fill="none" stroke="currentColor" stroke-width="2.2"/>'},
 {id:'calc',name:'Calculate it',sub:'Margins, ratios, break-even and more',ic:'<rect x="5" y="3" width="14" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8 7h8M8 12h2M12 12h2M16 12v5M8 16h2M12 16h2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'},
 {id:'daily',name:'Daily word',sub:'One new word a day',ic:'<rect x="3" y="8" width="5" height="5" rx="1" fill="currentColor"/><rect x="9.5" y="8" width="5" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="2"/><rect x="16" y="8" width="5" height="5" rx="1" fill="currentColor" opacity=".5"/>'},
 {id:'xw',name:'Crossword',sub:'A new grid every time',ic:'<path d="M4 4h6v6H4zM10 10h6v6h-6zM10 4h6v6M4 10v6h6M16 10h4v6h-4M10 16v4h6v-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'},
 {id:'ws',name:'Word search',sub:'Find the English for Slovak clues',ic:'<circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15 15l5 5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'},
 {id:'ana',name:'Anagrams',sub:'Unscramble the term',ic:'<path d="M4 7h4l8 10h4M4 17h4l2-2.5M14 9.5 16 7h4M18 5l2 2-2 2M18 15l2 2-2 2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>'},
 {id:'team',name:'Team game',sub:'Teams pick tiles on the projector',ic:'<rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor"/><rect x="13" y="3" width="8" height="8" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="3" y="13" width="8" height="8" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="13" width="8" height="8" rx="2" fill="currentColor" opacity=".5"/>'},
 {id:'mill',name:'Millionaire',sub:'Climb the ladder with lifelines',ic:'<path d="M6 21h12M8 21V9M16 21V9M12 21V5M4 9h16M4 5h16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'}];
const HGROUPS=[{h:'Practise',ids:['sk','def','sen','qf','nb']},{h:'Exam skills',sm:1,ids:['sort','order','odd','calc']},{h:'Word games',sm:1,ids:['daily','xw','ws','ana']},{h:'In class',sm:1,ids:['team','mill','live']},{h:'More',ids:['lg','tp','wb']}];
/* ================= games ================= */
const dayNum=()=>{const d=new Date();return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5)};
if(!S.nb)S.nb={};if(!S.dw)S.dw={};
const unitOf=x=>{if(typeof x.u==='number')return x.u;const p=String(x.u).split('|');return +(x.c==='IA'&&S.course==='A'?p[1]:p[0])};
function scopeOf(list){const l=list.filter(x=>x.c.includes(S.course));const us=C().units;const byU=l.filter(x=>us.includes(unitOf(x)));return us.length&&byU.length?byU:l}
const lettersOf=s=>s.toUpperCase().replace(/[^A-Z]/g,'');
function gsay(t,mood){const b=$('gbubble');b.textContent=t;b.style.animation='none';void b.offsetWidth;b.style.animation='';const g=$('ggal');g.classList.remove('happy','sad');void g.offsetWidth;if(mood)g.classList.add(mood)}
let G=null;
function openGame(id,title,wide){G={id,right:0,total:0,log:[]};show('game');$('game').classList.toggle('wide',!!wide);$('gtitle').textContent=title;$('gstage').innerHTML='';$('gbar').innerHTML='';$('gtop').classList.remove('hide')}
const gprog=(d,t)=>{$('gbar').innerHTML=`<div class="prog"><i style="width:${t?d/t*100:0}%"></i></div>`};
function bumpStreak(){const d=today();if(S.last!==d){S.streak=S.last===yday()?S.streak+1:1;S.last=d}}
async function awardGame(right,terms){
  if(right>0)bumpStreak();const before=planetOf(S.xp);S.xp+=right*2;save();$('xp').textContent=S.xp;$('streak').textContent=S.streak;
  if(ON.user&&right>0){const answers=(terms&&terms.length?terms:Array.from({length:right},()=>({term:-1,ok:true}))).slice(0,60);
    try{const r=await api('/api/answers',{body:{course:S.course,mode:'gm',answers}});S.xp=r.xpTotal;S.streak=r.streak;save();$('xp').textContent=S.xp;$('streak').textContent=S.streak}catch(e){}}
  return planetOf(S.xp)!==before?planetOf(S.xp):null}
async function gameDone(again,extra){
  const acc=G.total?Math.round(G.right/G.total*100):0;const lvl=await awardGame(G.right,G.log);
  const msg=acc>=90?'Magnifico! You think like an examiner.':acc>=60?'Good work. A little more practice and you will master it.':'Every great discovery takes patience. Try again!';
  gsay(msg,acc>=60?'happy':'sad');gprog(1,1);
  $('gstage').innerHTML=`<div class="res"><p class="big">${G.right} / ${G.total}</p>${extra||''}${lvl?`<div class="lvl"><div class="pv">${planetSVG(lvl)}</div><b>New world: ${lvl.n}!</b></div>`:''}
  <div class="tiles"><div class="tile"><small>XP earned</small><b>+${G.right*2}</b></div><div class="tile"><small>Accuracy</small><b>${acc}%</b></div><div class="tile"><small>Streak</small><b>${S.streak}</b></div></div>
  <button class="btn" id="gAgain">Play again</button><button class="btn" id="gHome">Back to home</button></div>`;
  $('gAgain').onclick=again;$('gHome').onclick=goHome;if(acc>=60)starfall(lvl?28:12);}
$('gBack').onclick=()=>{clearInterval(tick);if(typeof liveClose==='function')liveClose();G=null;goHome()};

/* ---------- Sort it ---------- */
function startSort(){const sets=scopeOf(SORTS);const set=pick(sets);openGame('sort','Sort it');
  const items=shuf(Object.entries(set.cats).flatMap(([k,v])=>v.map(x=>({x,k}))));let i=0;G.total=items.length;
  gsay(set.t+' Tap the right group for each card.');
  const cats=Object.keys(set.cats);
  const draw=()=>{gprog(i,items.length);if(i>=items.length)return gameDone(startSort,`<p class="note">${esc(set.t)}</p>`);
    const it=items[i];
    $('gstage').innerHTML=`<p class="qk">${esc(set.t)}</p><div class="card flash">${esc(it.x)}</div><div class="buckets b${cats.length}">${cats.map(c=>`<button class="opt bucket" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>`;
    $('gstage').querySelector('.buckets').onclick=e=>{const b=e.target.closest('.bucket');if(!b||G.lock)return;G.lock=1;const ok=b.dataset.c===it.k;tone(ok);
      if(ok){G.right++;b.classList.add('ok');burst(b);gsay(pick(SAY.ok),'happy')}else{b.classList.add('no');$('gstage').querySelector(`.bucket[data-c="${CSS.escape(it.k)}"]`).classList.add('ok');gsay(`"${it.x}" belongs in ${it.k}.`,'sad')}
      setTimeout(()=>{G.lock=0;i++;draw()},ok?550:1500)}};
  draw()}

/* ---------- Put it in order ---------- */
function startOrder(){const seqs=shuf(scopeOf(ORDERS)).slice(0,3);openGame('order','Put it in order');let si=0;
  const next=()=>{if(si>=seqs.length)return gameDone(startOrder);const sq=seqs[si];gprog(si,seqs.length);const items=shuf(sq.s.map((x,k)=>({x,k})));let picked=[];
    gsay(`${sq.t}. Tap the cards in the right order.`);
    const draw=()=>{$('gstage').innerHTML=`<p class="qk">${esc(sq.t)}</p><div class="olist">${items.map((it,j)=>{const n=picked.indexOf(j);return `<button class="opt ord${n>=0?' sel':''}" data-j="${j}"><span class="onum">${n>=0?n+1:''}</span>${esc(it.x)}</button>`}).join('')}</div>`;
      $('gstage').querySelector('.olist').onclick=e=>{const b=e.target.closest('.ord');if(!b||G.lock)return;const j=+b.dataset.j;const n=picked.indexOf(j);if(n>=0)picked=picked.slice(0,n);else picked.push(j);draw();if(picked.length===items.length)check()}};
    const check=()=>{G.lock=1;let good=0;picked.forEach((j,pos)=>{const b=$('gstage').querySelector(`.ord[data-j="${j}"]`);const ok=items[j].k===pos;b.classList.remove('sel');b.classList.add(ok?'ok':'no');if(ok)good++});
      G.right+=good;G.total+=items.length;tone(good===items.length);if(good===items.length){burst($('gstage').querySelector('.olist'));gsay('Perfetto! Every step in the right place.','happy')}else gsay(`${good} of ${items.length} in the right place. Here is the correct order.`,'sad');
      $('gbar').innerHTML='';const ans=`<div class="sheet ${good===items.length?'okS':'noS'}"><p>${sq.s.map((x,k)=>`${k+1}. ${esc(x)}`).join('<br>')}</p><button class="btn" id="gNext">Continue</button></div>`;
      $('gstage').insertAdjacentHTML('beforeend',ans);$('gNext').onclick=()=>{G.lock=0;si++;next()}};
    draw()};
  next()}

/* ---------- Odd one out ---------- */
function startOdd(){const qs=shuf(scopeOf(ODDS)).slice(0,6);openGame('odd','Odd one out');let i=0;G.total=qs.length;
  const draw=()=>{gprog(i,qs.length);if(i>=qs.length)return gameDone(startOdd);const q=qs[i];const ord=shuf(q.o.map((x,k)=>({x,k})));
    gsay('Which one does not belong with the others?');
    $('gstage').innerHTML=`<p class="qk">Tap the odd one out</p><div class="opts six">${ord.map(o=>`<button class="opt" data-k="${o.k}">${esc(o.x)}</button>`).join('')}</div>`;
    $('gstage').querySelector('.opts').onclick=e=>{const b=e.target.closest('.opt');if(!b||G.lock)return;G.lock=1;const ok=+b.dataset.k===q.a;tone(ok);
      $('gstage').querySelectorAll('.opt').forEach(x=>{if(+x.dataset.k===q.a)x.classList.add('ok');else if(x===b)x.classList.add('no')});
      if(ok){G.right++;burst(b);gsay(pick(SAY.ok),'happy')}else gsay(pick(SAY.bad),'sad');
      $('gstage').insertAdjacentHTML('beforeend',`<div class="sheet ${ok?'okS':'noS'}"><h3>${ok?'Correct!':'Not quite'}</h3><p>${esc(q.r)}</p><button class="btn" id="gNext">Continue</button></div>`);
      $('gNext').onclick=()=>{G.lock=0;i++;draw()}}};
  draw()}

/* ---------- Calculate it ---------- */
function startCalc(){const gens=scopeOf(CALCS);const qs=Array.from({length:5},(_,k)=>shuf(gens)[0]).map(g=>({n:g.n,...g.g()}));openGame('calc','Calculate it');let i=0;G.total=qs.length;
  const draw=()=>{gprog(i,qs.length);if(i>=qs.length)return gameDone(startCalc);const q=qs[i];let hinted=false;
    gsay('Work it out, then type your answer. Ask me for the formula if you need it.');
    $('gstage').innerHTML=`<p class="qk">${esc(q.n)}</p><p class="qt def">${esc(q.q)}</p><form class="calcf" id="cForm"><button type="button" class="pm" id="cPm" aria-label="Make negative">±</button><input class="search" id="cIn" inputmode="decimal" autocomplete="off" placeholder="Your answer" aria-label="Your answer"><span class="cu">${esc(q.unit)}</span></form><button class="hint" id="cHint" type="button"><span>Show formula</span></button>`;
    $('cPm').onclick=()=>{const v=$('cIn').value.trim();$('cIn').value=v.startsWith('-')?v.slice(1):'-'+v;$('cIn').focus()};
    $('cHint').onclick=()=>{hinted=true;$('cHint').disabled=true;gsay(q.f)};
    $('gbar').innerHTML+='';$('gstage').insertAdjacentHTML('beforeend','<button class="btn" id="cChk" style="margin-top:18px">Check</button>');
    const check=()=>{if(G.lock)return;const raw=$('cIn').value.replace(/[€%\s,]/g,'').replace(/[−–]/g,'-');const v=parseFloat(raw);if(isNaN(v)){gsay('Type a number first.');return}
      G.lock=1;const tol=Math.max(0.6*Math.pow(10,-q.dp),Math.abs(q.ans)*0.005);const ok=Math.abs(v-q.ans)<=tol;tone(ok);
      if(ok){G.right++;G.log.push({term:-1,ok:true,hint:hinted});burst($('cIn'));gsay(pick(SAY.ok),'happy')}else gsay(pick(SAY.bad),'sad');
      const shown=q.dp?q.ans.toFixed(q.dp):Math.round(q.ans).toLocaleString('en-GB');
      $('cChk').remove();$('gstage').insertAdjacentHTML('beforeend',`<div class="sheet ${ok?'okS':'noS'}"><h3>${ok?'Correct!':'Not quite'}</h3><p>Answer: <b>${esc(shown)} ${esc(q.unit)}</b><br>${esc(q.w)}</p><button class="btn" id="gNext">Continue</button></div>`);
      $('gNext').onclick=()=>{G.lock=0;i++;draw()}};
    $('cForm').onsubmit=e=>{e.preventDefault();check()};$('cChk').onclick=check;setTimeout(()=>$('cIn').focus(),50)};
  draw()}

/* ---------- Galileo's notebook (spaced review) ---------- */
function nbUpdate(w,ok){const t=dayNum();const e=S.nb[w.id];
  if(!ok){S.nb[w.id]=[0,t+1];save();return}
  if(L&&L.mode==='nb'&&e){if(e[0]>=2)delete S.nb[w.id];else S.nb[w.id]=[e[0]+1,t+(e[0]===0?3:7)];save()}}
const nbDue=()=>{const t=dayNum();return W.filter(w=>w.co===S.course&&S.nb[w.id]&&S.nb[w.id][1]<=t)};
const nbCount=()=>W.filter(w=>w.co===S.course&&S.nb[w.id]).length;

/* ---------- Daily word ---------- */
function dailyTarget(){const p=W.filter(w=>w.co===S.course&&/^[a-z]{5,8}$/i.test(w.a));const d=dayNum();const h=((d*2654435761)>>>0)%p.length;return{w:p[h],day:d}}
function startDaily(){const {w,day}=dailyTarget();const T=w.a.toUpperCase(),n=T.length,key=S.course+day;const st=S.dw[key]||(S.dw[key]={g:[],done:0});openGame('daily','Daily word');let cur='';
  const score=g=>{const res=Array(n).fill('x'),left={};for(let k=0;k<n;k++){if(g[k]===T[k])res[k]='g';else left[T[k]]=(left[T[k]]||0)+1}for(let k=0;k<n;k++)if(res[k]!=='g'&&left[g[k]]){res[k]='y';left[g[k]]--}return res};
  const kstate=()=>{const m={};for(const g of st.g){const r=score(g);[...g].forEach((ch,k)=>{const v=r[k];if(m[ch]!=='g')m[ch]=v==='g'?'g':(v==='y'||m[ch]==='y')?'y':'x'})}return m};
  const draw=()=>{const km=kstate();gprog(st.g.length,6);
    const rows=Array.from({length:6},(_,r)=>{const g=st.g[r];const res=g?score(g):null;const txt=g||(r===st.g.length&&!st.done?cur:'');return `<div class="wrow" style="grid-template-columns:repeat(${n},1fr)">${Array.from({length:n},(_,k)=>`<span class="wc${res?' '+res[k]:''}${!res&&txt[k]?' f':''}">${txt[k]||''}</span>`).join('')}</div>`}).join('');
    const kb=['QWERTYUIOP','ASDFGHJKL','⏎ZXCVBNM⌫'].map(r=>`<div class="krow">${[...r].map(ch=>`<button class="key ${km[ch]||''}${ch==='⏎'||ch==='⌫'?' wide':''}" data-k="${ch}" aria-label="${ch==='⏎'?'Enter':ch==='⌫'?'Delete':ch}">${ch==='⏎'?'Enter':ch}</button>`).join('')}</div>`).join('');
    $('gstage').innerHTML=`<p class="qk">Today's ${n}-letter ${S.course==='E'?'economics':'business'} word (${COURSE[S.course].tag})</p><div class="wgrid">${rows}</div>${st.done?`<div class="sheet ${st.won?'okS':'noS'}"><h3>${st.won?'Solved!':'The word was '+esc(T)}</h3><p><b>${esc(w.t)}</b> · ${esc(w.sk)}<br>${esc(w.d)}</p><button class="btn" id="gHome2">Back to home</button></div>`:`<div class="kb">${kb}</div>`}`;
    if(st.done){$('gHome2').onclick=goHome;return}
    $('gstage').querySelector('.kb').onclick=e=>{const b=e.target.closest('.key');if(b)press(b.dataset.k)}};
  const press=k=>{if(st.done||!G||G.id!=='daily')return;if(k==='⌫'){cur=cur.slice(0,-1)}else if(k==='⏎'){if(cur.length<n){gsay(`The word has ${n} letters.`);return}st.g.push(cur);cur='';save();
      if(st.g.at(-1)===T){st.done=1;st.won=1;save();tone(true);G.right=1;G.total=1;awardGame(Math.max(1,7-st.g.length),[{term:w.id,ok:true}]);gsay(`Bravissimo! Solved in ${st.g.length}. Come back tomorrow for a new word.`,'happy');starfall(16)}
      else if(st.g.length>=6){st.done=1;st.won=0;nbUpdate(w,false);save();tone(false);gsay('So close! Learn this one and try again tomorrow.','sad')}
      else{tone(false);if(st.g.length===3)gsay(`Clue: ${w.d}`);else if(st.g.length===5)gsay(`Last try! In Slovak it is "${w.sk}".`)}}
    else if(/^[A-Z]$/.test(k)&&cur.length<n)cur+=k;draw()};
  G.key=e=>{if(e.key==='Enter')press('⏎');else if(e.key==='Backspace')press('⌫');else if(/^[a-z]$/i.test(e.key))press(e.key.toUpperCase())};
  gsay(st.done?(st.won?'You already solved today\'s word. New one tomorrow!':'Today\'s word is finished. New one tomorrow!'):`Guess today's ${n}-letter word in 6 tries. Green is the right spot, gold is in the word.`);
  if(!st.done&&st.g.length>=3)gsay(`Clue: ${w.d}`);
  draw()}
document.addEventListener('keydown',e=>{if(G&&G.key&&!$('game').classList.contains('hide')&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&document.activeElement.tagName!=='INPUT'){G.key(e)}});

/* ---------- Anagrams ---------- */
function startAna(){const p=shuf(pool().filter(w=>{const l=lettersOf(w.a).length;return l>=4&&l<=12&&w.a.split(' ').length<=2}));const qs=p.slice(0,8);openGame('ana','Anagrams');let i=0;G.total=qs.length;
  const next=()=>{gprog(i,qs.length);if(i>=qs.length)return gameDone(startAna);const w=qs[i];const T=lettersOf(w.a);const words=w.a.toUpperCase().split(/\s+/).map(lettersOf);
    let tiles=shuf([...T].map((ch,k)=>({ch,k})));if(tiles.map(t=>t.ch).join('')===T)tiles=tiles.reverse();let put=[],hint=0;
    gsay('Unscramble the term that matches my clue.');
    const draw=()=>{let pos=0;const slots=words.map(wd=>`<span class="aword">${[...wd].map(()=>{const t=put[pos];const h=`<button class="aslot${t?' f':''}" data-p="${pos}">${t?t.ch:''}</button>`;pos++;return h}).join('')}</span>`).join('');
      $('gstage').innerHTML=`<p class="qk">Clue</p><p class="qt def">${esc(w.d)}</p><div class="aslots">${slots}</div><div class="atiles">${tiles.map((t,j)=>`<button class="atile${put.includes(t)?' used':''}" data-j="${j}">${t.ch}</button>`).join('')}</div><div class="arow"><button class="hint" id="aHint"><span>Next letter</span></button><button class="swap" id="aSkip">Skip</button></div>`;
      $('gstage').querySelector('.atiles').onclick=e=>{const b=e.target.closest('.atile');if(!b||G.lock)return;const t=tiles[+b.dataset.j];if(put.includes(t))return;put.push(t);draw();if(put.length===T.length)check()};
      $('gstage').querySelector('.aslots').onclick=e=>{const b=e.target.closest('.aslot');if(!b||G.lock)return;const p2=+b.dataset.p;if(p2<hint)return;put=put.slice(0,p2);draw()};
      $('aHint').onclick=()=>{if(G.lock)return;put=put.slice(0,hint);const need=T[hint];const t=tiles.find(x=>x.ch===need&&!put.includes(x));put.push(t);hint++;draw();gsay(`In Slovak: "${w.sk}".`);if(put.length===T.length)check()};
      $('aSkip').onclick=()=>{if(G.lock)return;G.lock=1;show2(false)}};
    const check=()=>{G.lock=1;const ok=put.map(t=>t.ch).join('')===T;tone(ok);if(ok){G.right++;G.log.push({term:w.id,ok:true,hint:hint>0});burst($('gstage').querySelector('.aslots'))}else{$('gstage').querySelector('.aslots').classList.add('shake')}show2(ok)};
    const show2=ok=>{if(!ok){nbUpdate(w,false);save()}gsay(ok?pick(SAY.ok):pick(SAY.bad),ok?'happy':'sad');$('gstage').insertAdjacentHTML('beforeend',`<div class="sheet ${ok?'okS':'noS'}"><h3>${ok?'Correct!':'The answer was'}</h3><p><b>${esc(w.t)}</b> · ${esc(w.sk)}</p><button class="btn" id="gNext">Continue</button></div>`);$('gNext').onclick=()=>{G.lock=0;i++;next()}};
    draw()};
  next()}

/* ---------- Word search ---------- */
function startWS(){const N=10;let words=[],grid;
  for(let tries=0;tries<30;tries++){grid=Array.from({length:N},()=>Array(N).fill(''));words=[];const cand=shuf(pool().filter(w=>{const l=lettersOf(w.a).length;return l>=4&&l<=N}));const used=new Set();
    for(const w of cand){if(words.length>=7)break;const L2=lettersOf(w.a);if(used.has(L2))continue;const dirs=shuf([[0,1],[1,0],[1,1],[-1,1]]);let placed=false;
      for(let a=0;a<60&&!placed;a++){const [dr,dc]=dirs[a%dirs.length];const r0=Math.floor(Math.random()*N),c0=Math.floor(Math.random()*N);const re=r0+dr*(L2.length-1),ce=c0+dc*(L2.length-1);if(re<0||re>=N||ce>=N)continue;
        let ok=true;for(let k=0;k<L2.length;k++){const ch=grid[r0+dr*k][c0+dc*k];if(ch&&ch!==L2[k]){ok=false;break}}if(!ok)continue;
        for(let k=0;k<L2.length;k++)grid[r0+dr*k][c0+dc*k]=L2[k];words.push({w,L:L2,r0,c0,dr,dc,found:false});used.add(L2);placed=true}}
    if(words.length>=6)break}
  const AB='ABCDEFGHIJKLMNOPRSTUVWY';for(let r=0;r<N;r++)for(let c=0;c<N;c++)if(!grid[r][c])grid[r][c]=AB[Math.floor(Math.random()*AB.length)];
  openGame('ws','Word search');G.total=words.length;let start=null;const foundCells=new Set();
  gsay('Find the English words for these Slovak clues. Tap the first letter, then the last.');
  const draw=()=>{gprog(G.right,G.total);
    $('gstage').innerHTML=`<div class="wsgrid" style="grid-template-columns:repeat(${N},1fr)">${grid.flatMap((row,r)=>row.map((ch,c)=>`<button class="wscell${foundCells.has(r+','+c)?' fd':''}${start&&start[0]===r&&start[1]===c?' st':''}" data-r="${r}" data-c="${c}">${ch}</button>`)).join('')}</div>
    <div class="wslist">${words.map(x=>`<span class="${x.found?'fd':''}">${x.found?esc(x.w.a):esc(x.w.sk)} <small>(${x.L.length})</small></span>`).join('')}</div>`;
    $('gstage').querySelector('.wsgrid').onclick=e=>{const b=e.target.closest('.wscell');if(!b)return;const r=+b.dataset.r,c=+b.dataset.c;if(!start){start=[r,c];draw();return}
      const [r0,c0]=start;start=null;const dr=Math.sign(r-r0),dc=Math.sign(c-c0),len=Math.max(Math.abs(r-r0),Math.abs(c-c0))+1;
      if(!(r===r0||c===c0||Math.abs(r-r0)===Math.abs(c-c0))||len<2){draw();return}
      let s='';const cells=[];for(let k=0;k<len;k++){s+=grid[r0+dr*k][c0+dc*k];cells.push((r0+dr*k)+','+(c0+dc*k))}
      const hit=words.find(x=>!x.found&&(x.L===s||x.L===[...s].reverse().join('')));
      if(hit){hit.found=true;G.right++;G.log.push({term:hit.w.id,ok:true});cells.forEach(k=>foundCells.add(k));tone(true);gsay(`${hit.w.a}: ${hit.w.sk}. ${pick(SAY.ok)}`,'happy');draw();burst($('gstage').querySelector('.wslist'));if(G.right===G.total)setTimeout(()=>gameDone(startWS),700)}
      else{tone(false);gsay('Not a word from the list. Try again!','sad');draw()}};
    $('gstage').insertAdjacentHTML('beforeend','<button class="swap" id="wsGive" style="margin-top:14px">Show answers</button>');
    $('wsGive').onclick=()=>{words.forEach(x=>{if(!x.found){for(let k=0;k<x.L.length;k++)foundCells.add((x.r0+x.dr*k)+','+(x.c0+x.dc*k))}x.found=true});draw();setTimeout(()=>gameDone(startWS),900)}};
  draw()}

/* ---------- Crossword ---------- */
function buildCrossword(cands){let best=null;
  for(let attempt=0;attempt<25;attempt++){const ws=shuf(cands).slice(0,22).sort((a,b)=>b.L.length-a.L.length);const cells=new Map();const placed=[];
    const get=(r,c)=>cells.get(r+','+c);
    const canPlace=(L2,r,c,d)=>{const dr=d?1:0,dc=d?0:1;if(get(r-dr,c-dc)||get(r+dr*L2.length,c+dc*L2.length))return -1;let cross=0;
      for(let k=0;k<L2.length;k++){const rr=r+dr*k,cc=c+dc*k,ex=get(rr,cc);if(ex){if(ex.ch!==L2[k]||ex.dirs.includes(d))return -1;cross++}else{if(get(rr+dc,cc+dr)||get(rr-dc,cc-dr))return -1}}return cross};
    const put=(w,L2,r,c,d)=>{const dr=d?1:0,dc=d?0:1;for(let k=0;k<L2.length;k++){const key=(r+dr*k)+','+(c+dc*k);const ex=cells.get(key);if(ex)ex.dirs.push(d);else cells.set(key,{ch:L2[k],dirs:[d]})}placed.push({w,L:L2,r,c,d})};
    put(ws[0].w,ws[0].L,0,0,0);
    for(const x of ws.slice(1)){if(placed.length>=10)break;let opts=[];
      for(const [key,cell] of cells){const [r,c]=key.split(',').map(Number);for(let k=0;k<x.L.length;k++){if(x.L[k]!==cell.ch)continue;for(const d of [0,1]){if(cell.dirs.includes(d))continue;const r0=d?r-k:r,c0=d?c:c-k;const s=canPlace(x.L,r0,c0,d);if(s>0)opts.push([s,r0,c0,d])}}}
      if(!opts.length)continue;
      const rs=[...cells.keys()].map(k=>+k.split(',')[0]),cs=[...cells.keys()].map(k=>+k.split(',')[1]);
      opts=opts.filter(([s,r0,c0,d])=>{const r1=d?r0+x.L.length-1:r0,c1=d?c0:c0+x.L.length-1;return Math.max(...rs,r1)-Math.min(...rs,r0)<13&&Math.max(...cs,c1)-Math.min(...cs,c0)<13});
      if(!opts.length)continue;opts.sort((a,b)=>b[0]-a[0]);const o=opts[Math.floor(Math.random()*Math.min(3,opts.length))];put(x.w,x.L,o[1],o[2],o[3])}
    if(!best||placed.length>best.placed.length)best={placed,cells};if(placed.length>=9)break}
  const keys=[...best.cells.keys()].map(k=>k.split(',').map(Number));const r0=Math.min(...keys.map(k=>k[0])),c0=Math.min(...keys.map(k=>k[1]));
  const rows=Math.max(...keys.map(k=>k[0]))-r0+1,cols=Math.max(...keys.map(k=>k[1]))-c0+1;
  const P=best.placed.map(p=>({...p,r:p.r-r0,c:p.c-c0}));const starts={};let num=0;
  [...P].sort((a,b)=>a.r-b.r||a.c-b.c).forEach(p=>{const k=p.r+','+p.c;if(!starts[k])starts[k]=++num;p.n=starts[k]});
  return{P,rows,cols}}
function startXW(){const cands=pool().filter(w=>{const l=lettersOf(w.a).length;return l>=3&&l<=11&&w.a.split(' ').length<=2}).map(w=>({w,L:lettersOf(w.a)}));
  const uniq=[...new Map(cands.map(x=>[x.L,x])).values()];const X=buildCrossword(uniq);openGame('xw','Crossword');G.total=X.P.length;
  const grid=Array.from({length:X.rows},()=>Array(X.cols).fill(null));X.P.forEach(p=>{for(let k=0;k<p.L.length;k++){const r=p.r+(p.d?k:0),c=p.c+(p.d?0:k);grid[r][c]=grid[r][c]||{ch:p.L[k],v:'',words:[]};grid[r][c].words.push(p)}});
  let sel=X.P[0],pos=0,clueSk=false,done=false;
  gsay('Tap a square, then type. Tap the same square again to switch between across and down.');
  const cellsOf=p=>Array.from({length:p.L.length},(_,k)=>[p.r+(p.d?k:0),p.c+(p.d?0:k)]);
  const clue=p=>clueSk?p.w.sk:p.w.d;
  const draw=()=>{const inSel=new Set(cellsOf(sel).map(x=>x.join(',')));const cur=cellsOf(sel)[pos];
    const size=`min(${Math.floor(100/X.cols*10)/10}vw - ${Math.ceil(32/X.cols)}px, 40px)`;
    $('gstage').innerHTML=`<div class="xclue"><b>${sel.n} ${sel.d?'down':'across'}</b> (${sel.w.a.split(/\s+/).map(x=>lettersOf(x).length).join(',')}) ${esc(clue(sel))}</div>
    <div class="xgrid" style="grid-template-columns:repeat(${X.cols},${size});grid-auto-rows:${size}">${grid.flatMap((row,r)=>row.map((g,c)=>{if(!g)return '<span class="xb"></span>';const st=X.P.find(p=>p.r===r&&p.c===c);
      return `<button class="xc${inSel.has(r+','+c)?' s':''}${cur[0]===r&&cur[1]===c?' cur':''}${g.bad?' bad':''}${g.ok?' good':''}" data-r="${r}" data-c="${c}">${st?`<i>${st.n}</i>`:''}${g.v}</button>`})).join('')}</div>
    <input id="xIn" class="xin" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Type a letter">
    <div class="arow"><button class="swap" id="xCheck">Check</button><button class="hint" id="xHint"><span>Reveal letter</span></button><button class="swap" id="xSk">${clueSk?'English clues':'Slovak clues'}</button></div>
    <div class="xlists">${[0,1].map(d=>`<div><h2>${d?'Down':'Across'}</h2>${X.P.filter(p=>p.d===d).sort((a,b)=>a.n-b.n).map(p=>`<button class="xl${p===sel?' on':''}${p.done?' fd':''}" data-i="${X.P.indexOf(p)}"><b>${p.n}</b> ${esc(clue(p))} (${p.w.a.split(/\s+/).map(x=>lettersOf(x).length).join(',')})</button>`).join('')}</div>`).join('')}</div>`;
    const inp=$('xIn');
    $('gstage').querySelector('.xgrid').onclick=e=>{const b=e.target.closest('.xc');if(!b)return;const r=+b.dataset.r,c=+b.dataset.c;const g=grid[r][c];
      const isCur=cur[0]===r&&cur[1]===c;let p=isCur&&g.words.length>1?g.words.find(x=>x!==sel):g.words.includes(sel)?sel:g.words[0];sel=p;pos=cellsOf(p).findIndex(x=>x[0]===r&&x[1]===c);draw();$('xIn').focus()};
    $('gstage').querySelector('.xlists').onclick=e=>{const b=e.target.closest('.xl');if(!b)return;sel=X.P[+b.dataset.i];pos=0;draw();$('xIn').focus()};
    inp.oninput=()=>{const v=lettersOf(inp.value).slice(-1);inp.value='';if(v)typeCh(v)};
    inp.onkeydown=e=>{if(e.key==='Backspace'){e.preventDefault();const [r,c]=cellsOf(sel)[pos];if(grid[r][c].v){grid[r][c].v=''}else if(pos>0){pos--;const [r2,c2]=cellsOf(sel)[pos];grid[r2][c2].v=''}draw();$('xIn').focus()}else if(e.key==='ArrowRight'||e.key==='ArrowDown'){pos=Math.min(pos+1,sel.L.length-1);draw();$('xIn').focus()}else if(e.key==='ArrowLeft'||e.key==='ArrowUp'){pos=Math.max(pos-1,0);draw();$('xIn').focus()}};
    $('xCheck').onclick=checkAll;$('xSk').onclick=()=>{clueSk=!clueSk;draw()};
    $('xHint').onclick=()=>{const [r,c]=cellsOf(sel)[pos];grid[r][c].v=grid[r][c].ch;grid[r][c].hint=1;sel.hinted=1;if(pos<sel.L.length-1)pos++;draw();checkWords();$('xIn').focus()}};
  const typeCh=v=>{if(done)return;const [r,c]=cellsOf(sel)[pos];grid[r][c].v=v;grid[r][c].bad=false;if(pos<sel.L.length-1)pos++;checkWords();draw();$('xIn').focus()};
  const checkWords=()=>{for(const p of X.P){if(p.done)continue;if(cellsOf(p).every(([r,c])=>grid[r][c].v===grid[r][c].ch)){p.done=1;G.right++;G.log.push({term:p.w.id,ok:true,hint:!!p.hinted});cellsOf(p).forEach(([r,c])=>grid[r][c].ok=1);tone(true);gsay(`${p.w.a}! ${pick(SAY.ok)}`,'happy')}}
    gprog(G.right,G.total);if(G.right===G.total&&!done){done=true;setTimeout(()=>gameDone(startXW),800)}};
  const checkAll=()=>{let bad=0;grid.flat().forEach(g=>{if(g&&g.v&&g.v!==g.ch){g.bad=true;bad++}});gsay(bad?`${bad} letter${bad>1?'s are':' is'} wrong. I've marked them in red.`:'No mistakes so far. Keep going!',bad?'sad':'happy');draw()};
  gprog(0,G.total);draw()}

/* ---------- Classroom: team game ---------- */
function mkQ(w,kind){if(kind==='sk')return{p:`What is "${w.sk}" in English?`,o:shuf([w,...distract(w,3,'t')]).map(x=>({t:x.t,ok:x.id===w.id})),w};
  if(kind==='sen')return{p:w.s.replace('___','_____'),o:shuf([w,...distract(w,3,'a')]).map(x=>({t:x.a,ok:x.id===w.id})),w};
  return{p:w.d,o:shuf([w,...distract(w,3,'t')]).map(x=>({t:x.t,ok:x.id===w.id})),w}}
const SURPRISES=[{t:'Galileo bonus! +20 points',f:(s,i)=>{s[i]+=20}},{t:'Black hole! Lose 10 points',f:(s,i)=>{s[i]=Math.max(0,s[i]-10)}},{t:'Shooting star! Double your points (max +50)',f:(s,i)=>{s[i]+=Math.min(50,s[i])}},{t:'Swap scores with the leading team',f:(s,i)=>{const j=s.indexOf(Math.max(...s));[s[i],s[j]]=[s[j],s[i]]}},{t:'Steal 15 points from the leading team',f:(s,i)=>{const j=s.indexOf(Math.max(...s));if(j!==i){const v=Math.min(15,s[j]);s[j]-=v;s[i]+=v}}},{t:'Give 10 points to the team with the lowest score',f:(s,i)=>{const j=s.indexOf(Math.min(...s));if(j!==i){const v=Math.min(10,s[i]);s[i]-=v;s[j]+=v}}}];
function startTeam(){openGame('team','Team game',true);gsay('Set up your teams. Then teams take turns choosing a tile on the projector.');
  const names=['Mercury','Venus','Mars','Jupiter'];let n=2,tiles=20;
  const setup=()=>{$('gstage').innerHTML=`<div class="tsetup"><h2>Number of teams</h2><div class="seg" id="tN">${[2,3,4].map(k=>`<button data-n="${k}" aria-pressed="${n===k}">${k} teams</button>`).join('')}</div>
    <h2>Team names</h2>${Array.from({length:n},(_,k)=>`<input class="search tname" value="${esc(names[k])}" maxlength="18" aria-label="Team ${k+1} name">`).join('')}
    <h2>Number of tiles</h2><div class="seg" id="tT">${[12,20,30].map(k=>`<button data-t="${k}" aria-pressed="${tiles===k}">${k} tiles</button>`).join('')}</div>
    <p class="note">Questions come from: ${esc(label())}</p><button class="btn" id="tGo">Start game</button></div>`;
    $('tN').onclick=e=>{const b=e.target.closest('button');if(!b)return;[...document.querySelectorAll('.tname')].forEach((x,k)=>names[k]=x.value);n=+b.dataset.n;setup()};
    $('tT').onclick=e=>{const b=e.target.closest('button');if(!b)return;[...document.querySelectorAll('.tname')].forEach((x,k)=>names[k]=x.value);tiles=+b.dataset.t;setup()};
    $('tGo').onclick=()=>{const tn=[...document.querySelectorAll('.tname')].map((x,k)=>x.value.trim()||names[k]);play(tn)}};
  const play=tn=>{const ws=shuf(pool());const kinds=['dt','sk','sen'];const board=Array.from({length:tiles},(_,k)=>Math.random()<.22?{s:pick(SURPRISES)}:{q:mkQ(ws[k%ws.length],kinds[k%3]),pts:pick([5,10,10,15,20,25])});
    const sc=tn.map(()=>0);let turn=0;
    const drawBoard=()=>{gprog(board.filter(b=>b.used).length,tiles);gsay(`${tn[turn]}, choose a tile!`);
      $('gstage').innerHTML=`<div class="tscores">${tn.map((t,k)=>`<div class="tsc${k===turn?' on':''}"><b>${esc(t)}</b><span>${sc[k]}</span></div>`).join('')}</div>
      <div class="tboard" style="grid-template-columns:repeat(${tiles>20?6:tiles>12?5:4},minmax(0,1fr))">${board.map((b,k)=>`<button class="ttile${b.used?' used':''}" data-k="${k}" ${b.used?'disabled':''}>${b.used?'':k+1}</button>`).join('')}</div>`;
      $('gstage').querySelector('.tboard').onclick=e=>{const b=e.target.closest('.ttile');if(b&&!b.disabled)openTile(+b.dataset.k)};
      if(board.every(b=>b.used))finishTeam()};
    const nextTurn=()=>{turn=(turn+1)%tn.length;drawBoard()};
    const openTile=k=>{const t=board[k];t.used=1;
      if(t.s){t.s.f(sc,turn);tone(true);gsay('A surprise from the stars!','happy');
        $('gstage').innerHTML=`<div class="tq"><p class="tsurp">${esc(t.s.t)}</p><div class="tscores">${tn.map((x,j)=>`<div class="tsc${j===turn?' on':''}"><b>${esc(x)}</b><span>${sc[j]}</span></div>`).join('')}</div><button class="btn" id="tCont">Continue</button></div>`;starfall(10);$('tCont').onclick=nextTurn;return}
      const q=t.q;gsay(`For ${t.pts} points. ${tn[turn]}, what is your answer?`);
      $('gstage').innerHTML=`<div class="tq"><p class="qk">Tile ${k+1} · ${t.pts} points · ${esc(tn[turn])}</p><p class="tqp">${esc(q.p)}</p><div class="opts tq4">${q.o.map((o,j)=>`<button class="opt" data-j="${j}"><b class="ab">${'ABCD'[j]}</b> ${esc(o.t)}</button>`).join('')}</div></div>`;
      $('gstage').querySelector('.opts').onclick=e=>{const b=e.target.closest('.opt');if(!b||G.lock)return;G.lock=1;const o=q.o[+b.dataset.j];tone(o.ok);
        $('gstage').querySelectorAll('.opt').forEach((x,j)=>{if(q.o[j].ok)x.classList.add('ok');else if(x===b)x.classList.add('no')});
        if(o.ok){sc[turn]+=t.pts;burst(b);gsay(`Correct! +${t.pts} for ${tn[turn]}.`,'happy')}else gsay(`Not quite. The answer is ${q.o.find(x=>x.ok).t}.`,'sad');
        $('gstage').querySelector('.tq').insertAdjacentHTML('beforeend',`<p class="note">${esc(q.w.t)}: ${esc(q.w.d)}</p><button class="btn" id="tCont">Next team</button>`);$('tCont').onclick=()=>{G.lock=0;nextTurn()}}};
    const finishTeam=()=>{const max=Math.max(...sc);const win=tn.filter((t,k)=>sc[k]===max);gsay(`${win.join(' and ')} win${win.length>1?'':'s'}! Bravissimi!`,'happy');starfall(30);
      $('gstage').innerHTML=`<div class="res"><p class="big">${esc(win.join(' & '))} win${win.length>1?'':'s'}!</p><div class="tscores">${tn.map((t,k)=>`<div class="tsc${sc[k]===max?' on':''}"><b>${esc(t)}</b><span>${sc[k]}</span></div>`).join('')}</div><button class="btn" id="gAgain">New game</button><button class="btn" id="gHome">Back to home</button></div>`;
      $('gAgain').onclick=startTeam;$('gHome').onclick=goHome};
    drawBoard()};
  setup()}

/* ---------- Classroom: Millionaire ladder ---------- */
const LADDER=[100,200,300,500,1000,2000,4000,8000,16000,32000,64000,125000];
function startMill(){openGame('mill','Who wants to be a Business Millionaire?',true);const ws=shuf(pool());let lvl=0,used={ff:0,gal:0,cls:0};const safe=[3,7];
  gsay('Twelve questions to the top. Safe points at 500 and 8,000. Good luck!');
  const banked=()=>{let b=0;safe.forEach(s=>{if(lvl>s)b=LADDER[s]});return b};
  const ask=()=>{const w=ws[lvl%ws.length];const q=mkQ(w,lvl<4?'sk':lvl<8?'dt':'sen');gprog(lvl,12);
    $('gstage').innerHTML=`<div class="mgrid"><div class="mq"><p class="qk">Question ${lvl+1} for ${LADDER[lvl].toLocaleString('en-GB')} points</p><p class="tqp">${esc(q.p)}</p>
      <div class="opts tq4">${q.o.map((o,j)=>`<button class="opt" data-j="${j}"><b class="ab">${'ABCD'[j]}</b> ${esc(o.t)}</button>`).join('')}</div>
      <div class="arow"><button class="hint" id="mFF" ${used.ff?'disabled':''}><span>50:50</span></button><button class="hint" id="mGal" ${used.gal?'disabled':''}><span>Ask Galileo</span></button><button class="hint" id="mCls" ${used.cls?'disabled':''}><span>Ask the class</span></button><button class="swap" id="mWalk">Walk away</button></div></div>
      <ol class="ladder" reversed>${LADDER.map((p,k)=>`<li class="${k===lvl?'on':''}${safe.includes(k)?' safe':''}${k<lvl?' done':''}">${p.toLocaleString('en-GB')}</li>`).reverse().join('')}</ol></div>`;
    $('mFF').onclick=()=>{used.ff=1;$('mFF').disabled=true;shuf(q.o.map((o,j)=>j).filter(j=>!q.o[j].ok)).slice(0,2).forEach(j=>$('gstage').querySelectorAll('.opt')[j].classList.add('gone'));gsay('Two wrong answers have vanished into space.')};
    $('mGal').onclick=()=>{used.gal=1;$('mGal').disabled=true;const right=q.o.findIndex(o=>o.ok);const guess=Math.random()<.8?right:pick(q.o.map((o,j)=>j).filter(j=>j!==right));gsay(`Hmm… I think it is ${'ABCD'[guess]}. In Slovak the word is "${w.sk}".`,'happy')};
    $('mCls').onclick=()=>{used.cls=1;$('mCls').disabled=true;let t=20;gsay('Class, vote with your hands! 20 seconds…');const iv=setInterval(()=>{t--;if(!G||G.id!=='mill'){clearInterval(iv);return}gsay(t>0?`Class vote… ${t} seconds`:'Time is up! What did the class say?');if(t<=0)clearInterval(iv)},1000)};
    $('mWalk').onclick=()=>end(lvl?LADDER[lvl-1]:0,'You walked away with your points. Wise choice!');
    $('gstage').querySelector('.tq4').onclick=e=>{const b=e.target.closest('.opt');if(!b||G.lock)return;G.lock=1;const ok=q.o[+b.dataset.j].ok;b.classList.add('sel');
      setTimeout(()=>{tone(ok);$('gstage').querySelectorAll('.opt').forEach((x,j)=>{x.classList.remove('sel');if(q.o[j].ok)x.classList.add('ok');else if(x===b)x.classList.add('no')});
        if(ok){burst(b);G.right++;G.log.push({term:w.id,ok:true});lvl++;if(lvl===12)return setTimeout(()=>end(LADDER[11],'Incredibile! You are a Business Millionaire!'),900);gsay(pick(SAY.ok),'happy');setTimeout(()=>{G.lock=0;ask()},1300)}
        else{G.log.push({term:w.id,ok:false});setTimeout(()=>end(banked(),`The answer was ${q.o.find(o=>o.ok).t}. You leave with your safe points.`),1500)}},900)}};
  const end=(pts,msg)=>{G.total=Math.max(G.right,lvl+ (pts===LADDER[11]?0:1));gsay(msg,pts?'happy':'sad');if(pts)starfall(pts>=8000?30:12);awardGame(G.right,G.log.filter(x=>x.ok));
    $('gstage').innerHTML=`<div class="res"><p class="qk">Final score</p><p class="big">${pts.toLocaleString('en-GB')} points</p><p class="note">${G.right} correct answer${G.right===1?'':'s'} · +${G.right*2} XP</p><button class="btn" id="gAgain">Play again</button><button class="btn" id="gHome">Back to home</button></div>`;
    $('gAgain').onclick=startMill;$('gHome').onclick=goHome};
  ask()}
