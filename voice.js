const scenes=[
  {name:'Restaurante',turns:[
    ['Welcome! Do you have a reservation?','Yes, a table for two under Silva.'],
    ['What would you like to drink?','Could we have some water, please?'],
    ['Would you like anything else?','Just the bill, please.']
  ]},
  {name:'Aeroporto',turns:[
    ['Where are you flying today?','I am flying to New York.'],
    ['Are you checking any bags?','Yes, just this suitcase.'],
    ['Do you prefer a window or an aisle seat?','A window seat, please.']
  ]},
  {name:'Entrevista',turns:[
    ['Could you tell me about yourself?','I work in sales and enjoy helping people.'],
    ['What is one of your strengths?','I stay calm under pressure.'],
    ['When could you start?','I could start next Monday.']
  ]}
];
let sceneIndex=0;
function previewScene(index){
  sceneIndex=index;
  const phrase=scenes[index].turns[0][0];
  $('.preview h3').textContent=phrase;
  $('.preview .listen').onclick=e=>speak(phrase,e.currentTarget);
  [...$('#scenes').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
}
scenes.forEach((s,i)=>addButton($('#scenes'),s.name,()=>previewScene(i),''));
previewScene(0);
scenes.push(...fmCourse.catalog.map(({level,title,dialogs})=>({name:`${level} · ${title}`,turns:dialogs})));
$('#try-voice').onclick=async()=>{
  await ready;
  if(student) {
    return openClub('voice');
  }
  voicePage(sceneIndex);
};
function compareWords(expected,spoken){
  const words=text=>text.toLowerCase().replace(/[^a-z0-9' ]/g,'').split(/\s+/).filter(Boolean);
  const a=words(expected),b=words(spoken);
  const match=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
    match[i][j]=a[i-1]===b[j-1]?1+match[i-1][j-1]:Math.max(match[i-1][j],match[i][j-1]);
  }
  let i=a.length,j=b.length;
  const result=[];
  while(i>0){
    if(j && a[i-1]===b[j-1]){result.unshift(esc(a[--i]));j--;}
    else if(j && match[i][j-1]>match[i-1][j]) j--;
    else result.unshift(`<mark>${esc(a[--i])}</mark>`);
  }
  const missed=result.flatMap((w,i)=>w.includes('<mark>')?[a[i]]:[]);
  const sounds=[[/th/,'Para “th”, toque levemente os dentes com a ponta da língua e solte o ar.'],
    [/w/,'Arredonde os lábios no som inicial de “w”.'],[/r/,'Evite encostar a ponta da língua no céu da boca no “r” americano.'],
    [/ing$/,'Em “-ing”, termine no som nasal, sem acrescentar uma vogal.'],[/[tdks]$/,'Tente terminar na consoante, sem acrescentar “i” no final.']];
  const tips=missed.map(word=>`<p><strong>${esc(word)}</strong> · ${sounds.find(([re])=>re.test(word))?.[1]||'Repita devagar, depois encaixe a palavra na frase.'}</p>`).join('');
  return `<p>O navegador ouviu: “${esc(spoken)}”</p><p lang="en">${result.join(' ')}</p>
    <strong>${match[a.length][b.length]} de ${a.length} palavras na ordem esperada.</strong>
    ${tips}
    <p>${result.some(w=>w.includes('<mark>'))?'Ouça novamente e repita as palavras destacadas.':'Compare o ritmo da sua gravação com o exemplo.'}</p>`;
}
function voiceMenu(){
  workspace.innerHTML=`<div class="feature">${penguin('study')}<h3>Converse com o Oliver</h3><p>${accessText()}</p>
    <p>Cada conversa iniciada conta uma vez. Repita as falas quantas vezes quiser.</p>
    <label>Cenário<select>${scenes.map((s,i)=>`<option value="${i}" ${sceneIndex===i?'selected':''}>${!isPremium()&&i>=3&&(i-3)%10?'🔒 ':''}${esc(s.name)}</option>`).join('')}</select></label></div>`;
  act(workspace,'Iniciar conversa',()=>voicePage(+workspace.querySelector('select').value));
}
async function voicePage(index,turn=0){
  if(!turn){
    if(!student&&index!==0)return upgrade('Mais conversas');
    if(student){
      if(!isPremium()&&index>=3&&(index-3)%10)return upgrade('Conversação Premium');
      try{
        if(index>=3&&!fmCourse.catalog[index-3].dialogs)await loadCourse();
        setAccess(await academyApi('beginVoice',{scene:index}));
        if(index>=3)scenes[index].turns=fmCourse.catalog[index-3].dialogs;
      }catch(e){return upgrade('Conversação',e.message);}
    }
  }
  screen('Conversação',student&&club&&learning?clubTabs:{},'voice',clubPage);
  const scene=scenes[index];
  const [line,answer]=scene.turns[turn];
  workspace.innerHTML=`<div id="voice-scenes"></div><div class="box voice">
    ${penguin('study')}<small>Pratique com o Oliver · Diálogo ${turn+1} de ${scene.turns.length}</small>
    <h3 lang="en">${line}</h3><button class="listen" id="prompt-audio">Ouvir pergunta</button>
    <div class="reply"><small>Sua vez</small><h3 lang="en">${answer}</h3>
    <button class="listen" id="sample">Ouvir exemplo</button></div>
    <button class="action" id="record">Gravar minha voz</button>
    <button class="minor" id="recognize">Comparar minha fala</button>
    <audio controls hidden></audio><div id="speech-status" role="status"></div>
    <p>Grave para se ouvir. Para comparar, fale novamente: o navegador pode enviar áudio ao serviço de reconhecimento. A comparação verifica palavras, não fonemas. A escola não armazena o áudio.</p></div>`;
  $('#voice-scenes').innerHTML=`<label>Cenário<select>${scenes.map((s,i)=>`<option value="${i}" ${index===i?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label>`;
  $('#voice-scenes select').onchange=e=>{const next=+e.target.value;if(next!==index)voicePage(next);};
  fmVoice.settings($('.box.voice'));
  $('#prompt-audio').onclick=e=>speak(line,e.currentTarget);
  $('#sample').onclick=e=>speak(answer,e.currentTarget);
  const player=$('#workspace audio'),status=$('#speech-status'),record=$('#record'),compare=$('#recognize');
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  let recorder,stream,url,recognition,timer,disposed=false;
  const disconnect=()=>stream?.getTracks().forEach(track=>track.stop());
  releaseMedia=()=>{
    disposed=true;
    clearTimeout(timer);
    recognition?.abort();
    if(recorder?.state==='recording') recorder.stop();
    disconnect();
    player.pause();
    if(url) URL.revokeObjectURL(url);
  };
  function quiet(){
    fmVoice.stop();
    window.speechSynthesis?.cancel();
    player.pause();
    status.textContent='';
  }
  record.onclick=async()=>{
    if(recorder?.state==='recording'){recorder.stop();return;}
    quiet();
    if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder){
      status.textContent='Use um navegador com suporte a gravação em HTTPS ou no servidor local.';return;
    }
    record.disabled=compare.disabled=true;
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(disposed){disconnect();return;}
      recorder=new MediaRecorder(stream);
      const chunks=[];
      recorder.ondataavailable=e=>chunks.push(e.data);
      recorder.onstop=()=>{
        clearTimeout(timer);
        disconnect();
        if(disposed) return;
        if(url) URL.revokeObjectURL(url);
        url=URL.createObjectURL(new Blob(chunks,{type:recorder.mimeType}));
        player.src=url;
        player.hidden=false;
        record.textContent='Gravar de novo';
        compare.disabled=false;
        status.textContent='Use o player para ouvir sua gravação.';
        if(services.speech&&isPremium()){
          const sample=new Blob(chunks,{type:recorder.mimeType});
          act(status,'Enviar a gravação ao Azure para analisar fonemas (EUA)',()=>analyzeVoice(sample,answer,status),'minor');
        }
      };
      recorder.start();
      record.textContent='Parar gravação';
      status.textContent='Gravando por até 30 segundos…';
      timer=setTimeout(()=>{if(recorder.state==='recording')recorder.stop();},30000);
    } catch{
      disconnect();
      compare.disabled=false;
      status.textContent='Não foi possível gravar. Verifique o microfone e a permissão do navegador.';
    }finally{record.disabled=false;}
  };
  compare.onclick=()=>{
    quiet();
    if(!Recognition){status.textContent='O reconhecimento não está disponível aqui. Experimente o Chrome ou o Edge.';return;}
    try{
      recognition=new Recognition();
      recognition.lang=fmVoice.lang();
      recognition.onresult=e=>{status.innerHTML=compareWords(answer,e.results[0][0].transcript);};
      recognition.onerror=()=>{status.textContent='Não consegui reconhecer a fala. Confira a conexão, a permissão e tente novamente.';};
      recognition.onend=()=>{record.disabled=compare.disabled=false;};
      recognition.start();
      record.disabled=compare.disabled=true;
      status.textContent='Ouvindo… Repita a frase em inglês.';
    }catch{status.textContent='Não foi possível iniciar. Tente novamente.';}
  };
  const last=turn===scene.turns.length-1;
  act(workspace,last?'Concluir conversa':'Próxima fala →',async()=>{
    if(!last) return voicePage(index,turn+1);
    const earned=student && !club?.voices.includes('voice'+index);
    if(student)updateClub(await academyApi('voice',{scene:index}));
    if(!studio.open || !record.isConnected)return;
    screen('Conversa concluída',student&&learning?clubTabs:{},'voice',clubPage);
    workspace.innerHTML=`<div class="feature"><h3>${scene.name} ${earned?'+15 XP':''}</h3><p>Agora tente responder com suas próprias palavras.</p></div>`;
    act(workspace,'Próximo cenário',()=>voicePage((index+1)%scenes.length));
    celebrate(studio);
  });
}
