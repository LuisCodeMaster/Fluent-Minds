import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {backend} from './backend.mjs';
import {processRequest} from './netlify/functions/api.mjs';
import {activities} from './course.mjs';

const origin='https://example.test';
function school(){
  const db=new DatabaseSync(':memory:');
  const outbox=[];
  const api=backend(db,{origin,secret:'setup',mail:(to,title,body)=>outbox.push({to,title,body})});
  const session=()=>{
    const req={headers:{},socket:{remoteAddress:'127.0.0.1'}};
    return (action,body={})=>api(action,body,req,{setHeader:(key,cookie)=>req.headers.cookie=cookie});
  };
  return {session,outbox,db};
}
const details={name:'Teste',email:'test@example.org',password:'Example-only-123'};
const token=mail=>mail.body.match(/=([a-f0-9]{64})/)[1];
test('Placement upgrade preserves old results and grants XP only once per activity',async()=>{
  const {session,outbox}=school();
  const user=session();
  await user('register',details);
  await user('confirm',{token:token(outbox.pop())});
  await user('login',details);
  const save=(key,value)=>user('progress',{key,value});
  const old=await save('level',9);
  assert.equal((await save('level20',19)).game.xp,old.game.xp);
  await save('perfect',0);
  await save('perfect',5);
  await assert.rejects(save('level20',21));
  await assert.rejects(save('perfect',6));
  const {student}=await user('start');
  assert.deepEqual(student.progress,{level:9,level20:19,perfect:5});
  assert.equal(student.game.xp,old.game.xp+10);
});
test('Teacher activation, one-use confirmation, recovery and session revocation',async()=>{
  const {session,outbox}=school();
  const a=session(),admin=session(),b=session();
  await assert.rejects(admin('createTeacher',details));
  await admin('createTeacher',{...details,secret:'setup'});
  await admin('logout');
  await assert.rejects(b('createTeacher',{...details,secret:'setup'}));
  await admin('admin',details);
  assert.equal((await a('register',details)).pending,true);
  assert.equal((await a('start')).student,null);
  const verification=token(outbox.pop());
  await b('confirm',{token:verification});
  await assert.rejects(b('confirm',{token:verification}));
  await a('login',details);
  await b('request',{email:details.email});
  const reset=token(outbox.pop());
  await b('reset',{token:reset,password:'New-example-password'});
  assert.equal((await a('start')).student,null);
  await assert.rejects(b('reset',{token:reset,password:'Another-password'}));
  await b('login',{...details,password:'New-example-password'});
});
test('Books, exams, shop, groups, chats, certificate and reconciliation',async()=>{
  const {session,outbox,db}=school();
  const a=session(),b=session(),admin=session();
  await admin('createTeacher',{...details,secret:'setup'});
  for(const [client,email] of [[a,'student1@example.org'],[b,'student2@example.org']]){
    await client('register',{...details,email});
    await client('confirm',{token:token(outbox.pop())});
    await client('login',{...details,email});
  }
  db.exec("INSERT INTO enrollment VALUES(1,'61999999999',4,'',0,1),(2,'61999999999',4,'',0,1)");
  const student=(op,d)=>a('campus',{op,...d});
  const teacher=(op,d)=>admin('campus',{op,...d});
  await assert.rejects(student('grade',{grade:90,note:'test'}));
  await assert.rejects(student('issue'));
  await assert.rejects(student('shop',{item:0}));
  for(let num=0;num<192;num++){
    const answer=globalThis.fmVocabulary.flatMap(u=>u[3])[Math.floor(num/4)][num%4===0?1:0];
    assert.ok((await student('drill',{num,answer})).correct);
  }
  const answers=globalThis.fmVocabulary[0][3].map(w=>w[0]);
  assert.equal((await student('exam',{unit:0,answers})).score,12);
  assert.equal((await student('shop',{item:0})).balance,394);
  assert.equal((await student('shop',{item:0})).balance,394);
  await student('chat',{body:'Hello'});
  assert.equal((await b('campus',{op:'chat',user:1})).length,0);
  assert.equal((await teacher('chat',{user:1})).length,1);
  await teacher('group',{title:'A1',members:[1,2]});
  await teacher('groupTask',{id:1,prompt:'Hello!'});
  assert.equal((await a('academy',{op:'home'})).tasks.length,1);
  await teacher('grade',{user:1,grade:90,note:'Good!'});
  assert.equal((await student('record')).report.grade,90);
  for(const [step,item] of activities.entries())await a('academy',{op:'step',step,answer:[item.answer].flat()[0]});
  const {certificate}=await student('issue');
  assert.equal((await session()('campus',{op:'verify',code:certificate.code})).name,'Teste');
  await admin('academy',{op:'invoice',user:1,rate:1500,due:'2030-01-10'});
  const entries=[{ref:'E0001',id:1,day:'2030-01-10',amount:5999}];
  assert.equal((await teacher('reconcile',{entries})).matched,0);
  entries[0].amount=6000;
  assert.equal((await teacher('reconcile',{entries})).matched,1);
  assert.equal((await teacher('reconcile',{entries})).matched,0);
});
test('Only the teacher publishes slots and lessons cannot overlap across midnight',async()=>{
  const {session,db}=school();
  const admin=session(),visitor=session();
  await admin('createTeacher',{...details,secret:'setup'});
  await visitor('register',details);
  const date=new Date(Date.now()+7*86400000);
  const slot=date.toISOString().slice(0,10)+'T23:45';
  const following=new Date(+date+86400000).toISOString().slice(0,10);
  const publish={op:'publishSlot',slot,minutes:45,weeks:4};
  await assert.rejects(visitor('academy',publish));
  await assert.rejects(visitor('agenda'));
  await assert.rejects(admin('academy',{...publish,slot:'2020-01-01T09:00'}));
  await assert.rejects(admin('academy',{...publish,slot:'2099-02-30T09:00'}));
  await admin('academy',publish);
  const {slots}=await visitor('availability');
  assert.equal(slots.length,4);
  assert.deepEqual({...slots[0]},{slot,minutes:45});
  const regular={op:'schedule',slot:following+'T00:15',user:1};
  await assert.rejects(admin('academy',{...regular,slot:following+'T10:00'}),/matrícula ativa/);
  db.exec("INSERT INTO enrollment VALUES(1,'61999999999',4,'',0,1)");
  await assert.rejects(admin('academy',regular));
  const contact={name:'Visitante',phone:'61999998888'};
  await assert.rejects(visitor('book',{...contact,slot,minutes:30}));
  await admin('academy',{op:'withdrawSlot',...slots[1]});
  await assert.rejects(visitor('book',{...contact,...slots[1]}));
  await visitor('book',{...contact,...slots[0]});
  await assert.rejects(admin('academy',regular));
  await admin('academy',{...regular,slot:following+'T00:30'});
  const {requests}=await admin('agenda');
  assert.equal(requests[0].confirmed,1);
  await admin('moderate',{command:'cancel',id:requests[0].id});
  assert.equal((await visitor('availability')).slots.length,2);
  await assert.rejects(admin('academy',publish));
  assert.equal((await visitor('availability')).slots.length,2);
  await admin('academy',{...publish,weeks:1});
});
function snapshotSession(){
  let version=0,current=null;
  const store={
    getWithMetadata:async()=>current,
    set:async(_,bytes,condition)=>{
      if(current?condition.onlyIfMatch!==current.etag:!condition.onlyIfNew)return {modified:false};
      current={data:bytes,etag:String(++version)};return {modified:true};
    }
  };
  const call=(action,body={},cookie='')=>processRequest(new Request(origin+'/api/'+action,{
    method:'POST',headers:{origin,'content-type':'application/json',cookie},body:JSON.stringify(body)
  }),{params:{action},ip:'test'},store);
  return call;
}
test('Netlify function: independent invocations persist and retry concurrent registrations',async()=>{
  const call=snapshotSession();
  const [a,b]=await Promise.all([call('register',details),call('register',{...details,name:'B',email:'b@example.org'})]);
  assert.equal(a.status,200);assert.equal(b.status,200);
  const start=await call('start',{},b.headers.get('set-cookie'));
  assert.equal((await start.json()).student.name,'B');
});
test('Netlify: acessos simultâneos disputam a última tentativa sem ultrapassar a cota',async()=>{
  const call=snapshotSession();
  const first=await call('train');
  const cookie=first.headers.get('set-cookie').split(';')[0];
  for(let i=3;i>0;i--)assert.equal((await (await call('train',{},cookie)).json()).exercise,i);
  const last=await Promise.all([call('train',{},cookie),call('train',{},cookie)]);
  assert.deepEqual(last.map(r=>r.status).sort(),[200,400]);
  const login=await call('register',details);
  const student=login.headers.get('set-cookie');
  assert.equal((await call('material',{file:'lessons/10.mp4'},student)).status,200);
  assert.equal((await call('material',{file:'lessons/11.mp4'},student)).status,400);
  assert.equal((await call('material',{file:'B2.pdf'},student)).status,400);
});
test('Two simultaneous visitors cannot reserve the same published slot',async t=>{
  const call=snapshotSession();
  const oldSecret=process.env.FM_ADMIN_SETUP;
  process.env.FM_ADMIN_SETUP='schedule-test';
  t.after(()=>{if(oldSecret===undefined)delete process.env.FM_ADMIN_SETUP;else process.env.FM_ADMIN_SETUP=oldSecret;});
  const login=await call('createTeacher',{...details,secret:'schedule-test'});
  const cookie=login.headers.get('set-cookie');
  const slot=new Date(Date.now()+86400000).toISOString().slice(0,10)+'T14:00';
  const published=await call('academy',{op:'publishSlot',slot,minutes:30},cookie);
  assert.equal(published.status,200);
  const results=await Promise.all(['61999991111','61999992222'].map(phone=>call('book',{name:'Test',slot,minutes:30,phone})));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);
  assert.deepEqual(await (await call('availability')).json(),{slots:[]});
  assert.equal((await (await call('agenda',{},cookie)).json()).requests.length,1);
});
