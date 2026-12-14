import {getSharedProfile,isPortalViewActive} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
import {escapeHtml as esc} from './community-summary-core-v2228.mjs?v=2.0.224';

let budget=null;
document.addEventListener('prb:budget',e=>{budget=e.detail});
const groups={open:'งานติดตามที่ยังไม่ปิด',external:'ภาคสนามแจ้งว่าป่วยแล้ว DM/HT',tracking:'ติดตามกลุ่มเสี่ยงเบาหวาน / ความดัน',growth:'เฝ้าระวังโภชนาการ',child:'พัฒนาการเด็ก',ncd:'NCD อายุ 35+',elderly:'ผู้สูงอายุ 9 ด้าน'};
const filters={external:['dtx','bp'],tracking:['dtx','bp'],open:['open','in_progress'],growth:['needs_followup','monitor','reference_unavailable'],child:['needs_further_assessment'],ncd:['urgent','alert','risk'],elderly:['observation']};
const labels={dtx:'เบาหวาน (DM)',bp:'ความดันโลหิตสูง (HT)',open:'รอติดตาม',in_progress:'กำลังติดตาม',needs_followup:'ควรติดตาม',monitor:'เฝ้าระวัง',reference_unavailable:'นอกช่วงกราฟอ้างอิง',needs_further_assessment:'ต้องประเมินต่อ',urgent:'เร่งด่วน',alert:'แจ้งเตือน',risk:'เสี่ยง',observation:'ควรติดตาม',elderly9:'ผู้สูงอายุ',child_development:'พัฒนาการเด็ก',urinary:'การกลั้นปัสสาวะ',mobility:'การเคลื่อนไหว',vision:'การมองเห็น',cognition:'ความคิดความจำ',depression:'ภาวะซึมเศร้า',nutrition:'โภชนาการ',adl:'กิจวัตรประจำวัน',oral:'ช่องปาก',hearing:'การได้ยิน'};
const opt=(k,v)=>`<option value="${esc(k)}">${esc(v)}</option>`;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());
export function quarter(day){return day.slice(0,5)+String(1+3*Math.floor((Number(day.slice(5,7))-1)/3)).padStart(2,'0')+'-01';}
export function row(r){
 const results=r.findings.slice().sort((a,b)=>b[0].localeCompare(a[0])).map(([day,key,detail])=>{
 const reason=String(detail||'').split(' · ').map(v=>labels[v]||v).join(' · ');
 return `<div><time>${esc(new Date(day).toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium'}))}</time> <b>${esc(labels[key]||key)}</b> ${esc(reason)}</div>`;
 }).join('');
 return `<article><div><strong>${esc(r.name||'ไม่ระบุชื่อ')}</strong><br><details><summary>รหัสบริการ</summary>PID ${esc(r.pid)} · หน่วย ${esc(r.unit)}</details></div><div>${esc(r.community)} · บ้าน ${esc(r.house||'–')} หมู่ ${esc(r.moo??'–')}<br><small>รหัส อสม. ${esc(r.volunteer??'ยังไม่ระบุ')}</small></div><div>${results}</div></article>`;
}

export function install(host,client){
 let panel,epoch=0;
 const clear=()=>{epoch++;panel?.dispatchEvent(new Event('wipe'));panel?.remove();panel=null;};
 client.auth.onAuthStateChange((event)=>{if(['SIGNED_OUT','SIGNED_IN','USER_UPDATED'].includes(event)){clear();if(event!=='SIGNED_OUT')setTimeout(()=>mount().catch(()=>{}),0);}});
 async function mount(){
  if(!isPortalViewActive('work')){clear();return;}
  if(panel||!host.querySelector('.field200'))return;
  const version=epoch,profile=await getSharedProfile(client);
  if(version!==epoch||panel||!profile?.active||profile.role!=='admin'||!isPortalViewActive('work'))return;
  const el=panel=document.createElement('details');
  el.className='prb-follow';
  el.innerHTML=`<style>
.prb-follow{margin:12px 0;padding:16px;border:1px solid #94c9c0;border-radius:16px;background:#f6fbfa;color:#153d39}
.prb-follow summary{font-weight:700;cursor:pointer;color:#075f55;font-size:1.08rem}
.prb-follow form,.prb-follow footer{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin-top:12px}
.prb-follow label{display:grid;gap:4px;max-width:100%;font-size:.9rem}
.prb-follow :is(input,select,button){max-width:100%;min-width:0;border-radius:10px;padding:9px;border:1px solid #9fbdb7;font:inherit}
.prb-follow button{background:#08695b;color:white;cursor:pointer}
.prb-follow button:disabled{opacity:.45}
.prb-follow article{display:grid;grid-template-columns:1fr 1fr 1.6fr;gap:10px;padding:14px 8px;border-top:1px solid #c6dfda;background:white;overflow-wrap:anywhere}
.prb-follow b{color:#95420f}.prb-follow time{color:#516967}
.prb-follow [hidden]{display:none!important}
@media(max-width:720px){.prb-follow article{grid-template-columns:1fr}.prb-follow label{width:100%}}
.prb-follow summary,.prb-follow button{min-height:44px;align-content:center}
.prb-follow details summary{font-size:.93rem}
.prb-follow .extra>div,.prb-follow .pager{display:flex;gap:8px;flex-wrap:wrap;align-items:end}
.prb-follow .pager{justify-content:space-between;margin:6px 0}
.prb-follow .hint{font-size:14px;margin:6px 0}
.prb-follow .downloads{background:#e1f2ec;border-radius:12px;padding:8px}
.prb-follow .downloads p{margin:6px 0}
.prb-follow .results{scroll-margin-top:105px}
.prb-follow article details{display:inline}
@media(min-width:721px){.prb-follow .extra>summary{display:none}.prb-follow .extra{display:contents}}
@media(max-width:720px){
.prb-follow{padding:12px}.prb-follow form{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px}
.prb-follow form>label:first-child,.prb-follow form>label:nth-child(2),.prb-follow .extra{grid-column:1/-1}
.prb-follow label{margin:0;font-size:14px}.prb-follow form :is(select,input){width:100%;min-height:44px;padding:6px}
.prb-follow form>button{font-size:14px}.prb-follow .extra{grid-row:4}
.prb-follow article{gap:4px;padding:10px}.prb-follow .results article>div:first-child br{display:none}
.prb-follow article details{display:block}.prb-follow article summary{font-weight:400}
}
</style><summary>รายชื่อติดตามและผลผิดปกติ</summary>
<form><label>กลุ่มรายงาน<select name="kind">${Object.entries(groups).map(x=>opt(...x)).join('')}</select></label>
<label>ผล / สถานะ<select name="filter"></select></label>
<details class="extra"><summary></summary><div><label>ตั้งแต่<input type="date" name="start"></label><label>ถึง<input type="date" name="end"></label>
<label>ชุมชนบ้าน<select name="community"></select></label></div></details>
<label>ค้นหา<input name="query" autocomplete="off" placeholder="ชื่อ / PID / บ้าน / รหัส อสม."></label>
<button>แสดงรายชื่อ</button></form><details class="downloads" hidden><summary>ส่งออกรายชื่อ</summary><p></p><button type="button">ส่งออก Excel</button> <button type="button">ส่งออก PDF</button> <small>เฉพาะผู้มีสิทธิ์ · ใช้ชุดเดิมได้ 2 นาทีเมื่อข้อมูลไม่เปลี่ยน</small></details><p class="hint"></p><p role="status"></p><div class="pager" hidden><button type="button">ก่อนหน้า</button><button type="button">ถัดไป</button></div><div class="results"></div>
<footer hidden><button type="button">ก่อนหน้า</button><button type="button">ถัดไป</button></footer>`;
  host.before(el);
  const form=el.querySelector('form'),{kind,filter,start,end,community,query}=form.elements;
  const status=el.querySelector('[role=status]'),results=el.querySelector('.results'),footer=el.querySelector('footer'),[prev,next]=footer.children;
  let seq=0,exported=null,expiry;
  const top=el.querySelector('.pager'),extra=el.querySelector('.extra');
  const desktop=matchMedia('(min-width:721px)');
  extra.open=desktop.matches;
  const resize=()=>{extra.open=desktop.matches};
  desktop.addEventListener('change',resize);
  const forget=()=>{exported=null;clearTimeout(expiry)};
  el.addEventListener('wipe',()=>{forget();desktop.removeEventListener('change',resize)});
  const thai=d=>d?new Date(d).toLocaleDateString('th-TH',{dateStyle:'medium',timeZone:'Asia/Bangkok'}):'–';
  const scopeText=()=>[(['open','tracking'].includes(kind.value)?'ทุกช่วงเวลา':thai(start.value)+' ถึง '+thai(end.value)),community.value||'ทุกชุมชน'].join(' · ');
  const update=()=>{extra.querySelector('summary').textContent=scopeText()+' ▾';};
  form.addEventListener('change',update);

  const downloads=el.querySelector('.downloads');
  function reset(){seq++;forget();top.hidden=true;downloads.open=false;downloads.hidden=true;results.replaceChildren();status.textContent='';footer.hidden=true;}
  function configure(){
   const open=['open','tracking'].includes(kind.value);
   filter.innerHTML=opt('','ทั้งหมด')+filters[kind.value].map(k=>opt(k,labels[k])).join('');
   start.value=quarter(today());end.value=today();
   for(const input of [start,end]){input.max=today();input.disabled=input.parentElement.hidden=open;}
   el.querySelector('.hint').textContent=open?'งานเปิดทุกช่วงเวลา รวมงานค้างจากไตรมาสก่อน · เฉพาะประชากรบริการที่ยังใช้งาน':'เริ่มที่ไตรมาสปัจจุบัน เลือกได้สูงสุด 366 วัน · แสดงผลที่เคยพบ แม้ติดตามเสร็จแล้ว · นับคนไม่ซ้ำ'+(kind.value==='growth'?' · นอกช่วงกราฟยังสรุปว่าผิดปกติไม่ได้':'');
   if(kind.value==='tracking')el.querySelector('.hint').textContent='เป้าที่ยังอยู่ในคิวภาคสนามทุกช่วงเวลา · วันที่คัดกรองและความคืบหน้า · นับคนไม่ซ้ำ';
   if(kind.value==='external')el.querySelector('.hint').textContent='กรองตามวันที่แจ้ง · โรคตามประเภทคิวที่ปิด · รอตรวจสอบกับ JHCIS · เลือกได้สูงสุด 366 วัน';
   community.innerHTML=opt('','ทุกชุมชน');
  }
  configure();update();
  form.oninput=e=>{reset();if(e.target!==community)community.innerHTML=opt('','ทุกชุมชน');};
  kind.onchange=()=>{configure();update()};
  el.ontoggle=()=>{if(!el.open){reset();query.value='';configure();update()}};
  async function load(page){
   reset();const id=seq;
   const current=()=>id===seq&&el.isConnected&&el.open&&isPortalViewActive('work');
   if(!start.value||!end.value||start.value>end.value||end.value>today()||(end.valueAsNumber-start.valueAsNumber)>365*86400000){status.textContent='เลือกวันที่ให้ถูกต้อง ไม่เกินวันนี้และไม่เกิน 366 วัน';return;}
   status.textContent='กำลังโหลดรายชื่อ…';
   try{
    const args={p_kind:kind.value,p_filter:filter.value,p_start:start.value,p_end:end.value,p_community:community.value,p_search:query.value.trim(),p_page:page};
    const fetchPage=(p,bulk=false)=>client.rpc(['external','tracking'].includes(args.p_kind)?'admin_ncd_report_v229':'admin_followup_report_v227',{...args,p_page:p,p_export:bulk});
    const {data,error}=await fetchPage(page);
    if(!current())return;
    if(error||!data)throw Error();
    const chosen=community.value;
    if(page===0)community.innerHTML=opt('','ทุกชุมชน')+[...new Set([...(data.communities||[]),...(chosen?[chosen]:[])])].map(v=>opt(v,v)).join('');
    community.value=chosen;
    status.textContent=data.total?data.total+' คน · หน้า '+(page+1)+' จาก '+Math.ceil(data.total/30):'ไม่พบรายชื่อตามเงื่อนไข';
    results.innerHTML=(data.rows||[]).map(row).join('');
    footer.hidden=data.total<=30;prev.disabled=!page;next.disabled=(page+1)*30>=data.total;
    downloads.hidden=!data.total;
    top.hidden=footer.hidden;
    top.children[0].disabled=prev.disabled;top.children[1].disabled=next.disabled;
    top.children[0].onclick=()=>prev.click();top.children[1].onclick=()=>next.click();
    update();
    const title=[groups[kind.value],filter.selectedOptions[0].textContent,chosen||'ทุกชุมชน',['open','tracking'].includes(kind.value)?'ทุกช่วงเวลา':start.value+' ถึง '+end.value,query.value.trim()?'ค้นหา '+query.value.trim():''].filter(Boolean).join(' · ');
    downloads.querySelector('summary').textContent='ส่งออก '+data.total+' คน · Excel / PDF';
    downloads.querySelector('p').textContent=title+' · ทุกหน้า ('+Math.ceil(data.total/30)+' หน้า)';
    async function download(type){
     if(data.total>300&&(!budget||budget.low||budget.stale)&&!confirm('โควตา Egress เหลือน้อยหรือยอดไม่เป็นปัจจุบัน แนะนำกรองชุมชนก่อน ยังต้องการส่งออกทั้งหมด '+data.total+' คนหรือไม่?'))return;
     const controls=[...form.elements,...footer.children,...top.children,...downloads.querySelectorAll('button')];
     const disabled=controls.map(x=>x.disabled);
     const check=async()=>{
      const actor=await getSharedProfile(client,{force:true});
      if(!current()||!actor?.active||actor.role!=='admin'||actor.user_id!==profile.user_id)throw Error();
     };
     try{
      controls.forEach(x=>x.disabled=true);
      status.textContent='กำลังตรวจสิทธิ์ส่งออก…';
      await check();
      let rows=exported;
      if(rows||data.total<=30){
       const fresh=await fetchPage(999999);
       if(fresh.error||!fresh.data?.revision||fresh.data.revision!==data.revision)throw Error();
       rows=rows||data.rows;
      }else{
       rows=[];
       for(let p=0;p<Math.ceil(data.total/300);p++){
        if(!current())throw Error();
        status.textContent='กำลังรวบรวมรายชื่อ '+rows.length+' / '+data.total+' คน';
        const result=(await fetchPage(p,true)).data;
        if(!result?.revision||result.revision!==data.revision||result.total!==data.total||!result.rows?.length)throw Error();
        rows.push(...result.rows);
       }
      }
      if(!current())throw Error();
      if(rows.length!==data.total||new Set(rows.map(r=>r.unit+'-'+r.pid)).size!==data.total)throw Error();
      if(!exported){exported=rows;expiry=setTimeout(forget,120000)}
      status.textContent='กำลังสร้างไฟล์ '+type.toUpperCase()+'…';
      const {saveReport}=await import('./followup-export.mjs?v=2.0.227');
      await saveReport(type,rows,labels,title,'PRB_'+args.p_kind+'_'+today(),check);
      if(current())status.textContent='ส่งออก '+rows.length+' คนแล้ว · หน้า '+(page+1)+' จาก '+Math.ceil(data.total/30);
     }catch{forget();if(current())status.textContent='ส่งออกไม่ได้ กรุณาโหลดรายชื่อใหม่และตรวจการเชื่อมต่อ';}
     finally{controls.forEach((x,i)=>x.disabled=disabled[i]);}
    }
    downloads.querySelectorAll('button')[0].onclick=()=>download('xlsx');
    downloads.querySelectorAll('button')[1].onclick=()=>download('pdf');
    const go=async n=>{await load(n);status.scrollIntoView({block:'center'});};prev.onclick=()=>go(page-1);next.onclick=()=>go(page+1);
   }catch{if(current())status.textContent='โหลดรายชื่อไม่ได้ กรุณาตรวจสิทธิ์แอดมินและลองใหม่';}
  }
  el.addEventListener('prb-filter',e=>{
   const [k,f]=e.detail.split(':');if(!filters[k])return;
   el.open=true;reset();kind.value=k;configure();filter.value=f||'';query.value='';update();
   el.scrollIntoView({block:'start'});load(0);
  });
  form.onsubmit=e=>{e.preventDefault();load(0);};
 }
 new MutationObserver(()=>mount().catch(()=>{})).observe(document.documentElement,{attributes:true,attributeFilter:['data-auth-view']});
 new MutationObserver(()=>mount().catch(()=>{})).observe(host,{childList:true,subtree:true});
 new MutationObserver(()=>mount().catch(()=>{})).observe(host.parentElement,{attributes:true,attributeFilter:['hidden','class']});
 mount().catch(()=>{});
}
