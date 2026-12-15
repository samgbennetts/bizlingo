/* ---------- Live class quiz (teacher screen + student phones) ---------- */
GMODES.push({id:'live',name:'Live quiz',sub:'Students join on their phones with a code',ic:'<rect x="7" y="2" width="10" height="20" rx="2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M11 18h2M2 8a6 6 0 0 1 2-4M22 8a6 6 0 0 0-2-4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'});
const LV={ws:null,role:null,code:'',key:'',st:null,tick:null,off:0,retries:0,awarded:false,pid:''};
const ordn=n=>n+((n%100>=11&&n%100<=13)?'th':(['th','st','nd','rd'][n%10]||'th'));
const LCOL=['#7b1e2e','#c98a1b','#1f7a7a','#2f5fb3'];
const wsURL=q=>(location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/live/ws?'+q;
function liveClose(){clearInterval(LV.tick);if(LV.ws){LV.ws.onclose=null;try{LV.ws.close()}catch(e){}}LV.ws=null}
function startLive(joinCode){liveClose();openGame('live','Live quiz',true);
  gsay('Teachers host the game on the projector. Students join on their phones with the code.');
  $('gstage').innerHTML=`<div class="lvpick"><button class="mode wide" id="lvHost"><span class="ic"><svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8 21h8M12 17v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></span><span><b>Host a game</b><br><span>For the teacher's screen or projector</span></span></button>
    <form class="lvjoin" id="lvJoin"><h2>Join a game</h2><input class="search" id="lvCode" inputmode="numeric" maxlength="6" placeholder="6-digit code" autocomplete="off" value="${esc(joinCode||'')}" aria-label="Game code"><input class="search" id="lvName" maxlength="16" placeholder="Nickname" autocomplete="off" value="${esc((ON.user&&ON.user.username)||sessionStorage.getItem('bzLiveName')||'')}" aria-label="Nickname"><p class="err" id="lvErr" role="alert"></p><button class="btn">Join</button><p class="note">Your nickname and answers are kept only for this game and deleted within 4 hours. <a href="/privacy.html">Privacy policy</a></p></form></div>`;
  $('lvHost').onclick=hostSetup;
  $('lvJoin').onsubmit=e=>{e.preventDefault();const code=$('lvCode').value.replace(/\D/g,''),name=$('lvName').value.trim();
    if(code.length!==6){$('lvErr').textContent='Enter the 6-digit code from the screen.';return}if(!name){$('lvErr').textContent='Choose a nickname.';return}
    sessionStorage.setItem('bzLiveName',name);joinGame(code,name)};
  if(joinCode)setTimeout(()=>$('lvName').focus(),50)}

/* teacher */
function hostSetup(){let n=10,sec=20;gsay('Choose how long the quiz is. Questions come from your selected course and unit.');
  const draw=()=>{$('gstage').innerHTML=`<div class="tsetup"><h2>Questions</h2><div class="seg" id="lvN">${[5,10,15,20].map(k=>`<button data-v="${k}" aria-pressed="${n===k}">${k}</button>`).join('')}</div>
    <h2>Seconds per question</h2><div class="seg" id="lvS">${[10,20,30].map(k=>`<button data-v="${k}" aria-pressed="${sec===k}">${k} s</button>`).join('')}</div>
    <p class="note">Questions from: ${esc(label())}</p><p class="err" id="lvErr"></p><button class="btn" id="lvGo">Create game</button></div>`;
    $('lvN').onclick=e=>{const b=e.target.closest('button');if(b){n=+b.dataset.v;draw()}};$('lvS').onclick=e=>{const b=e.target.closest('button');if(b){sec=+b.dataset.v;draw()}};
    $('lvGo').onclick=async()=>{$('lvGo').disabled=true;const ws=shuf(pool()).slice(0,n);const kinds=['dt','sk','sen'];
      const questions=ws.map((w,k)=>{const q=mkQ(w,kinds[k%3]);return{p:q.p,o:q.o.map(o=>o.t),a:q.o.findIndex(o=>o.ok),note:`${w.t}: ${w.sk}`}});
      try{const r=await api('/api/live/new',{body:{questions,seconds:sec}});LV.code=r.code;LV.key=r.hostKey;sessionStorage.setItem('bzLiveHost',JSON.stringify(r));hostConnect()}
      catch(e){$('lvGo').disabled=false;$('lvErr').textContent=/404|Failed|JSON/.test(e.message)?'The live quiz only works on the Bizlingo website, not in this preview.':e.message}}};
  draw()}
function hostConnect(){LV.role='host';const ws=new WebSocket(wsURL(`code=${LV.code}&host=${encodeURIComponent(LV.key)}`));LV.ws=ws;
  ws.onopen=()=>{LV.retries=0};ws.onmessage=e=>hostMsg(JSON.parse(e.data));
  ws.onclose=()=>{if(LV.ws!==ws)return;if(LV.retries++<5){gsay('Reconnecting…');setTimeout(()=>{if(LV.ws===ws)hostConnect()},1500)}else gsay('Connection lost. Check the internet connection.','sad')}}
const lvSend=m=>{if(LV.ws&&LV.ws.readyState===1)LV.ws.send(JSON.stringify(m))};
function hostMsg(m){
  if(m.t==='players'){if(LV.st){LV.st.players=m.players;LV.st.answered=m.answered}if(LV.st&&LV.st.phase==='lobby')hostDraw();return}
  if(m.t==='count'){const el=$('lvCount');if(el)el.textContent=`${m.answered} of ${m.total} answered`;return}
  if(m.t==='state'){LV.st=m;if(m.q)LV.off=m.q.now-Date.now();hostDraw()}}
function timerHTML(){return '<div class="lvtimer"><i id="lvT"></i><b id="lvTs"></b></div>'}
function runTimer(q){clearInterval(LV.tick);const upd=()=>{const left=Math.max(0,q.ends-(Date.now()+LV.off));const el=$('lvT');if(!el){clearInterval(LV.tick);return}el.style.width=(left/(q.seconds*1000)*100)+'%';$('lvTs').textContent=Math.ceil(left/1000)};upd();LV.tick=setInterval(upd,200)}
function hostDraw(){const m=LV.st;clearInterval(LV.tick);const url=location.origin+'/?join='+LV.code;
  if(m.phase==='lobby'){gsay(m.players.length?`${m.players.length} explorer${m.players.length>1?'s have':' has'} joined. Start when everyone is in!`:'Waiting for students to join…');
    $('gstage').innerHTML=`<div class="lvlobby"><p class="qk">Join at <b>${esc(location.host)}</b> with code</p><p class="lvcode">${esc(LV.code.slice(0,3)+' '+LV.code.slice(3))}</p><p class="note">or open ${esc(url)}</p>
      <div class="lvplayers">${m.players.map(p=>`<button class="lvchip" data-pid="${esc(p.pid)}" title="Tap twice to remove">${esc(p.name)}</button>`).join('')||'<span class="note">No one yet</span>'}</div>
      <button class="btn" id="lvStart" ${m.players.length?'':'disabled'}>Start quiz</button></div>`;
    $('gstage').querySelector('.lvplayers').onclick=e=>{const b=e.target.closest('.lvchip');if(!b)return;if(b.classList.contains('arm'))lvSend({t:'kick',pid:b.dataset.pid});else{b.classList.add('arm');b.textContent='Remove '+b.textContent+'?'}};
    $('lvStart').onclick=()=>lvSend({t:'next'});return}
  if(m.phase==='question'){const q=m.q;gsay(`Question ${q.i+1} of ${q.n}. Answer on your phones!`);
    $('gstage').innerHTML=`<p class="qk">Question ${q.i+1} of ${q.n}</p>${timerHTML()}<p class="tqp">${esc(q.p)}</p><div class="lvopts">${q.o.map((o,j)=>`<div class="lvo" style="--c:${LCOL[j]}"><b>${'ABCD'[j]}</b>${esc(o)}</div>`).join('')}</div>
      <div class="arow"><span class="note" id="lvCount">${m.answered} of ${m.players.length} answered</span><button class="swap" id="lvRev">Show answer now</button></div>`;
    runTimer(q);$('lvRev').onclick=()=>lvSend({t:'reveal'});return}
  if(m.phase==='reveal'){const q=m.q,r=m.reveal,max=Math.max(1,...r.dist);tone(true);gsay(`The answer is ${'ABCD'[r.a]}. ${r.note}`,'happy');
    $('gstage').innerHTML=`<p class="qk">Question ${q.i+1} of ${q.n}</p><p class="tqp">${esc(q.p)}</p><div class="lvopts">${q.o.map((o,j)=>`<div class="lvo${j===r.a?' right':' dim'}" style="--c:${LCOL[j]}"><b>${'ABCD'[j]}</b>${esc(o)}<span class="lvbar"><i style="width:${r.dist[j]/max*100}%"></i></span><em>${r.dist[j]}</em></div>`).join('')}</div>
      <h2>Top explorers</h2><div class="lvtop">${r.top.map((p,k)=>`<div class="lgrow"><span class="rk" data-r="${k<3?k+1:''}">${k+1}</span><b>${esc(p.name)}</b><span class="val">${p.score}</span></div>`).join('')}</div>
      <button class="btn" id="lvNext">${q.i+1>=q.n?'Show the podium':'Next question'}</button>`;
    $('lvNext').onclick=()=>lvSend({t:'next'});return}
  if(m.phase==='ended'){const t=m.top;gsay(t.length?`Bravissimi! ${t[0].name} is our champion!`:'Game over.','happy');starfall(30);sessionStorage.removeItem('bzLiveHost');
    $('gstage').innerHTML=`<div class="podium">${[1,0,2].filter(k=>t[k]).map(k=>`<div class="pod p${k+1}"><b>${esc(t[k].name)}</b><span>${t[k].score}</span><i>${k+1}</i></div>`).join('')}</div>
      <div class="lvtop">${t.slice(3).map((p,k)=>`<div class="lgrow"><span class="rk">${k+4}</span><b>${esc(p.name)}</b><span class="val">${p.score}</span></div>`).join('')}</div>
      <button class="btn" id="gAgain">New game</button><button class="btn" id="gHome">Back to home</button>`;
    $('gAgain').onclick=()=>{liveClose();startLive()};$('gHome').onclick=()=>{liveClose();goHome()}}}

/* student */
function joinGame(code,name){LV.role='player';LV.code=code;LV.awarded=false;LV.pid=sessionStorage.getItem('bzPid')||(crypto.randomUUID?crypto.randomUUID():String(Math.random()).slice(2));sessionStorage.setItem('bzPid',LV.pid);
  let opened=false;const ws=new WebSocket(wsURL(`code=${code}&pid=${encodeURIComponent(LV.pid)}&name=${encodeURIComponent(name)}`));LV.ws=ws;
  $('gstage').innerHTML='<p class="lgload">Joining…</p>';
  ws.onopen=()=>{opened=true;LV.retries=0};ws.onmessage=e=>playerMsg(JSON.parse(e.data));
  ws.onclose=ev=>{if(LV.ws!==ws)return;if(!opened){startLive(code);$('lvErr').textContent='Could not join. Check the code. The game may have ended.';return}
    if(ev.code===4001||ev.code===4000)return;if(LV.st&&LV.st.phase==='ended')return;if(LV.retries++<6){gsay('Reconnecting…');setTimeout(()=>{if(LV.ws===ws)joinGame(code,name)},1500)}}}
function playerMsg(m){
  if(m.t==='kicked'){gsay('The teacher removed you from this game.','sad');$('gstage').innerHTML='<button class="btn" id="gHome">Back to home</button>';$('gHome').onclick=()=>{liveClose();goHome()};return}
  if(m.t==='locked'){clearInterval(LV.tick);$('gstage').innerHTML=`<div class="lvwait"><p class="big">Answer locked in!</p><p class="note">Waiting for everyone else…</p></div>`;gsay('Fingers crossed!');return}
  if(m.t!=='state')return;LV.st=m;clearInterval(LV.tick);
  if(m.phase==='lobby'){gsay(`You're in, ${m.name}! Watch the screen. The quiz will start soon.`,'happy');$('gstage').innerHTML=`<div class="lvwait"><p class="big">${esc(m.name)}</p><p class="note">Waiting for the teacher to start…</p></div>`;return}
  if(m.phase==='question'){const q=m.q;LV.off=q.now-Date.now();if(m.answered)return playerMsg({t:'locked'});gsay(`Question ${q.i+1} of ${q.n}. Be quick!`);
    $('gstage').innerHTML=`${timerHTML()}<p class="qt def">${esc(q.p)}</p><div class="lvbtns">${q.o.map((o,j)=>`<button class="lvb" style="--c:${LCOL[j]}" data-j="${j}"><b>${'ABCD'[j]}</b>${esc(o)}</button>`).join('')}</div>`;
    runTimer(q);$('gstage').querySelector('.lvbtns').onclick=e=>{const b=e.target.closest('.lvb');if(!b)return;lvSend({t:'ans',i:q.i,c:+b.dataset.j});$('gstage').querySelectorAll('.lvb').forEach(x=>x.disabled=true);b.classList.add('pick')};return}
  if(m.phase==='reveal'){const r=m.res;tone(r.ok);if(r.ok)setTimeout(()=>burst($('gstage').querySelector('.big')),50);gsay(r.ok?pick(SAY.ok):r.answered?pick(SAY.bad):'Too slow that time! Be quicker on the next one.',r.ok?'happy':'sad');
    $('gstage').innerHTML=`<div class="lvwait ${r.ok?'okS':'noS'}"><p class="big">${r.ok?'Correct!':r.answered?'Not quite':'Time\'s up'}</p><p>${r.ok?`+${r.gained} points`:`The answer was <b>${esc(r.correct)}</b>`}</p><p class="note">${r.score} points · ${ordn(r.rank)} of ${r.of}</p></div>`;return}
  if(m.phase==='ended'){const f=m.final;gsay(f.rank===1?'Campione! You won!':f.rank<=3?'On the podium! Magnifico!':'Well played, explorer!','happy');if(f.rank<=3)starfall(20);
    if(!LV.awarded&&f.correct>0){LV.awarded=true;G.right=f.correct;awardGame(f.correct)}
    $('gstage').innerHTML=`<div class="lvwait"><p class="qk">Final position</p><p class="big">${f.rank} of ${f.of}</p><p>${f.score} points · ${f.correct} of ${f.n} correct · +${f.correct*2} XP</p></div><button class="btn" id="gHome">Back to home</button>`;
    $('gHome').onclick=()=>{liveClose();goHome()}}}
