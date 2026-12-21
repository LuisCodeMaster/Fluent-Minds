import {randomBytes, scrypt, timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {academy} from './academy.mjs';
import {campus} from './campus.mjs';
import {pixGateway} from './pix.mjs';
import {accounts} from './accounts.mjs';
import {practice} from './practice.mjs';
import {activities} from './course.mjs';
import {access,checkAccess,consume,material,premium,visitor} from './access.mjs';
import {pushConfig,subscribe,assessSpeech} from './services.mjs';

const limits=new Map();
const digest=value=>createHash('sha256').update(value).digest('hex');
export function backend(db,{origin,secret,mail}) {
db.exec(`
  CREATE TABLE IF NOT EXISTS students(id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, salt TEXT, hash BLOB, progress TEXT DEFAULT '{}');
  CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER, expires INTEGER);
  CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY, user INTEGER UNIQUE, text TEXT, approved INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY, name TEXT, phone TEXT, slot TEXT, confirmed INTEGER DEFAULT 0);
  CREATE UNIQUE INDEX IF NOT EXISTS booked ON requests(slot) WHERE confirmed=1;
  CREATE TABLE IF NOT EXISTS teacher(id INTEGER PRIMARY KEY, email TEXT UNIQUE, salt TEXT, hash BLOB);
  CREATE TABLE IF NOT EXISTS confirmed(user INTEGER PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS links(token TEXT PRIMARY KEY,user INTEGER,kind TEXT,expires INTEGER);
  DELETE FROM sessions WHERE user=0 AND NOT EXISTS(SELECT 1 FROM teacher);
`);
const query = sql => db.prepare(sql);
const school=academy(db);
const gateway=pixGateway(db);
const extra=campus(db);
const account=accounts(db,{origin,mail});
// Older installations stored the cookie itself. Keep progress, expire those sessions.
if(query('SELECT 1 FROM sessions WHERE length(token)=64 LIMIT 1').get())
  db.exec('DELETE FROM sessions WHERE length(token)=64');
if(account.mfa&&query("SELECT 1 FROM sessions WHERE user=0 AND token NOT LIKE 'm:%' LIMIT 1").get())
  db.exec("DELETE FROM sessions WHERE user=0 AND token NOT LIKE 'm:%'");
const lab=practice(db);
const derive = promisify(scrypt);
function requireValue(valid,message) {
  if (!valid) throw new Error(message, {cause:'input'});
}
function text(value,max,min=1) {
  requireValue(typeof value==='string' && value.trim().length>=min && value.length<=max,'Confira os dados preenchidos.');
  return value.trim();
}
const profile = id => {
  const row=query('SELECT name,progress FROM students WHERE id=?').get(id);
  if(!row)return null;
  if(!query('SELECT 1 FROM referrals WHERE user=?').get(id))
    query('INSERT INTO referrals(user,code) VALUES(?,?)').run(id,randomBytes(9).toString('hex'));
  const {code}=query('SELECT code FROM referrals WHERE user=?').get(id);
  return {name:row.name,code,access:access(db,id),invites:query('SELECT count(*) n FROM referrals WHERE invited=?').get(id).n,
    progress:JSON.parse(row.progress),game:school.summary(id)};
};
const dashboard = () => ({
  metrics:query("SELECT event,sum(n) n FROM metrics WHERE day>=date('now','-3 hours','-29 days') GROUP BY event").all(),
  growth:query(`SELECT substr(day,1,7) month,sum(n) n FROM metrics WHERE event='register' GROUP BY month ORDER BY month DESC LIMIT 6`).all().reverse(),
  forecast:query('SELECT plan,discount FROM enrollment WHERE active=1').all().reduce((sum,p)=>sum+Math.round(p.plan*1500*(100-p.discount)/100),0),
  attention:query(`SELECT s.name,s.id,count(*) n FROM attempts a JOIN students s ON s.id=a.user WHERE a.review=1 AND a.step<? GROUP BY s.id ORDER BY n DESC LIMIT 8`).all(activities.length),
  ...query(`SELECT coalesce(sum(CASE WHEN substr(coalesce(p.day,b.due),1,7)=strftime('%Y-%m','now','-3 hours') THEN b.cents ELSE 0 END),0) month,
    coalesce(sum(b.cents),0) year FROM billing b LEFT JOIN payments p ON b.id=p.bill
    WHERE b.paid=1 AND substr(coalesce(p.day,b.due),1,4)=strftime('%Y','now','-3 hours')`).get(),
  pending:query('SELECT count(*) n,coalesce(sum(cents),0) sum FROM billing WHERE paid=0').get(),
  enrolled:query('SELECT count(*) AS n FROM enrollment WHERE active=1').get().n,
  scheduled:query("SELECT slot FROM classes WHERE attendance='Agendada' AND substr(slot,1,10)=date('now','-3 hours')").all(),
  awaiting:query('SELECT count(*) AS n FROM homework WHERE answer IS NOT NULL AND feedback IS NULL').get().n,
  reviews:query('SELECT reviews.id, name, text, approved FROM reviews JOIN students ON students.id=reviews.user ORDER BY reviews.id DESC').all(),
  requests:query('SELECT * FROM requests ORDER BY slot').all()
});
function sendLink(id,email,kind){
  const token=randomBytes(32).toString('hex');
  query('DELETE FROM links WHERE expires<=? OR (user=? AND kind=?)').run(Date.now(),id,kind);
  query('INSERT INTO links VALUES(?,?,?,?)').run(digest(token),id,kind,Date.now()+1800000);
  const title=kind==='confirm'?'Confirmar e-mail':'Redefinir senha';
  mail(email,title,`${title} na Fluent Minds: ${origin}/#${kind}=${token}\nEste link expira em 30 minutos. Se você não fez o pedido, ignore esta mensagem.`);
}
async function api(action, data, req, res) {
  const cookie=req.headers.cookie?.match(/(?:^|;\s*)fm=([a-f0-9]{64})(?:;|$)/)?.[1]||'';
  const fingerprint=digest(cookie);
  const {token='',user}=query('SELECT token,user FROM sessions WHERE token IN (?,?) AND expires>?')
    .get('m:'+fingerprint,'s:'+fingerprint,Date.now())||{};
  function session(id) {
    const value=randomBytes(32).toString('hex');
    const key=(id===0&&account.mfa?'m:':'s:')+digest(value);
    query('DELETE FROM sessions WHERE expires<=? OR token=?').run(Date.now(),token);
    if(id!==null){
      query('INSERT INTO sessions VALUES(?,?,?)').run(key,id,Date.now()+86400000);
      account.remember(key,req.headers['user-agent']);
      if(id===0)account.audit('Login do professor');
    }
    res.setHeader('Set-Cookie',`fm=${value}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${id===null?0:86400}${origin.startsWith('https:')?'; Secure':''}`);
  }
  if(['register','login','admin','book','review','request','createTeacher','reset','google','second','speech'].includes(action)||
    (action==='practice'&&['visit','error'].includes(data.op))) {
    const ip=req.socket.remoteAddress;
    if(limits.size>2048)for(const [key,times] of limits)if(times.at(-1)<Date.now()-60000)limits.delete(key);
    const recent=(limits.get(ip)||[]).filter(t=>Date.now()-t<60000);
    requireValue(recent.length<25,'Aguarde um minuto e tente novamente.');
    limits.set(ip,[...recent,Date.now()]);
  }
  school.renew();
  if(action==='material')return material(db,user,data);
  if(action==='train')return consume(db,user,'exercise',user===undefined?visitor(req,res,origin):'u'+user);
  if(action==='speech'||action==='subscribe')checkAccess(premium(db,user)&&user>0);
  if(action==='practice'){
    const result=lab.handle(user,data);
    if(data.op==='journal')account.audit('Registro da aula',data.lesson);
    return result;
  }
  if(action==='subscribe')return subscribe(db,user,data);
  if(action==='speech')return assessSpeech(db,user,data);
  if(action==='security')return account.security(user,token,data.op);
  if(action==='google'){
    const result=await account.login(data);
    if(!Number.isInteger(result))return result;
    session(result);
    return profile(result);
  }
  if(action==='second'){
    account.verify(data.token);
    session(0);
    return dashboard();
  }
  if(action==='pix')return data.prepare===true?gateway.prepare(user,data.id):gateway.payment(user,data.id,data.create===true);
  if(action==='start') return {
    guest:user===undefined?access(db,user,visitor(req,res,origin)):undefined,
    teacher:!!query('SELECT id FROM teacher').get(),staffSession:user===0,mail:!!mail,google:account.google,
    push:pushConfig()?.publicKey,speech:!!(process.env.SPEECH_REGION&&process.env.SPEECH_KEY),
    student:user ? profile(user) : null,
    reviews:query('SELECT name,text FROM reviews JOIN students ON students.id=reviews.user WHERE approved=1 ORDER BY reviews.id DESC').all()
  };
  if(action==='logout') {session(null);return {};}
  if(action==='campus'||action==='academy'){
    const result=(action==='campus'?extra:school).handle(user,data);
    if(action==='academy'&&data.op==='activate'&&+data.active===1)lab.metric('activate');
    if(user===0&&!['office','record','alerts','staff','verify','chat'].includes(data.op))
      account.audit(action+':'+data.op,Number(data.user||data.id));
    return result;
  }
  if(action==='request'){
    requireValue(mail,'O envio de e-mail ainda não está configurado. Fale com o Luis pelo WhatsApp.');
    const email=text(data.email,180).toLowerCase();
    const table=data.teacher?'teacher':'students';
    const found=query(`SELECT id FROM ${table} WHERE email=?`).get(email);
    if(found) sendLink(found.id,email,data.kind==='confirm'&&!data.teacher?'confirm':'reset');
    return {};
  }
  if(action==='confirm'||action==='reset'){
    const token=digest(text(data.token,64,64));
    const link=query('SELECT user FROM links WHERE token=? AND kind=? AND expires>?').get(token,action,Date.now());
    requireValue(link,'Link inválido ou expirado. Peça um novo link.');
    if(action==='reset'){
      const salt=randomBytes(16).toString('hex');
      const hash=await derive(text(data.password,128,8),salt,64);
      requireValue(query('DELETE FROM links WHERE token=?').run(token).changes,'Este link já foi usado.');
      query(`UPDATE ${link.user===0?'teacher':'students'} SET hash=?,salt=? WHERE id=?`).run(hash,salt,link.user);
      query('DELETE FROM sessions WHERE user=?').run(link.user);
      if(link.user===0)query("DELETE FROM links WHERE kind='second'").run();
    }else query('DELETE FROM links WHERE token=?').run(token);
    if(link.user>0)query('INSERT OR IGNORE INTO confirmed VALUES(?)').run(link.user);
    return {teacher:link.user===0};
  }
  if(action==='createTeacher'){
    requireValue(!account.mfa||mail,'Configure o SMTP antes de ativar a verificação em duas etapas.');
    requireValue(secret && data.secret===secret && !query('SELECT id FROM teacher').get(),'Confira o código de ativação ou entre com a conta do professor.');
    const email=text(data.email,180).toLowerCase();
    requireValue(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Informe um e-mail válido.');
    const salt=randomBytes(16).toString('hex');
    const hash=await derive(text(data.password,128,8),salt,64);
    requireValue(query('INSERT OR IGNORE INTO teacher VALUES(0,?,?,?)').run(email,salt,hash).changes,'Conta já criada.');
    if(account.mfa)return account.challenge(email);
    session(0);
    return dashboard();
  }
  if(action==='register'||action==='login') {
    const email=text(data.email,180).toLowerCase();
    requireValue(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Informe um e-mail válido.');
    const password=text(data.password,128,8);
    const row=query('SELECT * FROM students WHERE email=?').get(email);
    const salt=row?.salt || randomBytes(16).toString('hex');
    const hash=await derive(password,salt,64);
    let id;
    if(action==='register') {
      const result=query('INSERT OR IGNORE INTO students(name,email,salt,hash) VALUES(?,?,?,?)').run(text(data.name,60),email,salt,hash);
      requireValue(result.changes,'E-mail já cadastrado. Use Entrar.');
      id=result.lastInsertRowid;
      lab.metric('register');
      const ref=typeof data.ref==='string'?query('SELECT user FROM referrals WHERE code=?').get(data.ref):null;
      if(ref)query('INSERT INTO referrals VALUES(?,?,?)').run(id,randomBytes(9).toString('hex'),ref.user);
      if(mail){
        sendLink(id,email,'confirm');
        return {pending:true};
      }
    } else {
      requireValue(row && timingSafeEqual(hash,row.hash)&&query('SELECT 1 FROM students WHERE id=? AND salt=?').get(row.id,salt),'E-mail ou senha incorretos.');
      id=row.id;
      if(mail&&!query('SELECT user FROM confirmed WHERE user=?').get(id)) {
        sendLink(id,email,'confirm');
        return {pending:true};
      }
    }
    session(id);
    return profile(id);
  }
  if(action==='availability')return {slots:school.openings()};
  if(action==='agenda'){
    requireValue(user===0,'Entre no painel novamente.');
    return {requests:query('SELECT * FROM requests ORDER BY slot').all(),openings:school.openings()};
  }
  if(action==='book') {
    const phone=text(data.phone,24).replace(/\D/g,'');
    requireValue(/^\d{10,13}$/.test(phone),'Informe seu WhatsApp com DDD.');
    const result=school.reserve(data,text(data.name,60),phone);
    lab.metric('book');
    return result;
  }
  if(action==='admin') {
    if(user!==0) {
      const teacher=query('SELECT * FROM teacher WHERE id=0').get();
      requireValue(teacher && teacher.email===data.email?.trim().toLowerCase() &&
        timingSafeEqual(teacher.hash,await derive(text(data.password,128,8),teacher.salt,64))&&
        query('SELECT 1 FROM teacher WHERE id=0 AND salt=?').get(teacher.salt),'E-mail ou senha incorretos.');
      if(account.mfa)return account.challenge(teacher.email);
      session(0);
    }
    return dashboard();
  }
  if(action==='moderate') {
    requireValue(user===0 && Number.isInteger(data.id),'Entre no painel novamente.');
    const commands={
      approve:'UPDATE reviews SET approved=1 WHERE id=?',
      remove:'DELETE FROM reviews WHERE id=?',
      confirm:'UPDATE OR IGNORE requests SET confirmed=1 WHERE id=?',
      cancel:'DELETE FROM requests WHERE id=?'
    };
    requireValue(Object.hasOwn(commands,data.command),'Ação inválida.');
    if(data.command==='confirm') requireValue(!query('SELECT id FROM classes WHERE slot=(SELECT slot FROM requests WHERE id=?)').get(data.id),'Já existe uma aula nesse horário.');
    requireValue(query(commands[data.command]).run(data.id).changes,'Horário ocupado ou registro removido.');
    account.audit('moderate:'+data.command,data.id);
    return dashboard();
  }
  requireValue(user>0,'Entre na área do aluno para continuar.');
  if(action==='review') {
    requireValue(data.consent==='on','Autorize a publicação antes de enviar.');
    query('INSERT INTO reviews(user,text) VALUES(?,?) ON CONFLICT(user) DO UPDATE SET text=excluded.text, approved=0').run(user,text(data.text,500,10));
    return {};
  }
  requireValue(action==='progress','Ação inválida.');
  const student=profile(user);
  const {key,value}=data;
  requireValue(typeof key==='string','Atividade inválida.');
  if(/^task[0-2]$/.test(key)) student.progress[key]=text(value,800,5);
  else {
    const max = key==='level20'?20:key==='perfect'?5:key==='level'?12:/^lesson[0-2]$/.test(key)?10:/^(cards|day\d{4}-\d\d-\d\d)$/.test(key)?1:0;
    requireValue(max && Number.isInteger(value) && value>=0 && value<=max,'Resultado inválido.');
    student.progress[key]=value;
  }
  if(/^task/.test(key))checkAccess(premium(db,user));
  school.credit(user,key,value);
  query('UPDATE students SET progress=? WHERE id=?').run(JSON.stringify(student.progress),user);
  return profile(user);
}
return api;
}
