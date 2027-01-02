// Shared pieces of the v294 screens: who is signed in, which houses are being looked at, and one way to ask the server.
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './config.js?v=2.0.311';
import {getSharedSupabase,getSharedProfile,sharedCall,invalidateShared} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
import {FLAGS} from './prb-flags-v294.mjs?v=2.0.311';
export {FLAGS,sharedCall,invalidateShared};
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const num=v=>Number(v||0).toLocaleString('th-TH');
// A missing number is never shown as zero.
export const known=v=>v==null||v===''||!Number.isFinite(Number(v))?'ไม่มีข้อมูล':num(v);
export const share=(n,d)=>n==null||d==null||!(Number(d)>0)?null:Math.round(Number(n)*1000/Number(d))/10;
export const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());
export const dayText=v=>{if(!v)return 'ไม่มีวันที่';const d=new Date(String(v).slice(0,10)+'T00:00:00+07:00');return Number.isNaN(+d)?'ไม่มีวันที่':d.toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'2-digit',timeZone:'Asia/Bangkok'});};
export const timeText=v=>{const d=new Date(v);return !v||Number.isNaN(+d)?'ไม่ทราบเวลา':d.toLocaleString('th-TH',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Bangkok'})+' น.';};
export const daysBetween=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5);
export const dueText=(due,now=today())=>{if(!due)return 'ไม่มีวันกำหนดในระบบ';const n=daysBetween(now,String(due).slice(0,10));return n<0?`เลยกำหนด ${num(-n)} วัน (${dayText(due)})`:n===0?'ครบกำหนดวันนี้':`ภายใน ${dayText(due)} (อีก ${num(n)} วัน)`;};

export const client=()=>getSharedSupabase(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
export const me=async()=>{const p=await getSharedProfile(await client());return p?.active?p:null;};
export const canManage=p=>p?.role==='staff';
export const hasOwnWork=p=>p?.volunteer_pid!=null;

// The scope is the one the older screens already use, so every page counts the same houses.
export function scopeOf(p){
 if(p?.role==='admin')return {scope:'all',pid:null};
 if(p?.role!=='staff')return {scope:'self',pid:null};
 try{
  const s=localStorage.getItem('phc.care.scope')||localStorage.getItem('phc.field.scope'),pid=Number(localStorage.getItem('phc.care.volunteer'))||null;
  if(s==='community')return {scope:s,pid:null};
  if(s==='volunteer'&&pid)return {scope:s,pid};
 }catch{}
 return hasOwnWork(p)?{scope:'self',pid:null}:{scope:'community',pid:null};
}
export const scopeText=(p,at=scopeOf(p))=>p?.role==='admin'?'ทุกชุมชนตามสิทธิ์เจ้าหน้าที่':at.scope==='community'?`ทั้งชุมชน${p?.community?' · '+p.community:''}`:at.scope==='volunteer'?'บ้านของ อสม. ที่เลือก':'บ้านที่ฉันดูแล';
export function setScope(scope,pid=null){
 try{localStorage.setItem('phc.care.scope',scope);localStorage.setItem('phc.field.scope',scope);if(pid)localStorage.setItem('phc.care.volunteer',String(pid));}catch{}
 document.dispatchEvent(new CustomEvent('phc:care-scope-changed',{detail:{scope,volunteer_pid:pid,source:'prb-v294'}}));
}
// One answer belongs to one account and one scope. A late answer for another view is dropped by the caller's ticket.
export const keyFor=(p,at,name)=>`prb294:${p.user_id}:${at.scope}:${at.pid??''}:${name}`;
export async function rpc(name,args){
 const {data,error}=await (await client()).rpc(name,args);
 if(error){const e=Error(error.message||'SERVER');e.code=error.code;throw e;}
 return data;
}
export const refreshWork=()=>invalidateShared('prb294:');
for(const ev of ['phc:child-work-saved','prb:saved','phc:spatial-data-changed'])document.addEventListener(ev,refreshWork);
// Different words for different troubles: no network, no right, or a server fault.
export function troubleText(e){
 const m=String(e?.message||'');
 if(navigator.onLine===false||/failed to fetch|network|load failed/i.test(m))return 'ไม่มีอินเทอร์เน็ต ยังโหลดไม่ได้ กรุณาต่อเน็ตแล้วกดลองใหม่';
 if(e?.code==='42501'||/NOT_ALLOWED|AUTH_REQUIRED|PROFILE_NOT_ACTIVE|SCOPE_REQUIRED|ACCESS_DENIED/i.test(m))return 'บัญชีนี้ไม่มีสิทธิ์ดูรายการนี้';
 return 'ระบบยังตอบไม่ได้ในขณะนี้ กรุณากดลองใหม่';
}
export const nav=view=>{const b=document.querySelector(`#portal-nav [data-portal-view="${view}"]:not([hidden])`);b?.click();return Boolean(b);};
export function el(tag,props={},...kids){const e=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(v==null)continue;if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k.startsWith('on'))e[k]=v;else if(k==='data')Object.assign(e.dataset,v);else if(v===true)e.setAttribute(k,'');else if(v!==false)e.setAttribute(k,v);}e.append(...kids.filter(x=>x!=null&&x!==false));return e;}

// replaceChildren and append would print the word "null"; these skip empty parts.
const real=k=>k.filter(x=>x!=null&&x!==false&&x!=='');
export const add=(node,...kids)=>node.append(...real(kids)),fill=(node,...kids)=>node.replaceChildren(...real(kids));

// A full-height page over the current one. The phone's back button closes it first (see prb-shell).
let sheets=0;
export function openSheet(title,{note='',onClose,over=false}={}){
 const back=document.activeElement,id='prb-sheet-'+(++sheets);
 const body=el('div',{class:'prb-sheet-body'}),close=el('button',{type:'button',class:'prb-btn','data-prb-close':true,text:'‹ กลับ'});
 const box=el('section',{class:'prb-sheet'+(over?' over':''),role:'dialog','aria-modal':'true','aria-labelledby':id},el('header',{},close,el('h2',{id,text:title})),note?el('p',{class:'prb-note',text:note}):null,body);
 const api={box,body,open:true,close(){if(!api.open)return;api.open=false;box.remove();document.documentElement.classList.toggle('prb-has-sheet',Boolean(document.querySelector('.prb-sheet')));onClose?.();if(back?.isConnected)back.focus({preventScroll:true});}};
 close.onclick=()=>api.close();
 box.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.stopPropagation();return api.close();}
  if(e.key!=='Tab')return;
  const f=[...box.querySelectorAll('button,input,select,textarea,a[href],summary')].filter(n=>!n.disabled&&n.getClientRects().length);if(!f.length)return;
  if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0].focus();}
 });
 document.body.append(box);document.documentElement.classList.add('prb-has-sheet');close.focus();
 return api;
}
export const closeSheets=()=>document.querySelectorAll('.prb-sheet').forEach(s=>s.remove());
// loading / empty / error are three different boxes, never one blank area.
export const say=(kind,text,retry)=>el('div',{class:'prb-state '+kind,role:kind==='bad'?'alert':'status'},el('p',{text}),retry?el('button',{type:'button',class:'prb-btn',text:'ลองใหม่',onclick:retry}):null);

// Status is always an icon and a word; the colour only helps.
export const TAGS={urgent:['!','เร่งด่วน','red'],overdue:['⏰','เลยกำหนด','orange'],today:['●','ครบกำหนดวันนี้','orange'],unscreened:['◐','ยังไม่คัดกรอง','yellow'],done:['✓','ครบแล้ว','green'],empty:['○','บ้านว่าง','grey'],coord:['⌖','ตรวจพิกัด','purple'],follow:['↻','ติดตามต่อ','blue'],watch:['◉','เฝ้าระวัง','yellow'],nobody:['?','ไม่มีผู้ดูแล','blue']};
export const tag=k=>{const [i,t,c]=TAGS[k]||TAGS.follow;return el('span',{class:'prb-tag '+c},el('i',{'aria-hidden':'true',text:i}),t);};
