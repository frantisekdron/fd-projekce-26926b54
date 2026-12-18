'use strict';
const base=self.registration.scope;
const media=base+'view/';
const piece=1048576;
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
function ask(tab,tag,id,n){
 return new Promise((resolve,reject)=>{
  const pair=new MessageChannel();
  const fail=()=>{pair.port1.close();reject(new Error('Media unavailable'))};
  const timer=setTimeout(fail,39000);
  pair.port1.onmessage=m=>{
   clearTimeout(timer);
   pair.port1.close();
   if(m.data instanceof ArrayBuffer)resolve(m.data);
   else fail();
  };
  tab.postMessage({tag,id,n},[pair.port2]);
 });
}
async function stream(e){
 const path=e.request.url.slice(media.length).match(/^([a-f0-9]{32})\/(\d{1,2})\/(\d{6,8})\.mp4$/);
 if(!path)return new Response(null,{status:404});
 const [,tag,strId,strSize]=path,id=Number(strId),size=Number(strSize);
 const tab=e.clientId?await self.clients.get(e.clientId):null;
 if(!tab||!tab.url.startsWith(base))return new Response(null,{status:403});
 const range=e.request.headers.get('range');
 let start=0,end=size-1;
 if(range){
  const m=range.match(/^bytes=(\d*)-(\d*)$/i);
  if(!m||(!m[1]&&!m[2]))return new Response(null,{status:416});
  if(m[1]){start=+m[1];if(m[2])end=Math.min(end,+m[2])}else start=Math.max(0,size-Number(m[2]));
  if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
 }
 const headers={'Content-Type':'video/mp4','Cache-Control':'private, no-store','Accept-Ranges':'bytes','Content-Length':String(end-start+1),'X-Content-Type-Options':'nosniff'};
 if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
 let position=start,closed=false;
 const body=new ReadableStream({
  async pull(controller){
   if(closed)return;
   try{
    const part=Math.floor(position/piece);
    const data=await ask(tab,tag,id,part);
    if(closed)return;
    const offset=position%piece,length=Math.min(data.byteLength-offset,end+1-position);
    if(length<=0)throw new Error('Empty media');
    const buffer=new Uint8Array(data,offset,length);
    position+=length;controller.enqueue(buffer);
    if(position>end){closed=true;controller.close()}
   }catch(error){if(!closed)controller.error(error)}
  },
  cancel(){closed=true}
 });
 return new Response(e.request.method==='HEAD'?null:body,{status:range?206:200,headers});
}
self.addEventListener('fetch',e=>{
 if(e.request.url.startsWith(media))e.respondWith(stream(e));
});
