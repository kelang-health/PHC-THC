import assert from 'node:assert/strict';
import {reasonOf,waitingRows} from '../member-waiting-v2261.mjs';
const ready='มีแล้วใน JHCIS · พร้อมเชื่อม PID',house='พบคนเดิม แต่ทะเบียนอยู่คนละบ้าน';
assert.equal(reasonOf(ready,'pending_jhcis_update').key,'ready');
assert.equal(reasonOf(ready,'review_required').key,'birth'); // birth date differs: not linkable
assert.deepEqual(reasonOf(house,'review_required'),{key:'other_house',label:house+' และวันเกิดไม่ตรง'});
assert.deepEqual(reasonOf(house,'pending_jhcis_update'),{key:'other_house',label:house});
assert.equal(reasonOf('พบคนเดิมใน JHCIS · Type 4','pending_jhcis_update').key,'other');
assert.equal(reasonOf('','review_required').label,'ยังไม่มีผลตรวจกับ JHCIS');
const rows=waitingRows([{status:'pending'},{status:'needs_correction',created_at:'2026-12-01T00:00:00Z'},{status:'verified',created_at:'2026-10-01T00:00:00Z'}],Date.parse('2026-12-11T00:00:00Z'));
assert.deepEqual(rows.map(r=>r.days),[71,10]);
console.log('PASS waiting requests');
