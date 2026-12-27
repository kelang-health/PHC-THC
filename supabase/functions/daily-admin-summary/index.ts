import {createHash,timingSafeEqual} from 'node:crypto';
const digest=(value:string)=>createHash('sha256').update(value).digest();
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json; charset=utf-8"}});
const formatTime=(value)=>value?new Intl.DateTimeFormat("th-TH",{timeZone:"Asia/Bangkok",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(value)):"ไม่พบ";
const clock=(date)=>Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).formatToParts(date).filter(x=>x.type!=="literal").map(x=>[x.type,x.value]));
// Open work of the whole area, totals only. Left out when the database part is not installed or did not answer in time.
const digestLines=(d)=>{
 const part=(key,label,unit)=>Number.isFinite(d?.[key])?[label+" "+d[key]+" "+unit]:[];
 const line=(icon,parts)=>parts.length?[icon+" "+parts.join(" / ")]:[];
 return [
  ...line("📋 งานที่ต้องตามตอนนี้:",[...part("urgent","เร่งด่วน","เรื่อง"),...part("overdue","เลยกำหนด","งาน"),...part("today","ครบกำหนดวันนี้","งาน")]),
  ...line("🗺️ บ้านและข้อมูล:",[...part("no_volunteer","ไม่มีผู้ดูแล","หลัง"),...part("coord_missing","ไม่มีพิกัด","หลัง"),...part("review_open","รอเจ้าหน้าที่ตรวจ","เรื่อง")]),
 ];
};
function renderSummary(s,period,digest=null){
 const value=(key)=>Number(s[key]||0);
 const ncdOk=s.ncd_ok!==false;
 const growth=(read,p="")=>"ชั่งน้ำหนักและวัดส่วนสูง "+read(p+"measured")+" คน / เฝ้าระวัง "+read(p+"monitor")+" / ควรติดตาม "+read(p+"needs_followup")+" / นอกช่วงกราฟ "+read(p+"reference_unavailable");
 const nightly=s.nightly||{};
 const stamp=new Intl.DateTimeFormat("th-TH",{timeZone:"Asia/Bangkok",dateStyle:"medium"}).format(new Date(s.as_of));
 const lines=[
 "☁️ OSM Cloud — สรุป "+(period==="noon"?"12:00":"18:00")+" น.",
 "📅 "+stamp+" · ยอดวันนี้ถึง "+formatTime(s.as_of)+" น.",
 "🏠 เพิ่มบ้านภาคสนามยืนยันแล้ว "+value("houses_added")+" หลัง",
 "👥 คำขอสมาชิกเชื่อมสำเร็จวันนี้ "+value("members_completed")+" คน",
 ncdOk?"🩺 คัดกรอง NCD อายุ 35+ วันนี้ "+value("ncd_screened")+" คน":"🩺 คัดกรอง NCD: ⚠️ ยอดรอตรวจสอบ ดูยอดในรายงานรอบถัดไป",
 "⚠️ พบผิดปกติวันนี้: NCD "+(ncdOk?value("ncd_abnormal")+" คน":"รอตรวจสอบ")+" / ผู้สูงอายุ 9 ด้าน "+value("elderly_abnormal")+" คน",
 ...(s.ncd_urgent!=null?[(value("ncd_urgent")+value("elderly_urgent")>0?"🚨":"🟢")+" ระดับเร่งด่วนวันนี้: NCD "+value("ncd_urgent")+" คน / ผู้สูงอายุ "+value("elderly_urgent")+" คน"]:[]),
 ...(s.child_quarter_start ? [
 "🧒 พัฒนาการเด็กวันนี้ ประเมินครบ "+value("child_screened")+" คน / ต้องประเมินต่อ "+value("child_follow")+" คน",
 "📊 พัฒนาการสะสมตั้งแต่ "+new Intl.DateTimeFormat("th-TH",{timeZone:"Asia/Bangkok",dateStyle:"medium"}).format(new Date(s.child_quarter_start||s.as_of))+" ประเมินครบ "+value("child_q_screened")+" คน / เคยพบว่าต้องประเมินต่อ "+value("child_q_follow")+" คน",
 ] : []),
 ...(s.growth_measured!=null ? [
 "⚖️ โภชนาการวันนี้ "+growth(value,"growth_"),
 "📊 โภชนาการสะสมไตรมาสนี้ "+growth(value,"growth_q_"),
 ] : []),
 "⏳ งานค้างทั้งหมด: บ้าน "+value("pending_houses")+" คำขอ / สมาชิก "+value("pending_members")+" คำขอ",
 ...digestLines(digest),
 ];

 if(period==="noon"&&s.late_since){
   const late=[["บ้าน","late_houses","หลัง"],["สมาชิก","late_members","คน"],["คัดกรอง NCD","late_ncd_screened","คน"],["ผิดปกติ NCD","late_ncd_abnormal","คน"],["ผู้สูงอายุผิดปกติ","late_elderly_abnormal","คน"],["พัฒนาการเด็ก","late_child_screened","คน"],["ชั่งวัดเด็ก","late_growth_measured","คน"]]
     .filter(x=>value(x[1])>0).map(x=>x[0]+" "+value(x[1])+" "+x[2]);
   lines.push("🌙 เพิ่มเติมของเมื่อวานหลัง "+formatTime(s.late_since)+" น.: "+(late.length?late.join(" / "):"ไม่มี")+(ncdOk?"":" (NCD รอตรวจสอบ)"));
 }
 if(period==="evening"){
   if(s.noon_baseline){
     const delta=(key)=>{const n=value(key)-Number(s.noon_baseline[key]||0);return (n>=0?"+":"")+n;};
     lines.push("🕛 เปลี่ยนจากรอบเที่ยง: บ้าน "+delta("houses_added")+" / สมาชิกเชื่อมสำเร็จ "+delta("members_completed")+(ncdOk&&s.noon_baseline.ncd_ok!==false?" / คัดกรอง NCD "+delta("ncd_screened")+" / ผิดปกติ NCD "+delta("ncd_abnormal"):" / NCD เทียบไม่ได้")+" / ผู้สูงอายุ "+delta("elderly_abnormal"));
     lines.push(s.noon_baseline.child_screened!=null && s.noon_baseline.child_follow!=null
       ? "🧒 เทียบเที่ยง ประเมินครบ "+delta("child_screened")+" / ต้องประเมินต่อ "+delta("child_follow")
       : "🧒 ยังไม่มียอดพัฒนาการรอบเที่ยงสำหรับเทียบ");
     if(s.growth_measured!=null) lines.push(["measured","monitor","needs_followup","reference_unavailable"].every(k=>s.noon_baseline["growth_"+k]!=null)
       ? "⚖️ โภชนาการเทียบเที่ยง "+growth(delta,"growth_")
       : "⚖️ ยังไม่มียอดโภชนาการรอบเที่ยงสำหรับเทียบ");
   }else lines.push("🕛 ไม่มีรายงานเที่ยงที่ส่งสำเร็จสำหรับเทียบยอด");
 }
 lines.push("⚙️ ประมวลผลกลางคืน: "+(nightly.status==="success"?"✅ สำเร็จ "+formatTime(nightly.finished_at)+" น.":nightly.status==="missing"?"⚠️ ไม่พบผลประมวลผล":"⚠️ "+String(nightly.status)));
 lines.push("ℹ️ ผิดปกติ NCD รวมกลุ่มเสี่ยง/ต้องติดตาม; ผู้สูงอายุมีอย่างน้อย 1 ด้านให้ติดตาม");
 lines.push("นับคนไม่ซ้ำภายในแต่ละกลุ่ม; คนเดียวอาจอยู่ได้หลายกลุ่ม");
 lines.push("🔎 ดูรายละเอียดและติดตามรายบุคคลใน OSM Cloud","🤖 รายงานอัตโนมัติ");
 return lines.join("\n");
}
async function handler(req){
 if(req.method!=="POST")return json({error:"METHOD_NOT_ALLOWED"},405);
 // Configure CRON_SECRET in Edge secrets and the database scheduler's Vault.
 const expected=Deno.env.get('CRON_SECRET');
 const supplied=req.headers.get('x-cron-secret') || req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
 if(!expected || !supplied || !timingSafeEqual(digest(expected),digest(supplied)))return json({error:'UNAUTHORIZED'},401);
 const url=Deno.env.get("SUPABASE_URL")||"";
 const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
 const bot=Deno.env.get("TELEGRAM_BOT_TOKEN")||"";
 const chats=[...new Set((Deno.env.get("TELEGRAM_ADMIN_CHAT_IDS")||"").split(",").map(x=>x.trim()).filter(Boolean))];
 if(!url||!key)return json({error:"SERVER_CONFIG_MISSING"},503);
 let body={};try{body=await req.json();}catch{return json({error:'INVALID_JSON'},400);}
 const privileged=req.headers.get("authorization")==="Bearer "+key;
 const dryRun=body.dry_run===true||body.test===true;
 if((dryRun||body.test===true)&&!privileged)return json({error:"FORBIDDEN"},403);
 const now=new Date(),c=clock(now),hour=Number(c.hour),minute=Number(c.minute);
 const period=body.period==="noon"||body.period==="morning"?"noon":"evening";
 if(!dryRun&&(hour!==(period==="noon"?12:18)||minute>20))return json({ok:true,skipped:"outside_delivery_window",period});
 async function rpc(name,args={},signal=undefined){
   const r=await fetch(url+"/rest/v1/rpc/"+name,{signal,method:"POST",headers:{"apikey":key,"authorization":"Bearer "+key,"content-type":"application/json"},body:JSON.stringify(args)});
   if(!r.ok)throw new Error("RPC_"+name+"_"+r.status);
   return r.json();
 }
 const openWork=()=>rpc("prb_admin_digest_v294",{},AbortSignal.timeout(4000)).catch(()=>null);
 try{
   if(dryRun){const s=await rpc("telegram_summary_metrics_20261016");return json({ok:true,dry_run:true,period,text:renderSummary(s,period,await openWork()),snapshot:s});}
   if(!bot||!chats.length)return json({error:"TELEGRAM_CONFIG_MISSING"},503);
   const claim=await rpc("telegram_summary_delivery_20261016",{p_period:period,p_action:"claim"});
   if(claim.skipped)return json({ok:true,skipped:claim.skipped,period});
   if(!claim.snapshot)throw new Error("SNAPSHOT_MISSING");
   const text=renderSummary(claim.snapshot,period,await openWork());
   if(text.length>3900)throw new Error("MESSAGE_TOO_LONG");
   const delivered=new Set(claim.delivered_chat_ids||[]);
   let sent=0;
   try{
     for(const chat of chats){
       if(delivered.has(chat))continue;
       const r=await fetch("https://api.telegram.org/bot"+bot+"/sendMessage",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chat,text,disable_web_page_preview:true})});
       const result=await r.json();
       if(!r.ok||result.ok!==true)throw new Error("TELEGRAM_"+r.status);
       await rpc("telegram_summary_delivery_20261016",{p_period:period,p_action:"recipient_sent",p_chat_id:chat});
       sent++;
     }
     await rpc("telegram_summary_delivery_20261016",{p_period:period,p_action:"complete"});
   }catch(e){
     await rpc("telegram_summary_delivery_20261016",{p_period:period,p_action:"failed",p_error:String(e).slice(0,200)});
     throw e;
   }
   return json({ok:true,period,chats_sent:sent,summary_date:claim.snapshot.day});
 }catch(e){console.error("SUMMARY_FAILED",String(e));return json({error:"SUMMARY_FAILED"},502);}
}
Deno.serve(handler);
