// Plain Thai for volunteers and community leaders. Admins keep the clinical short forms.
export const simpleRole=()=>['user','staff'].includes(globalThis.window?.__PHC_SHARED_RUNTIME_V2035__?.profile?.role);
const day=v=>new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(v+'T00:00:00Z'));
const QUARTER={1:'ม.ค.–มี.ค.',4:'เม.ย.–มิ.ย.',7:'ก.ค.–ก.ย.',10:'ต.ค.–ธ.ค.'};
const WORDS=[
 [/รายชื่อ «ยังอยู่ในกำหนด» จาก J-Report[^\n]*/,'คนที่ผลคัดกรองสูง ต้องวัดซ้ำที่บ้านก่อนครบกำหนด'],
 [/คิวเบาหวานใช้ DTX[^\n]*/,'เมื่อเจาะน้ำตาลซ้ำแล้ว เจ้าหน้าที่จะตรวจทานผลและนัดตรวจเลือดที่หน่วยบริการหากจำเป็น'],
 [/มีโรคเดิม DM \+ HT แล้ว · ไม่อยู่ในเป้าหมายคัดกรอง DM\/HT ซ้ำ/,'เป็นเบาหวานและความดันสูงอยู่แล้ว · ไม่ต้องคัดกรองซ้ำ'],
 [/มี DM \+ HT เดิม · ต้องตรวจ/,'เป็นเบาหวานและความดันสูงอยู่แล้ว · ต้องตรวจ'],
 [/มี HT เดิม · ต้องคัดกรอง DM/,'เป็นความดันสูงอยู่แล้ว · ต้องตรวจเบาหวาน'],
 [/มี DM เดิม · ต้องคัดกรอง HT/,'เป็นเบาหวานอยู่แล้ว · ต้องตรวจความดัน'],
 [/ยังคงอยู่ในฐานประชากร[^\n]*/,'ดูแลต่อเนื่องตามนัดของหน่วยบริการ'],
 [/ตรวจสอบ NCD ที่บันทึกในปีงบประมาณนี้/,'ตรวจแล้ว ให้ระบบเช็กอีกครั้ง'],
 [/NCD Screening ก่อน/,'ตรวจเบาหวาน ความดันก่อน'],[/NCD Screening เสร็จแล้ว/,'ตรวจเบาหวาน ความดันเสร็จแล้ว'],
 [/NCD Screening/,'คัดกรองเบาหวาน ความดัน'],[/มีข้อมูล NCD แล้ว/,'ตรวจเบาหวาน ความดันแล้ว'],
 [/ความดัน \(Home BP\)/,'ความดัน'],[/เบาหวาน \(DTX ซ้ำหลังอดอาหาร\)/,'เบาหวาน'],[/ส่วนเจ้าหน้าที่\/FPG/,'สำหรับเจ้าหน้าที่'],
 [/Home BP ?/,'วัดความดันที่บ้าน'],[/เจาะ DTX ?/,'เจาะน้ำตาลปลายนิ้ว'],[/DTX ซ้ำ/,'เจาะน้ำตาลซ้ำ'],[/\bDTX\b ?/,'น้ำตาลปลายนิ้ว'],[/\bFPG\b ?/,'ตรวจน้ำตาลในเลือดที่หน่วยบริการ'],
 [/(เปิดคัดกรอง|ต้องคัดกรอง) (?=DM|HT)/,'$1'],[/DM \+ HT|DM\/HT/,'เบาหวานและความดัน'],[/\bDM\b/,'เบาหวาน'],[/\bHT\b/,'ความดันสูง'],[/\bNCD\b/,'เบาหวาน ความดัน'],
 [/งานที่โหลดแล้ว/,'เรื่อง']
];
export function plainWords(text){
 let out=String(text??'');
 for(const [from,to] of WORDS)out=out.replace(new RegExp(from.source,'g'),to);
 return out.replace(/ไตรมาส (1|4|7|10)\/(\d{4})/g,(_,m,y)=>`รอบ ${QUARTER[m]} ${Number(y)+543}`)
  .replace(/(?<!\d)\d{4}-\d{2}-\d{2}(?![\dT])/g,v=>Number.isNaN(Date.parse(v))?v:day(v));
}
export const plain=text=>simpleRole()?plainWords(text):text;
// Text only: field names, values and handlers stay as they are.
export function plainDom(root){
 if(!root||!simpleRole())return;
 const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 for(let n=walk.nextNode();n;n=walk.nextNode()){
  if(n.parentElement?.closest('style,script,textarea'))continue;
  const next=plainWords(n.data);if(next!==n.data)n.data=next;
 }
}
