// "Follow-up" page. Phase 1 gathers the existing centres; phase 2 adds the joined list with reasons.
import {FLAGS,canManage,client,el,fill,me,num,openSheet,say,scopeOf,scopeText,troubleText} from './prb-core-v294.mjs?v=2.0.311';
import {openAppointments,openBucket,openMap,openPlaces,openResults} from './prb-today-v294.mjs?v=2.0.311';
import {counts,open as openAppts} from './prb-appt-v308.mjs?v=2.0.311';
import {loadToday,repeatIsWholeCommunity} from './prb-work-v294.mjs?v=2.0.311';
import {bindPortalActivation,isPortalViewActive} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
const host=document.getElementById('prb-follow');let ticket=0;
const centre=async tab=>{const p=await me(),{openFollowupCenter}=await import('./screening-followup-center-v2213.mjs?v=2.0.311'),at=scopeOf(p);await openFollowupCenter(await client(),{scope:at.scope,ownerPid:at.pid,exact:p.role==='staff'},tab);};
const pick=(title,small,fn,n)=>el('button',{type:'button',class:'prb-pick',data:{follow:title},onclick:fn},el('b',{text:title}),el('span',{text:n==null?small:`${small} · ${n}`}));
async function draw(){
 const mine=++ticket,p=await me();if(!p||mine!==ticket||!isPortalViewActive('follow'))return;
 const at=scopeOf(p),wide=repeatIsWholeCommunity(p,at);
 // Shown unless the community is known not to take part, so a failed load never looks like "no appointments".
 const appts=FLAGS.appts?pick('นัดหมายที่ต้องแจ้ง','นัดของศูนย์ แจ้งก่อนวันนัด และถามเมื่อเลยนัด',()=>openAppts()):null;if(appts)counts(p,at).then(c=>{appts.hidden=!c.enabled;},()=>{});
 const box=el('div',{class:'prb-follow'},el('h2',{text:'ติดตาม'}),el('p',{class:'prb-scope',text:'ขอบเขต: '+scopeText(p,at)}),
  el('section',{},el('h3',{text:'ทำต่อ'}),
   pick('งานเรียงตามความเร่งด่วน','รวมงานติดตามและวัดซ้ำ',()=>openBucket('all')),
   pick('วัดความดัน น้ำตาลซ้ำ',wide?'รายการนี้นับทั้งชุมชน':'ดูวันกำหนดและผลครั้งก่อน',()=>centre('ncd')),
   pick('พัฒนาการเด็กและเรื่องอื่น','งานติดตามที่เปิดค้างอยู่',()=>centre('other'))),
  el('section',{},el('h3',{text:'เฝ้าระวัง'}),
   pick('ผลคัดกรองผู้สูงอายุ 9 ด้าน','ดูว่าใคร ปกติ เสี่ยง หรือส่งต่อ แยกรายด้าน',()=>FLAGS.serverReady&&p.role!=='admin'?openResults('elderly9'):centre('elderly9'))),
  el('section',{},el('h3',{text:'นัดและเยี่ยมบ้าน'}),
   appts,
   pick('นัดหมาย วัคซีน และบริการ','แจ้งวันนัด ขอเปลี่ยนวัน ติดต่อไม่ได้',openAppointments),
   FLAGS.fieldMap?pick('บ้านที่ต้องไป','แผนที่และรายการบ้าน',openMap):null),
  el('section',{data:{part:'requests'}},el('h3',{text:'รอแก้ไขหรือรอตรวจ'}),
   ...(at.scope==='self'?[pick('บ้านที่ไม่มีพิกัด','ปักหมุดที่หน้าบ้าน',()=>openPlaces('missing')),pick('พิกัดที่ต้องตรวจ','ตรวจให้ตรงหน้าบ้าน',()=>openPlaces('review'))]:[]),
   pick('คำขอที่ส่งไว้','บ้านและสมาชิก รวมรายการที่ถูกส่งกลับ',async()=>{const m=await import('./prb-requests-v294.mjs?v=2.0.311');m.open();})));
 fill(host,box);
}
if(FLAGS.phase1){bindPortalActivation('follow',draw);document.addEventListener('phc:care-scope-changed',()=>{if(isPortalViewActive('follow'))draw();});}
