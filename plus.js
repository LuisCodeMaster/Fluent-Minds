const services={};
const examName=id=>id<60?fmCourse.catalog[id].title:`Simulado ${levelNames[Math.floor((id-60)/2)]} · ${id%2?'B':'A'}`;
function practiceScreen(title){
  screen(title,student&&club&&learning?clubTabs:{},'drills',clubPage);
}
async function studyLab(level=0){
  practiceScreen('Microaulas e simulados');
  workspace.innerHTML=`<div class="feature">${penguin('study')}<small>40 módulos · 8 simulados</small><h3>Aprenda em pequenas etapas</h3>
    <p>Assista, converse e faça uma prova de revisão. Os simulados são de prática e não certificam proficiência.</p>
    <div class="unit-selector"></div></div><div id="micro-grid" class="pulse-grid"></div>`;
  const grid=$('#micro-grid'),feature=$('#workspace .feature');
  act(feature,'Dicionário',()=>wordLab(),'minor');
  act(feature,'Praticar vocabulário',()=>wordLab(true),'minor');
  levelNames.forEach((name,i)=>act(feature.querySelector('.unit-selector'),name,()=>studyLab(i),i===level?'action':'minor'));
  for(let id=60+level*2;id<62+level*2;id++)act(feature,(hasFullAccess()?'':'🔒 ')+examName(id),()=>takeExam(id),'minor');
  for(let id=level*10;id<level*10+10;id++){
    const card=document.createElement('section');
    card.innerHTML=`<small>${levelNames[level]} · ${id%10+1}/10</small><h3>${esc(examName(id))}</h3>`;
    act(card,hasFullAccess()?'Assistir':id%10===0?'Assistir · Free':'🔒 Premium',()=>microLesson(id));
    act(card,hasFullAccess()?'Prova':'🔒 Prova',()=>takeExam(id),'minor');
    grid.append(card);
  }
  if(isPremium()&&navigator.onLine){
    const result=await practiceApi('results').catch(()=>null);
    for(const r of result?.scores||[]){
      if(Math.floor(r.exam/10)===level)grid.children[r.exam%10].querySelector('small').append(` · Melhor nota ${r.best}/3`);
      if(r.exam>=60&&Math.floor((r.exam-60)/2)===level)feature.insertAdjacentHTML('beforeend',`<p>${examName(r.exam)}: ${r.best}/15</p>`);
    }
  }
}
async function microLesson(id){
  if(!hasFullAccess()&&(!student||id%10!==0))return upgrade(examName(id));
  practiceScreen(examName(id));
  const path=`lessons/${id}.mp4`;
  workspace.innerHTML=`<div class="box"><video controls playsinline preload="metadata"></video>
    <p>Ouça, repita e pause para resolver a pergunta.</p></div>`;
  const box=$('#workspace .box');
  const blob=await attachVideo(box.querySelector('video'),path);
  if(!blob)return;
  if(navigator.onLine)act(box,'Conversar',()=>voicePage(id+3),'minor');
  act(box,hasFullAccess()?'Fazer prova':'🔒 Prova Premium',()=>takeExam(id));
  if('caches' in window&&isPremium()&&navigator.onLine)act(box,'Baixar módulo offline',async b=>{
    await loadCourse();
    const cache=await caches.open(offlineKey);
    const prefix='saved/'+student.code+'/';
    await cache.put(prefix+path,new Response(blob));
    await cache.put(prefix+'course',Response.json(fmCourse));
    await fmVoice.preload();
    localStorage.fmOfflineUser=student.code;
    localStorage.fmAccessUntil=Date.now()+86400000;
    b.textContent='Disponível offline por 24 horas';
  },'minor');
  act(workspace,'← Módulos',()=>studyLab(Math.floor(id/10)),'minor');
}
function pendingKey(code){return 'fmExam:'+code;}
async function syncPending(){
  if(!isPremium()||!navigator.onLine)return;
  localStorage.fmOfflineUser=student.code;
  const key=pendingKey(student.code);
  const pending=JSON.parse(localStorage.getItem(key)||'{}');
  for(const attempt of Object.values(pending)){
    if(pendingKey(student?.code)!==key)break;
    if(attempt.exam>=fmCourse.catalog.length&&(attempt.exam<60||attempt.exam>=60+2*levelNames.length))continue;
    const grade=await practiceApi('grade',{...attempt,owner:student.code});
    const latest=JSON.parse(localStorage.getItem(key)||'{}');
    if(latest[attempt.exam]?.saved===attempt.saved)delete latest[attempt.exam];
    localStorage.setItem(key,JSON.stringify(latest));
    const summary=`Prova sincronizada: ${examName(grade.exam)} · ${grade.score}/${attempt.answers.length}`;
    if(panel.open)notice.textContent=summary;
    const saved=workspace.querySelector(`.exam[data-pending="${attempt.exam}"]`);
    if(saved&&student?.code===attempt.owner){
      saved.querySelector('h3').textContent=summary;
      saved.querySelector('p').textContent=`+${grade.earned} XP`;
      saved.insertAdjacentHTML('beforeend',correctionsMarkup(grade));
    }
  }
}
addEventListener('online',async()=>{
  if(!online)return;
  try{
    if(localStorage.fmOfflineUser){
      const state=await api('start');
      if(state.student?.code!==localStorage.fmOfflineUser||state.student?.access?.tier!=='Premium'){
        clearPrivate();
        student=state.student;
        if(studio.open)studio.close();
        return;
      }
      student=state.student;
      Object.assign(services,{google:state.google,push:state.push,speech:state.speech});
    }
    await syncPending();
  }catch{/* A fila será retomada no próximo acesso. */}
});
function correctionsMarkup(result){
  return result.corrections.map((r,i)=>`<p><b>${i+1}. ${r.ok?'✓':'Revisar'} · ${esc(r.answer)}</b><br>${esc(r.hint)}</p>`).join('');
}
async function takeExam(exam){
  if(!hasFullAccess())return upgrade('Provas e simulados');
  await loadCourse();
  practiceScreen(examName(exam));
  const start=exam<60?exam*3:(exam-60)*15;
  const items=fmCourse.items.slice(start,start+(exam<60?3:15));
  workspace.innerHTML=`<form class="box exam"><small>Revisão · ${items.length} questões</small><p>Meta: 80% de acertos. A correção é feita pelo servidor.</p></form>`;
  const form=$('#workspace form');
  items.forEach((q,i)=>{
    const field=document.createElement('fieldset');
    field.innerHTML=`<legend>${i+1}. ${typesOfPractice[q.type]}</legend>
      ${q.type===0?`<p lang="en">${esc(q.passage)}</p>`:''}<strong>${esc(q.prompt)}</strong>`;
    if(q.type===1)act(field,'Ouvir',b=>speak(q.passage,b),'minor').type='button';
    if(q.choices)q.choices.forEach(option=>field.insertAdjacentHTML('beforeend',`<label><input type="radio" name="q${i}" required value="${esc(option)}"> ${esc(option)}</label>`));
    else field.insertAdjacentHTML('beforeend',`<label>Resposta<input name="q${i}" required maxlength="500" autocomplete="off"></label>`);
    form.append(field);
  });
  form.insertAdjacentHTML('beforeend','<button class="action" type="submit">Conferir prova</button>');
  bindForm(form,async values=>{
    const answers=items.map((_,i)=>values['q'+i].trim());
    if(answers.some(v=>!v))throw Error('Preencha todas as respostas.');
    const owner=student?.code||localStorage.fmOfflineUser;
    if(!owner){
      form.innerHTML=`<h3>Revisão livre</h3><p>Compare suas respostas com a transcrição e o vídeo. A correção com nota é exclusiva da área do aluno.</p>`+
        items.map((q,i)=>`<p>${i+1}. ${esc(q.prompt)}<br>Sua resposta: <b>${esc(answers[i])}</b>${q.passage?`<br>${esc(q.passage)}`:''}</p>`).join('');
      act(form,'Rever módulos',()=>studyLab(Math.floor(start/30))).type='button';
      return;
    }
    const pending={exam,answers,owner,saved:Date.now()};
    if(!student||!navigator.onLine){
      const key=pendingKey(owner);
      localStorage.setItem(key,JSON.stringify({...JSON.parse(localStorage.getItem(key)||'{}'),[exam]:pending}));
      form.dataset.pending=exam;
      form.innerHTML='<h3>Salvo neste aparelho</h3><p>Entre na mesma conta com internet para sincronizar a última tentativa desta prova.</p>';
    }else{
      const result=await practiceApi('grade',{...pending,owner});
      if(result.earned&&club&&student?.code===owner)await syncStudy().catch(()=>{});
      if(!form.isConnected)return;
      form.innerHTML=`${penguin(result.score>=items.length*.8?'party':'think')}<h3>${result.score}/${items.length} · +${result.earned} XP</h3>`+
        correctionsMarkup(result);
    }
    act(form,'Voltar aos módulos',()=>studyLab(Math.floor(start/30))).type='button';
    studio.scrollTop=0;
  });
}
let lexicon;
async function wordLab(quiz=false){
  practiceScreen('Oficina de palavras');
  workspace.innerHTML=`<div class="box" id="lex"><small>Inglês → português · FreeDict</small><p>As traduções variam conforme o contexto. <a class="link" href="assets/freedict-license.txt" target="_blank">Créditos e licença</a></p></div>`;
  const box=$('#lex');
  lexicon??=await fetch('assets/dictionary.json').then(r=>r.json());
  if(!box.isConnected)return;
  const entries=Object.entries(lexicon);
  if(!quiz){
    box.insertAdjacentHTML('beforeend',`<label>Pesquise entre ${entries.length.toLocaleString('pt-BR')} termos<input type="search" placeholder="Ex.: airport"></label><div id="matches"></div>`);
    const input=box.querySelector('input');
    input.oninput=()=>{
      const q=input.value.trim().toLowerCase();
      const matches=entries.filter(([word,pt])=>word.startsWith(q)||pt.some(x=>x.toLowerCase().startsWith(q)));
      matches.sort(([a],[b])=>Number(b===q)-Number(a===q));
      $('#matches').innerHTML=matches.slice(0,20).map(([word,pt])=>`<p><strong>${esc(word)}</strong> · ${esc(pt.join(', '))}</p>`).join('')||'Sem resultados.';
    };
    input.oninput();
    act(box,'Praticar',()=>wordLab(true));
    return;
  }
  const words=await fetch('assets/practice-words.json').then(r=>r.json());
  const pool=words.map(word=>[word,lexicon[word]]);
  const key='fmWords:'+(student?.code||'guest');
  let pos=Number(localStorage.getItem(key))||0;
  const draw=()=>{
    if(pos>=1200){
      box.innerHTML=`${penguin('party')}<h3>1.200 questões concluídas!</h3>`;
      act(box,'Recomeçar',()=>{pos=0;localStorage.setItem(key,0);draw();});
      return;
    }
    const [word,meanings]=pool[pos];
    box.innerHTML=`<small>Prática local · ${pos+1}/1.200</small><h3>${esc(word)}</h3><p>Qual é uma possível tradução?</p>`;
    act(box,'Ouvir',b=>speak(word,b),'minor');
    const options=[meanings[0]];
    for(let i=1;options.length<4;i++){
      const other=pool[(pos+37*i)%pool.length][1];
      if(!other.some(m=>meanings.includes(m))&&!options.includes(other[0]))options.push(other[0]);
    }
    const correct=Math.floor(Math.random()*4);
    [options[0],options[correct]]=[options[correct],options[0]];
    let counted=false;
    options.forEach((label,i)=>act(box,label,async b=>{
      if(!counted){
        if(box.dataset.wait)return;
        box.dataset.wait='1';
        if(!await useExercise()||!box.isConnected)return;
        delete box.dataset.wait;
        counted=true;
      }
      if(i!==correct){b.textContent='Tente novamente · '+label;return;}
      localStorage.setItem(key,++pos);
      box.innerHTML=`${penguin('happy')}<h3>${esc(word)} · ${esc(meanings.join(', '))}</h3>`;
      act(box,'Próxima',draw);
    },'choice'));
  };
  draw();
}
async function leaguePanel(){
  const box=document.createElement('div');
  box.className='box';
  workspace.append(box);
  const points=club.rank.find(r=>r.me)?.points||0;
  const level=points>=200?'Ouro':points>=100?'Prata':'Bronze';
  const month=new Date().getMonth();
  const event=['Férias e viagens','Inglês no trabalho','Novas experiências','Retrospectiva'][Math.floor(month/3)];
  const exam=[62,66,64,61][Math.floor(month/3)];
  box.innerHTML=`<small>Liga semanal · ${level} · ${points} XP</small><p>Prata a partir de 100 XP · Ouro a partir de 200 XP</p>
    <h3>Temporada: ${event}</h3><p>Seu código: ${student.code}. Convide um colega para disputar o mesmo simulado. Vale a primeira tentativa em sete dias.</p>
    <form><label>Código do colega<input name="code" required maxlength="18"></label><button class="minor" type="submit">Desafiar</button></form>`;
  act(box,examName(exam),()=>takeExam(exam));
  bindForm(box.querySelector('form'),async data=>{await practiceApi('duel',{...data,exam});showStats();});
  const result=await practiceApi('results').catch(()=>null);
  if(!result||!box.isConnected)return;
  for(const r of result.matches){
    const scores=r.owner?[r.a,r.b]:[r.b,r.a];
    act(box,`Duelo ${r.id}: ${scores[0]??'—'} × ${scores[1]??'—'}`,()=>takeExam(r.exam),'minor');
  }
  box.insertAdjacentHTML('beforeend',speechHistory(result.speech));
}
const practiceApi=(op,data={})=>api('practice',{op,...data});
const levelNames=[...new Set(fmCourse.catalog.map(unit=>unit.level))];
const referrerCode=new URLSearchParams(location.search).get('ref');
if(/^[a-f0-9]{18}$/.test(referrerCode))localStorage.fmReferral=referrerCode;
window.addEventListener('DOMContentLoaded',()=>{
  if(location.hostname.endsWith('.github.io')){
    for(const b of document.querySelectorAll('.account')){
      b.lastChild.textContent='Estudar grátis';
      b.setAttribute('aria-label','Estudar grátis');
    }
    for(const b of document.querySelectorAll('#admin,#review,#verify'))b.remove();
    $('#start-path').textContent='Explorar microaulas';
    $('#contato p').textContent='Combine o horário da sua aula experimental pelo WhatsApp.';
    $('#metodologia article p').textContent='Combine uma aula experimental com o Luis pelo WhatsApp, sem criar uma conta.';
    const faq=document.querySelectorAll('#duvidas details p');
    faq[5].textContent='O treino de vocabulário salva a posição neste navegador. O acompanhamento individual está disponível na escola com login.';
    faq[7].textContent='Combine a data e confirme seu horário com o Luis pelo WhatsApp.';
    faq[8].textContent='Escolha o plano e envie a mensagem pelo WhatsApp para combinar a matrícula.';
    faq[10].textContent='Pagamento por Pix. Fale com o Luis pelo WhatsApp para combinar a matrícula.';
  }
  if(online&&navigator.onLine){
    if(!sessionStorage.fmVisit)practiceApi('visit').then(()=>sessionStorage.fmVisit='1').catch(()=>{});
    window.addEventListener('error',()=>practiceApi('error').catch(()=>{}),{once:true});
  }
  const plans=[...document.querySelectorAll('.choose-plan')];
  const picks=[...document.querySelectorAll('#plan-picker button')];
  picks.forEach((button,i)=>button.onclick=()=>{
    picks.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
    plans.forEach((b,j)=>b.closest('article').classList.toggle('picked',i===j));
    $('#plan-advice').textContent=['Para criar uma rotina leve','Para alternar conversação e revisão','Para praticar com mais frequência'][i]+
      ` · ${button.dataset.plan} aulas · ${currency(+button.dataset.plan*1500)}/mês`;
  });
});
async function googleLogin(){
  if(!confirm('Continuar com Google e aceitar os termos e a política de privacidade da escola?'))return;
  try{
    const {state,nonce,url}=await api('google');
    sessionStorage.fmAuth=JSON.stringify({state,nonce});
    location.assign(url);
  }catch(e){notice.textContent=e.message;}
}
async function googleReturn(){
  const params=new URLSearchParams(location.search);
  if(!params.has('state')||!sessionStorage.fmAuth)return false;
  const {state,nonce}=JSON.parse(sessionStorage.fmAuth);
  sessionStorage.removeItem('fmAuth');
  history.replaceState(null,'',location.pathname);
  await ready;
  try{
    if(params.get('state')!==state||!params.get('code'))throw Error('Acesso cancelado. Tente novamente.');
    student=await api('google',{code:params.get('code'),nonce});
    syncPending().catch(()=>{});
    dashboard();
  }catch(e){view('Login Google',`<p>${esc(e.message)}</p>`);}
  return true;
}
async function securityView(){
  screen('Dispositivos e segurança',{},'',null);
  try{
    const data=await api('security');
    if(!studio.open)return;
    workspace.innerHTML=`<div class="box"><h3>Sessões ativas</h3>${data.devices.map(d=>`<p>${esc(d.device||'Navegador')} ${d.current?'· Este dispositivo':''}<br>Até ${new Date(d.expires).toLocaleString('pt-BR')}</p>`).join('')}</div>`;
    act(workspace,'Encerrar as outras sessões',async()=>{await api('security',{op:'revoke'});await securityView();});
    if(data.log)workspace.insertAdjacentHTML('beforeend',`<div class="box"><h3>Serviços configurados</h3>
      ${[['E-mail',data.mail],['Duas etapas',data.mfa&&data.mail],['Pix integrado',data.pix],['Login Google',data.google],['Notificações',services.push],['Fonemas',services.speech]].map(([label,on])=>`<p>${label}: ${on?'configurado':'pendente'}</p>`).join('')}
      <h3>Últimas alterações</h3>${data.log.map(r=>`<p>${new Date(r.at).toLocaleString('pt-BR')} · ${esc(r.event)} ${r.subject?'#'+r.subject:''}</p>`).join('')}</div>`);
  }catch(e){message.textContent=e.message;}
}
function referralView(){
  screen('Convide um amigo',{},'',null);
  const link=location.origin+'/?ref='+student.code;
  workspace.innerHTML=`<div class="box">${penguin('happy')}<p>Cadastros por indicação: ${student.invites}</p><label>Link de convite<input readonly value="${esc(link)}"></label>
    <p>Código para desafios: <strong>${student.code}</strong></p></div>`;
  act(workspace,'Copiar link',async b=>{await navigator.clipboard.writeText(link);b.textContent='Copiado!';});
}
function insights(data){
  const counts=Object.fromEntries(data.metrics.map(r=>[r.event,r.n]));
  const max=Math.max(1,...data.growth.map(r=>r.n));
  $('#overview').insertAdjacentHTML('afterend',`<div class="pulse-grid">
    <section><small>Projeção mensal · planos ativos</small><h3>${currency(data.forecast)}</h3>
    <p>Com descontos, antes de despesas.</p><h4>Cadastros por mês</h4>
    ${data.growth.map(r=>`<label>${r.month} · ${r.n}<progress value="${r.n}" max="${max}"></progress></label>`).join('')||'Sem novos cadastros.'}</section>
    <section><small>Últimos 30 dias</small><h3>${counts.visit||0} visitas</h3>
    <p>${counts.register||0} cadastros · ${counts.book||0} reservas · ${counts.activate||0} ativações</p>
    <p>Ativações por visita: ${counts.visit?((counts.activate||0)*100/counts.visit).toFixed(1)+'%':'—'}</p>
    <p>Erros do navegador: ${counts.error||0}</p></section></div>
    ${data.attention.length?`<details class="box"><summary>Alunos com revisões pendentes</summary>${data.attention.map(s=>`<p>${esc(s.name)} · ${s.n} atividades</p>`).join('')}</details>`:''}`);
}
function calendarLink(host,row){
  const start=Date.parse(row.slot+'-03:00');
  const stamp=t=>new Date(t).toISOString().replace(/[-:]/g,'').replace('.000','');
  const link=document.createElement('a');
  link.href='https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:'Fluent Minds · Inglês',
    dates:stamp(start)+'/'+stamp(start+row.minutes*60000),details:row.url||'Aula online com o Luis',ctz:'America/Sao_Paulo'});
  link.target='_blank';link.rel='noopener';link.className='minor';link.textContent='Google Agenda · '+dateTime(row.slot);
  host.append(link);
}
function journalMarkup(row){
  return `<div class="box lesson-body"><small>${dateTime(row.slot)}</small><h3>Conteúdo da aula</h3><p>${esc(row.topic)}</p><strong>Próximo passo</strong><p>${esc(row.plan)}</p></div>`;
}
function journalForm(row){
  screen('Registro da aula',staffTabs,'calendar',staffPage);
  workspace.innerHTML=`<form class="box"><h3>${personName(row.user)} · ${dateTime(row.slot)}</h3>
    <label>Conteúdo trabalhado<textarea name="topic" maxlength="1200">${esc(row.topic)}</textarea></label>
    <label>Plano para a próxima aula<textarea name="plan" maxlength="1200">${esc(row.plan)}</textarea></label>
    <button type="submit" class="action">Compartilhar com o aluno</button></form>`;
  bindForm($('#workspace form'),async data=>{await practiceApi('journal',{lesson:row.id,...data});await openStaff('calendar');});
}
async function togglePush(){
  const reg=await navigator.serviceWorker.ready;
  const old=await reg.pushManager.getSubscription();
  if(!confirm(old?'Desativar notificações neste dispositivo?':'Receber avisos de aulas e prática neste dispositivo?'))return;
  const subscription=old||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:services.push});
  await api('subscribe',{subscription,remove:!!old});
  if(old)await old.unsubscribe();
  message.textContent=old?'Avisos desativados.':'Avisos ativados.';
}
function speechHistory(rows){
  return rows?.length?`<h3>Evolução da fala</h3>${rows.map(r=>`<p>${formatDate(r.day)} · Precisão ${r.accuracy}/100 · Fluência ${r.fluency}/100 · Revisar: ${esc(r.word)}</p>`).join('')}`:'';
}
async function analyzeVoice(blob,phrase,host){
  const context=new AudioContext();
  let input;
  try{input=await context.decodeAudioData(await blob.arrayBuffer());}finally{await context.close();}
  if(input.duration>15)throw Error('Grave até 15 segundos para analisar os fonemas.');
  const output=new OfflineAudioContext(1,Math.ceil(input.duration*16000),16000);
  const source=output.createBufferSource();source.buffer=input;source.connect(output.destination);source.start();
  const samples=(await output.startRendering()).getChannelData(0);
  const bytes=new Uint8Array(44+samples.length*2),view=new DataView(bytes.buffer);
  for(const [offset,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])bytes.set(new TextEncoder().encode(s),offset);
  for(const [offset,n] of [[4,bytes.length-8],[16,16],[24,16000],[28,32000],[40,bytes.length-44]])view.setUint32(offset,n,true);
  for(const [offset,n] of [[20,1],[22,1],[32,2],[34,16]])view.setUint16(offset,n,true);
  samples.forEach((x,i)=>view.setInt16(44+2*i,32767*Math.min(1,Math.max(x,-1)),true));
  let raw='';
  for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const result=await api('speech',{audio:btoa(raw),phrase});
  host.innerHTML=`<strong>Precisão ${result.accuracy} · Fluência ${result.fluency}</strong><p>Fonemas para revisar</p>`+
    result.phones.map(p=>`<p>${esc(p.word)} /${esc(p.phone)}/ · ${p.score}/100</p>`).join('');
}
function tutorVoice(form){
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Recognition)return;
  form.insertAdjacentHTML('beforeend','<label><input type="checkbox" name="autoVoice"> Ler as respostas em inglês</label><p>Ao falar, o navegador poderá enviar áudio ao serviço de transcrição.</p>');
  let mic;
  const button=act(form,'Falar com o Oliver',()=>{
    if(mic){mic.stop();return;}
    fmVoice.stop();
    const capture=new Recognition();capture.lang=fmVoice.lang();
    capture.onresult=e=>{
      if(!form.isConnected)return;
      form.elements.question.value=e.results[0][0].transcript;
      if(!form.querySelector('[type=submit]').disabled)form.requestSubmit();
    };
    capture.onend=()=>{mic=null;button.textContent='Falar com o Oliver';};
    capture.onerror=()=>{message.textContent='Não consegui ouvir. Confira o microfone.';};
    capture.start();mic=capture;button.textContent='Parar e enviar';
  },'minor');
  button.type='button';
  releaseMedia=()=>mic?.abort();
}
