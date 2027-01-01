'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os');
const {randomInt,randomBytes}=require('node:crypto');
const {privateIP}=require('./life.cjs');
function networks(){
  return Object.entries(os.networkInterfaces()).flatMap(([name,all])=>
    all.filter(a=>!a.internal&&privateIP(a.address)).map(a=>({name,ip:a.address})));
}
// One paired browser, on an explicitly selected interface. There is no file
// router and the browser cannot send commands to the PC other than returning.
function createScreen({current,pack,away,available=networks,now=Date.now}){
  let room;
  const view=()=>({networks:available(),session:room?{
    url:room.url,code:room.paired?'':room.code,deadline:room.deadline,
    status:room.live?'away':room.paired?'loading':'waiting'
  }:null});
  function stop(){
    if(!room)return;
    const old=room;room=null;
    clearInterval(old.check);old.server.close();old.server.closeAllConnections?.();
    if(old.live)away(false);
  }
  function gesture(clip){
    if(!room?.live)return false;
    room.clip=clip;room.rev++;return true;
  }
  async function start(ip){
    if(room)throw Error('已有接力会话');
    if(!current())throw Error('请先选择内置主宠，并恢复桌宠显示');
    if(!available().some(n=>n.ip===ip))throw Error('请选择已连接的局域网网卡');
    const r=room={paired:false,live:false,code:String(randomInt(100000,1000000)),attempts:0,
      token:randomBytes(24).toString('hex'),deadline:now()+120000,rev:0,clip:''};
    const server=r.server=http.createServer({requestTimeout:5000,headersTimeout:4500},async(req,res)=>{
      const send=(status,mime,obj)=>{
        if(res.destroyed)return;
        res.writeHead(status,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store',
          'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
          'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; frame-ancestors 'none'"});
        res.end(obj);
      };
      const json=(status,o)=>send(status,'application/json',JSON.stringify(o));
      const deny=()=>json(403,{});
      try{
        if(room!==r||req.headers.host!==r.host||now()>r.deadline||req.headers['transfer-encoding']||
          Number(req.headers['content-length']||0)!==0 || req.headers.origin&&req.headers.origin!==r.url)return deny();
        if(req.method==='GET'){
          if(req.url==='/')return send(200,'text/html',await fs.promises.readFile(path.join(__dirname,'receiver.html')));
          if(req.url==='/shore-tokens.css')return send(200,'text/css',await fs.promises.readFile(path.join(__dirname,'shore-tokens.css')));
          if(req.url==='/receiver.js')return send(200,'text/javascript',await fs.promises.readFile(path.join(__dirname,'receiver.js')));
          if(req.url==='/avatar.js')return send(200,'text/javascript',await fs.promises.readFile(path.join(__dirname,'../vendor/bot-avatar.js')));
        }
        if(req.method!=='POST')return deny();
        if(req.url==='/pair'&&!r.paired&&r.attempts<5){
          r.attempts++;
          if(req.headers['x-code']!==r.code){
            if(r.attempts===5)r.deadline=0;
            return deny();
          }
          r.paired=true;r.deadline=now()+60000;
          return json(200,{token:r.token});
        }
        if(!r.paired||req.headers['x-screen']!==r.token)return deny();
        if(req.url==='/return'){
          json(200,{});res.once('finish',()=>{if(room===r)stop()});return;
        }
        const pet=current();
        if(!pet)return deny();
        if(req.url==='/state'){
          if(r.live)r.deadline=now()+18000;
          return json(200,{id:pet.id,name:pet.name,clip:r.clip,rev:r.rev});
        }
        if(req.url==='/pack'){
          if(req.headers['x-actor']!==pet.id)return deny();
          const source=await pack(pet.id);
          if(r!==room)return deny();
          return send(200,'application/json',source);
        }
        if(req.url==='/ready'){
          if(!r.live){r.live=true;away(true)}
          r.deadline=now()+18000;
          return json(200,{});
        }
        deny();
      }catch{json(500,{})}
    });
    server.maxConnections=12;
    try{
      await new Promise((resolve,reject)=>{
        server.once('error',reject);
        server.listen(0,ip,resolve);
      });
      if(room!==r){server.close();return}
      r.host=ip+':'+server.address().port;r.url='http://'+r.host;
      r.check=setInterval(()=>{if(room===r&&(now()>r.deadline||!current()))stop()},1000);
      r.check.unref?.();
    }catch{if(room===r)stop();throw Error('无法打开接力地址，请检查所选网卡。')}
  }
  return {view,start,stop,gesture,get active(){return !!room?.live}};
}
module.exports={createScreen,networks};

