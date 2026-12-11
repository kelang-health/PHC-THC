import {getSharedProfile,sharedCall} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
import {REPORTS,reportTable,tableHtml,escapeHtml as esc} from './community-summary-core-v2228.mjs?v=2.0.223';

const date=v=>v?new Date(v).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'}):'ยังไม่มีข้อมูล';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());
const reportCss=`.community-summary{padding:18px;border:2px solid #b8dbd1;border-radius:18px;background:#f5fbf8;display:grid;gap:12px}.community-summary h3,.community-summary p{margin:0}.community-summary-controls{display:flex;gap:12px;align-items:end;flex-wrap:wrap}.community-summary label{display:grid;gap:6px;font-weight:700}.community-summary select{padding:10px;min-height:46px;max-width:100%;border:1px solid #adcfc3;border-radius:10px;font:inherit;background:white}.community-summary-output{overflow:auto}.community-summary table{width:100%;border-collapse:collapse;background:white;font-size:.9rem;min-width:680px}.community-summary th,.community-summary td{padding:10px;border:1px solid #dae8e2;text-align:right;white-space:nowrap}.community-summary th:first-child,.community-summary td:first-child{text-align:left}.community-summary thead,.community-summary tfoot{background:#e7f3ed}.community-summary-note{font-size:.85rem;color:#526b63;line-height:1.6}.community-summary [role=status]{font-weight:700}.community-summary [hidden]{display:none!important}@media(max-width:700px){.community-summary{padding:12px}.community-summary-controls>label{width:100%}.community-summary-controls select{width:100%}}`;

export function mountAdminCommunitySummary(host,client,profile,dashboard){
 if(profile?.role!=='admin'||!profile.active||host.querySelector('.community-summary'))return;
 if(!document.getElementById('community-summary-style')){const s=document.createElement('style');s.id='community-summary-style';s.textContent=reportCss;document.head.append(s);}
 const section=document.createElement('section');section.className='community-summary';section.setAttribute('aria-label','สรุปรายชุมชนสำหรับทำอินโฟกราฟิก');
 section.innerHTML=`<div><h3>สรุปรายชุมชนสำหรับทำอินโฟกราฟิก</h3><p class="community-summary-note">สำหรับแอดมิน · เลือกดูและส่งออกเฉพาะตัวเลขสรุป</p></div><div class="community-summary-controls"><label>รายงาน<select data-summary-type>${Object.entries(REPORTS).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('')}</select></label><label>ชุมชน<select data-summary-community disabled><option value="">ทุกชุมชน</option></select></label><button type="button" class="primary" data-summary-load>โหลดสรุปรายชุมชน</button><button type="button" class="secondary" data-summary-excel disabled>Excel สรุป</button><button type="button" class="secondary" data-summary-pdf disabled>PDF สรุป</button></div><p role="status" data-summary-status>กดโหลดเพื่อดูข้อมูลตามรอบรายงานปัจจุบัน</p><p class="community-summary-note" data-summary-meta></p><div class="community-summary-output" data-summary-output></div><p class="community-summary-note" data-summary-definition>ชุมชนอ้างอิงช่องชุมชนของบ้าน JHCIS · ไม่ระบุชุมชนแสดงแยก · ร้อยละ = ผลงานเสร็จ ÷ เป้าหมาย × 100 (ไม่มีเป้าหมายแสดง —) · ประชากรเป็นฐานบริการตามเกณฑ์ระบบ · บ้านทั่วไปไม่รวมบ้านพิเศษโรงเรียน และยังไม่ใช่จำนวนบ้านที่มีเป้าหมายดูแลสุขภาพ</p></section>`;
 const anchor=host.querySelector('.field200-actions');anchor?anchor.after(section):host.append(section);
 const $=s=>section.querySelector(s),type=$('[data-summary-type]'),community=$('[data-summary-community]'),load=$('[data-summary-load]'),excel=$('[data-summary-excel]'),pdf=$('[data-summary-pdf]'),status=$('[data-summary-status]');
 let data=null,busy=false;
 const alive=async()=>{const actor=await getSharedProfile(client);if(!section.isConnected||!actor?.active||actor.role!=='admin'||actor.user_id!==profile.user_id)throw new Error('สิทธิ์หรือบัญชีเปลี่ยนแล้ว กรุณาเข้าสู่ระบบใหม่');};
 const table=()=>reportTable(data,type.value,community.value);
 const meta=()=>`รอบคัดกรองเริ่ม ${data.period_start||'—'} · ประชากรและคัดกรอง ณ ${date(data.snapshot_generated_at)} · ทะเบียนบ้าน ณ ${date(data.houses_counted_at)} · ส่งออก ${date(new Date())}`;
 const render=()=>{
  try{const t=table();$('[data-summary-output]').innerHTML=tableHtml(t);$('[data-summary-meta]').textContent=meta();status.textContent=`${t.title} · ${t.rows.length} ชุมชน${Date.now()-Date.parse(data.snapshot_generated_at)>86400000?' · ข้อมูลสรุปเกิน 24 ชั่วโมง':''}${t.rows.some(r=>r.slice(1).some(v=>v==null))?' · — หมายถึงไม่มีเป้าหมายหรือยังไม่มีข้อมูล':''}`;excel.disabled=pdf.disabled=!t.rows.length;}
  catch(e){status.textContent=e.message;$('[data-summary-output]').replaceChildren();excel.disabled=pdf.disabled=true;}
 };
 load.onclick=async()=>{if(busy)return;busy=true;load.disabled=excel.disabled=pdf.disabled=true;status.textContent='กำลังโหลดตัวเลขสรุป…';try{
  await alive();const {data:result,error}=await sharedCall(`admin-community-summary:${profile.user_id}:${dashboard.snapshot_generated_at||today()}`,()=>client.rpc('admin_community_summary_v2228'),120000);if(error)throw error;await alive();if(!result?.communities)throw new Error('ยังไม่มีข้อมูลสรุป');data=result;
  community.innerHTML='<option value="">ทุกชุมชน</option>'+data.communities.map(r=>`<option value="${esc(r.key)}">${esc(r.community)}</option>`).join('');community.disabled=false;render();
 }catch(e){status.textContent='โหลดไม่สำเร็จ: '+e.message;}finally{busy=false;load.disabled=false;}};
 type.onchange=community.onchange=()=>{if(data)render();};
 const run=async(button,fn)=>{if(busy||!data)return;busy=true;excel.disabled=pdf.disabled=true;load.disabled=type.disabled=community.disabled=true;try{await alive();await fn(table());status.textContent='ส่งออกสรุปแล้ว';}catch(e){status.textContent='ส่งออกไม่สำเร็จ: '+e.message;}finally{busy=false;load.disabled=type.disabled=community.disabled=false;excel.disabled=pdf.disabled=false;}};
 excel.onclick=()=>run(excel,async t=>{
  const XLSX=await import('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm');await alive();
  const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet([t.headers,...t.rows,t.total]);ws['!cols']=t.headers.map((_,i)=>({wch:i?23:30}));
  XLSX.utils.book_append_sheet(wb,ws,'สรุปรายชุมชน');
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['รายงาน',t.title],['ขอบเขต',community.selectedOptions[0]?.textContent],['รอบเริ่ม',data.period_start],['ข้อมูลสรุป ณ',date(data.snapshot_generated_at)],['ทะเบียนบ้าน ณ',date(data.houses_counted_at)],['ส่งออก',date(new Date())],['เวอร์ชัน',document.querySelector('meta[name="phc-release"]')?.content],['หมายเหตุ',data.metric_note],['นิยาม',section.querySelector('[data-summary-definition]').textContent]]),'ข้อมูลรายงาน');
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
