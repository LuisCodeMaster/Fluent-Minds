import {sendPush} from './services.mjs';
export function mailbox(){
  const {SMTP_USER:user,SMTP_PASS:pass,SMTP_HOST:host='smtp.gmail.com',SMTP_PORT:port='465'}=process.env;
  const queue=[];
  return {
    mail:user&&pass?(email,subject,text)=>queue.push({to:{address:email,name:''},subject:'Fluent Minds · '+subject,text}):null,
    async deliver(){
      if(!queue.length)return;
      const {default:nodemailer}=await import('nodemailer');
      const smtp=nodemailer.createTransport({host,port:Number(port),secure:port==='465',requireTLS:true,
        auth:{user,pass},connectionTimeout:9000,socketTimeout:12000});
      for(const entry of queue)await smtp.sendMail({...entry,from:user});
    }
  };
}

export async function sendReminders(db,origin){
  await sendPush(db);
  const box=mailbox();
  if(!box.mail||!db.prepare("SELECT 1 FROM sqlite_master WHERE name='reminders'").get())return;
  const tomorrow=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(Date.now()+86400000);
  const classes=db.prepare("SELECT slot FROM classes WHERE user=? AND substr(slot,1,10)=? AND attendance='Agendada'");
  const bills=db.prepare('SELECT id FROM billing WHERE user=? AND due=? AND paid=0');
  const studied=db.prepare("SELECT 1 FROM rewards WHERE user=? AND date>=date('now','-3 hours','-1 day') AND activity NOT LIKE 'mission%'");
  for(const row of db.prepare('SELECT id,email FROM students JOIN reminders ON reminders.user=id JOIN confirmed c ON c.user=id JOIN enrollment e ON e.user=id WHERE e.active=1').all()){
    const events=classes.all(row.id,tomorrow).map(c=>'Aula às '+c.slot.slice(11)+' (Brasília).');
    if(bills.get(row.id,tomorrow))events.push('Sua mensalidade vence amanhã.');
    if(!studied.get(row.id)&&new Date().getUTCDay()===1)events.push('Oliver: que tal reservar cinco minutos para retomar sua trilha de inglês?');
    if(events.length)box.mail(row.email,'Lembrete para amanhã',events.join('\n')+`\nAcesse ${origin} para conferir. Desative os lembretes em Agenda e tarefas.`);
  }
  await box.deliver();
}
