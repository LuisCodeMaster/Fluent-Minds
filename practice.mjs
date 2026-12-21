import {units,activities,normalize,isCurrentExam} from './course.mjs';
import './conversations.js';
import {checkAccess,premium} from './access.mjs';

export const catalog=units.map(([level,title,read,listen],i)=>({
  level,title,dialogs:[[globalThis.fmConversations[i][0],read[0]],[globalThis.fmConversations[i][1],listen[0]]]
}));
export function assessment(id){
  const mock=id>=60;
  const base=Math.floor((id-60)/2)*30+(id%2)*15;
  return activities.slice(mock?base:id*3,mock?base+15:id*3+3);
}
export function practice(db){
  db.exec(`CREATE TRIGGER IF NOT EXISTS clean_journal AFTER DELETE ON classes BEGIN DELETE FROM journals WHERE lesson=OLD.id; END;
    CREATE TABLE IF NOT EXISTS metrics(day TEXT,event TEXT,n INTEGER,PRIMARY KEY(day,event));
    CREATE TABLE IF NOT EXISTS referrals(user INTEGER PRIMARY KEY,code TEXT UNIQUE,invited INTEGER);
    CREATE TABLE IF NOT EXISTS duels(id INTEGER PRIMARY KEY,host INTEGER,guest INTEGER,exam INTEGER,a INTEGER,b INTEGER,expires INTEGER);`);
  const sql=s=>db.prepare(s);
  function check(ok,msg='Confira os dados.'){
    if(!ok)throw new Error(msg,{cause:'input'});
  }
  const metric=event=>sql(`INSERT INTO metrics VALUES(date('now','-3 hours'),?,1)
    ON CONFLICT(day,event) DO UPDATE SET n=n+1`).run(event);
  const history=user=>sql('SELECT day,accuracy,fluency,word FROM speechLog WHERE user=? ORDER BY rowid DESC LIMIT 15').all(user);
  function handle(user,d){
    if(d.op==='visit'||d.op==='error'){metric(d.op);return {};}
    check(Number.isInteger(user),'Entre na escola.');
    if(user===0){
      check(d.op==='journal');
      check(Number.isInteger(d.lesson)&&sql('SELECT id FROM classes WHERE id=?').get(d.lesson));
      check([d.topic,d.plan].every(s=>typeof s==='string'&&s.length<=1200));
      sql('INSERT OR REPLACE INTO journals VALUES(?,?,?)').run(d.lesson,d.topic.trim(),d.plan.trim());
      return {};
    }
    checkAccess(premium(db,user));
    if(d.op==='results')return {
      scores:sql('SELECT exam,best FROM assessments WHERE user=?').all(user).filter(r=>isCurrentExam(r.exam)),speech:history(user),
      matches:sql(`SELECT id,exam,host=? AS owner,a,b FROM duels WHERE (host=? OR guest=?) AND expires>?`).all(user,user,user,Date.now()).filter(r=>isCurrentExam(r.exam))
    };
    if(d.owner!==undefined)check(sql('SELECT 1 FROM referrals WHERE user=? AND code=?').get(user,d.owner),'Entre na conta que iniciou a prova.');
    if(d.op==='duel'){
      check(isCurrentExam(d.exam)&&d.exam>=60);
      sql('DELETE FROM duels WHERE expires<=?').run(Date.now());
      const other=sql('SELECT user FROM referrals WHERE code=? AND user<>?').get(d.code,user);
      check(other,'Código de colega inválido.');
      checkAccess(premium(db,other.user),'O colega precisa de matrícula ativa para participar.');
      check(!sql('SELECT 1 FROM duels WHERE (host=? AND guest=? OR host=? AND guest=?) AND exam=?').get(user,other.user,other.user,user,d.exam),'Este desafio já está ativo.');
      check(sql('SELECT count(*) n FROM duels WHERE host=?').get(user).n<5,'Limite de cinco desafios por semana.');
      sql('INSERT INTO duels(host,guest,exam,expires) VALUES(?,?,?,?)').run(user,other.user,d.exam,Date.now()+604800000);
      return {};
    }
    check(d.op==='grade'&&isCurrentExam(d.exam));
    const tasks=assessment(d.exam);
    check(Array.isArray(d.answers)&&d.answers.length===tasks.length&&d.answers.every(a=>typeof a==='string'&&a.trim()&&a.length<=500));
    const corrections=tasks.map((task,i)=>{
      const options=[task.answer].flat();
      return {ok:options.some(s=>normalize(s)===normalize(d.answers[i])),answer:options[0],hint:task.hint};
    });
    const score=corrections.filter(c=>c.ok).length;
    sql(`INSERT INTO assessments VALUES(?,?,?) ON CONFLICT(user,exam) DO UPDATE SET best=max(best,excluded.best)`).run(user,d.exam,score);
    for(const [role,col] of [['host','a'],['guest','b']])
      sql(`UPDATE duels SET ${col}=? WHERE ${role}=? AND exam=? AND ${col} IS NULL AND expires>?`).run(score,user,d.exam,Date.now());
    const bonus=d.exam>=60?30:5;
    const earned=score>=tasks.length*.8&&sql("INSERT OR IGNORE INTO rewards VALUES(?,?,date('now','-3 hours'),?)").run(user,'assessment'+d.exam,bonus).changes?bonus:0;
    return {exam:d.exam,score,earned,corrections};
  }
  return {handle,metric,history};
}
