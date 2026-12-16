import {seed} from './content.mjs';
export async function connect(){
 const {default:pg}=await import('pg');
 if(!process.env.DATABASE_URL) throw new Error('DATABASE_URL no configurada');
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,max:5});
 await pool.query(`CREATE TABLE IF NOT EXISTS sheik_cms_content (
 id smallint PRIMARY KEY CHECK (id = 1),
 data jsonb NOT NULL,
 revision integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now()
 )`);
 await pool.query('INSERT INTO sheik_cms_content(id,data) VALUES(1,$1::jsonb) ON CONFLICT(id) DO NOTHING',[JSON.stringify(seed)]);
 return {
 async get(){return (await pool.query('SELECT data,revision,updated_at FROM sheik_cms_content WHERE id=1')).rows[0]},
 async save(data,revision){return (await pool.query('UPDATE sheik_cms_content SET data=$1::jsonb, revision=revision+1, updated_at=now() WHERE id=1 AND revision=$2 RETURNING data,revision,updated_at',[JSON.stringify(data),revision])).rows[0]},
 close:()=>pool.end()
 }
}
