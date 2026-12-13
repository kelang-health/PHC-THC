const headers=['ลำดับ','ชื่อและนามสกุล','หน่วย','PID','ชุมชนบ้าน','บ้านเลขที่','หมู่','รหัส อสม.','วันที่','ผล / สถานะ','รายละเอียด'];
export async function saveReport(type,people,labels,title,filename,check){
 const rows=people.flatMap((r,i)=>r.findings.slice().sort((a,b)=>b[0].localeCompare(a[0])).map(([day,k,d])=>[
 i+1,r.name,r.unit,r.pid,r.community,r.house,r.moo,r.volunteer,day,labels[k]||k,String(d||'').split(' · ').map(x=>labels[x]||x).join(' · ')
 ].map((v,j)=>j?String(v??''):v)));
 if(type==='xlsx'){
  const X=await import('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm');
  const book=X.utils.book_new(),sheet=X.utils.aoa_to_sheet([headers,...rows]);
  sheet['!cols']=[8,32,10,12,26,14,7,14,15,28,70].map(wch=>({wch}));
  sheet['!autofilter']={ref:sheet['!ref']};
  X.utils.book_append_sheet(book,sheet,'ผลรายบุคคล');
  const meta=X.utils.aoa_to_sheet([[title],[people.length+' คน · '+rows.length+' ผล · หนึ่งแถวต่อผล'],['ข้อมูลสุขภาพ ใช้เฉพาะผู้มีสิทธิ์']]);
  meta['!cols']=[{wch:120}];X.utils.book_append_sheet(book,meta,'ขอบเขตรายงาน');
  await check();X.writeFile(book,filename+'.xlsx');return;
 }
 const {jsPDF}=await import('https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm');
 const pdf=new jsPDF('l','mm','a4'),canvas=document.createElement('canvas');
 canvas.width=1980;canvas.height=1400;
 const c=canvas.getContext('2d');c.scale(1.5,1.5);
 let y,page=0;
 function line(s,x,w){c.fillText(s,x,y,w);}
 function begin(){
  page++;c.fillStyle='white';c.fillRect(0,0,1320,934);c.fillStyle='#10564e';c.font='bold 25px Tahoma';
  y=44;line('พระบาท พลัส  •  รายชื่อติดตามและผลผิดปกติ',35,900);
  c.font='19px Tahoma';line('หน้า '+page,1160,120);y=80;line(title+' · '+people.length+' คน',35,1240);
  y=902;line('ข้อมูลสุขภาพ ใช้เฉพาะผู้มีสิทธิ์  •  เลขลำดับเดียวกันคือคนเดียวกัน',35,1200);
  c.fillStyle='#10564e';c.fillRect(30,98,1260,42);c.fillStyle='white';y=126;
  ['ที่','ชื่อ / หน่วย / PID','ชุมชน / บ้าน / อสม.','วันที่ / ผล','รายละเอียด'].forEach((v,i)=>line(v,xs[i],widths[i]));y=145;
 }
 const xs=[38,100,392,692,970],widths=[56,280,288,266,305];
 function finish(){if(page>1)pdf.addPage();pdf.addImage(canvas.toDataURL('image/jpeg',.89),'JPEG',0,0,297,210);}
 const segmenter=new Intl.Segmenter('th',{granularity:'grapheme'});
 function wrap(v,w){
  const out=[];let s='';
  for(const {segment:a} of segmenter.segment(v)){
   if(a==='\n'||c.measureText(s+a).width>w){out.push(s);s='';}
   if(a!=='\n')s+=a;
  }return [...out,s];
 }
 begin();
 for(const [i,name,unit,pid,community,house,moo,vol,date,status,detail] of rows){
  const cells=[[String(i)],[...wrap(name,280),unit+' / '+pid],[...wrap(community,288),'บ้าน '+house+' หมู่ '+moo,'อสม. '+(vol||'–')],[date,...wrap(status,266)],wrap(detail,305)];
  while(cells.some(a=>a.length)){
   const len=Math.min(24,Math.max(...cells.map(a=>a.length))),h=len*26+18;
   if(y+h>875){finish();begin();if(page%5===0)await new Promise(r=>setTimeout(r,0));}
   c.fillStyle=i%2?'#eff7f6':'#fafafa';c.fillRect(30,y,1260,h-2);c.fillStyle='#173937';
   cells.forEach((a,j)=>a.splice(0,len).forEach((v,k)=>c.fillText(v,xs[j],y+26+k*26,widths[j])));
   y+=h;
  }
 }
 finish();await check();pdf.save(filename+'.pdf');
}
