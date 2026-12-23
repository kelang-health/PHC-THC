import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {attentionItems,byShare,roundState,ruleName,share} from '../admin-ops-dashboard.mjs';
const at=t=>new Date('2026-12-23T'+t+':00+07:00');
assert.equal(share({complete:1,target:0}),null);
assert.equal(share({complete:3,target:2}),null);
assert.deepEqual(byShare([{label:'a',complete:9,target:10},{label:'none',complete:0,target:0},{label:'b',complete:1,target:3}]).map(r=>r.label),['b','a','none']);
// A round that has not reached its time is not a problem.
assert.deepEqual(roundState({status:'unknown',time:'07:30'},at('07:00')),{late:false,text:'ยังไม่ถึงรอบ'});
assert.equal(roundState({status:'unknown',time:'07:30'},at('08:01')).late,true);
assert.equal(roundState({status:'unknown',time:'00:05'},at('00:10')).late,false);
assert.equal(roundState({status:'failed',time:'07:30'},at('07:31')).late,true);
assert.equal(roundState({status:'success',time:'07:30'},at('09:00')).text,'สำเร็จ');
const m={work:{due:903,partial:41},houses:{unlinked:270},rows:[{label:'ก',complete:9,target:10},{label:'ข',complete:1,target:4}],
 attention:{rounds:[{label:'รายงาน 07:30 น.',time:'07:30',status:'success'}],pending:0,requests:{waiting:46,over7:46,oldest:'2026-09-20T03:28:31+00:00'},security:{alerts:[{rule:'orphan_house_assignment',count:1}]}}};
const items=attentionItems(m,at('19:00'));
assert.deepEqual(items.map(x=>x.kind),['houses.check_registry','requests.waiting','work.pending','houses.unlinked']);
assert.deepEqual(items.map(x=>x.level),['high','high','mid','mid']);
assert.equal(items[0].whole,true);
assert.match(items[1].note,/เกิน 7 วัน 46 ราย/);
assert.match(items[2].title,/944 งาน/);assert.match(items[2].note,/ข เสร็จ 25%/);
// Nothing to do, and a failed read of the new data must not hide the work items.
assert.deepEqual(attentionItems({work:{due:0,partial:0},houses:{unlinked:0},rows:[],attention:{requests:{waiting:0}}}),[]);
assert.deepEqual(attentionItems({...m,attention:null}).map(x=>x.kind),['work.pending','houses.unlinked']);
// Every rule the hourly scan writes has a Thai name.
for(const k of ['population_out_of_scope_active','account_locked','performance_cron_failure','secdef_anon_or_public_execute'])assert.notEqual(ruleName(k),ruleName('x'));
const html=readFileSync(new URL('../admin-ops-dashboard.html',import.meta.url),'utf8');
for(const id of ['attention','sections','safety','rows','jobs'])assert.ok(html.includes('id="'+id+'"'),id);
assert.ok(html.indexOf('id="attention"')<html.indexOf('id="sections"')&&html.indexOf('id="rows"')<html.indexOf('id="safety"'));
console.log('PASS admin attention');
