// Fall-risk re-assessment for elderly follow-ups. The server decides which communities have it;
// everywhere else the list is empty and nothing is shown.
import { invalidateShared } from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const day=v=>v?new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeZone:'Asia/Bangkok'}).format(new Date(v)):'';
export const LIMIT=12;
export const isRisk=a=>Boolean(a.unable||a.fall_6m||Number(a.tug_seconds)>=LIMIT);
export const groupOf=r=>!r.last_status?'todo':r.last_status==='normal'?'confirm':'risk';
export function answerText(a){if(!a||(a.unable==null&&a.fall_6m==null))return 'ไม่มีรายละเอียด';return [a.unable?'ลุกเดินทดสอบไม่ได้':a.tug_seconds?`เดิน ${Number(a.tug_seconds)} วินาที`:'',a.fall_6m?'เคยหกล้มใน 6 เดือน':'ไม่หกล้มใน 6 เดือน'].filter(Boolean).join(' · ');}
// Hand timing varies, so less than a second is not called slower.
export function slowerBy(first,last){if(!first||!last||first.unable||last.unable||!first.tug_seconds||!last.tug_seconds)return 0;const d=Math.round((last.tug_seconds-first.tug_seconds)*10)/10;return d>=1?d:0;}
const slowerHtml=(first,last)=>{const d=slowerBy(first,last);return d?`<br><strong class="slower">⚠ ช้ากว่าครั้งแรก ${d} วินาที</strong>`:'';};
export function sixMonthsAgo(now=new Date()){const d=new Date(now),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()-6);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return d;}
// An earlier "fell" that may still be inside the last six months.
export const earlierFall=(row,since=sixMonthsAgo())=>[[row.last,row.last_at],[row.first,row.first_at]].find(([a,at])=>a?.fall_6m&&new Date(at)>=since)?.[1]||null;
const errors={REASSESS_TOO_SOON:'วันนี้ประเมินแล้ว ประเมินซ้ำได้ตั้งแต่วันถัดไป',FOLLOWUP_NOT_OPEN:'งานนี้ปิดไปแล้ว ไม่ต้องประเมินซ้ำ',FOLLOWUP_OUT_OF_SCOPE:'คนนี้ไม่อยู่ในบ้านที่คุณดูแลแล้ว'};
function style(){if(document.getElementById('fr285-style'))return;const s=document.createElement('style');s.id='fr285-style';s.textContent=`.fr285-entry{display:flex;width:100%;align-items:center;gap:12px;text-align:left;margin:12px 0;min-height:64px}.fc2213 .fr285-entry,.fc2213 .fr285-main{background:#b5470b;border-color:#b5470b;color:#fff;font-weight:700}.fr285-entry b{margin-left:auto;font-size:1.3em;white-space:nowrap}.fr285 .chips{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.fc2213 .fr285-main{width:100%;min-height:54px;font-size:1.05em}.fr285 .pair{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:8px 0 16px}.fr285 .pair button{min-height:56px;font-size:1.05em}.fr285 fieldset{border:0;padding:0;margin:0}.fr285 legend{font-weight:700;line-height:1.6}.fr285 .clock{font-size:2em;font-weight:700;text-align:center;margin:10px 0}.fr285 .safe{background:#fff4d6;border:1px solid #e0b64a;border-radius:12px;padding:12px;color:#4d3800}.fr285 .res{border-left:6px solid #126f60}.fr285 .res.risk{border-left-color:#b5470b}.fc2213 .fr285 input[type=checkbox]{width:28px;height:28px;flex:none;margin:0}.fr285 label.pick{display:flex;gap:12px;align-items:center}.fr285 button:disabled{opacity:.55}.fr285 .slower{color:#a12820}.fr285 [hidden]{display:none}.fc2213.fr285-on nav,.fc2213.fr285-on [data-alert-scope]{display:none}`;document.head.append(s);}
export async function loadReassess(client,scope){const r=await client.rpc('followup_reassess_list_v285',{p_scope:scope.scope||'self',p_owner_pid:scope.ownerPid||null});if(r.error)throw r.error;return Array.isArray(r.data)?r.data:[];}
// While re-assessing, the tabs above are hidden: one stray tap there would drop the answers.
const focusOn=main=>main.closest('.fc2213')?.classList.add('fr285-on');
export const leaveReassess=root=>{root.classList.remove('fr285-on');root.reassessDirty=null;};
export const mayLeave=root=>!root.reassessDirty?.()||window.confirm('ยังไม่ได้บันทึก ถ้าออกตอนนี้คำตอบจะหาย ต้องการออกหรือไม่');
// ownWork: the person is looking at the houses they visit, so show what is left to do.
export function entryHtml(rows,role,ownWork=role==='user'){
 if(!rows?.length)return'';style();const count=k=>rows.filter(r=>groupOf(r)===k).length,todo=count('todo'),confirm=count('confirm');
 const review=!ownWork;
 return `<button type="button" class="fr285-entry" data-reassess-list><span>${review?'ผลประเมินซ้ำเรื่องหกล้ม':'ประเมินซ้ำเรื่องหกล้ม'}<br><small>${review?`ยังไม่ประเมินซ้ำ ${todo} คน`:todo?'กลับไปดูว่าดีขึ้นหรือยัง':'ประเมินครบแล้ว'}</small></span><b>${review?`รอยืนยัน ${confirm}`:`เหลือ ${todo} คน`}</b></button>`;
}
// A row shown in the list or on a person's card.
export const canAssess=(r,role)=>['user','staff'].includes(role)&&r.ready;
export function openReassessList(main,{client,rows,role,back,changed,tab}){
 style();const review=role!=='user';let query='',current=tab||(review&&rows.some(r=>groupOf(r)==='confirm')?'confirm':'todo');
 const tabs=[['todo','ยังไม่ประเมินซ้ำ'],['risk','ยังเสี่ยง'],['confirm',review?'รอยืนยันปิด':'ดีขึ้นแล้ว']];
 const draw=(message='')=>{
  focusOn(main);
  const list=rows.filter(r=>groupOf(r)===current),mine=list.filter(r=>r.last_mine).length,pick=review&&current==='confirm';
  main.innerHTML=`<div class="fr285"><button type="button" data-back>กลับรายชื่อ</button><h2>ประเมินซ้ำเรื่องหกล้ม</h2><div class="chips">${tabs.map(([k,l])=>`<button type="button" data-group="${k}" aria-pressed="${k===current}">${l} ${rows.filter(r=>groupOf(r)===k).length}</button>`).join('')}</div>${pick&&mine?'<p>คนที่คุณประเมินซ้ำเอง ต้องให้เจ้าหน้าที่คนอื่นยืนยัน</p>':''}${list.length>7||query?`<input data-find type="search" aria-label="ค้นชื่อหรือบ้านเลขที่" placeholder="ค้นชื่อ / บ้านเลขที่" value="${E(query)}">`:''}<p role="status">${E(message)}</p><div data-people></div>${pick&&list.length>mine?'<button type="button" class="fr285-main" data-confirm disabled>เลือกคนที่จะปิดงาน</button>':''}</div>`;
  const host=main.querySelector('[data-people]');
  host.innerHTML=list.map(r=>`<article class="res${current==='risk'?' risk':''}">${pick&&!r.last_mine?`<label class="pick"><input type="checkbox" value="${E(r.id)}"><strong>${E(r.name)}</strong></label>`:`<h3>${E(r.name)}</h3>`}<p>บ้าน ${E(r.house)}${role==='admin'?` · ${E(r.community)}`:''}</p><p>ครั้งแรก ${E(day(r.first_at))}: ${E(answerText(r.first))}</p>${r.last_status?`<p>ประเมินซ้ำ ${E(day(r.last_at))}: <strong>${E(answerText(r.last))}</strong>${slowerHtml(r.first,r.last)}${r.last_note?`<br>หมายเหตุ: ${E(r.last_note)}`:''}</p>`:''}${!review&&current==='confirm'?'<p>รอเจ้าหน้าที่ยืนยัน ไม่ต้องทำอะไรเพิ่ม</p>':canAssess(r,role)&&current!=='confirm'?`<button type="button" class="${current==='todo'?'fr285-main':''}" data-assess="${E(r.id)}">${r.times?'ประเมินอีกครั้ง':'ประเมินซ้ำ'}</button>`:!r.ready&&current!=='confirm'?`<p>ประเมินซ้ำได้ตั้งแต่ ${E(day(r.ready_on))}</p>`:''}</article>`).join('')||'<p>ไม่มีรายชื่อในกลุ่มนี้</p>';
  const find=main.querySelector('[data-find]'),status=main.querySelector('[role=status]');
  // A ticked person always stays in view, so nobody is closed while hidden by the search.
  const filter=()=>{const q=query.trim().toLowerCase();let shown=0;[...host.querySelectorAll('article')].forEach((a,i)=>{const r=list[i],match=`${r.name} ${r.house}`.toLowerCase().includes(q);a.hidden=!match&&!a.querySelector('input:checked');if(match)shown++;});if(q)status.textContent=shown?`พบ ${shown} คน`:'ไม่พบชื่อหรือบ้านเลขที่นี้';};
  if(find){find.oninput=()=>{query=find.value;status.textContent='';filter();};if(query)filter();}
  main.querySelector('[data-back]').onclick=back;
  main.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>{current=b.dataset.group;query='';draw();});
  main.querySelectorAll('[data-assess]').forEach(b=>b.onclick=()=>{const row=rows.find(r=>r.id===b.dataset.assess),dialog=main.closest('.fc2213'),position=dialog?.scrollTop||0;openReassessForm(main,{client,row,back:()=>{draw();if(dialog)dialog.scrollTop=position;},changed});if(dialog)dialog.scrollTop=0;});
  const confirm=main.querySelector('[data-confirm]');if(!confirm)return;
  const picked=()=>[...host.querySelectorAll('input:checked')].map(i=>i.value);let armed=false;
  const label=()=>{const n=picked().length;armed=false;confirm.disabled=!n||n>50;confirm.textContent=n>50?'เลือกได้ครั้งละไม่เกิน 50 คน':n?`ปิดงานที่เลือก ${n} คน`:'เลือกคนที่จะปิดงาน';};
  host.onchange=label;
  confirm.onclick=async()=>{const ids=picked();if(!ids.length)return;if(!armed){armed=true;confirm.textContent=`กดอีกครั้งเพื่อยืนยันปิด ${ids.length} คน`;return;}
   confirm.disabled=true;host.querySelectorAll('input').forEach(i=>i.disabled=true);try{const r=await client.rpc('confirm_followup_reassess_v285',{p_ids:ids});if(r.error)throw r.error;const closed=r.data?.closed||[];rows=rows.filter(x=>!closed.includes(x.id));invalidateShared('report-snapshot:');changed({closed});if(main.contains(confirm))draw(closed.length===ids.length?`ปิดงานแล้ว ${closed.length} คน`:`ปิดงานแล้ว ${closed.length} จาก ${ids.length} คน ที่เหลือข้อมูลเปลี่ยนไป กรุณาเปิดหน้านี้ใหม่`);}
   catch{if(!main.contains(confirm))return;host.querySelectorAll('input').forEach(i=>i.disabled=false);label();main.querySelector('[role=status]').textContent='ปิดงานไม่สำเร็จ กรุณาลองใหม่';}};
 };
 draw();
}
export function openReassessForm(main,{client,row,back,changed}){
 style();const fellAt=earlierFall(row);let able=null,fall=null,sure=!fellAt,start=0,timer=null,saving=false;
 main.innerHTML=`<div class="fr285"><button type="button" data-back>กลับ</button><h2>${E(row.name)}</h2><p>บ้าน ${E(row.house)}<br>ครั้งแรก ${E(day(row.first_at))}: ${E(answerText(row.first))}</p><form novalidate>
<fieldset><legend>1. วันนี้ลุกเดินทดสอบได้ไหม</legend><p class="safe">ยืนข้างผู้สูงอายุตลอด ใช้ไม้เท้าที่ใช้ประจำได้ ถ้าเวียนหัว เจ็บ หรือเดินไม่มั่นคง ให้เลือก “ทำไม่ได้” ไม่ต้องฝืนทดสอบ</p><div class="pair"><button type="button" data-able="yes" aria-pressed="false">ทำได้</button><button type="button" data-able="no" aria-pressed="false">ทำไม่ได้</button></div></fieldset>
<fieldset data-walk hidden><legend>ลุกจากเก้าอี้ เดิน 3 เมตร หมุนตัว เดินกลับ แล้วนั่งลง</legend><div class="clock" data-clock>0.0 วินาที</div><button type="button" class="fr285-main" data-timer>▶ เริ่มจับเวลา</button><p><label>หรือพิมพ์เวลา (วินาที)<input data-seconds type="number" inputmode="decimal" min="0.1" max="300" step="0.1"></label></p></fieldset>
<fieldset><legend>2. หกล้มใน 6 เดือนที่ผ่านมาไหม</legend><div class="pair"><button type="button" data-fall="yes" aria-pressed="false">เคยหกล้ม</button><button type="button" data-fall="no" aria-pressed="false">ไม่หกล้ม</button></div>${fellAt?`<div class="safe" data-check hidden><p>เมื่อ ${E(day(fellAt))} ตอบว่า <strong>เคยหกล้ม</strong><br>ช่วยถามอีกครั้ง: ตั้งแต่ ${E(day(sixMonthsAgo()))} ถึงวันนี้ ไม่หกล้มเลยใช่ไหม</p><div class="pair"><button type="button" data-sure="yes" aria-pressed="false">ใช่ ไม่หกล้มเลย</button><button type="button" data-sure="no" aria-pressed="false">เคยหกล้ม</button></div></div>`:''}</fieldset>
<p><label>หมายเหตุ (ไม่บังคับ)<input data-note maxlength="500"></label></p><p role="alert" class="fc-error"></p><button class="fr285-main" data-save>บันทึกผลประเมินซ้ำ</button></form></div>`;
 const dialog=main.closest('.fc2213');focusOn(main);
 const $=s=>main.querySelector(s),input=$('[data-seconds]'),clock=$('[data-clock]'),button=$('[data-timer]'),alert=$('[role=alert]');
 if(dialog)dialog.reassessDirty=()=>!saving&&$('[data-save]')!==null&&(able!==null||fall!==null||Boolean(input.value||$('[data-note]').value.trim()));
 const stop=()=>{clearInterval(timer);timer=null;};
 const elapsed=()=>Math.max(.1,(performance.now()-start)/1000);
 const press=(attr,value)=>main.querySelectorAll(`[${attr}]`).forEach(b=>b.setAttribute('aria-pressed',String(b.getAttribute(attr)===value)));
 $('[data-back]').onclick=()=>{if(dialog&&!mayLeave(dialog))return;stop();if(dialog)dialog.reassessDirty=null;back();};
 main.querySelectorAll('[data-able]').forEach(b=>b.onclick=()=>{able=b.dataset.able==='yes';press('data-able',b.dataset.able);$('[data-walk]').hidden=!able;if(!able&&timer){stop();button.textContent='▶ เริ่มจับเวลา';}});
 main.querySelectorAll('[data-fall]').forEach(b=>b.onclick=()=>{fall=b.dataset.fall==='yes';press('data-fall',b.dataset.fall);const check=$('[data-check]');if(check){check.hidden=fall;sure=false;press('data-sure','');}});
 main.querySelectorAll('[data-sure]').forEach(b=>b.onclick=()=>{if(b.dataset.sure==='no')return $('[data-fall=yes]').click();sure=true;press('data-sure','yes');alert.textContent='';});
 button.onclick=()=>{if(!timer){start=performance.now();input.value='';button.textContent='■ หยุดจับเวลา';timer=setInterval(()=>{if(!button.isConnected)return stop();clock.textContent=`${elapsed().toFixed(1)} วินาที`;},100);}else{const sec=elapsed();stop();
   // Floor, so a walk of 12 seconds or more is never shown below the limit and 11.99 is not pushed over it.
   input.value=(Math.floor(sec*10)/10||.1).toFixed(1);clock.textContent=`${input.value} วินาที`;button.textContent='▶ จับเวลาใหม่';}};
 input.oninput=()=>{clock.textContent=`${Number(input.value||0).toFixed(1)} วินาที`;};
 $('form').onsubmit=async event=>{
  event.preventDefault();if(saving)return;alert.textContent='';const seconds=Number(input.value);
  if(able===null)return alert.textContent='กรุณาตอบข้อ 1';
  if(able&&timer)return alert.textContent='กรุณากดหยุดจับเวลาก่อน';
  if(able&&!(seconds>0&&seconds<=300))return alert.textContent='กรุณาจับเวลา หรือพิมพ์เวลา 0.1–300 วินาที';
  if(fall===null)return alert.textContent='กรุณาตอบข้อ 2';
  if(!fall&&!sure){$('[data-check]').scrollIntoView({block:'center'});return alert.textContent='กรุณาถามยืนยันเรื่องหกล้มในกรอบสีเหลืองก่อนบันทึก';}
  const answers={unable:!able,fall_6m:fall,...(able?{tug_seconds:seconds}:{})},note=$('[data-note]').value.trim(),save=$('[data-save]');
  saving=true;save.disabled=true;save.textContent='กำลังบันทึก…';
  try{const r=await client.rpc('save_followup_reassess_v285',{p_followup_id:row.id,p_answers:answers,p_note:note});if(r.error)throw r.error;
   const risk=r.data?.status!=='normal',now=new Date().toISOString();
   Object.assign(row,{times:(row.times||0)+1,last_status:risk?'observation':'normal',last:answers,last_note:note,last_at:now,last_mine:true,ready:false,ready_on:new Date(Date.now()+86400000).toISOString()});changed({});
   if(!save.isConnected)return;
   main.innerHTML=`<div class="fr285"><article class="res${risk?' risk':''}"><h2>${risk?'ยังมีความเสี่ยงหกล้ม':'ดีขึ้น ไม่พบความเสี่ยงหกล้ม'}</h2><p><strong>${E(row.name)}</strong></p><p>ครั้งแรก: ${E(answerText(row.first))}<br>วันนี้: <strong>${E(answerText(answers))}</strong>${slowerHtml(row.first,answers)}</p><p>${risk?'บันทึกแล้ว เจ้าหน้าที่จะเห็นว่ายังเสี่ยงหลังประเมินซ้ำ ช่วยเก็บของที่ขวางทางเดิน เช็ดพื้นให้แห้ง และให้มีคนอยู่ใกล้เวลาเดิน':'บันทึกแล้ว รอเจ้าหน้าที่ยืนยันปิดงาน'}</p>${risk&&fall?'<p>ถ้าหกล้มแล้วเจ็บมาก ศีรษะกระแทก หรือซึมลง ให้รีบแจ้งเจ้าหน้าที่หรือโทร 1669</p>':''}</article><button type="button" class="fr285-main" data-next>กลับรายชื่อ</button></div>`;
   main.querySelector('[data-next]').onclick=back;main.querySelector('[data-next]').focus();
  }catch(error){if(!save.isConnected)return;saving=false;save.disabled=false;save.textContent='บันทึกผลประเมินซ้ำ';alert.textContent=errors[Object.keys(errors).find(k=>String(error?.message).includes(k))]||'บันทึกไม่สำเร็จ คำตอบยังอยู่ กรุณาลองใหม่';}
 };
}
