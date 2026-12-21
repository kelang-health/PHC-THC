const bangkokDay=(back=0)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok'}).format(Date.now()-back*86400000);
const pending=new Set();
export async function markVisit(client,profile){
  if(!profile?.active||!['staff','user'].includes(profile.role)||document.hidden)return;
  const key='phc.visit.'+profile.user_id,day=bangkokDay();
  if(pending.has(key))return;
  try{if(localStorage.getItem(key)===day)return}catch{}
  pending.add(key);
  try{
    const {error}=await client.rpc('mark_presence_v245');
    if(!error)localStorage.setItem(key,day);
  }catch{/* A failed visit must not block care. Retry on the next activation. */}
  finally{pending.delete(key)}
}

export function mountVisits(root,client){
  root.innerHTML=`<h3>การเข้าใช้งานรายวัน · เฉพาะ Admin</h3>
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
      <label>วันที่ <input type="date" min="${bangkokDay(92)}" max="${bangkokDay()}" value="${bangkokDay()}"></label>
      <button type="button">อัปเดตยอด</button>
    </div>
    <p aria-live="polite"></p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:8px"></div>
    <small>นับ อสม. และ Staff ที่บัญชียังเปิดใช้งาน คนละ 1 ครั้งต่อวันตามเวลาไทย แยกตามชุมชนปฏิบัติงานปัจจุบัน กดชุมชนเพื่อดูชื่อและเวลาแรกที่พบ ก่อนใช้รุ่น 2.0.245 มีเฉพาะหลักฐานการเข้าสู่ระบบที่ยังเก็บอยู่ จึงอาจนับได้ไม่ครบ</small>`;
  const date=root.querySelector('input'),info=root.querySelector('p'),grid=root.querySelector('div:last-of-type');
  let epoch=0;
  async function fetchRows(day,key){
    const {data,error}=await client.rpc('admin_daily_presence_v245',{p_day:day,p_key:key});
    if(error||!Array.isArray(data))throw Error('usage');
    return data;
  }
  async function load(){
    const id=++epoch,day=date.value;
    grid.replaceChildren();
    if(!day||!date.validity.valid){info.textContent='เลือกวันที่ในช่วงที่กำหนด';return}
    info.textContent='กำลังอ่านยอด…';
    try{
      const rows=await fetchRows(day,null);
      if(id!==epoch||!root.isConnected)return;
      const areas=rows.filter(r=>r.k!=='unknown');
      info.textContent='เข้าใช้ '+areas.filter(r=>r.visitors).length+' จาก '+areas.length+' ชุมชน · รวม '+rows.reduce((n,r)=>n+r.visitors,0)+' บัญชี';
      for(const r of rows){
        const box=document.createElement('div'),button=document.createElement('button'),list=document.createElement('ol');
        button.type='button';button.disabled=!r.visitors;
        button.style.cssText='width:100%;min-height:48px;text-align:left;border-radius:12px;padding:10px;font:inherit;border:1px solid #bddad4;color:#174b43;background:'+(r.visitors?'#e1f7ed':'#f3f5f5');
        button.textContent=r.name+' · '+r.visitors+' / '+r.accounts+(r.visitors?' ▾':'');
        button.setAttribute('aria-expanded','false');
        list.hidden=true;
        button.onclick=async()=>{
          list.hidden=!list.hidden;
          button.setAttribute('aria-expanded',String(!list.hidden));
          if(list.hidden||list.children.length)return;
          list.textContent='กำลังโหลด…';button.disabled=true;
          try{
            const names=await fetchRows(day,r.k);
            if(id!==epoch||!box.isConnected)return;
            list.textContent=names.length===r.visitors?'':'ยอดเปลี่ยน กรุณาอัปเดตยอด';
            for(const item of names){
              const line=document.createElement('li');
              line.textContent=item.name+' · '+(item.role==='staff'?'Staff':'อสม.')+' · '+item.time+' น.';
              list.append(line);
            }
          }catch{list.textContent='โหลดรายชื่อไม่ได้ กรุณาอัปเดตยอด'}
          finally{button.disabled=false}
        };
        box.append(button,list);grid.append(box);
      }
    }catch{if(id===epoch)info.textContent='โหลดข้อมูลไม่ได้ กรุณาอัปเดตยอด'}
  }
  root.querySelector('button').onclick=date.onchange=load;
  void load();
}
