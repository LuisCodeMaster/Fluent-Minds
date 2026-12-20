const campusApi=(op,values={})=>api('campus',{...values,op});
let learning,office,chatTimer;
function penguin(mood='happy'){
  const badge=['','🎀','👓','👑'][student?.game?.style||0];
  return `<span class="buddy ${mood}" role="img" aria-label="Oliver"><img src="Image/oliver.svg#${mood}" alt="">
    <i aria-hidden="true">${({party:'🎉',think:'💭',study:'📖'})[mood]||''}</i>
    <b class="wear-${student?.game?.style||0}" aria-hidden="true">${badge}</b></span>`;
}
function missionView(game){
  const today=game.week.at(-1).xp;
  return `<small>Missões do Oliver</small><label>Hoje · ${today}/${game.goals.daily} XP
    <progress value="${today}" max="${game.goals.daily}"></progress></label>
    <label>Desde segunda · ${game.studyDays}/${game.goals.weekly} dias de estudo
    <progress value="${game.studyDays}" max="${game.goals.weekly}"></progress></label>`;
}
const menuIcons={path:'flight',library:'folder',drills:'task',voice:'chat',tutor:'star',stats:'trophy',shop:'cards',work:'work',report:'cap',messages:'chat',plan:'cards',roster:'cap',groups:'folder',calendar:'task',assignments:'work',inbox:'chat',finance:'cards',cash:'level',settings:'star'};
function decorateMenu(menu,sections){
  menu.classList.remove('expanded');
  menu.classList.add('sidebar');
  [...menu.children].forEach((button,i)=>{
    button.insertAdjacentHTML('afterbegin',icon(menuIcons[Object.keys(sections)[i]]));
  });
  const home=document.createElement('button');
  home.className='brand-side';
  home.innerHTML='<img src="Image/oliver.svg" alt="">Fluent Minds';
  home.onclick=()=>studio.open?studio.close():panel.close();
  menu.prepend(home);
  const control=addButton(menu,studio.open?'Voltar ao painel':'Voltar ao site',home.onclick,'side-back');
  control.insertAdjacentHTML('afterbegin',icon('exit'));
  const more=addButton(menu,'Mais',()=>{
    const open=menu.classList.toggle('expanded');
    more.setAttribute('aria-expanded',open);
    more.innerHTML=icon('cards')+(open?'Fechar':'Mais');
  },'more-tabs');
  more.setAttribute('aria-expanded','false');
  more.insertAdjacentHTML('afterbegin',icon('cards'));
  menu.onclick=e=>{
    if(e.target.closest('button')!==more&&menu.classList.contains('expanded'))more.click();
  };
  requestAnimationFrame(()=>{
    const selected=menu.querySelector('[aria-pressed=true]');
    if(selected&&menu.scrollWidth>menu.clientWidth)menu.scrollLeft=selected.offsetLeft-12;
  });
}
async function drawNotices(anchor){
  try{
    const {notices}=await campusApi('alerts');
    if(!anchor.isConnected||!notices.length)return;
    const details=document.createElement('details');
    details.className='notices';
    details.innerHTML=`<summary>Notificações (${notices.length}) · ${esc(notices[0])}</summary>`+notices.map(n=>`<p>${esc(n)}</p>`).join('');
    anchor.after(details);
  }catch(e){notice.textContent=e.message;}
}
function stopChat(){clearInterval(chatTimer);}
async function chat(s){
  if(s)screen('Conversar com '+s.name,staffTabs,'inbox',staffPage);
  workspace.innerHTML=`<div class="box"><h3>${s?'Conversa particular':'Conversa com o Luis'}</h3>
    <div class="thread" role="log"></div>
    <form><label>Mensagem<textarea rows="2" required maxlength="1200" name="body"></textarea></label>
    <button type="submit" class="action">Enviar</button></form><p>Atualização automática enquanto a conversa estiver aberta.</p></div>`;
  const log=$('.thread'),form=$('#workspace form');
  let last=-1;
  const load=async(body)=>{
    if(!log.isConnected)return;
    const entries=await campusApi('chat',{user:s?.id,body});
    const latest=entries.at(-1)?.id||0;
    if(latest<=last)return;
    last=latest;
    log.innerHTML=entries.map(row=>`<div class="${!!row.staff===!!s?'mine':''}">${esc(row.body)}<time>${new Date(row.sent).toLocaleString('pt-BR')}</time></div>`).join('')||'<p>Envie a primeira mensagem.</p>';
    log.scrollTop=log.scrollHeight;
  };
  bindForm(form,async data=>{await load(data.body);form.reset();});
  const refresh=()=>{if(!document.hidden)load().catch(e=>message.textContent=e.message);};
  refresh();
  chatTimer=setInterval(refresh,20000);
}
$('#legal').onclick=()=>$('#information').showModal();
$('#information .close').onclick=()=>$('#information').close();
$('#verify').onclick=()=>{
  view('Validar certificado','<form><label>Código de verificação<input maxlength="40" name="code" required></label><button type="submit" class="button">Consultar</button></form>');
  form(async data=>{
    const result=await campusApi('verify',data);
    view('Certificado válido',`<p>${esc(result.name)} concluiu a trilha de inglês. Emissão em ${formatDate(result.issued)}.</p>`);
  });
};
const emailInput='<label>E-mail<input name="email" type="email" autocomplete="email" maxlength="180" required></label>';
const passwordInput='<label>Senha (mínimo de 8 caracteres)<input name="password" type="password" minlength="8" maxlength="128" required></label>';
function passwordHelp(teacher){
  if(!mailEnabled){
    view('Recuperar senha',`<p>O envio de e-mail ainda não está configurado. Fale com o Luis para solicitar a ativação.</p><a class="button" href="${contact}" target="_blank" rel="noopener">WhatsApp</a>`);
    return;
  }
  view('Recuperar senha',`<form>${emailInput}<button class="button" type="submit">Enviar link de recuperação</button></form>`);
  form(async data=>{
    await api('request',{...data,teacher});
    view('Confira seu e-mail','<p>Se a conta existir, você receberá um link válido por 30 minutos.</p>');
  });
}
$('#admin').onclick=async()=>{
  if(!online)return view('Painel do professor',`<p>${localHelp}</p>`);
  await ready;
  try{
    const state=await api('start');
    teacherReady=state.teacher;
    if(state.staffSession)return teacherPanel(await api('admin'));
    view(teacherReady?'Acesso do professor':'Ativar conta do professor',`<form>
      ${teacherReady?'':'<label>Código de ativação do servidor<input type="password" name="secret" autocomplete="off" required></label>'}
      ${emailInput}${passwordInput}<button class="button" type="submit">${teacherReady?'Entrar':'Criar conta permanente'}</button></form>`);
    form(async data=>{
      const result=await api(teacherReady?'admin':'createTeacher',data);
      if(result.second)return view('Confirme seu acesso','<p>Abra o link enviado ao e-mail do professor em até 10 minutos.</p>');
      teacherReady=true;
      teacherPanel(result);
    });
    if(teacherReady)addButton(content,'Esqueci a senha',()=>passwordHelp(true),'link');
  }catch(error){view('Painel do professor',`<p>${esc(error.message)}</p>`);}
};
async function linkAction(){
  if(await googleReturn())return;
  const route=location.hash;
  if(['#agendar','#aluno','#privacidade','#treino'].includes(route)){
    const slot=new URLSearchParams(location.search).get('horario');
    history.replaceState(null,'',location.pathname);
    if(route==='#privacidade') return $('#legal').click();
    if(route==='#agendar') return booking(slot);
    await ready;
    if(route==='#treino') return quiz();
    return dashboard();
  }
  const match=location.hash.match(/^#(confirm|reset|second)=([a-f0-9]{64})$/);
  if(!match)return;
  history.replaceState(null,'',location.pathname);
  const [,kind,token]=match;
  const complete=async data=>{
    const result=await api(kind,{...data,token});
    if(kind==='second')return teacherPanel(result);
    view(kind==='confirm'?'E-mail confirmado':'Senha atualizada','<p>Entre com seu e-mail e sua senha.</p>');
    addButton(content,'Entrar',()=>result.teacher?$('#admin').click():login());
  };
  if(kind==='second'){
    view('Acesso do professor','<form><button class="button" type="submit">Confirmar e entrar no painel</button></form>');
    form(complete);
  }else if(kind==='reset'){
    view('Escolha uma nova senha',`<form>${passwordInput}<button type="submit" class="button">Salvar senha</button></form>`);
    form(complete);
  }else{
    view('Confirmar e-mail','<form><button class="button" type="submit">Confirmar meu e-mail</button></form>');
    form(complete);
  }
}
linkAction();
if(location.protocol!=='file:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(console.warn);
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  $('#install').hidden=false;
  $('#install').onclick=async()=>{await event.prompt();$('#install').hidden=true;};
});
