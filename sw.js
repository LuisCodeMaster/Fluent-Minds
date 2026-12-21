const cacheName='fm-public-v15';
const base=new URL(self.registration.scope);
const local=path=>new URL(path.slice(1),base).href;
const assets=['/','/site.js','/school.js','/academy.js','/staff.js','/qrcode.js','/voice.js','/portal.js','/office.js','/learn.js','/words.js','/style.css','/school.css','/academy.css','/portal.css','/home.css','/Image/aluna.jpg','/Image/fluent.svg','/Image/1.jpg','/Image/oliver.svg','/jakarta.woff2','/media/icon.png','/media/hello.mp3'];
assets.push('/Image/ingles-online.jpg','/index.html','/aulas.html','/teste.html','/assets/perfil.js','/assets/escola.js','/assets/app.js','/assets/styles.css',
  '/assets/image/professor.jpg','/assets/image/logo-completo.png','/assets/fonts/fraunces-normal-latin.woff2',
  '/assets/fonts/fraunces-italic-latin.woff2','/assets/fonts/instrument-sans-normal-latin.woff2');
assets.push('/assets/clips.js','/assets/audio.js','/manifest.webmanifest','/guia.txt','/exercicios.txt');
assets.push('/plus.js','/plus.css','/assets/catalog.js','/assets/dictionary.json','/assets/freedict-license.txt','/blog.html','/viagens.html','/carreira.html','/tecnologia.html','/negocios.html');
const packs=['af_heart','am_michael','bf_emma','bm_george'].map(v=>`/media/${v}.mp3`);
assets.push('/assets/practice-words.json');
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>
  cache.addAll(assets.map(path=>new Request(local(path),{cache:'reload'})))
)));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([
  ...Array.from({length:14},(_,i)=>caches.delete('fm-public-v'+(i+1))), self.clients.claim()
])));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==location.origin||!url.pathname.startsWith(base.pathname))return;
  const path='/'+url.pathname.slice(base.pathname.length);
  if(/^\/media\/lessons\/(?:[0-9]|[1-3][0-9])\.mp4$/.test(path)){
    event.respondWith((async()=>{
      const saved=await (await caches.open('fm-lessons-v1')).match(url.href);
      if(!saved)return fetch(event.request);
      const range=/^bytes=(\d+)-(\d*)$/.exec(event.request.headers.get('Range')||'');
      if(!range)return saved;
      const blob=await saved.blob(),start=+range[1],end=Math.min(blob.size-1,range[2]?+range[2]:blob.size-1);
      if(start>end)return new Response(null,{status:416});
      return new Response(blob.slice(start,end+1),{status:206,headers:{'Content-Range':`bytes ${start}-${end}/${blob.size}`,'Content-Type':'video/mp4','Content-Length':end-start+1}});
    })());
    return;
  }
  if(!assets.includes(path)&&!packs.includes(path))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    if(packs.includes(path)){
      const saved=await cache.match(url.pathname);
      if(saved)return saved;
    }
    try{
      const response=await fetch(event.request);
      if(response.status===200&&!url.search)await cache.put(url.pathname,response.clone()).catch(()=>{});
      return response;
    }catch{return (await cache.match(url.pathname))||Response.error();}
  })());
});
self.addEventListener('push',event=>event.waitUntil(self.registration.showNotification('Fluent Minds',{
  body:event.data?.text(),icon:local('/media/icon.png'),tag:'fm-study'
})));
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(self.clients.openWindow(local('/index.html#aluno')));
});
