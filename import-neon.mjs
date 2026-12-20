import {DatabaseSync,backup} from 'node:sqlite';
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {connectNeon,neonStore} from './neon-store.mjs';

if(existsSync('.env'))process.loadEnvFile();
const source=process.argv[2];
if(!source||!existsSync(source))throw new Error('Informe o caminho de uma cópia do banco da escola.');
const pool=connectNeon();
const dir=mkdtempSync(join(tmpdir(),'fm-import-'));
const file=join(dir,'school.sqlite');
try{
  const db=new DatabaseSync(source,{readOnly:true});
  try{
    if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw new Error('Banco inválido.');
    db.prepare('SELECT id,name,email,progress FROM students LIMIT 1').get();
    await backup(db,file);
  }finally{db.close();}
  const copy=new DatabaseSync(file);
  try{copy.exec('DELETE FROM sessions; DELETE FROM links;');}finally{copy.close();}
  const store=await neonStore(pool);
  const bytes=readFileSync(file);
  const result=await store.set('school',bytes,{onlyIfNew:true});
  if(!result.modified)throw new Error('Já existe um banco no destino. Nada foi substituído.');
  if(!bytes.equals(await store.get('school')))throw new Error('Não foi possível confirmar a cópia.');
  console.log('Cópia verificada no Neon. Entre novamente com sua conta.');
}finally{
  rmSync(dir,{recursive:true,force:true});
  await pool.end();
}
