import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {renderSite,validate,fields} from './content.mjs';
import {connect} from './db.mjs';
const digest=v=>createHash('sha256').update(v).digest();
const expires=8*60*60*1000;
const maxBody=40*1024*1024;
const files={'/admin':'admin.html','/admin.js':'admin.js','/admin.css':'admin.css'};
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',jpg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif'};
export function createServer(db,{password,secure=true}){
 if(typeof password!=='string'||password.length<12||password.startsWith('CHANGE_TO'))throw new Error('Configure ADMIN_PASSWORD com pelo menos 12 caracteres');
 const sessions=new Map();const attempts=new Map();const passHash=digest(password);
 const cookie=(token,age)=>'sheik_session='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':'');
 const server=http.createServer(async(req,res)=>{
 const send=(status,body,type='application/json; charset=utf-8',headers={})=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",...headers});res.end(typeof body==='string'||Buffer.isBuffer(body)?body:JSON.stringify(body))};
 const path=new URL(req.url,'http://localhost').pathname;
 const now=Date.now();for(const [k,v] of sessions)if(v.until<now)sessions.delete(k);for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);
 const token=(req.headers.cookie||'').match(/(?:^|;\s*)sheik_session=([a-f0-9]{64})(?:;|$)/)?.[1];const session=sessions.get(token);
 const body=async(limit=maxBody)=>{let chunks=[],n=0;for await(const c of req){n+=c.length;if(n>limit)throw new Error('Solicitação muito grande');chunks.push(c)}return JSON.parse(Buffer.concat(chunks).toString('utf8'))};
 try{
 if(req.method==='GET'&&path==='/health'){await db.get();return send(200,{status:'ok'})}
 if(req.method==='GET'&&(path==='/'||path==='/index.html'))return send(200,renderSite((await db.get()).data),'text/html; charset=utf-8');
 if(req.method==='GET'&&(files[path]||/^\/media\/[a-f0-9]{18}\.(jpg|png|webp|gif)$/.test(path))){
 const filename=files[path]||path.slice(1);const content=await readFile(new URL('./public/'+filename,import.meta.url));return send(200,content,mime[filename.split('.').pop()]);
 }
 if(path==='/api/login'&&req.method==='POST'){
 if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{error:'Use JSON'});
 const ip=req.socket.remoteAddress;const a=attempts.get(ip)||{n:0,until:now+15*60*1000};if(a.n>=8)return send(429,{error:'Muitas tentativas. Tente novamente em 15 minutos.'});
 const v=await body(4096);if(typeof v.password!=='string'||!timingSafeEqual(digest(v.password),passHash)){a.n++;attempts.set(ip,a);return send(401,{error:'Senha incorreta'})}
 attempts.delete(ip);if(token)sessions.delete(token);
 const key=randomBytes(32).toString('hex');const csrf=randomBytes(32).toString('hex');sessions.set(key,{csrf,until:now+expires});return send(200,{csrf},undefined,{'Set-Cookie':cookie(key,expires/1000)})
 }
 if(path.startsWith('/api/')){
 if(!session)return send(401,{error:'Faça login'});
 if(req.method!=='GET'&&req.headers['x-csrf-token']!==session.csrf)return send(403,{error:'Sessão inválida'});
 if(path==='/api/session'&&req.method==='GET')return send(200,{csrf:session.csrf});
 if(path==='/api/logout'&&req.method==='POST'){sessions.delete(token);return send(200,{ok:true},undefined,{'Set-Cookie':cookie('',0)})}
 if(path==='/api/content'&&req.method==='GET')return send(200,{...await db.get(),fields});
 const productPath=path.match(/^\/api\/products\/([a-zA-Z0-9_-]{1,80})$/);
 if(productPath && req.method==='DELETE'){
   const current=await db.get();
   const conflict=()=>send(409,{error:'O catálogo mudou. Copie suas alterações e recarregue a página.'});
   if(req.headers['x-content-revision']!==String(current.revision))return conflict();
   const products=current.data.products.filter(p=>p.id!==productPath[1]);
   if(products.length===current.data.products.length)return send(404,{error:'Produto não encontrado.'});
   const saved=await db.save({...current.data,products},current.revision);
   return saved?send(200,{revision:saved.revision}):conflict();
 }
 if(path==='/api/content'&&req.method==='PUT'){
 let v,data;try{v=await body();if(!Number.isSafeInteger(v.revision))throw Error('Revisão inválida');data=validate(v.data)}catch(e){return send(400,{error:e instanceof SyntaxError?'JSON inválido':e.message})}
 const saved=await db.save(data,v.revision);return saved?send(200,saved):send(409,{error:'Outro administrador publicou alterações. Recarregue a página antes de publicar.'})
 }
 }
 return send(404,{error:'Não encontrado'});
 }catch(e){console.error('Erro ao processar solicitação:',e.code||e.name);return send(503,{error:'Serviço temporariamente indisponível. Verifique a conexão com o PostgreSQL.'})}
 });
 return server
}
if(process.argv[1]&&new URL('file://'+process.argv[1]).href===import.meta.url){
 try{const db=await connect();const server=createServer(db,{password:process.env.ADMIN_PASSWORD,secure:process.env.COOKIE_SECURE!=='false'});server.listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1',()=>console.log('Sheik Biju disponível na porta '+(process.env.PORT||3000)));}
 catch(e){console.error('Não foi possível iniciar Sheik Biju:',e.code||e.message);process.exit(1)}
}
