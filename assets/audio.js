window.fmVoiceEnabled=true;
const fmVoice=(()=>{
  const names={af_heart:'EUA · Feminina',am_michael:'EUA · Masculina',bf_emma:'Reino Unido · Feminina',bm_george:'Reino Unido · Masculina'};
  const speeds=[0.7,0.85,1,1.15];
  const selected=()=>Object.hasOwn(names,localStorage.fmVoice)?localStorage.fmVoice:'af_heart';
  const rate=()=>speeds.includes(+localStorage.fmSpeed)?+localStorage.fmSpeed:1;
  const lang=()=>selected()[0]==='a'?'en-US':'en-GB';
  let current,serial=0;
  function stop(){
    serial++;
    window.speechSynthesis?.cancel();
    if(current){
      current.player?.pause();
      if(current.url)URL.revokeObjectURL(current.url);
      current.button?.classList.remove('is-speaking');
      current=undefined;
    }
  }
  const packs=new Map();
  async function load(name){
    if(!packs.has(name)){
      packs.set(name,fetch('media/'+name+'.mp3').then(async response=>{
        if(!response.ok)throw Error();
        const blob=await response.blob();
        if(blob.size!==fmClips.voices[name].at(-1))throw Error();
        return blob;
      }).catch(err=>{packs.delete(name);throw err;}));
    }
    return packs.get(name);
  }
  async function play(text,button,fallback){
    const same=current?.button===button&&current?.text===text;
    stop();
    if(same)return;
    const n=serial,name=selected();
    const clip=current={text,button};
    button?.classList.add('is-speaking');
    try{
      const index=fmClips.texts.indexOf(text);
      if(index<0)throw Error();
      const blob=await load(name);
      if(n!==serial)return;
      const offsets=fmClips.voices[name];
      clip.url=URL.createObjectURL(blob.slice(offsets[index],offsets[index+1],'audio/mpeg'));
      const audio=clip.player=new Audio(clip.url);
      audio.playbackRate=rate();
      audio.onended=()=>{if(n===serial)stop();};
      await audio.play();
    }catch{
      if(n!==serial)return;
      stop();
      fallback();
    }
  }
  function settings(host){
    const box=document.createElement('div');
    box.className='speech-options';
    box.innerHTML=`<label>Voz<select>${Object.entries(names).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label>
      <label>Velocidade<select>${speeds.map(v=>`<option value="${v}">${String(v).replace('.',',')}×</option>`).join('')}</select></label>`;
    const [voice,speed]=box.querySelectorAll('select');
    voice.value=selected();speed.value=rate();
    voice.onchange=()=>{stop();localStorage.fmVoice=voice.value;};
    speed.onchange=()=>{stop();localStorage.fmSpeed=speed.value;};
    host.prepend(box);
  }
  addEventListener('pagehide',stop);
  return {play,stop,lang,rate,settings,preload:()=>load(selected())};
})();
