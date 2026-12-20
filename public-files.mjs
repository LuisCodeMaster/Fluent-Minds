export const files=['index.html','site.js','school.js','style.css','school.css','academy.css','academy.js','voice.js','staff.js','qrcode.js','jakarta.woff2','Image/flags.png','Image/aula.svg','Image/1.jpg','Image/oliver.svg','guia.txt','exercicios.txt','words.js','portal.js','portal.css','learn.js','office.js','sw.js','manifest.webmanifest','media/icon.png','LICENSE-QR.txt','OFL.txt','web-llm.js',
  'home.css','serif.woff2','serif-license.txt','Image/aluna.jpg','Image/marca.png','Image/fluent.svg','Image/social.jpg','robots.txt','media/hello.mp3',
  ...['A1','A2','B1','B2','C1','C2'].flatMap(id=>[`media/${id}.pdf`,`media/${id}.mp4`])];
files.push('Image/ingles-online.jpg','aulas.html','teste.html','assets/app.js','assets/perfil.js','assets/styles.css','assets/escola.js',
  ...['fraunces-normal','fraunces-italic','instrument-sans-normal'].flatMap(font=>
    ['latin','latin-ext'].map(range=>`assets/fonts/${font}-${range}.woff2`)),
  'assets/fonts/OFL-Fraunces.txt','assets/fonts/OFL-InstrumentSans.txt',
  ...['favicon.svg','favicon-32.png','favicon-64.png','apple-touch-icon.png','logo-flags.png',
    'logo-completo.png','og-fluentminds.jpg','professor.jpg','professor-placeholder.svg'].map(name=>'assets/image/'+name));
files.push('assets/clips.js','assets/audio.js',...['af_heart','am_michael','bf_emma','bm_george'].map(v=>`media/${v}.mp3`));
files.push('plus.js','plus.css','assets/catalog.js','assets/dictionary.json','assets/freedict-license.txt','assets/practice-words.json',
  'blog.html','viagens.html','carreira.html','tecnologia.html','negocios.html',
  ...Array.from({length:60},(_,i)=>`media/lessons/${i}.mp4`));
export const source=file=>file==='web-llm.js'?'node_modules/@mlc-ai/web-llm/lib/index.js':file;
export const csp="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co https://raw.githubusercontent.com; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
