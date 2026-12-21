import {activities,normalize,units,isCurrentExam} from './course.mjs';
import {access,checkAccess,consume,dayBR,premium,previewStep,previewUnit,setupAccess} from './access.mjs';

const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const shift=(day,n)=>new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10);
const brasiliaNow=()=>new Date(Date.now()-3*3600000).toISOString().slice(0,16);
function slotTime(value){
  const slot=field(value,16);
  day(slot.slice(0,10));
  check(/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(slot),'Horário inválido.');
  return slot;
}
function duration(value=60){
  check([30,45,60,90].includes(value),'Duração inválida.');
  return value;
}
function check(value,message='Confira os dados preenchidos.') {
  if(!value) throw new Error(message,{cause:'input'});
}
function field(value,size=500) {
  check(typeof value==='string' && value.trim() && value.length<=size);
  return value.trim();
}
function day(value) {
  check(typeof value==='string' && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) && shift(value,0)===value,'Data inválida.');
  return value;
}
function number(value,min,max) {
  const n=Number(value);
  check(Number.isSafeInteger(n) && n>=min && n<=max);
  return n;
}
function postal(value,max) {
  return field(field(value,80).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9 ]/g,''),max);
}
function pix({pixKey,receiver,city},bill) {
  const tag=(id,value)=>id+String(value.length).padStart(2,'0')+value;
  const account=tag('00','br.gov.bcb.pix')+tag('01',pixKey);
  const body='000201'+tag('26',account)+'520400005303986'+tag('54',(bill.cents/100).toFixed(2))+
    '5802BR'+tag('59',receiver)+tag('60',city)+tag('62',tag('05','FM'+bill.id))+'6304';
  // CRC-16/CCITT-FALSE as specified by BR Code.
  let crc=0xffff;
  for(const c of body) {
    crc^=c.charCodeAt(0)<<8;
    for(let i=0;i<8;i++) crc=((crc<<1)^((crc&0x8000)?0x1021:0))&65535;
  }
  return body+crc.toString(16).padStart(4,'0').toUpperCase();
}

export function academy(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS rewards(user INTEGER, activity TEXT, date TEXT, xp INTEGER, PRIMARY KEY(user,activity));
    CREATE TABLE IF NOT EXISTS attempts(user INTEGER, step INTEGER, mistakes INTEGER, review INTEGER, PRIMARY KEY(user,step));
    CREATE TABLE IF NOT EXISTS portraits(user INTEGER PRIMARY KEY, avatar INTEGER);
    CREATE TABLE IF NOT EXISTS homework(id INTEGER PRIMARY KEY,user INTEGER,prompt TEXT,answer TEXT,feedback TEXT);
    CREATE TABLE IF NOT EXISTS classes(id INTEGER PRIMARY KEY,user INTEGER,slot TEXT UNIQUE,attendance TEXT DEFAULT 'Agendada');
    CREATE TABLE IF NOT EXISTS enrollment(user INTEGER PRIMARY KEY,phone TEXT,plan INTEGER,coupon TEXT,discount INTEGER,active INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS discounts(code TEXT PRIMARY KEY,percent INTEGER);
    CREATE TABLE IF NOT EXISTS billing(id INTEGER PRIMARY KEY AUTOINCREMENT,user INTEGER,due TEXT,cents INTEGER,paid INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS paymentInfo(id INTEGER PRIMARY KEY,pixKey TEXT,receiver TEXT,city TEXT);
    CREATE TABLE IF NOT EXISTS openings(slot TEXT PRIMARY KEY,minutes INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS courseVersion(version INTEGER PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS resources(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT,body TEXT,prompt TEXT,solution TEXT);
    CREATE TABLE IF NOT EXISTS goals(user INTEGER PRIMARY KEY,daily INTEGER,weekly INTEGER);
    CREATE TABLE IF NOT EXISTS wardrobe(user INTEGER PRIMARY KEY,style INTEGER);
    CREATE TABLE IF NOT EXISTS payments(bill INTEGER PRIMARY KEY,day TEXT);
    CREATE TABLE IF NOT EXISTS renewals(user INTEGER PRIMARY KEY,due TEXT);
    CREATE TABLE IF NOT EXISTS journals(lesson INTEGER PRIMARY KEY,topic TEXT,plan TEXT);
    CREATE TABLE IF NOT EXISTS assessments(user INTEGER,exam INTEGER,best INTEGER,PRIMARY KEY(user,exam));
    CREATE TABLE IF NOT EXISTS speechLog(user INTEGER,day TEXT,accuracy REAL,fluency REAL,word TEXT);
    CREATE TABLE IF NOT EXISTS pixOrders(bill INTEGER PRIMARY KEY,ref TEXT UNIQUE,provider TEXT UNIQUE,code TEXT,expires INTEGER);
    CREATE INDEX IF NOT EXISTS request_time ON requests(slot);
  `);
  for(const table of ['classes','requests']){
    if(!db.prepare(`PRAGMA table_info(${table})`).all().some(c=>c.name==='minutes')){
      db.exec(`ALTER TABLE ${table} ADD COLUMN minutes INTEGER NOT NULL DEFAULT 60`);
    }
  }
  const query=sql=>db.prepare(sql);
  setupAccess(db);
  // Each former three-step module is now the first unit of its 30-step level.
  if(!query('SELECT 1 FROM courseVersion WHERE version=2').get()){
    db.exec('BEGIN IMMEDIATE');
    try{
      for(let i=17;i>=3;i--){
        const next=Math.floor(i/3)*30+i%3;
        query('UPDATE rewards SET activity=? WHERE activity=?').run('step'+next,'step'+i);
        query('UPDATE attempts SET step=? WHERE step=?').run(next,i);
      }
      db.exec('INSERT INTO courseVersion VALUES(2); COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
  const openings=()=>query('SELECT slot,minutes FROM openings WHERE slot>? ORDER BY slot').all(brasiliaNow());
  function checkFree(slot,minutes){
    const start=Date.parse(slot+'-03:00');
    const lower=new Date(start-3*3600000-90*60000).toISOString().slice(0,16);
    const upper=new Date(start-3*3600000+minutes*60000).toISOString().slice(0,16);
    for(const table of ['requests','classes','openings']){
      const nearby=query(`SELECT slot,minutes FROM ${table} WHERE slot>? AND slot<?`).all(lower,upper);
      check(!nearby.some(item=>Date.parse(item.slot+'-03:00')+item.minutes*60000>start),
        'Esse período já tem uma aula, pedido ou vaga publicada. Confira o calendário.');
    }
  }
  function reserve(data,name,phone){
    const slot=slotTime(data.slot),minutes=duration(data.minutes);
    check(slot>brasiliaNow(),'Escolha um horário futuro.');
    db.exec('BEGIN IMMEDIATE');
    try{
      check(query('DELETE FROM openings WHERE slot=? AND minutes=?').run(slot,minutes).changes,
        'A vaga mudou ou já foi reservada. Escolha outro horário.');
      checkFree(slot,minutes);
      query('INSERT INTO requests(name,phone,slot,minutes,confirmed) VALUES(?,?,?,?,1)').run(name,phone,slot,minutes);
      db.exec('COMMIT');
      return {slot,minutes};
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
  const reward=(id,key,xp=10,date=today())=>query('INSERT OR IGNORE INTO rewards VALUES(?,?,?,?)').run(id,key,date,xp).changes;
  function credit(id,key,value) {
    check(!key.startsWith('day')||key==='day'+today(),'O desafio mudou. Recarregue a página.');
    if(key==='level20') key='level';
    if(value || key==='level' || key==='perfect') reward(id,key);
  }
  // Retain earlier achievements without assigning them to the current week.
  for(const row of query('SELECT id,progress FROM students').all()) {
    for(const [key,value] of Object.entries(JSON.parse(row.progress))) {
      if(key==='level20'||key==='perfect') reward(row.id,key==='level20'?'level':key,10,'');
      else if(value || key==='level') reward(row.id,key,10,key.startsWith('day')?key.slice(3):'');
    }
  }
  function score(id) {
    const events=query('SELECT activity,date,xp FROM rewards WHERE user=? ORDER BY date').all(id);
    const days={};
    let xp=0;
    for(const event of events) {
      xp+=event.xp;
      if(event.date&&!event.activity.startsWith('mission')) days[event.date]=(days[event.date]||0)+event.xp;
    }
    const now=today();
    let streak=0;
    for(let date=days[now]?now:shift(now,-1);days[date];date=shift(date,-1)) streak++;
    let bestStreak=0,run=0,previous;
    for(const date of Object.keys(days)){
      run=previous===shift(date,-1)?run+1:1;
      bestStreak=Math.max(bestStreak,run);
      previous=date;
    }
    const steps=events.filter(e=>/^step\d+$/.test(e.activity)&&Number(e.activity.slice(4))<activities.length);
    const finished=steps.map(e=>Number(e.activity.slice(4)));
    const full=premium(db,id);
    const next=activities.findIndex((_,index)=>(full||previewStep(index))&&!finished.includes(index));
    const monday=shift(now,-((new Date(now).getUTCDay()+6)%7));
    const goals=query('SELECT daily,weekly FROM goals WHERE user=?').get(id)||{daily:20,weekly:4};
    const studyDays=Object.keys(days).filter(d=>d>=monday&&d<=now).length;
    return {
      finished,next:next<0?activities.length:next,total:activities.length,
      goals,studyDays,weeklyClaimed:events.some(e=>e.activity==='mission'+monday),
      dailyClaimed:events.some(e=>e.activity==='mission-day'+now),
      style:query('SELECT style FROM wardrobe WHERE user=?').get(id)?.style||0,
      calendar:Object.entries(days).filter(([day])=>day>=shift(now,-62)).map(([date,xp])=>({date,xp})),
      xp,streak,bestStreak,avatar:query('SELECT avatar FROM portraits WHERE user=?').get(id)?.avatar||0,
      week:Array.from({length:7},(_,i)=>{const date=shift(now,i-6);return {date,xp:days[date]||0};}),
      steps:steps.map(e=>e.date),
      voices:events.filter(e=>e.activity.startsWith('voice')&&Number(e.activity.slice(5))<units.length+3).map(e=>e.activity),
      review:query('SELECT step FROM attempts WHERE user=? AND review=1 AND step<? ORDER BY step').all(id,activities.length).map(r=>r.step).filter(i=>full||previewStep(i))
    };
  }
  function summary(id) {
    const {steps,review,voices,...stats}=score(id);
    const nextClass=premium(db,id)&&query("SELECT slot FROM classes WHERE user=? AND attendance='Agendada' AND slot>=? ORDER BY slot LIMIT 1").get(id,brasiliaNow());
    return {...stats,completed:steps.length,nextClass:nextClass?.slot,nextTitle:activities[stats.next]?.title};
  }
  const info=()=>query('SELECT * FROM paymentInfo WHERE id=1').get();
  const tasks=id=>query('SELECT * FROM homework WHERE user=? ORDER BY id DESC').all(id);
  const lessons=id=>query('SELECT c.*,j.topic,j.plan FROM classes c LEFT JOIN journals j ON j.lesson=c.id WHERE user=? ORDER BY slot DESC').all(id);
  // Mensalidade em centavos para quatro semanas de aulas.
  const plans=[1,2,3].map(weekly=>({weekly,lessons:weekly*4,cents:weekly*6000}));
  function enrollment(id){
    const row=query(`SELECT e.*,a.bill,a.suspended,b.paid FROM enrollment e LEFT JOIN admission a ON a.user=e.user
      LEFT JOIN billing b ON b.id=a.bill WHERE e.user=?`).get(id);
    if(!row)return;
    const plan=plans.find(p=>p.lessons===row.plan);
    return {...row,monthlyCents:Math.round(plan.cents*(100-row.discount)/100)};
  }
  const bills=id=>query('SELECT b.*,p.day FROM billing b LEFT JOIN payments p ON b.id=p.bill WHERE b.user=? ORDER BY due DESC').all(id);
  function renew(){
    const until=shift(today(),7);
    for(const row of query('SELECT * FROM renewals WHERE due<=?').all(until)){
      const plan=enrollment(row.user);
      if(!plan?.active)continue;
      let due=row.due;
      while(due<=until){
        const month=due.slice(0,7);
        query(`INSERT INTO billing(user,due,cents) SELECT ?,?,? WHERE NOT EXISTS
          (SELECT 1 FROM billing WHERE user=? AND substr(due,1,7)=?)`).run(row.user,due,plan.monthlyCents,row.user,month);
        due=shift(month+'-01',32).slice(0,7)+due.slice(7);
      }
      query('UPDATE renewals SET due=? WHERE user=?').run(due,row.user);
    }
  }
  function learner(id) {
    const now=today();
    const monday=shift(now,-((new Date(now).getUTCDay()+6)%7));
    const rank=query(`SELECT r.user, SUM(r.xp) AS points, p.avatar FROM rewards r LEFT JOIN portraits p ON p.user=r.user
      WHERE r.date BETWEEN ? AND ? GROUP BY r.user ORDER BY points DESC,r.user`).all(monday,now)
      .map(row=>({alias:`Aluno ${row.user}`,me:row.user===id,points:row.points,avatar:row.avatar||0}));
    const settings=info();
    const progress=score(id);
    const full=premium(db,id);
    return {...progress,access:access(db,id),rank:full?rank:[],tasks:full?tasks(id):[],classes:full?lessons(id):[],plans,plan:enrollment(id),
      resources:full?query(`SELECT id,title,body,prompt,EXISTS(SELECT 1 FROM rewards WHERE user=? AND activity='extra'||resources.id) AS done FROM resources ORDER BY id DESC`).all(id):[],
      automaticPix:!!process.env.MP_ACCESS_TOKEN,
      renewal:query('SELECT due FROM renewals WHERE user=?').get(id)?.due,
      bills:bills(id).map(b=>({...b,...(settings&&!process.env.MP_ACCESS_TOKEN&&!b.paid?{pix:pix(settings,b),receiver:settings.receiver}:{})})),
      activities:activities.map(({answer,hint,...activity},i)=>
        (full||previewStep(i))&&(i===progress.next||progress.finished.includes(i)||(!full&&(i%30===0||progress.finished.includes(i-1))))?activity:
        {title:activity.title,level:activity.level,type:activity.type,locked:!full&&!previewStep(i)})};
  }
  function staff() {
    return {
      resources:query('SELECT * FROM resources ORDER BY id DESC').all(),
      automaticPix:!!process.env.MP_ACCESS_TOKEN,renewals:query('SELECT * FROM renewals').all(),
      students:query('SELECT id,name,email,progress FROM students ORDER BY name').all().map(s=>({
        ...s,progress:JSON.parse(s.progress),...score(s.id),plan:enrollment(s.id),tasks:tasks(s.id),
        scores:query('SELECT exam,best FROM assessments WHERE user=? ORDER BY exam').all(s.id).filter(r=>isCurrentExam(r.exam)),
        errors:query('SELECT step,mistakes FROM attempts WHERE user=? AND mistakes>0 AND step<? ORDER BY review DESC,mistakes DESC LIMIT 5').all(s.id,activities.length).map(e=>({...e,title:activities[e.step]?.title})),
        speech:query('SELECT day,accuracy,fluency,word FROM speechLog WHERE user=? ORDER BY rowid DESC LIMIT 10').all(s.id)
      })),
      classes:query('SELECT c.*,j.topic,j.plan FROM classes c LEFT JOIN journals j ON j.lesson=c.id ORDER BY slot').all(),
      requests:query('SELECT * FROM requests ORDER BY slot').all(),
      openings:openings(),
      bills:query('SELECT * FROM billing ORDER BY paid,due').all(),
      discounts:query('SELECT * FROM discounts ORDER BY code').all(),settings:info()
    };
  }
  function studentAction(user,data) {
    const {op}=data;
    const full=premium(db,user);
    if(['extra','submit','dress'].includes(op))checkAccess(full);
    if(op==='step') {
      const index=number(data.step,0,activities.length-1);
      const item=activities[index];
      const progress=score(user);
      checkAccess(full||previewStep(index));
      check(index===progress.next||progress.finished.includes(index)||(!full&&(index%30===0||progress.finished.includes(index-1))),'Termine a lição anterior.');
      const answers=[item.answer].flat();
      const correct=answers.some(a=>normalize(a)===normalize(field(data.answer,500)));
      const review=progress.review.includes(index);
      consume(db,user);
      query(`INSERT INTO attempts VALUES(?,?,?,?) ON CONFLICT(user,step) DO UPDATE SET
        mistakes=mistakes+excluded.mistakes,review=excluded.review`).run(user,index,+!correct,+!correct);
      const earned=correct && reward(user,'step'+index,20)?20:0;
      return {correct,earned,review,hint:item.hint,solution:answers[0],state:learner(user)};
    }
    if(op==='goals'){
      query('INSERT OR REPLACE INTO goals VALUES(?,?,?)').run(user,number(data.daily,10,100),number(data.weekly,1,7));
    }else if(op==='mission'){
      const s=score(user),now=today();
      const monday=shift(now,-((new Date(now).getUTCDay()+6)%7));
      if(data.period==='day'){
        check(s.week.at(-1).xp>=s.goals.daily,'Complete a meta diária antes de resgatar.');
        check(reward(user,'mission-day'+now,5),'Bônus já resgatado.');
      }else{
        check(data.period==='week'&&s.studyDays>=s.goals.weekly,'Complete a meta semanal antes de resgatar.');
        check(reward(user,'mission'+monday,30),'Bônus já resgatado.');
      }
    }else if(op==='dress'){
      const style=number(data.style,0,3);
      check(score(user).xp>=[0,50,150,300][style],'Acessório ainda bloqueado.');
      query('INSERT OR REPLACE INTO wardrobe VALUES(?,?)').run(user,style);
    }else if(op==='extra'){
      const item=query('SELECT * FROM resources WHERE id=?').get(number(data.id,1,1e9));
      check(item,'Aula indisponível.');
      const correct=normalize(field(data.answer,300))===normalize(item.solution);
      return {correct,earned:correct&&reward(user,'extra'+item.id,15)?15:0,state:learner(user)};
    }else if(op==='beginVoice'||op==='voice'){
      const scene=number(data.scene,0,units.length+2);
      checkAccess(full||scene<3||previewUnit(scene-3));
      if(op==='beginVoice'){
        const state=consume(db,user,'voice');
        if(!full)query('INSERT OR REPLACE INTO voicePass VALUES(?,?,?)').run(user,scene,dayBR());
        return state;
      }
      checkAccess(full||query('DELETE FROM voicePass WHERE user=? AND scene=? AND day=?').run(user,scene,dayBR()).changes,'Inicie a conversa novamente.');
      reward(user,'voice'+scene,15);
    }
    else if(op==='avatar') query('INSERT OR REPLACE INTO portraits VALUES(?,?)').run(user,number(data.avatar,0,7));
    else if(op==='submit') {
      const id=number(data.id,1,1e9);
      check(query('UPDATE homework SET answer=?,feedback=NULL WHERE user=? AND id=?').run(field(data.answer,1600),user,id).changes);
      reward(user,'work'+id,15);
    } else if(op==='enroll') {
      check(!enrollment(user)?.active,'Sua matrícula já está ativa.');
      const old=enrollment(user);
      check(!old?.bill||old.suspended,'Já existe uma cobrança para esta solicitação. Fale com o Luis para alterar o plano.');
      const code=data.code?field(data.code,25).toUpperCase():'';
      const discount=code?query('SELECT percent FROM discounts WHERE code=?').get(code)?.percent:0;
      check(discount!==undefined,'Cupom não encontrado.');
      const phone=field(data.phone,22).replace(/\D/g,'');
      check(/^(55)?\d{10,11}$/.test(phone),'Informe seu WhatsApp com DDD.');
      const plan=number(data.plan,4,12);
      check(plans.some(p=>p.lessons===plan));
      query('INSERT OR REPLACE INTO enrollment(user,phone,plan,coupon,discount) VALUES(?,?,?,?,?)').run(user,phone,plan,code,discount);
      query('INSERT OR REPLACE INTO admission(user) VALUES(?)').run(user);
    } else check(op==='home');
    return learner(user);
  }
  function staffAction(data) {
    const {op}=data;
    const id=()=>number(data.id,1,1e9);
    const target=()=>{
      const user=number(data.user,1,1e9);
      check(query('SELECT id FROM students WHERE id=?').get(user),'Selecione um aluno.');
      if(op==='assign'||op==='schedule')check(premium(db,user),'Selecione uma matrícula ativa.');
      return user;
    };
    if(op==='publish'){
      query('INSERT INTO resources(title,body,prompt,solution) VALUES(?,?,?,?)').run(field(data.title,100),field(data.body,2500),field(data.prompt,500),field(data.solution,300));
    }else if(op==='unpublish')query('DELETE FROM resources WHERE id=?').run(id());
    else if(op==='assign') query('INSERT INTO homework(user,prompt) VALUES(?,?)').run(target(),field(data.prompt,1000));
    else if(op==='grade') check(query('UPDATE homework SET feedback=? WHERE id=? AND answer IS NOT NULL').run(field(data.feedback,1000),id()).changes);
    else if(op==='publishSlot'){
      const slot=slotTime(data.slot),minutes=duration(data.minutes);
      check(slot>brasiliaNow(),'Publique um horário futuro.');
      const weeks=number(data.weeks??1,1,8);
      const dates=Array.from({length:weeks},(_,i)=>shift(slot.slice(0,10),i*7)+slot.slice(10));
      for(const date of dates)checkFree(date,minutes);
      for(const date of dates)query('INSERT INTO openings(slot,minutes) VALUES(?,?)').run(date,minutes);
    }else if(op==='withdrawSlot'){
      check(query('DELETE FROM openings WHERE slot=? AND minutes=?').run(slotTime(data.slot),duration(data.minutes)).changes,
        'Vaga indisponível. Atualize o calendário.');
    }else if(op==='schedule') {
      const slot=slotTime(data.slot),minutes=duration(data.minutes);
      checkFree(slot,minutes);
      query('INSERT INTO classes(user,slot,minutes) VALUES(?,?,?)').run(target(),slot,minutes);
    } else if(op==='attendance') {
      check(['Agendada','Presente','Faltou'].includes(data.status));
      check(query('UPDATE classes SET attendance=? WHERE id=?').run(data.status,id()).changes);
    } else if(op==='unschedule') query('DELETE FROM classes WHERE id=?').run(id());
    else if(op==='activate'){
      const user=target(),active=number(data.active,0,1),plan=enrollment(user);
      check(plan&&plan.active!==active,'Atualize a matrícula.');
      if(active)check(plan.paid,'Emita a primeira mensalidade e confirme o recebimento antes de ativar o Premium.');
      query('UPDATE enrollment SET active=? WHERE user=?').run(active,user);
      query('INSERT INTO admission(user,suspended) VALUES(?,?) ON CONFLICT(user) DO UPDATE SET suspended=excluded.suspended').run(user,1-active);
      if(!active)query('DELETE FROM renewals WHERE user=?').run(user);
    }else if(op==='renew'){
      const user=target();
      if(!data.due)query('DELETE FROM renewals WHERE user=?').run(user);
      else{
        const due=day(data.due);
        check(enrollment(user)?.active&&due>=today()&&Number(due.slice(-2))<=28,'Escolha uma data de hoje em diante, entre os dias 1 e 28.');
        query('INSERT OR REPLACE INTO renewals VALUES(?,?)').run(user,due);
        renew();
      }
    }
    else if(op==='coupon') {
      const code=field(data.code,25).toUpperCase();
      check(/^[A-Z0-9-]+$/.test(code),'Use letras, números e hífen.');
      query('INSERT OR REPLACE INTO discounts VALUES(?,?)').run(code,number(data.percent,1,99));
    } else if(op==='removeCoupon') query('DELETE FROM discounts WHERE code=?').run(field(data.code,25));
    else if(op==='settings') {
      const key=field(data.pixKey,77);
      check(/^(\d{11}|\d{14}|\+55\d{10,11}|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(key),'Chave inválida. Para telefone use +55 e o DDD; CPF/CNPJ apenas números.');
      query('INSERT OR REPLACE INTO paymentInfo VALUES(1,?,?,?)').run(key,postal(data.receiver,25),postal(data.city,15));
    } else if(op==='invoice') {
      const user=target(),plan=enrollment(user);
      check(plan&&(plan.active||!plan.bill),'Não há solicitação disponível para cobrança.');
      const due=day(data.due);
      check(!query('SELECT id FROM billing WHERE user=? AND substr(due,1,7)=?').get(user,due.slice(0,7)),'Já existe uma mensalidade nesse mês.');
      const cents=plan.monthlyCents;
      check(cents>0,'Total inválido.');
      const bill=query('INSERT INTO billing(user,due,cents) VALUES(?,?,?)').run(user,due,cents);
      if(!plan.active)query('INSERT OR REPLACE INTO admission(user,bill) VALUES(?,?)').run(user,bill.lastInsertRowid);
    } else if(op==='paid'||op==='void'){
      check(!query('SELECT 1 FROM pixOrders WHERE bill=? AND provider IS NOT NULL').get(id()),'Este Pix está vinculado ao Mercado Pago. Verifique o pagamento no provedor.');
      if(op==='void')check(query('DELETE FROM billing WHERE id=? AND paid=0').run(id()).changes);
      else{
        const paid=number(data.paid,0,1);
        if(!paid)check(!query('SELECT 1 FROM admission a JOIN enrollment e ON a.user=e.user WHERE a.bill=? AND e.active=1').get(id()),'Suspenda a matrícula antes de reabrir o pagamento de ativação.');
        check(query('UPDATE billing SET paid=? WHERE id=? AND paid<>?').run(paid,id(),paid).changes);
      }
    }
    else check(op==='staff');
    return staff();
  }
  return {summary,credit,openings,reserve,renew,handle(user,data) {
    check(Number.isInteger(user),'Entre novamente para continuar.');
    return user===0?staffAction(data):studentAction(user,data);
  }};
}
