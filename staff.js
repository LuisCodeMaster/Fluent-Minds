const staffTabs={roster:'Alunos',groups:'Turmas',calendar:'Calendário',assignments:'Tarefas',inbox:'Mensagens',finance:'Mensalidades',cash:'Relatório mensal',settings:'Pix e cupons'};
let schoolData,selectedUser,selectedDay=dateBR();
const person=id=>schoolData.students.find(s=>s.id===id);
const personName=id=>esc(person(id)?.name);
const optionsForStudents=(list=activeStudents())=>list.map(s=>`<option value="${s.id}" ${s.id===selectedUser?'selected':''}>${esc(s.name)} · ${esc(s.email)}</option>`).join('');
const activeStudents=()=>schoolData.students.filter(s=>s.plan?.active);
function reminder(phone,text){
  if(!phone) return '';
  const destination=phone.length<=11?'55'+phone:phone;
  return `<a class="minor" target="_blank" rel="noopener" href="https://wa.me/${destination}?text=${encodeURIComponent(text)}">Lembrar pelo WhatsApp</a>`;
}
async function openStaff(page='roster'){
  screen('Gerenciar escola',{},'',null);
  workspace.textContent='Carregando…';
  try{
    [schoolData,office]=await Promise.all([academyApi('staff'),campusApi('office')]);
    if(studio.open) staffPage(page);
  }catch(error){workspace.textContent=error.message;}
}
function staffPage(page){
  screen(staffTabs[page],staffTabs,page,staffPage);
  ({roster,calendar,assignments,finance,settings,groups,inbox,cash})[page]();
  act(workspace,'Atualizar dados',async()=>{
    [schoolData,office]=await Promise.all([academyApi('staff'),campusApi('office')]);
    staffPage(page);
  },'minor');
}
async function manage(op,values,page,success='Alterações salvas.'){
  schoolData=await academyApi(op,values);
  office=await campusApi('office');
  staffPage(page);
  message.textContent=success;
}
function roster(){
  const people=schoolData.students;
  workspace.innerHTML=`<div class="feature"><small>Visão geral</small>
    <h3>${people.length} ${people.length===1?'cadastro':'cadastros'} · ${activeStudents().length} ${activeStudents().length===1?'matrícula ativa':'matrículas ativas'}</h3>
    <p>${people.filter(s=>s.plan&&!s.plan.active&&!s.plan.suspended).length} solicitações de matrícula · ${people.flatMap(s=>s.tasks).filter(t=>t.answer&&!t.feedback).length} tarefas para corrigir</p>
    </div><label>Pesquisar aluno<input id="find" type="search" placeholder="Nome ou e-mail"></label><div id="people"></div>`;
  const render=()=>{
    const list=$('#people');
    list.replaceChildren();
    for(const s of people.filter(s=>(s.name+' '+s.email).toLowerCase().includes($('#find').value.toLowerCase()))){
      const row=document.createElement('div');
      row.className='box';
      row.innerHTML=`<small>${s.plan?.active?'Premium':s.plan?.suspended?'Free · Matrícula suspensa':s.plan?'Matrícula solicitada':'Cadastro gratuito'}</small>
        <h3>${avatars[s.avatar]} ${esc(s.name)}</h3><p>${esc(s.email)} · ${s.xp} XP · ${s.steps.length}/${s.total} na trilha</p>`;
      act(row,'Ver desempenho',()=>studentDetail(s),'minor');
      list.append(row);
    }
    if(!list.children.length) list.textContent='Nenhum cadastro encontrado.';
  };
  $('#find').oninput=render;
  render();
}
function studentDetail(s){
  selectedUser=s.id;
  screen(s.name,staffTabs,'roster',staffPage);
  const plan=s.plan,p=s.progress;
  const classes=schoolData.classes.filter(c=>c.user===s.id);
  const history=classes.filter(c=>c.attendance!=='Agendada');
  workspace.innerHTML=`<div class="box"><small>${esc(s.email)}</small><h3>${plan?.active?'Matrícula ativa':plan?'Solicitação de matrícula':'Conta gratuita'}</h3>
    ${plan?`<p>${plan.plan} aulas/mês · ${currency(plan.monthlyCents)}/mês · ${esc(plan.phone)} ${plan.coupon?`· ${esc(plan.coupon)} (${plan.discount}%)`:''}</p>
      ${reminder(plan.phone,`Olá, ${s.name}! Aqui é o Luis da Fluent Minds. Seu plano de ${plan.plan} aulas custa ${currency(plan.monthlyCents)} por mês. Vamos combinar os horários?`)}`:''}</div>
    <div class="units"><div class="box"><h3>Últimos 7 dias · XP</h3>${chart(s)}</div>
    <div class="box"><h3>Desempenho</h3><p>${s.xp} XP · ${s.streak} dias seguidos</p>
      <p>Teste: ${placementSummary(p)}</p>
      <p>Present Perfect: ${'perfect' in p?p.perfect+'/5':'pendente'}</p>
      <p>Trilha: ${s.steps.length}/${s.total} · ${s.review.length} para revisar</p>
      ${typesOfPractice.map((label,i)=>`<p>${label}: ${s.finished.filter(n=>n%3===i).length}/${s.total/3}</p>`).join('')}
      <p>Conversas: ${s.voices.length}/${scenes.length} · Presenças: ${history.filter(c=>c.attendance==='Presente').length}/${history.length}</p></div></div>
    <div class="box"><h3>Foco da próxima aula</h3>${s.errors.map(e=>`<p>${esc(e.title)} · ${typesOfPractice[e.step%3]} · ${e.mistakes} erro(s)</p>`).join('')||'Nenhum erro registrado na trilha.'}
    ${s.scores.length?`<details><summary>Provas e simulados · ${s.scores.length} de ${fmCourse.catalog.length+levelNames.length*2}</summary>
      ${s.scores.map(r=>`<p>${esc(examName(r.exam))} · ${r.best}/${r.exam<60?3:15} ${r.best<(r.exam<60?3:12)?'· Revisar':''}</p>`).join('')}</details>`:''}
    ${speechHistory(s.speech)}${classes.filter(c=>c.topic||c.plan).map(journalMarkup).join('')}</div>
    <div class="box"><h3>Escrita básica</h3>${tasks.map((prompt,i)=>`<p><strong>${esc(prompt)}</strong><br>${esc(p['task'+i]||'Pendente')}</p>`).join('')}</div>`;
  if(plan&&!plan.active)$('#workspace .box').insertAdjacentHTML('beforeend',`<p>${plan.suspended?'Suspensa · ':''}${plan.paid?'Recebimento confirmado. Você pode liberar o Premium.':plan.bill?'Aguardando pagamento. Confira a cobrança em Mensalidades.':'Emita a primeira cobrança em Mensalidades.'}</p>`);
  if(plan&&(plan.active||plan.paid)) act($('#workspace .box'),plan.active?'Suspender matrícula':'Ativar matrícula Premium',async()=>{
    if(plan.active&&!confirm('Suspender esta matrícula?'))return;
    await manage('activate',{user:s.id,active:plan.active?0:1},'roster');
  });
  if(plan?.active){
    act(workspace,'Criar tarefa',()=>staffPage('assignments'));
    act(workspace,'Agendar aula',()=>staffPage('calendar'),'minor');
  }
  if(plan)act(workspace,plan.bill&&!plan.active?'Ver pagamento':'Emitir mensalidade',()=>staffPage('finance'),'minor');
  act(workspace,'Boletim e histórico',()=>studentReport(s),'minor');
  if(plan?.active)act(workspace,'Conversar',()=>chat(s),'minor');
}
function assignments(){
  const people=schoolData.students;
  workspace.innerHTML=`<form class="box" id="publish"><h3>Publicar aula para todos</h3>
    <label>Título<input name="title" required maxlength="100"></label>
    <label>Conteúdo<textarea name="body" rows="5" required maxlength="2500"></textarea></label>
    <label>Exercício<input name="prompt" required maxlength="500"></label>
    <label>Resposta esperada<input name="solution" required maxlength="300"></label>
    <button class="action" type="submit">Publicar aula</button></form>`;
  bindForm($('#publish'),data=>manage('publish',data,'assignments','Aula disponível em Agenda e tarefas.'));
  for(const lesson of schoolData.resources){
    const row=document.createElement('details');
    row.className='box';
    row.innerHTML=`<summary>${esc(lesson.title)}</summary><p class="lesson-body">${esc(lesson.body)}</p><p>${esc(lesson.prompt)} · ${esc(lesson.solution)}</p>`;
    act(row,'Retirar aula',()=>confirm('Retirar a aula para todos?')&&manage('unpublish',{id:lesson.id},'assignments'),'minor');
    workspace.append(row);
  }
  if(!people.length)return;
  workspace.insertAdjacentHTML('beforeend',`<form class="box" id="assign"><h3>Nova tarefa</h3><label>Aluno<select name="user">${optionsForStudents()}</select></label>
    <label>Instruções<textarea rows="3" required maxlength="1000" name="prompt"></textarea></label>
    <button class="action" type="submit">Enviar tarefa</button></form><h3>Atividades enviadas</h3>`);
  bindForm($('#assign'),data=>manage('assign',data,'assignments','Tarefa enviada.'));
  if(!activeStudents().length)$('#assign').textContent='Ative uma matrícula para enviar novas tarefas.';
  const list=people.flatMap(s=>s.tasks).sort((a,b)=>b.id-a.id);
  if(!list.length) workspace.append('Nenhuma tarefa criada.');
  for(const t of list){
    const row=document.createElement('div');
    row.className='box';
    row.innerHTML=`<small>${t.feedback?'Corrigida':t.answer?'Aguardando correção':'Aguardando resposta'}</small>
      <h3>${personName(t.user)}</h3><p>${esc(t.prompt)}</p>
      ${t.answer?`<p><strong>Resposta:</strong> ${esc(t.answer)}</p>
      <form><label>Correção<textarea name="feedback" maxlength="1000" required>${esc(t.feedback)}</textarea></label>
      <button type="submit" class="action">Enviar correção</button></form>`:''}`;
    workspace.append(row);
    if(t.answer)bindForm(row.querySelector('form'),data=>manage('grade',{...data,id:t.id},'assignments','Correção enviada.'));
  }
}
const durationOptions=`<label>Duração<select name="minutes">${[30,45,60,90].map(n=>`<option value="${n}" ${n===60?'selected':''}>${n} min</option>`).join('')}</select></label>`;
function calendar(){
  const date=new Date(selectedDay+'T12:00:00Z');
  const year=date.getUTCFullYear(),month=date.getUTCMonth();
  const first=new Date(Date.UTC(year,month,1));
  const count=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  const events=[...schoolData.classes,...schoolData.requests.map(row=>({...row,trial:true}))].sort((a,b)=>a.slot.localeCompare(b.slot));
  const label=date.toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});
  workspace.innerHTML=`<div class="box"><div class="line"><button id="prev" class="minor" aria-label="Mês anterior">←</button>
    <strong>${label}</strong><button id="next" class="minor" aria-label="Próximo mês">→</button></div>
    <div class="month">${'DSTQQSS'.split('').map(d=>`<span>${d}</span>`).join('')}</div>
    <p>Número: aulas e pedidos. Ponto verde: vagas abertas para aula experimental.</p></div>
    <div class="box"><h3>Semana · Brasília</h3><div id="week-plan"></div></div>
    <h3>${formatDate(selectedDay)} · Brasília</h3><div id="events"></div>`;
  for(let i=0;i<7;i++){
    const day=new Date(+date+(i-(date.getUTCDay()+6)%7)*86400000).toISOString().slice(0,10);
    const entries=[...events,...schoolData.openings.map(o=>({...o,free:true}))].filter(e=>e.slot.startsWith(day)).sort((a,b)=>a.slot.localeCompare(b.slot));
    const button=act($('#week-plan'),formatDate(day).slice(0,5),()=>{selectedDay=day;staffPage('calendar');},day===selectedDay?'action':'minor');
    for(const event of entries){
      const label=document.createElement('span');
      label.textContent=event.slot.slice(11,16)+' '+(event.free?'Livre':event.trial?event.name:person(event.user)?.name);
      button.append(label);
    }
  }
  const move=offset=>{
    selectedDay=new Date(Date.UTC(year,month+offset,1)).toISOString().slice(0,10);
    staffPage('calendar');
  };
  $('#prev').onclick=()=>move(-1);
  $('#next').onclick=()=>move(1);
  const grid=$('.month');
  for(let i=0;i<first.getUTCDay();i++)grid.append(document.createElement('span'));
  for(let i=1;i<=count;i++){
    const key=selectedDay.slice(0,8)+String(i).padStart(2,'0');
    const total=events.filter(e=>e.slot.slice(0,10)===key).length;
    const button=addButton(grid,i,()=>{selectedDay=key;staffPage('calendar');},key===dateBR()?'current':'');
    button.setAttribute('aria-pressed',key===selectedDay);
    if(total)button.innerHTML+=`<strong>${total}</strong>`;
    const spots=schoolData.openings.filter(item=>item.slot.startsWith(key)).length;
    button.classList.toggle('has-spots',spots>0);
    button.setAttribute('aria-label',`${formatDate(key)} · ${total} aulas ou pedidos · ${spots} vagas`);
  }
  for(const row of events.filter(row=>row.slot.startsWith(selectedDay))){
    const s=person(row.user);
    const name=row.trial?row.name:s.name;
    const phone=row.trial?row.phone:s.plan?.phone;
    const card=document.createElement('div');
    card.className='box';
    card.innerHTML=`<small>${row.trial?'Experimental · '+(row.confirmed?'Confirmada':'Solicitada'):row.attendance}</small>
      <h3>${row.slot.slice(11)} · ${row.minutes} min · ${esc(name)}</h3>
      ${reminder(phone,`Olá, ${name}! Aqui é o Luis da Fluent Minds. ${row.trial&&row.confirmed?'Sua aula experimental está confirmada para '+dateTime(row.slot)+' (Brasília).':'Podemos confirmar a aula de '+dateTime(row.slot)+' (Brasília)?'}`)}`;
    calendarLink(card,row);
    if(!row.trial){
      act(card,'Conteúdo e plano de estudo',()=>journalForm(row),'minor');
      act(card,'Google Meet',()=>meetRoom(row),'minor');
      for(const status of ['Presente','Faltou','Agendada']){
        if(status!==row.attendance)act(card,status==='Agendada'?'Limpar presença':status,()=>manage('attendance',{id:row.id,status},'calendar'),'minor');
      }
      act(card,'Excluir',async()=>{if(confirm('Excluir a aula da agenda?'))await manage('unschedule',{id:row.id},'calendar');},'minor');
    }else{
      act(card,'Cancelar reserva',async()=>{
        if(!confirm('Cancelar a reserva? Avise o aluno pelo WhatsApp. Para oferecer o horário novamente, publique uma nova vaga.'))return;
        await api('moderate',{command:'cancel',id:row.id});
        await openStaff('calendar');
      },'minor');
    }
    $('#events').append(card);
  }
  if(!$('#events').children.length)$('#events').textContent='Nenhuma aula neste dia.';
  const avail=document.createElement('div');
  avail.className='box';
  avail.innerHTML='<h3>Vagas para aula experimental</h3><p>Os horários publicados ficam disponíveis para reserva imediata no site.</p>';
  workspace.append(avail);
  for(const item of schoolData.openings.filter(item=>item.slot.startsWith(selectedDay))){
    const line=document.createElement('div');
    line.className='line';
    line.textContent=`${item.slot.slice(11)} · ${item.minutes} min`;
    act(line,'Retirar vaga',()=>manage('withdrawSlot',item,'calendar','Vaga retirada.'),'minor');
    avail.append(line);
  }
  if(selectedDay>=dateBR()){
    const opening=document.createElement('form');
    opening.id='publish-slot';
    opening.innerHTML=`<label>Início<input name="time" type="time" required></label>${durationOptions}
      <label>Repetição<select name="weeks"><option value="1">Só neste dia</option><option value="4">4 semanas</option><option value="8">8 semanas</option></select></label>
      <button type="submit" class="action">Publicar horário</button>`;
    avail.append(opening);
    bindForm(opening,data=>manage('publishSlot',{slot:selectedDay+'T'+data.time,minutes:+data.minutes,weeks:+data.weeks},'calendar','Horário publicado.'));
  }
  watchAgenda(studio,grid,async()=>{
    const selected=selectedDay;
    try{
      const latest=await api('agenda');
      if(!grid.isConnected||!studio.open||selected!==selectedDay||workspace.querySelector('button:disabled'))return;
      if(JSON.stringify(latest.requests)===JSON.stringify(schoolData.requests)&&JSON.stringify(latest.openings)===JSON.stringify(schoolData.openings))return;
      const fields=[...workspace.querySelectorAll('input,select')].map(input=>input.value);
      const scroll=studio.scrollTop;
      Object.assign(schoolData,latest);
      staffPage('calendar');
      workspace.querySelectorAll('input,select').forEach((input,index)=>{if(fields[index]!=null)input.value=fields[index];});
      studio.scrollTop=scroll;
      message.textContent='Agenda atualizada.';
    }catch{if(grid.isConnected)message.textContent='Agenda sem conexão. Use Atualizar dados.';}
  });
  if(!activeStudents().length)return;
  const box=document.createElement('form');
  box.className='box';
  box.innerHTML=`<h3>Agendar aula</h3><label>Aluno<select name="user">${optionsForStudents()}</select></label>
    <label>Horário<input type="time" name="time" required></label>${durationOptions}<button type="submit" class="action">Salvar aula</button>`;
  workspace.append(box);
  bindForm(box,data=>manage('schedule',{user:data.user,slot:selectedDay+'T'+data.time,minutes:+data.minutes},'calendar','Aula agendada.'));
}
function finance(){
  const list=schoolData.students.filter(s=>s.plan&&(s.plan.active||!s.plan.bill));
  workspace.innerHTML=`<p>${schoolData.automaticPix?'Pix Mercado Pago · confirmação automática.':schoolData.settings?'Pix configurado. Confirme os pagamentos somente após conferir o extrato.':'Configure o Pix em “Pix e cupons” para liberar os códigos de pagamento.'}</p>
    ${list.length?`<form class="box"><h3>Nova mensalidade</h3><label>Matrícula<select name="user">${optionsForStudents(list)}</select></label>
      <label>Vencimento<input type="date" name="due" required></label>
      <p id="amount" aria-live="polite"></p><label><input type="checkbox" name="renew"> Repetir todo mês, do dia 1 ao 28. Emitir 7 dias antes do vencimento, sem débito automático.</label>
      <button type="submit" class="action">Salvar cobrança</button></form><div id="renewals"></div>`:'<p>Novas solicitações sem cobrança aparecerão aqui.</p>'}
    <h3>Cobranças</h3>`;
  if(list.length){
    const form=$('#workspace form');
    const preview=()=>{
      const p=person(+form.elements.user.value).plan;
      form.elements.renew.disabled=!p.active;
      if(!p.active)form.elements.renew.checked=false;
      $('#amount').textContent=`${p.plan} aulas${p.discount?` · ${p.discount}% de desconto`:''} · Total: ${currency(p.monthlyCents)}`;
    };
    preview();form.oninput=preview;
    bindForm(form,data=>manage(data.renew?'renew':'invoice',data,'finance',data.renew?'Renovação agendada.':'Mensalidade emitida.'));
    for(const entry of schoolData.renewals){
      act($('#renewals'),`Parar renovação · ${person(entry.user).name} · ${formatDate(entry.due)}`,()=>manage('renew',{user:entry.user},'finance'),'minor');
    }
  }
  if(!schoolData.bills.length) workspace.append('Nenhuma cobrança emitida.');
  for(const bill of schoolData.bills){
    const s=person(bill.user);
    const row=document.createElement('div');
    row.className='box';
    row.innerHTML=`<small>${bill.paid?'Pago':bill.due<dateBR()?'Vencida':'Em aberto'} · ${formatDate(bill.due)}</small>
      <h3>${esc(s.name)} · ${currency(bill.cents)}</h3>
      ${bill.paid?'':reminder(s.plan.phone,`Olá, ${s.name}! A mensalidade da Fluent Minds de ${currency(bill.cents)} vence em ${formatDate(bill.due)}. Você encontra os dados em Área do aluno → Matrícula. Se já pagou, desconsidere.`)}`;
    if(!s.plan.active&&s.plan.bill===bill.id&&bill.paid)act(row,'Ativar matrícula Premium',()=>manage('activate',{user:s.id,active:1},'finance','Premium liberado.'));
    act(row,bill.paid?'Reabrir':'Confirmar recebimento',async()=>{
      if(confirm(bill.paid?'Reabrir cobrança?':'Você já conferiu o recebimento no banco?'))await manage('paid',{id:bill.id,paid:bill.paid?0:1},'finance');
    },'minor');
    if(!bill.paid)act(row,'Cancelar cobrança',async()=>{
      if(confirm('Excluir esta cobrança?'))await manage('void',{id:bill.id},'finance');
    },'minor');
    workspace.append(row);
  }
}
function settings(){
  const config=schoolData.settings||{};
  workspace.innerHTML=`<form class="box" id="pix-settings"><h3>Recebimento por Pix</h3>
    <p>Os dados serão usados nas cobranças em aberto. Para celular, use +55 com DDD. Informe CPF ou CNPJ sem pontuação.</p>
    <label>Chave Pix<input name="pixKey" maxlength="77" value="${esc(config.pixKey)}" required></label>
    <label>Nome do beneficiário<input name="receiver" maxlength="25" value="${esc(config.receiver)}" required></label>
    <label>Cidade<input name="city" maxlength="15" value="${esc(config.city)}" required></label>
    <button type="submit" class="action">Salvar Pix</button></form>
    <form class="box" id="coupon"><h3>Cupons de desconto</h3>
    <p>O desconto vale para as mensalidades da matrícula. Excluir o cupom impede novos usos e preserva os já aceitos.</p>
    <label>Código<input name="code" maxlength="25" required></label>
    <label>Desconto em %<input name="percent" type="number" min="1" max="99" required></label>
    <button type="submit" class="action">Salvar cupom</button></form>`;
  bindForm($('#pix-settings'),data=>manage('settings',data,'settings','Pix configurado.'));
  bindForm($('#coupon'),data=>manage('coupon',data,'settings','Cupom salvo.'));
  for(const coupon of schoolData.discounts){
    const row=document.createElement('div');
    row.className='line';
    row.textContent=coupon.code+' · '+coupon.percent+'%';
    act(row,'Excluir',()=>manage('removeCoupon',{code:coupon.code},'settings'),'minor');
    workspace.append(row);
  }
}
