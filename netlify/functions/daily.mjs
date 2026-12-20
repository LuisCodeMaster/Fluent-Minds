import {getStore} from '@netlify/blobs';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {academy} from '../../academy.mjs';
import {pixGateway} from '../../pix.mjs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {sendReminders} from '../../mail.mjs';
import {callRender} from '../../render-proxy.mjs';
import {verifyBackup} from '../../recovery.mjs';
export const config={schedule:'0 12 * * *'};
export default async function daily(){
  if(process.env.FM_RENDER_URL || process.env.FM_PROXY_KEY){
    const response=await callRender('/daily',{});
    if(!response.ok)throw new Error(`Falha na rotina diária: ${response.status}`);
    return;
  }
  const store=getStore({name:'fm-school-v1',consistency:'strong'});
  return runDaily(store,process.env.URL);
}
export async function runDaily(store,origin){
  const saved=await store.getWithMetadata('school',{type:'arrayBuffer'});
  if(!saved)return;
  const bytes=saved.data;
  const dir=mkdtempSync(join(tmpdir(),'fm-daily-'));
  let db;
  try{
    const path=join(dir,'backup.sqlite');
    writeFileSync(path,Buffer.from(bytes));
    verifyBackup(path);
    await store.set('backup-'+new Date().getUTCDay(),bytes);
    db=new DatabaseSync(path);
    academy(db).renew();
    await pixGateway(db).reconcile();
    db.close();
    const next=readFileSync(path);
    if(!next.equals(Buffer.from(bytes))){
      const result=await store.set('school',next.buffer.slice(next.byteOffset,next.byteOffset+next.byteLength),{onlyIfMatch:saved.etag});
      if(!result.modified)throw new Error('A escola mudou durante a rotina. Execute novamente.');
    }
    db=new DatabaseSync(path,{readOnly:true});
    await sendReminders(db,origin);
  }finally{db?.close();rmSync(dir,{recursive:true,force:true});}
}
