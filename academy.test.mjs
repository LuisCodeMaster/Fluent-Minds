import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {academy} from './academy.mjs';
import {activities} from './course.mjs';
import {pixGateway} from './pix.mjs';

test('Recurring bills and Pix validate owner, amount and provider approval',async()=>{
  const {a,staff,db}=setup();
  active(db);
  db.exec("INSERT INTO renewals VALUES(1,date('now','start of month','-1 month'))");
  const school=academy(db);
  school.renew();school.renew();
  const bills=a('home').bills;
  assert.ok(bills.length>=2);
  assert.equal(new Set(bills.map(b=>b.due)).size,bills.length);
  const id=bills[0].id;
  let ref,status='pending',amount=60;
  const gateway=pixGateway(db,'mock',async(url,options)=>{
    if(options.body)ref=JSON.parse(options.body).external_reference;
    return Response.json({id:123,status,transaction_amount:amount,payment_method_id:'pix',currency_id:'BRL',
      external_reference:ref,date_of_expiration:'2099-01-01T15:00:00Z',date_approved:'2026-01-02T01:00:00Z',
      point_of_interaction:{transaction_data:{qr_code:'example'}}});
  });
  await assert.rejects(gateway.payment(2,id,true));
  assert.throws(()=>gateway.prepare(2,id));
  gateway.prepare(1,id);
  gateway.prepare(1,id);
  assert.equal((await gateway.payment(1,id,true)).code,'example');
  status='approved';amount=59;
  await assert.rejects(gateway.payment(1,id));
  assert.equal(a('home').bills[0].paid,0);
  amount=60;
  await gateway.reconcile();
  assert.equal(a('home').bills[0].day,'2026-01-01');
  assert.equal(a('home').bills[0].paid,1);
  db.close();
});

function active(db){
  db.exec("INSERT INTO enrollment VALUES(1,'11999999999',4,'',0,1)");
}
function setup(){
  const db=new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE students(id INTEGER PRIMARY KEY,name TEXT,email TEXT,progress TEXT);
    CREATE TABLE requests(id INTEGER PRIMARY KEY,slot TEXT,confirmed INTEGER);
    INSERT INTO students VALUES(1,'A','a@test.com','{}'),(2,'B','b@test.com','{"lesson0":10}');`);
  const school=academy(db);
  const role=id=>(op,values={})=>school.handle(id,{op,...values});
  return {staff:role(0),a:role(1),b:role(2),db};
}
test('Course order, review, unique XP, weekly scores and old progress',()=>{
  const {a,b,db}=setup();
  active(db);
  assert.equal(b('home').xp,10);
  assert.equal(b('home').rank.length,0);
  assert.throws(()=>a('step',{step:1,answer:'test'}));
  assert.deepEqual(a('step',{step:0,answer:'wrong'}).state.review,[0]);
  for(const [step,item] of activities.entries()){
    const answer=[item.answer].flat()[0];
    const data=a('step',{step,answer});
    assert.equal(data.earned,20);
    assert.deepEqual(data.state.review,[]);
    assert.equal(a('step',{step,answer}).earned,0);
  }
  const result=a('home');
  assert.equal(result.steps.length,120);
  assert.equal(result.streak,1);
  assert.equal(result.rank[0].points,2400);
  assert.equal(b('home').steps.length,0);
});
test('Migration, missions and teacher resources preserve ownership and unique rewards',()=>{
  const {db}=setup();
  active(db);
  db.exec(`DELETE FROM courseVersion; INSERT INTO rewards VALUES(1,'step3','2024-01-01',20);
    INSERT INTO attempts VALUES(1,3,1,1)`);
  academy(db);
  const school=academy(db);
  const run=(op,params)=>school.handle(1,{op,...params});
  assert.deepEqual(run('home').finished,[30]);
  assert.deepEqual(run('home').review,[30]);
  assert.equal(run('home').next,0);
  assert.throws(()=>run('publish'));
  school.handle(0,{op:'publish',title:'Class',body:'A',prompt:'B',solution:'C'});
  assert.equal(run('home').resources[0].solution,undefined);
  assert.equal(run('extra',{id:1,answer:'c'}).earned,15);
  assert.equal(run('extra',{id:1,answer:'c'}).earned,0);
  assert.throws(()=>run('mission',{period:'day'}));
  run('goals',{daily:10,weekly:1});
  assert.equal(run('mission',{period:'day'}).xp,40);
  assert.throws(()=>run('mission',{period:'day'}));
  assert.equal(run('mission',{period:'week'}).xp,70);
  assert.equal(run('dress',{style:1}).style,1);
  db.close();
});
test('A streak medal survives a break and counts distinct study days',()=>{
  const {a,db}=setup();
  const add=db.prepare('INSERT INTO rewards VALUES(1,?,?,10)');
  ['2020-02-28','2020-02-29','2020-02-29','2020-03-01','2020-03-04'].forEach((day,i)=>add.run('practice'+i,day));
  const state=a('home');
  assert.equal(state.streak,0);
  assert.equal(state.bestStreak,3);
  db.close();
});
test('Teacher-only operations, task ownership, calendar conflicts and grades',()=>{
  const {staff,a,b,db}=setup();
  active(db);
  assert.throws(()=>a('staff'));
  assert.throws(()=>a('settings',{receiver:'Foo'}));
  staff('assign',{user:1,prompt:'Write a story.'});
  const id=a('home').tasks[0].id;
  assert.throws(()=>b('submit',{id,answer:'Other'}));
  a('submit',{id,answer:'My story.'});
  staff('grade',{id,feedback:'Good!'});
  assert.equal(a('home').tasks[0].feedback,'Good!');
  assert.deepEqual(b('home').tasks,[]);
  const slot='2030-01-20T10:00';
  staff('schedule',{user:1,slot});
  assert.throws(()=>staff('schedule',{user:2,slot}));
  staff('attendance',{id:1,status:'Presente'});
  assert.equal(a('home').classes[0].attendance,'Presente');
});
test('Monthly invoices use the enrolled plan even if an older client sends another rate',()=>{
  for(const [plan,cents] of [[4,6000],[8,12000],[12,18000]]){
    const {staff,a}=setup();
    const enrollment=a('enroll',{phone:'61999999999',plan});
    assert.equal(enrollment.plan.monthlyCents,cents);
    staff('invoice',{user:1,due:'2030-02-05',rate:2000});
    assert.equal(a('home').bills[0].cents,cents);
  }
});
test('Enrollment, discount, BR Code, private billing and manual settlement',()=>{
  const {staff,a,b}=setup();
  const request={phone:'61999999999',code:'welcome',plan:4};
  assert.throws(()=>a('enroll',request));
  staff('coupon',{code:'WELCOME',percent:15});
  a('enroll',request);
  const invoice={user:1,due:'2030-01-05'};
  assert.throws(()=>staff('activate',{user:1,active:1}));
  staff('invoice',invoice);
  assert.throws(()=>staff('invoice',invoice));
  assert.equal(a('home').bills[0].cents,5100);
  staff('settings',{receiver:'Luís',city:'Brasília',pixKey:'test@example.org'});
  const {id,pix}=a('home').bills[0];
  assert.match(pix,/540551\.005802BR5904LUIS6008BRASILIA/);
  let crc=0xffff;
  for(const byte of Buffer.from(pix.slice(0,-4))){
    let x=byte^(crc>>8);
    x^=x>>4;
    crc=((crc<<8)^(x<<12)^(x<<5)^x)&0xffff;
  }
  assert.equal(parseInt(pix.slice(-4),16),crc);
  assert.deepEqual(b('home').bills,[]);
  assert.throws(()=>a('paid',{id,paid:1}));
  staff('paid',{id,paid:1});
  staff('activate',{user:1,active:1});
  assert.equal(a('home').bills[0].paid,1);
  assert.equal(a('home').bills[0].pix,undefined);
});
