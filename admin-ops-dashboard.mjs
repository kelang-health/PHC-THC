const $=id=>document.getElementById(id);
const number=new Intl.NumberFormat("th-TH");
const num=v=>Number.isFinite(v)&&v>=0?number.format(v):"ไม่มีข้อมูล";
const time=v=>v&&!Number.isNaN(Date.parse(v))?new Intl.DateTimeFormat("th-TH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Bangkok"}).format(new Date(v)):"ไม่ทราบ";
const metricGroups=[
 ["การเข้าใช้งาน","#edf0ff","login",[["enabled","บัญชีเปิดใช้งาน","◉"],["active","บัญชีที่เข้าระบบ","●"],["success","การเข้าสู่ระบบที่ตรวจพบ","✓"],["workers","บัญชีที่บันทึกงาน","✎"]]],
 ["งานและเป้าหมาย","#e1f8eb","work",[["target","เป้าหมาย (งาน)","◎"],["complete","เสร็จ (งาน)","✓"],["partial","บางส่วน (งาน)","◐"],["due","ยังไม่เริ่ม (งาน)","⏱"]]],
 ["บ้านและผู้รับผิดชอบ","#fff2d9","houses",[["total","บ้านทั้งหมด","⌂"],["linked","ผูก อสม. แล้ว","↔"],["unlinked","ยังไม่ผูก อสม.","!"],["check_registry","รอตรวจทะเบียนบ้าน","?"]]]
];
const el=(tag,txt,klass)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(klass)n.className=klass;return n;};
function dataTable(label,headers,rows){const block=el("section",null,"breakdown");block.append(el("h3",label));if(!rows.length){block.append(el("p","ไม่มีข้อมูล"));return block;}const wrap=el("div",null,"tablewrap");wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label",label);const table=el("table",null,"usage-table"),head=el("thead"),hr=el("tr"),body=el("tbody");for(const label of headers){const th=el("th",label);th.scope="col";hr.append(th);}head.append(hr);for(const cells of rows){const tr=el("tr");for(let i=0;i<cells.length;i++){const td=el(i===0?"th":"td",cells[i]);if(i===0)td.scope="row";tr.append(td);}body.append(tr);}table.append(head,body);wrap.append(table);block.append(wrap);return block;}
function localDay(s){return typeof s==="string"&&/^\d{4}-\d\d-\d\d$/.test(s)&&!Number.isNaN(Date.parse(s))?new Intl.DateTimeFormat("th-TH",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Bangkok"}).format(new Date(s)):String(s??"ไม่มีข้อมูล");}
function rangeLabel(r){
 return r?.p_start&&r?.p_end?"ช่วงข้อมูล: "+localDay(r.p_start)+(r.p_end===r.p_start?"":" – "+localDay(r.p_end))+" (เวลาไทย)":"";
}
function renderTrend(panel,trend){
 if(trend.length<2)return; // one day needs no chart
 const title=el("h3","การเข้าสู่ระบบรายวัน"); title.id="trendTitle";
 const hint=el("p","แตะวันที่หรือใช้ปุ่มลูกศรซ้าย–ขวาเพื่อดูยอด","data-note");
 const selected=el("p",null,"trend-selection");selected.setAttribute("role","status");
 const bars=el("ol",null,"trend-bars");bars.setAttribute("role","list");bars.setAttribute("aria-labelledby",title.id);
 const max=Math.max(1,...trend.map(x=>x.success||0));let current=0;
 const buttons=trend.map((x,i)=>{
  const row=el("li",null,"trend-slot"),button=el("button",null,"trend-day"),bar=el("span",null,"trend-bar");
  const label=localDay(x.day)+" · "+num(x.success)+" ครั้ง";
  button.type="button";button.setAttribute("aria-label",label);button.setAttribute("aria-pressed","false");button.tabIndex=-1;
  bar.setAttribute("aria-hidden","true");bar.style.setProperty("--pct",Math.max(0,(x.success||0)/max*100)+"%");
  button.append(bar,el("span",String(x.day).slice(-2),"trend-day-label"));
  button.addEventListener("click",()=>pick(i,false));
  button.addEventListener("keydown",e=>{
   let next;
   if(e.key==="ArrowLeft")next=Math.max(0,i-1);else if(e.key==="ArrowRight")next=Math.min(trend.length-1,i+1);
   else if(e.key==="Home")next=0;else if(e.key==="End")next=trend.length-1;else return;
   e.preventDefault();pick(next,true);
  });
  row.append(button);bars.append(row);return button;
 });
 function pick(i,focus){
  buttons[current].tabIndex=-1;buttons[current].setAttribute("aria-pressed","false");current=i;
  buttons[i].tabIndex=0;buttons[i].setAttribute("aria-pressed","true");
  selected.textContent=buttons[i].getAttribute("aria-label");
  if(focus)buttons[i].focus();
 }
 pick(0,false);panel.append(title,hint,selected,bars);
}
function renderUsage(panel,u,activityRange){
 if(rangeLabel(activityRange))panel.append(el("p",rangeLabel(activityRange),"data-note"));
 if(!u){panel.append(el("p","ยังอ่านประวัติไม่ได้ กรุณาลองใหม่","data-note"));return;}const notes=[u.sourceNote??"สถิติเฉพาะหลักฐานที่ระบบเก็บได้ ไม่ใช่ยอดการเข้าใช้งานทั้งหมด","แสดงเฉพาะรายการ LINE และช่วงอีเมลที่ระบบยังเก็บอยู่ ไม่ใช่จำนวนครั้งทั้งหมด และไม่ควรนำสองค่ามาบวกกัน",u.activityNote].filter(Boolean);
const stats=el("dl",null,"usage-extra");
stats.append(el("dt","ยืนยัน LINE ที่พบ"),el("dd",num(u.lineConfirmed)));
for(const [label,v] of [["รายการ LINE เข้าไม่สำเร็จ (รายการ)",u.lineFailedRows],["ล็อกอินอีเมลไม่สำเร็จ (ช่วง)",u.emailFailureWindows]])stats.append(el("dt",label),el("dd",u.failureScopeAvailable===false?"แยกรายชุมชนไม่ได้":num(v)));
panel.append(stats);
const trend=Array.isArray(u.trend)?u.trend:[],actions=Array.isArray(u.actions)?u.actions:[];
renderTrend(panel,trend);
const exact=el("details",null,"trend-detail");exact.append(el("summary","ดูตัวเลขรายวัน"),dataTable("ตัวเลขในช่วงที่เลือก",["วันที่","บัญชีที่เข้าระบบ","การเข้าสู่ระบบ","บัญชีที่บันทึกงาน","จำนวนที่บันทึก"],trend.map(x=>[localDay(x.day),num(x.active),num(x.success),num(x.workers),num(x.actions)])));panel.append(exact,dataTable("ประเภทกิจกรรมงานในช่วงที่เลือก",["กิจกรรม","จำนวน"],actions.map(x=>[x.label,num(x.count)])));
const how=el("details",null,"trend-detail");how.append(el("summary","ตัวเลขนี้นับอย่างไร"),...notes.map(n=>el("p",n,"data-note")));panel.append(how);
}
function renderTasks(panel,tasks){if(!Array.isArray(tasks))return;panel.append(dataTable("งานตามประเภท · ภาพล่าสุด",["ประเภทงาน","เป้าหมาย","เสร็จ","บางส่วน","ยังไม่เริ่ม"],tasks.map(x=>[x.task_label,num(x.target),num(x.complete),num(x.partial),num(x.due)])));}

const percent=new Intl.NumberFormat("th-TH",{style:"percent",maximumFractionDigits:1});
export const share=r=>Number.isFinite(r?.complete)&&r.target>0&&r.complete<=r.target?r.complete/r.target:null;
// Lowest share first; communities without a target go last.
export const byShare=rows=>[...(rows??[])].sort((a,b)=>(share(a)??2)-(share(b)??2)||String(a.label).localeCompare(String(b.label),"th"));
const ruleNames={
 population_out_of_scope_active:"ประชากรนอกเกณฑ์ที่ยังเปิดใช้งาน",duplicate_active_volunteer_pid:"PID อสม. ซ้ำในหลายบัญชี",orphan_house_assignment:"บ้านผูกกับ อสม. ที่ไม่มีในทะเบียน",account_locked:"บัญชีถูกล็อกเพราะใส่รหัสผิดซ้ำ",
 secdef_anon_or_public_execute:"คำสั่งในฐานข้อมูลที่คนทั่วไปเรียกได้",secdef_missing_fixed_search_path:"คำสั่งในฐานข้อมูลที่ตั้งค่าไม่ครบ",admin_secdef_guard_missing:"คำสั่งผู้ดูแลที่ไม่ตรวจสิทธิ์",security_definer_views_public_schema:"ตารางมุมมองที่ข้ามการตรวจสิทธิ์",
 performance_connection_pressure:"การเชื่อมต่อฐานข้อมูลใกล้เต็ม",performance_lock_wait:"งานในฐานข้อมูลรอกัน",performance_long_query:"คำสั่งในฐานข้อมูลทำงานนาน",performance_cron_failure:"งานอัตโนมัติไม่สำเร็จ",performance_cron_stuck:"งานอัตโนมัติค้าง",performance_monitor_latency:"ระบบตรวจทำงานช้า",cloud_sync_stale:"ข้อมูลไม่ได้ซิงค์นาน"
};
export const ruleName=key=>ruleNames[key]??"เรื่องอื่นที่ระบบตรวจพบ";
// A daily round is late only after its time plus 30 minutes.
export function roundState(r,now=new Date()){
 if(r.status==="failed")return {late:true,text:"ไม่สำเร็จ"};
 if(r.status==="success")return {late:false,text:"สำเร็จ"};
 if(r.status==="running")return {late:false,text:"กำลังประมวลผล"};
 const [h,m]=String(r.time??"").split(":").map(Number),clock=new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone:"Asia/Bangkok"}).format(now).split(":").map(Number);
 const late=Number.isFinite(h)&&clock[0]*60+clock[1]>h*60+m+30;
 return {late,text:late?"ไม่พบผลของวันนี้":"ยังไม่ถึงรอบ"};
}
export function attentionItems(m,now=new Date()){
 const a=m.attention,items=[],add=(level,title,note,kind,extra)=>items.push({level,title,note,kind,...extra});
 for(const r of a?.rounds??[]){const s=roundState(r,now);if(s.late)add("high",r.label+" "+s.text,"ตัวเลขในหน้านี้อาจไม่เป็นปัจจุบัน",null);}
 for(const x of a?.security?.alerts??[]){
  const mine=x.rule==="orphan_house_assignment";
  add("high",ruleName(x.rule)+" "+num(x.count)+(mine?" หลัง":" รายการ"),"พบจากการตรวจอัตโนมัติ · ทั้งระบบ",mine?"houses.check_registry":null,mine?{whole:true}:{});
 }
 if(a?.pending>0)add("high","คำขอสมาชิกรอตรวจ "+num(a.pending)+" ราย","ตรวจได้ที่หน้าแรกของเว็บแอป",null);
 if(a?.requests?.waiting>0)add(a.requests.over7>0?"high":"mid","คำขอสมาชิกที่ยังไม่จบ "+num(a.requests.waiting)+" ราย",a.requests.over7>0?"เกิน 7 วัน "+num(a.requests.over7)+" ราย · เก่าสุด "+localDay(String(a.requests.oldest).slice(0,10)):"ยังไม่เกิน 7 วัน","requests.waiting");
 const pending=(m.work?.due??0)+(m.work?.partial??0);
 if(pending>0){const low=byShare(m.rows)[0],s=share(low);add("mid","งานที่ยังไม่เสร็จ "+num(pending)+" งาน",(m.rows?.length>1&&s!=null)?"น้อยที่สุด: "+low.label+" เสร็จ "+percent.format(s):"","work.pending");}
 for(const x of systemLines(m.extra?.system))if(x.warn)add("high",x.text,"ดูที่สุขภาพระบบด้านล่าง",null);
 if(m.houses?.unlinked>0)add("mid","บ้านยังไม่ผูก อสม. "+num(m.houses.unlinked)+" หลัง","","houses.unlinked");
 return items;
}
const signed=n=>n===0?"เท่าเดิม":(n>0?"+":"−")+num(Math.abs(n));
// Compares the latest morning total with exact earlier days; a day without a record shows a dash.
export function trendRows(rows){
 return [["ncd35","คัดกรอง NCD"],["ncd","คัดกรอง NCD"],["elderly9","ผู้สูงอายุ 9 ด้าน"],["growth","น้ำหนัก/ส่วนสูง"],["child_development","พัฒนาการเด็ก"]].flatMap(([metric,label])=>{
  const of=back=>rows.find(x=>x.metric===metric&&x.back===back),now=of(0);if(!now)return [];
  const gap=back=>{const old=of(back);return old?signed(now.complete-old.complete):"–";},s=share(now);
  return [[label,num(now.complete),gap(1),gap(7),s==null?"–":percent.format(s)]];
 });
}
// Community totals are kept since a known day; say when a full seven-day comparison starts.
export function trendStart(progress){
 const since=Date.parse(progress?.since??""),day=Date.parse(progress?.day??"");
 return day-since<7*864e5?"เริ่มเก็บยอดแยกชุมชน "+localDay(progress.since)+" · เทียบครบ 7 วันได้ตั้งแต่ "+localDay(new Date(since+7*864e5).toISOString().slice(0,10)):"";
}
function renderWorkTrend(panel,extra){
 const rows=trendRows(extra?.trend??[]),start=trendStart(extra?.progress);if(!rows.length)return;
 panel.append(dataTable("แนวโน้มงานที่เสร็จ",["ประเภทงาน","เสร็จ","เทียบเมื่อวาน","เทียบ 7 วันก่อน","% เสร็จ"],rows),
  el("p","ยอดประจำวันที่ "+localDay(extra.trend.find(x=>x.back===0).day)+" · ยอดลดลงได้เมื่อมีคนย้ายหรือพ้นเกณฑ์","data-note"));
 if(start)panel.append(el("p",start,"data-note"));
}
function actionBox(title,note,onOpen){
 const box=el(onOpen?"button":"div",null,"todo mid"),text=el("span",null,"todo-text");text.append(el("strong",title));if(note)text.append(el("small",note));box.append(text);
 if(onOpen){box.type="button";box.setAttribute("aria-haspopup","dialog");box.append(el("span","ดูรายชื่อ ›","todo-go"));box.onclick=onOpen;}
 return box;
}
function renderGps(panel,gps,allowed,open,flt){
 if(!gps?.total)return;
 const head=el("h3","พิกัดบ้าน"),rate="มีพิกัดแล้ว "+percent.format((gps.total-gps.missing)/gps.total);head.className="sub";
 panel.append(head,gps.missing>0?actionBox("บ้านไม่มีพิกัด "+num(gps.missing)+" หลัง",rate,allowed("houses.no_gps")?()=>open("houses.no_gps","บ้านไม่มีพิกัด",flt):null):el("p","✓ บ้านทุกหลังมีพิกัด","check-line ok"));
}
const planBytes=500e6; // Supabase Free database size
export function systemLines(sys){
 if(!sys)return [];
 const lines=[],d=sys.database,n=sys.notices;
 if(d?.bytes>0){const s=d.bytes/planBytes;lines.push({warn:s>=.8,text:"ฐานข้อมูล "+num(Math.round(d.bytes/1e6))+" จาก 500 MB ("+percent.format(s)+")"+(s>=.8?" · ใกล้เต็ม":"")});}
 if(n){const bad=(n.failed??0)+(n.stuck??0);lines.push({warn:bad>0,text:"แจ้งเตือน 7 วัน · ส่งแล้ว "+num(n.sent??0)+(bad?" · ไม่สำเร็จหรือค้าง "+num(bad):" · ไม่มีรายการค้าง")});}
 return lines;
}
function renderAttention(m,allowed,open,flt){
 const panel=el("section",null,"panel attention");panel.append(el("h2","ต้องจัดการวันนี้"));
 if(m.attention===null)panel.append(el("p","อ่านคำขอสมาชิกและผลตรวจความปลอดภัยไม่ได้ กรุณากดแสดงผลอีกครั้ง","data-note"));
 const items=attentionItems(m),list=el("ul");
 for(const x of items){
  const can=x.kind&&allowed(x.kind),li=el("li"),box=el(can?"button":"div",null,"todo "+x.level),text=el("span",null,"todo-text");
  text.append(el("strong",x.title));if(x.note)text.append(el("small",x.note));
  box.append(el("span",x.level==="high"?"ด่วน":"ติดตาม","todo-tag"),text);
  if(can){box.type="button";box.setAttribute("aria-haspopup","dialog");box.append(el("span","ดูรายชื่อ ›","todo-go"));box.onclick=()=>open(x.kind,x.title,x.whole?{...flt,community:""}:flt);}
  li.append(box);list.append(li);
 }
 panel.append(items.length?list:el("p",m.attention?"✓ ไม่มีเรื่องที่ต้องจัดการ":"","all-clear"));
 return panel;
}
function renderSafety(m,allowed,open,flt){
 const a=m.attention,panel=el("section",null,"panel");panel.append(el("h2","ความปลอดภัยและบัญชี"));
 if(!a){panel.append(el("p","ยังอ่านผลตรวจไม่ได้ กรุณาลองใหม่","data-note"));return panel;}
 const s=a.security??{},alerts=s.alerts??[],line=el("p",null,"check-line "+(alerts.length?"warn":"ok"));
 line.textContent=!s.checked?"ยังไม่มีผลตรวจอัตโนมัติใน 7 วันที่ผ่านมา":alerts.length?"ตรวจอัตโนมัติ "+num(s.checked)+" เรื่อง · พบ "+num(alerts.length)+" เรื่องที่ต้องดู":"✓ ตรวจอัตโนมัติ "+num(s.checked)+" เรื่อง · ปกติทั้งหมด";
 if(!s.checked)line.className="check-line warn";
 panel.append(line);
 if(alerts.length){const ul=el("ul",null,"alerts");for(const x of alerts)ul.append(el("li",ruleName(x.rule)+" · "+num(x.count)));panel.append(ul);}
 if(s.at)panel.append(el("p","ตรวจล่าสุด "+time(s.at)+" · ครอบคลุมทั้งระบบ ไม่แยกชุมชน","data-note"));
 const idle=a.accounts??{};
 if(idle.idle>0){
  panel.append(actionBox("บัญชีที่ควรทบทวน "+num(idle.idle)+" บัญชี","ไม่พบการใช้งานเกิน 30 วัน"+(idle.never>0?" · ไม่เคยเข้าระบบ "+num(idle.never):"")+(idle.privileged>0?" · เป็นผู้ดูแลหรือเจ้าหน้าที่ "+num(idle.privileged):""),allowed("accounts.idle")?()=>open("accounts.idle","บัญชีที่ไม่พบการใช้งานเกิน 30 วัน",flt):null));
 }else panel.append(el("p","✓ ทุกบัญชีมีการใช้งานใน 30 วันที่ผ่านมา","check-line ok"));
 return panel;
}

export async function mountAdminDashboard(api,{demo=false,returnURL=null}={}){
 const notice=$("notice"), dash=$("dashboard"), form=$("filters"), dialog=$("details"), comm=form.elements.community, more=$("more"), detailRange=$("detailRange");
 let requestNo=0, detailNo=0, offset=0, pageFilter=null, kind=null;
 function deny(){++requestNo;++detailNo;if(dialog.open)dialog.close();$("detailItems").replaceChildren();detailRange.textContent="";$("attention").replaceChildren();$("sections").replaceChildren();$("safety").replaceChildren();$("rows").replaceChildren();$("jobs").replaceChildren();dash.hidden=true;notice.textContent="หน้านี้สำหรับ Admin ที่เปิดใช้งานเท่านั้น";}
 if(!api||typeof api.summary!=="function"||typeof api.detail!=="function"){deny();return;}
 if(returnURL){try{const u=new URL(returnURL,location.href);if(u.origin===location.origin&&u.pathname===new URL("./index.html",location.href).pathname)document.querySelector(".back").href=u.href;}catch{}}
 const detailAllowed=(m,k)=>m.drilldowns?.includes(k);
 function filter(){const days=form.elements.days.value;const start=form.elements.start.value,end=form.elements.end.value;return {days:days==="custom"?"custom":Number(days),community:comm.value,...(days==="custom"?{start,end}:{})};}
 form.elements.days.addEventListener("change",()=>{$("customStart").hidden=$("customEnd").hidden=form.elements.days.value!=="custom";});
 function open(k,label,flt){kind=k;pageFilter=Object.freeze({...flt});offset=0;$("detailTitle").textContent=label;
  const range=k.startsWith("login.")?rangeLabel(pageFilter.activityRange):"";
  detailRange.textContent=range;detailRange.hidden=!range;
  $("detailItems").replaceChildren();if(!dialog.open)dialog.showModal();void next();
 }
 async function next(){
  const x=++detailNo;more.disabled=true;more.hidden=true;$("detailStatus").textContent="กำลังโหลด…";
  try{const res=await api.detail({kind,...pageFilter,offset,limit:30});if(x!==detailNo||!dialog.open)return;
   const items=Array.isArray(res?.items)?res.items.slice(0,30):[];
   items.forEach(i=>$("detailItems").append(el("li",[i.label,i.community,i.owner,i.status].filter(Boolean).join(" · "))));
   offset+=items.length;
   const hasWorkCounts=Number.isFinite(res?.taskTotal)&&Number.isFinite(res?.peopleTotal);
   $("detailStatus").textContent=hasWorkCounts
    ? `${num(res.taskTotal)} งาน / ${num(res.peopleTotal)} คน · แสดง ${num(offset)} คน`+(res.readAt?" · รายชื่อปัจจุบัน ณ "+time(res.readAt)+" อาจต่างจากยอดรอบรายงาน":"")
    : offset?"แสดง "+num(offset)+" รายการ":"ไม่พบรายการ";
   more.hidden=!(res?.hasMore&&items.length);
  }catch(e){if(x===detailNo){if(e?.status===401||e?.status===403)deny();else $("detailStatus").textContent=e?.status===400&&kind?.startsWith("login.")?"ช่วงเดิมอาจเกิน 93 วันที่ระบบรองรับแล้ว กรุณาปิดและกดแสดงผลใหม่":"โหลดรายละเอียดไม่สำเร็จ ลองปิดแล้วเปิดอีกครั้ง";}}finally{if(x===detailNo)more.disabled=false;}
 }
 more.addEventListener("click",next);dialog.addEventListener("close",()=>{++detailNo;$("detailItems").replaceChildren();});
 async function refresh(){
  const flt=filter();if(flt.days==="custom"&&(!flt.start||!flt.end||flt.end<flt.start||Date.parse(flt.end)-Date.parse(flt.start)>92*864e5)){notice.textContent="เลือกช่วงวันที่ให้ถูกต้อง ไม่เกิน 93 วัน";return;}
  const seq=++requestNo;form.querySelector("button").disabled=true;notice.textContent="กำลังโหลดข้อมูลสรุป…";
  try{const m=await api.summary(flt);if(seq!==requestNo)return;
   if(m?.authorized!==true){deny();return;}
   const renderedFilter=Object.freeze({...flt,communityLabel:(m.communities??[]).find(c=>c.id===flt.community)?.label??"",activityRange:m.activityRange});
   comm.replaceChildren(new Option("ทุกชุมชน",""),...(m.communities??[]).map(c=>new Option(c.label,c.id)));comm.value=flt.community;
   $("fresh").textContent="รายงานงานล่าสุด "+time(m.generatedAt);
   const allowed=k=>detailAllowed(m,k);$("attention").replaceChildren(renderAttention(m,allowed,open,renderedFilter));
   const groups=metricGroups.map(([name,color,base,metrics])=>{const panel=el("section",null,"panel"), cards=el("div",null,"cards");panel.append(el("h2",name),cards);
    for(const [key,label,icon] of metrics){const id=base+"."+key, active=detailAllowed(m,id);const card=el(active?"button":"div",null,"card");if(active){card.type="button";card.onclick=()=>open(id,label,renderedFilter);}card.style.setProperty("--card",color);const sym=el("span",icon,"icon");sym.setAttribute("aria-hidden","true");card.append(sym,el("span",label),el("strong",num(m[base]?.[key]),"value"));if(id==="work.complete"&&Number.isFinite(m.work?.complete)&&Number.isFinite(m.work?.target)&&m.work.target>0&&m.work.complete<=m.work.target){card.append(el("small",percent.format(m.work.complete/m.work.target)+" ของเป้าหมาย"));}cards.append(card);}
    if(base==="login")renderUsage(panel,m.usage,renderedFilter.activityRange);if(base==="work"){renderTasks(panel,m.work?.tasks);renderWorkTrend(panel,m.extra);}if(base==="houses")renderGps(panel,m.extra?.gps,allowed,open,renderedFilter);return panel;});$("sections").replaceChildren(groups[1],groups[2]);$("safety").replaceChildren(renderSafety(m,allowed,open,renderedFilter),groups[0]);
   const gains=m.extra?.progress?.rows??{},showGain=Object.keys(gains).length>0;$("gainHead").hidden=!showGain;
   $("rows").replaceChildren(...byShare((m.rows??[]).map(r=>({...r,no_gps:m.extra?.gps?.rows?.[r.id]}))).map(r=>{const tr=el("tr"),s=share(r),rate=el("td",null,"rate"+(s!=null&&s<.8?" low":""));tr.append(el("th",r.label));tr.firstChild.scope="row";rate.append(el("strong",s==null?"–":percent.format(s)));if(s!=null){const bar=el("span",null,"rate-bar");bar.setAttribute("aria-hidden","true");bar.style.setProperty("--pct",s*100+"%");rate.append(bar);}tr.append(rate);if(showGain)tr.append(el("td",Number.isFinite(gains[r.id])?signed(gains[r.id]):"–"));for(const [key,k,label] of [["target","work.target","เป้าหมาย"],["complete","work.complete","เสร็จแล้ว"],["partial","work.partial","งานบางส่วน"],["due","work.due","ยังไม่เริ่ม"],["total","houses.total","บ้านทั้งหมด"],["linked","houses.linked","ผูก อสม."],["unlinked","houses.unlinked","ยังไม่ผูก อสม."],["check_registry","houses.check_registry","บ้านรอตรวจทะเบียน"],["no_gps","houses.no_gps","บ้านไม่มีพิกัด"]]){const td=el("td");if(detailAllowed(m,k)&&Number.isFinite(r[key])){const btn=el("button",num(r[key]));btn.type="button";btn.setAttribute("aria-label",r.label+" · "+label+" · "+num(r[key]));btn.onclick=()=>open(k,r.label+" · "+label,{...renderedFilter,community:r.id});td.append(btn);}else td.textContent=num(r[key]);tr.append(td);}return tr;}));
   const rounds=m.attention?.rounds??[];$("jobs").replaceChildren(...rounds.map(j=>el("li",j.label+" · "+roundState(j).text+(j.at?" · "+time(j.at):""))));if(!rounds.length)$("jobs").append(el("li","อ่านผลรอบรายงานไม่ได้"));
   const system=systemLines(m.extra?.system);$("jobs").append(...(system.length?system.map(x=>el("li",x.text,x.warn?"warn":null)):[el("li","อ่านขนาดฐานข้อมูลและการแจ้งเตือนไม่ได้")]));
   for(const ctl of [form.elements.days,form.elements.start,form.elements.end])ctl.disabled=m.dateAvailable!==true&&!demo;dash.hidden=false;notice.textContent=demo?"ต้นแบบ · ข้อมูลสมมติเท่านั้น":"ดูอย่างเดียว · เฉพาะ Admin";
  }catch(e){if(seq!==requestNo)return;if(e?.status===401||e?.status===403)deny();else notice.textContent=e?.status===400?"เลือกช่วงย้อนหลังไม่เกิน 93 วัน และไม่เกินวันนี้":"โหลดข้อมูลสรุปไม่สำเร็จ กรุณาลองใหม่";}
  finally{form.querySelector("button").disabled=false;}
 }
 form.addEventListener("submit",e=>{e.preventDefault();void refresh();});await refresh();
}


