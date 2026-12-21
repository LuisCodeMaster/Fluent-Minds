document.documentElement.classList.add('js');
const staticSchool=location.hostname.endsWith('.github.io')||location.protocol==='file:';

function testLevelForScore(score) {
  return ['A1','A2','B1','B2'][Math.min(3,Math.max(0,Math.ceil(score/5)-1))];
}

async function schoolRequest(action, data={}) {
  const response=await fetch('/api/'+action,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
  }).catch(()=>{throw new Error('Não foi possível conectar à escola. Verifique sua internet e tente novamente.');});
  const result=await response.json().catch(()=>{
    throw new Error('O serviço da escola está temporariamente indisponível. Tente novamente em instantes.');
  });
  if(!response.ok)throw new Error(result.error);
  return result;
}

async function recordScore(key,value,container) {
  if(staticSchool) return;
  const status=document.createElement('span');
  status.className='save-status';
  status.setAttribute('role','status');
  container.append(status);
  try {
    const {student}=await schoolRequest('start');
    if(!student) return;
    status.textContent='Salvando pontuação…';
    await schoolRequest('progress',{key,value});
    status.textContent='Pontuação salva. ';
    const link=document.createElement('a');
    link.href='index.html#aluno';
    link.textContent='Meu progresso';
    status.append(link);
  } catch {
    status.textContent='Não foi possível salvar a pontuação. ';
    const retry=document.createElement('button');
    retry.type='button';
    retry.textContent='Tentar novamente';
    retry.onclick=()=>{status.remove();recordScore(key,value,container);};
    status.append(retry);
  }
}

document.addEventListener('DOMContentLoaded',async()=>{
  const list=document.getElementById('sessionList');
  if(!list||staticSchool)return;
  try {
    const {slots}=await schoolRequest('availability');
    list.textContent=slots.length?'':'Sem vagas abertas agora. Fale com o professor pelo WhatsApp para combinar outro horário.';
    for(const {slot,minutes} of slots.slice(0,3)){
      const row=document.createElement('article');
      row.className='session';
      const when=document.createElement('time');
      when.dateTime=slot+'-03:00';
      when.textContent=slot.slice(8,10)+'/'+slot.slice(5,7);
      const info=document.createElement('strong');
      info.textContent=`${slot.slice(11)} · ${minutes} min`;
      const link=document.createElement('a');
      link.className='btn btn-sm btn-outline';
      link.href='index.html?horario='+encodeURIComponent(slot)+'#agendar';
      link.textContent='Reservar';
      row.append(when,info,link);
      list.append(row);
    }
  } catch {
    list.textContent='Agenda indisponível no momento. Tente novamente ou entre em contato pelo WhatsApp.';
  }
});
