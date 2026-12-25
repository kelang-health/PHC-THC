// Entry check for weight and height. It never blocks a value: the form asks the person to look again and confirm.
// Limits are wide (outside the Department of Health chart lines, boys and girls together),
// so they catch typing mistakes. They are not a nutrition result.
// [age in months, lowest, highest]
const WEIGHT_AGE=[[0,1.5,6.2],[1,2.3,8.2],[2,2.6,9.5],[3,3.2,10.4],[4,3.7,11.2],[6,4,12.8],[9,4.8,14.1],[12,5.3,16.3],[18,6.4,18.5],[24,6.5,20.7],[36,7.9,25.3],[48,9,31.1],[60,9.6,36.3],[72,10.5,42],[84,11.6,46.2],[96,12.2,53.5],[108,12.2,63.3],[120,12.8,70.8],[132,12.8,75.2],[144,14,81.5],[156,14.5,84.7],[168,17,86.7],[180,22.5,87.8]];
const HEIGHT_AGE=[[0,41.3,57.7],[1,46.1,62.6],[2,48.9,66.4],[3,51.5,69.5],[4,53.3,72],[6,56.7,76.3],[9,60.4,81.3],[12,64,85.3],[18,68.8,93.3],[24,72.8,99.2],[36,79.7,110.7],[48,85.2,117.5],[60,90.2,124],[72,96.1,134],[84,99.8,139.4],[96,103.9,146.2],[108,107.7,154.1],[120,111.6,162.6],[132,115.4,168.6],[144,117.5,175.9],[156,120.3,183.4],[168,125.7,186],[180,134.9,187.2]];
// [height in cm, lowest weight, highest weight]
const WEIGHT_HEIGHT=[[45,1.5,3.8],[50,2.3,4.8],[55,2.9,6.5],[60,4,8.2],[65,4.6,9.8],[70,5.7,11.4],[80,6.8,14],[90,8.5,17.2],[100,10.1,21],[110,12.4,25.6],[120,14.5,33],[130,16.1,45],[140,18.5,58],[150,22.6,69],[160,29,78],[170,34.5,86],[180,42.1,96]];
const num=v=>v===null||v===undefined||String(v).trim()===''?NaN:Number(v);
const shown=v=>String(Math.round(v*10)/10);
function range(table,at){
 if(at<=table[0][0])return table[0].slice(1);
 const last=table.at(-1);if(at>=last[0])return last.slice(1);
 const i=table.findIndex(row=>row[0]>at),a=table[i-1],b=table[i],k=(at-a[0])/(b[0]-a[0]);
 return [a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
}
const ageText=m=>m<12?m+' เดือน':Math.floor(m/12)+' ปี'+(m%12?' '+m%12+' เดือน':'');
// previous: the newest earlier measurement, {weight_kg,height_cm,screened_at}
export function childMeasureWarnings({ageMonths,weight,height,previous=null,now=Date.now()}){
 const age=num(ageMonths),w=num(weight),h=num(height),out=[];
 if(!(w>0&&h>0))return out;
 const known=age>=0;
 const wa=known?range(WEIGHT_AGE,age):null,ha=known?range(HEIGHT_AGE,age):null;
 const off=(v,r)=>r&&(v<r[0]||v>r[1]);
 if(known&&(off(w,wa)||off(h,ha))&&!off(h,wa)&&!off(w,ha))return ['น้ำหนัก '+shown(w)+' กก. และส่วนสูง '+shown(h)+' ซม. น่าจะกรอกสลับช่องกัน'];
 if(off(w,wa))out.push('น้ำหนัก '+shown(w)+' กก. '+(w>wa[1]?'มากเกินไป':'น้อยเกินไป')+'สำหรับเด็กอายุ '+ageText(age)+' (ช่วงที่เป็นไปได้ราว '+Math.floor(wa[0])+'–'+Math.ceil(wa[1])+' กก.)');
 if(off(h,ha))out.push('ส่วนสูง '+shown(h)+' ซม. '+(h>ha[1]?'มากเกินไป':'น้อยเกินไป')+'สำหรับเด็กอายุ '+ageText(age)+' (ช่วงที่เป็นไปได้ราว '+Math.floor(ha[0])+'–'+Math.ceil(ha[1])+' ซม.)');
 if(!out.length&&off(w,range(WEIGHT_HEIGHT,h)))out.push('น้ำหนัก '+shown(w)+' กก. ไม่สัมพันธ์กับส่วนสูง '+shown(h)+' ซม. ช่องใดช่องหนึ่งอาจกรอกผิด');
 const pw=num(previous?.weight_kg),ph=num(previous?.height_cm),days=(now-new Date(previous?.screened_at??NaN).getTime())/864e5;
 if(days>=0){
  const quick=days<=184&&(!known||age>=12);
  if(ph>0&&h<ph-2)out.push('ส่วนสูงลดลงจากครั้งก่อน ('+shown(ph)+' ซม.)');
  else if(ph>0&&quick&&h>ph+12)out.push('ส่วนสูงเพิ่มขึ้นเร็วมากจากครั้งก่อน ('+shown(ph)+' ซม.)');
  if(pw>0&&w<pw*.85)out.push('น้ำหนักลดลงมากจากครั้งก่อน ('+shown(pw)+' กก.)');
  else if(pw>0&&quick&&w>pw*1.35)out.push('น้ำหนักเพิ่มขึ้นเร็วมากจากครั้งก่อน ('+shown(pw)+' กก.)');
 }
 return out;
}
// Same limits as the diabetes and blood pressure form.
export function adultBodyWarnings(v,previous={}){
 const w=num(v.weight_kg),h=num(v.height_cm),waist=num(v.waist_cm),bmi=w/((h/100)**2),out=[];
 if(w<30||w>150)out.push('น้ำหนัก '+shown(w)+' กก. อยู่นอกช่วงที่พบบ่อยในผู้ใหญ่');
 if(h<130||h>200)out.push('ส่วนสูง '+shown(h)+' ซม. อยู่นอกช่วงที่พบบ่อยในผู้ใหญ่');
 if(waist<50||waist>150)out.push('รอบเอว '+shown(waist)+' ซม. ควรตรวจตัวเลขอีกครั้ง');
 if(bmi<16||bmi>40)out.push('น้ำหนักไม่สัมพันธ์กับส่วนสูง (BMI '+shown(bmi)+')');
 const pw=num(previous.weight_kg),ph=num(previous.height_cm),pc=num(previous.waist_cm);
 if(pw>0&&(Math.abs(w-pw)>10||Math.abs(w-pw)/pw>.2))out.push('น้ำหนักต่างจากครั้งก่อนมาก (ครั้งก่อน '+shown(pw)+' กก.)');
 if(ph>0&&Math.abs(h-ph)>5)out.push('ส่วนสูงต่างจากครั้งก่อนเกิน 5 ซม. (ครั้งก่อน '+shown(ph)+' ซม.)');
 if(pc>0&&Math.abs(waist-pc)>10)out.push('รอบเอวต่างจากครั้งก่อนเกิน 10 ซม. (ครั้งก่อน '+shown(pc)+' ซม.)');
 return out;
}
