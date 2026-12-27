// One person's measurements over time: a graph to see the direction, a table to read the numbers.
// No limit lines are drawn: what counts as high is decided by the forms and officers, not by this graph.
import {add,client,dayText,el,fill,num,openSheet,rpc,say,troubleText} from './prb-core-v294.mjs?v=2.0.295';
import {domainText} from './prb-work-v294.mjs?v=2.0.295';
import {lineChart} from './prb-chart-v294.mjs?v=2.0.295';
const n=v=>v==null||v===''||!Number.isFinite(Number(v))?null:Number(v);
async function read(m){
 const c=await client(),who={p_source_pcucode:m.source_pcucode,p_source_pid:Number(m.source_pid)};
 const [ncd,growth,nine]=await Promise.all([
  c.from('health_ncd_history').select('screened_on,sbp,dbp,glucose_mg_dl,glucose_type,weight_kg,height_cm,bmi').eq('source_pcucode',m.source_pcucode).eq('source_pid',Number(m.source_pid)).order('screened_on',{ascending:false}).limit(24),
  Number(m.age_years)<15?c.rpc('growth_timeline_v204',who):Promise.resolve({data:[]}),
  Number(m.age_years)>=60?c.from('elderly9_domain_results').select('domain_code,status,assessed_at').eq('source_pcucode',m.source_pcucode).eq('source_pid',Number(m.source_pid)).neq('status','not_assessed').order('assessed_at',{ascending:false}).limit(27):Promise.resolve({data:[]})]);
 if(ncd.error&&growth.error&&nine.error)throw ncd.error;
 return {ncd:(ncd.data||[]).slice().reverse(),growth:(growth.data||[]).slice().sort((a,b)=>String(a.screened_at).localeCompare(String(b.screened_at))),nine:nine.data||[],part:Boolean(ncd.error||growth.error||nine.error)};
}
export async function openPersonHistory(m,{over=false}={}){
 const s=openSheet('ประวัติ '+(m.display_name||''),{over,note:`บ้าน ${m.house_no||'ไม่ระบุ'} · กราฟดูแนวโน้มเท่านั้น ไม่ใช่การวินิจฉัย`});add(s.body,say('wait','กำลังโหลดประวัติ…'));
 try{
  const d=await read(m);if(!s.open)return;const out=[],G={fasting:'งดอาหาร',random:'ไม่งดอาหาร'};
  const add=(title,unit,series,rows,heads)=>{const have=series.map(x=>({...x,points:x.points.filter(q=>q[1]!=null)})).filter(x=>x.points.length);out.push(el('section',{class:'prb-card'},el('h3',{text:`${title} (${unit})`}),have.length?lineChart(have,{unit,title}):el('p',{class:'prb-note',text:'ไม่มีข้อมูล (ไม่ได้แปลว่าปกติ)'}),rows.length?table(heads,rows):null));};
  if(d.ncd.length||!(d.growth.length)){
   const at=k=>d.ncd.map(r=>[r.screened_on,n(r[k])]),v=x=>x==null?'ไม่มีข้อมูล':num(x),bp=d.ncd.filter(r=>n(r.sbp)!=null||n(r.dbp)!=null),sugar=d.ncd.filter(r=>n(r.glucose_mg_dl)!=null),size=d.ncd.filter(r=>n(r.weight_kg)!=null||n(r.bmi)!=null);
   add('ความดัน','มม.ปรอท',[{name:'ตัวบน',points:at('sbp')},{name:'ตัวล่าง',points:at('dbp')}],bp.map(r=>[dayText(r.screened_on),v(n(r.sbp)),v(n(r.dbp))]).reverse(),['วันที่','ตัวบน','ตัวล่าง']);
   // Fasting and non-fasting sugar are different tests, so they are never joined by one line.
   add('น้ำตาลในเลือด','มก./ดล.',['fasting','random','unknown'].map(t=>({name:G[t]||'ไม่ระบุการงดอาหาร',points:sugar.filter(r=>(r.glucose_type||'unknown')===t).map(r=>[r.screened_on,n(r.glucose_mg_dl)])})),sugar.map(r=>[dayText(r.screened_on),v(n(r.glucose_mg_dl)),G[r.glucose_type]||'ไม่ระบุ']).reverse(),['วันที่','ผล','ก่อนตรวจ']);
   if(size.length){add('น้ำหนัก','กก.',[{name:'น้ำหนัก',points:at('weight_kg')}],size.map(r=>[dayText(r.screened_on),v(n(r.weight_kg)),v(n(r.height_cm)),v(n(r.bmi))]).reverse(),['วันที่','น้ำหนัก กก.','ส่วนสูง ซม.','ดัชนีมวลกาย']);add('ดัชนีมวลกาย','กก./ตร.ม.',[{name:'ดัชนีมวลกาย',points:at('bmi')}],[],[]);}
  }
  if(d.growth.length){const at=k=>d.growth.map(r=>[String(r.screened_at).slice(0,10),n(r[k])]);
   add('น้ำหนักเด็ก','กก.',[{name:'น้ำหนัก',points:at('weight_kg')}],d.growth.map(r=>[dayText(r.screened_at),num(r.age_months),num(r.weight_kg),num(r.height_cm),r.interpretation_label||'ยังไม่แปลผล']).reverse(),['วันที่','อายุ เดือน','น้ำหนัก กก.','ส่วนสูง ซม.','ผลตามเกณฑ์เดิม']);
   add('ส่วนสูงเด็ก','ซม.',[{name:'ส่วนสูง',points:at('height_cm')}],[],[]);}
  if(Number(m.age_years)>=60)out.push(el('section',{class:'prb-card'},el('h3',{text:'ผู้สูงอายุ 9 ด้าน'}),d.nine.length?table(['วันที่','ด้าน','ผล'],d.nine.map(r=>[dayText(r.assessed_at),domainText(r.domain_code),r.status==='observation'?'! พบประเด็นต้องติดตาม':'✓ ไม่พบประเด็น'])):el('p',{class:'prb-note',text:'ยังไม่มีผลในระบบ'})));
  fill(s.body,d.part?el('p',{class:'prb-note warn',text:'บางส่วนโหลดไม่สำเร็จ ประวัติที่เห็นอาจไม่ครบ'}):'',...out,el('button',{type:'button',class:'prb-btn main wide',text:'ไปหน้าวัดซ้ำและติดตาม',onclick:async()=>{const t=await import('./prb-today-v294.mjs?v=2.0.295');s.close();document.querySelector('[data-hq-overlay]:not([hidden]) [data-hq-close]')?.click();t.openBucket('repeat');}}));
 }catch(e){if(s.open)fill(s.body,say('bad',troubleText(e),()=>{s.close();openPersonHistory(m,{over});}));}
}
export const table=(heads,rows)=>el('div',{class:'prb-table',tabindex:'0'},el('table',{},el('thead',{},el('tr',{},...heads.map(h=>el('th',{scope:'col',text:h})))),el('tbody',{},...rows.map(r=>el('tr',{},...r.map((c,i)=>i?el('td',{text:c}):el('th',{scope:'row',text:c})))))));
