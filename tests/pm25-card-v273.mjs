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
const asked=[];
const from=(a,g)=>async url=>{asked.push(url);const r=url===m.AIR4THAI?a:g;if(r instanceof Error)throw r;return r;};
assert.equal((await m.loadDust(from(air('10'),gis(50)),now)).value,10);assert.equal(asked.length,1);
assert.equal((await m.loadDust(from(Error('down'),gis(50)),now)).value,50);
assert.equal((await m.loadDust(from(air('20','08:00'),gis(50)),now)).value,50);
assert.equal(await m.loadDust(from(Error('down'),Error('down')),now),null);
assert.match(m.cardHtml({value:40,at:now,source:'S'}),/เริ่มมีผลต่อสุขภาพ.*สวมหน้ากาก/s);
assert.match(m.cardHtml(null),/ไม่มีข้อมูลล่าสุด/);
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
for(const url of [m.AIR4THAI,m.GISTDA])assert(html.match(/connect-src[^;]*/)[0].includes(new URL(url).origin));
console.log('PASS pm25 card');
