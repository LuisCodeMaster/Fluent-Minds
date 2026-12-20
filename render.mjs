import {connectNeon,neonStore} from './neon-store.mjs';
import {renderServer} from './render-server.mjs';

const pool=connectNeon();
const store=await neonStore(pool);
const server=renderServer(store,{origin:process.env.FM_ORIGIN,key:process.env.FM_PROXY_KEY});
server.listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('API Fluent Minds disponível.'));
process.on('SIGTERM',()=>server.close(()=>pool.end()));
