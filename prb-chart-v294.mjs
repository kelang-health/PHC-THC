// Small line chart: real dates on the axis, one unit per chart, a different mark for each line, tap to read a value.
import {dayText,el,num} from './prb-core-v294.mjs?v=2.0.310';
const NS='http://www.w3.org/2000/svg',COLORS=['#257de0','#c4501a','#6a4ce2','#00806a'],DASH=['','7 5','2 5','10 4 2 4'];
const S=(t,a={},text)=>{const e=document.createElementNS(NS,t);for(const [k,v] of Object.entries(a))e.setAttribute(k,v);if(text!=null)e.textContent=text;return e;};
const mark=(i,x,y,c)=>[()=>S('circle',{cx:x,cy:y,r:5}),()=>S('rect',{x:x-4.5,y:y-4.5,width:9,height:9}),()=>S('path',{d:`M${x} ${y-6}L${x+6} ${y+5}H${x-6}Z`}),()=>S('path',{d:`M${x} ${y-6}L${x+6} ${y}L${x} ${y+6}L${x-6} ${y}Z`})][i%4]();
export function lineChart(series,{unit,title,label=dayText}={}){
 const W=340,H=210,L=46,R=14,T=14,B=30,time=x=>Date.parse(x),all=series.flatMap(s=>s.points),xs=all.map(p=>time(p[0])),ys=all.map(p=>p[1]);
 const x0=Math.min(...xs),x1=Math.max(...xs);let lo=Math.min(...ys),hi=Math.max(...ys);const pad=Math.max((hi-lo)*.2,Math.abs(hi)*.03,1);
 const step=[.5,1,2,5,10,20,25,50,100,200,500,1000,5000].find(s=>(hi-lo+2*pad)/s<=4)||10000;lo=Math.max(0,Math.floor((lo-pad)/step)*step);hi=Math.ceil((hi+pad)/step)*step;
 const X=v=>x0===x1?(L+W-R)/2:L+(time(v)-x0)/(x1-x0)*(W-L-R),Y=v=>H-B-(v-lo)/(hi-lo)*(H-T-B);
 const svg=S('svg',{viewBox:`0 0 ${W} ${H}`,role:'img','aria-label':`กราฟ${title} หน่วย ${unit} อ่านตัวเลขได้จากตารางด้านล่าง`});
 for(let v=lo;v<=hi+1e-9;v+=step)svg.append(S('line',{x1:L,x2:W-R,y1:Y(v),y2:Y(v),class:'grid'}),S('text',{x:L-6,y:Y(v)+5,'text-anchor':'end'},num(v)));
 const dates=x0===x1?[all[0][0]]:[all.find(p=>time(p[0])===x0)[0],all.find(p=>time(p[0])===x1)[0]];dates.forEach((d,i)=>svg.append(S('text',{x:dates.length===1?X(d):i?W-R:L,y:H-7,'text-anchor':dates.length===1?'middle':i?'end':'start'},label(d))));
 const read=el('p',{class:'prb-chart-read','aria-live':'polite',text:'แตะจุดในกราฟเพื่ออ่านค่า'});
 series.forEach((s,i)=>{const c=COLORS[i%4];if(s.points.length>1)svg.append(S('polyline',{points:s.points.map(p=>X(p[0])+','+Y(p[1])).join(' '),fill:'none',stroke:c,'stroke-width':2.5,'stroke-dasharray':DASH[i%4]}));
  for(const p of s.points){const g=S('g',{tabindex:0,role:'button','aria-label':`${s.name} ${label(p[0])} ${num(p[1])} ${unit}`}),m=mark(i,X(p[0]),Y(p[1]));m.setAttribute('fill',c);m.setAttribute('stroke','#fff');m.setAttribute('stroke-width','2');
   const show=()=>{read.textContent=`${s.name} · ${label(p[0])} · ${num(p[1])} ${unit}`;svg.querySelectorAll('.on').forEach(n=>n.classList.remove('on'));g.classList.add('on');};
   g.append(S('circle',{cx:X(p[0]),cy:Y(p[1]),r:18,fill:'transparent'}),m);g.onclick=show;g.onfocus=show;g.onmouseenter=show;svg.append(g);}});
 const legend=series.length>1?el('ul',{class:'prb-legend'},...series.map((s,i)=>{const k=S('svg',{viewBox:'0 0 34 14',width:34,height:14,'aria-hidden':'true'});k.append(S('line',{x1:0,x2:34,y1:7,y2:7,stroke:COLORS[i%4],'stroke-width':2.5,'stroke-dasharray':DASH[i%4]}));const m=mark(i,17,7);m.setAttribute('fill',COLORS[i%4]);k.append(m);return el('li',{},k,s.name);})):null;
 return el('figure',{class:'prb-chart'},legend,svg,read);
}
