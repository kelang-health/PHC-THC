import assert from 'node:assert/strict';
import {attentionItems,systemLines,trendRows} from '../admin-ops-dashboard.mjs';
const k=(metric,back,complete,target)=>({metric,back,complete,target,day:'2026-12-23'});
assert.deepEqual(trendRows([k('ncd35',0,3644,4168),k('ncd35',1,3644,4172),k('ncd35',7,3645,4177),k('elderly9',0,2732,3091),k('elderly9',7,2728,3089)]),
 [['คัดกรอง NCD','3,644','เท่าเดิม','−1','87.4%'],['ผู้สูงอายุ 9 ด้าน','2,732','–','+4','88.4%']]);
assert.deepEqual(trendRows([]),[]);
const ok={database:{bytes:200092819},notices:{sent:10,failed:0,stuck:0}},bad={database:{bytes:4.1e8},notices:{sent:1,failed:2,stuck:1}};
assert.deepEqual(systemLines(ok).map(x=>x.warn),[false,false]);assert.match(systemLines(ok)[0].text,/200 จาก 500 MB \(40%\)/);
assert.deepEqual(systemLines(bad).map(x=>x.warn),[true,true]);assert.match(systemLines(bad)[1].text,/ค้าง 3/);
assert.deepEqual(systemLines(null),[]);
assert.equal(attentionItems({extra:{system:ok}}).length,0);assert.equal(attentionItems({extra:{system:bad}}).length,2);
assert.equal(attentionItems({extra:null}).length,0);
console.log('PASS admin trend, gps and system');
