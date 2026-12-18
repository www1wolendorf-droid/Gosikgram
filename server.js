// Запуск: node server.js  →  http://localhost:3000
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000,DB=path.join(__dirname,'data.json');
let db={users:{},tokens:{},inbox:{}},ver=Date.now(),dirty=false;const seen={};
if(fs.existsSync(DB))db=JSON.parse(fs.readFileSync(DB,'utf8'));
setInterval(()=>{if(dirty){dirty=false;fs.writeFileSync(DB,JSON.stringify(db))}},2000);
const str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const img=v=>typeof v==='string'&&/^data:image\/[a-z]+;base64,[A-Za-z0-9+\/=]+$/.test(v)&&v.length<300000?v:'';

const arr=(v,n)=>Array.isArray(v)?v.slice(0,n):[];
const num=v=>Number.isFinite(v)?v:0;
const TYPES={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov','video/3gpp':'3gp','audio/mpeg':'mp3','audio/mp4':'m4a','audio/ogg':'ogg','audio/wav':'wav','audio/webm':'weba','audio/aac':'aac'};
const PHONE=/^\+?\d{10,15}$/;
const PVK=['phone','seen','ava','voice','msg','bd','bio','music'],PVV=['Все','Контакты','Никто'];
function okFor(u,k,v){const x=(u.priv||{})[k]||'Все';return v===u.phone||x==='Все'||(x==='Контакты'&&(u.contacts||[]).includes(v))}
function viewOf(u,v){const c=Object.assign({},u);if(!okFor(u,'ava',v))c.ava='';if(!okFor(u,'bd',v))c.bd='';if(!okFor(u,'bio',v))c.bio='';if(!okFor(u,'music',v))c.music='';c.hidePh=!okFor(u,'phone',v);c.can={msg:okFor(u,'msg',v)&&!(u.blk||[]).includes(v),voice:okFor(u,'voice',v)};delete c.priv;delete c.contacts;delete c.blk;return c}
function sync(b){
  const ph=str(b.phone,20);if(!PHONE.test(ph))return [400];
  if(db.tokens[ph]&&db.tokens[ph]!==b.token)return [403];
  const token=db.tokens[ph]||(db.tokens[ph]=crypto.randomUUID());
  const u=b.user||{},nu={phone:ph,name:str(u.name,40),last:str(u.last,40),user:str(u.user,32),bio:str(u.bio,140),ava:img(u.ava),bd:str(u.bd,12),priv:Object.fromEntries(PVK.map(k=>[k,PVV.includes((u.priv||{})[k])?u.priv[k]:'Все'])),contacts:arr(u.contacts,300).map(p=>str(p,20)),blk:arr(u.blk,300).map(p=>str(p,20)),ton:num(u.ton),music:str(u.music,60),win:{s:num((u.win||{}).s),t:num((u.win||{}).t)},
    bots:arr(u.bots,10).map(x=>({u:str(x&&x.u,32),n:str(x&&x.n,40),d:str(x&&x.d,200),c:arr(x&&x.c,20).map(p=>[str(p&&p[0],32),str(p&&p[1],300)])})),
    chans:arr(u.chans,5).map(x=>({u:str(x&&x.u,32),n:str(x&&x.n,60),d:str(x&&x.d,200),img:img(x&&x.img),posts:arr(x&&x.posts,30).map(p=>{const md=p&&p.media;return{t:str(p&&p.t,2000),time:str(p&&p.time,10),
      media:md&&/^\/media\/[\w.-]+$/.test(str(md.src,100))?{type:str(md.type,10),name:str(md.name,100),src:md.src}:undefined}})}))};
  if(JSON.stringify(db.users[ph])!==JSON.stringify(nu)){db.users[ph]=nu;ver++;dirty=true}
  if(b.online)seen[ph]=Date.now();
  for(const m of Array.isArray(b.out)?b.out:[]){
    if(!m||!(m.gid||PHONE.test(m.to)))continue;
    const md=m.media,media=md?{type:str(md.type,10),name:str(md.name,100),src:/^(data:|\/media\/[\w.-]+$)/.test(str(md.src,400000))?md.src:undefined}:undefined;
    for(const to of m.gid?Object.keys(db.tokens).filter(p=>p!==ph):[m.to]){
    const rc=db.users[to]||{};if((rc.blk||[]).includes(ph))continue;if(!m.gid){if(!okFor(rc,'msg',ph))continue;if(md&&md.type==='voice'&&!okFor(rc,'voice',ph))continue}
    const q=db.inbox[to]||(db.inbox[to]=[]);
    q.push({gid:num(m.gid)||undefined,gname:str(m.gname,40),topic:str(m.topic,40),from:viewOf(db.users[ph],to),t:str(m.t,4000),lab:str(m.lab,100)||undefined,time:str(m.time,10),media});
    if(q.length>200)q.shift();dirty=true;}
  }
  const inbox=db.inbox[ph]||[];if(inbox.length){delete db.inbox[ph];dirty=true}
  const ages={};for(const p in seen){if(db.users[p]&&!okFor(db.users[p],'seen',ph))continue;ages[p]=Date.now()-seen[p]}
  return [200,{token,ver,users:b.ver===ver?undefined:Object.fromEntries(Object.entries(db.users).map(([p,u])=>[p,viewOf(u,ph)])),seen:ages,inbox}];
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
  if(req.method==='POST'&&url.pathname==='/api/media'){
    const ph=url.searchParams.get('phone')||'',ext=TYPES[String(req.headers['content-type']).split(';')[0]];
    if(!PHONE.test(ph)||!db.tokens[ph]||db.tokens[ph]!==req.headers['x-token']){res.writeHead(403);return res.end()}
    if(!ext||+req.headers['content-length']>3e7){res.writeHead(400);return res.end()}
    const name=crypto.randomUUID()+'.'+ext,file=path.join(__dirname,'media_'+name),out=fs.createWriteStream(file);let size=0;
    req.on('data',c=>{size+=c.length;if(size>3e7){req.destroy();out.destroy();fs.unlink(file,()=>{})}});
    req.pipe(out);out.on('finish',()=>{res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({url:'/media/'+name}))});return;
  }
  const mm=/^\/media\/([0-9a-f-]{36}\.(\w+))$/.exec(url.pathname);
  if(mm){
    const file=path.join(__dirname,'media_'+mm[1]);if(!fs.existsSync(file)){res.writeHead(404);return res.end()}
    const size=fs.statSync(file).size,r=/bytes=(\d+)-(\d*)/.exec(req.headers.range||''),from=r?+r[1]:0,to=r&&r[2]?Math.min(+r[2],size-1):size-1;
    if(from>to){res.writeHead(416);return res.end()}
    const h={'Content-Type':Object.keys(TYPES).find(k=>TYPES[k]===mm[2]),'Content-Length':to-from+1,'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'};
    if(r)h['Content-Range']=`bytes ${from}-${to}/${size}`;res.writeHead(r?206:200,h);return fs.createReadStream(file,{start:from,end:to}).pipe(res);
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
    res.writeHead(200,{'Content-Type':f[1],'Cache-Control':'no-cache'});fs.createReadStream(p).pipe(res);
  }
}).listen(PORT,()=>console.log('Gosikgram: http://localhost:'+PORT));
