export const REPORTS = {
 ncd:'คัดกรอง NCD',child_development:'พัฒนาการเด็ก',elderly9:'ผู้สูงอายุ 9 ด้าน',growth:'น้ำหนัก / ส่วนสูง',followup_dtx:'ติดตามกลุ่มเสี่ยงเบาหวาน (DTX)',followup_bp:'ติดตามกลุ่มเสี่ยงความดัน (Home BP)',population:'ประชากร',houses:'หลังคาเรือน'
};
export const isFollowupReport=type=>type==='followup_dtx'||type==='followup_bp';
export function percent(done,target){return target>0?Math.round(done*1000/target)/10:null;}
const amount=v=>v==null?null:Number(v);
export function reportTable(data,type,community=''){
 if(!Object.hasOwn(REPORTS,type))throw new Error('ไม่พบประเภทรายงาน');
 const selected=(data.communities||[]).filter(r=>!community||r.key===community);
 let headers,rows;
 if(type==='population'){
  headers=['ชุมชน','ประชากรฐานบริการ (คน)','เด็กปฐมวัย','เด็กวัยเรียน','วัยรุ่น / เยาวชน','วัยทำงาน','ผู้สูงอายุ'];
  rows=selected.map(r=>[r.community,...['people','early_child','school_age','youth','working_age','older_people'].map(k=>r.care_available?amount(r[k]):null)]);
 }else if(type==='houses'){
  headers=['ชุมชน','ทะเบียนบ้านทั้งหมด (หลัง)','บ้านทั่วไป (หลัง)','บ้านพิเศษโรงเรียน (หลัง)','มีพิกัด (หลัง)'];
  rows=selected.map(r=>[r.community,...['houses','normal_houses','special_houses','mapped_houses'].map(k=>amount(r[k]))]);
 }else{
  headers=['ชุมชน','เป้าหมาย (งาน)','ผลงานเสร็จ (งาน)','ทำบางส่วน (งาน)','ยังไม่เริ่ม (งาน)','ยังไม่เสร็จ (งาน)','ร้อยละ'];
  if(isFollowupReport(type))headers=['ชุมชน','เป้าหมาย (คน)','บันทึกครบ (คน)','บันทึกบางส่วน (คน)','ยังไม่เริ่ม (คน)','ยังไม่ครบ (คน)','ร้อยละ'];
  rows=selected.map(r=>{
   if(!r.field_available)return [r.community,null,null,null,null,null,null];
   const found=(r.tasks||[]).find(t=>t.task_type===type);
   if(isFollowupReport(type)&&!found)return [r.community,null,null,null,null,null,null];
   const task=found||{target:0,complete:0,partial:0,due:0};
   const [target,done,partial,due]=['target','complete','partial','due'].map(k=>Number(task[k]||0));
   if(target!==done+partial+due||[target,done,partial,due].some(n=>!Number.isFinite(n)||n<0))throw new Error('ยอดไม่สมดุลใน '+r.community);
   return [r.community,target,done,partial,due,partial+due,percent(done,target)];
  });
 }
 const total=['รวมที่เลือก',...headers.slice(1).map((_,i)=>rows.some(r=>r[i+1]==null)?null:rows.reduce((n,r)=>n+r[i+1],0))];
 if(!['population','houses'].includes(type))total[6]=total[1]==null||total[2]==null?null:percent(total[2],total[1]);
 return {title:REPORTS[type],headers,rows,total};
}
export const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function tableHtml(table){
 const row=(r,tag='td')=>'<tr>'+r.map((v,i)=>`<${tag}>${escapeHtml(v==null?'—':typeof v==='number'?v.toLocaleString('th-TH',{maximumFractionDigits:1}):v)}</${tag}>`).join('')+'</tr>';
 return `<table><thead>${row(table.headers,'th')}</thead><tbody>${table.rows.map(r=>row(r)).join('')}</tbody><tfoot>${row(table.total,'th')}</tfoot></table>`;
}
