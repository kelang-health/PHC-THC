import {getSharedProfile,invalidateShared} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
const methods={
 save_child_development_v190:'พัฒนาการเด็ก',
 save_health_ncd_screening_v6:'คัดกรอง NCD',
 save_growth_screening_v190:'โภชนาการ',
 save_child_quarter_v208:'พัฒนาการและโภชนาการ',
 save_elderly9_basic_health_v2140:'สุขภาพผู้สูงอายุ',
 save_elderly9_community_v207:'ผู้สูงอายุ 9 ด้าน',
 save_ncd_field_result_v2203:'ติดตาม NCD'
};
let opened;
const db=()=>opened??=new Promise((resolve,reject)=>{
 const r=indexedDB.open('prb227-field',1);
 r.onupgradeneeded=()=>{r.result.createObjectStore('keys');r.result.createObjectStore('pending')};
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
async function op(store,action,...args){
 const conn=await db();
 return new Promise((resolve,reject)=>{
  const t=conn.transaction(store,action.startsWith('get')?'readonly':'readwrite');
  const r=t.objectStore(store)[action](...args);
  t.oncomplete=()=>resolve(r.result);t.onabort=()=>reject(t.error);
 });
}
async function secret(uid){
 let k=await op('keys','get',uid);
 if(!k){
  k=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  try{await op('keys','add',k,uid)}catch{ k=await op('keys','get',uid) }
 }
 return k;
}
const bytes=s=>new TextEncoder().encode(s);
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());
const notify=()=>document.dispatchEvent(new Event('prb:pending'));
// Tells the status chip what happened to one save. No name, value or person is sent along.
const state=(value,name)=>document.dispatchEvent(new CustomEvent('prb:save-state',{detail:{state:value,label:methods[name]}}));
export const queueCount=async uid=>(await ids(uid)).length;
const locks=(id,fn)=>navigator.locks?navigator.locks.request('prb227:'+id,fn):fn();
async function put(uid,item,id=uid+':'+crypto.randomUUID()){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes(id)},await secret(uid),bytes(JSON.stringify(item)));
 await op('pending','put',{iv,data},id);notify();return id;
}
async function read(uid,id){
 if(!id.startsWith(uid+':'))throw Error('ACCOUNT');
 const row=await op('pending','get',id);
 if(!row)return null;
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv,additionalData:bytes(id)},await secret(uid),row.data);
 return JSON.parse(new TextDecoder().decode(data));
}
const ids=uid=>op('pending','getAllKeys',IDBKeyRange.bound(uid+':',uid+':~'));
function identity(name,p){
 return [name,p.p_source_pcucode,p.p_source_pid??p.p_session??p.p_session_id??p.p_source_screen_id,p.p_domain_code,p.p_kind,p.p_screened_on??p.p_measured_on??day()].join('|');
}
async function who(client){
 const {data,error}=await client.auth.getSession();
 if(error||!data?.session?.user?.id)throw Error('กรุณาตรวจบัญชีที่เข้าสู่ระบบ');
 return data.session.user.id;
}
const failure=text=>({error:{message:text,queued:true}});
const pendingMessage='เก็บในคิวเครื่องนี้แล้ว · ยังไม่ยืนยันผลบน Cloud เปิด “คิวรอส่ง” ที่หน้าแรกก่อนบันทึกซ้ำ';
function notifyChildWorkSaved(name){
 if(['save_growth_screening_v190','save_child_development_v190','save_child_quarter_v208'].includes(name))
  document.dispatchEvent(new Event('phc:child-work-saved'));
}
export async function saveField(client,name,p,owner,seed){
 if(!Object.hasOwn(methods,name))throw Error('INVALID_ACTION');
 const uid=await who(client);
 if(owner&&uid!==owner)throw Error('บัญชีเปลี่ยน กรุณาเปิดแบบบันทึกใหม่');
 const deferred=seed&&!p.p_session&&!p.p_session_id?{p_source_pcucode:seed.source_pcucode,p_source_pid:Number(seed.source_pid),p_screening_date:day()}:null;
 if(deferred&&(!deferred.p_source_pcucode||!deferred.p_source_pid))return failure('กรุณาเปิดแบบบันทึกใหม่เมื่อออนไลน์');
 const key=identity(name,deferred||p)+':'+(p.p_period||'')+':'+(p.p_sequence||'');
 return locks(uid,async()=>{
  let storage=true;
  try{
   for(const id of await ids(uid)){
    if((await read(uid,id))?.key===key){notify();return failure('มีรายการเดิมในคิว กรุณาตรวจคิวที่หน้าแรกก่อนส่งซ้ำ');}
   }
  }catch{storage=false}
  if(await who(client)!==uid)throw Error('บัญชีเปลี่ยน');
  const offline=!!deferred||!navigator.onLine;
  let res;
  if(!offline){
   state('sending',name);
   try{res=await client.rpc(name,p)}catch(e){if(!(e instanceof TypeError)){state('failed',name);throw e}res={error:e,status:0}}
   if(!res.error){invalidateShared('today:');notifyChildWorkSaved(name);state('saved',name);document.dispatchEvent(new Event('prb:saved'));return res}
   if(![0,402].includes(res.status)){state('failed',name);return res}
  }
  const quota=res?.status===402;
  try{
   if(!storage)throw Error();
   const childCheck=name==='save_child_development_v190'?{pcu:seed.source_pcucode,pid:seed.source_pid,expected:seed.expectedQuarter}:null;
   await put(uid,{key,name,p,deferred,childCheck,day:day(),time:Date.now(),uncertain:!offline&&!quota,retry:quota?Date.now()+900000:0});
   state('queued',name);
   return failure((quota?'พัก 15 นาที (402) · ':'')+pendingMessage);
  }catch{state('failed',name);return failure('ยังไม่ยืนยันผลและเก็บคิวไม่ได้ อย่าปิดแบบบันทึก กรุณาตรวจสถานะเมื่อเชื่อมต่อได้')}
 });
}
async function canRetryDevelopment(client,item){
 const c=item.childCheck;
 if(!c?.expected?.growth||!c.pcu||!c.pid)return false;
 const {data,error}=await client.rpc('child_quarter_result_v208',{p_pcu:c.pcu,p_pid:Number(c.pid)});
 const g=data?.growth;
 return !error&&!!g&&g.weight_kg>=0.1&&g.weight_kg<=300&&g.height_cm>=30&&g.height_cm<=250&&
   JSON.stringify(data)===JSON.stringify(c.expected);
}
export async function queuePanel(el,client,uid){
 const current=()=>el.isConnected&&el.dataset.owner===uid;
 if(!current())return;
 const list=await ids(uid);
 if(!current())return;
 el.replaceChildren();
 const title=document.createElement('summary');
 title.textContent='คิวรอส่ง '+list.length+' รายการ · '+(navigator.onLine?'ตรวจการเชื่อมต่อก่อนส่ง':'ออฟไลน์');
 el.append(title);
 if(!list.length)return;
 const note=document.createElement('p');note.textContent='คิวเข้ารหัสในเบราว์เซอร์นี้สำหรับบัญชีเดิม อย่าล้างข้อมูลเว็บไซต์ ตรวจผลใน Cloud ก่อนส่งซ้ำ หากมีความเสี่ยงเร่งด่วนให้ติดต่อเจ้าหน้าที่ทันที';el.append(note);
 for(const id of list){
  const item=await read(uid,id);if(!item||!current())continue;
  const row=document.createElement('div'),send=document.createElement('button'),remove=document.createElement('button');
  const stamp=new Date(item.time).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'});
  row.textContent=methods[item.name]+' · '+stamp+(item.uncertain?' · ยังไม่ทราบผลครั้งก่อน':' · ยังไม่ส่ง')+(item.retry>Date.now()?' · พักถึง '+new Date(item.retry).toLocaleTimeString('th-TH'):'');
  send.textContent='ตรวจแล้ว ส่งรายการนี้';remove.textContent='นำออกจากคิว';
  send.type=remove.type='button';
  for(const button of [send,remove])button.onclick=async()=>{
   if(!current())return;
   if(button===send&&(!navigator.onLine||item.retry>Date.now()))return alert('ยังออฟไลน์หรือยังไม่ครบเวลาพัก กรุณาลองภายหลัง');
   const ref=item.deferred?.p_source_pid||item.p.p_source_pid||item.p.p_session_id||item.p.p_session||item.p.p_source_screen_id;
   if(!confirm(methods[item.name]+' · '+stamp+' · อ้างอิง '+ref+'\n'+(button===send?'ตรวจแล้วว่า Cloud ยังไม่มีผลนี้และไม่มีผลใหม่กว่า ยืนยันส่งข้อมูลเดิม?':'นำรายการออกจากเครื่อง ข้อมูลที่ยังไม่ได้ส่งจะหาย ยืนยันหรือไม่?')))return;
   send.disabled=remove.disabled=true;
   try{await locks(uid,async()=>{
    const latest=await read(uid,id);
    if(!latest||!current()||await who(client)!==uid)return;
    if(button===send){
     if(latest.time!==item.time||latest.retry>Date.now()||latest.uncertain!==item.uncertain){notify();return}
     const actor=await getSharedProfile(client,{force:true});
     if(actor?.user_id!==uid||!actor.active||!current())throw Error();
     if(item.name==='save_child_development_v190'&&!(await canRetryDevelopment(client,item))){
      alert('ตรวจสอบผลชั่งวัดไม่ได้หรือมีผลใหม่แล้ว กรุณาเปิดรายชื่อเพื่อตรวจสอบก่อนส่งซ้ำ');return;
     }
     await put(uid,{...item,uncertain:true},id);
     if(!current()||await who(client)!==uid)throw Error();
     if(!Object.hasOwn(methods,item.name))throw Error();
     if(item.deferred){
      const session=await client.rpc('ensure_screening_session_v2023',item.deferred);
      if(session.error||!session.data?.session_id||await who(client)!==uid)throw Error();
      item.p[item.name==='save_child_quarter_v208'?'p_session':'p_session_id']=session.data.session_id;
     }
     state('sending',item.name);
     const res=await client.rpc(item.name,item.p);
     if(res.error){
      if(res.status===402)await put(uid,{...item,retry:Date.now()+900000},id);
      throw Error();
     }
     invalidateShared();
     notifyChildWorkSaved(item.name);state('saved',item.name);document.dispatchEvent(new Event('prb:saved'));
     alert('Cloud รับข้อมูลแล้ว · เปิดหน้าผลเพื่อตรวจและทำงานต่อ'+(res.data?.urgent?' · พบความเสี่ยงเร่งด่วน กรุณาติดต่อเจ้าหน้าที่ทันที':''));
    }
    await op('pending','delete',id);notify();
   })}catch{if(button===send)state('failed',item.name);alert('ยังยืนยันไม่ได้ คงรายการไว้ กรุณาตรวจผลใน Cloud ก่อนลองอีกครั้ง');notify()}
   finally{send.disabled=remove.disabled=false}
  };
  row.append(send,remove);el.append(row);
 }
}
