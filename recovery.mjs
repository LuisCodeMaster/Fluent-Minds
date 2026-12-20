import {DatabaseSync} from 'node:sqlite';
import {copyFileSync,constants,unlinkSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export function verifyBackup(file){
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||
       db.prepare('PRAGMA foreign_key_check').get())throw Error('Backup inconsistente.');
    for(const table of ['students','teacher','sessions','links','classes','rewards','billing'])
      db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get();
    if(db.prepare('SELECT 1 FROM students WHERE NOT json_valid(progress)').get())
      throw Error('Progresso inválido.');
    return db.prepare('SELECT count(*) AS alunos FROM students').get();
  }finally{db.close();}
}

export function restore(file,destination){
  verifyBackup(file);
  copyFileSync(file,destination,constants.COPYFILE_EXCL);
  try{
    const db=new DatabaseSync(destination);
    try{db.exec('BEGIN; DELETE FROM sessions; DELETE FROM links; COMMIT;');}
    finally{db.close();}
    return verifyBackup(destination);
  }catch(error){unlinkSync(destination);throw error;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [, ,file,destination]=process.argv;
  if(!file)throw Error('Uso: node recovery.mjs backup.sqlite [novo-arquivo.sqlite]');
  console.log(destination?restore(file,destination):verifyBackup(file));
}
