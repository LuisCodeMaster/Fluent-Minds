const terms=vocabularyUnits.flatMap(unit=>unit[3]);
$('#offline-study').onclick=()=>offlineStudy();
function offlineStudy(level=0,position=0,hits=0){
  const [name,title,,words]=vocabularyUnits[level];
  const [word,translation,sentence]=words[position];
  screen('Treino de vocabulário',{},'',null);
  workspace.innerHTML=`<div class="box"><small>Prática livre · sem XP</small>
    <label>Nível<select id="free-level">${vocabularyUnits.map(([n],i)=>`<option value="${i}" ${level===i?'selected':''}>${n}</option>`).join('')}</select></label>
    <h3>${name} · ${title}</h3><p>${position+1}/${words.length} · ${hits} acertos</p>
    <blockquote lang="en">${sentence.replace(new RegExp('\\b'+word+'\\b','i'),'_____')}</blockquote>
    <form><label>Complete em inglês: ${translation}<input name="answer" required autocomplete="off"></label>
    <button class="action" type="submit">Conferir</button></form><div id="free-result" role="status"></div>
    <p>${hasFullAccess()?'Para estudar sem conexão, baixe uma microaula com a voz escolhida. O acesso offline dura 24 horas.':'Use a internet para validar sua cota diária. O Premium inclui módulos offline.'}</p></div>`;
  $('#free-level').onchange=e=>offlineStudy(+e.target.value);
  const result=$('#free-result');
  act(workspace,hasFullAccess()?'Microaulas e provas offline':'Explorar microaulas',()=>studyLab(level),'minor');
  const form=$('#workspace form');
  bindForm(form,async({answer})=>{
    if(!await useExercise()||!form.isConnected)return;
    const correct=answer.trim().toLowerCase()===word.toLowerCase();
    const score=hits+Number(correct),end=position===words.length-1;
    form.remove();
    result.innerHTML=`${penguin(correct?'party':'think')}<h3>${correct?'Muito bem!':'Resposta: '+word}</h3>
      <p lang="en">${sentence}</p>${end?`<strong>Resultado: ${score}/${words.length}</strong>`:''}`;
    act(result,'Ouvir frase',b=>speak(sentence,b),'minor');
    act(result,end?'Recomeçar':'Próxima',()=>offlineStudy(level,end?0:position+1,end?0:score));
  });
}
const modes=['Tradução para português','Tradução para inglês','Ditado','Complete a frase'];
let unitIndex=0;
function unitSelector(callback){
  const bar=document.createElement('div');
  bar.className='unit-selector';
  vocabularyUnits.forEach(([level],i)=>{
    const button=act(bar,level,()=>{unitIndex=i;callback();},i===unitIndex?'action':'minor');
    button.setAttribute('aria-pressed',i===unitIndex);
  });
  workspace.prepend(bar);
}
function library(){
  const [level,title,tip,words]=vocabularyUnits[unitIndex];
  workspace.innerHTML=`<div class="box"><small>Videoaula · ${level}</small><h3>${title}</h3>
    ${isPremium()?'<video controls preload="metadata" playsinline></video>':''}
    <p>${tip}</p>${level==='A1'?'<a class="action" href="media/A1.pdf" download>Baixar apostila PDF</a>':''}</div>
    <div class="box"><h3>Dicionário interativo</h3><p>Pesquise nos quatro níveis ou revise os termos da aula.</p><input type="search" id="dictionary" aria-label="Procurar palavra" placeholder="Em inglês ou português"><div id="terms"></div></div>`;
  unitSelector(library);
  const lesson=$('#workspace .box');
  if(isPremium())attachVideo(lesson.querySelector('video'),level+'.mp4').catch(e=>message.textContent=e.message);
  else act(lesson,'Assistir à microaula Free',()=>microLesson(unitIndex*10));
  if(level!=='A1')act(lesson,(isPremium()?'':'🔒 ')+'Baixar apostila PDF',()=>downloadBook(level));
  act($('#workspace .box'),'Microaulas e simulados',()=>studyLab(unitIndex),'minor');
  act($('#workspace .box'),'Dicionário ampliado',()=>wordLab(),'minor');
  const render=()=>{
    const search=$('#dictionary').value.toLowerCase().trim();
    $('#terms').replaceChildren();
    for(const [word,meaning,example] of search?terms.filter(row=>row.join(' ').toLowerCase().includes(search)):words){
      const entry=document.createElement('div');
      entry.className='line';
      entry.innerHTML=`<div><strong>${word}</strong> · ${meaning}<p lang="en">${example}</p></div>`;
      act(entry,'Ouvir termo',b=>speak(word,b),'minor');
      act(entry,'Ouvir frase',b=>speak(example,b),'minor');
      $('#terms').append(entry);
    }
    if(!$('#terms').children.length)$('#terms').textContent='Nenhum termo encontrado.';
  };
  $('#dictionary').oninput=render;
  render();
}
function drills(){
  const [level,title]=vocabularyUnits[unitIndex];
  const due=learning.practice.filter(p=>p.due<=dateBR()).map(p=>p.num);
  const exam=learning.exams.find(e=>e.unit===unitIndex);
  workspace.innerHTML=`<div class="feature"><small>192 exercícios · 4 módulos</small>
    <h3>${level} · ${title}</h3><p>Acertou? A palavra volta em 1, 3, 7, 14 ou 30 dias. Erros entram na revisão de hoje.</p></div>
    <div class="units"></div><div class="box" id="exam"><h3>Prova de vocabulário · ${level}</h3>
    <p>12 questões · Meta: 9 acertos. ${exam?'Melhor nota: '+exam.score+'/12.':''}</p></div>`;
  unitSelector(drills);
  act($('#workspace .feature'),'Desafio de vocabulário · 1.200 questões',()=>wordLab(true),'minor');
  act($('#workspace .feature'),'Provas e simulados',()=>studyLab(unitIndex),'minor');
  if(due.length)act($('.feature'),`Revisar hoje (${due.length})`,()=>exerciseSet(due));
  modes.forEach((name,i)=>{
    const numbers=Array.from({length:12},(_,j)=>unitIndex*48+j*4+i);
    const box=document.createElement('div');
    box.className='box';
    const done=numbers.filter(n=>learning.practice.some(p=>p.num===n&&p.hits)).length;
    box.innerHTML=`<small>${done} de 12</small><h3>${name}</h3><progress value="${done}" max="12"></progress>`;
    act(box,done?'Continuar':'Começar',()=>exerciseSet(numbers.sort((a,b)=>Number(learning.practice.some(p=>p.num===a&&p.hits))-Number(learning.practice.some(p=>p.num===b&&p.hits)))));
    $('.units').append(box);
  });
  act($('#exam'),isPremium()?'Fazer prova':'🔒 Prova Premium',examPage);
}
async function syncStudy(){
  [learning,club]=await Promise.all([campusApi('record'),academyApi('home')]);
  updateClub(club);
}
function exerciseSet(numbers,index=0){
  const num=numbers[index],mode=num%4;
  const [word,meaning,sample]=terms[Math.floor(num/4)];
  const prompt=[word,meaning,'Ouça a palavra e escreva em inglês.',sample.replace(new RegExp('\\b'+word+'\\b','i'),'_____')][mode];
  screen(modes[mode],{drills:'← Exercícios'},'',clubPage);
  workspace.innerHTML=`<div class="box"><small>${index+1} de ${numbers.length}</small><h3>${prompt}</h3>
    <div id="hear"></div><form><label>${mode===0?'Em português':'Em inglês'}<input name="answer" required maxlength="200" autocomplete="off"></label><button class="action" type="submit">Verificar</button></form><div id="result"></div></div>`;
  if(mode===2){
    fmVoice.settings($('#hear'));
    act($('#hear'),'▶ Ouvir palavra',b=>speak(word,b),'minor');
  }
  bindForm($('#workspace form'),async data=>{
    const answer=await campusApi('drill',{num,...data});
    setAccess(answer.access);
    const target=$('#result');
    if(!target)return;
    $('#workspace form').remove();
    const previous=learning.practice.find(p=>p.num===num);
    const record={num,due:answer.due,hits:answer.correct?(previous?.hits||0)+1:0};
    learning.practice=learning.practice.filter(p=>p.num!==num).concat(record);
    target.innerHTML=`<h3>${answer.correct?'Correto!':'Confira a resposta e pratique de novo.'}</h3><p><strong>${word}</strong> · ${meaning}</p><p>${sample}</p><p>Revisão: ${formatDate(answer.due)}</p>`;
    act(target,'Ouvir exemplo',b=>speak(sample,b),'minor');
    if(!answer.correct)act(target,'Repetir',()=>exerciseSet(numbers,index),'minor');
    if(index+1<numbers.length)act(target,'Próxima',()=>exerciseSet(numbers,index+1));
    else act(target,'Concluir',async()=>{await syncStudy();clubPage('drills');celebrate(studio);});
  });
}
function examPage(){
  if(!isPremium())return upgrade('Provas');
  const unit=unitIndex;
  const [level,,,words]=vocabularyUnits[unit];
  screen('Prova · '+level,{drills:'← Exercícios'},'',clubPage);
  workspace.innerHTML=`<form class="box"><p>Escreva o termo correspondente em inglês.</p>${words.map(([,pt],i)=>`<label>${i+1}. ${pt}<input autocomplete="off" name="q${i}" required maxlength="200"></label>`).join('')}<button type="submit" class="action">Entregar prova</button></form>`;
  bindForm($('#workspace form'),async data=>{
    const result=await campusApi('exam',{unit,answers:Object.values(data)});
    await syncStudy();
    screen('Resultado · '+level,{drills:'← Exercícios'},'',clubPage);
    workspace.innerHTML=`<div class="feature"><h3>${result.score}/12 · ${result.score>=9?'Meta atingida!':'Continue praticando'}</h3></div>`+
      result.wrong.map(i=>`<div class="box"><strong>${words[i][1]} → ${words[i][0]}</strong><p>Sua resposta: ${esc(data['q'+i])}</p><p>${words[i][2]}</p></div>`).join('');
    if(result.wrong.length)act(workspace,'Treinar os erros',()=>exerciseSet(result.wrong.map(i=>unit*48+4*i+1)));
    if(result.score>=9)celebrate(studio);
  });
}
const rewards=['🌊 Oceano','🌌 Galáxia','🌿 Floresta','🌅 Pôr do sol'];
function shop(){
  workspace.innerHTML=`<div class="feature"><small>Seu saldo</small><h3>${learning.balance} XP disponíveis</h3><p>Personalize o cartão do seu painel. Seu nível e sua pontuação no ranking ficam preservados.</p></div><div class="units"></div>`;
  rewards.forEach((title,i)=>{
    const box=document.createElement('div');
    box.className=`box skin skin-${i}`;
    box.innerHTML=`<h3>${title}</h3>`;
    const owned=learning.owned.includes(i);
    const button=act(box,learning.equipped===i?'Em uso':owned?'Aplicar':`${learning.prices[i]} XP · Comprar`,async()=>{
      if(!owned&&!confirm(`Trocar ${learning.prices[i]} XP pelo tema ${title}?`))return;
      learning=await campusApi('shop',{item:i});
      shop();
    },'minor');
    button.disabled=learning.equipped===i;
    $('.units').append(box);
  });
}
function reportMarkup(record){
  const attendance=record.classes.filter(c=>c.attendance!=='Agendada');
  return `<div class="feature"><small>${esc(record.groups.join(' · ')||'Aulas individuais')}</small>
    <h3>Nota do professor: ${record.report?record.report.grade+'/100':'pendente'}</h3>
    <p>${esc(record.report?.note)}</p><p>Presenças: ${attendance.filter(c=>c.attendance==='Presente').length}/${attendance.length}</p></div>
    <div class="box"><h3>Provas por módulo</h3>${vocabularyUnits.map(([level,title],i)=>{
      const exam=record.exams.find(e=>e.unit===i);
      return `<div class="line">${level} · ${title}<strong>${exam?exam.score+'/12':'Pendente'}</strong></div>`;
    }).join('')}</div><div class="box"><h3>Histórico de aulas</h3>${attendance.map(c=>`<div class="line">${dateTime(c.slot)} · ${c.attendance}</div>`).join('')||'Nenhuma presença registrada.'}</div>`;
}
function report(){
  workspace.innerHTML=reportMarkup(learning);
  if(learning.certificate||club.steps.length===club.activities.length)act(workspace,'Certificado da trilha',certificate);
}
let engine,loadingEngine;
async function useAI(label){
  if(engine)return engine;
  if(!navigator.gpu)throw new Error('WebGPU indisponível. Use Chrome ou Edge com aceleração gráfica.');
  if(!loadingEngine){
    loadingEngine=(async()=>{
      const adapter=await navigator.gpu.requestAdapter();
      if(!adapter)throw new Error('Não foi possível usar a GPU. Verifique a aceleração gráfica.');
      await api('material',{file:'tutor'});
      const {CreateMLCEngine}=await import('./web-llm.js');
      const precision=adapter.features.has('shader-f16')?'q4f16':'q4f32';
      return CreateMLCEngine(`Qwen2.5-1.5B-Instruct-${precision}_1-MLC`,{
        initProgressCallback:progress=>{label.textContent=progress.text;}
      });
    })();
  }
  try{engine=await loadingEngine;return engine;}
  finally{loadingEngine=null;}
}
function tutor(){
  const next=club.activities[club.next]||club.activities.at(-1);
  const due=learning.practice.filter(p=>p.due<=dateBR()).length;
  workspace.innerHTML=`<div class="feature">${penguin('study')}
    <small>Seu plano de hoje</small><h3>${next.level} · ${next.title}</h3>
    <p>5 min: ${due?'revise '+due+' termos pendentes':'ouça a videoaula do módulo'}. 10 min: ${club.review.length?'refaça '+club.review.length+' lições com erros':'pratique '+typesOfPractice[next.type].toLowerCase()}. 5 min: grave sua resposta em uma conversa.</p></div>
    <div class="box"><h3>Oliver, seu pinguim tutor</h3><p>O tutor de IA está incluído no Premium. O primeiro uso baixa cerca de 1,2 GB neste navegador. É preciso ter WebGPU e memória disponível. As respostas podem conter erros.</p><div id="model"></div><p role="status" id="loading-model"></p></div>`;
  const host=$('#model');
  const focus=club.review[0]??Math.min(club.next,club.activities.length-1);
  const unit=Math.floor(focus/3);
  const plan=$('#workspace .feature');
  if(due)act(plan,'Revisar palavras',()=>exerciseSet(learning.practice.filter(p=>p.due<=dateBR()).map(p=>p.num)),'minor');
  else act(plan,'Ouvir microaula',()=>microLesson(unit),'minor');
  act(plan,`${typesOfPractice[focus%3]} · ${club.activities[focus].title}`,()=>activity(focus));
  act(plan,'Praticar a conversa',()=>voicePage(unit+3),'minor');
  const history=[];
  function show(){
    host.innerHTML=`<form><label>Atividade<select name="mode"><option>Conversa livre em inglês</option><option>Corrigir redação</option><option>Explicar um erro</option><option>Montar plano semanal</option><option>Dicas de pronúncia</option></select></label>
      <div class="thread" role="log"></div><label>Sua mensagem<textarea name="question" maxlength="1400" rows="4" required></textarea></label>
      <button type="submit" class="action">Enviar ao Oliver</button></form>`;
    const log=host.querySelector('.thread');
    const form=host.querySelector('form');
    tutorVoice(form);
    form.elements.mode.onchange=()=>{history.length=0;log.replaceChildren();};
    bindForm(form,async({question,mode})=>{
      await api('material',{file:'tutor'});
      const prompt=`You are Oliver, the FluentMinds penguin mascot and a friendly English tutor for a Brazilian learner. Mode: ${mode}. For conversation, answer in English and ask a follow-up question. Otherwise respond in Brazilian Portuguese with examples in English. In corrections give an improved version and explain mistakes. For pronunciation give stress and sound tips from written words, never claim to hear audio. Learning context: ${next.level}, ${next.title}, ${due} words due, ${club.review.length} errors. Stay within A1 through B2 and adapt examples to the learner. Keep responses brief.`;
      const ask=document.createElement('div'),reply=document.createElement('div');
      ask.className='mine';ask.textContent=question;reply.textContent='Pensando…';log.append(ask,reply);
      log.scrollTop=log.scrollHeight;
      form.elements.question.value='';
      history.push({role:'user',content:question});
      const result=await engine.chat.completions.create({messages:[{role:'system',content:prompt},...history.slice(-5)],max_tokens:420,temperature:0.45});
      const answer=result.choices[0].message;
      history.push({role:'assistant',content:answer.content});
      reply.textContent=answer.content;
      if(mode.startsWith('Conversa')){
        const listen=act(reply,'Ouvir',b=>speak(answer.content,b),'minor');
        if(form.isConnected&&form.elements.autoVoice?.checked)speak(answer.content,listen);
      }
      log.scrollTop=log.scrollHeight;
    });
  }
  if(engine)show();
  else act(host,'Baixar e ativar IA neste navegador',async()=>{
    const status=$('#loading-model');
    status.textContent='Preparando…';
    try{await useAI(status);status.textContent='IA pronta.';show();}
    catch(e){status.textContent='Não foi possível iniciar. '+e.message;}
  });
}
