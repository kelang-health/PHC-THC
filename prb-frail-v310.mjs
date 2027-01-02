// Survey of vulnerable groups, after the groups of PinHouse (Chiang Mai PHO). The server holds the rules; the page only asks and shows.
// Bedridden, dialysis, oxygen at home and pregnancy (by its due date) count only after an officer confirmed them. There is no level of urgency: the model has none.
import {FLAGS,add,dayText,el,fill,keyFor,me,num,openSheet,refreshWork,rpc,say,scopeOf,scopeText,sharedCall,timeText,troubleText} from './prb-core-v294.mjs?v=2.0.311';
export const on=FLAGS.frail&&FLAGS.serverReady;
const ORDER=['child_under5','elder70','elder60_alone','pregnant_t3','mobility_disab','resp_chronic','bedbound','dialysis','oxygen','cardio_stroke','clip'],STAFF=['bedbound','dialysis','oxygen'],PREG='pregnant_t3',PAGE=30;
const SHORT={child_under5:'เด็กอายุน้อยกว่า 5 ปี',elder70:'อายุ 70 ปีขึ้นไป',elder60_alone:'60 ปีขึ้นไปที่อยู่ลำพัง',pregnant_t3:'ตั้งครรภ์ไตรมาส 3',mobility_disab:'พิการการเคลื่อนไหว',resp_chronic:'โรคทางเดินหายใจเรื้อรัง',bedbound:'ติดเตียง',dialysis:'ฟอกไต',oxygen:'ใช้ออกซิเจน',cardio_stroke:'โรคหัวใจและหลอดเลือดสมอง'};
// Pictures only help the eye; the words beside them say the same.
const pic=(code,cls='')=>el('i',{class:'prb-frail-pic '+cls,style:`background-position-x:${ORDER.indexOf(code)*10}%`,'aria-hidden':'true'});
const chip=(code,extra)=>el('span',{class:'prb-frail-chip',data:{code}},pic(code),el('span',{text:SHORT[code]||code}),extra);
const age=p=>p.age==null?'ไม่มีวันเกิดในระบบ':`อายุ ${num(p.age)} ปี`,ask=(p,code,source)=>p.asks.find(a=>a.code===code&&(!source||a.source===source));
const trouble=e=>({FRAIL_UNANSWERED:'ยังมีคำถามที่ไม่ได้ตอบ กรุณาเปิดแบบใหม่แล้วตอบให้ครบ',FRAIL_INPUT:'ข้อมูลคนในบ้านเพิ่งเปลี่ยน กรุณาเปิดแบบใหม่',FRAIL_EMPTY_HOUSE:'ไม่มีคนที่อยู่ในพื้นที่ในบ้านนี้'})[String(e?.message||'').match(/FRAIL_[A-Z_]+/)?.[0]]||troubleText(e).replace('ยังโหลดไม่ได้','ยังไม่ได้บันทึก');
const args=(at,community)=>({p_scope:at.scope,p_owner_pid:at.pid,p_community:community||null});
// Thai days. The due date is that of the pink book; week 28 to 42 is worked out by the server.
const day=n=>new Date(Date.now()+252e5+n*864e5).toISOString().slice(0,10),weeks=due=>Math.floor((280-(Date.parse(due)-Date.parse(day(0)))/864e5)/7),dueOk=v=>/^\d{4}-\d\d-\d\d$/.test(v||'')&&v>=day(-14)&&v<=day(280);
const counts=(p,at,community='')=>sharedCall(keyFor(p,at,'frail-counts:'+community),()=>rpc('prb_frail_counts_v310',args(at,community)),60000);
const openHouse=async id=>(await import('./prb-today-v294.mjs?v=2.0.311')).openHouse(id);

// ---- one form for one house
export async function openForm(houseId,{after}={}){
 const s=openSheet('สำรวจกลุ่มเปราะบาง',{over:true});let busy=false;
 async function run(){
  fill(s.body,say('wait','กำลังโหลดคนในบ้าน…'));
  let d;try{d=await rpc('prb_frail_form_v310',{p_house_id:houseId});}catch(e){if(s.open)fill(s.body,say('bad',troubleText(e),run));return;}
  if(!s.open)return;
  const top=el('div',{class:'prb-card'},el('strong',{text:`บ้าน ${d.house_no||'ไม่ระบุ'}${d.moo?' หมู่ '+d.moo:''}`}),el('span',{text:[d.community,`${num(d.people.length)} คน`].filter(Boolean).join(' · ')}),el('span',{text:d.surveyed_at?'สำรวจล่าสุด '+dayText(d.surveyed_at):'ยังไม่เคยสำรวจ'}));
  if(!d.people.length)return fill(s.body,top,say('empty','ไม่มีคนที่อยู่ในพื้นที่ในบ้านนี้ตามทะเบียน'));
  // The group can be switched off on the server: then it is neither asked nor noted as asked.
  const pregOn=d.groups.some(g=>g.code===PREG);
  const picked=d.people.map(()=>({})),note=el('div'),check=el('input',{type:'checkbox','data-frail-all':true}),save=el('button',{type:'button',class:'prb-start','data-frail-save':true},el('span',{text:'บันทึกผลสำรวจบ้านนี้'}));
  const shownNow=(p,code)=>ask(p,code,'vhv')?ask(p,code,'vhv').says:p.codes.includes(code);
  const pair=(mine,code,text,hint)=>{const row=el('div',{class:'prb-frail-ask',role:'group','aria-label':text,data:{ask:code}});
   const draw=()=>fill(row,el('p',{},pic(code),el('span',{},el('b',{text}),hint?el('small',{text:hint}):null)),el('div',{class:'prb-row'},...[[true,'ใช่'],[false,'ไม่ใช่']].map(([v,t])=>el('button',{type:'button',class:'prb-btn','aria-pressed':String(mine[code]===v),data:{yes:String(v)},text:(mine[code]===v?'✓ ':'')+t,onclick:()=>{mine[code]=v;row.classList.remove('miss');draw();}}))));draw();return row;};
  const card=(p,i)=>{const mine=picked[i],single=d.people.length===1,askAlone=p.age>=60&&(single||p.alone!=null||ask(p,'elder60_alone','register')),hint=ask(p,'bedbound','adl');
   if(p.alone!=null)mine.elder60_alone=p.alone;
   const chips=p.codes.filter(c=>!STAFF.includes(c)&&c!==PREG&&!(c==='elder60_alone'&&askAlone)).map(c=>{const fromJhcis=d.groups.find(g=>g.code===c)?.kind==='jhcis';if(!fromJhcis)return chip(c);
     if(ask(p,c,'vhv'))return chip(c,el('small',{text:'แจ้งว่าไม่ตรง · รอเจ้าหน้าที่'}));
     const b=el('button',{type:'button',class:'prb-frail-wrong',data:{wrong:c},'aria-pressed':'false',text:'ไม่ตรง',onclick(){if(mine[c]===false)delete mine[c];else mine[c]=false;b.setAttribute('aria-pressed',String(mine[c]===false));b.textContent=mine[c]===false?'✓ แจ้งว่าไม่ตรง':'ไม่ตรง';}});return chip(c,b);});
   const toggles=el('div',{class:'prb-frail-tick',role:'group','aria-label':'แตะถ้าใช่'},...STAFF.filter(c=>!(c==='bedbound'&&hint)).map(c=>{const was=shownNow(p,c),b=el('button',{type:'button',data:{tick:c},onclick(){const v=!(mine[c]??was);if(v===was)delete mine[c];else mine[c]=v;paint();}});
     const paint=()=>{const v=mine[c]??was;b.setAttribute('aria-pressed',String(v));fill(b,pic(c),el('span',{text:(v?'✓ ':'')+(c==='oxygen'?'ออกซิเจน':SHORT[c])}),mine[c]===undefined&&ask(p,c,'vhv')?el('small',{text:'รอเจ้าหน้าที่'}):null);};paint();return b;}));
   // Asked of women of 10 to 49, and of anybody already noted as pregnant. Off again = delivered or not pregnant.
   const was=!!p.preg?.says,wasDue=p.preg?.due||'';let due=wasDue,panel=null;
   if(pregOn&&(p.gender==='หญิง'&&p.age>=10&&p.age<50||p.preg)){
    panel=el('div',{class:'prb-frail-due',hidden:true});const b=el('button',{type:'button',data:{tick:PREG},onclick(){set(!(mine[PREG]??was));}}),told=el('small',{role:'status'});
    const tell=()=>{told.textContent=!due?'ดูวันกำหนดคลอดในสมุดฝากครรภ์':dueOk(due)?`กำหนดคลอด ${dayText(due)} · วันนี้ประมาณ ${num(weeks(due))} สัปดาห์`:'วันนี้ไม่ถูกต้อง กรุณาดูในสมุดฝากครรภ์อีกครั้ง';told.classList.toggle('bad',!!due&&!dueOk(due));};
    const input=el('input',{type:'date',min:day(-14),max:day(280),value:due,'data-due':true,oninput(e){due=e.target.value;set(true);}});
    const set=v=>{if(v===was&&(!v||due===wasDue))delete mine[PREG];else mine[PREG]=v;mine.due=v?due:null;b.setAttribute('aria-pressed',String(v));fill(b,pic(PREG),el('span',{text:(v?'✓ ':'')+'ตั้งครรภ์'}),mine[PREG]===undefined&&p.preg?.waiting?el('small',{text:'รอเจ้าหน้าที่'}):null);panel.hidden=!v;panel.classList.remove('miss');tell();};
    add(panel,el('label',{},'กำหนดคลอด',input),told,el('small',{text:'ถามเป็นส่วนตัว · คลอดแล้วให้แตะ “ตั้งครรภ์” ออก'}));set(was);add(toggles,b);
   }
   return el('article',{class:'prb-task',data:{person:p.source_pid}},el('strong',{text:p.display_name||'ไม่ระบุชื่อ'}),el('span',{text:[age(p),p.gender].filter(Boolean).join(' · ')}),chips.length?el('div',{class:'prb-frail-chips'},...chips):null,
    askAlone?pair(mine,'elder60_alone','อยู่บ้านคนเดียวจริงไหม',single?'ทะเบียนมีชื่อคนเดียว':''):null,hint?pair(mine,'bedbound','ตอนนี้ยังติดเตียงอยู่ไหม',`ผลประเมินล่าสุด ${dayText(hint.at)} เป็นติดเตียง`):null,el('p',{class:'prb-frail-q',text:'แตะถ้าใช่ (ที่บ้าน ตอนนี้)'}),toggles,panel);};
  const cards=d.people.map(card);
  save.onclick=async()=>{
   if(busy)return;const miss=s.body.querySelectorAll('.prb-frail-ask');let first=null;for(const m of miss){const none=!m.querySelector('[aria-pressed=true]');m.classList.toggle('miss',none);if(none)first??=m;}
   if(first){fill(note,say('bad','ยังมีคำถามที่ไม่ได้ตอบ'));first.scrollIntoView({block:'center'});first.querySelector('button').focus({preventScroll:true});return;}
   const wrong=[...s.body.querySelectorAll('.prb-frail-due:not([hidden])')].filter(x=>{const bad=!dueOk(x.querySelector('input').value);x.classList.toggle('miss',bad);return bad;})[0];
   if(wrong){fill(note,say('bad','ใส่วันกำหนดคลอดให้ถูกต้องก่อนบันทึก'));wrong.scrollIntoView({block:'center'});wrong.querySelector('input').focus({preventScroll:true});return;}
   if(!check.checked){fill(note,say('bad','ถามครบทุกคนแล้ว ให้แตะช่องยืนยันก่อนบันทึก'));check.focus();return;}
   const answers=d.people.flatMap((p,i)=>Object.entries(picked[i]).filter(([c,v])=>c!=='due'&&!(c==='elder60_alone'&&v===p.alone)).map(([code,yes])=>({pcucode:p.source_pcucode,pid:Number(p.source_pid),code,yes,...(code===PREG&&yes?{due:picked[i].due}:{})})));
   busy=true;save.disabled=true;fill(note,say('wait','กำลังบันทึก…'));
   try{const r=await rpc(pregOn?'prb_frail_save_v311':'prb_frail_save_v310',{p_house_id:houseId,p_answers:answers,p_all_asked:true});refreshWork();document.dispatchEvent(new CustomEvent('prb:frail-saved',{detail:{houseId}}));after?.();
    if(s.open)fill(s.body,el('div',{class:'prb-state'},el('p',{},'✓ บันทึกแล้ว · '+timeText(r.at)),r.waiting?el('p',{text:`รอเจ้าหน้าที่ยืนยัน ${num(r.waiting)} คน จึงจะนับเข้ากลุ่ม`}):null,el('button',{type:'button',class:'prb-btn main',text:'เสร็จแล้ว',onclick:()=>s.close()})));}
   catch(e){busy=false;save.disabled=false;fill(note,say('bad',trouble(e)));}
  };
  fill(s.body,top,d.source_ready?null:el('p',{class:'prb-note',text:'กลุ่มพิการการเคลื่อนไหว และโรคทางเดินหายใจ ยังไม่ได้เชื่อมกับ JHCIS จึงยังไม่แสดง'}),...cards,
   el('label',{class:'prb-frail-all'},check,el('span',{text:`ถามครบทุกคนแล้ว คนที่ไม่ได้แตะ คือไม่ได้ติดเตียง ไม่ได้ฟอกไต ${pregOn?'ไม่ได้ใช้ออกซิเจนที่บ้าน และไม่ได้ตั้งครรภ์':'และไม่ได้ใช้ออกซิเจนที่บ้าน'}`})),note,save);
 }
 run();
}

// ---- lists, map and progress
export async function open(first='list'){
 const p=await me();if(!p||!on)return;const at=scopeOf(p),admin=p.role==='admin';let tab=first,code='all',community='',c=null,ticket=0,map=null,off=new Set();
 const s=openSheet('กลุ่มเปราะบาง',{note:'ขอบเขต: '+scopeText(p,at),onClose(){map?.remove();map=null;document.removeEventListener('prb:frail-saved',again);}}),again=()=>{if(s.open)run();};document.addEventListener('prb:frail-saved',again);
 const head=el('div',{class:'prb-list'}),body=el('div',{class:'prb-list'});let places=null;
 const TABS=[['list','รายชื่อ'],['map','แผนที่'],['progress','ความคืบหน้า']];
 const survey=r=>el('button',{type:'button',class:'prb-btn main',text:'สำรวจบ้านนี้',onclick:()=>openForm(r.house_id||r.id)});
 const go=r=>r.latitude==null||r.longitude==null?null:el('a',{class:'prb-btn',href:`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(r.latitude+','+r.longitude)}`,target:'_blank',rel:'noopener noreferrer',text:'นำทาง'});
 const where=r=>[`บ้าน ${r.house_no||'ไม่ระบุ'}`,r.moo&&'หมู่ '+r.moo,admin&&r.community].filter(Boolean).join(' · ');
 const told=a=>a.code===PREG?`${a.says?`แจ้งว่าตั้งครรภ์ กำหนดคลอด ${dayText(a.due)}`:'แจ้งว่าคลอดแล้ว หรือไม่ได้ตั้งครรภ์'} · รอเจ้าหน้าที่`:a.source==='vhv'?`${a.says?'แจ้งว่า':'แจ้งว่าไม่ได้'}${({mobility_disab:'พิการการเคลื่อนไหว',resp_chronic:'เป็นโรคทางเดินหายใจเรื้อรัง'})[a.code]||SHORT[a.code]} · รอเจ้าหน้าที่`:a.source==='adl'?`ผลประเมิน ${dayText(a.at)} เป็นติดเตียง · รอตรวจ`:'ยังไม่ได้ถามว่าอยู่คนเดียวจริงไหม';
 function row(r){
  const box=el('article',{class:'prb-task',data:{frail:r.source_pid}}),note=el('div');
  const decide=a=>{if(!admin||a.source==='register')return null;const preg=a.code===PREG,name=preg?'ตั้งครรภ์':SHORT[a.code],send=yes=>async()=>{if(!confirm(`${yes?'ยืนยันว่า':'ยืนยันว่าไม่ใช่'} “${name}”${preg&&yes&&a.says?` กำหนดคลอด ${dayText(a.due)}`:''}\n${r.display_name}`))return;for(const b of box.querySelectorAll('button'))b.disabled=true;
    try{await rpc('prb_frail_decide_v310',{p_pcucode:r.source_pcucode,p_pid:Number(r.source_pid),p_code:a.code,p_yes:yes});refreshWork();run();}catch(e){for(const b of box.querySelectorAll('button'))b.disabled=false;fill(note,say('bad',trouble(e)));}};
   return el('div',{class:'prb-row'},el('button',{type:'button',class:'prb-btn main',data:{decide:'yes:'+a.code},text:`ใช่ ${name}`,onclick:send(true)}),el('button',{type:'button',class:'prb-btn',data:{decide:'no:'+a.code},text:preg?'ไม่ได้ตั้งครรภ์':'ไม่ใช่',onclick:send(false)}));};
  fill(box,el('strong',{text:r.display_name||'ไม่ระบุชื่อ'}),el('span',{text:[age(r),where(r)].join(' · ')}),r.codes.length?el('div',{class:'prb-frail-chips'},...r.codes.map(k=>chip(k))):null,...r.asks.flatMap(a=>[el('p',{class:'prb-frail-told',text:told(a)}),decide(a)]),
   el('p',{class:'prb-note',text:r.surveyed_at?'สำรวจบ้านนี้ล่าสุด '+dayText(r.surveyed_at):'ยังไม่เคยสำรวจบ้านนี้'}),el('div',{class:'prb-row'},survey(r),el('button',{type:'button',class:'prb-btn',text:'เปิดบ้าน',onclick:()=>openHouse(r.house_id)}),go(r)),note);
  return box;
 }
 async function paintList(mine){
  const tile=g=>el('button',{type:'button',class:'prb-frail-tile','aria-pressed':String(code===g.code),disabled:g.people==null,data:{group:g.code},onclick:()=>{code=code===g.code?'all':g.code;draw();}},pic(g.code,'big'),el('strong',{text:g.people==null?'–':num(g.people)}),el('small',{text:g.people==null?SHORT[g.code]+(g.kind==='jhcis'?' (รอเชื่อม JHCIS)':' (รอสำรวจ)'):SHORT[g.code]}));
  const other=(k,t)=>el('button',{type:'button',class:'prb-btn','aria-pressed':String(code===k),data:{kind:k},text:t,onclick:()=>{code=k;draw();}});
  const list=el('div',{class:'prb-list'}),more=el('div'),name=code==='all'?'ทุกกลุ่ม':code==='waiting'?'รอเจ้าหน้าที่ตรวจ':code==='todo'?'ยังไม่ได้สำรวจในรอบ 1 ปี':c.groups.find(g=>g.code===code)?.label,alone=c.groups.find(g=>g.code==='elder60_alone'),heard=c.groups.find(g=>g.code===code&&g.kind==='staff');
  fill(body,el('div',{class:'prb-frail-grid'},...c.groups.map(tile)),el('div',{class:'prb-chips'},other('all','ทุกกลุ่ม '+num(c.people)),other('todo','ยังไม่ได้สำรวจ'),c.waiting||code==='waiting'?other('waiting',`รอเจ้าหน้าที่ ${num(c.waiting)}`):null),
   el('h3',{text:name}),code==='elder60_alone'&&alone?.unasked?el('p',{class:'prb-note',text:`นับตามทะเบียน ยังไม่ได้ถามที่บ้าน ${num(alone.unasked)} คน`}):null,heard?el('p',{class:'prb-note',text:`${code===PREG?'นับช่วง 28–42 สัปดาห์ ตามกำหนดคลอดที่เจ้าหน้าที่ยืนยัน · ':'นับเมื่อเจ้าหน้าที่ยืนยันแล้ว · '}ถามแล้ว ${num(heard.asked)} หลัง`}):null,list,more);
  const page=async from=>{const d=await rpc('prb_frail_list_v310',{...args(at,community),p_code:code,p_limit:PAGE,p_offset:from});if(!s.open||mine!==ticket)return;if(!from)fill(list,d.total?null:say('empty','ไม่มีรายชื่อในกลุ่มนี้'));add(list,...d.rows.map(row));const n=from+d.rows.length;
   fill(more,el('p',{class:'prb-count',text:`แสดง ${num(n)} จาก ${num(d.total)} คน`}),n<d.total&&d.rows.length?el('button',{type:'button',class:'prb-btn wide',text:'ดูเพิ่ม',onclick:async e=>{e.currentTarget.disabled=true;try{await page(n);}catch(err){fill(more,say('bad',troubleText(err),()=>page(n)));}}}):null);};
  fill(list,say('wait','กำลังโหลดรายชื่อ…'));try{await page(0);}catch(e){if(s.open&&mine===ticket)fill(list,say('bad',troubleText(e),draw));}
 }
 async function paintMap(mine){
  const canvas=el('div',{class:'prb-map'}),info=el('p',{class:'prb-count',role:'status'}),sel=el('div',{class:'prb-list'}),pick=el('details',{class:'prb-card prb-frail-filter'}),L0=c.groups.filter(g=>g.people!=null);
  fill(body,pick,info,canvas,sel,say('wait','กำลังโหลดแผนที่…'));
  let rows,L;try{[rows,L]=await Promise.all([rpc('prb_frail_map_v310',args(at,community)),import('./prb-map-v294.mjs?v=2.0.311').then(m=>m.mapLibrary().catch(()=>null))]);}catch(e){if(s.open&&mine===ticket)fill(body,say('bad',troubleText(e),draw));return;}
  if(!s.open||mine!==ticket)return;body.querySelector('.prb-state')?.remove();let layer=null;
  // Without keyboard:false the first tap on a pin low on the screen only scrolls the page.
  if(L){map=L.map(canvas,{zoomAnimation:false,preferCanvas:true,keyboard:false}).setView([18.27,99.51],14);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);layer=L.layerGroup().addTo(map);}
  else canvas.replaceWith(el('p',{class:'prb-note warn',text:'โหลดแผนที่ไม่ได้ในขณะนี้ ใช้หน้ารายชื่อทำงานต่อได้'}));
  const show=(h,inside)=>{fill(sel,el('article',{class:'prb-task picked',data:{house:h.id}},el('strong',{text:where(h)}),el('span',{text:`กลุ่มเปราะบาง ${num(inside.length)} คน`}),el('div',{class:'prb-frail-chips'},...ORDER.filter(k=>inside.some(x=>x.includes(k))).map(k=>chip(k,el('b',{text:num(inside.filter(x=>x.includes(k)).length)+' คน'})))),el('div',{class:'prb-row'},survey(h),el('button',{type:'button',class:'prb-btn',text:'เปิดบ้าน',onclick:()=>openHouse(h.id)}),go(h))));sel.scrollIntoView({block:'nearest'});};
  const pins=(fit=false)=>{const shown=rows.map(h=>[h,h.people.filter(x=>x.some(k=>!off.has(k)))]).filter(x=>x[1].length),here=shown.filter(([h])=>h.latitude!=null&&h.longitude!=null),plain=here.length>300;
   info.textContent=`${num(shown.length)} หลัง · อยู่บนแผนที่ ${num(here.length)} · ไม่มีพิกัด ${num(shown.length-here.length)}`;if(!layer)return;layer.clearLayers();
   for(const [h,inside] of here){const k=ORDER.find(k=>!off.has(k)&&inside.some(x=>x.includes(k)));
    // Hundreds of pictures make a phone slow: then plain dots, and pictures when fewer groups are chosen.
    (plain?L.circleMarker([h.latitude,h.longitude],{radius:8,color:'#fff',weight:2,fillColor:'#0b6f60',fillOpacity:1}):L.marker([h.latitude,h.longitude],{keyboard:true,alt:`บ้าน ${h.house_no} กลุ่มเปราะบาง ${inside.length} คน`,icon:L.divIcon({className:'',iconSize:[46,46],iconAnchor:[23,46],html:`<span class="prb-frail-pin">${pic(k).outerHTML}${inside.length>1?`<b>${num(inside.length)}</b>`:''}</span>`})})).on('click',()=>show(h,inside)).addTo(layer);}
   if(fit&&here.length)map.fitBounds(here.map(([h])=>[h.latitude,h.longitude]),{padding:[40,40],maxZoom:17});};
  const filter=()=>{const n=L0.filter(g=>!off.has(g.code)).length,sum=el('summary',{text:`เลือกกลุ่มที่แสดง ${num(n)}/${num(L0.length)}`});
   fill(pick,sum,el('div',{class:'prb-row'},el('button',{type:'button',class:'prb-btn',text:'ทั้งหมด',onclick(){off.clear();filter();pins();}}),el('button',{type:'button',class:'prb-btn',text:'ล้าง',onclick(){off=new Set(L0.map(g=>g.code));filter();pins();}})),
    ...L0.map(g=>el('label',{class:'prb-frail-opt'},el('input',{type:'checkbox',checked:!off.has(g.code),data:{show:g.code},onchange(e){if(e.target.checked)off.delete(g.code);else off.add(g.code);sum.textContent=`เลือกกลุ่มที่แสดง ${num(L0.filter(x=>!off.has(x.code)).length)}/${num(L0.length)}`;fill(sel);pins();}}),pic(g.code),el('span',{text:g.label}),el('b',{text:num(g.houses)+' หลัง'}))));};
  filter();pins(true);
 }
 function paintProgress(){
  const line=(name,done,all,action)=>el('article',{class:'prb-task'},el('strong',{text:name}),el('span',{text:`สำรวจแล้ว ${num(done)} จาก ${num(all)} หลัง${done===all?' · ครบแล้ว':''}`}),el('progress',{max:String(all||1),value:String(done),'aria-label':name}),action);
  fill(body,el('div',{class:'prb-facts'},...[['บ้านที่มีกลุ่มเปราะบาง',c.survey_houses,'หลัง'],['สำรวจแล้วใน 1 ปี',c.survey_done,'หลัง'],['รอเจ้าหน้าที่ตรวจ',c.waiting,'คน'],['ยังไม่มีพิกัด',c.no_pin,'หลัง']].map(([k,v,u])=>el('div',{class:'prb-fact'},el('span',{text:k}),el('strong',{text:num(v)+' '+u})))),
   c.owners.length?el('h3',{text:'แยกตาม อสม.'}):null,c.owners.length?el('p',{class:'prb-note',text:'เรียงตามชื่อ ไม่จัดอันดับ'}):null,...c.owners.map(o=>line(o.name||'บ้านที่ยังไม่มี อสม.',o.done,o.houses)),
   admin&&!community?el('h3',{text:'แยกตามชุมชน'}):null,...(admin&&!community?places||[]:[]).map(o=>line(o.community||'ไม่ระบุชุมชน',o.done,o.houses,o.community?el('button',{type:'button',class:'prb-btn',text:'ดูชุมชนนี้',onclick:()=>{community=o.community;run();}}):null)),
   !c.owners.length&&!admin?line('บ้านที่ฉันดูแล',c.survey_done,c.survey_houses):null,
   el('p',{class:'prb-note',text:`บ้านอื่นที่ไม่มีกลุ่มเปราะบางตามทะเบียน สำรวจได้จากหน้าบ้าน เมื่อพบคนฟอกไต ใช้ออกซิเจน ${c.groups.some(g=>g.code===PREG)?'ติดเตียง หรือตั้งครรภ์':'หรือติดเตียง'}`}));
 }
 function draw(){
  const mine=++ticket;map?.remove();map=null;
  fill(head,admin&&places?.length?el('label',{},'ชุมชน',el('select',{'data-frail-community':true,onchange(e){community=e.target.value;run();}},el('option',{value:'',text:'ทุกชุมชน'}),...places.filter(x=>x.community).map(x=>el('option',{value:x.community,selected:x.community===community,text:x.community})))):null,
   el('div',{class:'prb-card'},el('p',{class:'prb-frail-sum'},el('b',{text:num(c.people)}),' คน ใน ',el('b',{text:num(c.houses)}),' หลัง'),el('small',{text:'คนเดียวอยู่ได้หลายกลุ่ม ยอดรวมนับครั้งเดียว'}),c.source_as_of?el('small',{text:'ข้อมูล JHCIS ณ '+timeText(c.source_as_of)}):null,c.groups.some(g=>g.people==null)?el('small',{text:'กลุ่มที่แสดง “–” ยังไม่มีข้อมูล ไม่ได้แปลว่าไม่มี'}):null),
   el('div',{class:'prb-chips'},...TABS.map(([k,t])=>el('button',{type:'button',class:'prb-btn','aria-pressed':String(tab===k),data:{tab:k},text:t,onclick:()=>{tab=k;draw();}}))));
  if(tab==='list')paintList(mine);else if(tab==='map')paintMap(mine);else paintProgress();
 }
 async function run(){
  const mine=++ticket;if(!c)fill(s.body,say('wait','กำลังนับ…'));
  try{const d=await counts(p,at,community);if(!s.open||mine!==ticket)return;c=d;if(!community)places=d.communities;if(!head.isConnected)fill(s.body,head,body);draw();}
  catch(e){if(s.open&&mine===ticket)fill(s.body,say('bad',troubleText(e),run));}
 }
 run();
}

// ---- one button on the overview page, below the task cards
export const box=el('section',{class:'prb-home prb-frail-home','aria-label':'กลุ่มเปราะบาง',hidden:true});let ticket=0,seen='',drawn='';
export async function refreshBox(p){
 if(!on)return;const mine=++ticket,at=scopeOf(p),id=[p.user_id,at.scope,at.pid].join(':');if(seen!==id){box.hidden=true;fill(box);}
 try{const c=await counts(p,at);if(mine!==ticket)return;const now=[id,c.survey_done,c.survey_houses,c.waiting].join('|');if(now===drawn&&!box.hidden)return;seen=id;drawn=now;box.hidden=false;
  fill(box,el('button',{type:'button',class:'prb-pick prb-frail-door',data:{frail:'open'},onclick:()=>open()},pic('clip','big'),el('span',{},el('b',{text:'สำรวจกลุ่มเปราะบาง'}),el('span',{text:`สำรวจแล้ว ${num(c.survey_done)} จาก ${num(c.survey_houses)} หลัง${c.waiting?` · รอเจ้าหน้าที่ ${num(c.waiting)} คน`:''}`}))));
 }catch{if(mine===ticket&&seen!==id){box.hidden=false;fill(box,say('bad','กลุ่มเปราะบาง: ยังโหลดไม่ได้',()=>refreshBox(p)));}}
}
document.addEventListener('prb:frail-saved',async()=>{const p=await me();if(p&&box.isConnected)refreshBox(p);});

// ---- house page
if(on)document.addEventListener('phc:house-detail-rendered',e=>{
 const {root,data,houseId}=e.detail,list=root.querySelector('.hq31-members');if(!data?.health_access||!data.members?.length||!list||root.querySelector('[data-frail-house]'))return;
 list.before(el('button',{type:'button',class:'prb-pick prb-frail-door',data:{frailHouse:houseId},onclick:()=>openForm(houseId)},pic('clip','big'),el('span',{},el('b',{text:'สำรวจกลุ่มเปราะบางบ้านนี้'}),el('span',{text:'ถามครั้งเดียวครบทุกคนในบ้าน'}))));
});
