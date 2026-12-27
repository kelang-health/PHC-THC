// Area analysis for officer accounts. Every share shows what was divided by what; a small group is never printed.
import {FLAGS,add,dayText,el,fill,keyFor,me,num,openSheet,rpc,say,share,sharedCall,timeText,troubleText} from './prb-core-v294.mjs?v=2.0.293';
import {lineChart} from './prb-chart-v294.mjs?v=2.0.293';
import {table} from './prb-person-v294.mjs?v=2.0.293';
const NONE='ยังไม่มีข้อมูล';
export async function open(){
 const p=await me();if(p?.role!=='admin')return;const s=openSheet('วิเคราะห์พื้นที่',{note:'เฉพาะเจ้าหน้าที่ · ใช้วางแผน ไม่ใช่การจัดอันดับชุมชนหรือบุคคล'});
 if(!FLAGS.serverReady)return add(s.body,say('empty','ต้องเปิดใช้ส่วนฐานข้อมูลก่อน จึงยังไม่มีตัวเลขให้แสดง'),el('p',{class:'prb-note',text:'ระหว่างนี้ดูแนวโน้มเดิมได้ที่ เพิ่มเติม › ศูนย์ติดตามงานและความปลอดภัย'}));
 let data=null,pick='';
 async function run(){
  fill(s.body,say('wait','กำลังรวมข้อมูลทุกชุมชน…'));
  try{data=await sharedCall(keyFor(p,{scope:'all'},'insight'),()=>rpc('prb_insight_v294'),300000);if(s.open)draw();}catch(e){if(s.open)fill(s.body,say('bad',troubleText(e),run));}
 }
 const small=()=>data.small_group||10;
 const part=g=>{if(!(g.d>0))return 'ไม่มีกลุ่มเป้าหมาย';if(g.n==null)return `กลุ่มเล็กกว่า ${num(small())} คน ไม่แสดง`;return `${num(g.n)} จาก ${num(g.d)} (ร้อยละ ${share(g.n,g.d).toLocaleString('th-TH',{minimumFractionDigits:1})})`;};
 function draw(){
  const all=data.communities||[],rows=pick?all.filter(c=>c.community===pick):all,keys=[...new Map(all.flatMap(c=>c.groups.map(g=>[g.key,g.label]))).entries()];
  const choose=el('select',{id:'prb-area',onchange:e=>{pick=e.target.value;draw();}},el('option',{value:'',text:'ทุกชุมชน'}),...all.map(c=>el('option',{value:c.community,selected:c.community===pick,text:c.community})));
  const month=(data.trend?.month||[]).filter(m=>!pick||m[1]===pick),months=[...new Set(month.map(m=>m[0]))].sort(),name=m=>new Date(m+'-15').toLocaleDateString('th-TH',{month:'short',year:'2-digit'});
  // A hidden small number makes the whole month's total unknown, so it is not added up as if it were zero.
  const totals=months.map(m=>{const v=month.filter(x=>x[0]===m).map(x=>x[2]);return [m+'-15',v.some(x=>x==null)?null:v.reduce((a,b)=>a+Number(b),0)];}),known=totals.filter(t=>t[1]!=null);
  const note=t=>el('p',{class:'prb-note',text:t});
  fill(s.body,el('p',{class:'prb-count',text:'ข้อมูล ณ '+timeText(data.as_of)}),el('label',{for:'prb-area',text:'ชุมชน'}),choose,
   el('section',{class:'prb-card'},el('h3',{text:'คนที่คัดกรองเบาหวาน ความดัน รายเดือน'}),known.length?lineChart([{name:'จำนวนคน',points:known}],{unit:'คน',title:'คนที่คัดกรองรายเดือน',label:d=>name(d.slice(0,7))}):el('p',{text:NONE}),table(['เดือน','จำนวนคน'],totals.map(t=>[name(t[0].slice(0,7)),t[1]==null?'มีกลุ่มเล็ก ไม่แสดงยอดรวม':num(t[1])])),note('นับคนที่บันทึกในระบบนี้ในแต่ละเดือน คนเดียวกันนับครั้งเดียวต่อเดือน เดือนล่าสุดยังไม่ครบเดือน')),
   ...keys.map(([k,label])=>el('section',{class:'prb-card',data:{group:k}},el('h3',{text:label}),table(['ชุมชน','ทำแล้วจากเป้าหมาย'],rows.map(c=>{const g=c.groups.find(x=>x.key===k);return [c.community,g?part(g):NONE];})))),
   el('section',{class:'prb-card'},el('h3',{text:'การติดตาม'}),table(['ชุมชน','เลยกำหนด','เวลาปิดเรื่อง (ค่ากลาง)','ติดต่อไม่ได้','ขาดนัด'],rows.map(c=>[c.community,num(c.overdue)+' งาน',c.close_days_median==null?`ปิด ${num(c.closed)} เรื่อง น้อยเกินจะสรุป`:`${num(c.close_days_median)} วัน (${num(c.closed)} เรื่อง)`,num(c.not_reached)+' คน',c.no_show==null?`นัดที่จบแล้ว ${num(c.appointments)} นัด น้อยเกินจะสรุป`:part({n:c.no_show,d:c.appointments})])),note('เวลาปิดเรื่องและขาดนัดใช้ข้อมูล 90 วันล่าสุด')),
   el('section',{class:'prb-card'},el('h3',{text:'บ้านและผู้ดูแล'}),table(['ชุมชน','บ้าน','ไม่มีพิกัด','อสม.','บ้านต่อ อสม.','ข้อมูลล่าสุด'],rows.map(c=>[c.community,num(c.houses)+' หลัง',part({n:c.coord_missing,d:c.houses}),num(c.volunteers)+' คน',c.volunteers>0?(c.houses/c.volunteers).toLocaleString('th-TH',{maximumFractionDigits:1})+' หลัง':'ไม่มี อสม. ในทะเบียน',dayText(c.stale_on)]))),
   el('section',{class:'prb-card'},el('h3',{text:'ที่มาและข้อจำกัด'}),el('ul',{class:'prb-steps'},...['ที่มา: ทะเบียน JHCIS ที่ปรับปรุงเข้าระบบ และผลที่ อสม. บันทึก','ตัวหารคือคนที่ระบบจัดเป็นเป้าหมายในรอบปัจจุบัน ไม่ใช่ประชากรทั้งหมด',`กลุ่มที่มีไม่ถึง ${num(small())} คนไม่แสดง เพื่อไม่ให้เดาตัวบุคคลได้`,'ตัวเลขสูงหรือต่ำอาจมาจากการบันทึก ไม่ใช่สุขภาพจริง ต้องตรวจก่อนสรุป','ไม่มีข้อมูลราย อสม. ในหน้านี้'].map(t=>el('li',{text:t})))));
 }
 run();
}
