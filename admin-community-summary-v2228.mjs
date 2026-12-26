import {getSharedProfile,sharedCall} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
import {REPORTS,reportTable,tableHtml,isFollowupReport,escapeHtml as esc} from './community-summary-core-v2228.mjs?v=2.0.238';
import {canPicture,hasResult,makePicture,JOBS} from './summary-picture-v279.mjs?v=2.0.292';

const date=v=>v?new Date(v).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'}):'ยังไม่มีข้อมูล';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());
const reportCss=`.community-summary-picture{display:grid;gap:12px;justify-items:center;padding:14px;border-radius:16px;background:#fff}.community-summary-picture img{width:min(100%,420px);height:auto;border-radius:14px;box-shadow:0 6px 20px #1c2b4a2e}.community-summary-picture>div{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}.community-summary-picture button{min-height:46px}.community-summary-picture .summary-job{display:flex;align-items:center;gap:8px;padding:6px 14px 6px 8px;border:2px solid transparent;border-radius:14px;background:var(--soft);color:#1c2b4a;font:inherit;font-weight:700;cursor:pointer}.community-summary-picture .summary-job[aria-pressed=true]{border-color:var(--job);box-shadow:0 0 0 2px var(--job)}.community-summary-picture .summary-modes button[aria-pressed=true]{background:#126f61;color:#fff}.community-summary-picture .summary-modes button:disabled{opacity:.45}.summary-job i{flex:none;width:36px;height:36px;background:url(./today-icons-3d.webp) 0/800% 100% no-repeat}.summary-job i.drop{width:22px;height:22px;margin:7px;background:#d3123a;border-radius:0 50% 50% 50%;transform:rotate(45deg)}@media(max-width:700px){.community-summary-picture>div[role=group]:not(.summary-modes){display:grid;grid-template-columns:1fr 1fr;width:100%}.community-summary-picture .summary-job{padding:6px 8px;font-size:.88rem;text-align:left}}.community-summary{padding:18px;border:2px solid #b8dbd1;border-radius:18px;background:#f5fbf8;display:grid;gap:12px}.community-summary h3,.community-summary p{margin:0}.community-summary-controls{display:flex;gap:12px;align-items:end;flex-wrap:wrap}.community-summary label{display:grid;gap:6px;font-weight:700}.community-summary select{padding:10px;min-height:46px;max-width:100%;border:1px solid #adcfc3;border-radius:10px;font:inherit;background:white}.community-summary-output{overflow:auto}.community-summary table{width:100%;border-collapse:collapse;background:white;font-size:.9rem;min-width:680px}.community-summary th,.community-summary td{padding:10px;border:1px solid #dae8e2;text-align:right;white-space:nowrap}.community-summary th:first-child,.community-summary td:first-child{text-align:left}.community-summary thead,.community-summary tfoot{background:#e7f3ed}.community-summary-note{font-size:.85rem;color:#526b63;line-height:1.6}.community-summary [role=status]{font-weight:700}.community-summary [hidden]{display:none!important}@media(max-width:700px){.community-summary{padding:12px}.community-summary-controls>label{width:100%}.community-summary-controls select{width:100%}}`;

export function mountAdminCommunitySummary(host,client,profile,dashboard){
 if(profile?.role!=='admin'||!profile.active||host.querySelector('.community-summary'))return;
 if(!document.getElementById('community-summary-style')){const s=document.createElement('style');s.id='community-summary-style';s.textContent=reportCss;document.head.append(s);}
 const section=document.createElement('section');section.className='community-summary';section.setAttribute('aria-label','สรุปรายชุมชนสำหรับทำอินโฟกราฟิก');
 section.innerHTML=`<div><h3>สรุปรายชุมชนสำหรับทำอินโฟกราฟิก</h3><p class="community-summary-note">สำหรับแอดมิน · เลือกดูและส่งออกเฉพาะตัวเลขสรุป</p></div><div class="community-summary-controls"><label>ปีงบประมาณ<select data-summary-year></select></label><label>ตั้งแต่วันที่<input type="date" data-summary-start></label><label>ถึงวันที่<input type="date" data-summary-end></label><label>รายงาน<select data-summary-type>${Object.entries(REPORTS).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('')}</select></label><label>ชุมชน<select data-summary-community disabled><option value="">ทุกชุมชน</option></select></label><button type="button" class="primary" data-summary-load>โหลดสรุปรายชุมชน</button><button type="button" class="primary" data-summary-picture disabled>ภาพส่ง LINE</button><button type="button" class="secondary" data-summary-excel disabled>Excel สรุป</button><button type="button" class="secondary" data-summary-pdf disabled>PDF สรุป</button></div><div class="community-summary-picture" data-summary-picture-box hidden></div><p role="status" data-summary-status>กดโหลดเพื่อดูข้อมูลตามรอบรายงานปัจจุบัน</p><p class="community-summary-note" data-summary-meta></p><div class="community-summary-output" data-summary-output></div><p class="community-summary-note" data-summary-definition>ชุมชนอ้างอิงช่องชุมชนของบ้าน JHCIS · ไม่ระบุชุมชนแสดงแยก · ผลงานตามช่วงวันที่เลือกเทียบเป้าหมายปัจจุบัน · ข้อมูลเด็กและผู้สูงอายุก่อน 1 ต.ค. 2569 ยังไม่มีใน Cloud · ประชากรและบ้านเป็นยอดปัจจุบัน · ร้อยละ = ผลงานเสร็จ ÷ เป้าหมายปัจจุบัน × 100 (ไม่มีเป้าหมายแสดง —) · ประชากรเป็นฐานบริการตามเกณฑ์ระบบ · บ้านทั่วไปไม่รวมบ้านพิเศษโรงเรียน และยังไม่ใช่จำนวนบ้านที่มีเป้าหมายดูแลสุขภาพ</p></section>`;
 const anchor=host.querySelector('.field200-actions');anchor?anchor.after(section):host.append(section);
 const $=s=>section.querySelector(s),type=$('[data-summary-type]'),community=$('[data-summary-community]'),load=$('[data-summary-load]'),excel=$('[data-summary-excel]'),pdf=$('[data-summary-pdf]'),picture=$('[data-summary-picture]'),pictureBox=$('[data-summary-picture-box]'),status=$('[data-summary-status]');
 let data=null,busy=false,pictureStyle='rank',results=null;
 const closePicture=()=>{pictureBox.hidden=true;pictureBox.replaceChildren();};
 const year=$('[data-summary-year]'),start=$('[data-summary-start]'),end=$('[data-summary-end]');
 const now=today(),currentYear=Number(now.slice(0,4))+(Number(now.slice(5,7))>=10?1:0);
 year.innerHTML=Array.from({length:8},(_,i)=>`<option value="${currentYear-i}">${currentYear-i+543}</option>`).join('');
 const invalidate=()=>{data=null;results=null;closePicture();excel.disabled=pdf.disabled=picture.disabled=true;$('[data-summary-output]').replaceChildren();$('[data-summary-meta]').textContent='';status.textContent='ช่วงวันที่เปลี่ยนแล้ว กรุณาโหลดสรุปอีกครั้ง';};
 const setYear=()=>{const y=Number(year.value);start.value=`${y-1}-10-01`;end.value=[`${y}-09-30`,now].sort()[0];invalidate();};
 year.onchange=setYear;start.onchange=end.onchange=()=>{year.value='';invalidate();};setYear();
 const alive=async()=>{const actor=await getSharedProfile(client);if(!section.isConnected||!actor?.active||actor.role!=='admin'||actor.user_id!==profile.user_id)throw new Error('สิทธิ์หรือบัญชีเปลี่ยนแล้ว กรุณาเข้าสู่ระบบใหม่');};
 const definition=$('[data-summary-definition]'),standardDefinition=definition.textContent;
 const setDefinition=()=>{definition.textContent=isFollowupReport(type.value)?'เฉพาะเป้าหมายที่ยังอยู่ในรายการติดตามของระบบ (ศบส.บ้านโทกหัวช้าง) และคัดกรองในช่วงที่เลือก (สูงสุดหนึ่งปี) · นับผลบันทึกถึงวันสิ้นสุด · กลุ่มที่ออกจากรายการติดตามแล้วไม่อยู่ในยอดนี้ · บันทึกครบไม่ได้หมายถึงวินิจฉัยหรือปิดเคสโดยเจ้าหน้าที่ · ร้อยละ = บันทึกครบ ÷ เป้าหมาย × 100':standardDefinition;};
 const table=()=>reportTable(data,type.value,community.value);
 const meta=()=>isFollowupReport(type.value)?`ช่วงวันที่คัดกรอง ${data.period_start} ถึง ${data.period_end} · ข้อมูลเป้าหมายล่าสุด ${date(data.snapshot_generated_at)} · ประมวลผล ${date(data.targets_counted_at)}`:`ช่วงผลงาน ${data.period_start} ถึง ${data.period_end} · เป้าหมายปัจจุบัน ณ ${date(data.targets_counted_at)} · ประชากร ณ ${date(data.snapshot_generated_at)} · ทะเบียนบ้าน ณ ${date(data.houses_counted_at)} · ส่งออก ${date(new Date())}`;
 const render=()=>{
  closePicture();
  setDefinition();if(isFollowupReport(type.value)&&data.metric_note)definition.textContent+=' · '+data.metric_note;
  try{const t=table();$('[data-summary-output]').innerHTML=tableHtml(t);$('[data-summary-meta]').textContent=meta();status.textContent=`${t.title} · ${t.rows.length} ชุมชน${!t.rows.length&&isFollowupReport(type.value)?' · ไม่พบเป้าหมายตามช่วงวันที่':''}${Date.now()-Date.parse(data.snapshot_generated_at)>86400000?' · ข้อมูลสรุปเกิน 24 ชั่วโมง':''}${t.rows.some(r=>r.slice(1).some(v=>v==null))?' · — หมายถึงไม่มีเป้าหมายหรือยังไม่มีข้อมูล':''}`;excel.disabled=pdf.disabled=!t.rows.length;picture.disabled=!t.rows.length||!canPicture(type.value);}
  catch(e){status.textContent=e.message;$('[data-summary-output]').replaceChildren();excel.disabled=pdf.disabled=picture.disabled=true;}
 };
 load.onclick=async()=>{if(busy)return;busy=true;load.disabled=excel.disabled=pdf.disabled=picture.disabled=true;status.textContent='กำลังโหลดตัวเลขสรุป…';try{
  if(!start.value||!end.value||start.value>end.value||end.value>today())throw new Error('กรุณาเลือกช่วงวันที่ให้ถูกต้องและไม่เกินวันนี้');await alive();const from=start.value,to=end.value,requestedType=type.value,followup=isFollowupReport(requestedType);const rpc=followup?'admin_community_ncd_followup_v238':'admin_community_summary_period_v1';const args={p_start:from,p_end:to,...(followup?{p_kind:requestedType.slice('followup_'.length)}:{})};const {data:result,error}=await sharedCall(`admin-community-period:${profile.user_id}:${from}:${to}:${followup?requestedType:'standard'}`,()=>client.rpc(rpc,args),followup?0:120000);if(start.value!==from||end.value!==to||(followup?type.value!==requestedType:isFollowupReport(type.value)))throw new Error('ตัวกรองเปลี่ยนแล้ว กรุณาโหลดใหม่');if(error)throw error;await alive();if(followup&&result?.available!==true)throw new Error('ยังไม่มีข้อมูลเป้าหมายจากการซิงก์');if(!Array.isArray(result?.communities))throw new Error('ยังไม่มีข้อมูลสรุป');data=result;
  const previousCommunity=community.value;community.innerHTML='<option value="">ทุกชุมชน</option>'+data.communities.map(r=>`<option value="${esc(r.key)}">${esc(r.community)}</option>`).join('');if(Array.from(community.options).some(o=>o.value===previousCommunity))community.value=previousCommunity;community.disabled=false;render();
 }catch(e){status.textContent='โหลดไม่สำเร็จ: '+e.message;}finally{busy=false;load.disabled=false;}};
 let priorType=type.value;
 type.onchange=()=>{setDefinition();if((isFollowupReport(priorType)||isFollowupReport(type.value))&&type.value!==priorType){invalidate();status.textContent='กรุณาโหลดสรุปสำหรับรายงานที่เลือก';}else if(data)render();priorType=type.value;};
 community.onchange=()=>{if(data)render();};
 const run=async(button,fn,done='ส่งออกสรุปแล้ว')=>{if(busy||!data)return;busy=true;excel.disabled=pdf.disabled=picture.disabled=true;load.disabled=type.disabled=community.disabled=year.disabled=start.disabled=end.disabled=true;try{await alive();await fn(table());status.textContent=done;}catch(e){status.textContent='ส่งออกไม่สำเร็จ: '+e.message;}finally{busy=false;load.disabled=type.disabled=community.disabled=year.disabled=start.disabled=end.disabled=false;excel.disabled=pdf.disabled=false;picture.disabled=!canPicture(type.value);}};
 const showPicture=async()=>{
  status.textContent='กำลังสร้างภาพ…';
  const wantsResult=pictureStyle==='result'&&hasResult(type.value);
  if(wantsResult&&!results){
   const from=data.period_start,to=data.period_end;
   const {data:found,error}=await sharedCall(`admin-screening-results:${profile.user_id}:${from}:${to}`,()=>client.rpc('admin_screening_result_groups_v281',{p_start:from,p_end:to}),120000);
   if(error){pictureStyle='rank';throw error.code==='PGRST202'?new Error('ระบบยังไม่เปิดใช้ผลคัดกรอง กดสร้างภาพอีกครั้งเพื่อดูความคืบหน้า'):error;}
   if(!Array.isArray(found?.rows))throw new Error('ยังไม่มีข้อมูลผลคัดกรอง');
   results=found;
  }
  const made=await makePicture(data,{type:type.value,community:community.value,style:pictureStyle,scope:community.selectedOptions[0]?.textContent,results:wantsResult?results:null});await alive();
  const file=new File([made.blob],`PRB_${made.model.style==='overview'?'overview':type.value+(wantsResult?'_result':'')}_${today()}.png`,{type:'image/png'}),canShare=!!navigator.canShare?.({files:[file]});
  const button=(text,kind,fn)=>{const b=document.createElement('button');b.type='button';b.className=kind;b.textContent=text;b.onclick=fn;return b;};
  const styles=document.createElement('div'),actions=document.createElement('div'),img=new Image(),hint=document.createElement('p');
  styles.setAttribute('role','group');styles.setAttribute('aria-label','เลือกงานที่จะทำภาพ');
  for(const [key,job] of [...Object.entries(JOBS),['overview',{name:'รวม 4 งานคัดกรอง',icon:1,color:'#1b7fd6',soft:'#e4f0ff'}]]){
   const b=button(job.name,'summary-job',()=>pickPicture(key)),i=document.createElement('i');i.setAttribute('aria-hidden','true');
   if(job.icon==='drop')i.className='drop';else i.style.backgroundPositionX=job.icon/7*100+'%';
   b.style.setProperty('--job',job.color);b.style.setProperty('--soft',job.soft);b.prepend(i);
   b.setAttribute('aria-pressed',String(key===(made.model.style==='overview'?'overview':type.value)));styles.append(b);
  }
  const modes=document.createElement('div');modes.className='summary-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','เลือกแบบภาพ');
  for(const [key,text] of [['rank','ความคืบหน้า'],['result','ผลคัดกรอง']]){
   const b=button(text,'secondary',()=>{pictureStyle=key;run(picture,showPicture,'สร้างภาพแล้ว');});
   b.setAttribute('aria-pressed',String((key==='result')===wantsResult));b.disabled=key==='result'&&(made.model.style==='overview'||!hasResult(type.value));modes.append(b);
  }
  // The file is ready before the tap: iPhone only opens the share sheet straight from a tap.
  if(canShare)actions.append(button('ส่งเข้า LINE','primary',()=>navigator.share({files:[file]}).catch(e=>{if(e?.name!=='AbortError')status.textContent='เปิดหน้าส่งภาพไม่ได้ กรุณาบันทึกภาพแล้วแนบใน LINE';})));
  actions.append(button('บันทึกภาพ','secondary',()=>{const a=document.createElement('a');a.href=made.url;a.download=file.name;document.body.append(a);a.click();a.remove();}));
  img.src=made.url;img.alt=made.alt;hint.className='community-summary-note';
  hint.textContent=(canShare?'กดส่งเข้า LINE แล้วเลือก LINE และกลุ่มที่ต้องการ':'กดค้างที่ภาพเพื่อบันทึกหรือส่งต่อ หรือกดบันทึกภาพแล้วแนบใน LINE')+' · ภาพมีเฉพาะยอดรวม ไม่มีชื่อบุคคล';
  pictureBox.replaceChildren(styles,modes,img,actions,hint);pictureBox.hidden=false;
 };
 // The four screenings come in one load; a follow-up report is a separate load.
 const pickPicture=async key=>{
  if(busy)return;
  pictureStyle=key==='overview'?'overview':pictureStyle==='result'&&hasResult(key)?'result':'rank';
  const next=key==='overview'?(isFollowupReport(type.value)?'ncd':type.value):key;
  if(next!==type.value){type.value=next;type.onchange();if(!data)await load.onclick();}
  if(data&&!picture.disabled)await run(picture,showPicture,'สร้างภาพแล้ว');
 };
 picture.onclick=()=>run(picture,showPicture,'สร้างภาพแล้ว');
 excel.onclick=()=>run(excel,async t=>{
  const XLSX=await import('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm');await alive();
  const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet([t.headers,...t.rows,t.total]);ws['!cols']=t.headers.map((_,i)=>({wch:i?23:30}));
  XLSX.utils.book_append_sheet(wb,ws,'สรุปรายชุมชน');
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['รายงาน',t.title],['ขอบเขต',community.selectedOptions[0]?.textContent],[isFollowupReport(type.value)?'เริ่มช่วงคัดกรอง':'ช่วงเริ่ม',data.period_start],[isFollowupReport(type.value)?'สิ้นสุดช่วงคัดกรอง':'ช่วงสิ้นสุด',data.period_end],['ประมวลผล ณ',date(data.targets_counted_at)],['ข้อมูลสรุป ณ',date(data.snapshot_generated_at)],...(!isFollowupReport(type.value)?[['ทะเบียนบ้าน ณ',date(data.houses_counted_at)]]:[]),['ส่งออก',date(new Date())],['เวอร์ชัน',document.querySelector('meta[name="phc-release"]')?.content],['หมายเหตุ',data.metric_note],['นิยาม',section.querySelector('[data-summary-definition]').textContent]]),'ข้อมูลรายงาน');
  XLSX.writeFile(wb,`PRB_Community_${type.value}_${today()}.xlsx`);
 });
 pdf.onclick=()=>run(pdf,async t=>{
  status.textContent='กำลังสร้าง PDF ภาษาไทย…';
  const [{default:html2canvas},{jsPDF}]=await Promise.all([import('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/+esm'),import('https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm')]);await alive();
  const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4',compress:true});
  const pages=[];for(let i=0;i<t.rows.length;i+=18)pages.push(t.rows.slice(i,i+18));
  for(let i=0;i<pages.length;i++){
   const node=document.createElement('div');node.className='community-summary';node.style.cssText='position:fixed;left:-12000px;top:0;width:1100px;padding:24px;background:white;color:#153d33;font-family:Tahoma,sans-serif;';
   node.innerHTML=`<h2>พระบาท พลัส · ${esc(t.title)} แยกรายชุมชน</h2><p>${esc(community.selectedOptions[0]?.textContent)}</p><p style="font-size:14px">${esc(meta())}</p>${tableHtml({...t,rows:pages[i],total:t.total})}<p style="font-size:13px">${esc(data.metric_note)}</p><p style="font-size:13px">${esc(section.querySelector('[data-summary-definition]').textContent)}</p><p>หน้า ${i+1} / ${pages.length} · Cloud v${esc(document.querySelector('meta[name="phc-release"]')?.content)}</p>`;
   if(i<pages.length-1)node.querySelector('tfoot').remove();document.body.append(node);
   try{await document.fonts.ready;const canvas=await html2canvas(node,{scale:2,backgroundColor:'#ffffff',logging:false});await alive();if(i)doc.addPage();const width=Math.min(277,190*canvas.width/canvas.height),height=canvas.height*width/canvas.width;doc.addImage(canvas.toDataURL('image/jpeg',0.94),'JPEG',10,10,width,height);}finally{node.remove();}
  }
  await alive();doc.save(`PRB_Community_${type.value}_${today()}.pdf`);
 });
}
