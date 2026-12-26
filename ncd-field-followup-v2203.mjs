import {thaiDateField,thaiDateText} from './thai-date-v278.mjs?v=2.0.290';
import {plain,plainDom,simpleRole} from './plain-words-v276.mjs?v=2.0.290';
import {saveField} from './field-queue-v227.mjs?v=2.0.227';
import {getSharedSupabase,getSharedProfile,sharedCall,invalidateShared,bindPortalActivation} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function bpProgress(ms=[]){const days=new Map();for(const m of ms){if(m.kind!=='bp')continue;if(!days.has(m.measured_on))days.set(m.measured_on,new Set());days.get(m.measured_on).add(`${m.period}:${m.sequence}`);}const complete=[...days].filter(([,v])=>['morning:1','morning:2','evening:1','evening:2'].every(k=>v.has(k))).map(([d])=>d).sort();let run=0,best=0,last=null;for(const d of complete){const n=Date.parse(d+'T00:00:00Z');run=last!==null&&n-last===86400000?run+1:1;best=Math.max(best,run);last=n;}return {days:complete.length,consecutive:best,complete:best>=7};}
const PAGE_SIZE=50;
const consecutive=r=>r.measurements?bpProgress(r.measurements).consecutive:Number(r.bp_days_consecutive||0);
const fastingDtxCount=r=>r.measurements?.filter(m=>m.fasting===true).length??Number(r.fasting_dtx_count||0);
const complete=r=>r.kind==='bp'?consecutive(r)>=7:fastingDtxCount(r)>0;
export function caseState(r){
  if(r.kind==='bp'){
    const days=consecutive(r);
    return days>=7?'ภาคสนามครบ · รอเจ้าหน้าที่ตรวจ':`Home BP ครบ ${days}/7 วันต่อเนื่อง`;
  }
  return fastingDtxCount(r)?'เจาะ DTX หลังอดอาหารแล้ว · รอเจ้าหน้าที่พิจารณา FPG':'รอเจาะ DTX ซ้ำในชุมชนหลังอดอาหาร';
}
let client,started=false;
function styles(){if(document.getElementById('ncd-field-style'))return;const s=document.createElement('style');s.id='ncd-field-style';s.textContent=`.nf-wrap{padding:12px;border:1px solid #bcd8cb;border-radius:16px;background:#f6fbf8;margin:12px 0}.nf-wrap button,.nf-dialog button{min-height:46px;padding:8px 12px;border:1px solid #a9c9ba;border-radius:10px;background:#e4f4ec;color:#15513f;font:inherit;cursor:pointer}.nf-row[hidden]{display:none}.nf-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.nf-card{background:white;border:1px solid #d4e4dc;border-left:5px solid #dcad2e;border-radius:12px;padding:12px;margin:10px 0}.nf-card.done{border-left-color:#22866a}.nf-card small{display:block;color:#617d70;margin:5px 0}.nf-overlay{position:fixed;inset:0;z-index:15000;background:#0008;display:grid;place-items:center;padding:12px}.nf-dialog{background:white;padding:18px;border-radius:18px;width:min(500px,100%);box-sizing:border-box;max-height:92vh;overflow:auto}.nf-dialog input:not([type=checkbox]):not([type=radio]),.nf-wrap input{min-height:48px;font:inherit;padding:8px;border:1px solid #b7d0c2;border-radius:10px;box-sizing:border-box;width:100%}.nf-dialog label{display:block;margin:10px 0}.nf-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.nf-dialog small{color:#617d70}.nf-warn{background:#fff3cd;padding:10px;border-radius:10px}.nf-error{color:#a02d2d}.nf-history{font-size:14px;border-top:1px solid #dae5de;padding-top:10px}.nf-actions{position:sticky;bottom:-18px;background:white;padding:10px 0}.nf-actions .nf-entry-buttons{display:grid;grid-template-columns:1fr 1fr;gap:8px}.nf-entry-buttons button{min-height:48px;min-width:0}.nf-dialog .nf-diagnosis-button{background:#ffdc73;color:#4f3500;border-color:#b68018}.nf-primary{background:#08745e!important;color:white!important}`;document.head.append(s);}
async function loadPage(client,kind,search,offset){
  const actor=await getSharedProfile(client);
  if(!actor?.active)throw new Error('AUTH_REQUIRED');
  const args={p_kind:kind,p_search:search,p_offset:offset};
  const key='ncd-field-page:'+JSON.stringify([actor.user_id,kind,search,offset]);
  const {data,error}=await sharedCall(key,()=>client.rpc('ncd_field_worklist_page_v2196',args),120000);
  if(error)throw error;
  return data;
}
function render(root,items){
  root.querySelector('[data-nf-list]').innerHTML=items.map(r=>`<article class="nf-card ${complete(r)?'done':''}"><strong>${esc(r.display_name)} · ${r.kind==='bp'?'Home BP':'DTX ซ้ำ'}</strong><small>บ้าน ${esc(r.house_no)} · ${esc(r.community)} · คัดกรอง ${esc(r.screened_on)}${r.due_on?` · ครบกำหนด ${esc(r.due_on)}`:''}</small><small>ค่าเดิม ${r.kind==='bp'?esc(r.sbp)+'/'+esc(r.dbp):esc(r.glucose_mg_dl)+' mg/dL · '+(r.glucose_type==='fasting'?'อดอาหาร':'ไม่อดอาหาร')}</small><p>${esc(caseState(r))}</p><button data-nf-open="${esc(r.source_screen_id)}:${r.kind}">บันทึก / ดูประวัติ</button></article>`).join('')||'<p>ไม่มีรายการตามตัวกรองนี้</p>';
  plainDom(root);
}
const historyByClient=new WeakMap();
function dailyHistory(client){
  let state=historyByClient.get(client);
  if(!state){
    state={day:'',entries:new Map()};
    historyByClient.set(client,state);
    client.auth?.onAuthStateChange?.((event,session)=>{
      const user=session?.user?.id;
      if(event==='SIGNED_OUT'||(user&&state.user&&state.user!==user)){state.day='';state.entries=new Map();}
      if(user||event==='SIGNED_OUT')state.user=user;
    });
  }
  const day=today();
  if(state.day!==day){state.day=day;state.entries=new Map();}
  return state.entries;
}
async function mount(parent,client){
  if(parent.querySelector('[data-nf-root]'))return;
  const root=document.createElement('section');
  root.className='nf-wrap';
  root.dataset.nfRoot='';
  root.innerHTML=`<h3>ติดตามกลุ่มเสี่ยง</h3><p>รายชื่อ «ยังอยู่ในกำหนด» จาก J-Report (NCDSCREEN บนฐานสำรอง JHCIS): ยังไม่พบผลตรวจติดตามที่เข้าเกณฑ์ และยังไม่พ้นกำหนด</p><div class="nf-row"><button data-nf-filter="all" aria-pressed="true">ทั้งหมด</button><button data-nf-filter="bp" aria-pressed="false">ความดัน (Home BP)</button><button data-nf-filter="dtx" aria-pressed="false">เบาหวาน (DTX ซ้ำหลังอดอาหาร)</button><button data-nf-staff>ส่วนเจ้าหน้าที่/FPG</button><button data-nf-refresh>↻ อัปเดต</button></div><p data-nf-staff-note hidden>คิวเบาหวานใช้ DTX ปลายนิ้วหลังอดอาหารจาก J-Report ตั้งแต่ 126 mg/dL เมื่อชุมชนบันทึกผลซ้ำ เจ้าหน้าที่ตรวจทานและพิจารณาตรวจ FPG ที่หน่วยบริการ · ผลติดตามภาคสนามใช้ประกอบการตรวจยืนยันของเจ้าหน้าที่</p><label>ค้นชื่อ / บ้าน / ชุมชน<input type="search" data-nf-search maxlength="160"></label><p data-nf-count role="status">กำลังอ่านข้อมูล…</p><p data-nf-detail-error role="alert" class="nf-error"></p><div data-nf-list></div><div class="nf-row" data-nf-pages hidden><button data-nf-prev>หน้าก่อน</button><button data-nf-next>หน้าถัดไป</button></div>`;
  if(simpleRole()&&window.__PHC_SHARED_RUNTIME_V2035__.profile.role==='user')root.querySelector('[data-nf-staff]').hidden=true;
  plainDom(root);
  parent.append(root);
  const get=selector=>root.querySelector(selector);
  const count=get('[data-nf-count]'),list=get('[data-nf-list]'),pages=get('[data-nf-pages]');
  const previous=get('[data-nf-prev]'),next=get('[data-nf-next]'),refresh=get('[data-nf-refresh]');
  const detailError=get('[data-nf-detail-error]');
  let filter='all',search='',offset=0,total=0,items=[],version=0,timer,opening=false;

  const draw=()=>{
    render(root,items);
    count.textContent=total?`แสดง ${offset+1}–${offset+items.length} จาก ${total} งาน`:'0 งาน';
    pages.hidden=total<=PAGE_SIZE;
    previous.disabled=offset===0;
    next.disabled=offset+PAGE_SIZE>=total;
  };
  const loading=()=>{
    count.textContent='กำลังอ่านข้อมูล…';
    list.replaceChildren();
    detailError.textContent='';
    pages.hidden=true;
    refresh.disabled=true;
  };
  const read=async token=>{
    try{
      const result=await loadPage(client,filter,search,offset);
      if(token!==version||!root.isConnected)return;
      total=Number(result.total);
      if(offset>0&&offset>=total){
        offset=Math.max(0,Math.floor((total-1)/PAGE_SIZE)*PAGE_SIZE);
        return await read(token);
      }
      items=result.items;
      draw();
    }catch{
      if(token===version&&root.isConnected)count.textContent='อ่านข้อมูลไม่สำเร็จ กรุณากดอัปเดตอีกครั้ง';
    }finally{
      if(token===version)refresh.disabled=false;
    }
  };
  const reload=(delay=0)=>{
    clearTimeout(timer);
    const token=++version;
    loading();
    if(delay)timer=setTimeout(()=>{if(root.isConnected)read(token);},delay);
    else return read(token);
  };
  root.querySelectorAll('[data-nf-filter]').forEach(button=>button.onclick=()=>{
    if(filter===button.dataset.nfFilter)return;
    filter=button.dataset.nfFilter;
    offset=0;
    root.querySelectorAll('[data-nf-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    reload();
  });
  get('[data-nf-search]').oninput=event=>{
    search=event.target.value;
    offset=0;
    reload(300);
  };
  get('[data-nf-staff]').onclick=()=>{
    const note=get('[data-nf-staff-note]');
    note.hidden=!note.hidden;
  };
  refresh.onclick=()=>{invalidateShared('ncd-field-page:');reload();};
  previous.onclick=()=>{offset-=PAGE_SIZE;reload();};
  next.onclick=()=>{offset+=PAGE_SIZE;reload();};
  list.onclick=async event=>{
    const button=event.target.closest('[data-nf-open]');
    const row=items.find(r=>`${r.source_screen_id}:${r.kind}`===button?.dataset.nfOpen);
    if(!row||opening)return;
    const token=version;
    opening=true;
    button.disabled=true;
    detailError.textContent='';
    try{
      const history=dailyHistory(client), key=button.dataset.nfOpen;
      if(!history.has(key)){
        const request=Promise.resolve(client.rpc('ncd_field_case_history_v2196',{
          p_source_screen_id:row.source_screen_id,p_kind:row.kind
        })).then(({data,error})=>{
          if(error)throw error;
          return data;
        }).catch(error=>{history.delete(key);throw error;});
        history.set(key,request);
      }
      const data=await history.get(key);
      if(token!==version||!root.isConnected)return;
      open({...row,measurements:data},client,measurements=>{
        if(measurements===null){history.delete(key);invalidateShared('ncd-field-page:');offset=0;reload();return;}
        invalidateShared('ncd-field-page:');
        if(token!==version||!root.isConnected)return;
        if(dailyHistory(client)===history)history.set(key,Promise.resolve(measurements));
        row.fasting_dtx_count=fastingDtxCount({measurements});
        row.bp_days_consecutive=bpProgress(measurements).consecutive;
        const card=button.closest('.nf-card');
        card.classList.toggle('done',complete(row));
        card.querySelector('p').textContent=plain(caseState(row));
        let receipt=card.querySelector('.field-save-receipt');
        if(!receipt){
          receipt=document.createElement('div');
          receipt.className='field-save-receipt';
          receipt.setAttribute('role','status');
          card.append(receipt);
        }
        receipt.textContent='บันทึกผลติดตามแล้ว';
        button.focus();
      });
    }catch{
      if(token===version&&root.isConnected)detailError.textContent='เปิดประวัติไม่สำเร็จ กรุณาลองใหม่หรือกดอัปเดตรายชื่อ';
    }finally{
      opening=false;
      button.disabled=false;
    }
  };
  return reload();
}
function open(r,client,onSaved){if(!r)return;document.querySelector('.nf-entry-overlay')?.remove();const overlay=document.createElement('div');overlay.className='nf-overlay nf-entry-overlay';const bp=r.kind==='bp';let requestId=crypto.randomUUID(),saving=false,warningKey='';
 overlay.innerHTML=`<section class="nf-dialog" role="dialog" aria-modal="true" aria-label="บันทึกติดตาม NCD"><button type="button" data-nf-close style="float:right">ปิด</button><h3>${esc(r.display_name)} · ${bp?'Home BP':'DTX ซ้ำ'}</h3><p>${esc(caseState(r))}</p><small>ค่าเดิม ${bp?esc(r.sbp)+'/'+esc(r.dbp):esc(r.glucose_mg_dl)+' mg/dL'} · ${esc(r.screened_on)} · ช่องใหม่ไม่เติมผลเดิม</small><form><label>วันที่วัดจริง<input name="day" type="date" value="${today()}" min="${new Date(Date.parse(r.screened_on+'T00:00:00Z')+86400000).toISOString().slice(0,10)}" max="${today()}" required></label>${bp?`<div class="nf-row"><label><input type="radio" name="period" value="morning" required> เช้า</label><label><input type="radio" name="period" value="evening"> เย็น</label></div><p data-nf-slot>เลือกช่วงวัด · ครั้งที่ 1 และ 2 กรอกทีละครั้ง</p><div class="nf-grid"><label>ความดันบน<input name="sbp" type="number" min="70" max="260" required inputmode="numeric"></label><label>ความดันล่าง<input name="dbp" type="number" min="40" max="180" required inputmode="numeric"></label></div><label>ชีพจร ครั้ง/นาที<input name="pulse" type="number" min="20" max="250" required inputmode="numeric"></label>`:`<label>DTX mg/dL<input name="dtx" type="number" min="20" max="700" required inputmode="numeric"></label><div class="nf-row"><label><input type="checkbox" name="fasting" value="yes" required> ยืนยันว่าอดอาหารมากกว่า 8 ชั่วโมง</label></div><small>บันทึกค่า DTX ที่วัดจริงเพื่อให้เจ้าหน้าที่พิจารณา FPG</small>`}<p class="nf-warn" data-nf-warning hidden></p><p class="nf-error" data-nf-error role="alert"></p><div class="nf-actions"><div class="nf-entry-buttons"><button type="submit" class="nf-primary">ตรวจทานผล</button><button type="button" class="nf-diagnosis-button" data-nf-diagnosis-toggle aria-expanded="false" aria-controls="nf-diagnosis-form">แจ้งป่วยแล้ว</button></div></div></form><section data-nf-review hidden><h4>ตรวจทานก่อนยืนยัน</h4><p data-nf-review-values></p><label><input type="checkbox" data-nf-confirm> ตรวจเทียบกับผลที่วัดจริงแล้ว</label><p class="nf-error" data-nf-review-error role="alert"></p><div class="nf-row"><button type="button" data-nf-edit>กลับไปแก้ไข</button><button type="button" class="nf-primary" data-nf-save disabled>ยืนยันและบันทึก</button></div></section><form id="nf-diagnosis-form" data-nf-diagnosis hidden><label>รักษาที่ไหน<input name="site" maxlength="200" required></label><button type="submit">บันทึกว่าป่วยแล้วและปิดงาน</button><p class="nf-error" role="alert"></p></form><details class="nf-history"><summary>ประวัติภาคสนาม (${r.measurements.length} ครั้ง)</summary>${r.measurements.map(m=>`<p>${esc(m.measured_on)} · ${bp?(m.period==='morning'?'เช้า':'เย็น')+' ครั้งที่ '+esc(m.sequence)+' · '+esc(m.sbp)+'/'+esc(m.dbp)+' · ชีพจร '+esc(m.pulse):'DTX '+esc(m.dtx)+' · '+(m.fasting?'งดอาหาร':'ไม่งดอาหาร')}</p>`).join('')||'<p>ยังไม่มีผลติดตาม</p>'}</details></section>`;document.body.append(overlay);
 plainDom(overlay);thaiDateField(overlay.querySelector('input[name=day]'));
 const diagnosis=overlay.querySelector('[data-nf-diagnosis]');
 const diagnosisToggle=overlay.querySelector('[data-nf-diagnosis-toggle]');
 diagnosisToggle.onclick=()=>{
  if(saving)return;
  diagnosis.hidden=!diagnosis.hidden;
  diagnosisToggle.setAttribute('aria-expanded',String(!diagnosis.hidden));
  if(!diagnosis.hidden)diagnosis.elements.site.focus();
 };
 diagnosis.onsubmit=async event=>{
  event.preventDefault();
  if(saving)return;
  const site=diagnosis.elements.site.value.trim();
  const message=diagnosis.querySelector('[role=alert]');
  const submit=diagnosis.querySelector('button');
  if(!site){message.textContent='กรุณากรอกสถานที่รักษา';return;}
  saving=true;submit.disabled=true;
  try{
   const {error}=await client.rpc('close_ncd_external_diagnosis',{p_target_id:r.source_screen_id,p_kind:r.kind,p_treatment_site:site});
   if(error)throw error;
  }catch{
   message.textContent='ปิดงานไม่สำเร็จ กรุณาอัปเดตรายชื่อแล้วลองอีกครั้ง';return;
  }finally{saving=false;submit.disabled=false;}
  overlay.remove();
  onSaved(null);
 };
 const f=overlay.querySelector('form'),error=overlay.querySelector('[data-nf-error]'),warn=overlay.querySelector('[data-nf-warning]'),review=overlay.querySelector('[data-nf-review]'),button=review.querySelector('[data-nf-save]'),verified=review.querySelector('[data-nf-confirm]'),edit=review.querySelector('[data-nf-edit]'),reviewError=review.querySelector('[data-nf-review-error]');
 let payload;overlay.querySelector('[data-nf-close]').onclick=()=>{if(!saving)overlay.remove()};
 const sequence=()=>{const filled=new Set(r.measurements.filter(m=>m.measured_on===f.elements.day.value&&m.period===f.elements.period?.value).map(m=>m.sequence));return !filled.has(1)?1:!filled.has(2)?2:0;};
 f.oninput=()=>{if(!saving)requestId=crypto.randomUUID();warningKey='';warn.hidden=true;if(bp){const slot=sequence();overlay.querySelector('[data-nf-slot]').textContent=slot?'กำลังบันทึกครั้งที่ '+slot+' ของช่วงนี้':'ช่วงนี้ครบ 2 ครั้งแล้ว กรุณาตรวจประวัติ';}};
 f.onsubmit=async e=>{e.preventDefault();if(saving||!f.reportValidity())return;error.textContent='';const n=name=>Number(f.elements[name].value),seq=bp?sequence():null;if(bp&&(n('sbp')<=n('dbp')||!seq)){error.textContent=!seq?'ช่วงนี้บันทึกครบแล้ว':'ความดันบนต้องมากกว่าความดันล่าง';return;}
 const abnormal=bp?(n('sbp')>=180||n('dbp')>=110||n('sbp')<90||n('dbp')<60||n('pulse')<50||n('pulse')>120):(n('dtx')<70||n('dtx')>=126);const signature=JSON.stringify([...new FormData(f)]);if(abnormal&&warningKey!==signature){warn.hidden=false;warn.textContent='ค่าผิดปกติ กรุณาตรวจวัดซ้ำและประสานเจ้าหน้าที่ หากตรวจค่าถูกต้องแล้วให้กดตรวจทานผลอีกครั้ง';warningKey=signature;return;}
 payload={p_source_screen_id:r.source_screen_id,p_kind:r.kind,p_measured_on:f.elements.day.value,p_request_id:requestId,
   ...(bp?{p_sbp:n('sbp'),p_dbp:n('dbp'),p_pulse:n('pulse'),p_period:f.elements.period.value,p_sequence:seq}:{p_dtx:n('dtx'),p_fasting:f.elements.fasting.checked})};
 const details=bp
   ? `${payload.p_period==='morning'?'เช้า':'เย็น'} ครั้งที่ ${seq} · ${payload.p_sbp}/${payload.p_dbp} mmHg · ชีพจร ${payload.p_pulse}`
   : `${payload.p_dtx} mg/dL · ${payload.p_fasting?'งดอาหาร':'ไม่ได้งดอาหาร'}`;
 review.querySelector('[data-nf-review-values]').textContent=`บ้าน ${r.house_no||'—'} · ${thaiDateText(payload.p_measured_on)} · ${details}`;
 f.hidden=true;
 review.hidden=false;
 verified.checked=false;
 button.disabled=true;
 reviewError.textContent='';
 verified.focus();
 };
 edit.onclick=()=>{review.hidden=true;f.hidden=false;f.elements.day.focus();};
 verified.onchange=()=>{button.disabled=!verified.checked;};
 button.onclick=async()=>{
 if(saving||!verified.checked||!payload)return;
 saving=true;
 button.disabled=true;
 button.textContent='กำลังบันทึก…';
 verified.disabled=true;
 edit.disabled=true;
 reviewError.textContent='';
 try{
   const result=await saveField(client,'save_ncd_field_result_v2203',payload);
   if(result.error)throw result.error;
   const measurement={
     kind:payload.p_kind,measured_on:payload.p_measured_on,period:payload.p_period,
     sequence:payload.p_sequence,sbp:payload.p_sbp,dbp:payload.p_dbp,pulse:payload.p_pulse,
     dtx:payload.p_dtx,fasting:payload.p_fasting
   };
   overlay.remove();
   onSaved([...r.measurements,measurement]);
 }catch(err){
   reviewError.textContent=err.queued?err.message:String(err.code)==='23505'?'มีผลวัน/ช่วงนี้แล้ว กรุณาปิดแล้วเปิดรายการนี้ใหม่':String(err.message||'').includes('DATE_INVALID')?'ผลติดตามต้องเป็นวันถัดจากคัดกรอง และไม่เกินวันนี้':'บันทึกไม่สำเร็จ ข้อมูลที่กรอกยังอยู่ กดอีกครั้งเพื่อทดลองใหม่';
 }finally{
   saving=false;
   verified.disabled=false;
   edit.disabled=false;
   button.disabled=!verified.checked;
   button.textContent='ยืนยันและบันทึก';
 }};

}
async function openRiskFollowup(trigger){
  const viewer=await getSharedProfile(client);
  if(!viewer?.active||document.querySelector('.nf-list-overlay'))return;
  const modal=document.createElement('div');
  modal.className='nf-overlay nf-list-overlay';
  modal.innerHTML='<section class="nf-dialog" role="dialog" aria-modal="true" aria-label="ติดตามกลุ่มเสี่ยง"><button type="button" data-nf-list-close>ปิด / กลับ</button><div data-nf-container></div></section>';
  document.body.append(modal);
  const closeButton=modal.querySelector('[data-nf-list-close]');
  const close=()=>{modal.remove();trigger?.focus();};
  closeButton.onclick=close;
  modal.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.stopPropagation();close();}
  });
  closeButton.focus();
  await mount(modal.querySelector('[data-nf-container]'),client);
}

export async function initNcdFieldFollowup2203(url,key){
  if(started)return;
  started=true;
  client=await getSharedSupabase(url,key);
  styles();
  const healthButton=document.querySelector('#health-view-risk-followup');
  if(healthButton)healthButton.onclick=()=>openRiskFollowup(healthButton);
  const activate=()=>{
    const stats=document.querySelector('#stats');
    if(!stats||stats.querySelector('[data-nf-launch]'))return;
    const button=document.createElement('button');
    button.dataset.nfLaunch='';
    button.className='nf-primary';
    button.textContent='ติดตามกลุ่มเสี่ยง';
    button.onclick=()=>openRiskFollowup(button);
    stats.prepend(button);
  };
  bindPortalActivation('overview',activate);
  let pending=false;
  new MutationObserver(()=>{
    if(pending)return;
    pending=true;
    queueMicrotask(()=>{pending=false;activate();});
  }).observe(document.body,{childList:true,subtree:true});
  client.auth?.onAuthStateChange?.(event=>{
    if(event==='SIGNED_OUT'){
      invalidateShared('ncd-field-page:');
      document.querySelectorAll('.nf-overlay').forEach(node=>node.remove());
    }
  });
}

export async function mountNcdFollowupList(parent,supabaseClient){styles();return mount(parent,supabaseClient);}
