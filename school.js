const $ = selector => document.querySelector(selector);
const panel = $('#panel');
const content = $('#content');
const notice = $('#notice');
const online = !staticSchool;
const localHelp = 'Para usar o banco de dados, abra “Abrir site.cmd” na pasta FluentMinds e use o site que abrir no navegador.';
let student;
let teacherReady=false, mailEnabled=false;

async function api(action, data={}) {
  if (!online) throw new Error(localHelp);
  return schoolRequest(action,data);
}
function view(title, html) {
  const returnHome=panel.open && (panel.classList.contains('student-home')||panel.querySelector('.back-home'));
  panel.querySelector('.back-home')?.remove();
  panel.classList.remove('student-home','teacher-home');
  if(returnHome && student) {
    const back=addButton(panel,'← Meu progresso',dashboard,'back-home');
    panel.prepend(back);
  }
  $('#heading').textContent = title;
  content.innerHTML = html;
  notice.textContent = '';
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
panel.querySelector('.close').onclick = () => panel.close();
function form(action) {
  const element = content.querySelector('form');
  element.onsubmit = async event => {
    event.preventDefault();
    const submit = element.querySelector('[type=submit]');
    submit.disabled = true;
    try { await action(Object.fromEntries(new FormData(element))); }
    catch(error) {notice.textContent = error.message;}
    finally {submit.disabled = false;}
  };
}
function addButton(parent,label,run,style='button') {
  const button=document.createElement('button');
  button.className=style;
  button.textContent=label;
  button.onclick=run;
  parent.append(button);
  return button;
}
function speak(phrase, button) {
  return fmVoice.play(phrase,button,()=>browserSpeech(phrase,button));
}
function browserSpeech(phrase,button){
  const fail=()=>button.textContent='Áudio indisponível. Ative uma voz em inglês e tente novamente.';
  if (!window.speechSynthesis) return fail();
  speechSynthesis.cancel();
  const speech=new SpeechSynthesisUtterance(phrase);
  speech.lang=fmVoice.lang();
  speech.rate=fmVoice.rate();
  const voices=speechSynthesis.getVoices().filter(v=>v.lang===speech.lang);
  speech.voice=voices.find(v=>/natural|neural|premium/i.test(v.name))||voices[0]||null;
  speech.onerror=event=>{if(!['canceled','interrupted'].includes(event.error)) fail();};
  speechSynthesis.speak(speech);
}
for(const dialog of [panel,modal]) dialog.addEventListener('close',fmVoice.stop);
function listen(phrase) {
  addButton(content,'Ouvir em inglês',event=>speak(phrase,event.currentTarget),'listen');
}
function renderReviews(reviews) {
  const list=$('#reviews');
  list.replaceChildren();
  $('#depoimentos').hidden=!reviews.length;
  if(!reviews.length)return;
  for(const item of reviews) {
    const quote=document.createElement('blockquote');
    quote.textContent=`“${item.text}”`;
    const name=document.createElement('strong');
    name.textContent=item.name;
    quote.append(name);
    list.append(quote);
  }
}
const ready=online ? api('start').then(data=>{
  services.google=data.google;services.speech=data.speech;services.push=data.push;
  student=data.student;
  guestAccess=data.guest;
  if(!isPremium()||localStorage.fmOfflineUser!==student?.code)clearPrivate();
  if(student)syncPending().catch(()=>{});
  teacherReady=data.teacher;
  mailEnabled=data.mail;
  renderReviews(data.reviews);
}).catch(error=>console.warn(error.message)) : Promise.resolve();

async function saveProgress(key,value) {
  await ready;
  if (!student) return;
  try {
    const before=student.game?.xp||0;
    student=await api('progress',{key,value});
    if(student.game.xp>before) celebrate(modal.open?modal:panel);
    if(panel.open && panel.classList.contains('student-home')) dashboard();
  } catch(error) {
    const message=modal.open?feedback:notice;
    message.textContent+=' Progresso não salvo. '+error.message;
  }
}
const questions=[
  ['I ___ from Brazil.',['is','am','are'],1,'Com “I”, usamos “am”.'],
  ['___ is your name?',['What','Where','When'],0,'“What” pede uma informação, como o nome.'],
  ['My sister ___ two cats.',['have','having','has'],2,'Na terceira pessoa do singular, “have” vira “has”.'],
  ['We ___ to the beach last weekend.',['go','went','gone'],1,'“Went” é o passado simples de “go”.'],
  ['There isn’t ___ milk left.',['many','a few','much'],2,'Para algo incontável como leite, usamos “much”.'],
  ['This train is ___ than the bus.',['faster','fastest','more fast'],0,'O comparativo de “fast” é “faster”.'],
  ['We have lived here ___ 2021.',['for','during','since'],2,'“Since” indica o ponto inicial do período.'],
  ['If I had more time, I ___ another language.',['will learn','would learn','learn'],1,'Uma hipótese no presente usa “if” com passado e “would”.'],
  ['The report ___ yesterday.',['was sent','has sent','is sending'],0,'O relatório recebeu a ação: voz passiva no passado.'],
  ['I wish I ___ that offer last year.',['accept','would accept','had accepted'],2,'“Wish” com passado perfeito expressa arrependimento.'],
  ['By next June, we ___ the project.',['have finished','will have finished','had finished'],1,'O futuro perfeito indica conclusão até uma data futura.'],
  ['Rarely ___ such a moving performance.',['have I seen','I have seen','I saw'],0,'“Rarely” no início da frase pede inversão do auxiliar.']
];
const challenges=[
  ['Could I ___ the bill, please?',['have','do','paying'],0,'“Could I have the bill?” é uma forma educada de pedir a conta.'],
  ['I look forward to ___ you.',['meet','meeting','met'],1,'Depois de “look forward to”, use o verbo com -ing.'],
  ['The flight takes ___ at noon.',['on','over','off'],2,'“Take off” significa decolar.'],
  ['She is good ___ chess.',['at','to','by'],0,'“Good at” expressa habilidade.'],
  ['Could you ___ me a favor?',['make','do','take'],1,'A expressão é “do me a favor”.'],
  ['I’m looking ___ my keys.',['with','up','for'],2,'“Look for” significa procurar.'],
  ['Let’s meet ___ Monday.',['on','in','at'],0,'Antes de dias da semana, usamos “on”.']
];
const dateBR=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const formatDate=date=>date.split('-').reverse().join('/');
$('#today').textContent=formatDate(dateBR());
function levelName(score) {
  return score<4?'Iniciante (A1)':score<7?'Básico (A2)':score<10?'Intermediário (B1)':'Intermediário superior (B2)';
}
function placementSummary(p){
  if('level20' in p)return `${testLevelForScore(p.level20)} · ${p.level20}/20`;
  return 'level' in p?`${levelName(p.level)} · ${p.level}/12`:'Teste pendente';
}
function studyPlan(mistakes,list){
  const topics=[
    ['Apresentações e rotina','Apresente-se e descreva a rotina de outra pessoa. Observe a diferença entre “I am” e “she is”.',0],
    ['Passado, quantidades e comparações','Conte como foi sua última viagem. Compare dois meios de transporte e os preços das passagens.',1],
    ['Experiências e hipóteses','Explique desde quando trabalha em um projeto e o que faria com mais tempo.',2],
    ['Estruturas avançadas','Imagine um prazo futuro. Complete “By Friday, I will have…” com três tarefas que terá concluído.',2]
  ].map(([name,tip,lesson],i)=>{
    const items=questions.slice(i*3,i*3+3).filter(q=>list.includes(q));
    return {name,tip,lesson,total:items.length,hits:items.filter(q=>!mistakes.includes(q)).length};
  }).filter(t=>t.total);
  const focus=topics.reduce((a,b)=>b.hits/b.total<a.hits/a.total?b:a);
  const next=mistakes.length?focus.lesson:2;
  const report=document.createElement('div');
  report.className='study-report';
  report.innerHTML=topics.map(({name,hits,total})=>`<div><span>${name}</span><strong>${hits}/${total}</strong>
    <progress aria-label="${name}" value="${hits}" max="${total}"></progress></div>`).join('')+
    `<h3>${mistakes.length?'Prioridade: '+focus.name:'Desafio extra'}</h3>
     <p>${mistakes.length?focus.tip:'Você acertou todas! Tente remarcar uma reunião em inglês e justificar a mudança sem ler as opções.'}</p>`;
  content.append(report);
  addButton(report,`Simular aula: ${choices[next].textContent}`,()=>{selectLesson(next);practice();});
}
function quiz(daily=false) {
  const date=dateBR();
  const remaining=online?(student?.access??guestAccess)?.exercise:5-Number(localStorage.getItem('fmDemo:'+date));
  const list=daily?[challenges[new Date(date).getUTCDay()]]:questions.slice(0,remaining||questions.length);
  let score=0,index=0;
  const mistakes=[];
  function show() {
    const [prompt,options,right,tip]=list[index];
    view(daily?'Desafio de '+formatDate(date):`Questão ${index+1} de ${list.length}`,
      `<progress aria-label="Perguntas respondidas" max="${list.length}" value="${index}"></progress><h3 lang="en">${prompt}</h3><div class="options"></div><p role="status"></p>`);
    options.forEach((option,i)=>addButton($('.options'),option,async()=>{
      const group=$('.options');
      for(const b of group.children)b.disabled=true;
      if(!await useExercise()||!group.isConnected)return;
      const correct=i===right;
      if(correct) score++;
      else mistakes.push(list[index]);
      const buttons=$('.options').children;
      for(const button of buttons) button.disabled=true;
      buttons[i].className=correct?'right':'wrong';
      buttons[right].className='right';
      $('#content p').textContent=`${correct?'Acertou!':'Resposta: '+options[right]+'.'} ${tip}`;
      listen(prompt.replace('___',options[right]));
      index++;
      content.querySelector('progress').value=index;
      addButton(content,index===list.length?'Ver resultado':'Próxima questão',index===list.length?finish:show);
    },''));
  }
  function finish() {
    const message=daily?'Volte amanhã para outro desafio.':'Estimativa de gramática e vocabulário. A fala e a compreensão oral são avaliadas em aula.';
    view(daily?'Desafio concluído':'Treino por tema',`<h3>${score} de ${list.length} pontos</h3><p>${daily?message:'Confira quais temas praticar a seguir.'}</p>`);
    if(daily)saveProgress('day'+date,score);
    if(!daily)studyPlan(mistakes,list);
    if(mistakes.length){
      const review=document.createElement('details');
      review.innerHTML=`<summary>Revisar erros (${mistakes.length})</summary>`+
        mistakes.map(([prompt,options,right,tip])=>`<p lang="en">${prompt.replace('___',`<strong>${options[right]}</strong>`)}</p><p>${tip}</p>`).join('');
      content.append(review);
    }
    addButton(content,'Agendar aula',booking,daily?'button':'link');
    addButton(content,'Refazer',()=>quiz(daily),'link');
  }
  show();
}
document.querySelectorAll('.level').forEach(button=>button.onclick=()=>location.assign('teste.html'));
$('.daily').onclick=()=>quiz(true);
const vocabulary=[
  ['boarding pass','cartão de embarque','Here is my boarding pass.','Aqui está meu cartão de embarque.'],
  ['neighborhood','bairro','I love my neighborhood.','Adoro meu bairro.'],
  ['deadline','prazo','Can we extend the deadline?','Podemos estender o prazo?'],
  ['book','reservar','I’d like to book a room.','Gostaria de reservar um quarto.'],
  ['receipt','recibo','Do you need a receipt?','Você precisa de um recibo?'],
  ['get together','se reunir','Let’s get together on Friday.','Vamos nos reunir na sexta.'],
  ['on time','na hora','The train arrived on time.','O trem chegou na hora.'],
  ['take a break','fazer uma pausa','Let’s take a break.','Vamos fazer uma pausa.']
];
function cards(index=0) {
  const [word,meaning,example,translation]=vocabulary[index];
  view(`Cartão ${index+1} de ${vocabulary.length}`,`<button class="flash"><strong>${word}</strong>${example}</button>`);
  let back=false;
  const flip=()=>{
    back=!back;
    $('.flash').innerHTML=back?`<strong>${meaning}</strong>${translation}`:`<strong>${word}</strong>${example}`;
    $('.flash').classList.toggle('back',back);
  };
  $('.flash').onclick=flip;
  listen(word+'. '+example);
  addButton(content,'Virar cartão',flip,'link');
  if(index) addButton(content,'Anterior',()=>cards(index-1),'link');
  const last=index===vocabulary.length-1;
  addButton(content,last?'Concluir revisão':'Próximo cartão',()=>{
    if(!last) return cards(index+1);
    view('Revisão concluída','<p>Você revisou oito expressões. Agora tente usar três delas em uma conversa.</p>');
    saveProgress('cards',1);
    addButton(content,'Revisar novamente',()=>cards());
  });
}
$('.cards').onclick=()=>cards();

const nameField='<label>Nome<input name="name" maxlength="60" autocomplete="name" required></label>';
// Poll only while the corresponding view is open, including after a tab resumes.
function watchAgenda(dialog,host,refresh){
  let busy=false;
  const tick=async()=>{
    if(!host.isConnected||!dialog.open)return stop();
    if(busy||document.hidden||(dialog===panel&&studio.open))return;
    busy=true;
    try{await refresh();}finally{busy=false;}
  };
  const timer=setInterval(tick,10000);
  function stop(){
    clearInterval(timer);
    document.removeEventListener('visibilitychange',tick);
    dialog.removeEventListener('close',stop);
  }
  dialog.addEventListener('close',stop);
  document.addEventListener('visibilitychange',tick);
}
function booking(preferredSlot) {
  if(modal.open) modal.close();
  const whatsapp=contact+encodeURIComponent('Olá, Luis! Quais horários estão disponíveis para uma aula experimental?');
  const help=`<a class="link" target="_blank" rel="noopener" href="${whatsapp}">Consultar outros horários pelo WhatsApp</a>`;
  if(!online)return view('Aula experimental',`<p>Combine o dia e o horário da aula diretamente com o Luis.</p><a class="button" target="_blank" rel="noopener" href="${whatsapp}">Agendar pelo WhatsApp</a>`);
  view('Aula experimental',`
    <div class="live-calendar"><div class="availability-bar"><strong>Horário de Brasília</strong>
      <button class="link" id="reload-slots">Atualizar</button></div>
      <p id="slot-status" role="status">Consultando a agenda…</p>
      <form id="appointment" hidden>
        <label>Dia da aula<select id="slot-day"></select></label>
        <div id="slot-times" role="group" aria-label="Horários disponíveis"></div>
        ${nameField}<label>Seu WhatsApp com DDD<input name="phone" type="tel" autocomplete="tel" maxlength="24" required></label>
        <button class="button" type="submit" disabled>Escolha um horário</button>
      </form>${help}</div>`);
  const host=$('.live-calendar'),entry=$('#appointment'),day=$('#slot-day'),times=$('#slot-times');
  const status=$('#slot-status'),reload=$('#reload-slots'),submit=entry.querySelector('[type=submit]');
  if(student)entry.elements.name.value=student.name;
  let slots=[],selected=null,saving=false,loading=false,failed=false;
  function draw(){
    times.replaceChildren();
    for(const item of slots.filter(item=>item.slot.startsWith(day.value))){
      const button=addButton(times,`${item.slot.slice(11)} · ${item.minutes} min`,()=>{
        selected=item;
        notice.textContent='';
        for(const option of times.children)option.setAttribute('aria-pressed',option===button);
        updateSubmit();
      },'slot-time');
      button.type='button';
      button.setAttribute('aria-pressed',selected?.slot===item.slot);
    }
    updateSubmit();
  }
  function updateSubmit(){
    submit.disabled=saving||!selected||failed;
    submit.textContent=saving?'Reservando…':selected?`Confirmar ${dateTime(selected.slot)}`:'Escolha um horário';
  }
  day.onchange=()=>{selected=null;draw();};
  async function refresh(){
    if(loading||saving)return;
    loading=true;
    reload.disabled=true;
    try{
      const result=await api('availability');
      if(!host.isConnected||!panel.open||saving)return;
      const changed=JSON.stringify(slots)!==JSON.stringify(result.slots);
      failed=false;
      slots=result.slots;
      entry.hidden=!slots.length;
      const label=slots.length?'Vagas ao vivo · Confirmação imediata':'Sem vagas abertas no momento. Fale com o Luis para combinar outro horário.';
      if(status.textContent!==label)status.textContent=label;
      if(!changed)return;
      if(selected&&!slots.some(s=>s.slot===selected.slot&&s.minutes===selected.minutes)){
        selected=null;
        notice.textContent='A vaga selecionada não está mais disponível. Escolha outra.';
      }
      if(typeof preferredSlot==='string'){
        selected=slots.find(item=>item.slot===preferredSlot);
        if(!selected)notice.textContent='Esse horário não está mais disponível. Escolha outro.';
        preferredSlot=null;
      }
      const previous=selected?.slot.slice(0,10)||day.value;
      day.replaceChildren();
      for(const date of new Set(slots.map(s=>s.slot.slice(0,10)))){
        const weekday=new Date(date+'T12:00Z').toLocaleDateString('pt-BR',{weekday:'long',timeZone:'UTC'});
        day.add(new Option(`${weekday}, ${formatDate(date)}`,date,false,previous===date));
      }
      draw();
    }catch(error){
      failed=true;
      status.textContent='Agenda indisponível. Use Atualizar ou fale pelo WhatsApp.';
    }finally{loading=false;reload.disabled=false;updateSubmit();}
  }
  entry.onsubmit=async event=>{
    event.preventDefault();
    if(!selected||saving||failed)return;
    const data={...Object.fromEntries(new FormData(entry)),...selected};
    saving=true;
    notice.textContent='';
    updateSubmit();
    day.disabled=true;
    for(const button of times.children)button.disabled=true;
    try{
      const reservation=await api('book',data);
      if(!host.isConnected||!panel.open)return;
      const when=`${dateTime(reservation.slot)} (Brasília) · ${reservation.minutes} min`;
      view('Aula confirmada!',`<p><strong>${when}</strong></p><p>Seu horário está reservado. Combine o acesso ao Google Meet com o Luis pelo WhatsApp.</p><a class="button" target="_blank" rel="noopener">Falar com o Luis</a>`);
      $('#content a').href=contact+encodeURIComponent(`Olá, Luis! Sou ${data.name}. Reservei uma aula experimental para ${when}. Como acesso a sala?`);
      calendarLink(content,reservation);
    }catch(error){
      if(!host.isConnected||!panel.open)return;
      notice.textContent=error.message;
      saving=false;
      selected=null;
      day.disabled=false;
      draw();
      refresh();
    }
  };
  reload.onclick=refresh;
  watchAgenda(panel,host,refresh);
  refresh();
}
document.querySelectorAll('.book').forEach(link=>link.onclick=event=>{
  event.preventDefault();
  booking();
});
function login(register=false,after=dashboard) {
  if(location.hostname.endsWith('.github.io'))return studyLab();
  if(!online) return view('Área do aluno',`<p>${localHelp}</p>`);
  view(register?'Criar conta':'Área do aluno',`<form>
    ${register?nameField:''}
    <label>E-mail<input name="email" type="email" autocomplete="email" maxlength="180" required></label>
    <label>Senha (mínimo 8 caracteres)<input type="password" autocomplete="${register?'new':'current'}-password" name="password" minlength="8" maxlength="128" required></label>
    ${register?'<label><input type="checkbox" required> Li e aceito os <button type="button" class="link" id="registration-terms">termos e a política de privacidade</button></label>':''}
    <button class="button" type="submit">${register?'Criar conta':'Entrar'}</button>
  </form>`);
  if(register)$('#registration-terms').onclick=()=>$('#information').showModal();
  form(async data=>{
    const result=await api(register?'register':'login',{...data,ref:localStorage.fmReferral});
    if(result.pending){
      view('Confira seu e-mail','<p>Enviamos um link válido por 30 minutos. Entre novamente para solicitar outro envio.</p>');
      addButton(content,'Voltar',()=>login(false,after));
      return;
    }
    student=result;
    syncPending().catch(()=>{});
    after();
  });
  addButton(content,register?'Já tenho conta':'Criar uma conta gratuita',()=>login(!register,after),'link');
  if(!register)addButton(content,'Esqueci minha senha',()=>passwordHelp(false),'link');
  if(services.google&&!register)addButton(content,'Continuar com Google',googleLogin,'link');
}
async function logout() {
  try {
    await api('logout');
    clearPrivate();
    student=null;
    club=null;
    learning=null;
    schoolData=null;
    office=null;
    content.replaceChildren();
    panel.close();
  } catch(error) {notice.textContent=error.message;}
}
const tasks=[
  'Apresente-se em inglês. Escreva seu nome, de onde você é e o que gosta de fazer.',
  'Você chegou ao hotel. Escreva um diálogo em inglês pedindo um quarto e perguntando o preço.',
  'Escreva um e-mail curto em inglês propondo uma nova data para uma reunião.'
];
function task(index) {
  if(!isPremium())return upgrade('Tarefas escritas');
  const key='task'+index;
  view(`Tarefa ${index+1}`,`<form><label>${tasks[index]}<textarea rows="6" minlength="5" maxlength="800" required name="answer"></textarea></label>
    <button type="submit" class="button">Salvar resposta</button></form>`);
  $('textarea').value=student.progress[key]||'';
  form(async data=>{
    const before=student.game?.xp||0;
    student=await api('progress',{key,value:data.answer});
    dashboard();
    if(student.game.xp>before) celebrate(panel);
    notice.textContent='Resposta salva para revisar na aula.';
  });
  addButton(content,'Voltar',dashboard,'link');
}
const symbols={
  calendar:'M3 6h18v15H3zM7 3v5m10-5v5M3 11h18m-12 5 2 2 4-4',
  chat:'M20 11a8 8 0 0 1-8 8H9l-6 3 1.5-6A8.5 8.5 0 1 1 20 11Z M8 10h8m-8 4h5',
  flight:'m3 11 7-1 7-7q4-2 3 2l-6 7 1 8-2 1-3-6-4 3-1 3-2-2-1-3 3-1 2-2-5-1Z',
  work:'M4 7h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V9q0-2 2-2Zm4 0V4q0-1 1-1h6q1 0 1 1v3M2 12q10 5 20 0m-10 1v3',
  level:'M4 20v-5m5 5V11m5 9V7m5 13V3',
  cards:'M8 6h12v15H8zM5 17 2 5l13-3',
  fire:'M12 22C2 22 1 13 7 7q0 4 2 4Q13 7 12 2c7 4 11 11 7 17q-2 3-7 3ZM9 20q-1-4 3-7 5 5 2 8',
  trophy:'M6 3h12v6a6 6 0 1 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v6m-5 0h10',
  cap:'m2 9 10-5 10 5-10 5Zm4 2v6q6 5 12 0v-6m4-2v7',
  task:'M8 5H4v17h16V5h-4M8 3h8v4H8zm0 11 3 3 5-6',
  folder:'M3 5h7l2 3h9v12H3zM3 11h18',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  exit:'M10 4H4v16h6m0-8h11m-5-5 5 5-5 5',
  check:'m5 12 4 4 10-10',
  right:'m9 6 6 6-6 6',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  star:'m12 2 3 7 7 .5-5.5 5 1.5 7L12 18l-6 3.5 1.5-7-5.5-5L9 9Z'
};
const icon=name=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${symbols[name]}"/></svg>`;
function dashboard() {
  if(!student) return login();
  const p=student.progress;
  const days=Object.keys(p).filter(key=>key.startsWith('day'));
  const points=[0,1,2].reduce((sum,i)=>sum+(p['lesson'+i]||0),0);
  const exercises=['Cotidiano','Viagens','Trabalho'].map((name,i)=>({
    name,icon:['chat','flight','work'][i],done:p['lesson'+i]===10,
    open:()=>{selectLesson(i);practice();}
  }));
  exercises.push(
    {name:'Teste de nível',icon:'level',done:'level20' in p||'level' in p,open:()=>location.assign('teste.html')},
    {name:'Present Perfect'+('perfect' in p?` · ${p.perfect}/5`:''),icon:'cap',done:'perfect' in p,open:()=>location.assign('aulas.html')},
    {name:'Flashcards',icon:'cards',done:!!p.cards,open:()=>cards()}
  );
  const writing=['Apresentação','No hotel','Reunião'].map((name,i)=>({
    name,done:!!p['task'+i],open:()=>task(i)
  }));
  const daily={name:'Desafio diário',icon:'fire',done:('day'+dateBR()) in p,open:()=>quiz(true)};
  const course=[...exercises,...writing];
  const game=student.game;
  const completed=course.filter(item=>item.done).length+game.completed;
  const total=course.length+game.total;
  const next=game.next<game.total?{name:game.nextTitle,open:async()=>{
    await openClub('path');
    if(studio.open&&club?.next<club?.total)activity(club.next);
  }}:course.find(item=>!item.done)||daily;
  const percent=Math.round(100*completed/total);
  const wins=days.reduce((n,d)=>n+p[d],0);
  const stats=[
    ['chat','Conversação',`${points}/30 pontos`],
    ['cap','Meu nível',placementSummary(p)],
    ['trophy','Desafios',`${wins} ${wins===1?'acerto':'acertos'} · ${days.length} ${days.length===1?'dia':'dias'}`]
  ];
  view('Meu progresso',`
    <div class="welcome">
      <div><h3 id="greeting"></h3>
        <p>${completed} de ${total} atividades concluídas</p>
        <button id="resume">${completed===0?'Começar':completed===total?'Praticar':'Continuar'}: ${next.name} ${icon('arrow')}</button>
      </div>
      ${penguin(game.dailyClaimed?'party':'happy')}
      <div class="completion">
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="44" pathLength="100" stroke-dasharray="${percent} 100" stroke-linecap="${percent?'round':'butt'}"/></svg>
        ${percent}%
      </div>
    </div>
    <button id="identity"><span>${avatars[game.avatar]}</span> Nível ${1+Math.floor(game.xp/100)} · ${game.xp} XP <strong>🔥 ${game.streak} ${game.streak===1?'dia':'dias'}</strong>${icon('right')}</button>
    <div class="xp-track"><progress aria-label="Progresso no nível atual" max="100" value="${game.xp%100}"></progress>
      <button id="see-awards">${icon('trophy')} Conquistas · ${100-game.xp%100} XP para subir de nível</button></div>
    <div class="access-summary"><strong>Plano ${esc(student.access.tier)}</strong>
      <p id="allowance">${accessText()}</p><button id="access-plan">${isPremium()?'Minha matrícula':'Conhecer o Premium'} →</button></div>
    <div id="quick-links"></div>
    <div class="pulse-grid">
      <section><small>Últimos sete dias · XP</small>${chart(game)}</section>
      <section>${missionView(game)}<button class="link" id="edit-goals">Metas e recompensas →</button></section>
    </div>
    <button id="next-class">${icon('calendar')} Próxima aula · ${game.nextClass?dateTime(game.nextClass):'Ver agenda e tarefas'} ${icon('right')}</button>
    <div class="metrics">${stats.map(([symbol,label,value])=>`
      <div><span class="badge">${icon(symbol)}</span><div>${label}<strong>${value}</strong></div></div>`).join('')}
    </div>
    <h3>Praticar inglês</h3>
    <div id="training"></div>
    <div class="resources">
      <div id="tasks"><h3>${icon('task')} Minhas tarefas <span>${writing.filter(t=>t.done).length}/${writing.length}</span></h3></div>
      <div><h3>${icon('folder')} Materiais</h3>
        <a download href="guia.txt">Guia de frases <span>TXT</span>${icon('download')}</a>
        <a download href="exercicios.txt">Exercícios e gabarito <span>TXT</span>${icon('download')}</a>
      </div>
    </div>
    <div class="account-actions">
      <button id="share">${icon('star')} Enviar depoimento</button>
      <button id="signout">${icon('exit')} Sair da conta</button>
    </div>`);
  panel.classList.add('student-home');
  if(Number.isInteger(learning?.equipped))$('.welcome').classList.add('skin-'+learning.equipped);
  panel.querySelector('.back-home')?.remove();
  $('#greeting').textContent='Olá, '+student.name+'!';
  $('#resume').onclick=next.open;
  $('#access-plan').onclick=()=>openClub('plan');
  $('#edit-goals').onclick=()=>openClub('stats');
  $('#next-class').onclick=()=>openClub('work');
  $('#see-awards').onclick=$('#identity').onclick=()=>openClub('stats');
  for(const [key,label] of Object.entries(clubTabs)) addButton($('#quick-links'),!isPremium()&&premiumTabs.includes(key)?premiumLabel(label):label,()=>openClub(key),'');
  decorateMenu($('#quick-links'),clubTabs);
  drawNotices($('#identity'));
  for(const item of [...exercises,daily,...writing]){
    const button=addButton(item.icon?$('#training'):$('#tasks'),'',item.open,item.done?'done':'');
    const badge=item.icon?`<span class="badge">${icon(item.icon)}</span>`:'';
    button.innerHTML=badge+item.name+icon(item.done?'check':'right');
    button.setAttribute('aria-label',item.name+(item.done?' — concluído':''));
  }
  $('#share').onclick=review;
  $('#signout').onclick=logout;
  addButton($('.account-actions'),'Dispositivos e segurança',securityView,'link');
  addButton($('.account-actions'),'Indicar um amigo',referralView,'link');
}
document.querySelectorAll('.account').forEach(button=>button.onclick=async()=>{await ready;dashboard();});
function review() {
  if(!student) return login(false,review);
  view('Seu depoimento',`<form>
    <label>Como foi estudar com o Luis?<textarea rows="5" name="text" minlength="10" maxlength="500" required></textarea></label>
    <label><input type="checkbox" name="consent" required> Autorizo a publicação do meu nome e deste texto no site.</label>
    <p>O envio substitui seu depoimento anterior e passa pela aprovação do professor.</p>
    <button type="submit" class="button">Enviar para aprovação</button></form>`);
  form(async data=>{
    await api('review',data);
    view('Obrigado!','<p>Seu depoimento foi enviado para avaliação.</p>');
    $('#reviews').replaceChildren();
    renderReviews((await api('start')).reviews);
  });
}
$('#review').onclick=async()=>{await ready;review();};
function teacherPanel(data) {
  student=null;
  clearPrivate();
  const dayLabel=new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long',timeZone:'America/Sao_Paulo'}).format(new Date());
  const todayCount=data.scheduled.length+data.requests.filter(r=>r.confirmed&&r.slot.slice(0,10)===dateBR()).length;
  view('Painel do professor',`<div id="quick-links-teacher"></div>
    <div class="faculty">
      <div><span class="headshot"><img src="Image/1.jpg" alt=""></span><div><small>${dayLabel}</small><h3>Olá, Luis!</h3></div></div>
      <button id="day-view">Ver calendário ${icon('arrow')}</button>
    </div>
    <div class="metrics" id="overview"></div>
    <div class="pulse-grid finance-summary"><section><small>Recebido no mês</small><h3>${currency(data.month)}</h3>
      <small>Recebido no ano · ${currency(data.year)}</small></section>
      <section><small>${data.pending.n} mensalidades em aberto</small><h3>${currency(data.pending.sum)}</h3>
      <button class="link" id="billing-link">Ver cobranças →</button></section></div>
    <div id="teacher-alerts"></div>
    <h3>Aulas experimentais <span>${data.requests.filter(r=>!r.confirmed).length} a confirmar</span></h3>
    <button class="link" id="open-slots">Publicar horários disponíveis</button>
    <div id="requests"></div><h3>Depoimentos</h3><div id="pending"></div>
    <div class="account-actions" id="faculty-actions"></div>`);
  panel.classList.add('teacher-home');
  $('#billing-link').onclick=()=>openStaff('finance');
  insights(data);
  $('#open-slots').onclick=$('#day-view').onclick=()=>{selectedDay=dateBR();openStaff('calendar');};
  const requestsHost=$('#requests');
  watchAgenda(panel,requestsHost,async()=>{
    try{
      const latest=await api('agenda');
      if(!requestsHost.isConnected||!panel.open||studio.open)return;
      if(JSON.stringify(latest.requests)!==JSON.stringify(data.requests)){
        const scroll=panel.scrollTop;
        teacherPanel({...data,requests:latest.requests});
        panel.scrollTop=scroll;
        notice.textContent='Agenda atualizada.';
      }
    }catch{if(requestsHost.isConnected)notice.textContent='Agenda sem conexão. Use Atualizar painel.';}
  });
  const metrics=[['calendar','Aulas para hoje',todayCount,'calendar'],['cap','Matrículas ativas',data.enrolled,'roster'],['task','Tarefas para corrigir',data.awaiting,'assignments']];
  for(const [glyph,title,value,page] of metrics){
    const tile=addButton($('#overview'),'',()=>{
      if(page==='calendar')selectedDay=dateBR();
      openStaff(page);
    },'');
    tile.innerHTML=`<span class="badge">${icon(glyph)}</span><span>${title}<strong>${value}</strong></span>`;
  }
  for(const [key,label] of Object.entries(staffTabs))addButton($('#quick-links-teacher'),label,()=>openStaff(key),'');
  decorateMenu($('#quick-links-teacher'),staffTabs);
  drawNotices($('#teacher-alerts'));
  function entry(list,person,detail,id,status,ok) {
    const row=document.createElement('article');
    row.innerHTML=`<div><strong>${esc(person)}</strong><p>${esc(detail)}</p></div><span class="status ${ok?'approved':''}">${status}</span>`;
    list.append(row);
    return (label,command)=>addButton(row,label,async()=>{
      if(['cancel','remove'].includes(command) && !confirm('Excluir este registro?')) return;
      try {
        teacherPanel(await api('moderate',{command,id}));
        $('#reviews').replaceChildren();
        renderReviews((await api('start')).reviews);
      } catch(error) {notice.textContent=error.message;}
    },['cancel','remove'].includes(command)?'link remove':'link');
  }
  if(!data.requests.length) $('#requests').textContent='Os pedidos de aula experimental aparecerão aqui.';
  for(const row of data.requests.slice().sort((a,b)=>a.confirmed-b.confirmed)) {
    const [day,time]=row.slot.split('T');
    const action=entry($('#requests'),row.name,`${formatDate(day)} às ${time} · ${row.minutes} min · ${row.phone}`,row.id,row.confirmed?'Confirmada':'Pendente',row.confirmed);
    const link=document.createElement('a');
    link.className='link';
    link.textContent='WhatsApp';
    link.target='_blank';
    link.rel='noopener';
    link.href=`https://wa.me/${row.phone.length<=11?'55':''}${row.phone}?text=`+encodeURIComponent(`Olá, ${row.name}! Aqui é o Luis da Fluent Minds. Sobre a aula de ${formatDate(day)} às ${time}: `);
    $('#requests').lastChild.append(link);
    if(!row.confirmed) action('Confirmar','confirm');
    action('Excluir','cancel');
  }
  if(!data.reviews.length) $('#pending').textContent='Nenhum depoimento recebido.';
  for(const row of data.reviews) {
    const action=entry($('#pending'),row.name,row.text,row.id,row.approved?'Publicado':'Em análise',row.approved);
    if(!row.approved) action('Publicar','approve');
    action('Excluir','remove');
  }
  addButton($('#faculty-actions'),'Atualizar painel',async()=>{
    try {teacherPanel(await api('admin'));} catch(error) {notice.textContent=error.message;}
  },'link');
  addButton($('#faculty-actions'),'Sair da conta',logout,'link');
  addButton($('#faculty-actions'),'Segurança e histórico',securityView,'link');
}
