import {randomBytes, scrypt, timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {academy} from './academy.mjs';
import {campus} from './campus.mjs';
import {pixGateway} from './pix.mjs';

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
  return row ? {name:row.name,progress:JSON.parse(row.progress),game:school.summary(id)} : null;
};
const dashboard = () => ({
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
  const token = req.headers.cookie?.match(/(?:^|; )fm=([a-f0-9]{64})/)?.[1] || '';
  const user = query('SELECT user FROM sessions WHERE token=? AND expires>?').get(token,Date.now())?.user;
  function session(id) {
    const key=randomBytes(32).toString('hex');
    query('DELETE FROM sessions WHERE expires<=? OR token=?').run(Date.now(),token);
    if(id!==null) query('INSERT INTO sessions VALUES(?,?,?)').run(key,id,Date.now()+86400000);
    res.setHeader('Set-Cookie',`fm=${key}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${id===null?0:86400}${origin.startsWith('https:')?'; Secure':''}`);
  }
  if(['register','login','admin','book','review','request','createTeacher','reset'].includes(action)) {
    const ip=req.socket.remoteAddress;
    const recent=(limits.get(ip)||[]).filter(t=>Date.now()-t<60000);
    requireValue(recent.length<25,'Aguarde um minuto e tente novamente.');
    limits.set(ip,[...recent,Date.now()]);
  }
  school.renew();
  if(action==='pix')return data.prepare===true?gateway.prepare(user,data.id):gateway.payment(user,data.id,data.create===true);
  if(action==='start') return {
    teacher:!!query('SELECT id FROM teacher').get(),staffSession:user===0,mail:!!mail,
    student:user ? profile(user) : null,
    reviews:query('SELECT name,text FROM reviews JOIN students ON students.id=reviews.user WHERE approved=1 ORDER BY reviews.id DESC').all()
  };
  if(action==='logout') {session(null);return {};}
  if(action==='campus') return extra.handle(user,data);
  if(action==='academy') return school.handle(user,data);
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
    }else query('DELETE FROM links WHERE token=?').run(token);
    if(link.user>0)query('INSERT OR IGNORE INTO confirmed VALUES(?)').run(link.user);
    return {teacher:link.user===0};
  }
  if(action==='createTeacher'){
    requireValue(secret && data.secret===secret && !query('SELECT id FROM teacher').get(),'Confira o código de ativação ou entre com a conta do professor.');
    const email=text(data.email,180).toLowerCase();
    requireValue(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Informe um e-mail válido.');
    const salt=randomBytes(16).toString('hex');
    const hash=await derive(text(data.password,128,8),salt,64);
    requireValue(query('INSERT OR IGNORE INTO teacher VALUES(0,?,?,?)').run(email,salt,hash).changes,'Conta já criada.');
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
      if(mail){
        sendLink(id,email,'confirm');
        return {pending:true};
      }
    } else {
      requireValue(row && timingSafeEqual(hash,row.hash),'E-mail ou senha incorretos.');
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
    return school.reserve(data,text(data.name,60),phone);
  }
  if(action==='admin') {
    if(user!==0) {
      const teacher=query('SELECT * FROM teacher WHERE id=0').get();
      requireValue(teacher && teacher.email===data.email?.trim().toLowerCase() &&
        timingSafeEqual(teacher.hash,await derive(text(data.password,128,8),teacher.salt,64)),'E-mail ou senha incorretos.');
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
  school.credit(user,key,value);
  query('UPDATE students SET progress=? WHERE id=?').run(JSON.stringify(student.progress),user);
  return profile(user);
}
return api;
}
