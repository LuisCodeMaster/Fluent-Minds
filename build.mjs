import {mkdirSync,copyFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {files,source,csp} from './public-files.mjs';
for(const file of files) {
  mkdirSync('dist/'+dirname(file),{recursive:true});
  copyFileSync(source(file),'dist/'+file);
}
writeFileSync('dist/_headers',`/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  Referrer-Policy: same-origin
/sw.js
  Cache-Control: no-cache
`);
