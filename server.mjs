import {createServer} from 'node:http';
import {DatabaseSync,backup} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {existsSync,readFileSync,mkdirSync,readdirSync,unlinkSync} from 'node:fs';
import {join,extname} from 'node:path';
import {homedir} from 'node:os';
import {execFile} from 'node:child_process';
import {backend} from './backend.mjs';
import {files,source,csp} from './public-files.mjs';
import {mailbox,sendReminders} from './mail.mjs';
import {pixGateway} from './pix.mjs';
import {academy} from './academy.mjs';
import {verifyBackup} from './recovery.mjs';
import {renameSync} from 'node:fs';

if(existsSync('.env'))process.loadEnvFile();
const folder=process.env.FM_DATA||join(process.env.LOCALAPPDATA||homedir(),'FluentMinds');
mkdirSync(folder,{recursive:true});
const db=new DatabaseSync(join(folder,'escola.sqlite'));
const secret=process.env.FM_ADMIN_SETUP||randomBytes(12).toString('base64url');
const port=Number(process.env.PORT||3874);
const origin=process.env.FM_ORIGIN||`http://127.0.0.1:${port}`;
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png','.txt':'text/plain; charset=utf-8','.mp4':'video/mp4','.pdf':'application/pdf','.webmanifest':'application/manifest+json'};
types['.mp3']='audio/mpeg';
types['.json']='application/json';
import {AsyncLocalStorage} from 'node:async_hooks';
const delivery=new AsyncLocalStorage();
const api=backend(db,{origin,secret,mail:mailbox().mail?(...args)=>delivery.getStore().mail(...args):null});
const billing=academy(db),gateway=pixGateway(db);
let settling=false;
async function settle(){
  if(settling)return;
  settling=true;
  try{await gateway.reconcile();}finally{settling=false;}
}
setInterval(()=>settle().catch(console.error),120000).unref();
async function daily(){
  billing.renew();
  const path=join(folder,'backup-'+new Date().toISOString().slice(0,10)+'.sqlite');
  if(existsSync(path))return;
  await backup(db,path+'.tmp');
  verifyBackup(path+'.tmp');
  renameSync(path+'.tmp',path);
  await sendReminders(db,origin);
  for(const name of readdirSync(folder).filter(f=>/^backup-\d{4}-\d\d-\d\d\.sqlite$/.test(f)).sort().slice(0,-7))
    unlinkSync(join(folder,name));
}
daily().catch(console.error);
setInterval(()=>daily().catch(console.error),3600000).unref();
const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',csp);
  try {
    if(req.method==='GET'){
      const file=req.url.split('?')[0].slice(1)||'index.html';
      if(!files.includes(file)){res.writeHead(404);return res.end();}
      const buffer=readFileSync(source(file));
      res.setHeader('Content-Type',types[extname(file)]);
      const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      if(range){
        const start=+range[1],end=Math.min(buffer.length-1,range[2]?+range[2]:buffer.length-1);
        if(start>end){res.writeHead(416);return res.end();}
        res.writeHead(206,{'Content-Range':`bytes ${start}-${end}/${buffer.length}`,'Content-Length':end-start+1});
        return res.end(buffer.subarray(start,end+1));
      }
      return res.end(buffer);
    }
    res.setHeader('Content-Type','application/json');
    if(req.method!=='POST'||!req.url.startsWith('/api/')||req.headers.origin!==origin||req.headers['content-type']!=='application/json'){
      res.writeHead(403);return res.end('{"error":"Origem inválida."}');
    }
    let body='';
    req.setEncoding('utf8');
    for await(const chunk of req){body+=chunk;if(body.length>(req.url==='/api/speech'?660000:32768))throw new Error('Dados muito longos.',{cause:'input'});}
    const box=mailbox();
    const result=await delivery.run(box,()=>api(req.url.slice(5),JSON.parse(body),req,res));
    await box.deliver();
    res.end(JSON.stringify(result));
  }catch(e){
    res.statusCode=e.cause==='input'?400:500;
    res.end(JSON.stringify({error:e.cause==='input'?e.message:'Não foi possível concluir. Confira a configuração do servidor.'}));
  }
});
server.listen(port,'127.0.0.1',()=>{
  console.log('Fluent Minds: '+origin);
  if(!db.prepare('SELECT id FROM teacher').get())console.log('Codigo de ativacao do professor: '+secret);
  console.log('Mantenha esta janela aberta. Ctrl+C para sair.');
  if(process.argv.includes('--open'))execFile('explorer.exe',[origin]);
});
