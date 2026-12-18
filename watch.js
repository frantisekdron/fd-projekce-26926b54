'use strict';
const lock=document.getElementById('gate'),statusLine=document.getElementById('notice');
const goAgain=document.getElementById('try');
goAgain.onclick=()=>location.reload();
window.addEventListener('hashchange',()=>location.reload());
const sleep=milliseconds=>new Promise(resolve=>setTimeout(resolve,milliseconds));
async function start(){
 const fragment=location.hash.substring(1);
 if(!/^[a-zA-Z0-9_-]{43}$/.test(fragment)){
  lock.classList.remove('waiting');
  statusLine.textContent='Pro přehrání otevři celý odkaz od odesílatele.';
  return;
 }
 if(!window.crypto?.subtle){
  lock.classList.remove('waiting');
  statusLine.textContent='Otevři celý odkaz v Safari nebo v Chromu.';
  return;
 }
 let inCatalog=false;
 try{
  const raw=Uint8Array.from(atob(fragment.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
  const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);raw.fill(0);
  const dec=new TextDecoder(),enc=new TextEncoder();
  async function unpack(path){
   let last;
   for(let i=0;i<3;i++){
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),12500);
    try{
     const response=await fetch(path,{signal:abort.signal,cache:i?'reload':'default',credentials:'omit'});
     if(!response.ok)throw Error('Network');
     const bytes=new Uint8Array(await response.arrayBuffer());
     return await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:enc.encode(path)},key,bytes.subarray(12));
    }catch(error){last=error;if(error.name==='OperationError')throw error}
    finally{clearTimeout(timer)}
    await sleep(350*(i+1));
   }
   throw last;
  }
  const catalog=JSON.parse(dec.decode(await unpack('catalog.bin')));
  const data=catalog.data;inCatalog=true;
  const tag=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  const chunks=new Map();
  const CHUNK=1048576;
  function chunk(id,n){
   if(!Number.isInteger(id)||!Number.isInteger(n)||n<0||!data[id]||n*CHUNK>=data[id].size)return Promise.reject(Error());
   const path='media/'+String(id).padStart(2,'0')+'-'+String(n).padStart(3,'0')+'.bin';
   const existing=chunks.get(path);
   if(existing){chunks.delete(path);chunks.set(path,existing);return existing}
   const promise=unpack(path).then(buf=>{if(buf.byteLength!==Math.min(CHUNK,data[id].size-n*CHUNK))throw Error('Size');return buf}).catch(err=>{chunks.delete(path);throw err});
   chunks.set(path,promise);if(chunks.size>10)chunks.delete(chunks.keys().next().value);
   return promise;
  }
  const sw=navigator.serviceWorker;
  const workerURL=new URL('stream.js',location.href).href;
  function controlled(){return sw?.controller?.scriptURL===workerURL}
  if(sw){
   sw.addEventListener('message',async e=>{
    if(e.data?.tag!==tag||!e.ports[0]||e.source?.scriptURL!==workerURL)return;
    try{const copy=(await chunk(e.data.id,e.data.n)).slice(0);e.ports[0].postMessage(copy,[copy])}
    catch(e1){e.ports[0].postMessage(null)}
   });
   sw.register('./stream.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
  }
  const warm=i=>{if(i)chunk(i.id,0).catch(()=>{})};
  warm(data[0]);
  document.querySelector('.logo').src=catalog.brand;
  document.title=catalog.artist||'Videa';
  document.querySelector('.logo').alt=document.title;
  document.querySelector('main').hidden=false;lock.hidden=true;
  function copied(success){
    const toast=document.getElementById('toast');
    toast.textContent=success?'Odkaz zkopírován':'Zkopíruj celou adresu z prohlížeče.';
    toast.hidden=false;setTimeout(()=>{toast.hidden=true},2300);
  }
  document.querySelector('#share').onclick=async()=>{
    if(navigator.share&&matchMedia('(pointer:coarse)').matches){
     try{await navigator.share({title:document.title,url:location.href});return}
     catch(err){if(err.name==='AbortError')return}
    }
    try{await navigator.clipboard.writeText(location.href);copied(true)}catch(e){copied(false)}
  };
  let objectURL=null,usingStream=false,skipWorker=false,loading=false;
  function cleanup(){
   if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null}
  }
  function busy(flag){
    loading=flag;
    document.getElementById('loadmark').hidden=!flag;
    document.getElementById('miss').hidden=flag||!v.paused;
  }
  async function startVideo(d,n,forceBlob=false){
    usingStream=false;cleanup();
    v.removeAttribute('src');v.load();busy(true);
    try{
     if(!forceBlob&&!skipWorker&&controlled()){
      usingStream=true;
      v.src='./view/'+tag+'/'+d.id+'/'+d.size+'.mp4';
     }else{
      const amount=Math.ceil(d.size/CHUNK),parts=Array(amount);
      let pointer=0;
      async function fill(){
       while(pointer<amount&&n===session){
        const j=pointer++;parts[j]=await chunk(d.id,j);
       }
      }
      await Promise.all([fill(),fill(),fill(),fill()]);
      if(n!==session)return;
      objectURL=URL.createObjectURL(new Blob(parts,{type:'video/mp4'}));v.src=objectURL;
     }
     if(n!==session)return;
     run();state();
    }catch(e){if(n===session){busy(false);missing()}}
  }
  function fallBack(){
   if(!view.open||!v.hasAttribute('src'))return;
   if(usingStream){
    skipWorker=true;startVideo(list[idx],++session,true);
   }else{busy(false);missing()}
  }
  const $=s=>document.querySelector(s), grid=$('#grid'), v=$('#film'), view=$('#viewer'), frame=$('#frame'), seek=$('#seek');
const icon=(n,fill=false)=>'<svg '+(fill?'class="fill"':'')+' aria-hidden="true"><use href="#i-'+n+'"/></svg>';
const clock=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');

const categories=['Vše','Reels','Bonus','Canvas','YouTube'];
let list=data, idx=0,session=0,userMute=false,timer,wasPlaying=false,seeking=false;
function filter(name){
 list=data.filter(d=>name==='Vše'||d.group===name);
 $('nav').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.name===name)));
 grid.replaceChildren();
 list.forEach((d,k)=>{
  const card=document.createElement('button');card.className='tile'+(d.group==='YouTube'?' wide':'');card.dataset.id=d.id;
  card.setAttribute('aria-label',d.group+' · '+d.title+(d.sub?', '+d.sub:''));
  card.innerHTML='<img alt="" decoding="async"><span class="shade"></span><span class="over"><b>'+icon(d.group==='Canvas'?'mute':'wave')+d.group+'</b><time>'+clock(Math.round(d.duration))+'</time></span><span class="pick">'+icon('play',true)+'</span><span class="info"><strong>'+d.title+'</strong>'+(d.sub?'<em>'+d.sub+'</em>':'')+'</span>';
  card.querySelector('img').src=d.art;card.onclick=()=>load(k);grid.appendChild(card);
 });
 $('#play span').textContent=name==='Vše'?'Přehrát vše':'Přehrát '+(list.length===1?'klip':name);
}
categories.forEach(name=>{const b=document.createElement('button');b.dataset.name=name;b.innerHTML=name+' <small>'+(name==='Vše'?data:data.filter(x=>x.group===name)).length+'</small>';b.onclick=()=>filter(name);$('nav').appendChild(b)});
filter('Vše');

$('#play').onclick=()=>load(0);
const pad=n=>String(n).padStart(2,'0');
function time(){
 let t=isFinite(v.currentTime)?v.currentTime:0,d=isFinite(v.duration)?v.duration:list[idx].duration;
 if(!seeking)seek.value=Math.round(t/d*1000);
 seek.style.setProperty('--pct',(seek.value/10)+'%');$('#times').textContent=clock(t)+' / '+clock(Math.round(d));
}
function wake(){
 clearTimeout(timer);view.classList.remove('clean');
 if(!v.paused&&!seeking)timer=setTimeout(()=>{if(!v.paused&&!seeking)view.classList.add('clean')},2470)
}
function state(){
 let silence=list[idx].group==='Canvas';
 $('#miss').hidden=loading||!v.paused;$('#toggle').innerHTML=icon(v.paused?'play':'pause',true);
 $('#toggle').setAttribute('aria-label',v.paused?'Přehrát':'Pauza');
 $('#audio').disabled=silence;$('#audio').innerHTML=icon(silence||userMute?'mute':'audio');
 $('#audio').setAttribute('aria-label',silence?'Canvas bez zvuku':userMute?'Zapnout zvuk':'Ztlumit');
 $('#prev').disabled=idx<=0;$('#next').disabled=idx===list.length-1;
 time();wake();
}
function run(){
 let n=session;
 v.play().catch(e=>{if(n!==session||e.name==='AbortError')return;state();if(e.name!=='NotAllowedError')fallBack();else busy(false)})
}
function missing(){if(!view.open)return;$('#tip').textContent='Video se nepodařilo načíst. Klepnutím to zkusíš znovu.';$('#tip').hidden=false;wake()}
function load(k){
 if(k<0||k>=list.length)return;
 idx=k;session++;seeking=false;let d=list[k];
 if(!view.open)view.showModal();
 $('#tip').hidden=true;$('#ambience').src=d.art;$('#count').textContent=pad(k+1)+' / '+pad(list.length);
 $('#section').textContent=d.group==='Canvas'?'Spotify Canvas':d.group;$('#caption').textContent=d.title;
 v.poster=d.art;v.muted=userMute;
 startVideo(d,session);state();
}
function closePlayer(){
 usingStream=false;cleanup();busy(false);
 session++;clearTimeout(timer);v.pause();v.removeAttribute('src');v.removeAttribute('poster');v.load();
 if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 if(view.open)view.close();
}
function toggle(){if(loading){wake();return}if(v.error||!v.hasAttribute('src'))load(idx);else if(v.paused)run();else v.pause();wake()}
function step(n){if(idx+n>=0&&idx+n<list.length)load(idx+n);else wake()}
v.addEventListener('ended',()=>{if(!view.open||!v.ended)return;if(idx+1<list.length)step(1);else closePlayer()});
v.onplay=v.onpause=()=>{if(view.open)state()};v.ontimeupdate=()=>{if(view.open)time()};v.onerror=fallBack;
$('#toggle').onclick=toggle;$('#next').onclick=()=>step(1);$('#prev').onclick=()=>step(-1);$('#exit').onclick=closePlayer;
view.oncancel=e=>{e.preventDefault();closePlayer()};
$('#audio').onclick=()=>{v.muted=userMute=!userMute;state()};
$('#full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else if(view.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>v.webkitEnterFullscreen?.());else v.webkitEnterFullscreen?.();wake()};
seek.onpointerdown=()=>{seeking=true;wasPlaying=!v.paused;wake()};
seek.oninput=()=>{if(Number.isFinite(v.duration))v.currentTime=seek.value/1000*v.duration;time();wake()};
seek.onchange=seek.onpointerup=seek.onpointercancel=()=>{let resume=seeking&&wasPlaying;seeking=false;if(resume&&v.paused)run();wake()};
let down=null;
frame.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;down=[e.clientX,e.clientY,e.pointerId];frame.setPointerCapture(e.pointerId)};
frame.onpointerup=e=>{
 if(!down||e.pointerId!==down[2])return;
 const x=down[0]-e.clientX,y=down[1]-e.clientY,delta=Math.abs(y)>Math.abs(x)?y:x;down=null;
 if(Math.abs(delta)>42)step(Math.sign(delta));else if(Math.abs(delta)<15)toggle();else wake();
};
frame.onpointercancel=()=>down=null;
view.onpointermove=e=>{if(e.pointerType==='mouse')wake()};
view.onkeydown=e=>{
 if(e.target===seek&&e.key.startsWith('Arrow'))return;
 if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp',' '].includes(e.key)){e.preventDefault();if(e.key===' ')toggle();else step(['ArrowRight','ArrowDown'].includes(e.key)?1:-1)}
};
let wheelAt=0;view.onwheel=e=>{if(Math.abs(e.deltaY)>28&&Date.now()-wheelAt>660){step(Math.sign(e.deltaY));wheelAt=Date.now()}};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&view.open)v.pause()});

  v.onwaiting=()=>{if(view.open&&!v.paused)busy(true)};
  v.onplaying=()=>{busy(false);wake();warm(list[idx+1])};
  v.oncanplay=()=>{busy(false)};
  v.onloadedmetadata=()=>{if(view.open)time()};
  v.onstalled=()=>{if(view.open&&!v.paused&&v.readyState<3)busy(true)};
  document.querySelector('nav').addEventListener('click',()=>warm(list[0]));
  grid.addEventListener('pointerover',e=>{const el=e.target.closest('.tile');if(el&&e.pointerType==='mouse')warm(data[+el.dataset.id])});
 }catch(error){
  if(inCatalog){lock.hidden=false;document.querySelector('main').hidden=true}
  lock.classList.remove('waiting');
  if(error.name==='OperationError')statusLine.textContent='Zkontroluj, že máš celý odkaz od odesílatele.';
  else{statusLine.textContent='Galerii se nepodařilo načíst.';goAgain.hidden=false}
 }
}
start();
