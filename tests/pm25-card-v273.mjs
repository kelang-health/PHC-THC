import assert from 'node:assert/strict';
import fs from 'node:fs';
// The module imports browser-only files, so load it with those two imports replaced.
const src=fs.readFileSync(new URL('../pm25-card-v273.mjs',import.meta.url),'utf8').replace(/^import .*$/gm,'');
const m=await import('data:text/javascript;charset=utf-8,'+encodeURIComponent(src));
const now=Date.parse('2026-12-24T14:30:00+07:00');
const air=(value,time='14:00')=>({AQILast:{date:'2026-12-24',time,PM25:{value}}});
const gis=(value,time='14:00')=>({data:{pm25:[value,`2026-12-24T${time}:00.000Z`]}});
assert.deepEqual([0,15,15.1,25,25.1,37.5,37.6,75,75.1].map(v=>m.level(v).name),['ดีมาก','ดีมาก','ดี','ดี','ปานกลาง','ปานกลาง','เริ่มมีผลต่อสุขภาพ','เริ่มมีผลต่อสุขภาพ','มีผลต่อสุขภาพ']);
assert.equal(m.fromAir4Thai(air('28.7'),now).value,28.7);
for(const bad of [air('-1'),air(''),air('x'),air('20','09:00'),air('20','18:00'),{},null])assert.equal(m.fromAir4Thai(bad,now),null);
// GISTDA "Z" is Thai time.
assert.equal(m.fromGistda(gis(23.38),now).at,Date.parse('2026-12-24T14:00:00+07:00'));
for(const bad of [gis(null),gis(20,'09:00'),{status:403},{}])assert.equal(m.fromGistda(bad,now),null);
// Model: hourly figures of yesterday and today, averaged over the last 24 hours up to now; hours to come are left out.
const om=(f=()=>30,drop=0)=>{const t=Array.from({length:48},(_,i)=>`2026-12-${i<24?23:24}T${String(i%24).padStart(2,'0')}:00`);return {hourly:{time:t,pm2_5:t.map((x,i)=>i<=38&&i>38-drop?null:f(i))}};};
assert.equal(m.fromOpenMeteo(om(i=>i<=38?(i>14?30:999):500),now).value,30);assert.equal(m.fromOpenMeteo(om(),now).at,Date.parse('2026-12-24T14:00:00+07:00'));
for(const bad of [om(()=>null),om(()=>-1),om(()=>30,6),{},null,{hourly:{time:['x'],pm2_5:[1]}}])assert.equal(m.fromOpenMeteo(bad,now),null);
const asked=[];
const from=(a,g,o=Error('down'))=>async url=>{asked.push(url);const r=url===m.AIR4THAI?a:url===m.GISTDA?g:o;if(r instanceof Error)throw r;return r;};
assert.equal((await m.loadDust(from(air('10'),gis(50)),now)).value,10);assert.equal(asked.length,1);
assert.equal((await m.loadDust(from(Error('down'),gis(50)),now)).value,50);
assert.equal((await m.loadDust(from(air('20','08:00'),gis(50)),now)).value,50);
assert.equal(await m.loadDust(from(Error('down'),Error('down')),now),null);
// Every backup is tried before "no data", the nearer one wins, and a backup is said to be one.
const last=await m.loadDust(from(Error('down'),gis(null),om()),now);assert.equal(last.value,30);assert.equal(last.backup,true);
assert.equal((await m.loadDust(from({},gis(50),om()),now)).value,50);assert.equal((await m.loadDust(from(air('10'),gis(50),om()),now)).backup,undefined);
assert.match(m.cardHtml(last),/ค่าประมาณ.*แหล่งสำรอง.*Open-Meteo/s);assert.doesNotMatch(m.cardHtml({value:40,at:now,source:'S'}),/ค่าประมาณ|แหล่งสำรอง/);
assert.equal(m.newest(null,{at:now-2*3600000,value:9},now).value,9);assert.equal(m.newest(null,{at:now-4*3600000,value:9},now),null);assert.equal(m.newest(last,{at:now,value:9},now),last);
assert.match(m.cardHtml({value:40,at:now,source:'S'}),/เริ่มมีผลต่อสุขภาพ.*สวมหน้ากาก/s);
assert.match(m.cardHtml(null),/ไม่มีข้อมูลล่าสุด/);
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
for(const url of [m.AIR4THAI,m.GISTDA,m.OPENMETEO])assert(html.match(/connect-src[^;]*/)[0].includes(new URL(url).origin));
console.log('PASS pm25 card');
