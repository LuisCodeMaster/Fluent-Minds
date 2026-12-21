function check(ok,message){
  if(!ok)throw new Error(message,{cause:'input'});
}
export function pushConfig(){
  const {VAPID_PUBLIC_KEY:publicKey,VAPID_PRIVATE_KEY:privateKey,VAPID_SUBJECT:subject}=process.env;
  if(publicKey&&privateKey&&subject)return {publicKey,privateKey,subject};
}
export function subscribe(db,user,{subscription,remove}){
  check(user>0&&pushConfig(),'Notificações indisponíveis.');
  const {endpoint,keys}=subscription||{};
  check(typeof endpoint==='string'&&endpoint.length<2000&&
    /^https:\/\/(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)?notify\.windows\.com|web\.push\.apple\.com)\//.test(endpoint)&&
    [keys?.auth,keys?.p256dh].every(k=>typeof k==='string'&&/^[\w-]{16,120}$/.test(k)),'Assinatura de notificações inválida.');
  db.exec('CREATE TABLE IF NOT EXISTS subscriptions(endpoint TEXT PRIMARY KEY,user INTEGER,keys TEXT)');
  if(remove)db.prepare('DELETE FROM subscriptions WHERE endpoint=? AND user=?').run(endpoint,user);
  else db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?)').run(endpoint,user,JSON.stringify(keys));
  return {};
}
export async function sendPush(db){
  const vapidDetails=pushConfig();
  if(!vapidDetails||!db.prepare("SELECT 1 FROM sqlite_master WHERE name='subscriptions'").get())return;
  const {default:push}=await import('web-push');
  const tomorrow=db.prepare("SELECT 1 FROM classes WHERE user=? AND attendance='Agendada' AND substr(slot,1,10)=date('now','-3 hours','+1 day')");
  const practice=db.prepare("SELECT 1 FROM rewards WHERE user=? AND date=date('now','-3 hours')");
  for(const {user,endpoint,keys} of db.prepare('SELECT * FROM subscriptions JOIN enrollment USING(user) WHERE active=1').all()){
    const lesson=tomorrow.get(user);
    if(!lesson&&practice.get(user))continue;
    try{
      await push.sendNotification({endpoint,keys:JSON.parse(keys)},lesson?'Confira sua agenda de amanhã.':'Oliver: vamos praticar por cinco minutos?',{vapidDetails,TTL:21600,timeout:6000});
    }catch(e){console.warn('Notificação indisponível',e.statusCode||'conexão');}
  }
}
export async function assessSpeech(db,user,{audio,phrase},request=fetch){
  const {SPEECH_REGION:region,SPEECH_KEY:key}=process.env;
  check(user>0&&key&&/^[a-z0-9]+$/.test(region||''),'Avaliação indisponível.');
  check(typeof phrase==='string'&&phrase.length>0&&phrase.length<=300&&typeof audio==='string'&&audio.length<=650000,'Grave até 15 segundos.');
  const wav=Buffer.from(audio,'base64');
  check(wav.length>1000&&wav.toString('ascii',0,4)==='RIFF'&&wav.toString('ascii',8,12)==='WAVE','Áudio inválido.');
  check(db.prepare("SELECT count(*) n FROM speechLog WHERE user=? AND day=date('now','-3 hours')").get(user).n<20,'Limite de 20 análises por dia.');
  const config={ReferenceText:phrase,GradingSystem:'HundredMark',Granularity:'Phoneme',Dimension:'Comprehensive',PhonemeAlphabet:'IPA',EnableMiscue:true};
  const res=await request(`https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed`,{
    method:'POST',signal:AbortSignal.timeout(15000),body:wav,headers:{'Ocp-Apim-Subscription-Key':key,
      'Content-Type':'audio/wav; codecs=audio/pcm; samplerate=16000','Pronunciation-Assessment':Buffer.from(JSON.stringify(config)).toString('base64')}
  });
  check(res.ok,'Serviço de pronúncia indisponível.');
  const best=(await res.json()).NBest?.[0];
  const scores=best?.PronunciationAssessment||best;
  check(Number.isFinite(scores?.AccuracyScore)&&Number.isFinite(scores?.FluencyScore),'Fale um pouco mais perto do microfone e tente novamente.');
  const phones=(best.Words||[]).flatMap(w=>(w.Phonemes||[]).map(p=>({word:w.Word,phone:p.Phoneme,score:p.AccuracyScore??p.PronunciationAssessment?.AccuracyScore})))
    .filter(p=>Number.isFinite(p.score)).sort((a,b)=>a.score-b.score).slice(0,4);
  db.prepare("INSERT INTO speechLog VALUES(?,date('now','-3 hours'),?,?,?)").run(user,scores.AccuracyScore,scores.FluencyScore,phones[0]?.word||'');
  return {accuracy:scores.AccuracyScore,fluency:scores.FluencyScore,phones};
}
