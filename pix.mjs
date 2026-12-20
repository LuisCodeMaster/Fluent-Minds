import {randomUUID} from 'node:crypto';

const reject=message=>{throw new Error(message,{cause:'input'});};
export function pixGateway(db,token=process.env.MP_ACCESS_TOKEN,request=fetch){
  const sql=s=>db.prepare(s);
  function prepare(user,id){
    if(!token||!Number.isInteger(user)||user<=0||!Number.isInteger(id)||
      !sql('SELECT 1 FROM billing WHERE id=? AND user=? AND paid=0').get(id,user))reject('Mensalidade indisponível.');
    sql('INSERT OR IGNORE INTO pixOrders(bill,ref) VALUES(?,?)').run(id,randomUUID());
    return {ready:true};
  }
  async function call(path,options={}){
    let res;
    try{
      res=await request('https://api.mercadopago.com/v1/payments'+path,{
        ...options,signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...options.headers}
      });
      if(res.ok)return await res.json();
    }catch{}
    reject('Pix temporariamente indisponível. Tente novamente mais tarde.');
  }
  async function payment(user,id,create=false){
    if(!token||!Number.isInteger(user)||user<=0||!Number.isInteger(id))reject('Pix indisponível.');
    const bill=sql(`SELECT b.*,s.email FROM billing b JOIN students s ON b.user=s.id WHERE b.id=? AND b.user=?`).get(id,user);
    if(!bill)reject('Mensalidade não encontrada.');
    if(bill.paid)return {paid:true};
    const order=sql('SELECT * FROM pixOrders WHERE bill=?').get(id);
    if(create&&!order)reject('Atualize a página para gerar o Pix.');
    if(!order||(!create&&!order.provider))return {paid:false};
    const result=order.provider?await call('/'+order.provider):await call('',{
      method:'POST',headers:{'X-Idempotency-Key':order.ref},
      body:JSON.stringify({transaction_amount:bill.cents/100,description:'Fluent Minds · mensalidade '+bill.due,
        payment_method_id:'pix',payer:{email:bill.email},external_reference:order.ref})
    });
    if(!/^\d+$/.test(String(result.id))||(order.provider&&String(result.id)!==order.provider)||
      result.external_reference!==order.ref||result.payment_method_id!=='pix'||result.currency_id!=='BRL'||
      Math.round(result.transaction_amount*100)!==bill.cents)reject('Não foi possível validar o pagamento.');
    const code=result.point_of_interaction?.transaction_data?.qr_code||order.code;
    const expires=Date.parse(result.date_of_expiration)||order.expires;
    if(!sql('UPDATE pixOrders SET provider=?,code=?,expires=? WHERE bill=? AND ref=?').run(String(result.id),code??null,expires??null,id,order.ref).changes)
      reject('Cobrança alterada. Atualize a página.');
    if(result.status==='approved'&&!result.transaction_amount_refunded&&Number.isFinite(Date.parse(result.date_approved))){
      const day=new Date(Date.parse(result.date_approved)-10800000).toISOString().slice(0,10);
      if(sql('UPDATE billing SET paid=1 WHERE id=? AND user=? AND paid=0 AND cents=?').run(id,user,bill.cents).changes)
        sql('INSERT OR REPLACE INTO payments VALUES(?,?)').run(id,day);
      return {paid:true};
    }
    if(['cancelled','rejected'].includes(result.status)){
      sql('DELETE FROM pixOrders WHERE bill=? AND ref=?').run(id,order.ref);
      reject('Pix cancelado ou expirado. Gere outro código.');
    }
    if(result.status!=='pending'||!code||expires<=Date.now())reject('Aguarde a atualização do Pix antes de tentar novamente.');
    return {paid:false,code};
  }
  async function reconcile(){
    if(!token)return;
    const open=sql(`SELECT user,bill FROM billing JOIN pixOrders ON billing.id=pixOrders.bill
      WHERE paid=0 AND provider IS NOT NULL`).all();
    for(const row of open)await payment(row.user,row.bill).catch(()=>{});
  }
  return {prepare,payment,reconcile};
}
