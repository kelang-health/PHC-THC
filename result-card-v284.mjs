// One result card for every screening, in words a volunteer can read out to the family.
// Tones: good (green), watch (yellow), refer (orange), urgent (red), none (grey).
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>v===null||v===undefined||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v);
// Fluent Emoji 3D sprite, seven across. Decoration only: every icon sits next to its words.
const SPRITE='./result-icons-3d.webp?v=2.0.291';
const ICONS=['good','watch','refer','urgent','none','star','scale','ruler','body','drop','belt','heart','pulse','shoe','mood','ball','puzzle','ear','talk','bear','brain','food','glasses','toilet','home','tooth','read','todo'];
const icon=k=>{const i=Math.max(0,ICONS.indexOf(k));return `<i class="rc-i" style="background-position:${i%7*100/6}% ${Math.floor(i/7)*100/3}%" aria-hidden="true"></i>`};
const PILL='ผลคัดกรองเบื้องต้น';
const thaiDay=v=>{const d=v?new Date(/^\d{4}-\d{2}-\d{2}$/.test(v)?v+'T00:00:00+07:00':v):new Date();
 return new Intl.DateTimeFormat('th-TH-u-ca-buddhist',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Bangkok'}).formatToParts(d).filter(p=>['day','month','year'].includes(p.type)).map(p=>p.value).join(' ')};
const ageText=m=>{m=num(m);if(m===null)return'';return m<12?`อายุ ${m} เดือน`:m%12?`อายุ ${Math.floor(m/12)} ปี ${m%12} เดือน`:`อายุ ${m/12} ปี`};

export function growthCard({nutrition,weight,height,name,date}){
 const n=nutrition||{},months=num(n.age_months),young=months!==null&&months<72;
 const w=n.weight_for_age,h=n.height_for_age,p=n.weight_for_height,code=n.overall_code;
 const row=(icon,label,x,tones)=>x?{icon,label,value:String(x.label||'').replace(/^(น้ำหนัก|ส่วนสูง)(?=ตามเกณฑ์|น้อย|ค่อนข้าง|มาก)/,''),tone:tones[x.level]||'none'}:{icon,label,value:'แปลผลไม่ได้',tone:'none'};
 const unknown=!code||code==='reference_unavailable';
 const rows=[{icon:'star',label:'สูงดีสมส่วน',value:unknown?'ยังสรุปไม่ได้':n.high_good_proportionate?'เข้าเกณฑ์':'ยังไม่เข้าเกณฑ์',tone:unknown?'none':n.high_good_proportionate?'good':'watch'}];
 if(young)rows.push(row('scale','น้ำหนักตามอายุ',w,{1:'refer',2:'watch',3:'good',4:'watch',5:'watch'}));
 rows.push(row('ruler','ส่วนสูงตามอายุ',h,{1:'refer',2:'watch',3:'good',4:'good',5:'good'}),row('body','น้ำหนักเทียบส่วนสูง',p,{1:'refer',2:'watch',3:'good',4:'watch',5:'refer',6:'refer'}));
 const said=[];
 if(young&&w)said.push({1:'น้ำหนักน้อยกว่าเกณฑ์เมื่อเทียบกับอายุ',2:'น้ำหนักค่อนข้างน้อยเมื่อเทียบกับอายุ',3:'น้ำหนักตามเกณฑ์เมื่อเทียบกับอายุ',4:'น้ำหนักค่อนข้างมากเมื่อเทียบกับอายุ',5:'น้ำหนักมากเมื่อเทียบกับอายุ'}[w.level]);
 if(h)said.push({1:'ส่วนสูงต่ำกว่าเกณฑ์',2:'ส่วนสูงค่อนข้างน้อย',3:'ส่วนสูงตามเกณฑ์',4:'ส่วนสูงค่อนข้างสูง',5:'ส่วนสูงดีกว่าเกณฑ์'}[h.level]);
 if(p)said.push('เมื่อเทียบน้ำหนักกับส่วนสูงแล้ว'+{1:'ผอม',2:'ค่อนข้างผอม',3:'สมส่วน',4:'ท้วม',5:'เริ่มอ้วน',6:'อ้วน'}[p.level]);
 const [tone,headline,end]=unknown?['watch','ชั่งวัดซ้ำอีกครั้ง','ค่าที่กรอกอยู่นอกช่วงกราฟของเด็กวัยนี้ ขอชั่งน้ำหนักและวัดส่วนสูงซ้ำก่อนสรุปผล']
  :code==='good_growth'?['good','เติบโตดี สูงดีสมส่วน','เติบโตดีมาก ดูแลแบบนี้ต่อไป แล้วชั่งวัดอีกครั้งตามรอบ']
  :code==='needs_followup'?['refer','ควรให้เจ้าหน้าที่ดูต่อ','ขอให้เจ้าหน้าที่ช่วยประเมินซ้ำและแนะนำเรื่องอาหารอีกครั้ง']
  :['watch','เฝ้าดูการเติบโต','ขอให้ดูแลเรื่องอาหารและการเล่น แล้วชั่งวัดอีกครั้งตามรอบ'];
 const next=unknown?['ตรวจตัวเลขน้ำหนักและส่วนสูงที่กรอก ว่าสลับช่องหรือไม่','ชั่งและวัดซ้ำ แล้วบันทึกใหม่']
  :code==='needs_followup'?['แจ้งเจ้าหน้าที่ผู้ดูแลชุมชนให้ประเมินซ้ำ']:[];
 return {tone,headline,name,age:ageText(months),date:thaiDay(date),measures:[{value:weight,unit:'กก.',label:'น้ำหนัก',icon:'scale'},{value:height,unit:'ซม.',label:'ส่วนสูง',icon:'ruler'}],rows,next,
  readTo:'อ่านให้ผู้ปกครองฟัง',read:unknown?end:`วันนี้น้องมี${said.join(' ')} ${end}`,source:young?'เกณฑ์กรมอนามัย เด็ก 0–5 ปี':'เกณฑ์กรมอนามัย เด็ก 6–19 ปี'};
}

const DEV={gross_motor:'การเคลื่อนไหว',fine_motor_intelligence:'กล้ามเนื้อมัดเล็กและสติปัญญา',receptive_language:'การเข้าใจภาษา',expressive_language:'การใช้ภาษา',personal_social:'การช่วยเหลือตัวเองและสังคม'};
const DEV_ICON={gross_motor:'ball',fine_motor_intelligence:'puzzle',receptive_language:'ear',expressive_language:'talk',personal_social:'bear'};
export function developmentCard({domains,result,name,date}){
 const d=domains||{},watch=Object.keys(DEV).filter(k=>d[k]==='observation'),missing=Object.keys(DEV).some(k=>!['normal','observation'].includes(d[k]));
 return {tone:watch.length?'refer':missing?'none':'good',headline:watch.length?'ควรประเมินเพิ่มเติม':missing?'ยังประเมินไม่ครบ':'พัฒนาการสมวัยเบื้องต้น',name,age:ageText(result?.actual_age_months),date:thaiDay(date),measures:[],
  rows:Object.entries(DEV).map(([k,label])=>({icon:DEV_ICON[k],label,value:d[k]==='normal'?'ปกติ':d[k]==='observation'?'พบข้อสังเกต':'ไม่ได้ประเมิน',tone:d[k]==='normal'?'good':d[k]==='observation'?'refer':'none'})),
  sent:watch.length>0,next:[],readTo:'อ่านให้ผู้ปกครองฟัง',
  read:watch.length?`วันนี้ดูพัฒนาการของน้องแล้ว มีเรื่อง${watch.map(k=>DEV[k]).join(' และเรื่อง')}ที่อยากให้เจ้าหน้าที่ช่วยดูเพิ่ม ยังไม่ได้แปลว่าน้องผิดปกติ ระหว่างนี้ชวนน้องพูดคุย เล่น และทำกิจกรรมด้วยกันทุกวัน`
   :missing?'วันนี้ยังดูพัฒนาการของน้องไม่ครบทุกด้าน ขอนัดมาดูต่ออีกครั้ง':'วันนี้น้องมีพัฒนาการสมวัยทั้ง 5 ด้าน ชวนน้องพูดคุย เล่น และอ่านนิทานด้วยกันทุกวัน แล้วดูพัฒนาการอีกครั้งตามรอบ',
  source:'คัดกรองพัฒนาการเบื้องต้น 5 ด้าน'};
}

const ELDER=[['cognition','ความจำ','ความจำ'],['mobility','การเดินและการหกล้ม','การเดินและการหกล้ม'],['nutrition','การกินและน้ำหนัก','การกินอาหาร'],['vision','การมองเห็น','สายตา'],['hearing','การได้ยิน','การได้ยิน'],['depression','จิตใจ',''],['urinary','การกลั้นปัสสาวะ','การกลั้นปัสสาวะ'],['adl','กิจวัตรประจำวัน','การทำกิจวัตรประจำวัน'],['oral','ช่องปากและฟัน','ฟันและการเคี้ยว']];
const ELDER_ICON={cognition:'brain',mobility:'shoe',nutrition:'food',vision:'glasses',hearing:'ear',depression:'mood',urinary:'toilet',adl:'home',oral:'tooth'};
const CRISIS='อยู่เป็นเพื่อน อย่าให้อยู่คนเดียว แล้วโทรหาเจ้าหน้าที่ทันที ถ้าติดต่อไม่ได้โทรสายด่วนสุขภาพจิต 1323 หรือฉุกเฉิน 1669';
export function elderlyCard({results,name,date}){
 const by=results instanceof Map?results:new Map((results||[]).map(r=>[r.domain_code,r]));
 const found=ELDER.filter(([k])=>by.get(k)?.status==='observation'),missing=ELDER.filter(([k])=>!['normal','observation'].includes(by.get(k)?.status)).length;
 const crisis=[...by.values()].some(r=>r.status==='observation'&&r.checklist?.priority==='red'),heart=found.some(([k])=>k==='depression');
 const spoken=found.map(x=>x[2]).filter(Boolean);
 return {tone:crisis?'urgent':found.length?'refer':missing?'none':'good',headline:crisis?'ต้องแจ้งเจ้าหน้าที่ทันที':found.length?`ควรดูแลเพิ่ม ${found.length} เรื่อง`:missing?`ยังเหลืออีก ${missing} ด้าน`:'ปกติครบ 9 ด้าน',
  name,age:'',date:thaiDay(date),measures:[],
  rows:ELDER.map(([k,label])=>{const r=by.get(k),red=r?.status==='observation'&&r.checklist?.priority==='red';return {icon:ELDER_ICON[k],label,value:r?.status==='normal'?'ปกติ':red?'เร่งด่วน':r?.status==='observation'?'ควรดูแลเพิ่ม':'ยังไม่ได้ทำ',tone:r?.status==='normal'?'good':red?'urgent':r?.status==='observation'?'refer':'none',private:k==='depression'}}),
  sent:found.length>0,next:crisis?[CRISIS]:[],readTo:'อ่านให้ผู้สูงอายุฟัง',
  read:!found.length?(missing?'วันนี้ยังตรวจไม่ครบทุกด้าน ขอนัดมาทำต่ออีกครั้ง':'วันนี้ตรวจสุขภาพ 9 ด้านแล้ว ผลเบื้องต้นปกติทุกด้าน ขอให้กินอาหารครบ ขยับร่างกาย และพบปะเพื่อนบ้านสม่ำเสมอ')
   :`วันนี้ตรวจสุขภาพแล้ว ${spoken.length?`มีเรื่อง${spoken.join(' เรื่อง')} ที่อยากให้เจ้าหน้าที่ช่วยดูต่อ`:'อยากให้เจ้าหน้าที่แวะมาพูดคุยเพิ่ม'}${heart&&spoken.length?' และอยากให้แวะมาพูดคุยด้วย':''}${by.get('mobility')?.status==='observation'?' ระหว่างนี้ขอให้ระวังพื้นลื่นและลุกเดินช้า ๆ':''}`,
  source:'คัดกรองผู้สูงอายุ 9 ด้าน'};
}

export function moodCard({positive,sent,name,date}){
 return {tone:positive?'refer':'good',headline:positive?'ควรให้เจ้าหน้าที่คุยต่อ':'ไม่พบสัญญาณ',name,age:'',date:thaiDay(date),measures:[],rows:[{icon:'mood',label:'สุขภาพจิต 2 คำถาม',value:positive?'ควรคุยต่อ':'ไม่พบสัญญาณ',tone:positive?'refer':'good',private:true}],
  sent:Boolean(positive&&sent),next:[],readTo:'อ่านให้ฟัง',read:positive?'ขอบคุณที่เล่าให้ฟัง ช่วงนี้อาจมีเรื่องหนักใจ อยากให้เจ้าหน้าที่มาคุยด้วยอีกครั้ง ถ้าอยากคุยตอนนี้โทรสายด่วนสุขภาพจิต 1323 ได้ตลอด':'วันนี้ไม่พบสัญญาณเรื่องเศร้าหรือเบื่อหน่าย ถ้าวันหน้าไม่สบายใจ บอก อสม. หรือเจ้าหน้าที่ได้เสมอ',source:'แบบคัดกรอง 2Q'};
}

// Same limits as save_health_ncd_screening, so the card never disagrees with the saved record.
export function ncdCard(saved,person={}){
 const s=saved||{},sbp=num(s.sbp),dbp=num(s.dbp),glu=num(s.glucose_mg_dl),bmi=num(s.bmi),waist=num(s.waist_cm),pulse=num(s.pulse);
 const top=Math.max(sbp??0,num(s.sbp_first)??0,num(s.sbp_repeat)??0),low=Math.max(dbp??0,num(s.dbp_first)??0,num(s.dbp_repeat)??0);
 const dm=person.has_dm===true,ht=person.has_ht===true,known=s.known_ncd===true||dm||ht,rows=[],next=[],said=[];
 const add=(icon,label,amount,value,tone,speech,extra)=>{rows.push({icon,label,amount,value,tone,...extra});if(speech)said.push(speech)};
 const crisisBp=top>=180||low>=110,highBp=sbp>=140||dbp>=90;
 if(sbp!==null&&dbp!==null){
  const [v,t]=crisisBp?['สูงมาก','urgent']:highBp?['สูง','refer']:sbp>=130||dbp>=80?['เริ่มสูง','watch']:sbp<90||dbp<60?['ค่อนข้างต่ำ','watch']:['ปกติ','good'];
  add('refer','ความดัน',`${sbp}/${dbp}${num(s.sbp_repeat)!==null?' เฉลี่ย 2 ครั้ง':''}`,v,t,`ความดัน${v}`);
 }
 const fast=s.glucose_type==='fasting';
 if(glu===null)add('drop','น้ำตาลในเลือด','','ไม่ได้ตรวจ','none');
 else{
  const [v,t]=glu<70?['ต่ำ','urgent']:fast&&glu>=126?['สูง','refer']:!fast&&glu>=200?['สูงมาก','refer']
   :dm?(fast?['อยู่ในเป้าหมาย','good']:['ดูร่วมกับผลตามนัด','none'])
   :fast&&glu>=100?['เริ่มสูง','watch']:!fast&&glu>=110?['ควรตรวจซ้ำ','watch']:['ปกติ','good'];
  add('drop','น้ำตาลในเลือด',`${glu} ${fast?'อดอาหารแล้ว':'ไม่ได้อดอาหาร'}`,v,t,`น้ำตาล${v}`);
 }
 if(bmi!==null){const [v,t]=bmi<18.5?['ผอม','watch']:bmi<23?['สมส่วน','good']:bmi<25?['น้ำหนักเกิน','watch']:bmi<30?['อ้วน','watch']:['อ้วนมาก','refer'];add('scale','ดัชนีมวลกาย',bmi.toFixed(1),v,t,`รูปร่าง${v}`)}
 const limit=person.gender==='ชาย'?90:person.gender==='หญิง'?80:null;
 if(waist!==null&&limit)add('belt','รอบเอว',`${waist} ซม.`,waist>=limit?'เกินเกณฑ์':'ไม่เกินเกณฑ์',waist>=limit?'watch':'good',waist>=limit?'รอบเอวเกินเกณฑ์':'');
 const cv=s.cvd_risk_eligible?num(s.cvd_risk_percent):null;
 if(cv!==null)add('heart','เสี่ยงโรคหัวใจ',`ใน 10 ปี ${cv.toFixed(1)}%`,cv<10?'ต่ำ':cv<20?'ปานกลาง':cv<30?'สูง':'สูงมาก',cv<10?'good':cv<20?'watch':'refer',cv>=20?'ความเสี่ยงโรคหัวใจสูง':'');
 const habits=[s.smoker===true&&'สูบบุหรี่',s.alcohol_risk===true&&'ดื่มแอลกอฮอล์',s.exercise_sufficient===false&&'ออกกำลังกายน้อย'].filter(Boolean);
 if(pulse!==null)add('pulse','ชีพจร','',`${pulse} ครั้ง/นาที`,'none');
 add('shoe','พฤติกรรม','',habits.join(' · ')||'ดี',habits.length?'watch':'good');
 const mood=s.mental_2q_status==='assessed'&&s.mental_2q_result===true;
 if(s.mental_2q_status==='assessed')add('mood','สุขภาพจิต','',mood?'ควรคุยต่อ':'ไม่พบสัญญาณ',mood?'refer':'good','',{private:true});

 if(s.danger_symptoms)next.push('มีอาการอันตราย โทร 1669 ทันที');
 if(crisisBp)next.push('ให้นั่งพักแล้ววัดความดันซ้ำ และแจ้งเจ้าหน้าที่ทันที ถ้ามีเจ็บหน้าอก หอบ แขนขาอ่อนแรง พูดไม่ชัด หรือซึม โทร 1669');
 if(glu!==null&&glu<70)next.push('ตรวจน้ำตาลซ้ำและแจ้งเจ้าหน้าที่ทันที ถ้าใจสั่น เหงื่อออก ซึม หรือเรียกไม่ค่อยรู้ตัว โทร 1669');
 if(highBp&&!crisisBp)next.push(ht?'ความดันยังสูง ให้กินยาตามแพทย์สั่งและไปพบเจ้าหน้าที่ก่อนนัดเดิม':'นัดวัดความดันซ้ำกับเจ้าหน้าที่ ค่าวันนี้ยังไม่ได้แปลว่าเป็นโรค');
 if(glu!==null&&(fast?glu>=126:glu>=200))next.push(dm?'น้ำตาลยังสูง ให้กินยาตามแพทย์สั่งและไปพบเจ้าหน้าที่ก่อนนัดเดิม':'นัดตรวจเลือดยืนยันที่หน่วยบริการ ค่าวันนี้ยังไม่ได้แปลว่าเป็นโรค');
 else if(!dm&&!fast&&glu>=110)next.push('นัดตรวจน้ำตาลซ้ำหลังอดอาหาร 8 ชั่วโมง');
 if(mood)next.push('เจ้าหน้าที่จะติดต่อมาคุยเรื่องสุขภาพจิต ถ้าอยากคุยตอนนี้โทร 1323');
 if(cv!==null&&cv>=20)next.push('ให้เจ้าหน้าที่ช่วยวางแผนลดความเสี่ยงโรคหัวใจ');
 if(known&&!highBp&&!crisisBp&&!next.length)next.push('ไปตามนัดและกินยาต่อเนื่อง ผลดีวันนี้ไม่ได้แปลว่าหายแล้ว');
 const tips=[(top>=130||low>=80)&&'ลดเค็ม',((fast&&glu>=100)||glu>=110)&&'ลดหวาน',(bmi>=23||(limit&&waist>=limit))&&'คุมน้ำหนัก',s.exercise_sufficient===false&&'ขยับร่างกายให้มากขึ้น',s.smoker===true&&'เลิกบุหรี่',s.alcohol_risk===true&&'ลดเหล้า'].filter(Boolean);
 const urgent=s.severity==='urgent',alert=s.severity==='alert';
 const headline=urgent?'ต้องแจ้งเจ้าหน้าที่ทันที':alert?'ควรพบเจ้าหน้าที่':s.severity==='risk'?(mood?'ควรคุยกับเจ้าหน้าที่':known?'ดูแลโรคเดิมต่อเนื่อง':'มีเรื่องที่ควรดูแล'):s.severity==='normal'?(mood?'ควรคุยกับเจ้าหน้าที่':'ผลปกติ'):'ยังสรุปผลไม่ได้';
 const ending=urgent?'รอเจ้าหน้าที่ดูแลต่อทันที':alert?'ไปพบเจ้าหน้าที่เพื่อตรวจซ้ำ':known?'ไปตามนัดและกินยาต่อเนื่อง':'ตรวจอีกครั้งตามรอบ';
 return {tone:urgent?'urgent':alert||mood?'refer':s.severity==='risk'?'watch':s.severity==='normal'?'good':'none',headline,name:person.display_name,age:num(person.age_years)!==null?`อายุ ${person.age_years} ปี`:'',date:thaiDay(s.screened_on),measures:[],rows,
  sent:urgent||alert||mood,next,readTo:'อ่านให้ฟัง',read:`วันนี้${said.join(' ')} ขอให้${tips.length?`${tips.join(' ')} แล้ว`:''}${ending}`,source:'คัดกรองเบาหวาน ความดัน'};
}

function style(){
 if(document.getElementById('result-card-style'))return;
 const s=document.createElement('style');s.id='result-card-style';
 s.textContent=`.rc-overlay{position:fixed;inset:0;z-index:7700;background:linear-gradient(170deg,#8fdcff,#a5f0cd 45%,#fff3a8);overflow:auto;padding:14px 12px calc(18px + env(safe-area-inset-bottom))}
.rc-page{width:min(520px,100%);margin:auto;display:grid;gap:12px}
.rc-banner{padding:13px 16px;border-radius:18px;background:#00794f;color:#fff;font-weight:800;font-size:1.08rem;line-height:1.4}
.rc,.rc .good{--c:#075e3c;--b:#a9f2ca;--e:#35c98a;--t:#eafcf2;--h1:#2fd88f;--h2:#a4f5c8}.rc.watch,.rc .watch{--c:#5c3d00;--b:#ffdf5e;--e:#f2b600;--t:#fff8dc;--h1:#ffc928;--h2:#fff09a}.rc.refer,.rc .refer{--c:#6f2600;--b:#ffbd85;--e:#ff8a33;--t:#fff0e3;--h1:#ff9a47;--h2:#ffdc9c}.rc.urgent,.rc .urgent{--c:#8c0f16;--b:#ffb3b3;--e:#ef4444;--t:#ffecec;--h1:#ff7d7d;--h2:#ffd0c2}.rc.none,.rc .none{--c:#23465c;--b:#cfe6f5;--e:#86bcdb;--t:#eff8fd;--h1:#7fd0ff;--h2:#d3f0ff}
.rc{overflow:hidden;border-radius:26px;background:#fff;border:3px solid var(--e);box-shadow:0 12px 30px #0b4d3a33;color:#17352e;font-size:1.05rem;line-height:1.45}
.rc-i{display:inline-block;flex:none;width:44px;height:44px;background:url('${SPRITE}') 0 0/700% 400% no-repeat}
.rc-top{padding:14px 16px 18px;background:linear-gradient(150deg,var(--h1),var(--h2));color:var(--c)}
.rc-meta{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;align-items:center;font-size:.95rem;font-weight:700}.rc-meta b{padding:4px 13px;border-radius:99px;background:#fff}
.rc-head{display:grid;grid-template-columns:84px minmax(0,1fr);gap:13px;align-items:center;margin-top:12px}.rc-face{display:grid;place-items:center;width:84px;height:84px;border-radius:50%;background:#fff;box-shadow:0 5px 14px #0002}.rc-face .rc-i{width:64px;height:64px}
.rc-head h2{margin:0;color:var(--c);font-size:1.5rem;line-height:1.25}.rc-head p{margin:3px 0 0;font-weight:700;color:#17352e;overflow-wrap:anywhere}
.rc-body{display:grid;gap:14px;padding:14px 13px 18px}
.rc-measures{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.rc-measures div{display:grid;justify-items:center;padding:10px 6px;border-radius:20px;background:linear-gradient(160deg,#8ed6ff,#d4f0ff);text-align:center}.rc-measures div:nth-child(even){background:linear-gradient(160deg,#ffb0d4,#ffe2ef)}.rc-measures strong{font-size:1.75rem;line-height:1.2}.rc-measures small{font-size:.98rem;color:#24403a}
.rc-rows{display:grid;gap:8px;margin:0;padding:0;list-style:none}.rc-rows li{display:flex;gap:9px;align-items:center;padding:7px 9px 7px 7px;border-radius:18px;background:var(--t);border-left:6px solid var(--e)}.rc-rows span{flex:1;min-width:0;font-weight:700;line-height:1.3}.rc-rows small{display:block;font-size:.92rem;font-weight:500;color:#3a514b}.rc-rows b{max-width:48%;padding:6px 12px;border-radius:14px;background:var(--b);color:var(--c);text-align:center;line-height:1.3}
.rc-read,.rc-next{padding:13px 15px 15px;border-radius:20px;background:linear-gradient(160deg,#b7ecff,#dcfbe9);font-size:1.13rem;line-height:1.65}.rc-read strong,.rc-next strong{display:flex;gap:8px;align-items:center;margin-bottom:4px;color:#07527a}.rc-next{background:var(--t);border:2px solid var(--e)}.rc-next strong{color:var(--c)}.rc-next ul{margin:0;padding-left:22px}.rc-next li+li{margin-top:6px}
.rc-foot{font-size:.88rem;color:#3f554f;text-align:center}
.rc-actions{display:grid;gap:9px}.rc-actions button{min-height:60px;border-radius:20px;border:2px solid #00794f;background:#fff;color:#075e3c;font:inherit;font-weight:900;font-size:1.05rem;cursor:pointer}.rc-actions .rc-done{background:#00794f;color:#fff;font-size:1.18rem}.rc-actions button:focus-visible{outline:4px solid #ffb300;outline-offset:2px}.rc-pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:9px}`;
 document.head.append(s);
}

export function resultCardHtml(m){
 style();
 return `<article class="rc ${m.tone}" data-result-card><div class="rc-top"><div class="rc-meta"><b>${PILL}</b><span>${esc(m.date)}</span></div><div class="rc-head"><span class="rc-face" aria-hidden="true">${icon(m.tone)}</span><div><h2>${esc(m.headline)}</h2>${[m.name,m.age].filter(Boolean).map(x=>`<p>${esc(x)}</p>`).join('')}</div></div></div><div class="rc-body">
${m.next.length?`<div class="rc-next"><strong>${icon('todo')}สิ่งที่ต้องทำ</strong><ul>${m.next.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}
${m.measures.length?`<div class="rc-measures">${m.measures.map(x=>`<div>${icon(x.icon)}<strong>${esc(x.value)}${x.unit?` <small>${esc(x.unit)}</small>`:''}</strong><small>${esc(x.label)}</small></div>`).join('')}</div>`:''}
<ul class="rc-rows">${m.rows.map(r=>`<li class="${r.tone}">${icon(r.icon)}<span>${esc(r.label)}${r.amount?`<small>${esc(r.amount)}</small>`:''}</span><b>${esc(r.value)}</b></li>`).join('')}</ul>
<div class="rc-read"><strong>${icon('read')}${esc(m.readTo)}</strong>${esc(m.read)}</div>
<div class="rc-foot">${esc(m.source)} · ไม่ใช่การวินิจฉัยโรค</div></div></article>`;
}

function lines(ctx,text,width){
 const parts=globalThis.Intl?.Segmenter?[...new Intl.Segmenter('th',{granularity:'word'}).segment(String(text))].map(x=>x.segment):String(text).split(/(\s+)/);
 const out=[];let line='';
 for(const p of parts){if(line&&ctx.measureText(line+p).width>width){out.push(line.trim());line=p.trimStart()}else line+=p}
 if(line.trim())out.push(line.trim());return out;
}
// The picture leaves out the name and anything about mental health: it may be passed on.
export function resultCardCanvas(m,sprite){
 const W=1080,c=document.createElement('canvas'),x=c.getContext('2d'),font=(s,b=500)=>`${b} ${s}px system-ui, sans-serif`;
 const color={good:['#075e3c','#a9f2ca','#eafcf2','#35c98a'],watch:['#5c3d00','#ffdf5e','#fff8dc','#ffd23f'],refer:['#6f2600','#ffbd85','#fff0e3','#ffa257'],urgent:['#8c0f16','#ffb3b3','#ffecec','#ff8f8f'],none:['#23465c','#cfe6f5','#eff8fd','#8fd6ff']};
 const pic=(k,left,top,size)=>{const i=ICONS.indexOf(k),n=sprite?.width/7;if(sprite&&i>=0)x.drawImage(sprite,i%7*n,Math.floor(i/7)*n,n,n,left,top,size,size)};
 const rows=m.rows.filter(r=>!r.private),hidden=rows.length<m.rows.length;
 // A headline that rests on mental health would give it away, so rate only what is shown.
 const rank=['none','good','watch','refer','urgent'],shownTone=hidden?rows.reduce((t,r)=>rank.indexOf(r.tone)>rank.indexOf(t)?r.tone:t,'none'):m.tone;
 const title=hidden?{none:'ผลคัดกรองสุขภาพ',good:'ผลปกติ',watch:'มีเรื่องที่ควรดูแล',refer:'ควรพบเจ้าหน้าที่',urgent:'ต้องพบเจ้าหน้าที่ทันที'}[shownTone]:m.headline;
 const read=hidden?m.read.replace(/ และอยากให้แวะมาพูดคุยด้วย| ?อยากให้เจ้าหน้าที่แวะมาพูดคุยเพิ่ม/g,''):m.read;
 x.font=font(38);const text=lines(x,read,W-180),grid=Math.ceil(m.measures.length/2)*170,H=300;
 c.width=W;c.height=H+40+grid+rows.length*112+text.length*58+230;
 const box=(l,t,w,h,fill)=>{x.fillStyle=fill;x.beginPath();x.roundRect?x.roundRect(l,t,w,h,28):x.rect(l,t,w,h);x.fill()};
 x.fillStyle='#fff';x.fillRect(0,0,W,c.height);x.fillStyle=color[shownTone][3];x.fillRect(0,0,W,H);
 x.fillStyle='#fff';x.beginPath();x.arc(160,150,100,0,7);x.fill();pic(shownTone,80,70,160);
 x.fillStyle=color[shownTone][0];x.font=font(32,700);x.fillText(`${PILL} · ${m.date}`,295,110,W-350);x.font=font(60,800);x.fillText(title,295,195,W-350);
 let y=H+40;
 m.measures.forEach((v,i)=>{const left=50+(i%2)*500,t=y+Math.floor(i/2)*170;box(left,t,480,150,i%2?'#ffc4de':'#a8e0ff');pic(v.icon,left+20,t+27,96);x.fillStyle='#17352e';x.font=font(54,800);x.fillText(`${v.value} ${v.unit}`,left+135,t+72,325);x.font=font(30);x.fillText(v.label,left+135,t+118,325)});
 y+=grid;
 for(const r of rows){const k=color[r.tone];box(50,y,W-100,100,k[2]);pic(r.icon,66,y+10,80);x.fillStyle='#17352e';x.font=font(36,700);x.fillText(r.label,165,y+(r.amount?46:63),460);if(r.amount){x.font=font(28);x.fillText(r.amount,165,y+82,460)}box(640,y+16,372,68,k[1]);x.fillStyle=k[0];x.font=font(34,800);x.textAlign='center';x.fillText(r.value,826,y+62,345);x.textAlign='left';y+=112}
 box(50,y+10,W-100,text.length*58+50,'#c4f1f7');x.fillStyle='#17352e';x.font=font(38);y+=70;for(const l of text){x.fillText(l,90,y);y+=58}
 x.fillStyle='#3f554f';x.font=font(28);x.fillText(`${m.source} · ไม่ใช่การวินิจฉัยโรค`,70,y+50,W-140);
 return c;
}
async function share(m,button,note){
 button.disabled=true;note.textContent='';
 try{
  const sprite=new Image();sprite.src=SPRITE;const ready=await sprite.decode().then(()=>sprite,()=>null);
  const blob=await new Promise(ok=>resultCardCanvas(m,ready).toBlob(ok,'image/png'));if(!blob)throw Error('no image');
  const file=new File([blob],`result-${Date.now()}.png`,{type:'image/png'});
  if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'ผลคัดกรองสุขภาพ'});
  else{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);note.textContent='บันทึกรูปลงเครื่องแล้ว'}
 }catch(e){if(e?.name!=='AbortError')note.textContent='ส่งรูปไม่สำเร็จ กรุณาลองอีกครั้ง'}
 finally{button.disabled=false}
}
// Full-screen card shown once a save is confirmed. extra: [{label,onClick}].
// The record is already saved here: a card that cannot be drawn must never look like a failed save.
export function showResultCard(build,options={}){
 try{return drawCard(build(),options)}
 catch(e){console.warn('[result card]',e);document.querySelector('.rc-overlay')?.remove();options.onDone?.();return null}
}
function drawCard(m,{doneLabel='กลับไปรายชื่อ',onDone,extra=[]}){
 document.querySelector('.rc-overlay')?.remove();
 const o=document.createElement('div'),before=document.body.style.overflow,focus=document.activeElement;
 o.className='rc-overlay';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-label','ผลการคัดกรอง');
 o.innerHTML=`<div class="rc-page"><div class="rc-banner" role="status">✓ บันทึกผลแล้ว${m.sent?' · แจ้งเจ้าหน้าที่แล้ว':''}</div>${resultCardHtml(m)}<div class="rc-actions"><button type="button" class="rc-done">${esc(doneLabel)}</button><div class="rc-pair">${extra.map((e,i)=>`<button type="button" data-rc-extra="${i}">${esc(e.label)}</button>`).join('')}${m.rows.some(r=>!r.private)?'<button type="button" data-rc-share>ส่งรูปผล (ไม่มีชื่อ)</button>':''}</div><div class="rc-foot" data-rc-note role="status"></div></div></div>`;
 const close=next=>{if(!o.isConnected)return;o.remove();document.body.style.overflow=before;if(focus?.isConnected)focus.focus?.({preventScroll:true});next?.()};
 o.querySelector('.rc-done').onclick=()=>close(onDone);
 o.querySelectorAll('[data-rc-extra]').forEach(b=>b.onclick=()=>close(extra[Number(b.dataset.rcExtra)].onClick));
 const picture=o.querySelector('[data-rc-share]');if(picture)picture.onclick=()=>share(m,picture,o.querySelector('[data-rc-note]'));
 o.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.stopPropagation();close(onDone);return}
  if(e.key!=='Tab')return;
  const b=[...o.querySelectorAll('button:not(:disabled)')],first=b[0],last=b.at(-1);
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
 });
 document.body.append(o);document.body.style.overflow='hidden';o.querySelector('.rc-done').focus({preventScroll:true});o.scrollTop=0;
 return o;
}
