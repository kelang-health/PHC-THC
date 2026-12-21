const assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {chromium}=require('playwright');
async function run(){
 const db=new PGlite();
 const uid=n=>'00000000-0000-0000-0000-00000000000'+n;
 const file=fs.readdirSync('supabase/migrations').find(f=>f.endsWith('_daily_presence_v245.sql'));
 await db.exec(`
 create role authenticated;create role anon;create schema auth;create schema private;
 create table auth.users(id uuid primary key);
 create table auth.sessions(user_id uuid,created_at timestamptz);
 create table public.communities(name text,active boolean);
 create table public.profiles(user_id uuid,role text,community text,display_name text,active boolean);
 create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;
 create function private.current_role() returns text language sql as $$ select role from public.profiles where user_id=auth.uid() and active $$;
 create function private.community_key(text) returns text language sql as $$ select lower(trim($1)) $$;
 insert into communities values('A',true),('B',true);
 insert into profiles values ('${uid(1)}','admin','A','ADMIN',true),('${uid(2)}','user',' A ','<b>fixture</b>',true),
 ('${uid(3)}','staff','B','STAFF',true),('${uid(4)}','user',null,'other',true),('${uid(5)}','user','A','blocked',false);
 insert into profiles values ('${uid(6)}','user','B','missing B',true);
 insert into auth.users select user_id from profiles;
 insert into auth.sessions values ('${uid(2)}',now()),('${uid(3)}',date_trunc('day',now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok'-interval '1 minute');
 `);
 await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
 const upgrade=fs.readdirSync('supabase/migrations').find(f=>f.endsWith('_daily_presence_v246.sql'));
 await db.exec(fs.readFileSync('supabase/migrations/'+upgrade,'utf8'));
 const login=n=>db.exec("set test.uid='"+uid(n)+"'");
 const report=async(key='null',back=0,missing=false)=>(await db.query("select admin_daily_presence_v246((now() at time zone 'Asia/Bangkok')::date-"+back+","+key+","+missing+") s")).rows[0].s;
 const mark=()=>db.exec('select mark_presence_v245()');
 await db.exec('set role anon');await login(1);await assert.rejects(report(),/permission denied/);
 await db.exec('set role authenticated');
 for(const n of [2,3,5]){await login(n);await assert.rejects(report("'c:a'",0,true),/ADMIN_REQUIRED/)}
 await assert.rejects(mark(),/MEMBER_REQUIRED/);
 await login(2);await mark();await mark();await login(4);await mark();
 await login(1);await assert.rejects(report('null',93),/INVALID_DAY/);
 const rows=await report(),items=await report("'c:a'");
 assert.equal(items.length,1);assert.equal(rows.find(x=>x.k==='c:a').visitors,1);
 assert.equal(rows.find(x=>x.k==='unknown').visitors,1);
 assert.equal((await report("'c:b'")).length,0);assert.equal((await report("'c:b'",1)).length,1);
 assert(!JSON.stringify(rows).includes('fixture'));
 const absent=await report("'c:b'",0,true);
 assert.deepEqual(absent,['missing B']);
 assert.deepEqual(await report("'c:a'",0,true),[]);
 assert.equal(rows.find(x=>x.k==='c:b').missing,1);
 assert(!JSON.stringify(rows).includes('missing B'));
 await db.close();console.log('PASS ACL, duplicate opens, session overlap, unmapped, Bangkok midnight');
 const b=await chromium.launch({channel:'chrome'});
 try{for(const width of [390,1440]){
 const p=await b.newPage({viewport:{width,height:850}});
 await p.route('https://fixture.test/',r=>r.fulfill({contentType:'text/html',body:'<main></main>'}));
 await p.goto('https://fixture.test/');
 await p.addScriptTag({content:fs.readFileSync('daily-presence-v245.mjs','utf8').replaceAll('export ','')});
 await p.evaluate(async({rows,items,absent})=>{
 window.calls=[];const client={rpc:async(n,a)=>{calls.push(n);return {data:a?.p_missing?absent:a?.p_key?items:rows}}};
 const user={user_id:'abc',active:true,role:'user'};
 await markVisit(client,user);await markVisit(client,user);
 mountVisits(document.querySelector('main'),client);
 },{rows,items,absent});
 assert.equal(await p.evaluate(()=>calls.length),2);
 await p.getByRole('button',{name:/^A ·/}).click();
 assert.equal(await p.locator('li').count(),1);assert.equal(await p.locator('li b').count(),0);
 assert.equal(await p.evaluate(()=>calls.length),3);
 await p.getByRole('button',{name:/^A ·/}).click();
 assert.equal(await p.locator('li').isVisible(),false);
 const follow=p.getByRole('button',{name:/^B ติดตาม/});
 assert.equal(await p.getByRole('button',{name:/^A ติดตาม/}).isDisabled(),true);
 await follow.click();
 assert.equal(await p.locator('li:visible').innerText(),'missing B');
 await follow.click();await follow.click();
 assert.equal(await p.evaluate(()=>calls.length),4);
 await p.locator('input').fill('');
 assert.equal(await p.locator('li').count(),0);
 console.log('PASS summary, on-demand list, day reset, once per day',width);
 }}finally{await b.close()}
}
run().catch(e=>{console.error(e.message);process.exitCode=1});
