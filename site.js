const contact = `https://wa.me/${PERFIL.whatsappNumero}?text=`;
document.querySelector('#bio').textContent=PERFIL.historia;
document.querySelector('#formation').textContent=[PERFIL.formacaoCurta,PERFIL.anoFormacao].filter(Boolean).join(' · ');
for(const photo of document.querySelectorAll('.portrait img,.headshot img'))photo.src=PERFIL.foto;
document.querySelector('footer .prices').textContent='WhatsApp · '+PERFIL.whatsappExibicao;
for(const link of document.querySelectorAll('a[href^="https://wa.me/"]')){
  link.href=contact+encodeURIComponent(new URL(link.href).searchParams.get('text')||'');
}
document.querySelectorAll('.prices').forEach(link => {
  const message = 'Olá, Luis! Gostaria de conhecer os planos e horários das aulas de inglês.';
  link.href = contact + encodeURIComponent(message);
  link.target = '_blank';
  link.rel = 'noopener';
});

const menu = document.querySelector('nav');
const toggle = document.querySelector('.mobile');
function openMenu(open) {
  menu.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', open);
  toggle.setAttribute('aria-label',open?'Fechar menu':'Abrir menu');
}
toggle.onclick = () => openMenu(!menu.classList.contains('open'));
document.addEventListener('click', event => {
  if (!toggle.contains(event.target)) openMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.classList.contains('open')) {openMenu(false);toggle.focus();}
});
document.addEventListener('focusin',event=>{
  if(!menu.contains(event.target)&&!toggle.contains(event.target))openMenu(false);
});
const navigation=[...menu.children].map(link=>({link,section:document.querySelector(link.hash)}));
let highlightQueued=false;
function highlight() {
  highlightQueued=false;
  const current=navigation.filter(item=>item.section.getBoundingClientRect().top<=window.innerHeight*.3).at(-1);
  for (const {link} of navigation) {
    link.classList.toggle('active', link===current?.link);
    if(link===current?.link)link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('scroll',()=>{
  if(!highlightQueued){highlightQueued=true;requestAnimationFrame(highlight);}
},{passive:true});
window.addEventListener('resize',highlight);
highlight();

const greetingAudio=new Audio('media/hello.mp3');
const hearGreeting=document.querySelector('#hear-hero');
hearGreeting.onclick=async()=>{
  if(!greetingAudio.paused){greetingAudio.pause();return;}
  greetingAudio.currentTime=0;
  try{await greetingAudio.play();}
  catch{speak('Nice to meet you!',document.querySelector('#meaning'));}
};
const setSpeaking=on=>{
  hearGreeting.classList.toggle('speaking',on);
  hearGreeting.setAttribute('aria-pressed',on);
};
greetingAudio.onplaying=()=>setSpeaking(true);
greetingAudio.onpause=()=>setSpeaking(false);
greetingAudio.onended=()=>setSpeaking(false);
document.querySelector('#year').textContent=new Date().getFullYear();
for(const item of document.querySelectorAll('#duvidas details'))item.name='faq';

const lessons = [
  {
    question: 'What do you do in your free time?',
    intro: 'Converse sobre seus interesses e descubra o que você tem em comum com outras pessoas.',
    answers: ['I live in Brazil.', 'I like to read.', 'It’s three o’clock.'],
    correct: 1,
    tip: 'A pergunta é sobre o que você faz no tempo livre.',
    explanation: '“I like to read” significa “Gosto de ler”. Experimente trocar “read” por outra atividade.'
  },
  {
    question: 'May I see your boarding pass?',
    intro: 'Apresente seu cartão de embarque, diga o destino e escolha um assento.',
    answers: ['Of course. Here it is.', 'A window seat, please.', 'I’m staying for a week.'],
    correct: 0,
    tip: 'O atendente pediu para ver seu cartão de embarque.',
    explanation: '“Of course. Here it is” significa “Claro. Aqui está”. Você também pode usar essa frase ao apresentar seu passaporte.'
  },
  {
    question: 'Can we move the meeting to Friday?',
    intro: 'Remarque uma reunião, sugira outro horário e combine o envio do link.',
    answers: ['It’s in room five.', 'I work in sales.', 'Sure, Friday works for me.'],
    correct: 2,
    tip: 'Seu colega quer saber se pode mudar a reunião para sexta-feira.',
    explanation: '“Friday works for me” significa “Sexta funciona para mim”. Use a mesma estrutura para confirmar um horário.'
  }
];
let current;
const choices = document.querySelectorAll('.choices button');
function selectLesson(index) {
  current = lessons[index];
  choices.forEach((button, i) => button.setAttribute('aria-pressed', i === index));
  document.querySelector('.example h3').textContent = current.question;
  document.querySelector('.example p').textContent = current.intro;
}
choices.forEach((button, index) => button.onclick = () => selectLesson(index));
selectLesson(0);

const followUps=[
  [
    ['What kind of books do you like?', ['At the library.', 'Every evening.', 'I love mysteries.'],2,'“What kind” pede o tipo de livro.','“I love mysteries” significa “Adoro livros de mistério”.'],
    ['How often do you read?', ['Almost every night.', 'My favorite book.', 'At home.'],0,'“How often” pergunta a frequência.','“Almost every night” significa “Quase todas as noites”.']
  ],[
    ['Where are you flying today?', ['At six.', 'To London.', 'With my sister.'],1,'“Where” pergunta o destino.','Para indicar o destino, use “to” antes da cidade.'],
    ['Would you prefer a window or an aisle seat?', ['Two bags.', 'Gate twelve.', 'A window seat, please.'],2,'Escolha entre janela e corredor.','“A window seat, please” é uma forma educada de pedir um assento na janela.']
  ],[
    ['What time would be best for you?', ['How about ten?', 'At the office.', 'My manager.'],0,'Sugira um horário.','“How about ten?” significa “Que tal às dez?”.'],
    ['Could you send me the meeting link?', ['It starts at ten.', 'Sure, I’ll email it now.', 'In the conference room.'],1,'Responda ao pedido de envio.','Use “I’ll” para uma decisão tomada na hora: “Vou enviar por e-mail agora”.']
  ]
];
const modal = document.querySelector('#lesson');
const answers = document.querySelector('#answers');
const feedback = modal.querySelector('p');
function practice() {
  const exercise = lessons.indexOf(current);
  const turns=[[current.question,current.answers,current.correct,current.tip,current.explanation],...followUps[exercise]];
  const title=modal.querySelector('h2'),prompt=modal.querySelector('h3');
  const listenButton=modal.querySelector('.listen'),actions=modal.querySelector('#lesson-actions');
  const progress=modal.querySelector('progress'),book=modal.querySelector('.book');
  let firstTry=0;
  function step(index){
    window.speechSynthesis?.cancel();
    const [question,options,right,tip,explanation]=turns[index];
    title.textContent=`${choices[exercise].textContent} · ${index+1} de ${turns.length}`;
    progress.value=index;
    prompt.textContent=question;
    book.hidden=true;
    listenButton.textContent='Ouvir a pergunta';
    listenButton.onclick=()=>speak(question,listenButton);
    feedback.textContent='Escolha a resposta que dá continuidade à conversa.';
    answers.replaceChildren();
    actions.replaceChildren();
    let retry=false;
    let counted=false;
    options.forEach((option,i)=>{
      const button=addButton(answers,option,async()=>{
        if(!counted){
          for(const b of answers.children)b.disabled=true;
          if(!await useExercise()||!button.isConnected)return;
          counted=true;
          for(const b of answers.children)b.disabled=false;
        }
        button.disabled=true;
        if(i!==right){
          retry=true;
          button.className='wrong';
          feedback.textContent=`${tip} Tente de novo.`;
          return;
        }
        if(!retry) firstTry++;
        for(const item of answers.children)item.disabled=true;
        button.className='right';
        progress.value=index+1;
        feedback.textContent=`Muito bem! ${explanation}`;
        listenButton.textContent='Ouvir a resposta';
        listenButton.onclick=()=>speak(option,listenButton);
        if(index+1<turns.length){
          addButton(actions,'Continuar conversa',()=>step(index+1)).focus();
        }else{
          title.textContent='Aula concluída!';
          const result=document.createElement('p');
          result.textContent=`Você acertou ${firstTry} de ${turns.length} de primeira. ${firstTry===3?'Experimente outro tema.':'Ouça as frases e repita a conversa em voz alta.'}`;
          actions.append(result);
          addButton(actions,'Repetir aula',practice,'link');
          addButton(actions,'Próximo tema',()=>{selectLesson((exercise+1)%lessons.length);practice();},'link');
          book.hidden=false;
          saveProgress('lesson'+exercise,10);
          title.focus();
        }
      },'');
      button.lang='en';
    });
    if(!modal.open)modal.showModal();
    title.focus();
    modal.scrollTop=0;
  }
  step(0);
}
document.querySelector('.example .demo').onclick = practice;
modal.querySelector('.close').onclick = () => modal.close();
