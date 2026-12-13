/* Minimal Supabase stand-in for the sync tests: anonymous auth, the PostgREST calls Bloomie uses, and the same rules as supabase/schema.sql. */
// Minimal Supabase stand-in: auth (anonymous), PostgREST subset, RPCs with the same rules as supabase/schema.sql
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const ROOT=require('path').join(__dirname,'..','..');
const db={spaces:{},members:new Set(),partners:new Set(),entries:{},shared:{},invites:{}};
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const b64u=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
function mkSession(){const id=crypto.randomUUID(),exp=Math.floor(Date.now()/1000)+86400*365;
  const at=[b64u({alg:'HS256',typ:'JWT'}),b64u({sub:id,role:'authenticated',aud:'authenticated',exp,is_anonymous:true}),'sig'].join('.');
  return{access_token:at,token_type:'bearer',expires_in:86400*365,expires_at:exp,refresh_token:crypto.randomUUID(),user:{id,aud:'authenticated',role:'authenticated',is_anonymous:true,app_metadata:{},user_metadata:{},created_at:new Date().toISOString()}}}
const uidOf=req=>{const a=(req.headers.authorization||'').replace('Bearer ','').split('.');try{return JSON.parse(Buffer.from(a[1],'base64url')).sub}catch(e){return null}};
const isMember=(sid,u)=>db.members.has(sid+'|'+u), isPartner=(sid,u)=>db.partners.has(sid+'|'+u);
const err=(res,msg,code=400)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify({code:'P0001',message:msg,details:null,hint:null}))};
const ok=(res,body,code=200,extra={})=>{res.writeHead(code,Object.assign({'content-type':'application/json'},extra));res.end(body===undefined?'':JSON.stringify(body))};
const stats={reqs:0};
function rpc(name,a,u,res){
  if(!u)return err(res,'not signed in',401);
  if(name==='open_space'){if((a.p_secret||'').length<32)return err(res,'secret too short');
    const h=sha(a.p_secret);if(!db.spaces[a.p_id])db.spaces[a.p_id]={h};if(db.spaces[a.p_id].h!==h)return err(res,'wrong recovery code');db.members.add(a.p_id+'|'+u);return ok(res,null)}
  if(name==='join_space'){const sp=db.spaces[a.p_id];if(!sp||sp.h!==sha(a.p_secret))return err(res,'unknown recovery code');db.members.add(a.p_id+'|'+u);return ok(res,null)}
  if(name==='create_invite'){if(!isMember(a.p_space,u))return err(res,'not a member');
    for(const c of Object.keys(db.invites))if(db.invites[c].space===a.p_space&&!db.invites[c].used)delete db.invites[c];
    const al='ABCDEFGHJKMNPQRSTUVWXYZ23456789';let c='';for(let i=0;i<8;i++)c+=al[crypto.randomInt(31)];db.invites[c]={space:a.p_space,used:null,exp:Date.now()+48*3600e3};return ok(res,c)}
  if(name==='redeem_invite'){const c=String(a.p_code||'').replace(/[^A-Za-z0-9]/g,'').toUpperCase();const inv=db.invites[c];
    if(!inv||inv.used||inv.exp<Date.now())return err(res,'invalid or expired code');
    db.partners.add(inv.space+'|'+u);inv.used=u;return ok(res,inv.space)}
  return err(res,'unknown function',404);
}
function eq(q,k){const v=q.get(k);return v&&v.startsWith('eq.')?v.slice(3):null}
const srv=http.createServer((req,res)=>{
  stats.reqs++;
  const url=new URL(req.url,'http://x'),u=uidOf(req);let body='';
  req.on('data',d=>body+=d);req.on('end',()=>{
    const j=()=>{try{return JSON.parse(body||'null')}catch(e){return null}};
    if(url.pathname==='/config.js'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(`window.BLOOMIE_CONFIG={supabaseUrl:'http://localhost:${srv.address().port}',anonKey:'anon-test-key'};`)}
    if(url.pathname==='/auth/v1/signup'&&req.method==='POST')return ok(res,mkSession());
    if(url.pathname==='/auth/v1/token')return ok(res,mkSession());
    if(url.pathname.startsWith('/auth/v1/user'))return ok(res,{id:u});
    if(url.pathname.startsWith('/rest/v1/rpc/'))return rpc(url.pathname.split('/').pop(),j()||{},u,res);
    if(url.pathname.startsWith('/rest/v1/')){
      const tbl=url.pathname.split('/').pop(),q=url.searchParams,sid=eq(q,'space_id');
      if(!u)return err(res,'jwt required',401);
      if(tbl==='entries'){
        if(req.method==='GET'){if(!sid||!isMember(sid,u))return ok(res,[]);
          let rows=Object.entries(db.entries).filter(([k])=>k.startsWith(sid+'|')).map(([,v])=>v);
          const r=req.headers.range;if(r){const[a,b]=r.split('-').map(Number);rows=rows.slice(a,b+1)}return ok(res,rows)}
        if(req.method==='POST'){const rows=[].concat(j());for(const r of rows){if(!isMember(r.space_id,u))return err(res,'new row violates row-level security policy',403);
          db.entries[r.space_id+'|'+r.k]={k:r.k,ct:r.ct,iv:r.iv,deleted:!!r.deleted,ts:r.ts,space_id:r.space_id}}return ok(res,undefined,201)}
        if(req.method==='DELETE'){if(sid&&isMember(sid,u))for(const k of Object.keys(db.entries))if(k.startsWith(sid+'|'))delete db.entries[k];return ok(res,undefined,204)}
      }
      if(tbl==='shared'){
        if(req.method==='GET'){const r=db.shared[sid];return ok(res,r&&(isMember(sid,u)||isPartner(sid,u))?[r]:[])}
        if(req.method==='POST'){const r=j();if(!isMember(r.space_id,u))return err(res,'row-level security',403);db.shared[r.space_id]={payload:r.payload,updated_at:r.updated_at};return ok(res,undefined,201)}
        if(req.method==='DELETE'){if(sid&&isMember(sid,u))delete db.shared[sid];return ok(res,undefined,204)}
      }
      if(tbl==='space_partners'){
        const mine=[...db.partners].filter(x=>x.startsWith(sid+'|')&&(isMember(sid,u)||x.endsWith('|'+u)));
        if(req.method==='HEAD'||req.method==='GET'){return ok(res,req.method==='HEAD'?undefined:mine.map(x=>({user_id:x.split('|')[1]})),200,{'content-range':`0-${Math.max(0,mine.length-1)}/${mine.length}`})}
        if(req.method==='DELETE'){const only=eq(q,'user_id');mine.forEach(x=>{if(!only||x.endsWith('|'+only))db.partners.delete(x)});return ok(res,undefined,204)}
      }
      return err(res,'unsupported '+tbl,404);
    }
    // static
    let f=url.pathname==='/'?'/index.html':url.pathname;const fp=path.join(ROOT,decodeURIComponent(f));
    if(!fp.startsWith(ROOT)||!fs.existsSync(fp)||fs.statSync(fp).isDirectory()){res.writeHead(404);return res.end('nf')}
    const ext=path.extname(fp);res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png'}[ext]||'text/plain'});res.end(fs.readFileSync(fp));
  });
});
module.exports={srv,db};
if(require.main===module)srv.listen(0,()=>console.log(srv.address().port));
