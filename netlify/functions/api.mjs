import {getStore} from '@netlify/blobs';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {backend} from '../../backend.mjs';
import {mailbox} from '../../mail.mjs';
import {forwardRequest} from '../../render-proxy.mjs';
export const config={path:'/api/:action'};
export default function handler(request,context){
  if(process.env.FM_RENDER_URL || process.env.FM_PROXY_KEY){
    return forwardRequest(request,context);
  }
  const store=getStore({name:'fm-school-v1',consistency:'strong'});
  return processRequest(request,context,store);
}
export async function processRequest(request,context,store){
  const origin=new URL(request.url).origin;
  const failure=(error,status=400)=>Response.json({error},{status});
  if(request.method!=='POST'||request.headers.get('origin')!==origin||request.headers.get('content-type')!=='application/json')return failure('Origem inválida.',403);
  const raw=await request.text();
  if(raw.length>(context.params.action==='speech'?660000:32768))return failure('Dados muito longos.');
  for(let attempt=0;attempt<4;attempt++){
    const dir=mkdtempSync(join(tmpdir(),'fm-'));
    const path=join(dir,'db.sqlite');
    let db;
    try{
      const previous=await store.getWithMetadata('school',{type:'arrayBuffer'});
      if(previous)writeFileSync(path,Buffer.from(previous.data));
      db=new DatabaseSync(path);
      const box=mailbox();
      const api=backend(db,{secret:process.env.FM_ADMIN_SETUP,origin,mail:box.mail});
      const headers=new Headers({'Cache-Control':'no-store'});
      const result=await api(context.params.action,JSON.parse(raw),
        {headers:{cookie:request.headers.get('cookie'),'user-agent':request.headers.get('user-agent')||''},socket:{remoteAddress:context.ip}},
        {setHeader:(key,value)=>headers.set(key,value)});
      db.close();db=null;
      const bytes=readFileSync(path);
      if(!previous||!bytes.equals(Buffer.from(previous.data))){
        const updated=await store.set('school',bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),
          previous?{onlyIfMatch:previous.etag}:{onlyIfNew:true});
        if(!updated.modified){
          if(['google','speech'].includes(context.params.action))return failure('A escola foi atualizada. Tente novamente.',409);
          continue;
        }
      }
      await box.deliver();
      return Response.json(result,{headers});
    }catch(e){
      if(e.cause==='input')return failure(e.message);
      console.error('Falha no serviço',e.code||e.name);
      return failure('Não foi possível concluir. Confira a configuração do serviço.',500);
    }finally{
      db?.close();
      rmSync(dir,{recursive:true,force:true});
    }
  }
  return failure('O site recebeu outras alterações. Tente novamente.',409);
}
