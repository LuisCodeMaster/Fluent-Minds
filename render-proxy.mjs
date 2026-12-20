// Keep the browser session on the Netlify origin, even when Render hosts the API.
export function callRender(path,headers,body='{}'){
  const {FM_RENDER_URL,FM_PROXY_KEY}=process.env;
  const base=new URL(FM_RENDER_URL);
  if(base.protocol!=='https:'||!FM_PROXY_KEY||FM_PROXY_KEY.length<32)throw new Error('Configuração do Render incompleta.');
  return fetch(base.origin+path,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),
    headers:{...headers,'content-type':'application/json',authorization:`Bearer ${FM_PROXY_KEY}`},body
  });
}
export async function forwardRequest(request,context){
  const origin=new URL(request.url).origin;
  const action=context.params.action;
  if(request.method!=='POST'||request.headers.get('origin')!==origin||
     request.headers.get('content-type')!=='application/json'||!/^([a-zA-Z]+)$/.test(action)){
    return Response.json({error:'Origem inválida.'},{status:403});
  }
  const body=await request.text();
  if(body.length>(action==='speech'?660000:32768))return Response.json({error:'Dados muito longos.'},{status:400});
  try{
    const result=await callRender('/api/'+action,{
      origin,cookie:request.headers.get('cookie')?.match(/(?:^|; )(fm=[a-f0-9]{64})/)?.[1]||'',
      'x-fm-ip':context.ip||'unknown','user-agent':request.headers.get('user-agent')||''
    },body);
    if(!result.headers.get('content-type')?.includes('application/json'))throw new Error('Resposta inválida.');
    const headers=new Headers({'Content-Type':'application/json','Cache-Control':'no-store'});
    const cookie=result.headers.get('set-cookie');
    if(cookie)headers.set('Set-Cookie',cookie);
    return new Response(result.body,{status:result.status,headers});
  }catch{
    return Response.json({error:'Não foi possível conectar ao servidor de aulas. Tente novamente em instantes.'},{status:503});
  }
}
