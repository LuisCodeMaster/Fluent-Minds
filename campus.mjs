import {randomBytes} from 'node:crypto';
import './words.js';
import {activities,normalize} from './course.mjs';
import {premium,checkAccess,consume} from './access.mjs';
const date=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const words=globalThis.fmVocabulary.flatMap(unit=>unit[3]);
const prices=[20,40,60,100];
function check(value,message='Confira os campos.'){
  if(!value)throw new Error(message,{cause:'input'});
}
function text(value,max=500){
  check(typeof value==='string' && value.trim() && value.length<=max);
  return value.trim();
}
function integer(n,min=1,max=1e9){
  check(Number.isInteger(n)&&n>=min&&n<=max);
  return n;
}
function validDate(s){
  check(typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s);
  return s;
}
export function campus(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS practice(user INTEGER,num INTEGER,hits INTEGER,due TEXT,PRIMARY KEY(user,num));
    CREATE TABLE IF NOT EXISTS exams(user INTEGER,unit INTEGER,score INTEGER,PRIMARY KEY(user,unit));
    CREATE TABLE IF NOT EXISTS diplomas(user INTEGER PRIMARY KEY,code TEXT UNIQUE,issued TEXT);
    CREATE TABLE IF NOT EXISTS purchases(user INTEGER,item INTEGER,cost INTEGER,PRIMARY KEY(user,item));
    CREATE TABLE IF NOT EXISTS chats(id INTEGER PRIMARY KEY,user INTEGER,staff INTEGER,body TEXT,sent TEXT,seen INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS groupsFM(id INTEGER PRIMARY KEY,title TEXT UNIQUE);
    CREATE TABLE IF NOT EXISTS members(groupid INTEGER,user INTEGER,PRIMARY KEY(groupid,user));
    CREATE TABLE IF NOT EXISTS expenses(id INTEGER PRIMARY KEY,day TEXT,label TEXT,cents INTEGER);
    CREATE TABLE IF NOT EXISTS receipts(ref TEXT PRIMARY KEY,bill INTEGER UNIQUE);
    CREATE TABLE IF NOT EXISTS meeting(lesson INTEGER PRIMARY KEY,url TEXT);
    CREATE TABLE IF NOT EXISTS scores(user INTEGER PRIMARY KEY,grade INTEGER,note TEXT);
    CREATE TABLE IF NOT EXISTS equipped(user INTEGER PRIMARY KEY,item INTEGER);
    CREATE TABLE IF NOT EXISTS payments(bill INTEGER PRIMARY KEY,day TEXT);
    CREATE TABLE IF NOT EXISTS reminders(user INTEGER PRIMARY KEY);
    CREATE TRIGGER IF NOT EXISTS class_removed AFTER DELETE ON classes BEGIN DELETE FROM meeting WHERE lesson=OLD.id; END;
    CREATE TRIGGER IF NOT EXISTS payment_day AFTER UPDATE OF paid ON billing WHEN NEW.paid=1 BEGIN
      INSERT OR REPLACE INTO payments VALUES(NEW.id,date('now','-3 hours')); END;
    CREATE TRIGGER IF NOT EXISTS payment_undo AFTER UPDATE OF paid ON billing WHEN NEW.paid=0 BEGIN
      DELETE FROM payments WHERE bill=NEW.id; END;
  `);
  const sql=s=>db.prepare(s);
  function credit(user,key,xp){
    sql('INSERT OR IGNORE INTO rewards VALUES(?,?,?,?)').run(user,key,date(),xp);
  }
  function wallet(user){
    const xp=sql('SELECT COALESCE(sum(xp),0) n FROM rewards WHERE user=?').get(user).n;
    const owned=sql('SELECT * FROM purchases WHERE user=?').all(user);
    return {balance:xp-owned.reduce((sum,p)=>sum+p.cost,0),owned:owned.map(p=>p.item),
      equipped:sql('SELECT item FROM equipped WHERE user=?').get(user)?.item,prices};
  }
  function record(user){
    return {
      practice:sql('SELECT * FROM practice WHERE user=? AND num<?').all(user,words.length*4),
      exams:sql('SELECT * FROM exams WHERE user=? AND unit<?').all(user,globalThis.fmVocabulary.length),
      report:sql('SELECT * FROM scores WHERE user=?').get(user),
      certificate:sql('SELECT code,issued FROM diplomas WHERE user=?').get(user),
      classes:sql('SELECT c.*,m.url FROM classes c LEFT JOIN meeting m ON c.id=m.lesson WHERE c.user=? ORDER BY c.slot DESC').all(user),
      groups:sql('SELECT title FROM groupsFM g JOIN members m ON g.id=m.groupid WHERE user=?').all(user),
      reminders:!!sql('SELECT user FROM reminders WHERE user=?').get(user),
      ...wallet(user)
    };
  }
  function overview(){
    return {
      expenses:sql('SELECT * FROM expenses ORDER BY day DESC').all(),
      bills:sql('SELECT b.*,p.day FROM billing b LEFT JOIN payments p ON b.id=p.bill').all(),
      groups:sql('SELECT * FROM groupsFM').all().map(group=>({...group,members:sql('SELECT user FROM members WHERE groupid=?').all(group.id).map(r=>r.user)})),
      meetings:sql('SELECT * FROM meeting').all()
    };
  }
  function alerts(user){
    const staff=Number(user===0);
    const inbox=sql(`SELECT user,count(*) n FROM chats WHERE seen=0 AND staff<>? AND (?=0 OR user=?) GROUP BY user`).all(staff,user,user);
    const notices=[];
    if(user===0){
      const counts=[['SELECT count(*) n FROM requests WHERE confirmed=0','pedido de aula','pedidos de aula'],
        ['SELECT count(*) n FROM homework WHERE answer IS NOT NULL AND feedback IS NULL','tarefa para corrigir','tarefas para corrigir'],
        ['SELECT count(*) n FROM enrollment LEFT JOIN admission USING(user) WHERE active=0 AND coalesce(suspended,0)=0','matrícula pendente','matrículas pendentes']];
      for(const [q,single,plural] of counts){const {n}=sql(q).get();if(n)notices.push(n+' '+(n===1?single:plural));}
    }else{
      const n=sql('SELECT count(*) n FROM homework WHERE user=? AND answer IS NULL').get(user).n;
      if(n)notices.push(`${n} tarefa(s) aguardando resposta.`);
      const corrections=sql('SELECT count(*) n FROM homework WHERE user=? AND feedback IS NOT NULL').get(user).n;
      if(corrections)notices.push(`${corrections} correção(ões) disponível(is).`);
      for(const b of sql('SELECT due FROM billing WHERE user=? AND paid=0').all(user))notices.push('Mensalidade em aberto: '+b.due.split('-').reverse().join('/'));
      const lesson=sql('SELECT slot FROM classes WHERE user=? AND slot>=? AND attendance=? ORDER BY slot LIMIT 1').get(user,date(),'Agendada');
      if(lesson)notices.push('Próxima aula: '+lesson.slot.slice(0,10).split('-').reverse().join('/')+' às '+lesson.slot.slice(11));
    }
    if(inbox.length)notices.unshift(`${inbox.reduce((n,r)=>n+r.n,0)} mensagem(ns) não lida(s).`);
    return {notices,inbox};
  }
  function handle(user,d){
    const {op}=d;
    if(op==='verify'){
      const row=sql('SELECT name,issued FROM diplomas JOIN students ON students.id=diplomas.user WHERE code=?').get(text(d.code,40).toUpperCase());
      check(row,'Código de certificado não encontrado.');
      return row;
    }
    check(Number.isInteger(user),'Entre novamente.');
    if(op==='alerts'){
      if(premium(db,user))return alerts(user);
      const notices=sql('SELECT due FROM billing WHERE user=? AND paid=0').all(user)
        .map(b=>'Mensalidade em aberto: '+b.due.split('-').reverse().join('/')+' · Veja Matrícula.');
      return {notices};
    }
    const staff=user===0;
    if(!premium(db,user)){
      if(op==='record')return {practice:record(user).practice,exams:[],classes:[],groups:[]};
      checkAccess(op==='drill');
    }
    const id=staff&&d.user!==undefined?integer(d.user):user;
    if(id)check(sql('SELECT id FROM students WHERE id=?').get(id),'Aluno não encontrado.');
    if(op==='chat'){
      check(id>0);
      if(d.body!==undefined)sql('INSERT INTO chats(user,staff,body,sent) VALUES(?,?,?,?)').run(id,+staff,text(d.body,1200),new Date().toISOString());
      sql('UPDATE chats SET seen=1 WHERE user=? AND staff<>? AND seen=0').run(id,+staff);
      return sql('SELECT * FROM chats WHERE user=? ORDER BY id DESC LIMIT 100').all(id).reverse();
    }
    if(op==='record'){check(id>0);return record(id);}
    if(!staff){
      if(op==='reminders'){
        if(d.enabled===true){
          check(sql('SELECT user FROM confirmed WHERE user=?').get(user),'Confirme seu e-mail primeiro.');
          sql('INSERT OR IGNORE INTO reminders VALUES(?)').run(user);
        }else sql('DELETE FROM reminders WHERE user=?').run(user);
        return record(user);
      }
      if(op==='drill'){
        const num=integer(d.num,0,words.length*4-1);
        const [en,pt]=words[Math.floor(num/4)];
        const correct=normalize(text(d.answer,200))===normalize(num%4===0?pt:en);
        const access=consume(db,user);
        const hits=correct?(sql('SELECT hits FROM practice WHERE user=? AND num=?').get(user,num)?.hits||0)+1:0;
        const due=new Date(Date.parse(date())+86400000*[0,1,3,7,14,30][Math.min(hits,5)]).toISOString().slice(0,10);
        sql('INSERT OR REPLACE INTO practice VALUES(?,?,?,?)').run(user,num,hits,due);
        if(correct)credit(user,'word'+num,2);
        return {correct,due,access};
      }
      if(op==='exam'){
        const unit=integer(d.unit,0,globalThis.fmVocabulary.length-1);
        check(Array.isArray(d.answers)&&d.answers.length===12);
        const wrong=d.answers.map((answer,index)=>normalize(text(answer,200))===normalize(words[unit*12+index][0])?-1:index).filter(n=>n>=0);
        const score=12-wrong.length;
        sql('INSERT INTO exams VALUES(?,?,?) ON CONFLICT(user,unit) DO UPDATE SET score=max(score,excluded.score)').run(user,unit,score);
        if(score>=9)credit(user,'exam'+unit,30);
        return {score,wrong};
      }
      if(op==='issue'){
        const completed=new Set(sql("SELECT activity FROM rewards WHERE user=? AND activity LIKE 'step%'").all(user).map(r=>r.activity));
        check(activities.every((_,i)=>completed.has('step'+i)),'Conclua a trilha primeiro.');
        sql('INSERT OR IGNORE INTO diplomas VALUES(?,?,?)').run(user,randomBytes(10).toString('hex').toUpperCase(),date());
        return record(user);
      }
      if(op==='shop'){
        const item=integer(d.item,0,prices.length-1);
        const {balance,owned}=wallet(user);
        if(!owned.includes(item)){
          check(balance>=prices[item],'Você ainda não tem XP disponível suficiente.');
          sql('INSERT INTO purchases VALUES(?,?,?)').run(user,item,prices[item]);
        }
        sql('INSERT OR REPLACE INTO equipped VALUES(?,?)').run(user,item);
        return record(user);
      }
      check(false,'Ação indisponível.');
    }
    switch(op){
      case 'office':break;
      case 'grade':
        check(id>0);
        sql('INSERT OR REPLACE INTO scores VALUES(?,?,?)').run(id,integer(d.grade,0,100),text(d.note,1200));
        return record(id);
      case 'group':{
        const title=text(d.title,70);
        check(Array.isArray(d.members)&&d.members.every(n=>sql('SELECT id FROM students WHERE id=?').get(integer(n))));
        check(d.members.length,'Selecione ao menos um aluno.');
        const group=sql('INSERT OR IGNORE INTO groupsFM(title) VALUES(?)').run(title);
        const gid=group.changes?group.lastInsertRowid:sql('SELECT id FROM groupsFM WHERE title=?').get(title).id;
        sql('DELETE FROM members WHERE groupid=?').run(gid);
        for(const n of new Set(d.members))sql('INSERT INTO members VALUES(?,?)').run(gid,n);
        break;
      }
      case 'removeGroup':
        sql('DELETE FROM members WHERE groupid=?').run(integer(d.id));
        sql('DELETE FROM groupsFM WHERE id=?').run(d.id);
        break;
      case 'groupTask':
        check(sql('INSERT INTO homework(user,prompt) SELECT user,? FROM members JOIN enrollment USING(user) WHERE groupid=? AND active=1').run(text(d.prompt,1000),integer(d.id)).changes,'A turma não tem matrículas ativas.');
        break;
      case 'meet':
        check(sql('SELECT id FROM classes WHERE id=?').get(integer(d.id)));
        check(/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(text(d.url,150)),'Cole um link no formato https://meet.google.com/abc-defg-hij');
        sql('INSERT OR REPLACE INTO meeting VALUES(?,?)').run(d.id,d.url.trim());
        break;
      case 'expense':
        sql('INSERT INTO expenses(day,label,cents) VALUES(?,?,?)').run(validDate(d.day),text(d.label,120),integer(d.cents));
        break;
      case 'removeExpense':sql('DELETE FROM expenses WHERE id=?').run(integer(d.id));break;
      case 'reconcile':{
        check(Array.isArray(d.entries)&&d.entries.length<=150);
        const entries=d.entries.map(r=>({ref:text(r.ref,120),id:integer(r.id),amount:integer(r.amount),day:validDate(r.day)}));
        let matched=0;
        db.exec('BEGIN IMMEDIATE');
        try{
          for(const r of entries){
            if(!sql('SELECT id FROM billing WHERE id=? AND cents=? AND paid=0').get(r.id,r.amount))continue;
            if(!sql('INSERT OR IGNORE INTO receipts VALUES(?,?)').run(r.ref,r.id).changes)continue;
            sql('UPDATE billing SET paid=1 WHERE id=?').run(r.id);
            sql('UPDATE payments SET day=? WHERE bill=?').run(r.day,r.id);
            matched++;
          }
          db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');throw e;}
        return {matched,...overview()};
      }
      default:check(false);
    }
    return overview();
  }
  return {handle};
}
