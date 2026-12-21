const $=id=>document.getElementById(id);
const number=new Intl.NumberFormat("th-TH");
const num=v=>Number.isFinite(v)&&v>=0?number.format(v):"ไม่มีข้อมูล";
const time=v=>v&&!Number.isNaN(Date.parse(v))?new Intl.DateTimeFormat("th-TH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Bangkok"}).format(new Date(v)):"ไม่ทราบ";
const metricGroups=[
 ["ความปลอดภัยและการใช้งาน","#edf0ff","login",[["enabled","บัญชีเปิดใช้งาน","◉"],["active","บัญชีที่เริ่มเซสชัน","●"],["success","เซสชันที่ยังพบหลักฐาน","✓"],["workers","บัญชีที่บันทึกกิจกรรมงาน","✎"]]],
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
 if(!trend.length)return;
 const title=el("h3","เซสชันที่พบรายวัน"); title.id="trendTitle";
 const hint=el("p","แตะวันที่หรือใช้ปุ่มลูกศรซ้าย–ขวาเพื่อดูยอด","data-note");
 const selected=el("p",null,"trend-selection");selected.setAttribute("role","status");
 const bars=el("ol",null,"trend-bars");bars.setAttribute("role","list");bars.setAttribute("aria-labelledby",title.id);
 const max=Math.max(1,...trend.map(x=>x.success||0));let current=0;
 const buttons=trend.map((x,i)=>{
  const row=el("li",null,"trend-slot"),button=el("button",null,"trend-day"),bar=el("span",null,"trend-bar");
  const label=localDay(x.day)+" · "+num(x.success)+" เซสชัน";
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
 if(!u){panel.append(el("p","ยังอ่านประวัติไม่ได้ กรุณาลองใหม่","data-note"));return;}panel.append(el("p",u.sourceNote??"สถิติเฉพาะหลักฐานที่ระบบเก็บได้ ไม่ใช่ยอดการเข้าใช้งานทั้งหมด","data-note"));
const stats=el("dl",null,"usage-extra");
stats.append(el("dt","ยืนยัน LINE ที่พบ"),el("dd",num(u.lineConfirmed)));
for(const [label,v] of [["รายการ LINE เข้าไม่สำเร็จ (รายการ)",u.lineFailedRows],["ล็อกอินอีเมลไม่สำเร็จ (ช่วง)",u.emailFailureWindows]])stats.append(el("dt",label),el("dd",u.failureScopeAvailable===false?"แยกรายชุมชนไม่ได้":num(v)));
panel.append(stats,el("p","แสดงเฉพาะรายการ LINE และช่วงอีเมลที่ระบบยังเก็บอยู่ ไม่ใช่จำนวนครั้งทั้งหมด และไม่ควรนำสองค่ามาบวกกัน","data-note"));
const trend=Array.isArray(u.trend)?u.trend:[],actions=Array.isArray(u.actions)?u.actions:[];
renderTrend(panel,trend);
const exact=el("details",null,"trend-detail");exact.append(el("summary","ดูตัวเลขรายวัน"),dataTable("ตัวเลขในช่วงที่เลือก",["วันที่","บัญชีเริ่มเซสชัน","เซสชันที่พบ","บัญชีบันทึกกิจกรรมงาน","เหตุการณ์งาน"],trend.map(x=>[localDay(x.day),num(x.active),num(x.success),num(x.workers),num(x.actions)])));panel.append(exact,dataTable("ประเภทกิจกรรมงานในช่วงที่เลือก",["กิจกรรม","เหตุการณ์"],actions.map(x=>[x.label,num(x.count)])));
if(u.activityNote)panel.append(el("p",u.activityNote,"data-note"));
}
function renderTasks(panel,tasks){if(!Array.isArray(tasks))return;panel.append(dataTable("งานตามประเภท · ภาพล่าสุด",["ประเภทงาน","เป้าหมาย","เสร็จ","บางส่วน","ยังไม่เริ่ม"],tasks.map(x=>[x.task_label,num(x.target),num(x.complete),num(x.partial),num(x.due)])));}

export async function mountAdminDashboard(api,{demo=false,returnURL=null}={}){
 const notice=$("notice"), dash=$("dashboard"), form=$("filters"), dialog=$("details"), comm=form.elements.community, more=$("more"), quick=$("quickActions"), detailRange=$("detailRange");
 let requestNo=0, detailNo=0, offset=0, pageFilter=null, kind=null;
 function deny(){++requestNo;++detailNo;if(dialog.open)dialog.close();$("detailItems").replaceChildren();detailRange.textContent="";quick.replaceChildren();quick.hidden=true;$("sections").replaceChildren();$("rows").replaceChildren();$("jobs").replaceChildren();dash.hidden=true;notice.textContent="หน้านี้สำหรับ Admin ที่เปิดใช้งานเท่านั้น";}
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
   const renderedFilter=Object.freeze({...flt,activityRange:m.activityRange});
   const shortcuts=[];
   for(const [id,title] of [["work.pending","ดูงานค้าง"],["houses.unlinked","ดูบ้านยังไม่ผูก อสม."]]){
    if(!detailAllowed(m,id))continue;
    const button=el("button",title);button.type="button";button.setAttribute("aria-haspopup","dialog");
    button.onclick=()=>open(id,title,renderedFilter);shortcuts.push(button);
   }
   quick.replaceChildren(...shortcuts);quick.hidden=!shortcuts.length;
   comm.replaceChildren(new Option("ทุกชุมชน",""),...(m.communities??[]).map(c=>new Option(c.label,c.id)));comm.value=flt.community;
   $("fresh").textContent="รายงานงานล่าสุด "+time(m.generatedAt);
   const groups=metricGroups.map(([name,color,base,metrics])=>{const panel=el("section",null,"panel"), cards=el("div",null,"cards");panel.append(el("h2",name),cards);
    for(const [key,label,icon] of metrics){const id=base+"."+key, active=detailAllowed(m,id);const card=el(active?"button":"div",null,"card");if(active){card.type="button";card.onclick=()=>open(id,label,renderedFilter);}card.style.setProperty("--card",color);const sym=el("span",icon,"icon");sym.setAttribute("aria-hidden","true");card.append(sym,el("span",label),el("strong",num(m[base]?.[key]),"value"));if(id==="work.complete"&&Number.isFinite(m.work?.complete)&&Number.isFinite(m.work?.target)&&m.work.target>0&&m.work.complete<=m.work.target){card.append(el("small",new Intl.NumberFormat("th-TH",{style:"percent",maximumFractionDigits:1}).format(m.work.complete/m.work.target)+" ของเป้าหมาย"));}cards.append(card);}
    if(base==="login")renderUsage(panel,m.usage,renderedFilter.activityRange);if(base==="work")renderTasks(panel,m.work?.tasks);return panel;});$("sections").replaceChildren(...groups);
   $("rows").replaceChildren(...(m.rows??[]).map(r=>{const tr=el("tr");tr.append(el("th",r.label));tr.firstChild.scope="row";for(const [key,k,label] of [["target","work.target","เป้าหมาย"],["complete","work.complete","เสร็จแล้ว"],["partial","work.partial","งานบางส่วน"],["due","work.due","ยังไม่เริ่ม"],["total","houses.total","บ้านทั้งหมด"],["linked","houses.linked","ผูก อสม."],["unlinked","houses.unlinked","ยังไม่ผูก อสม."],["check_registry","houses.check_registry","บ้านรอตรวจทะเบียน"]]){const td=el("td");if(detailAllowed(m,k)&&Number.isFinite(r[key])){const btn=el("button",num(r[key]));btn.type="button";btn.setAttribute("aria-label",r.label+" · "+label+" · "+num(r[key]));btn.onclick=()=>open(k,r.label+" · "+label,{...renderedFilter,community:r.id});td.append(btn);}else td.textContent=num(r[key]);tr.append(td);}return tr;}));
   $("jobs").replaceChildren(...(m.jobs??[]).map(j=>el("li",j.label+" · "+({success:"สำเร็จ",failed:"ไม่สำเร็จ",running:"กำลังประมวลผล",unknown:"ยังไม่มีผลรอบนี้"}[j.status]??(demo?j.status:"ไม่ทราบ"))+" · "+time(j.at))));if(!(m.jobs??[]).length)$("jobs").append(el("li","ไม่มีข้อมูล"));
   for(const ctl of [form.elements.days,form.elements.start,form.elements.end])ctl.disabled=m.dateAvailable!==true&&!demo;dash.hidden=false;notice.textContent=demo?"ต้นแบบ · ข้อมูลสมมติเท่านั้น":"ดูอย่างเดียว · เฉพาะ Admin";
  }catch(e){if(seq!==requestNo)return;if(e?.status===401||e?.status===403)deny();else notice.textContent=e?.status===400?"เลือกช่วงย้อนหลังไม่เกิน 93 วัน และไม่เกินวันนี้":"โหลดข้อมูลสรุปไม่สำเร็จ กรุณาลองใหม่";}
  finally{form.querySelector("button").disabled=false;}
 }
 form.addEventListener("submit",e=>{e.preventDefault();void refresh();});await refresh();
}


