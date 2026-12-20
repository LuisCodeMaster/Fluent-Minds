import pg from 'pg';

export function connectNeon(connectionString=process.env.DATABASE_URL){
  if(!connectionString)throw new Error('Configure DATABASE_URL no serviço privado.');
  const url=new URL(connectionString);
  if(!['postgres:','postgresql:'].includes(url.protocol))throw new Error('Use a URL PostgreSQL do Neon.');
  url.searchParams.set('sslmode','verify-full');
  const pool=new pg.Pool({connectionString:url.href,max:4,connectionTimeoutMillis:10000,idleTimeoutMillis:30000});
  pool.on('error',err=>console.error('Conexão PostgreSQL interrompida:',err.code));
  return pool;
}

// Same snapshot format as Netlify Blobs; version guards concurrent writes.
export async function neonStore(pool){
  await pool.query(`CREATE TABLE IF NOT EXISTS fm_snapshots (
    name text PRIMARY KEY, data bytea NOT NULL, version bigint NOT NULL DEFAULT 1,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  async function getWithMetadata(key){
    const {rows:[row]}=await pool.query('SELECT data, version FROM fm_snapshots WHERE name=$1',[key]);
    return row?{data:row.data,etag:String(row.version)}:null;
  }
  return {
    getWithMetadata,
    async get(key){return (await getWithMetadata(key))?.data;},
    async set(key,bytes,condition={}){
      const params=[key,Buffer.from(bytes)];
      let sql;
      if(condition.onlyIfMatch){
        sql='UPDATE fm_snapshots SET data=$2, version=version+1, updated_at=now() WHERE name=$1 AND version=$3';
        params.push(condition.onlyIfMatch);
      }else{
        if(key==='school'&&!condition.onlyIfNew)throw new Error('Versão do banco obrigatória.');
        sql=`INSERT INTO fm_snapshots(name,data) VALUES ($1,$2) ON CONFLICT(name) `+
          (condition.onlyIfNew?'DO NOTHING':'DO UPDATE SET data=excluded.data,version=fm_snapshots.version+1,updated_at=now()');
      }
      const result=await pool.query(sql,params);
      return {modified:result.rowCount===1};
    }
  };
}
