// The frame around every page: save/queue status, large text, page help, search,
// "my work / community" switch, and a back button that keeps the place and never drops a form in progress.
import {FLAGS,add,canManage,client,closeSheets,el,esc,fill,hasOwnWork,me,nav,num,openSheet,rpc,say,scopeOf,scopeText,setScope,sharedCall,timeText,troubleText} from './prb-core-v294.mjs?v=2.0.312';
import {queueCount,queuePanel} from './field-queue-v227.mjs?v=2.0.312';
import {HELP,CREDIT} from './prb-help-v294.mjs?v=2.0.312';
import {openAppointments,openHouse,openMap} from './prb-today-v294.mjs?v=2.0.312';
const root=document.documentElement,$=s=>document.querySelector(s);
const currentView=()=>$('#portal-nav [data-portal-view].active')?.dataset.portalView||'overview';
let person=null;

/* ---------- large text ---------- */
const TEXT='prb.text';
const setText=big=>{root.dataset.prbText=big?'large':'normal';try{localStorage.setItem(TEXT,big?'large':'normal');}catch{}document.querySelectorAll('[data-prb-text-toggle]').forEach(b=>{b.setAttribute('aria-pressed',String(big));});};
try{root.dataset.prbText=localStorage.getItem(TEXT)==='large'?'large':'normal';}catch{root.dataset.prbText='normal';}
const textButton=()=>el('button',{type:'button',class:'prb-btn','data-prb-text-toggle':true,'aria-pressed':String(root.dataset.prbText==='large'),onclick:()=>setText(root.dataset.prbText!=='large')},el('i',{'aria-hidden':'true',text:'ก'}),'ตัวใหญ่');

/* ---------- network, queue and last save ---------- */
let pending=0,last=null,lastAt=0;
const chip=el('button',{type:'button',id:'prb-chip',class:'prb-chip','aria-live':'polite'});
function drawChip(){
 const off=navigator.onLine===false;let kind='ok',text='ออนไลน์';
 if(last?.state==='sending'){kind='send';text='กำลังส่ง…';}
 else if(last?.state==='failed'){kind='bad';text='ส่งไม่สำเร็จ';}
 else if(pending){kind='wait';text=`รอส่ง ${num(pending)}`;}
 else if(off){kind='off';text='ไม่มีเน็ต';}
 else if(last?.state==='saved'&&Date.now()-lastAt<120000){kind='done';text='บันทึกสำเร็จ';}
 if(off&&pending)text+=' · ไม่มีเน็ต';
 chip.dataset.kind=kind;fill(chip,el('i',{'aria-hidden':'true',text:{ok:'●',send:'↑',bad:'✕',wait:'⏳',off:'○',done:'✓'}[kind]}),text);
}
async function countQueue(){if(!person)return;try{pending=await queueCount(person.user_id);}catch{pending=0;}drawChip();}
document.addEventListener('prb:save-state',e=>{last=e.detail;lastAt=Date.now();if(last.state==='queued')last=null;countQueue();drawChip();if(e.detail.state==='saved')setTimeout(drawChip,120500);});
document.addEventListener('prb:pending',countQueue);
for(const ev of ['online','offline'])window.addEventListener(ev,()=>{drawChip();notes();});
// These forms are kept on the phone when there is no signal. Everything else must be online.
const OFFLINE_OK='คัดกรองเบาหวาน ความดัน · น้ำหนัก ส่วนสูง · พัฒนาการเด็ก · ผู้สูงอายุ 9 ด้าน · วัดซ้ำความดัน น้ำตาล';
chip.onclick=async()=>{
 if(!person)return;const s=openSheet('สถานะการส่งข้อมูล',{note:navigator.onLine===false?'ตอนนี้ไม่มีอินเทอร์เน็ต':'ตอนนี้ต่ออินเทอร์เน็ตอยู่'});
 if(last)add(s.body,el('p',{class:'prb-note'+(last.state==='failed'?' warn':''),text:`${last.label||'รายการล่าสุด'}: ${{saved:'เซิร์ฟเวอร์รับแล้ว ถ้ายอดยังไม่เปลี่ยน กรุณารอสักครู่แล้วกดอ่านยอดใหม่ ไม่ต้องบันทึกซ้ำ',failed:'ส่งไม่สำเร็จ กรุณาตรวจแบบบันทึกหรือคิวด้านล่าง',sending:'กำลังส่ง กรุณารอ'}[last.state]||''}`}));
 const box=el('details',{class:'prb-queue pending',open:true});box.dataset.owner=person.user_id;add(s.body,box);
 const draw=()=>queuePanel(box,client_,person?.user_id).catch(()=>{box.textContent='ตรวจคิวในเครื่องไม่ได้ กรุณาเปิดใช้พื้นที่จัดเก็บของเบราว์เซอร์';});
 const client_=await client();document.addEventListener('prb:pending',draw);const old=s.close;s.close=()=>{document.removeEventListener('prb:pending',draw);old();};await draw();
 add(s.body,el('div',{class:'prb-card'},el('h3',{text:'บันทึกได้แม้ไม่มีเน็ต'}),el('p',{text:OFFLINE_OK}),el('h3',{text:'ต้องมีเน็ตก่อนกรอก'}),el('p',{text:'แจ้งเพิ่มบ้านหรือสมาชิก · ปักหมุดบ้าน · นัดหมาย · อนุมัติคำขอ · เชื่อม LINE'}),el('p',{class:'prb-note warn',text:'อย่าล้างข้อมูลเบราว์เซอร์ขณะยังมีรายการรอส่ง ข้อมูลในคิวจะหาย'})));
};
// Forms that cannot wait offline say so before anyone starts typing.
const ONLINE_ONLY='.myh-modal:not([hidden]) .myh-modal-card,[data-field22]:not([hidden]) .wf22-modal-card,.phc190-overlay .phc190-modal:has([data-phc190-member-form],form[data-member-request]),#svc-dialog[open] .body';
function notes(){
 document.querySelectorAll('.prb-offline').forEach(n=>n.remove());if(navigator.onLine!==false)return;
 document.querySelectorAll(ONLINE_ONLY).forEach(b=>b.prepend(el('p',{class:'prb-offline prb-note warn',role:'alert',text:'แบบนี้ต้องต่ออินเทอร์เน็ตก่อน ตอนนี้ไม่มีเน็ต ยังส่งไม่ได้และไม่เก็บเข้าคิว'})));
}

/* ---------- top bar, switch, search, help ---------- */
const bar=$('#prb-bar'),mode=$('#prb-mode');
function drawBar(){
 if(!bar||bar.childElementCount)return;
 bar.append(chip,el('button',{type:'button',class:'prb-btn','aria-label':'ค้นหาชื่อหรือบ้านเลขที่',onclick:openSearch},el('i',{'aria-hidden':'true',text:'🔍'}),'ค้นหา'),el('button',{type:'button',class:'prb-btn','aria-label':'วิธีใช้หน้านี้',onclick:()=>openHelp()},el('i',{'aria-hidden':'true',text:'?'}),'วิธีใช้'),textButton());drawChip();
}
function drawMode(){
 if(!mode)return;const p=person;
 if(!canManage(p)){mode.hidden=true;fill(mode,);return;}
 const at=scopeOf(p),manage=at.scope!=='self';mode.hidden=false;root.dataset.prbMode=manage?'community':'mine';
 const b=(on,text,small,fn,off)=>el('button',{type:'button','aria-pressed':String(on),disabled:off,onclick:fn},el('b',{text}),el('small',{text:small}));
 fill(mode,...(hasOwnWork(p)?[b(!manage,'งานของฉัน','บ้านที่ฉันดูแล',()=>{if(manage)setScope('self');})]:[]),b(manage,'บริหารชุมชน',at.scope==='volunteer'?'กำลังดูราย อสม.':'ทั้งชุมชนของฉัน',()=>{if(!manage)setScope('community');}));
}
document.addEventListener('phc:care-scope-changed',()=>setTimeout(drawMode));
function openHelp(view=currentView()){
 const h=HELP[view]||HELP.overview,s=openSheet('วิธีใช้: '+h.title);
 add(s.body,el('ol',{class:'prb-steps'},...h.steps.map(t=>el('li',{text:t}))),...(h.tips||[]).map(t=>el('p',{class:'prb-note',text:t})),el('button',{type:'button',class:'prb-btn wide',text:'เปิดคู่มือทั้งหมด',onclick:openManual}),el('p',{class:'prb-credit'},...CREDIT.flatMap((t,i)=>i?[el('br'),t]:[t])));
}
function openManual(){const s=openSheet('คู่มือย่อ');for(const h of Object.values(HELP))add(s.body,el('details',{class:'prb-card'},el('summary',{text:h.title}),el('ol',{class:'prb-steps'},...h.steps.map(t=>el('li',{text:t})))));add(s.body,el('p',{class:'prb-credit'},...CREDIT.flatMap((t,i)=>i?[el('br'),t]:[t])));}
async function openSearch(){
 const p=await me();if(!p)return;const s=openSheet('ค้นหา',{note:`ค้นเฉพาะที่บัญชีนี้มีสิทธิ์ · ${scopeText(p)}`});let mine=0;
 const input=el('input',{type:'search',id:'prb-q',autocomplete:'off',enterkeyhint:'search',placeholder:'เช่น สมศรี หรือ 12/1'}),out=el('div',{class:'prb-list'});
 const form=el('form',{class:'prb-search',role:'search'},el('label',{for:'prb-q',text:'ชื่อคน หรือบ้านเลขที่'}),input,el('button',{class:'prb-btn main',text:'ค้นหา'}));
 form.onsubmit=async e=>{
  e.preventDefault();const q=input.value.trim(),id=++mine;if(!q){fill(out,say('empty','พิมพ์ชื่อหรือบ้านเลขที่ก่อน'));return;}fill(out,say('wait','กำลังค้นหา…'));
  try{
   if(/^\d/.test(q)){
    // The house search answers for the account's own rights; a volunteer only sees assigned houses.
    const rows=p.role==='user'?((await sharedCall(`my-household-cards-v2039:${p.user_id}:${p.volunteer_pid}`,async()=>(await client()).rpc('my_household_cards_v1860'),60000)).data||[]).filter(h=>String(h.house_no||'').includes(q)):await rpc('spatial_house_quick_search',{p_term:q})||[];
    if(id!==mine||!s.open)return;const list=rows.slice(0,30);
    fill(out,...(list.length?list.map(h=>el('button',{type:'button',class:'prb-pick',onclick:()=>openHouse(h.id)},el('b',{text:'บ้าน '+(h.house_no||'ไม่ระบุ')}),el('span',{text:[h.moo&&'หมู่ '+h.moo,h.community].filter(Boolean).join(' · ')+' ›'}))):[say('empty','ไม่พบบ้านเลขที่นี้ในสิทธิ์ของคุณ')]),rows.length>30?el('p',{class:'prb-note',text:'พบมากกว่า 30 หลัง กรุณาพิมพ์ให้ละเอียดขึ้น'}):'');
   }else{s.close();window.PHCSetHealthIntentV2058?.({filter:'all',search:q});nav('health');}
  }catch(err){if(id===mine&&s.open)fill(out,say('bad',troubleText(err),()=>form.requestSubmit()));}
 };
 add(s.body,form,out);input.focus();
}

/* ---------- "more" page: every older menu stays one tap away ---------- */
const press=sel=>{const b=$(sel);if(b){b.click();return true;}return false;};
const inWork=(sel,name)=>{nav('work');let n=0;const t=setInterval(()=>{const b=$(sel);if(b){clearInterval(t);b.scrollIntoView({block:'center'});b.focus?.({preventScroll:true});if(b.matches('button,summary'))b.click();}else if(++n>30){clearInterval(t);openSheet(name).body.append(say('empty',`ยังไม่พบ “${name}” ในหน้าผลงาน หน้าอาจยังโหลดไม่เสร็จหรือบัญชีนี้ไม่มีสิทธิ์ กรุณาลองอีกครั้ง`));}},250);};
const MORE=[
 ['งานชุมชน',[['ชุมชน','ภาพรวม แผนที่ และทะเบียนครัวเรือน',()=>nav('communities')],['แผนที่งาน','บ้านที่ต้องไป เรียงตามความเร่งด่วน',openMap,null,'fieldMap'],['ทะเบียน อสม.','รายชื่อและภาระงาน',()=>nav('volunteers'),['admin']],['ภาพรวมสำหรับประธาน','ความครอบคลุมและภาระงานราย อสม.',()=>feature('board'),['staff'],'phase2'],['วิเคราะห์ผลคัดกรองชุมชน','แยกตามผล แล้วกดดูรายชื่อ',()=>feature('results','','community'),['staff'],'serverReady'],['ผลคัดกรองบ้านที่ฉันดูแล','ปกติ เสี่ยง ส่งต่อ แล้วกดดูรายชื่อ',()=>feature('results'),['user'],'serverReady'],['คุณภาพข้อมูลชุมชนของเรา','ช่วยกันตรวจรายการซ้ำ ตกหล่น หรือผู้ดูแลไม่ตรง',()=>feature('quality'),['admin','staff'],'phase2 serverReady']]],
 ['ผลงานและรายงาน',[['ผลงาน','สรุปงาน รายงาน ภาพส่ง LINE และ Excel',()=>nav('work')],['วิเคราะห์พื้นที่','แนวโน้มและความครอบคลุมรายชุมชน',()=>feature('insight'),['admin'],'phase4 serverReady'],['ศูนย์ติดตามงานและความปลอดภัย','หน้าสำหรับเจ้าหน้าที่',()=>press('#admin-ops-entry'),['admin']],['ประวัติอบรม','จำนวนและชั่วโมงอบรม',()=>inWork('[data-training-v2077] summary,[data-training-v2077]','ประวัติอบรม')]]],
 ['บริการ',[['นัดหมายและจองบริการ','ดู จอง หรือแจ้งผลตามสิทธิ์',openAppointments]]],
 ['บัญชีของฉัน',[['เชื่อม LINE','รับข่าวและเข้าสู่ระบบด้วย LINE',()=>inWork('[data-phc190-line-link],[data-line-link],.phc190-line-self','LINE ของฉัน')],['เปลี่ยนรหัสผ่าน','',()=>press('#change-password')],['ออกจากระบบ','ใช้ทุกครั้งเมื่อใช้เครื่องร่วมกับผู้อื่น',()=>press('#logout')]]],
 ['ตั้งค่าและคู่มือ',[['ตัวหนังสือใหญ่','กดเปิดหรือปิด ระบบจำไว้ให้',()=>setText(root.dataset.prbText!=='large')],['คู่มือย่อ','ขั้นตอนของทุกหน้า',openManual],['สถานะการส่งข้อมูล','ดูคิวรอส่ง',()=>chip.click()]]]
];
async function feature(name,...args){
 const file={board:'prb-board-v294.mjs',results:'prb-results-v294.mjs',quality:'prb-quality-v294.mjs',insight:'prb-insight-v294.mjs'}[name];
 try{(await import(`./${file}?v=2.0.312`)).open(...args);}catch{openSheet('เปิดไม่สำเร็จ').body.append(say('bad','โหลดหน้านี้ไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่'));}
}
function drawMore(){
 const host=$('#prb-more');if(!host||!person)return;
 fill(host,el('h2',{text:'เมนูเพิ่มเติม'}),...MORE.map(([title,items])=>{const list=items.filter(([, , ,roles,flag])=>(!roles||roles.includes(person.role))&&(!flag||flag.split(' ').every(k=>FLAGS[k])));return list.length?el('section',{},el('h3',{text:title}),...list.map(([t,small,fn])=>el('button',{type:'button',class:'prb-pick',data:{more:t},onclick:fn},el('b',{text:t}),small?el('span',{text:small}):null))):null;}).filter(Boolean),el('p',{class:'prb-credit'},...CREDIT.flatMap((t,i)=>i?[el('br'),t]:[t])));
}

/* ---------- back button, place on the page, and unsaved forms ---------- */
const places=new Map();let goingBack=false;
const placeKey=()=>currentView()+(history.state?.phcHealthList?':list':'');
let activeKey='overview';
addEventListener('scroll',()=>{if(activeKey&&!goingBack&&!root.classList.contains('prb-has-sheet'))places.set(activeKey,scrollY);},{passive:true});
const touched=new Map();
const isEntry=t=>t?.matches?.('input,textarea,select')&&!t.matches('[type=search],[type=button],[type=submit],[type=file]')&&!t.closest('.prb-search,[data-hg-search],.health-filter-row,nav')&&t.closest('#ncd-form,.phc190-overlay,.nf-overlay,.myh-modal,[data-field22],#svc-dialog form,.fr285,#password-form,.prb-form');
document.addEventListener('focusin',e=>{if(isEntry(e.target)&&!touched.has(e.target))touched.set(e.target,e.target.type==='checkbox'||e.target.type==='radio'?e.target.checked:e.target.value);});
document.addEventListener('reset',e=>{for(const t of touched.keys())if(e.target.contains(t))touched.delete(t);},true);
// A save the server confirmed (or the queue kept) means nothing is left to lose in that form.
document.addEventListener('prb:save-state',e=>{if(['saved','queued'].includes(e.detail.state))touched.clear();});
export function unsaved(within=document){
 for(const [t,was] of touched){if(!t.isConnected){touched.delete(t);continue;}if(!within.contains(t)||!t.getClientRects().length)continue;const now=t.type==='checkbox'||t.type==='radio'?t.checked:t.value;if(now!==was)return true;}
 return false;
}
const ASK='มีข้อมูลที่กรอกไว้แต่ยังไม่บันทึก\n\nกด “ตกลง” เพื่อออกโดยไม่บันทึก\nกด “ยกเลิก” เพื่อกลับไปบันทึกก่อน';
// Pages drawn over the portal, newest first, with the button each one already uses to close itself.
const OVERLAYS=[['.prb-sheet','[data-prb-close]'],['.phc190-overlay','.phc190-close,[data-elder-close],[data-elderly-close]'],['.nf-overlay','[data-nf-close],[data-nf-list-close]'],['.fc2213','[data-close]'],['.hq31-choice-overlay','.hq31-choice-cancel'],['.hq68-map-view','[data-hq68-back],button'],['[data-hq-overlay]:not([hidden])','[data-hq-close]'],['.wf22-modal:not([hidden])','.wf22-close,[data-field-close]'],['.myh-modal:not([hidden])','[data-modal-close]'],['.member-2215-overlay','[data-close]'],['.field200-modal,.hg25-overlay,.house-review-overlay,.care60-special-overlay,.rc-overlay,.house-reg-overlay,.vol-map-overlay,.line-oauth-settings-overlay','[data-close],[class*=close],header button'],['dialog[open]','[data-close],[data-fc22-cancel],header button,button[type=button]']];
function topOverlay(){
 let best=null,z=-1;for(const [sel,close] of OVERLAYS)for(const box of document.querySelectorAll(sel)){if(!box.getClientRects().length)continue;const b=box.querySelector(close);if(!b)continue;const n=box.matches('dialog')?1e9:Number(getComputedStyle(box).zIndex)||0;if(n>z||(n===z&&best.box.compareDocumentPosition(box)&Node.DOCUMENT_POSITION_FOLLOWING)){z=n;best={box,b};}}
 return best;
}
let lastUrl=location.href,lastState=history.state;
const remember=()=>{lastUrl=location.href;lastState=history.state;activeKey=placeKey();};
// The first page of a visit has nothing behind it, so "back" would leave the site even with a page open on top.
// One extra copy of that address, added at the first touch, lets "back" close the top page instead.
let guarded=false;
addEventListener('click',e=>{if(guarded||!e.isTrusted||root.dataset.authView!=='portal')return;guarded=true;const s=history.state||{};if(s.prbTop)return;if(!s.prbBase)history.replaceState({...s,prbBase:true},'');history.pushState({...s,prbBase:false,prbTop:true},'');remember();},true);
// Called by app.js before it changes the page. true = the press was used here and the page stays.
if(FLAGS.phase1)window.PHCBackGuardV294=e=>{
 if(root.dataset.authView!=='portal')return false;
 const over=topOverlay(),inForm=unsaved();
 if(over||(inForm&&!confirm(ASK))){
  // Stay on this page: put the address back, then close only the page on top.
  history.pushState(lastState,'',lastUrl);
  if(over&&(!unsaved(over.box)||confirm(ASK))){for(const t of touched.keys())if(over.box.contains(t))touched.delete(t);over.b.click();}
  return true;
 }
 if(inForm)touched.clear();
 if(e.state?.prbBase){guarded=false;history.back();return true;}
 goingBack=true;setTimeout(()=>{remember();const y=places.get(activeKey)||0;let n=0,held=0;const go=()=>{if(!goingBack)return;held=Math.abs(scrollY-y)>4||(activeKey==='overview'&&/กำลังอ่าน/.test($('#prb-today .updated')?.textContent||''))?0:held+1;scrollTo(0,y);if(held<8&&++n<32)setTimeout(go,120);else goingBack=false;};go();},30);
 // (Late content can move the page, so the place must hold still for a moment. Any touch by the user ends this.)
 return false;
};
addEventListener('click',e=>{
 const b=e.target.closest?.('#portal-nav [data-portal-view]');if(!b||b.classList.contains('active'))return;
 if(e.isTrusted&&unsaved()){if(!confirm(ASK)){e.preventDefault();e.stopImmediatePropagation();return;}touched.clear();}
 closeSheets();root.classList.remove('prb-has-sheet');
 // A form opened from a house lives on the Health page, so the house page on top steps aside.
 $('[data-hq-overlay]:not([hidden]) [data-hq-close]')?.click();
 // The old page must not record the jump that happens while the new, maybe shorter, page takes its place.
 places.set(activeKey||'overview',scrollY);activeKey='';
},true);
addEventListener('beforeunload',e=>{if(root.dataset.authView==='portal'&&unsaved()){e.preventDefault();e.returnValue='';}});
document.addEventListener('phc:portal-view-changed',()=>{setTimeout(()=>{if(!goingBack)remember();},60);notes();if(currentView()==='more')drawMore();});
document.addEventListener('click',()=>setTimeout(()=>{if(!goingBack)remember();},120));
// The same save cannot be pressed twice in a hurry; each form still has its own lock while it waits.
let sent=null,sentAt=0;
document.addEventListener('submit',e=>{if(e.target.matches('.prb-search,[role=search]'))return;const now=Date.now();if(sent===e.target&&now-sentAt<900){e.preventDefault();e.stopImmediatePropagation();return;}sent=e.target;sentAt=now;},true);
// A field near the keyboard is brought above the sticky save button.
document.addEventListener('focusin',e=>{if(innerWidth>900||!e.target.matches?.('input:not([type=checkbox]):not([type=radio]),select,textarea'))return;const t=e.target;setTimeout(()=>{if(document.activeElement!==t)return;const v=window.visualViewport,r=t.getBoundingClientRect(),h=v?v.height:innerHeight;if(r.bottom>h-90||r.top<70)t.scrollIntoView({block:'center'});},320);});
if(window.visualViewport)visualViewport.addEventListener('resize',()=>root.classList.toggle('prb-keyboard',visualViewport.height<innerHeight*.75));
new MutationObserver(notes).observe(document.body,{childList:true,attributes:true,subtree:false,attributeFilter:['hidden']});

async function start(){
 const before=person?.user_id;person=await me().catch(()=>null);
 if(!person){mode&&(mode.hidden=true);return;}
 if(before!==person.user_id){places.clear();touched.clear();last=null;closeSheets();root.classList.remove('prb-has-sheet');}
 // A chair with no houses of their own has nothing under "my work".
 if(canManage(person)&&!hasOwnWork(person)){let s=null;try{s=localStorage.getItem('phc.care.scope');}catch{}if(!s||s==='self')setScope('community');}
 drawBar();drawMode();countQueue();if(currentView()==='more')drawMore();remember();
}
if(FLAGS.phase1){
 root.dataset.prbShell='1';if(FLAGS.newBar)root.dataset.prbBar='new';if('scrollRestoration' in history)history.scrollRestoration='manual';
 document.addEventListener('phc:auth-ready',start);document.addEventListener('phc:portal-view-changed',()=>{if(!person)start();});
 (await client()).auth.onAuthStateChange((event,s)=>{if(event==='SIGNED_OUT'||(person&&s?.user&&s.user.id!==person.user_id)){person=null;places.clear();touched.clear();closeSheets();root.classList.remove('prb-has-sheet');$('#prb-home')?.replaceChildren();$('#prb-more')?.replaceChildren();$('#prb-follow')?.replaceChildren();if(s)setTimeout(start);}});
 start();
}else $('#prb-bar')?.remove();
for(const ev of ['touchstart','wheel','keydown','pointerdown'])addEventListener(ev,()=>{goingBack=false;},{passive:true,capture:true});
