function groups(){
  workspace.innerHTML=`<form class="box" id="new-group"><h3>Organizar turma</h3><label>Nome da turma<input name="title" required maxlength="70"></label>
    <p>Use o mesmo nome para atualizar os participantes.</p>
    ${schoolData.students.map(s=>`<label><input type="checkbox" name="members" value="${s.id}"> ${esc(s.name)} · ${esc(s.email)}</label>`).join('')}
    <button type="submit" class="action">Salvar turma</button></form>`;
  const form=$('#new-group');
  bindForm(form,async data=>{
    office=await campusApi('group',{title:data.title,members:new FormData(form).getAll('members').map(Number)});
    staffPage('groups');
  });
  for(const group of office.groups){
    const card=document.createElement('div');
    card.className='box';
    card.innerHTML=`<h3>${esc(group.title)}</h3><p>${group.members.map(personName).join(' · ')}</p>
      <form><label>Tarefa para toda a turma<textarea required name="prompt" maxlength="1000"></textarea></label><button type="submit" class="action">Enviar à turma</button></form>`;
    bindForm(card.querySelector('form'),async data=>{
      await campusApi('groupTask',{id:group.id,...data});
      await openStaff('assignments');
    });
    act(card,'Editar participantes',()=>{
      form.elements.title.value=group.title;
      for(const box of form.querySelectorAll('input[type=checkbox]'))box.checked=group.members.includes(+box.value);
      form.scrollIntoView();
    },'minor');
    act(card,'Excluir turma',async()=>{
      if(!confirm('Excluir a turma e preservar as tarefas já enviadas?'))return;
      office=await campusApi('removeGroup',{id:group.id});
      staffPage('groups');
    },'minor');
    workspace.append(card);
  }
}
async function studentReport(s){
  const record=await campusApi('record',{user:s.id});
  screen('Boletim · '+s.name,staffTabs,'roster',staffPage);
  workspace.innerHTML=`<form class="box">
    <label>Nota de 0 a 100<input type="number" min="0" max="100" value="${record.report?.grade??''}" name="grade" required></label>
    <label>Comentário ao aluno<textarea maxlength="1200" required name="note">${esc(record.report?.note)}</textarea></label>
    <button type="submit" class="action">Publicar boletim</button></form>${reportMarkup(record)}`;
  bindForm($('#workspace form'),async data=>{
    await campusApi('grade',{...data,grade:+data.grade,user:s.id});
    await studentReport(s);
    message.textContent='Boletim publicado.';
  });
}
function meetRoom(row){
  const url=office.meetings.find(m=>m.lesson===row.id)?.url;
  screen('Google Meet',staffTabs,'calendar',staffPage);
  workspace.innerHTML=`<div class="box"><h3>${personName(row.user)} · ${dateTime(row.slot)}</h3>
    <p>Crie uma reunião com sua conta Google, copie o link e cole abaixo. O aluno terá acesso em Agenda e tarefas.</p>
    <a href="https://meet.google.com/new" target="_blank" rel="noopener" class="minor">Criar no Google Meet</a>
    ${url?`<a class="action" href="${esc(url)}" target="_blank" rel="noopener">Abrir sala</a>`:''}
    <form><label>Link da reunião<input type="url" name="url" value="${esc(url)}" placeholder="https://meet.google.com/abc-defg-hij" required></label>
    <button type="submit" class="action">Salvar e disponibilizar</button></form></div>`;
  bindForm($('#workspace form'),async data=>{
    office=await campusApi('meet',{id:row.id,...data});
    meetRoom(row);message.textContent='Link disponível para o aluno.';
  });
}
async function inbox(){
  const host=document.createElement('div');
  workspace.append(host);
  try{
    const alerts=await campusApi('alerts');
    for(const s of schoolData.students){
      const total=alerts.inbox.find(r=>r.user===s.id)?.n;
      const item=document.createElement('div');
      item.className='line';
      item.textContent=`${s.name} · ${s.email}`;
      act(item,total?`${total} nova(s)`:'Conversar',()=>chat(s),total?'action':'minor');
      host.append(item);
    }
    if(!host.children.length)host.textContent='Nenhum aluno cadastrado.';
  }catch(e){message.textContent=e.message;}
}
let cashPeriod=dateBR().slice(0,7);
function cash(){
  const expenses=office.expenses.filter(e=>e.day.startsWith(cashPeriod));
  const paid=office.bills.filter(b=>b.paid&&(b.day||b.due).startsWith(cashPeriod));
  const open=office.bills.filter(b=>!b.paid&&b.due.startsWith(cashPeriod));
  const sum=rows=>rows.reduce((n,r)=>n+r.cents,0);
  const year=cashPeriod.slice(0,4);
  const months=Array.from({length:12},(_,i)=>{
    const key=year+'-'+String(i+1).padStart(2,'0');
    return {key,income:sum(office.bills.filter(b=>b.paid&&(b.day||b.due).startsWith(key))),
      costs:sum(office.expenses.filter(e=>e.day.startsWith(key)))};
  });
  const revenue=months.reduce((total,m)=>total+m.income,0);
  const costs=months.reduce((total,m)=>total+m.costs,0);
  workspace.innerHTML=`<label>Período<input id="period" type="month" value="${cashPeriod}"></label>
    <div class="feature"><small>Saldo do mês</small><h3>${currency(sum(paid)-sum(expenses))}</h3>
      <p>Recebimentos: ${currency(sum(paid))} · Despesas: ${currency(sum(expenses))} · Em aberto: ${currency(sum(open))}</p></div>
    <details class="box"><summary>Receita de ${year} · ${currency(revenue)}</summary>
      <p>Despesas: ${currency(costs)} · Saldo: ${currency(revenue-costs)}</p>
      ${months.map(m=>`<div class="line"><strong>${m.key.slice(5)}/${year}</strong><span>Entradas: ${currency(m.income)}</span><span>Saídas: ${currency(m.costs)}</span></div>`).join('')}
    </details>
    <div class="box" id="entries"><h3>Movimentações</h3>${paid.map(b=>`<div class="line">${personName(b.user)} · ${formatDate(b.day||b.due)}${b.day?'':' (vencimento, registro antigo)'} <strong>+ ${currency(b.cents)}</strong></div>`).join('')}</div>
    <form class="box" id="expense"><h3>Registrar despesa</h3>
      <label>Descrição<input name="label" maxlength="120" required></label>
      <label>Data<input type="date" name="day" required value="${cashPeriod===dateBR().slice(0,7)?dateBR():cashPeriod+'-01'}"></label>
      <label>Valor em reais<input type="number" min="0.01" step="0.01" name="amount" required></label>
      <button type="submit" class="action">Registrar</button></form>
    <form class="box" id="import-pix"><h3>Conciliar Pix por extrato</h3>
      <p>Importe o CSV dos créditos liquidados do banco. Use o cabeçalho abaixo, datas AAAA-MM-DD e valores em reais. Só serão baixadas cobranças com referência e valor exatos. O identificador da transação deve ser único.</p>
      <pre>data;valor;txid;id_transacao\n2030-01-20;60,00;FM1;E123456</pre>
      <label>Extrato (até 150 linhas)<input name="file" type="file" accept=".csv" required></label>
      <button type="submit" class="action">Conferir e registrar créditos</button></form>`;
  $('#period').onchange=e=>{if(e.target.value){cashPeriod=e.target.value;staffPage('cash');}};
  for(const expense of expenses){
    const row=document.createElement('div');
    row.className='line';
    row.textContent=`${formatDate(expense.day)} · ${expense.label} · − ${currency(expense.cents)}`;
    act(row,'Excluir',async()=>{
      if(!confirm('Excluir a despesa?'))return;
      office=await campusApi('removeExpense',{id:expense.id});staffPage('cash');
    },'minor');
    $('#entries').append(row);
  }
  bindForm($('#expense'),async data=>{
    office=await campusApi('expense',{...data,cents:Math.round(+data.amount*100)});
    cashPeriod=data.day.slice(0,7);
    staffPage('cash');
  });
  bindForm($('#import-pix'),async({file})=>{
    if(file.size>32000)throw new Error('Divida o arquivo em partes menores.');
    const [header,...lines]=(await file.text()).trim().split(/\r?\n/);
    if(header.trim().toLowerCase()!=='data;valor;txid;id_transacao'||!lines.length)throw new Error('Confira o cabeçalho e os dados do arquivo.');
    const entries=lines.map(line=>{
      const [day,amount,txid,ref]=line.split(';').map(s=>s.trim());
      if(!/^FM\d+$/.test(txid)||!/^\d+([,.]\d{1,2})?$/.test(amount)||!ref)throw new Error('Linha inválida. Selecione apenas créditos Pix identificados da escola.');
      return {day,ref,id:+txid.slice(2),amount:Math.round(Number(amount.replace(',','.'))*100)};
    });
    office=await campusApi('reconcile',{entries});
    schoolData=await academyApi('staff');
    staffPage('cash');
    message.textContent=`${office.matched} de ${entries.length} créditos conciliados.`;
  });
}
