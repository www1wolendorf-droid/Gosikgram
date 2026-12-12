// Запуск: node server.js  →  http://localhost:3000
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000,DB=path.join(__dirname,'data.json');
let db={users:{},tokens:{},inbox:{}},ver=Date.now(),dirty=false;const seen={};
if(fs.existsSync(DB))db=JSON.parse(fs.readFileSync(DB,'utf8'));
setInterval(()=>{if(dirty){dirty=false;fs.writeFileSync(DB,JSON.stringify(db))}},2000);
const str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const img=v=>typeof v==='string'&&/^data:image\/[a-z]+;base64,[A-Za-z0-9+\/=]+$/.test(v)&&v.length<300000?v:'';

const num=v=>Number.isFinite(v)?v:0;
const PHONE=/^\+?\d{10,15}$/;
function sync(b){
  const ph=str(b.phone,20);if(!PHONE.test(ph))return [400];
  if(db.tokens[ph]&&db.tokens[ph]!==b.token)return [403];
  const token=db.tokens[ph]||(db.tokens[ph]=crypto.randomUUID());
  const u=b.user||{},nu={phone:ph,name:str(u.name,40),last:str(u.last,40),user:str(u.user,32),bio:str(u.bio,140),ava:img(u.ava),bd:str(u.bd,12),ton:num(u.ton),music:str(u.music,60),win:{s:num((u.win||{}).s),t:num((u.win||{}).t)}};
  if(JSON.stringify(db.users[ph])!==JSON.stringify(nu)){db.users[ph]=nu;ver++;dirty=true}
  if(b.online)seen[ph]=Date.now();
  for(const m of Array.isArray(b.out)?b.out:[]){
    if(!m||!(m.gid||PHONE.test(m.to)))continue;
    const md=m.media,media=md?{type:str(md.type,10),name:str(md.name,100),src:str(md.src,400000).startsWith('data:')?md.src:undefined}:undefined;
    for(const to of m.gid?Object.keys(db.tokens).filter(p=>p!==ph):[m.to]){
    const q=db.inbox[to]||(db.inbox[to]=[]);
    q.push({gid:num(m.gid)||undefined,gname:str(m.gname,40),topic:str(m.topic,40),from:db.users[ph],t:str(m.t,4000),lab:str(m.lab,100)||undefined,time:str(m.time,10),media});
    if(q.length>200)q.shift();dirty=true;}
  }
  const inbox=db.inbox[ph]||[];if(inbox.length){delete db.inbox[ph];dirty=true}
  const ages={};for(const p in seen)ages[p]=Date.now()-seen[p];
  return [200,{token,ver,users:b.ver===ver?undefined:db.users,seen:ages,inbox}];
}

const png='image/png',FILES={'/':['index.html','text/html; charset=utf-8'],'/manifest.json':['manifest.json','application/manifest+json'],'/sw.js':['sw.js','text/javascript'],'/icon-192.png':['icon-192.png',png],'/icon-512.png':['icon-512.png',png],'/icon-mask.png':['icon-mask.png',png],'/.well-known/assetlinks.json':['assetlinks.json','application/json']};
http.createServer((req,res)=>{
  const url=new URL(req.url,'http://x'),mp=p=>path.join(__dirname,'music_'+p.replace('+',''));
  if(req.method==='POST'&&url.pathname==='/api/music'){
    const ph=url.searchParams.get('phone')||'',chunks=[];let size=0;
    if(!PHONE.test(ph)||!db.tokens[ph]||db.tokens[ph]!==req.headers['x-token']){res.writeHead(403);return res.end()}
    req.on('data',c=>{size+=c.length;if(size>8e6)req.destroy();else chunks.push(c)});
    req.on('end',()=>{fs.writeFileSync(mp(ph),Buffer.concat(chunks));res.end('ok')});return;
  }
  if(url.pathname.startsWith('/music/')){
    let ph='';try{ph=decodeURIComponent(url.pathname.slice(7))}catch(e){}
    if(!PHONE.test(ph)||!fs.existsSync(mp(ph))){res.writeHead(404);return res.end()}
    res.writeHead(200,{'Content-Type':'audio/mpeg','X-Content-Type-Options':'nosniff'});return fs.createReadStream(mp(ph)).pipe(res);
  }
  if(req.method==='POST'&&req.url==='/api/sync'){
    const chunks=[];let size=0;
    req.on('data',c=>{size+=c.length;if(size>2e6)req.destroy();else chunks.push(c)});
    req.on('end',()=>{let r;try{r=sync(JSON.parse(Buffer.concat(chunks)))}catch(e){r=[400]}
      res.writeHead(r[0],{'Content-Type':'application/json'});res.end(JSON.stringify(r[1]||{}))});
  }else{
    const f=FILES[req.url.split('?')[0]],p=f&&path.join(__dirname,f[0]);
    if(!p||!fs.existsSync(p)){res.writeHead(404);return res.end()}
    res.writeHead(200,{'Content-Type':f[1]});fs.createReadStream(p).pipe(res);
  }
}).listen(PORT,()=>console.log('Gosikgram: http://localhost:'+PORT));
