// What the screenings found: work -> group -> people -> home. A chair sees the community; a volunteer sees the houses in their own care.
// Words and groups are the ones the summary picture already uses. No level is worked out here, and people have no ranking.
import {FLAGS,add,dayText,el,fill,keyFor,me,num,openSheet,rpc,say,scopeOf,scopeText,share,sharedCall,timeText,troubleText} from './prb-core-v294.mjs?v=2.0.312';
import {DOMAINS,JOBS,OVERVIEW,RESULTS} from './summary-picture-v279.mjs?v=2.0.312';
import {openHouse} from './prb-today-v294.mjs?v=2.0.312';
import {openPersonHistory} from './prb-person-v294.mjs?v=2.0.312';
const PAGE=30,GREY='#9aa6ba',NAMES=Object.fromEntries(DOMAINS.map(d=>[d[0],d[1]]));
const NOTE={child_development:'นับเด็กที่ครบช่วงวัยประเมินในไตรมาสนี้',elderly9:'1 คนพบได้มากกว่า 1 ด้าน',growth:'ผลครั้งล่าสุดของแต่ละคน',ncd:'นับอายุ ณ 1 ม.ค. ของปีงบ ผลครั้งล่าสุดของแต่ละคน ไม่ใช่การวินิจฉัยโรค'};
// Words the volunteers asked for. "refer" is only what the system already marked urgent; no level is made here.
const GOOD=RESULTS.elderly9[0].groups[0][2],BAD=RESULTS.elderly9[0].groups[1][2],WATCH=RESULTS.growth[0].groups[1][2];
const NINE=[['clear','ปกติทั้ง 9 ด้าน',GOOD],['found','เสี่ยง ให้เฝ้าระวัง',WATCH],['refer','ส่งต่อเจ้าหน้าที่ (เร่งด่วน)',BAD],['partial','ยังตรวจไม่ครบ',GREY,1]];
const THREE=[['normal','ปกติ',GOOD],['observation','เสี่ยง',WATCH],['refer','ส่งต่อ',BAD]];
const paint=(node,name,value)=>{node.style[name]=value;return node;};
const icon=i=>paint(el('i',{class:'prb-job-icon','aria-hidden':'true'}),'backgroundPosition',`${i*100/7}% 0`);
// first: open one work at once. where: 'community' (the chair's own button) or the view chosen on the overview page.
export async function open(first='',where=''){
 const p=await me();if(!['staff','user'].includes(p?.role))return;
 const chair=p.role==='staff',at=chair&&where?{scope:where,pid:null}:scopeOf(p),wide=at.scope==='community';
 const s=openSheet(wide?'วิเคราะห์ผลคัดกรองชุมชน':at.scope==='volunteer'?'ผลคัดกรองของ อสม. ที่เลือก':'ผลคัดกรองบ้านที่ฉันดูแล',{note:'เห็นเฉพาะ'+(wide?'ชุมชนที่ท่านดูแล'+(p.community?' · '+p.community:''):scopeText(p,at))}),args={p_scope:at.scope,p_owner_pid:at.pid};
 if(!FLAGS.serverReady)return add(s.body,say('empty','ต้องเปิดใช้ส่วนฐานข้อมูลก่อน จึงยังไม่มีตัวเลขให้แสดง'));
 let d=null;
 const count=(job,item,g)=>d.rows.reduce((n,r)=>n+(r[0]===job&&r[1]===item&&(g==null||r[2]===g)?Number(r[3]):0),0);
 const done=job=>`มีผลแล้ว ${num(count(job,'progress','screened'))} จาก ${num(count(job,'progress'))} คน`;
 // Diabetes and blood pressure each have their own target; the other cards share the target of the work.
 const own=item=>{const k={bp:'target_ht',dm:'target_dm'}[item],of=k?count('ncd',k):0;return of?el('p',{class:'prb-count',data:{own:item},text:`ตรวจแล้ว ${num(count('ncd',k,'screened'))} จาก ${num(of)} คน`}):null;};
 async function run(){
  fill(s.body,say('wait','กำลังรวมผลคัดกรอง…'));
  try{d=await sharedCall(keyFor(p,at,'results'),()=>rpc('prb_results_v294',args),60000);if(s.open){jobs();if(first&&RESULTS[first]){groups(first);first='';}}}catch(e){if(s.open)fill(s.body,say('bad',troubleText(e),run));}
 }
 function jobs(){
  fill(s.body,el('p',{class:'prb-count',text:`ผลตั้งแต่ ${dayText(d.since)} · ข้อมูล ณ ${timeText(d.as_of)}`}),
   el('div',{class:'prb-jobs'},...OVERVIEW.map(k=>el('button',{type:'button',class:'prb-pick prb-job',data:{job:k},onclick:()=>groups(k)},icon(JOBS[k].icon),el('span',{},el('b',{text:JOBS[k].name}),el('br'),count(k,'progress')?done(k):'ไม่มีกลุ่มเป้าหมายในรอบนี้')))),
   el('p',{class:'prb-note',text:'ใช้วางแผนเยี่ยมบ้าน มีชื่อและผลตรวจของคนในชุมชน โปรดอย่าถ่ายภาพหน้าจอส่งต่อ'}),
   chair&&at.scope!=='volunteer'?el('button',{type:'button',class:'prb-btn wide',data:{resultScope:wide?'self':'community'},text:wide?'ดูเฉพาะบ้านที่ฉันดูแล':'ดูทั้งชุมชน',onclick(){s.close();open('',wide?'self':'community');}}):null);
 }
 // Groups with nobody in them share one sentence, so the page stays short and "none found" is still said.
 const line=(job,item,g,label,color,n,extra,from)=>el('button',{type:'button',class:'prb-pick prb-result',data:{result:item+':'+g},onclick:()=>people(job,item,g,from)},paint(el('i',{'aria-hidden':'true'}),'background',color),el('b',{text:label}),el('span',{text:`${num(n)} คน${extra?' · '+extra:''} ›`}));
 const none=(text,list)=>list.length?el('p',{class:'prb-none',text:`${text}: ${list.join(', ')}`}):null,three=(c,name)=>el('div',{class:'prb-three',data:{domain:c}},el('b',{text:name}),el('div',{},...THREE.map(([g,label,color])=>{const n=count('elderly9',c,g);return paint(el('button',{type:'button',class:'prb-pick',data:{result:c+':'+g},disabled:!n,onclick:()=>people('elderly9',c,g,`${name} · ${label}`)},el('span',{text:label}),el('strong',{text:num(n)})),'borderBottomColor',color);})));
 const pct=(n,of)=>of?`ร้อยละ ${share(n,of).toLocaleString('th-TH')}`:'';
 // Every step is its own page on top of the last one, so "back" (also the phone's own) goes up one step at a time.
 function groups(job){
  const g=openSheet(JOBS[job].name,{over:true,note:`${JOBS[job].about} · ${NOTE[job]}`});
  const target=count(job,'progress'),wait=count(job,'progress','waiting');
  const cards=RESULTS[job].map(({item,title,note,groups:old})=>{
   const kinds=job==='elderly9'?NINE:old;
   const all=count(job,item),named=new Set(kinds.map(x=>x[0])),other=[...new Set(d.rows.filter(r=>r[0]===job&&r[1]===item&&!named.has(r[2])).map(r=>r[2]))];
   const rows=[...kinds.filter(x=>!x[3]||count(job,item,x[0])),...other.map(x=>[x,'ผลอื่น: '+x,GREY])];
   return el('section',{class:'prb-card',data:{item}},el('h3',{text:title}),note?el('p',{class:'prb-note',text:note}):null,own(item),all?null:el('p',{text:item==='known'?'ไม่มีในทะเบียน':'ยังไม่มีผลในรอบนี้ (ไม่ได้แปลว่าปกติ)'}),...(all?rows.filter(([k])=>count(job,item,k)).map(([k,label,color])=>line(job,item,k,label,color,count(job,item,k),pct(count(job,item,k),all),title+' · '+label)):[]),all?none('ไม่พบในรอบนี้',rows.filter(([k])=>!count(job,item,k)).map(x=>x[1])):null);
  });
  if(job==='elderly9')cards.push(el('section',{class:'prb-card',data:{item:'domains'}},el('h3',{text:'แยกรายด้าน (จำนวนคน)'}),el('p',{class:'prb-note',text:'กดตัวเลขเพื่อดูว่าเป็นใคร'}),...DOMAINS.filter(x=>count(job,x[0])).map(([c,label])=>three(c,label)),none('ยังไม่มีคนตรวจ',DOMAINS.filter(x=>!count(job,x[0])).map(x=>x[1])),el('p',{class:'prb-note',text:'เสี่ยง = เฝ้าระวังเมื่อไปเยี่ยม อสม. ไม่ต้องปิดเรื่องเอง · ส่งต่อ = ระบบตั้งเป็นเร่งด่วน ให้แจ้งเจ้าหน้าที่ทันที'})));
  add(g.body,el('p',{class:'prb-count',text:target?done(job):'ไม่มีกลุ่มเป้าหมายในรอบนี้'}),wait?line(job,'progress','waiting','ยังไม่คัดกรอง',GREY,wait,'','ยังไม่คัดกรอง'):null,...cards);
 }
 async function people(job,item,g,title){
  const q=openSheet(title,{over:true}),list=el('section',{class:'prb-list'}),info=el('p',{class:'prb-count',role:'status',text:'กำลังโหลดรายชื่อ…'}),more=el('div',{class:'prb-row'});let shown=0;
  add(q.body,el('p',{class:'prb-note',text:JOBS[job].name}),info,list,more);
  const load=async()=>{
   fill(more,say('wait','กำลังโหลด…'));
   try{
    const from=shown,r=await sharedCall(keyFor(p,at,['results',job,item,g,from].join(':')),()=>rpc('prb_results_list_v294',{p_job:job,p_item:item,p_group:g,p_limit:PAGE,p_offset:from,...args}),60000);
    if(!q.open)return;add(list,...r.rows.map(card));shown=from+r.rows.length;info.textContent=`แสดง ${num(shown)} จาก ${num(r.total)} คน เรียงตามบ้านเลขที่`;
    fill(more,shown<r.total&&r.rows.length?el('button',{type:'button',class:'prb-btn wide',text:'ดูเพิ่ม',onclick:load}):null);
   }catch(e){if(q.open){if(!shown)info.textContent='';fill(more,say('bad',troubleText(e),load));}}
  };
  const card=m=>{
   const said=job==='elderly9'?String(m.detail||'').split(',').filter(Boolean).map(c=>NAMES[c]||c).join(', '):String(m.detail||'').replace(/^BP at risk/,'กลุ่มเสี่ยง').replace(/^(Optimal|Normal)/,'ปกติ');
   const facts=[at.scope==='self'?null:['ผู้ดูแล',m.volunteer||'ยังไม่มี อสม. ดูแล'],m.screened_on?['วันที่ตรวจ',dayText(m.screened_on)]:null,said?[job==='elderly9'?'พบความเสี่ยง':'ผลที่บันทึก',said]:null].filter(Boolean);
   return el('article',{class:'prb-task'},el('strong',{text:m.display_name||'ไม่ระบุชื่อ'}),el('p',{text:`บ้าน ${m.house_no||'ไม่ระบุ'} · อายุ ${m.age_years==null?'ไม่ทราบ':num(m.age_years)+' ปี'}`}),
    el('dl',{class:'prb-dl'},...facts.flatMap(([k,v])=>[el('dt',{text:k}),el('dd',{text:v})])),
    el('div',{class:'prb-row'},el('button',{type:'button',class:'prb-btn main',text:'เปิดบ้าน',onclick:()=>openHouse(m.house_id)}),el('button',{type:'button',class:'prb-btn',text:'ดูประวัติ',onclick:()=>openPersonHistory(m,{over:true})})));
  };
  load();
 }
 run();
}
