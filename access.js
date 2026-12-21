const freeCatalog=structuredClone(fmCourse);
let guestAccess;
const isPremium=()=>student?.access?.tier==='Premium';
const premiumTabs=['tutor','shop','work','report','messages'];
const premiumLabel=label=>'🔒 '+label;
const offlineKey='fm-private-v1';
function offlineOwner(){
  if(navigator.onLine||!online||!(Number(localStorage.fmAccessUntil)>Date.now()))return null;
  return localStorage.fmOfflineUser||null;
}
const hasFullAccess=()=>navigator.onLine?isPremium():!!offlineOwner();
function accessText(){
  const a=student?.access;
  return isPremium()?'Trilha completa, aulas particulares e treino sem limite diário.':
    `${a?.exercise??5} exercício(s) restante(s)${a?' · '+a.voice+' conversa(s)':''} hoje. Renovação à meia-noite de Brasília.`;
}
function setAccess(state){
  if(state?.tier==='Visitante'){guestAccess=state;return;}
  if(!student||!state)return;
  const wasPremium=isPremium();
  student.access=state;
  if(wasPremium&&!isPremium())clearPrivate();
  const line=document.querySelector('#allowance');
  if(line)line.textContent=accessText();
}
function clearPrivate(){
  Object.assign(fmCourse,structuredClone(freeCatalog));
  if(typeof scenes!=='undefined')freeCatalog.catalog.forEach((unit,i)=>{scenes[i+3].turns=unit.dialogs;});
  localStorage.removeItem('fmAccessUntil');
  localStorage.removeItem('fmOfflineUser');
  if('caches' in window)caches.delete(offlineKey).catch(()=>{});
}
function upgrade(title='Conteúdo Premium',detail=''){
  if(modal.open)modal.close();
  screen(title,student&&club?clubTabs:{},'plan',clubPage);
  workspace.innerHTML=`<div class="feature">${penguin('study')}<small>${student?'Free':'Visitante'}</small>
    <h3>${esc(detail||'Continue com o Premium')}</h3>
    <p>${student?'Todos os planos incluem as aulas com o Luis, a trilha completa, o tutor, os simulados e o certificado.':'Crie uma conta Free para estudar o primeiro módulo de cada nível, fazer 10 exercícios e iniciar 3 conversas por dia.'}</p>
    <p>Planos com aulas ao vivo: R$ 60, R$ 120 ou R$ 180 por mês.</p></div>`;
  if(!online){
    const link=document.createElement('a');
    link.className='action';link.href=contact+encodeURIComponent('Olá, Luis! Quero saber mais sobre a matrícula Premium.');
    link.textContent='Falar com o Luis';workspace.append(link);return;
  }
  if(!student){
    act(workspace,'Criar conta Free',()=>{studio.close();login(true);});
    act(workspace,'Já tenho conta',()=>{studio.close();login();},'minor');
  }
  act(workspace,'Ver planos e matrícula',()=>{if(!student)studio.close();return openClub('plan');},'minor');
}
async function useExercise(){
  await ready;
  try{
    if(!online){
      const key='fmDemo:'+dateBR(),n=Number(localStorage.getItem(key))||0;
      if(n>=5)throw Error('Você já fez os 5 exercícios de hoje.');
      localStorage.setItem(key,n+1);
    }else if(!navigator.onLine){
      if(!offlineOwner())throw Error('Entre com internet para continuar o treino.');
    }else{
      const state=await api('train');
      if(student&&state.tier==='Visitante'){clearPrivate();student=null;guestAccess=state;throw Error('Sua sessão expirou. Entre novamente.');}
      setAccess(state);
    }
    return true;
  }catch(e){upgrade('Prática diária',e.message);return false;}
}
async function loadCourse(){
  const owner=navigator.onLine?student?.code:offlineOwner();
  if(!owner||!hasFullAccess())throw Error('Entre com uma matrícula ativa.');
  let data;
  if(navigator.onLine)data=await api('material',{file:'course'});
  else{
    const stored=await (await caches.open(offlineKey)).match('saved/'+owner+'/course');
    if(!stored)throw Error('Baixe um módulo enquanto estiver online.');
    data=await stored.json();
  }
  if(owner!==(navigator.onLine?student?.code:offlineOwner()))throw Error('Entre novamente.');
  Object.assign(fmCourse,data);
}
async function getMedia(file){
  if(!navigator.onLine){
    const owner=offlineOwner();
    const saved=owner&&await (await caches.open(offlineKey)).match('saved/'+owner+'/'+file);
    if(!saved)throw Error('Este material não foi baixado para uso offline.');
    return saved.blob();
  }
  const {bytes}=await api('material',{file});
  return new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],{type:file.endsWith('.pdf')?'application/pdf':'video/mp4'});
}
async function attachVideo(video,file){
  const blob=await getMedia(file);
  if(!video.isConnected)return;
  const url=URL.createObjectURL(blob);
  video.src=url;
  const last=releaseMedia;
  releaseMedia=()=>{last();video.pause();URL.revokeObjectURL(url);};
  return blob;
}
async function downloadBook(level){
  await ready;
  if(!isPremium())return upgrade('Apostila '+level);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(await getMedia(level+'.pdf'));
  a.download=`FluentMinds-${level}.pdf`;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
addEventListener('DOMContentLoaded',async()=>{
  await ready;
  for(const a of document.querySelectorAll('[data-book]')){
    if(isPremium())a.lastChild.textContent=a.lastChild.textContent.replace(' 🔒','');
    a.onclick=e=>{e.preventDefault();downloadBook(a.dataset.book).catch(err=>upgrade('Apostila',err.message));};
  }
  const free=document.querySelector('#free-access');
  if(!online)free.textContent='Explorar a plataforma →';
  free.onclick=()=>student?dashboard():online?login(true):studyLab();
});
