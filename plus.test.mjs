import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync,backup} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {backend} from './backend.mjs';
import {assessment,catalog} from './practice.mjs';
import {verifyBackup,restore} from './recovery.mjs';
import {assessSpeech} from './services.mjs';

const details={name:'Alice',email:'alice@example.org',password:'For-tests-only1'};
function setup(t,mail){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const api=backend(db,{origin:'https://example.test',secret:'setup',mail});
  function device(){
    const req={headers:{'user-agent':'Chrome/120 Windows'},socket:{remoteAddress:t.name}};
    return (op,data={})=>api(op,data,req,{setHeader:(_,cookie)=>req.headers.cookie=cookie});
  }
  return {db,device};
}
function env(t,name,value){
  const old=process.env[name];
  process.env[name]=value;
  t.after(()=>{if(old===undefined)delete process.env[name];else process.env[name]=old;});
}
test('Professor: segundo fator de uso único, auditoria e revogação de outro navegador',async t=>{
  env(t,'FM_TEACHER_MFA','1');
  const inbox=[];
  const {device}=setup(t,(_,title,body)=>inbox.push(body.match(/#second=([a-f0-9]{64})/)[1]));
  const a=device(),b=device();
  assert.equal((await a('createTeacher',{...details,secret:'setup'})).second,true);
  await assert.rejects(a('agenda'));
  const token=inbox.pop();
  await a('second',{token});
  await assert.rejects(b('second',{token}));
  await b('admin',details);
  await b('second',{token:inbox.pop()});
  const {devices,log}=await a('security');
  assert.equal(devices.length,2);
  assert.equal(devices[0].current,1);
  assert.equal(log.length,2);
  await a('security',{op:'revoke'});
  await assert.rejects(b('agenda'));
  await a('agenda');
});
test('Provas: catálogo público sem gabarito, correção, XP único e primeiro resultado do duelo',async t=>{
  const {device}=setup(t);
  const a=device(),b=device();
  const alice=await a('register',details);
  const bob=await b('register',{...details,email:'b@example.org',ref:alice.code});
  assert.equal((await a('start')).student.invites,1);
  const data=JSON.parse(readFileSync('assets/catalog.js','utf8').split('=').slice(1).join('=').trim().slice(0,-1));
  assert.deepEqual(data.catalog,catalog);
  assert.equal(data.items.length,120);
  assert.ok(data.items.every(q=>!('answer' in q)&&!('hint' in q)));
  const words=JSON.parse(readFileSync('assets/practice-words.json'));
  const dict=JSON.parse(readFileSync('assets/dictionary.json'));
  assert.equal(new Set(words).size,1200);
  assert.ok(words.every(w=>dict[w]?.length));
  await a('practice',{op:'duel',code:bob.code,exam:60});
  const answer=exam=>({op:'grade',exam,answers:assessment(exam).map(q=>[q.answer].flat()[0])});
  await assert.rejects(b('practice',{...answer(0),owner:alice.code}));
  await assert.rejects(a('practice',{op:'grade',exam:0,answers:[]}));
  await b('practice',{op:'grade',exam:60,answers:Array(15).fill('incorrect')});
  for(let exam=0;exam<68;exam++){
    if(exam>=40&&exam<60)continue;
    const grade=await a('practice',answer(exam));
    assert.equal(grade.score,exam<60?3:15);
    assert.equal(grade.earned,exam<60?5:30);
  }
  assert.equal((await a('practice',answer(60))).earned,0);
  await b('practice',answer(60));
  const {matches:[match]}=await a('practice',{op:'results'});
  assert.deepEqual([match.a,match.b],[15,0]);
});
test('A1–B2: mantém XP anterior sem incluir módulos retirados na trilha, nos simulados ou no certificado',async t=>{
  const {db,device}=setup(t);
  const a=device();
  await a('register',details);
  db.exec(`INSERT INTO rewards VALUES(1,'step120','2026-01-01',20);
    INSERT INTO attempts VALUES(1,120,1,1);
    INSERT INTO assessments VALUES(1,40,3),(1,68,15),(1,67,12);
    INSERT INTO practice VALUES(1,192,1,'2026-01-01')`);
  const state=await a('academy',{op:'home'});
  assert.equal(state.xp,20);
  assert.deepEqual(state.review,[]);
  assert.deepEqual(state.finished,[]);
  assert.deepEqual([...new Set(state.activities.map(q=>q.level))],['A1','A2','B1','B2']);
  assert.deepEqual((await a('practice',{op:'results'})).scores.map(r=>r.exam),[67]);
  assert.deepEqual((await a('campus',{op:'record'})).practice,[]);
  await assert.rejects(a('academy',{op:'voice',scene:43}));
  await assert.rejects(a('campus',{op:'exam',unit:4,answers:Array(12).fill('test')}),{cause:'input'});
  for(const exam of [40,59,68,71])await assert.rejects(a('practice',{op:'grade',exam,answers:[]}));
  const add=db.prepare("INSERT INTO rewards VALUES(1,?,'2026-01-01',20)");
  for(let i=0;i<119;i++)add.run('step'+i);
  await assert.rejects(a('campus',{op:'issue'}));
  add.run('step119');
  assert.ok((await a('campus',{op:'issue'})).certificate.code);
});
test('Diário da aula: só o professor publica e só o aluno da turma recebe',async t=>{
  const {device}=setup(t);
  const a=device(),b=device(),teacher=device();
  await a('register',details);
  await b('register',{...details,email:'b@example.org'});
  await teacher('createTeacher',{...details,secret:'setup'});
  await teacher('academy',{op:'schedule',user:1,slot:'2035-02-01T17:00',minutes:45});
  const note={op:'journal',lesson:1,topic:'Travel',plan:'Practice directions'};
  await assert.rejects(a('practice',note));
  await teacher('practice',note);
  assert.equal((await a('academy',{op:'home'})).classes[0].topic,'Travel');
  assert.equal((await b('academy',{op:'home'})).classes.length,0);
  await teacher('academy',{op:'unschedule',id:1});
  await teacher('academy',{op:'schedule',user:2,slot:'2035-02-01T17:00',minutes:45});
  assert.equal((await b('academy',{op:'home'})).classes[0].topic,null);
});
test('Recuperação: preserva progresso, invalida sessões e recusa arquivo corrompido ou destino existente',async t=>{
  const {db,device}=setup(t);
  const student=device();
  await student('register',details);
  await student('academy',{op:'voice',scene:42});
  const dir=mkdtempSync(join(tmpdir(),'fm-recovery-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const src=join(dir,'backup.sqlite'),dst=join(dir,'new.sqlite');
  await backup(db,src);
  assert.equal(restore(src,dst).alunos,1);
  assert.throws(()=>restore(src,dst));
  const copy=new DatabaseSync(dst);
  assert.equal(copy.prepare('SELECT xp FROM rewards').get().xp,15);
  assert.equal(copy.prepare('SELECT count(*) n FROM sessions').get().n,0);
  copy.close();
  writeFileSync(src,'corrupt');
  assert.throws(()=>verifyBackup(src));
});
test('Pronúncia: resultado simulado grava notas e palavra, sem áudio',async t=>{
  env(t,'SPEECH_REGION','eastus');env(t,'SPEECH_KEY','test');
  const {db}=setup(t);
  const wav=Buffer.alloc(2048);
  wav.write('RIFF');wav.write('WAVE',8);
  const sample={phrase:'Two',audio:wav.toString('base64')};
  const mock=async()=>Response.json({NBest:[{AccuracyScore:72,FluencyScore:80,Words:[{Word:'two',Phonemes:[{Phoneme:'t',AccuracyScore:66}]}]}]});
  await assert.rejects(assessSpeech(db,undefined,sample,mock));
  const result=await assessSpeech(db,1,sample,mock);
  assert.equal(result.phones[0].phone,'t');
  assert.equal(db.prepare('SELECT * FROM speechLog').get().word,'two');
});
