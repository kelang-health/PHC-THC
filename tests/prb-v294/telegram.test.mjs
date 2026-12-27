// The officers' Telegram summary with a made-up database and a made-up Telegram. Nothing leaves this machine.
import assert from 'node:assert/strict';
let handler,calls=[],digest,slow=false;const env={CRON_SECRET:'c',SUPABASE_URL:'http://db',SUPABASE_SERVICE_ROLE_KEY:'k',TELEGRAM_BOT_TOKEN:'b',TELEGRAM_ADMIN_CHAT_IDS:'1,2'};
globalThis.Deno={env:{get:k=>env[k]},serve:f=>{handler=f;}};
const snap={as_of:'2026-12-27T05:00:00Z',day:'2026-12-27',houses_added:1,ncd_screened:12,pending_houses:3,nightly:{status:'success',finished_at:'2026-12-26T18:00:00Z'}};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status});
globalThis.fetch=async(u,o)=>{const name=String(u).split('/').pop();calls.push({name,body:o.body?JSON.parse(o.body):null});
 if(name==='telegram_summary_delivery_20261016')return reply(calls.at(-1).body.p_action==='claim'?{snapshot:snap,delivered_chat_ids:[]}:{});
 if(name==='telegram_summary_metrics_20261016')return reply(snap);
 if(name==='prb_admin_digest_v294'){if(slow)return new Promise((_,no)=>o.signal.addEventListener('abort',()=>no(o.signal.reason)));return digest===undefined?reply({message:'not found'},404):reply(digest);}
 if(name==='sendMessage')return reply({ok:true});throw Error('unexpected '+u);};
const RealDate=Date;globalThis.Date=class extends RealDate{constructor(...a){super(...(a.length?a:['2026-12-27T05:05:00Z']));}static now(){return RealDate.parse('2026-12-27T05:05:00Z');}};
await import('../../supabase/functions/daily-admin-summary/index.ts');
const run=async(body={period:'noon'},auth={'x-cron-secret':'c'})=>{calls=[];const r=await handler(new Request('http://x',{method:'POST',headers:auth,body:JSON.stringify(body)}));return {status:r.status,body:await r.json(),sent:calls.filter(c=>c.name==='sendMessage')};};
const ok=n=>console.log('ok  ',n),awake=setInterval(()=>{},500);
const old=await run();assert.equal(old.status,200);assert.equal(old.sent.length,2);assert.doesNotMatch(old.sent[0].body.text,/งานที่ต้องตามตอนนี้|undefined|null|NaN/);ok('without the database part the message is the same as today');
digest={as_of:'x',urgent:2,overdue:0,today:5,coord_missing:21,no_volunteer:3,review_open:4};
const now=await run(),t=now.sent[0].body.text;assert.match(t,/งานที่ต้องตามตอนนี้: เร่งด่วน 2 เรื่อง \/ เลยกำหนด 0 งาน \/ ครบกำหนดวันนี้ 5 งาน/);assert.match(t,/บ้านและข้อมูล: ไม่มีผู้ดูแล 3 หลัง \/ ไม่มีพิกัด 21 หลัง \/ รอเจ้าหน้าที่ตรวจ 4 เรื่อง/);assert.ok(t.length<3900);assert.deepEqual(now.sent.map(s=>s.body.chat_id),['1','2']);
assert.deepEqual(t.split('\n').filter(l=>!/งานที่ต้องตาม|บ้านและข้อมูล/.test(l)),old.sent[0].body.text.split('\n'),'all earlier lines are unchanged');ok('totals are added for the listed officer chats only');
digest={urgent:null,overdue:'x',today:1};const odd=(await run()).sent[0].body.text;assert.match(odd,/ตอนนี้: ครบกำหนดวันนี้ 1 งาน/);assert.doesNotMatch(odd,/เร่งด่วน null|เลยกำหนด|undefined|บ้านและข้อมูล/);ok('an unknown number is left out, never zero');
slow=true;const s0=performance.now();assert.equal((await run()).sent.length,2);assert.ok(performance.now()-s0<6000);slow=false;ok('a slow answer does not hold the summary back');
assert.equal((await run({period:'noon'},{})).status,401);const dry=await run({period:'noon',dry_run:true},{authorization:'Bearer k','x-cron-secret':'c'});assert.equal(dry.sent.length,0);assert.match(dry.body.text,/สรุป 12:00/);assert.equal((await run({dry_run:true})).status,403);ok('rights as before; a trial run sends nothing');clearInterval(awake);
