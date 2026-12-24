// Date fields read day, month, year in Thai on every device. The browser's own field keeps the
// real yyyy-mm-dd value, its limits and its calendar; only the text on top is ours.
export const thaiDateText=value=>/^\d{4}-\d{2}-\d{2}$/.test(String(value||''))
 ?new Intl.DateTimeFormat('th-TH-u-ca-buddhist',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).formatToParts(new Date(value+'T00:00:00Z')).filter(p=>['day','month','year'].includes(p.type)).map(p=>p.value).join(' '):'';
const native=()=>Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
function style(){
 if(document.getElementById('thai-date-style'))return;
 const s=document.createElement('style');s.id='thai-date-style';
 s.textContent=`.thai-date{position:relative;display:block;min-width:0}.thai-date>input[type=date]{width:100%;color:transparent!important;-webkit-text-fill-color:transparent}
 .thai-date>input::-webkit-datetime-edit,.thai-date>input::-webkit-date-and-time-value{opacity:0}
 .thai-date>span{position:absolute;inset:0 48px 0 14px;display:flex;align-items:center;pointer-events:none;font-weight:800;font-size:1.05rem;color:#17312d;white-space:nowrap;overflow:hidden}
 .thai-date>span.empty{color:#5d7069;font-weight:400}`;
 document.head.append(s);
}
export function thaiDateField(input){
 if(!input||input.type!=='date'||input.closest('.thai-date'))return;
 style();
 const wrap=document.createElement('span'),text=document.createElement('span'),d=native();
 wrap.className='thai-date';text.setAttribute('aria-hidden','true');input.replaceWith(wrap);wrap.append(input,text);
 const draw=()=>{const t=thaiDateText(d.get.call(input));text.textContent=t||'แตะเพื่อเลือกวันที่';text.classList.toggle('empty',!t);};
 // Forms fill the date from code, which fires no event.
 Object.defineProperty(input,'value',{configurable:true,get(){return d.get.call(input)},set(v){d.set.call(input,v);draw();}});
 input.addEventListener('input',draw);input.addEventListener('change',draw);
 input.form?.addEventListener('reset',()=>setTimeout(draw));
 // A tap anywhere on the field opens the calendar.
 input.addEventListener('click',()=>{try{input.showPicker?.()}catch{}});
 draw();
}
