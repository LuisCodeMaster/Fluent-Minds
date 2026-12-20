const cacheName='fm-public-v12';
const assets=['/','/site.js','/school.js','/academy.js','/staff.js','/qrcode.js','/voice.js','/portal.js','/office.js','/learn.js','/words.js','/style.css','/school.css','/academy.css','/portal.css','/home.css','/Image/aluna.jpg','/Image/fluent.svg','/Image/1.jpg','/Image/oliver.svg','/jakarta.woff2','/media/icon.png','/media/hello.mp3'];
assets.push('/Image/ingles-online.jpg','/index.html','/aulas.html','/teste.html','/assets/perfil.js','/assets/escola.js','/assets/app.js','/assets/styles.css',
  '/assets/image/professor.jpg','/assets/image/logo-completo.png','/assets/fonts/fraunces-normal-latin.woff2',
  '/assets/fonts/fraunces-italic-latin.woff2','/assets/fonts/instrument-sans-normal-latin.woff2');
assets.push('/assets/clips.js','/assets/audio.js','/manifest.webmanifest','/guia.txt','/exercicios.txt');
const packs=['af_heart','am_michael','bf_emma','bm_george'].map(v=>`/media/${v}.mp3`);
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>
  cache.addAll(assets.map(path=>new Request(path,{cache:'reload'})))
)));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([
  ...[1,2,3,4,5,6,7,8,9,10,11].map(version=>caches.delete('fm-public-v'+version)), self.clients.claim()
])));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==location.origin||!assets.includes(url.pathname)&&!packs.includes(url.pathname))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    if(packs.includes(url.pathname)){
      const saved=await cache.match(url.pathname);
      if(saved)return saved;
    }
    try{
      const response=await fetch(event.request);
      if(response.status===200)await cache.put(url.pathname,response.clone());
      return response;
    }catch{return (await cache.match(url.pathname))||Response.error();}
  })());
});
