const studio=$('#studio'), workspace=$('#workspace'), message=$('#studio-message');
const avatars=['🦊','🐼','🐯','🐨','🦉','🐙','🐧','🐱'];
function theme(dark){
  document.documentElement.classList.toggle('dark',dark);
  $('#theme').setAttribute('aria-pressed',dark);
  $('#theme').innerHTML=dark?'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></svg>':
    '<svg viewBox="0 0 24 24"><path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z"/></svg>';
}
theme(localStorage.getItem('theme')==='dark');
$('#theme').onclick=()=>{
  theme(!document.documentElement.classList.contains('dark'));
  localStorage.setItem('theme',document.documentElement.classList.contains('dark')?'dark':'light');
};
const clubTabs={path:'Trilha',library:'Biblioteca',drills:'Exercícios',voice:'Conversação',tutor:'Tutor Oliver',stats:'Conquistas',shop:'Loja de XP',work:'Agenda e tarefas',report:'Boletim',messages:'Mensagens',plan:'Matrícula'};
const currency=cents=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateTime=slot=>`${formatDate(slot.slice(0,10))} às ${slot.slice(11)}`;
let club,releaseMedia=()=>{};
const academyApi=(op,data={})=>api('academy',{...data,op});
function celebrate(host) {
  if(!host.open || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const burst=document.createElement('div');
  burst.className='confetti';
  burst.setAttribute('aria-hidden','true');
  host.append(burst);
  for(let n=0;n<40;n++){
    const piece=document.createElement('span');
    burst.append(piece);
    piece.animate([
      {transform:`translate(${Math.random()*100}vw,-15px) rotate(0deg)`},
      {transform:`translate(${Math.random()*100}vw,90vh) rotate(600deg)`,opacity:0}
    ],{duration:1200+Math.random()*700,easing:'ease-out'});
  }
  setTimeout(()=>burst.remove(),2000);
}
function clearStudio(){
  fmVoice.stop();
  stopChat();
  releaseMedia();
  releaseMedia=()=>{};
  studio.querySelectorAll('.confetti').forEach(burst=>burst.remove());
  window.speechSynthesis?.cancel();
}
$('#studio-close').onclick=()=>studio.close();
studio.addEventListener('close',()=>{
  clearStudio();
  workspace.replaceChildren();
  schoolData=null;
  club=null;
  if(student && panel.open && panel.classList.contains('student-home')) dashboard();
  if(student && panel.open)api('start').then(data=>{
    if(data.student && student && panel.open && panel.classList.contains('student-home')){
      student=data.student;dashboard();
    }
  }).catch(()=>{});
});
function screen(title,sections,active,go) {
  clearStudio();
  studio.classList.remove('printable');
  $('#studio-title').textContent=title;
  workspace.replaceChildren();
  message.textContent='';
  const tabs=$('#tabs');
  tabs.onclick=null;
  tabs.classList.remove('sidebar','expanded');
  tabs.replaceChildren();
  for(const [key,label] of Object.entries(sections)){
    const button=addButton(tabs,sections===clubTabs&&!isPremium()&&premiumTabs.includes(key)?premiumLabel(label):label,()=>go(key),'');
    button.setAttribute('aria-pressed',key===active);
  }
  studio.classList.toggle('wide',sections===clubTabs||sections===staffTabs);
  if(sections===clubTabs||sections===staffTabs)decorateMenu(tabs,sections);
  if(!studio.open) studio.showModal();
  studio.scrollTop=0;
}
function act(parent,label,callback,style='action') {
  return addButton(parent,label,async e=>{
    const button=e.currentTarget;
    button.disabled=true;
    message.textContent='';
    try{await callback(button);}
    catch(error){message.textContent=error.message;}
    finally{button.disabled=false;}
  },style);
}
function bindForm(element,run){
  element.onsubmit=async e=>{
    e.preventDefault();
    const button=element.querySelector('[type=submit]');
    button.disabled=true;
    message.textContent='';
    try{await run(Object.fromEntries(new FormData(element)));}
    catch(error){message.textContent=error.message;}
    finally{button.disabled=false;}
  };
}
function updateClub(data){
  club=data;
  setAccess(data.access);
  const {xp,avatar,streak,steps}=data;
  if(student){
    const {next,total,style,goals,studyDays,week,dailyClaimed}=data;
    student.game={...student.game,xp,avatar,streak,next,total,style,goals,studyDays,week,dailyClaimed,
      completed:steps.length,nextTitle:data.activities[next]?.title};
  }
}
async function openClub(tab='path',planChoice){
  if(!online&&planChoice){
    location.assign(contact+encodeURIComponent(`Olá, Luis! Quero conhecer o plano de ${planChoice} aulas por mês por ${currency(Number(planChoice)*1500)}.`));
    return;
  }
  await ready;
  if(!student) return login(false,()=>{dashboard();openClub(tab,planChoice);});
  screen('Área do aluno',{},'',null);
  workspace.textContent='Carregando…';
  try{
    const [state,record]=await Promise.all([academyApi('home'),campusApi('record')]);
    if(!studio.open)return;
    updateClub(state);
    learning=record;
    clubPage(tab);
    if(tab==='plan' && planChoice){
      const select=$('#workspace select[name=plan]');
      if(select)select.value=planChoice;
      else message.textContent='Você já tem uma matrícula ou cobrança em andamento. Fale com o Luis para mudar de plano.';
    }
  }catch(error){workspace.textContent=error.message;}
}
function clubPage(tab){
  if(!isPremium()&&premiumTabs.includes(tab))return upgrade(clubTabs[tab]);
  screen(clubTabs[tab],clubTabs,tab,clubPage);
  ({path:showPath,voice:voiceMenu,stats:showStats,work:showWork,plan:showPlan,library,drills,tutor,shop,report,messages:()=>chat()})[tab]();
}
for(const choice of document.querySelectorAll('.choose-plan')){
  choice.onclick=()=>openClub('plan',choice.dataset.count);
}
$('#start-path').onclick=()=>openClub();
const typesOfPractice=['Leitura','Escuta','Escrita'];
function showPath(level=Math.min(levelNames.length-1,Math.floor(club.next/30))){
  const done=club.steps.length, count=club.activities.length;
  workspace.innerHTML=`<div class="feature"><small>Do A1 ao B2 · ${done}/${count}</small>
    <h3>${done===count?'Trilha concluída!':'Sua próxima lição'}</h3>
    <progress value="${done}" max="${count}"></progress></div><div class="units"></div>`;
  const head=$('.feature');
  if(!isPremium())head.insertAdjacentHTML('beforeend',`<p>Free · Primeiro módulo de cada nível. ${accessText()}</p>`);
  if(!isPremium()&&club.next>=count){
    head.querySelector('h3').textContent='Módulos gratuitos concluídos!';
    act(head,'Desbloquear a trilha completa',()=>clubPage('plan'));
  }else if(done===count) act(head,'Ver certificado',certificate);
  else act(head,`${club.activities[club.next].title} · ${typesOfPractice[club.next%3]} →`,()=>activity(club.next));
  if(club.review.length) act(head,`Revisar erros (${club.review.length})`,()=>activity(club.review[0]),'minor');
  act(head,'Vídeos, provas e simulados',()=>studyLab(level),'minor');
  const picker=document.createElement('div');
  picker.className='unit-selector';
  head.after(picker);
  for(let n=0;n<levelNames.length;n++)act(picker,club.activities[n*30].level,()=>showPath(n),n===level?'action':'minor');
  for(let i=level*30;i<(level+1)*30;i+=3){
    const unit=club.activities[i];
    const block=document.createElement('div');
    block.className='box unit';
    const hits=club.finished.filter(j=>j>=i&&j<i+3).length;
    block.innerHTML=`<small>${unit.level} · ${unit.locked?'🔒 Premium':hits===3?'Concluído':!unit.prompt?'Bloqueado':hits+'/3'}</small><h3>${unit.title}</h3>`;
    if(unit.locked){
      act(block,'Ver planos',()=>clubPage('plan'),'minor');
      $('.units').append(block);
      continue;
    }
    for(let j=i;j<i+3;j++){
      const button=act(block,(club.finished.includes(j)?'✓ ':'')+typesOfPractice[j-i],()=>activity(j),club.next===j?'action':'minor');
      button.disabled=!club.activities[j].prompt;
    }
    act(block,'Ver microaula',()=>microLesson(i/3),'minor');
    $('.units').append(block);
  }
}
function activity(index) {
  const item=club.activities[index];
  if(!item?.prompt)return upgrade('Trilha completa');
  screen(`${item.level} · ${typesOfPractice[item.type]}`,{path:'← Trilha'},'',clubPage);
  workspace.innerHTML=`<div class="box exercise"><small>${item.title} · ${index+1}/${club.activities.length}</small>
    ${item.type===0?`<blockquote lang="en">${item.passage}</blockquote>`:''}
    <h3>${item.prompt}</h3><div id="exercise-input"></div><div id="correction" role="status"></div></div>`;
  const input=$('#exercise-input');
  if(item.type===1){
    fmVoice.settings(input);
    act(input,'▶ Ouvir trecho',b=>speak(item.passage,b),'minor');
    const transcript=document.createElement('details');
    transcript.innerHTML=`<summary>Mostrar transcrição</summary><p lang="en">${item.passage}</p>`;
    input.append(transcript);
  }
  async function submit(answer) {
    const buttons=input.querySelectorAll('button');
    buttons.forEach(b=>b.disabled=true);
    let result;
    try{result=await academyApi('step',{step:index,answer});}
    catch(error){buttons.forEach(b=>b.disabled=false);throw error;}
    updateClub(result.state);
    if(!input.isConnected) return;
    input.remove();
    const feedback=$('#correction');
    feedback.innerHTML=`${penguin(result.correct?'party':'think')}<h3>${result.correct?'Muito bem!':'Vamos revisar.'} ${result.earned?'+'+result.earned+' XP':''}</h3>
      <p>Resposta: <strong>${esc(result.solution)}</strong></p><p>${result.hint}</p>`;
    if(result.earned) celebrate(studio);
    if(!result.correct) act(feedback,'Tentar de novo',()=>activity(index));
    else if(club.review.length) act(feedback,'Revisar erro',()=>activity(club.review[0]));
    else if(!isPremium()&&index%3<2&&club.activities[index+1]?.prompt)act(feedback,'Próxima lição',()=>activity(index+1));
    else if(club.next<club.activities.length) act(feedback,'Próxima lição',()=>activity(club.next));
    else if(!isPremium())act(feedback,'Continuar no Premium',()=>clubPage('plan'));
    else act(feedback,'Abrir certificado',certificate);
    act(feedback,'Ver trilha',()=>clubPage('path'),'minor');
  }
  if(item.choices) item.choices.forEach(choice=>act(input,choice,()=>submit(choice),'choice'));
  else {
    input.insertAdjacentHTML('beforeend','<form><label>Escreva em inglês<input name="answer" maxlength="500" required autocomplete="off"></label><button class="action" type="submit">Conferir</button></form>');
    bindForm(input.querySelector('form'),data=>submit(data.answer));
  }
}
function diplomaView(name,issued,code){
  return `<div class="diploma">
    <div class="seal"><img src="Image/fluent.svg" alt="">Fluent Minds</div>
    <small>${code?'Trilha de prática de inglês':'Modelo · sem validade'}</small>
    <h2>Certificado de conclusão</h2><p>Certificamos que</p>
    <h3>${esc(name)}</h3>
    <p>concluiu a trilha de prática de inglês da Fluent Minds, com exercícios de leitura, escuta e escrita sobre temas de A1 a B2.</p>
    <div class="diploma-info"><span>Professor Luis</span>${icon('cap')}<span>${code?'Emitido em '+formatDate(issued):'Emissão após conclusão'}</span></div>
    ${code?`<p class="validation">Valide em ${esc(location.origin)} → Validar certificado<br><strong>${esc(code)}</strong></p>`:''}
    <small>Curso livre · Não atesta proficiência</small></div>`;
}
async function certificate(){
  if(!isPremium())return upgrade('Certificado');
  if(!learning.certificate){
    if(club.steps.length!==club.activities.length)return;
    learning=await campusApi('issue');
  }
  screen('Certificado',{path:'← Trilha'},'',clubPage);
  studio.classList.add('printable');
  const {issued,code}=learning.certificate;
  workspace.innerHTML=diplomaView(student.name,issued,code);
  act(workspace,'Imprimir ou salvar em PDF',()=>window.print());
}
function chart(data){
  const max=Math.max(10,...data.week.map(d=>d.xp));
  return `<div class="chart">${data.week.map(day=>`<div><strong>${day.xp}</strong><svg viewBox="0 0 20 100" aria-hidden="true"><rect y="${100-day.xp*100/max}" width="20" height="${day.xp*100/max}" rx="5"/></svg>${formatDate(day.date).slice(0,5)}</div>`).join('')}</div>`;
}
function awardsView({xp,bestStreak,completed,conversations,topics}){
  const goals=[
    ['star','Primeiros pontos',xp,10,'XP'],['fire','Ritmo de estudo',bestStreak,3,'dias seguidos'],
    ['cards','Primeiro módulo',completed,3,'lições'],['chat','Voz ativa',conversations,1,'conversa de voz'],
    ['flight','Inglês na prática',topics,3,'aulas simuladas'],['trophy','Centenário',xp,100,'XP'],
    ['level','Meia jornada',completed,fmCourse.items.length/2,'lições'],['cap','Trilha completa',completed,fmCourse.items.length,'lições'],
    ...typesOfPractice.map((label,i)=>['star',label,club?.finished.filter(n=>n%3===i).length||0,10,'lições'])
  ];
  const count=goals.filter(([, ,value,target])=>value>=target).length;
  return `<h3>Conquistas · ${count}/${goals.length}</h3><div class="medals">${goals.map(([symbol,label,value,target,unit])=>
    `<div class="${value>=target?'earned':''}">${icon(symbol)}<strong>${label}</strong>
      <span>${value>=target?'✓ ':''}${Math.min(value,target)}/${target} ${unit}</span>
      <progress aria-label="${label}" max="${target}" value="${Math.min(value,target)}"></progress></div>`).join('')}</div>`;
}
function showStats(){
  const {avatar,xp,streak,rank,steps,voices,bestStreak}=club;
  const topics=lessons.filter((_,i)=>student.progress['lesson'+i]===10).length;
  workspace.innerHTML=`<div class="feature"><small>${xp} XP · ${streak} ${streak===1?'dia seguido':'dias seguidos'}</small>
    <h3>${avatars[avatar]} Nível ${1+Math.floor(xp/100)}</h3><progress aria-label="Progresso no nível atual" value="${xp%100}" max="100"></progress>
    <p>Faltam ${100-xp%100} XP para o próximo nível.</p><div id="avatars" aria-label="Escolha seu avatar"></div></div>
    <div class="box" id="missions">${missionView(club)}
      <form><label>XP por dia<input type="number" min="10" max="100" name="daily" value="${club.goals.daily}" required></label>
      <label>Dias por semana<input type="number" min="1" max="7" name="weekly" value="${club.goals.weekly}" required></label>
      <button type="submit" class="minor">Salvar metas</button></form></div>
    <div class="box" id="closet">${penguin()}<h3>Acessórios do Oliver</h3><p>Desbloqueie com seu XP acumulado, sem gastar pontos.</p></div>
    <div class="box">${awardsView({xp,bestStreak,completed:steps.length,conversations:voices.length,topics})}</div>
    <div class="box"><h3>XP nos últimos 7 dias</h3>${chart(club)}</div>
    <div class="box" id="study-calendar"></div>
    <div class="box"><h3>Ranking semanal</h3><p>Desde segunda-feira · Horário de Brasília</p>
      ${rank.map((row,i)=>`<div class="line"><span>${i+1}. ${avatars[row.avatar]} ${row.me?'Você':row.alias}</span><strong>${row.points} XP</strong></div>`).join('')||'Conclua uma atividade para entrar no ranking.'}</div>
    <p>Ganhe XP na primeira conclusão: 10 nas atividades básicas, 15 nas conversas e tarefas do Luis, 20 nas lições da trilha.</p>`;
  studyMonth();
  if(isPremium())leaguePanel();
  else{
    $('#study-calendar').nextElementSibling.remove();
    $('#closet').innerHTML='<h3>🔒 Acessórios, ranking e duelos</h3>';
    act($('#closet'),'Conhecer o Premium',()=>clubPage('plan'),'minor');
  }
  const change=async(op,data)=>{
    updateClub(await academyApi(op,data));
    if(!$('#missions'))return;
    showStats();
    if(op==='mission')celebrate(studio);
  };
  bindForm($('#missions form'),data=>change('goals',data));
  for(const [period,ready,claimed,bonus] of [
    ['day',club.week.at(-1).xp>=club.goals.daily,club.dailyClaimed,5],
    ['week',club.studyDays>=club.goals.weekly,club.weeklyClaimed,30]
  ]){
    const label=period==='day'?'Diária':'Semanal';
    act($('#missions'),`${label} · ${claimed?'Resgatada':'Resgatar +'+bonus+' XP'}`,()=>change('mission',{period})).disabled=claimed||!ready;
  }
  if(isPremium())['Original','Gravata','Óculos','Coroa'].forEach((label,style)=>{
    const cost=[0,50,150,300][style];
    act($('#closet'),label+(xp<cost?` · ${cost} XP`:''),()=>change('dress',{style}),club.style===style?'action':'minor').disabled=xp<cost;
  });
  avatars.forEach((emoji,i)=>{
    const button=act($('#avatars'),emoji,async()=>{
      updateClub(await academyApi('avatar',{avatar:i}));
      showStats();
    },'');
    button.setAttribute('aria-pressed',i===avatar);
    button.setAttribute('aria-label','Avatar '+emoji);
  });
}
function studyMonth(offset=0){
  const today=dateBR();
  const first=new Date(today.slice(0,7)+'-01T12:00:00Z');
  first.setUTCMonth(first.getUTCMonth()+offset);
  const month=first.toISOString().slice(0,7);
  const host=$('#study-calendar');
  const grid=document.createElement('div');
  grid.className='study-days';
  host.innerHTML=`<h3>Estudos · ${first.toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})}</h3>`;
  act(host,'←',()=>studyMonth(offset-1),'minor').disabled=offset===-1;
  act(host,'→',()=>studyMonth(offset+1),'minor').disabled=offset===1;
  grid.innerHTML=[...'DSTQQSS'].map(d=>`<strong>${d}</strong>`).join('')+'<span></span>'.repeat(first.getUTCDay());
  for(let d=new Date(first);d.toISOString().startsWith(month);d.setUTCDate(d.getUTCDate()+1)){
    const day=d.toISOString().slice(0,10);
    const xp=club.calendar.find(row=>row.date===day)?.xp||0;
    const lessons=club.classes.filter(c=>c.slot.startsWith(day));
    const cell=document.createElement('div');
    cell.classList.toggle('studied',xp>0);
    if(day===today)cell.setAttribute('aria-current','date');
    cell.innerHTML=`${d.getUTCDate()}${xp?`<small>${xp} XP</small>`:''}${lessons.map(c=>`<small>${c.slot.slice(11)}</small>`).join('')}`;
    grid.append(cell);
  }
  host.append(grid,'Verde: dia de prática. Horários das aulas em Brasília.');
}
function setupTour(){
  const tabs=document.querySelectorAll('.tour-menu button'),page=$('#tour-page');
  let passed=false;
  function show(index){
    tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',i===index));
    const completed=passed?3:2,xp=completed*20;
    if(index===2){
      page.innerHTML=diplomaView('Seu nome aqui');
      return;
    }
    if(index===1){
      page.innerHTML=awardsView({xp,bestStreak:1,completed,conversations:0,topics:0});
      addButton(page,'Voltar à trilha',()=>show(0),'link');
      return;
    }
    page.innerHTML=`<div class="tour-status"><strong>A1 · Primeiros encontros</strong>
      <span>${completed}/${fmCourse.items.length} lições · ${xp} XP</span><progress value="${completed}" max="${fmCourse.items.length}" aria-label="Lições de exemplo"></progress></div>
      <h3>${passed?'Primeiro módulo concluído!':'Experimente a lição de escrita'}</h3>`;
    if(passed){
      page.insertAdjacentHTML('beforeend','<p>“I am a student.” Você ganhou 20 XP e a medalha Primeiro módulo nesta demonstração.</p>');
      addButton(page,'Ver minha medalha',()=>show(1),'button');
      addButton(page,'Recomeçar',()=>{passed=false;show(0);},'link');
    }else{
      page.insertAdjacentHTML('beforeend',`<form><label for="tour-answer">Complete com o verbo ser: <strong lang="en">I ___ a student.</strong></label>
        <div><input id="tour-answer" lang="en" autocomplete="off" maxlength="32" required><button class="button">Conferir</button></div></form>
        <p class="tour-tip">Exemplo interativo · O progresso não é salvo na sua conta.</p>`);
      page.querySelector('form').onsubmit=event=>{
        event.preventDefault();
        const input=$('#tour-answer');
        if(input.value.trim().toLowerCase()!=='am'){
          $('.tour-tip').textContent='Dica: usamos “is” com “he”, “are” com “you” e “am” com “I”. Tente de novo.';
          input.select();
          return;
        }
        passed=true;
        show(0);
        page.querySelector('button').focus({preventScroll:true});
      };
    }
  }
  tabs.forEach((button,index)=>button.onclick=()=>show(index));
  show(0);
}
setupTour();
function showWork(){
  workspace.innerHTML=`<div class="box"><h3>Minhas aulas</h3>
    ${learning.classes.slice().reverse().map(c=>`<div class="line">${dateTime(c.slot)} <strong>${c.attendance}</strong>${c.url?`<a class="action" target="_blank" rel="noopener" href="${esc(c.url)}">Entrar no Meet</a>`:''}</div>`).join('')||'Você ainda não tem aulas agendadas.'}</div>
    <h3>Aulas e tarefas do Luis</h3>${club.tasks.length||club.resources.length?'':'<p>As novas tarefas aparecerão aqui.</p>'}`;
  if(mailEnabled)act($('#workspace .box'),learning.reminders?'Desativar lembretes por e-mail':'Receber lembretes de estudo, aulas e mensalidades por e-mail',async()=>{
    learning=await campusApi('reminders',{enabled:!learning.reminders});
    showWork();
  },'minor');
  const agenda=$('#workspace .box');
  for(const row of club.classes){
    if(row.topic||row.plan)agenda.insertAdjacentHTML('beforeend',journalMarkup(row));
    if(row.attendance==='Agendada')calendarLink(agenda,row);
  }
  if(services.push&&'PushManager' in window)act(agenda,'Configurar notificações neste aparelho',togglePush,'minor');
  for(const item of club.resources){
    const box=document.createElement('section');
    box.className='box';
    box.innerHTML=`<small>Aula extra · 15 XP</small><h3>${esc(item.title)}</h3><p class="lesson-body">${esc(item.body)}</p>
      <form><label>${esc(item.prompt)}<input required maxlength="300" name="answer"></label><button type="submit" class="action">Conferir</button></form><strong role="status">${item.done?'✓ Concluída':''}</strong>`;
    workspace.append(box);
    bindForm(box.querySelector('form'),async data=>{
      const result=await academyApi('extra',{id:item.id,...data});
      updateClub(result.state);
      box.querySelector('strong').textContent=result.correct?`Muito bem! ${result.earned?'+15 XP':'✓'}`:'Releia a aula e tente de novo.';
    });
  }
  for(const t of club.tasks){
    const section=document.createElement('div');
    section.className='box';
    section.innerHTML=`<small>${t.feedback?'Corrigida':t.answer?'Enviada':'Pendente'}</small><p>${esc(t.prompt)}</p>
      <form><label>Sua resposta<textarea rows="4" name="answer" maxlength="1600" required>${esc(t.answer)}</textarea></label>
      <button class="action" type="submit">${t.answer?'Reenviar para correção':'Enviar resposta'}</button></form>
      ${t.feedback?`<h3>Comentário do professor</h3><p>${esc(t.feedback)}</p>`:''}`;
    workspace.append(section);
    bindForm(section.querySelector('form'),async data=>{
      updateClub(await academyApi('submit',{id:t.id,...data}));
      showWork();
      if(!t.answer) celebrate(studio);
    });
  }
}
function showPlan(){
  const plan=club.plan;
  const editable=!plan?.active&&(!plan?.bill||plan.suspended);
  workspace.innerHTML=`<div class="box"><h3>${!plan?'Escolha seu plano':plan.active?'Premium · Matrícula ativa':plan.suspended?'Free · Matrícula suspensa':plan.paid?'Pagamento recebido · Aguardando ativação pelo Luis':plan.bill?'Pague a primeira mensalidade abaixo':'Solicitação enviada · Aguardando cobrança'}</h3>
    <p>Premium inclui a trilha completa, o tutor, o certificado e as aulas ao vivo. O Luis libera o acesso após conferir o primeiro pagamento.</p>
    ${plan?`<p>${plan.plan} aulas por mês · ${currency(plan.monthlyCents)}/mês ${plan.discount?'(com '+plan.discount+'% de desconto)':''} · WhatsApp ${esc(plan.phone)}</p>`:''}
    ${!editable?'':`<form><label>Plano mensal<select name="plan">${club.plans.map(({lessons,weekly,cents})=>`<option value="${lessons}" ${plan?.plan===lessons?'selected':''}>${weekly} ${weekly===1?'aula':'aulas'}/semana · ${currency(cents)}/mês</option>`).join('')}</select></label>
      <label>WhatsApp com DDD<input name="phone" type="tel" required maxlength="22" value="${esc(plan?.phone)}"></label>
      <label>Cupom (opcional)<input name="code" maxlength="25" value="${esc(plan?.coupon)}"></label>
      <p>O plano cobre quatro semanas de aulas. A matrícula não gera cobrança automática.</p>
      <button class="action" type="submit">${plan?'Atualizar solicitação':'Solicitar matrícula'}</button></form>`}</div>
    <h3>Mensalidades</h3>${club.renewal?`<p>Renovação mensal · próximo vencimento programado: ${formatDate(club.renewal)}. Sem débito automático.</p>`:''}${club.bills.length?'':'<p>Nenhuma mensalidade emitida.</p>'}`;
  if(editable) bindForm($('#workspace form'),async data=>{
    updateClub(await academyApi('enroll',data));
    showPlan();
    message.textContent='Solicitação registrada.';
  });
  for(const bill of club.bills){
    const box=document.createElement('div');
    box.className='box';
    box.innerHTML=`<div class="line"><strong>${currency(bill.cents)} · ${formatDate(bill.due)}</strong>${bill.paid?'Pago':bill.due<dateBR()?'Vencida':'Em aberto'}</div>`;
    workspace.append(box);
    if(bill.paid){
      act(box,'Recibo · Salvar em PDF',()=>{
        screen('Recibo',{plan:'← Mensalidades'},'',clubPage);
        studio.classList.add('printable');
        workspace.innerHTML=`<article class="diploma"><small>Fluent Minds · Nº ${bill.id}</small><h2>Recibo de pagamento</h2>
          <p>Recebemos de <strong>${esc(student.name)}</strong> o valor de <strong>${currency(bill.cents)}</strong> pela mensalidade de inglês com vencimento em ${formatDate(bill.due)}.</p>
          <p>${bill.day?'Pagamento em '+formatDate(bill.day):'Pagamento confirmado'}</p></article>`;
        act(workspace,'Imprimir ou salvar em PDF',()=>window.print());
      },'minor');
      continue;
    }
    if(!club.automaticPix&&!bill.pix) box.append('O Luis ainda não configurou o Pix.');
    if(club.automaticPix||bill.pix) act(box,'Pagar via Pix',async button=>{
      const refresh=async(create=false)=>{
        const result=await api('pix',{id:bill.id,create});
        if(!box.isConnected)return;
        if(result.paid){
          updateClub(await academyApi('home'));
          if(box.isConnected){showPlan();message.textContent='Pagamento confirmado!';}
          return;
        }
        return result.code;
      };
      if(club.automaticPix)await api('pix',{id:bill.id,prepare:true});
      const code=club.automaticPix?await refresh(true):bill.pix;
      if(!code)return;
      button.remove();
      const qr=qrcode(0,'M');
      qr.addData(code,'Byte');
      qr.make();
      const area=document.createElement('div');
      area.className='pix';
      area.innerHTML=`<p>Confira o beneficiário ${esc(bill.receiver)} e o valor no aplicativo do banco. ${club.automaticPix?'Aguardando confirmação do Mercado Pago.':'O Luis confirma o pagamento após conferir o extrato.'}</p>${qr.createSvgTag(4,16)}
        <label>Pix Copia e Cola<textarea rows="3" readonly>${esc(code)}</textarea></label>`;
      box.append(area);
      if(club.automaticPix){
        const verify=async()=>{
          if(!box.isConnected)return;
          try{if(await refresh())setTimeout(verify,15000);}
          catch(e){if(box.isConnected)message.textContent=e.message;}
        };
        setTimeout(verify,15000);
        act(area,'Consultar pagamento',()=>refresh(),'minor');
      }
      act(area,'Copiar código',async b=>{
        try{await navigator.clipboard.writeText(code);b.textContent='Copiado!';}
        catch{area.querySelector('textarea').select();b.textContent='Use Ctrl+C para copiar';}
      });
    });
  }
}
