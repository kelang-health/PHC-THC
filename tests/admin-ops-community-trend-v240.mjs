import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trendRows,trendStart} from '../admin-ops-dashboard.mjs';
const k=(metric,back,complete,target)=>({metric,back,complete,target,day:'2026-12-30'});
assert.deepEqual(trendRows([k('ncd',0,241,260),k('ncd',7,238,260),k('growth',0,16,25),k('child_development',0,0,0)]).map(r=>[r[0],r[2],r[3],r[4]]),
 [['คัดกรอง NCD','–','+3','92.7%'],['น้ำหนัก/ส่วนสูง','–','–','64%'],['พัฒนาการเด็ก','–','–','–']]);
assert.match(trendStart({since:'2026-12-23',day:'2026-12-23'}),/30 ธ\.ค\. 2569/);
assert.notEqual(trendStart({since:'2026-12-23',day:'2026-12-29'}),'');
assert.equal(trendStart({since:'2026-12-23',day:'2026-12-30'}),'');
assert.equal(trendStart(null),'');
assert.ok(readFileSync(new URL('../admin-ops-dashboard.html',import.meta.url),'utf8').includes('id="gainHead" hidden'));
console.log('PASS community trend');
