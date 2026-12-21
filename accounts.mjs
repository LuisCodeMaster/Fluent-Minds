import {randomBytes,createHash} from 'node:crypto';

const hash=s=>createHash('sha256').update(s).digest('hex');
const random=()=>randomBytes(32).toString('hex');
function check(ok,message='Faça login novamente.'){
  if(!ok)throw new Error(message,{cause:'input'});
}
export function accounts(db,{mail,origin}){
  const sql=s=>db.prepare(s);
  db.exec(`CREATE TABLE IF NOT EXISTS devices(token TEXT PRIMARY KEY,device TEXT,started INTEGER);
    CREATE TRIGGER IF NOT EXISTS forget_device AFTER DELETE ON sessions BEGIN DELETE FROM devices WHERE token=OLD.token; END;
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,at TEXT,event TEXT,subject INTEGER);
    CREATE TABLE IF NOT EXISTS identities(sub TEXT PRIMARY KEY,user INTEGER UNIQUE);`);
  const mfa=process.env.FM_TEACHER_MFA==='1';
  const google=!!(process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET);
  function audit(event,subject=null){
    sql('INSERT INTO audit(at,event,subject) VALUES(?,?,?)').run(new Date().toISOString(),event,Number.isSafeInteger(subject)?subject:null);
    sql('DELETE FROM audit WHERE id<=(SELECT max(id)-1000 FROM audit)').run();
  }
  function remember(key,agent=''){
    const browser=/Edg\//.test(agent)?'Edge':/Firefox/.test(agent)?'Firefox':/Chrome/.test(agent)?'Chrome':/Safari/.test(agent)?'Safari':'Navegador';
    const platform=agent.match(/Android|iPhone|iPad|Windows|Mac OS|Linux/)?.[0];
    sql('INSERT INTO devices VALUES(?,?,?)').run(key,[browser,platform].filter(Boolean).join(' · '),Date.now());
  }
  function security(user,token,op){
    check(Number.isInteger(user));
    if(op==='revoke'){
      sql('DELETE FROM sessions WHERE user=? AND token<>?').run(user,token);
      if(user===0)audit('Encerramento das outras sessões');
    }
    return {devices:sql(`SELECT device,started,expires,s.token=? AS current FROM sessions s LEFT JOIN devices d ON s.token=d.token
      WHERE s.user=? AND expires>? ORDER BY current DESC,started DESC`).all(token,user,Date.now()),
      ...(user===0?{mfa,mail:!!mail,google,pix:!!process.env.MP_ACCESS_TOKEN,
        log:sql('SELECT at,event,subject FROM audit ORDER BY id DESC LIMIT 40').all()}: {})};
  }
  function challenge(email){
    check(mail,'A verificação em duas etapas requer SMTP configurado.');
    const key=random();
    sql("DELETE FROM links WHERE kind='second'").run();
    sql("INSERT INTO links VALUES(?,0,'second',?)").run(hash(key),Date.now()+600000);
    mail(email,'Confirmar acesso de professor',`Para entrar no painel, abra ${origin}/#second=${key}\nVálido por 10 minutos. Se não foi você, ignore esta mensagem.`);
    return {second:true};
  }
  function verify(value){
    check(mfa&&typeof value==='string'&&value.length===64&&
      sql("DELETE FROM links WHERE kind='second' AND user=0 AND token=? AND expires>?").run(hash(value),Date.now()).changes,
      'Confirmação expirada ou já utilizada.');
  }
  async function login(data){
    check(google,'Login Google não configurado.');
    const {OAuth2Client}=await import('google-auth-library');
    const client=new OAuth2Client(process.env.GOOGLE_CLIENT_ID,process.env.GOOGLE_CLIENT_SECRET,origin+'/');
    if(!data.code){
      const state=random(),nonce=random();
      return {state,nonce,url:client.generateAuthUrl({scope:['openid','email','profile'],state,nonce,prompt:'select_account'})};
    }
    let profile;
    try{
      const {tokens}=await client.getToken(data.code);
      const ticket=await client.verifyIdToken({idToken:tokens.id_token,audience:process.env.GOOGLE_CLIENT_ID});
      profile=ticket.getPayload();
    }catch{check(false,'Não foi possível validar sua conta Google.');}
    check(profile?.email_verified===true&&profile.sub&&profile.email&&profile.nonce&&profile.nonce===data.nonce);
    const known=sql('SELECT user FROM identities WHERE sub=?').get(profile.sub);
    if(known)return known.user;
    const email=profile.email.toLowerCase();
    const existing=sql('SELECT id FROM students WHERE email=?').get(email);
    let id;
    if(existing){
      // Google confirmed this e-mail: keep the same account, progress and password.
      id=existing.id;
      if(mail&&!sql('SELECT user FROM confirmed WHERE user=?').get(id)){
        // An unconfirmed sign-up can be pre-registered by someone else. Google proves
        // ownership of the address, so claim it and retire any password set earlier.
        sql('UPDATE students SET salt=?,hash=? WHERE id=?').run(random(),randomBytes(64).toString('hex'),id);
        sql('DELETE FROM sessions WHERE user=?').run(id);
        sql('INSERT OR IGNORE INTO confirmed VALUES(?)').run(id);
      }
    }else{
      id=sql('INSERT INTO students(name,email,salt,hash) VALUES(?,?,?,?)')
        .run((profile.name||'Aluno').slice(0,60),email,random(),randomBytes(64)).lastInsertRowid;
      sql('INSERT OR IGNORE INTO confirmed VALUES(?)').run(id);
    }
    sql('INSERT OR IGNORE INTO identities VALUES(?,?)').run(profile.sub,id);
    return id;
  }
  return {mfa,google,audit,remember,security,challenge,verify,login};
}
