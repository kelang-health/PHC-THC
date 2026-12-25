import {plain} from './plain-words-v276.mjs?v=2.0.285';
const titles={growth:'น้ำหนัก / ส่วนสูง',child_development:'พัฒนาการเด็ก'};
const states={due:['งานค้าง','#a51d2c','#fff1f2'],partial:['ลงไม่ครบ','#805100','#fff3c4'],complete:['ครบแล้ว','#076344','#e1faed'],complete_late:['ครบแล้ว · นอกช่วง','#076344','#e1faed']};
export async function openChildList(client,task,scope,owner){
 if(!Object.hasOwn(titles,task)||document.querySelector('#child239'))return;
 const dialog=document.createElement('dialog');
 dialog.id='child239';
 dialog.setAttribute('aria-labelledby','child239-title');
 dialog.innerHTML=`<style>
 #child239{width:min(92vw,580px);max-width:95vw;padding:0;border:0;border-radius:18px;background:white;color:#153c34;max-height:88dvh;overflow:auto}
 #child239::backdrop{background:#082f2db0}
 #child239 header{position:sticky;top:0;background:white;padding:14px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #ddd}
 #child239 button{font:inherit;min-height:44px;border:0;border-radius:10px;padding:9px;color:#fff;background:#126854;cursor:pointer}
 #child239 button[data-row]{display:grid;width:100%;text-align:left;gap:4px;background:var(--bg);color:var(--ink);border-inline-start:7px solid var(--ink);margin:9px 0;white-space:normal;overflow-wrap:anywhere}
 #child239 small{color:inherit;font-size:.88em}
 </style><header><strong id="child239-title">ติดตาม${titles[task]}</strong><button type="button">ปิด ×</button></header>
 <div style="padding:12px"><div role="status"></div><div data-list></div><button type="button" data-more hidden>โหลดเพิ่ม</button></div>`;
 const note=dialog.querySelector('[role=status]'),list=dialog.querySelector('[data-list]'),more=dialog.querySelector('[data-more]');
 document.body.append(dialog);
 dialog.querySelector('button').onclick=()=>{dialog.close();dialog.remove()};
 let editing=false;dialog.onclose=()=>{if(!editing&&!dialog.open)dialog.remove()};
 dialog.showModal();
 let offset=0,busy=false,late=0;
 async function load(){
  if(busy||editing)return;
  busy=true;more.hidden=true;note.textContent='กำลังโหลด…';
  try{
   const {data,error}=await client.rpc('child_field_work_list_v240',{p_scope:scope,p_owner_pid:scope==='volunteer'?owner:null,p_task_type:task,p_limit:100,p_offset:offset});
   if(error||!Array.isArray(data)||data.some(r=>r.task_type!==task||!Object.hasOwn(states,r.status)))throw Error();
   if(!dialog.open)return;
   for(const r of data){
    if(r.status==='complete_late')late++;
    const b=document.createElement('button'),[defaultLabel,ink,bg]=states[r.status],label=r.growth_source==='JHCIS'?'ครบแล้ว · จาก JHCIS':defaultLabel;
    b.type='button';b.dataset.row=r.status;
    b.style.setProperty('--ink',ink);b.style.setProperty('--bg',bg);
    for(const [tag,value] of [['strong',r.display_name],['small',(r.community||'ยังไม่ระบุชุมชน')+' · บ้าน '+(r.house_no||'—')],['small',plain(r.task_label)],['b',label+' ›']]){
     const el=document.createElement(tag);el.textContent=value;b.append(el);
    }
    b.onclick=async()=>{
     const api=window.PHCFiveFeatures190;
     if(!api?.openAgeScreening){note.textContent='แบบบันทึกยังไม่พร้อม กรุณาลองอีกครั้ง';return}
     if(busy||editing)return;
     editing=true;
     const entry=task==='child_development'?'development':'growth';
     const development=entry==='development'||r.development_pending===true;
     if(!dialog.open){dialog.remove();return}
     const pos=dialog.scrollTop;
     dialog.close();
     const refresh=async()=>{
      if(!dialog.isConnected||dialog.open)return;editing=false;
      dialog.showModal();
      const n=offset;offset=0;late=0;list.replaceChildren();
      do{await load()}while(dialog.open&&offset<n&&!more.hidden&&more.textContent==='โหลดเพิ่ม');
      dialog.scrollTop=pos;
     };
     try{await api.openAgeScreening(r.source_pcucode,r.source_pid,r.display_name,null,{entry,development},refresh)}
     catch{document.querySelector('.phc190-overlay .phc190-close')?.click();await refresh();note.textContent='เปิดแบบบันทึกไม่ได้ กรุณาลองอีกครั้ง'}
    };
    list.append(b);
   }
   offset+=data.length;
   note.textContent=offset?'แสดง '+offset+' ราย'+(task==='child_development'?' · บันทึกแล้วนอกช่วง '+late+' ราย (ที่โหลดแล้ว)':'')+' · แตะรายชื่อเพื่อเปิด':'ไม่มีเป้าหมายในรอบนี้';
   more.textContent='โหลดเพิ่ม';more.hidden=data.length<100;
  }catch{note.textContent='โหลดรายชื่อไม่ได้';more.hidden=false;more.textContent='ลองอีกครั้ง'}
  finally{busy=false}
 }
 more.onclick=load;await load();
}

export async function needsDevelopment(client,r,scope,owner){
for(let start=0;;start+=100){
        const res=await client.rpc('child_field_work_list_v240',{p_scope:scope,p_owner_pid:scope==='volunteer'?owner:null,p_task_type:'child_development',p_community:r.community||'',p_limit:100,p_offset:start});
        if(res.error||!Array.isArray(res.data))throw Error();
        const found=res.data.find(x=>x.source_pcucode===r.source_pcucode&&String(x.source_pid)===String(r.source_pid));
        if(found)return !['complete','complete_late'].includes(found.status);
        if(res.data.length<100)return false;
       }
}
