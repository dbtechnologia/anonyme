// File-backed Anonyme server. Posts, reactions, and replies live in repository data.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const root = __dirname;
const store = path.join(root, 'data', 'posts');
const boards = new Set(['tecnologia','criatividade','cotidiano','jogos','ideias','cultura']);
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
const locks = new Map();

function send(res,status,data,type='application/json; charset=utf-8') {
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(type.startsWith('application/json')?JSON.stringify(data):data);
}
async function readBody(req,max=20000) {
  let body='';
  for await (const chunk of req) { body+=chunk; if(body.length>max) throw Object.assign(new Error('Payload grande.'),{status:413}); }
  try { return JSON.parse(body); } catch { throw Object.assign(new Error('JSON inválido.'),{status:400}); }
}
async function listFiles(dir=store) {
  let entries; try { entries=await fs.readdir(dir,{withFileTypes:true}); } catch { return []; }
  const files=[];
  for(const entry of entries) { const file=path.join(dir,entry.name); if(entry.isDirectory()) files.push(...await listFiles(file)); else if(entry.name.endsWith('.json')) files.push(file); }
  return files;
}
async function allPosts(clientId='') {
  const posts=[];
  for(const file of await listFiles()) { try { const post=JSON.parse(await fs.readFile(file,'utf8')); const likedBy=post.likedBy||[]; posts.push({...post,viewerLiked:!!clientId&&likedBy.includes(clientId)}); delete posts.at(-1).likedBy; } catch {} }
  return posts.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
function postPath(post) { return path.join(store,post.createdAt.slice(0,4),post.createdAt.slice(5,7),post.board,`${post.id}.json`); }
async function findPost(id) {
  if(!/^[0-9a-f-]{36}$/i.test(id)) return null;
  for(const file of await listFiles()) if(path.basename(file)===`${id}.json`) return {file,post:JSON.parse(await fs.readFile(file,'utf8'))};
  return null;
}
async function changePost(id,change) {
  const previous=locks.get(id)||Promise.resolve(); let release;
  const current=new Promise(resolve=>release=resolve); locks.set(id,current);
  await previous;
  try {
    const found=await findPost(id); if(!found)return null;
    const post=change(found.post); const temp=`${found.file}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(temp,JSON.stringify(post,null,2)+'\n',{flag:'wx'}); await fs.rename(temp,found.file);
    return post;
  } finally { release(); if(locks.get(id)===current)locks.delete(id); }
}

const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  try {
    if(url.pathname==='/api/posts'&&req.method==='GET') return send(res,200,await allPosts(url.searchParams.get('clientId')||''));
    if(url.pathname==='/api/posts'&&req.method==='POST') {
      const data=await readBody(req); const board=String(data.board||''),title=String(data.title||'').trim(),body=String(data.body||'').trim();
      if(!boards.has(board)||!title||title.length>120||body.length>1200)return send(res,400,{error:'Revise a comunidade e os limites de texto.'});
      const createdAt=new Date().toISOString(),post={id:crypto.randomUUID(),board,title,body,createdAt,replies:[],likes:0,likedBy:[]};
      const folder=path.dirname(postPath(post));await fs.mkdir(folder,{recursive:true});await fs.writeFile(postPath(post),JSON.stringify(post,null,2)+'\n',{flag:'wx'});
      const response={...post,viewerLiked:false};delete response.likedBy;return send(res,201,response);
    }
    let match=url.pathname.match(/^\/api\/posts\/([0-9a-f-]{36})\/(likes|replies)$/i);
    if(match&&req.method==='POST') {
      const [,id,action]=match; const data=await readBody(req,5000);
      if(action==='likes') {
        const clientId=String(data.clientId||''); if(!/^[0-9a-f-]{36}$/i.test(clientId))return send(res,400,{error:'Identificador anônimo inválido.'});
        const post=await changePost(id,p=>{p.likedBy=p.likedBy||[];if(p.likedBy.includes(clientId))p.likedBy=p.likedBy.filter(x=>x!==clientId);else p.likedBy.push(clientId);p.likes=p.likedBy.length;return p;});
        return post?send(res,200,{likes:post.likes,viewerLiked:post.likedBy.includes(clientId)}):send(res,404,{error:'Publicação não encontrada.'});
      }
      const text=String(data.body||'').trim();if(!text||text.length>1200)return send(res,400,{error:'O comentário deve ter até 1.200 caracteres.'});
      const comment={id:crypto.randomUUID(),body:text,createdAt:new Date().toISOString()};
      const post=await changePost(id,p=>{p.replies=Array.isArray(p.replies)?p.replies:[];p.replies.push(comment);return p;});
      return post?send(res,201,{comment,replies:post.replies.length}):send(res,404,{error:'Publicação não encontrada.'});
    }
    if(url.pathname.startsWith('/api/')) return send(res,404,{error:'Rota não encontrada.'});
    const pathname=decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname);if(pathname==='/data'||pathname.startsWith('/data/'))return send(res,404,'Não encontrado.','text/plain; charset=utf-8');const target=path.resolve(root,'.'+pathname);
    if(!target.startsWith(root+path.sep))return send(res,403,'Acesso negado.','text/plain; charset=utf-8');
    const content=await fs.readFile(target);return send(res,200,content,mime[path.extname(target)]||'application/octet-stream');
  } catch(error) { return send(res,error.status||500,{error:error.status?error.message:'Erro interno ao salvar os dados.'}); }
});
const port=Number(process.env.PORT)||4173;
server.listen(port,'127.0.0.1',()=>console.log(`Anonyme disponível em http://127.0.0.1:${port}`));
