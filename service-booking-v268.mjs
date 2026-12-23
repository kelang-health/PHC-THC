// Service queue booking. One integer is read per sign-in to decide whether the button is drawn;
// everything else loads only after it is pressed. All rules are enforced by the database.
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './config.js?v=2.0.270';
import {getSharedSupabase} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
const names={pending:'รอเจ้าหน้าที่ยืนยันสิทธิ',booked:'จองแล้ว',confirmed:'ยืนยันแล้ว',attended:'มารับบริการแล้ว',no_show:'ไม่มา',cancelled:'ยกเลิกแล้ว',rejected:'ไม่ผ่านการยืนยัน'};
const levels=['ซ่อน','ดูอย่างเดียว','จองได้','จัดการได้'];
const active=['pending','booked','confirmed'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v||0).toLocaleString('en');
const day=v=>new Date(v+'T00:00:00+07:00').toLocaleDateString('th-TH',{weekday:'short',day:'numeric',month:'short',year:'2-digit',timeZone:'Asia/Bangkok'});
const house=p=>[p.house_no&&'บ้าน '+p.house_no,p.moo&&'หมู่ '+p.moo,p.community].filter(Boolean).join(' · ');
const css=`#svc-entry{width:100%;min-height:60px;margin:12px 0 0;padding:10px 16px;display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px solid #a8d8cb;border-radius:16px;background:#fff;color:#0d4f43;font:inherit;font-size:1.08rem;font-weight:700;text-align:left;cursor:pointer}
#svc-dialog{width:min(760px,100%);max-width:100%;height:100dvh;max-height:100dvh;margin:0 auto;padding:0;border:0;background:#f3faf7;color:#123e37;font-size:1.02rem}
#svc-dialog::backdrop{background:#081f22b5}#svc-dialog[open]{display:flex;flex-direction:column}
#svc-dialog header{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 14px;background:#095949;color:#fff;font-size:1.15rem}
#svc-dialog button,#svc-dialog input,#svc-dialog select{font:inherit;min-height:48px;border-radius:12px;padding:8px 14px;border:1px solid #9fcfc1;background:#fff;color:#105545;max-width:100%}
#svc-dialog input,#svc-dialog select{width:100%;box-sizing:border-box;color:#123e37}
#svc-dialog button{font-weight:700;cursor:pointer}#svc-dialog button:disabled{opacity:.55;cursor:default}#svc-dialog button.main{background:#0b6f60;color:#fff;border-color:#0b6f60}
#svc-dialog button.danger{color:#8b2a20;border-color:#e3b5ae}#svc-dialog :focus-visible{outline:3px solid #e0a100;outline-offset:2px}
#svc-dialog nav{display:flex;gap:6px;padding:10px 14px 0}#svc-dialog nav button{flex:1 1 0;padding:6px 4px}#svc-dialog nav button[aria-pressed=true]{background:#0b6f60;color:#fff}
#svc-dialog .body{flex:1;overflow:auto;padding:12px 14px 28px;display:grid;gap:10px;align-content:start}#svc-dialog p{margin:0;line-height:1.55}
#svc-dialog article,#svc-dialog form{background:#fff;border:1px solid #bddbd4;border-radius:16px;padding:12px 14px;display:grid;gap:6px;min-width:0}
#svc-dialog article strong{font-size:1.1rem}#svc-dialog label{display:grid;gap:4px;font-weight:700}#svc-dialog .row{display:flex;flex-wrap:wrap;gap:8px}#svc-dialog .row button{flex:1 1 130px}
#svc-dialog .say{padding:10px 12px;border-radius:12px;background:#e2f3ec}#svc-dialog .say.bad{background:#fde6e2;color:#7c241a}#svc-dialog .say:empty{display:none}
#svc-dialog .tag{justify-self:start;padding:3px 10px;border-radius:99px;background:#e2f3ec;font-weight:700}#svc-dialog .tag.pending{background:#fff0c9;color:#6e4e00}#svc-dialog .tag.cancelled,#svc-dialog .tag.rejected,#svc-dialog .tag.no_show{background:#eee;color:#555}
#svc-dialog .rule{display:grid;grid-template-columns:minmax(0,1fr) 170px;gap:8px;align-items:center;border-top:1px solid #dcebe6;padding-top:8px}#svc-dialog small{color:#466761}
#svc-dialog button.pick{display:flex;gap:10px;align-items:center;text-align:left;min-height:64px;font-weight:400;border-width:2px}#svc-dialog button.pick::before{content:'';flex:none;width:26px;height:26px;border:2px solid #0b6f60;border-radius:7px;line-height:24px;text-align:center;color:#fff}
#svc-dialog button.pick[aria-pressed=true]{background:#e2f3ec;border-color:#0b6f60}#svc-dialog button.pick[aria-pressed=true]::before{content:'✓';background:#0b6f60}
@media(max-width:480px){#svc-dialog .rule{grid-template-columns:1fr}}`;

const client=await getSharedSupabase(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const host=document.getElementById('service-booking');
let owner=null,seq=0;
async function rpc(name,args){
 const {data,error}=await client.rpc('svc_booking_'+name+(/^(find|book)$/.test(name)?'_v270':'_v268'),args);
 if(error)throw Error(/^(22023|42501)$/.test(error.code||'')?error.message:'ทำรายการไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง');
 return data;
}
function wipe(){owner=null;seq++;host.replaceChildren();document.getElementById('svc-dialog')?.close();}
async function sync(session){
 const id=session?.user?.id;if(!id||id===owner)return;
 wipe();owner=id;const mine=seq;
 let level=0;try{level=await rpc('level');}catch{if(mine===seq)owner=null;return;}
 if(mine!==seq||!(level>0))return;
 if(!document.getElementById('svc-style')){const s=document.createElement('style');s.id='svc-style';s.textContent=css;document.head.append(s);}
 const b=document.createElement('button');b.type='button';b.id='svc-entry';b.innerHTML='<span>จองคิวบริการ<br><small>ตรวจคัดกรองและวัคซีน</small></span><span aria-hidden="true">›</span>';
 b.onclick=()=>open(b);host.append(b);
}

async function open(opener){
 if(document.getElementById('svc-dialog'))return;
 const d=document.createElement('dialog');d.id='svc-dialog';d.setAttribute('aria-labelledby','svc-title');
 d.innerHTML='<header><strong id="svc-title">จองคิวบริการ</strong><button type="button" data-close>ปิด ×</button></header><nav aria-label="ส่วนของหน้า"></nav><div class="body"></div>';
 const nav=d.querySelector('nav'),body=d.querySelector('.body');
 d.querySelector('[data-close]').onclick=()=>d.close();d.onclose=()=>{d.remove();if(opener.isConnected)opener.focus();};
 document.body.append(d);d.showModal();
 let home={},view='search',ticket=0;
 const note=(text,bad)=>{let e=body.querySelector('.say');if(!e){e=document.createElement('p');e.setAttribute('role','status');body.prepend(e);}e.className='say'+(bad?' bad':'');e.textContent=text;e.scrollIntoView({block:'nearest'});};
 // Runs one action with its button locked; a stale answer after leaving the page is dropped.
 const act=(button,fn)=>async event=>{event?.preventDefault?.();button.disabled=true;try{await fn();}catch(e){if(d.open)note(e.message,true);}finally{button.disabled=false;}};
 const show=async fn=>{const mine=++ticket;body.innerHTML='<p role="status">กำลังโหลด…</p>';body.scrollTop=0;try{await fn(()=>d.open&&mine===ticket);}catch(e){if(d.open&&mine===ticket){body.replaceChildren();note(e.message,true);}}};
 const tabs=()=>{
  nav.replaceChildren(...[['search','จองคิว'],['list',home.level===3?'ตรวจรายการจอง':'รายการที่จอง'],...(home.role==='admin'?[['access','สิทธิการใช้งาน']]:[])].map(([key,text])=>{
   const b=document.createElement('button');b.type='button';b.textContent=text;b.setAttribute('aria-pressed',view===key);b.onclick=()=>{view=key;tabs();show({search,list,access}[key]);};return b;}));
 };
 const roundText=r=>`${esc(day(r.service_date))} · ${esc(r.start_time)}–${esc(r.end_time)} น.<br>${esc(r.place)}`;
 const live=s=>[...active,'attended','no_show'].includes(s);

 // Search a person, then phone, then only the services that person may book.
 async function search(alive){
  home=await rpc('find',{p_query:null});if(!alive())return;tabs();
  if(!home.rounds.length){body.replaceChildren();note('ยังไม่มีบริการที่เปิดให้จองในพื้นที่ของท่าน');return;}
  const offered=[...new Set(home.rounds.map(r=>r.service_name))];
  body.innerHTML=`<p>เปิดจองอยู่: <b>${offered.map(esc).join(' · ')}</b></p><form><label>ค้นชื่อ หรือบ้านเลขที่<input name="q" type="search" maxlength="70" autocomplete="off"></label><button class="main">ค้นหา</button><small>ไม่พิมพ์อะไรแล้วกดค้นหา จะแสดงทุกคนที่จองได้</small></form><p data-count role="status"></p><div data-people style="display:grid;gap:10px"></div>`;
  const form=body.querySelector('form'),box=body.querySelector('[data-people]'),count=body.querySelector('[data-count]');
  let rounds=new Map();
  const card=p=>{
   const a=document.createElement('article'),names2=[...new Set(p.services.filter(s=>!s.status).map(s=>rounds.get(s.round).service_name))];
   const done=new Map(p.services.filter(s=>live(s.status)).map(s=>[rounds.get(s.round).service_name,s.status]));
   const left=p.services.filter(s=>!s.status),room=left.some(s=>rounds.get(s.round).free>0);
   a.innerHTML=`<strong>${esc(p.name)}</strong><span>อายุ ${esc(p.age)} ปี · ${esc(house(p))}</span>`+[...done].map(([n,s])=>`<span class="tag ${esc(s)}">${esc(n)}: ${esc(names[s])}</span>`).join('')+(home.level<2?names2.map(n=>`<span class="tag">จองได้: ${esc(n)}</span>`).join(''):left.length&&!room?'<span class="tag cancelled">คิวเต็มแล้ว</span>':'');
   if(home.level>=2&&room){const b=document.createElement('button');b.type='button';b.className='main';b.textContent=done.size?'จองบริการอื่นเพิ่ม':'จอง';b.onclick=()=>a.replaceWith(bookForm(p,a));a.append(b);}
   return a;
  };
  form.onsubmit=act(form.querySelector('button'),async()=>{
   const data=await rpc('find',{p_query:form.elements.q.value});if(!alive())return;
   rounds=new Map(data.rounds.map(r=>[r.id,r]));body.querySelector('.say')?.remove();
   count.textContent=data.matched?`พบ ${num(data.matched)} คน`+(data.matched>data.items.length?` · แสดง ${data.items.length} คนแรก พิมพ์ชื่อเพื่อค้นให้แคบลง`:''):'ไม่พบผู้ที่จองได้ตามที่ค้น ตรวจตัวสะกด หรือสอบถามเจ้าหน้าที่';
   box.replaceChildren(...data.items.map(card));
  });
  const bookForm=(p,old)=>{
   const f=document.createElement('form'),manage=home.level===3,picked=new Set();
   const phoneOk=v=>/^0\d{8,9}$/.test(v.replace(/\D/g,''));
   const step1=()=>{
    const kept=f.dataset.phone||'';
    f.innerHTML=`<strong>จองให้ ${esc(p.name)}</strong><label>1. เบอร์โทรของผู้รับบริการหรือคนในบ้าน<input name="phone" type="tel" inputmode="tel" maxlength="14" required autocomplete="off" placeholder="0812345678"></label><small>1 เบอร์ใช้ได้ไม่เกิน 2 คน และต้องอยู่บ้านเดียวกัน</small><div class="row"><button class="main">ถัดไป เลือกบริการ</button><button type="button" data-no>ไม่จอง</button></div>`;
    f.elements.phone.value=kept;f.querySelector('[data-no]').onclick=()=>f.replaceWith(old);
    f.onsubmit=e=>{e.preventDefault();const v=f.elements.phone.value;if(!phoneOk(v)){note('กรุณากรอกเบอร์โทร 9–10 หลัก ขึ้นต้นด้วย 0',true);return;}body.querySelector('.say')?.remove();f.dataset.phone=v;step2();};
    setTimeout(()=>f.elements.phone?.focus(),0);
   };
   const step2=()=>{
    f.innerHTML=`<strong>จองให้ ${esc(p.name)}</strong><span>โทร ${esc(f.dataset.phone)}</span><b>2. เลือกบริการ เลือกได้มากกว่า 1 อย่าง</b><div data-picks style="display:grid;gap:8px"></div><small>ก่อนยืนยัน ถามว่าเคยรับบริการนี้จากที่อื่นแล้วหรือไม่</small>${manage?'<label>เหตุผล กรณีอนุมัติใช้เบอร์ซ้ำ (ถ้ามี)<input name="reason" maxlength="200"></label>':''}<div class="row"><button class="main">ยืนยันการจอง</button><button type="button" data-back>แก้เบอร์โทร</button><button type="button" data-no>ไม่จอง</button></div>`;
    const go=f.querySelector('.main'),picks=f.querySelector('[data-picks]');
    const draw=()=>{go.disabled=!picked.size;go.textContent=picked.size?`ยืนยันการจอง ${picked.size} บริการ`:'ยืนยันการจอง';
     picks.querySelectorAll('[data-round]').forEach(b=>b.setAttribute('aria-pressed',picked.has(Number(b.dataset.round))));};
    const open2=p.services.filter(s=>!s.status).map(s=>({...s,r:rounds.get(s.round)})).sort((x,y)=>x.r.position-y.r.position||x.r.service_date.localeCompare(y.r.service_date));
    picks.replaceChildren(...open2.map(({r,needs_confirm})=>{
     const b=document.createElement('button');b.type='button';b.className='pick';b.dataset.round=r.id;b.disabled=r.free<1;if(b.disabled)picked.delete(r.id);
     b.innerHTML=`<span><b>${esc(r.service_name)}</b><br>${roundText(r)}<br><small>${esc(r.title)} · ${r.free<1?'เต็มแล้ว':'ว่าง '+num(r.free)+' คิว'}${needs_confirm?' · ต้องรอเจ้าหน้าที่ยืนยันสิทธิ':''}</small></span>`;
     // One date per service: choosing another date of the same service replaces the first.
     b.onclick=()=>{const on=!picked.has(r.id);for(const id of [...picked])if(rounds.get(id).service_key===r.service_key)picked.delete(id);if(on)picked.add(r.id);draw();};
     return b;}));
    draw();f.querySelector('[data-back]').onclick=step1;f.querySelector('[data-no]').onclick=()=>f.replaceWith(old);
    f.onsubmit=act(go,async()=>{
     const out=await rpc('book',{p_pid:p.pid,p_phone:f.dataset.phone,p_rounds:[...picked],p_override:f.elements.reason?.value||null});
     if(!alive())return;
     for(const x of out){const key=rounds.get(x.round).service_key;rounds.get(x.round).free=x.free;p.services.forEach(s=>{if(rounds.get(s.round).service_key===key)s.status=x.status;});}
     f.replaceWith(card(p));
     note(`รับจองให้ ${p.name} แล้ว: `+out.map(x=>{const r=rounds.get(x.round);return `${r.service_name} ${day(r.service_date)} ${r.start_time} น.${x.status==='pending'?' (รอเจ้าหน้าที่ยืนยันสิทธิ)':''}`;}).join(' · '));
    });
   };
   step1();return f;
  };
 }

 async function list(alive){
  const rows=await rpc('list',{p_round:null});if(!alive())return;
  body.innerHTML=`<label>แสดง<select><option value="active">คิวที่ยังไม่เสร็จ (${num(rows.filter(x=>active.includes(x.status)).length)})</option>${home.level===3?`<option value="pending">รอยืนยันสิทธิ (${num(rows.filter(x=>x.status==='pending').length)})</option>`:''}<option value="">ทั้งหมด (${num(rows.length)})</option></select></label><div data-list style="display:grid;gap:10px"></div>`;
  const pick=body.querySelector('select'),box=body.querySelector('[data-list]');
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());
  const draw=()=>{
   const shown=rows.filter(x=>pick.value===''||(pick.value==='active'?active.includes(x.status):x.status===pick.value));
   if(!shown.length){box.innerHTML='<p>ไม่มีรายการ</p>';return;}
   box.replaceChildren(...shown.map(x=>{
    const a=document.createElement('article');
    a.innerHTML=`<strong>${esc(x.name)}</strong><span>${esc(house(x))}</span><p>${esc(x.service_name)} · ${roundText(x)}</p>${x.phone?`<a href="tel:${esc(x.phone)}">โทร ${esc(x.phone)}</a>`:''}<span class="tag ${esc(x.status)}">${esc(names[x.status])}</span><small>ผู้จอง: ${esc(x.booked_by_name)}${x.override_reason?' · ใช้เบอร์ซ้ำ: '+esc(x.override_reason):''}${x.note?' · '+esc(x.note):''}</small><div class="row"></div>`;
    const row=a.querySelector('.row'),add=(status,text,cls,ask)=>{
     const b=document.createElement('button');b.type='button';b.textContent=text;b.className=cls;
     b.onclick=()=>act(b,async()=>{
      let reason=null;
      if(ask==='note'){reason=(prompt('เหตุผลที่ไม่ผ่านการยืนยัน (ไม่ใส่ชื่อโรคหรือผลตรวจ)')||'').trim();if(!reason)return;}
      else if(ask&&!confirm(ask))return;
      x.status=await rpc('status',{p_booking:x.id,p_status:status,p_note:reason});x.can_cancel=active.includes(x.status);if(reason)x.note=reason;if(alive()){draw();note(`${x.name}: ${names[x.status]}`);}
     })();row.append(b);
    };
    if(home.level===3){
     if(x.status==='pending'){add('confirmed','ยืนยันสิทธิ','main');add('rejected','ไม่ผ่าน','danger','note');}
     if(x.service_date<=today&&['booked','confirmed','no_show'].includes(x.status))add('attended','มารับบริการ','main');
     if(x.service_date<=today&&['booked','confirmed'].includes(x.status))add('no_show','ไม่มา','');
    }
    if(x.can_cancel)add('cancelled','ยกเลิกคิว','danger',`ยกเลิกคิวของ ${x.name}?`);
    if(!row.children.length)row.remove();
    return a;
   }));
  };
  pick.onchange=draw;draw();
 }

 async function access(alive){
  const data=await rpc('access',{p_query:''});if(!alive())return;
  const rule=new Map(data.rules.map(x=>[x.scope,x.level]));
  const select=(scope,max,none)=>`<select data-scope="${esc(scope)}" aria-label="ระดับสิทธิ"><option value="">${none}</option>${levels.slice(0,max+1).map((t,i)=>`<option value="${i}" ${rule.get(scope)===i?'selected':''}>${t}</option>`).join('')}</select>`;
  const line=(text,scope,max,none)=>`<div class="rule"><span>${text}</span>${select(scope,max,none)}</div>`;
  const people=data.rules.filter(x=>x.scope.startsWith('person:'));
  body.innerHTML=`<article><strong>ระบบจองคิว: ${data.enabled?'เปิดอยู่':'ปิดอยู่'}</strong><p>${data.enabled?'ผู้ที่ได้รับสิทธิด้านล่างเห็นปุ่มจองคิวแล้ว':'ตอนนี้มีเพียงผู้ดูแลระบบที่เห็น ตั้งสิทธิให้เรียบร้อยก่อนแล้วจึงเปิด'}</p><button type="button" data-switch class="${data.enabled?'danger':'main'}">${data.enabled?'ปิดระบบทันที':'เปิดระบบ'}</button></article>
   <article><strong>บริการที่เปิดให้เห็นและจอง</strong><small>บริการที่ปิดจะหายจากหน้าจองของทุกคนทันที คิวที่จองไว้แล้วยังอยู่</small>${data.services.map(s=>`<div class="rule"><span>${esc(s.name)}<br><small>${s.rounds?`มีรอบเปิดจอง ${num(s.rounds)} รอบ`:'ยังไม่มีรอบจาก Local'}</small></span><select data-service="${esc(s.key)}" aria-label="${esc(s.name)}"><option value="0">ปิด</option><option value="1" ${s.enabled?'selected':''}>เปิด</option></select></div>`).join('')}</article>
   <article><strong>ค่าหลักตามบทบาท</strong>${line('อสม. ทุกคน','role:user',2,'ซ่อน (ยังไม่กำหนด)')}${line('ประธาน อสม. ทุกคน','role:staff',3,'ซ่อน (ยังไม่กำหนด)')}<small>ดูอย่างเดียว = ค้นชื่อและเห็นบริการที่จองได้ · จองได้ = จองและยกเลิกคิว · จัดการได้ = ยืนยันสิทธิ บันทึกการมา และเห็นเบอร์โทร</small></article>
   <article><strong>รายชุมชน</strong><small>ใช้แทนค่าหลักเฉพาะชุมชนนั้น เหมาะกับการทดลองบางชุมชนก่อน</small>${data.communities.map(c=>(c.users?line(`${esc(c.name)} · อสม. ${num(c.users)} คน`,'community:user:'+c.key,2,'ตามค่าหลัก'):'')+(c.staff?line(`${esc(c.name)} · ประธาน อสม. ${num(c.staff)} คน`,'community:staff:'+c.key,3,'ตามค่าหลัก'):'')).join('')}</article>
   <article><strong>รายคน</strong><small>มีผลเหนือชุมชนและบทบาท</small>${people.map(x=>line(`${esc(x.name||'บัญชีที่ปิดแล้ว')} · ${esc(x.community||'')}`,x.scope,x.role==='staff'?3:2,'ยกเลิกการกำหนด')).join('')}<form data-find style="border:0;padding:0"><label>เพิ่มรายคน: ค้นชื่อ<input name="q" type="search" minlength="2" maxlength="70" required></label><button>ค้นหา</button></form><div data-found></div></article>`;
  body.querySelectorAll('[data-service]').forEach(s=>{let before=s.value;
   s.onchange=act(s,async()=>{try{await rpc('access_set',{p_scope:'service:'+s.dataset.service,p_level:Number(s.value)});before=s.value;if(alive())note(`${s.value==='1'?'เปิด':'ปิด'}บริการ ${s.getAttribute('aria-label')} แล้ว`);}catch(e){s.value=before;throw e;}});});
  const bind=root=>root.querySelectorAll('[data-scope]').forEach(s=>{
   let before=s.value;
   s.onchange=act(s,async()=>{try{await rpc('access_set',{p_scope:s.dataset.scope,p_level:s.value===''?null:Number(s.value)});before=s.value;if(alive())note('บันทึกสิทธิแล้ว');}catch(e){s.value=before;throw e;}});
  });
  bind(body);
  const toggle=body.querySelector('[data-switch]');
  toggle.onclick=()=>{if(confirm(data.enabled?'ปิดระบบจองคิวสำหรับทุกคนทันที?':'เปิดระบบจองคิวให้ผู้ที่ได้รับสิทธิ?'))act(toggle,async()=>{await rpc('access_set',{p_scope:'switch',p_level:data.enabled?0:1});if(alive())await show(access);})();};
  const find=body.querySelector('[data-find]'),found=body.querySelector('[data-found]');
  find.onsubmit=act(find.querySelector('button'),async()=>{
   const out=await rpc('access',{p_query:find.elements.q.value});if(!alive())return;
   found.innerHTML=out.people?.length?out.people.map(x=>line(`${esc(x.name)} · ${x.role==='staff'?'ประธาน อสม.':'อสม.'} · ${esc(x.community||'')}`,'person:'+x.user_id,x.role==='staff'?3:2,'ยังไม่กำหนด')).join(''):'<p>ไม่พบบัญชีนี้</p>';
   bind(found);
  });
 }
 await show(search);
}

if(host){
 client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT')wipe();else setTimeout(()=>sync(session),0);});
 const {data}=await client.auth.getSession();void sync(data?.session);
}
