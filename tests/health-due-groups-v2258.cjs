const fs=require('fs'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/../app.js','utf8');
const part=src.slice(src.indexOf('const healthDueTarget='),src.indexOf('async function loadHealthPeople('));
const {splitHealthDue,healthDueHeading}=new Function(part+';return {splitHealthDue,healthDueHeading}')();
const heads=(rows,more)=>rows.map((_,i)=>healthDueHeading(rows,i,more)).filter(Boolean).map(h=>h.replace(/<small>.*?<\/small>/,'').replace(/<[^>]+>/g,''));
const rows=splitHealthDue([{id:1,ncd_target:false},{id:2,ncd_target:true},{id:3,ncd_target:false},{id:4,ncd_target:true},{id:5,ncd_target:true}]);
assert.deepEqual(rows.map(r=>r.id),[2,4,5,1,3]); // order inside each group is kept, nobody dropped
assert.deepEqual(heads(rows,false),['เป้าหมายคัดกรอง NCD 3 คน','ควรตรวจเพิ่ม 2 คน']);
assert.deepEqual(heads(rows,true),['เป้าหมายคัดกรอง NCD 3 คน (ที่โหลดแล้ว)','ควรตรวจเพิ่ม 2 คน (ที่โหลดแล้ว)']);
assert.deepEqual(heads([{ncd_target:true}],false),['เป้าหมายคัดกรอง NCD 1 คน']);
assert.deepEqual(heads([{ncd_target:false}],false),['ควรตรวจเพิ่ม 1 คน']);
assert.deepEqual(heads([],false),[]);
console.log('PASS due list groups');
