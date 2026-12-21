import {randomBytes,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {catalog} from './practice.mjs';
import {activities} from './course.mjs';

export const dayBR=()=>new Date(Date.now()-10800000).toISOString().slice(0,10);
export const previewUnit=id=>Number.isInteger(id)&&id>=0&&id<catalog.length&&id%10===0;
export const previewStep=i=>previewUnit(Math.floor(i/3));
export const premium=(db,user)=>user===0||!!(user>0&&db.prepare('SELECT 1 FROM enrollment WHERE user=? AND active=1').get(user));
export function checkAccess(ok,message='🔒 Exclusivo Premium. Solicite sua matrícula para liberar este recurso.'){
  if(!ok)throw new Error(message,{cause:'input'});
}
export function setupAccess(db){
  db.exec(`CREATE TABLE IF NOT EXISTS usageDaily(owner TEXT,day TEXT,exercise INTEGER DEFAULT 0,voice INTEGER DEFAULT 0,PRIMARY KEY(owner,day));
    CREATE TABLE IF NOT EXISTS voicePass(user INTEGER PRIMARY KEY,scene INTEGER,day TEXT);
    CREATE TABLE IF NOT EXISTS admission(user INTEGER PRIMARY KEY,bill INTEGER UNIQUE,suspended INTEGER DEFAULT 0);
    CREATE TRIGGER IF NOT EXISTS cancel_admission AFTER DELETE ON billing BEGIN UPDATE admission SET bill=NULL WHERE bill=OLD.id; END;`);
}
export function access(db,user,owner='u'+user){
  if(premium(db,user))return {tier:'Premium'};
  const row=db.prepare('SELECT exercise,voice FROM usageDaily WHERE owner=? AND day=?').get(owner,dayBR());
  return {tier:user?'Free':'Visitante',exercise:(user?10:5)-(row?.exercise||0),voice:user?3-(row?.voice||0):0};
}
export function consume(db,user,kind='exercise',owner='u'+user){
  const state=access(db,user,owner);
  if(state.tier==='Premium')return state;
  checkAccess(state[kind]>0,`Limite diário de ${kind==='voice'?'conversas':'exercícios'} atingido. Volte amanhã ou escolha um plano.`);
  const day=dayBR();
  db.prepare('DELETE FROM usageDaily WHERE day<?').run(day);
  db.prepare(`INSERT INTO usageDaily(owner,day,${kind}) VALUES(?,?,1)
    ON CONFLICT(owner,day) DO UPDATE SET ${kind}=${kind}+1`).run(owner,day);
  return {...state,[kind]:state[kind]-1};
}
export function visitor(req,res,origin){
  let id=req.headers.cookie?.match(/(?:^|;\s*)fmGuest=([a-f0-9]{32})(?:;|$)/)?.[1];
  if(!id){
    id=randomBytes(16).toString('hex');
    res.setHeader('Set-Cookie',`fmGuest=${id}; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400${origin.startsWith('https:')?'; Secure':''}`);
  }
  return 'g'+createHash('sha256').update(id).digest('hex');
}
export function material(db,user,{file}){
  const full=premium(db,user);
  if(file==='course'){
    checkAccess(full);
    return {catalog,items:activities.map(({answer,hint,...q})=>q)};
  }
  if(file==='tutor'){checkAccess(full);return {ok:true};}
  checkAccess(typeof file==='string','Arquivo inválido.');
  const lesson=/^lessons\/([1-9]?\d)\.mp4$/.exec(file);
  if(lesson)checkAccess(+lesson[1]<catalog.length&&(full||(user>0&&previewUnit(+lesson[1]))));
  else checkAccess(full&&/^(?:A2|B1|B2)\.pdf$|^[AB][12]\.mp4$/.test(file));
  return {bytes:readFileSync('_premium/'+file,'base64')};
}
