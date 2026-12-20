import {createServer} from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {processRequest} from './netlify/functions/api.mjs';
import {runDaily} from './netlify/functions/daily.mjs';

export function renderServer(store,{origin,key}){
  if(!key||key.length<32||!origin?.startsWith('https://')||new URL(origin).origin!==origin){
    throw new Error('Confira FM_PROXY_KEY e FM_ORIGIN (HTTPS, sem barra final).');
  }
  const expected=Buffer.from('Bearer '+key);
  return createServer(async(req,res)=>{
    const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
    if(req.method==='GET'&&req.url==='/health')return reply(200,{ok:true});
    const auth=Buffer.from(req.headers.authorization||'');
    if(req.method!=='POST'||auth.length!==expected.length||!timingSafeEqual(auth,expected)){
      return reply(403,{error:'Acesso negado.'});
    }
    try{
      if(req.url==='/daily'){
        await runDaily(store,origin);
        return reply(200,{ok:true});
      }
      const action=req.url.match(/^\/api\/([a-zA-Z]+)$/)?.[1];
      if(!action)return reply(404,{error:'Rota inválida.'});
      if(req.headers.origin!==origin||req.headers['content-type']!=='application/json'){
        return reply(403,{error:'Confira o endereço do site configurado no Render.'});
      }
      let body='';
      req.setEncoding('utf8');
      for await(const chunk of req){
        body+=chunk;
        if(body.length>(action[1]==='speech'?660000:32768))return reply(413,{error:'Dados muito longos.'});
      }
      const request=new Request(origin+req.url,{method:'POST',body,
        headers:{origin,'content-type':'application/json',cookie:req.headers.cookie||'','user-agent':req.headers['user-agent']||''}});
      const result=await processRequest(request,{params:{action},ip:req.headers['x-fm-ip']||req.socket.remoteAddress},store);
      res.writeHead(result.status,Object.fromEntries(result.headers));
      res.end(await result.text());
    }catch(error){
      console.error('Erro na API do Render:',error.code||error.name);
      reply(500,{error:'Serviço indisponível.'});
    }
  });
}
