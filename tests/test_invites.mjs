import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=src('convite-comunidade/index.html');
const adminHtml=src('convite-comunidade/admin.html');
const config=src('convite-comunidade/config.js');
const admin=src('convite-comunidade/admin.js');
const publicJs=html.match(/<script>\n([\s\S]*?)<\/script>\s*<\/body>/)[1];
assert.match(html,/<strong id="inviter"><\/strong>/);
assert.match(html,/id="inviter-container" hidden/);
assert.match(html,/id="seal" disabled/);
assert.match(html,/id="form-link" tabindex="-1" aria-disabled="true"/);
assert.match(html,/og:title" content="Seu convite \| \+Novos da Mesa Club"/);
assert.match(html,/og:image" content="https:\/\/www\.antevisan\.com\.br\/convite-comunidade\/preview-convite\.jpg"/);
assert(JSON.parse(src('vercel.json')).rewrites.some(r=>r.source==='/convite-comunidade/c/:slug'&&r.destination==='/convite-comunidade/index.html'));
function el(init={}) {
  const handlers={};return {textContent:'',value:'',hidden:false,disabled:false,readOnly:false,handlers,
    addEventListener:(name,cb)=>handlers[name]=cb,
    removeEventListener(){},setAttribute(){},removeAttribute(){},focus(){},
    querySelector:()=>({disabled:false}),querySelectorAll:()=>[],replaceChildren(){},append(){},classList:{add(){},remove(){}},...init};
}
const pause=()=>new Promise(r=>setImmediate(r));
function setup(url,fetcher,els) {
  const loc=new URL(url);
  const ctx=vm.createContext({URL,URLSearchParams,Intl,Date,fetch:fetcher,console,
    document:{getElementById:id=>els[id]??(els[id]=el()),createElement:()=>el()},location:loc,matchMedia:()=>({matches:true}),
    setTimeout,clearTimeout,navigator:{clipboard:{writeText:async()=>{}}}});
  vm.runInContext(config,ctx);
  return ctx;
}
const response=(data,code=200)=>({ok:code<300,status:code,json:async()=>data});
const valid={inviter:'Ana Clara',button_url:'https://example.com/correct',event_date:'2026-12-22',event_time:'19:30:00'};
async function publicTest(path,body) {
  const els={inviter:el(),'inviter-container':el({hidden:true}),seal:el({disabled:true}),'form-link':el(),hint:el({textContent:'Carregando convite…'})};
  let resume,request;const deferred=new Promise(r=>resume=r);
  const ctx=setup('https://www.antevisan.com.br'+path,(url,opts)=>{request={url,opts};return deferred;},els);
  vm.runInContext(publicJs,ctx);
  assert.equal(els.inviter.textContent,'');assert.equal(els.seal.disabled,true);assert.equal(els['inviter-container'].hidden,true);
  if(request) assert(request.url.endsWith('/rpc/community_invite_public_v2'));
  resume(body);await pause();
  return {els,request};
}
const uuid='5aaa95be-8680-41de-a72d-4023d750368d';
for(const path of ['/convite-comunidade/c/ana-clara-terca','/convite-comunidade/?convite='+uuid]){
  const {els,request}=await publicTest(path,response([valid]));
  assert.equal(els.inviter.textContent,'Ana Clara');assert.equal(els['inviter-container'].hidden,false);
  assert.equal(els.seal.disabled,false);assert.equal(els['form-link'].href,'https://example.com/correct');
  assert.equal(els['event-label'].textContent,'Encontro online · Terça-feira, 22/12/2026, às 19h30');
  assert.equal(JSON.parse(request.opts.body).invite_key,path.includes('?')?uuid:'ana-clara-terca');
}
const {els:invalid}=await publicTest('/convite-comunidade/c/unknown',response([]));
assert.equal(invalid.seal.disabled,true);assert.equal(invalid.inviter.textContent,'');assert(!invalid['form-link'].href);
const {els:unsafe}=await publicTest('/convite-comunidade/c/unknown',response([{...valid,button_url:'javascript:alert(1)'}]));
assert.equal(unsafe.seal.disabled,true);assert.equal(unsafe['inviter-container'].hidden,true);
const {els:main}=await publicTest('/convite-comunidade/',response([{...valid,inviter:'Guilherme Campara',event_date:null,event_time:null}]));
assert.equal(main.inviter.textContent,'Guilherme Campara');
const {els:legacy}=await publicTest('/convite-comunidade/?convite='+uuid,response([{...valid,event_date:null,event_time:null}]));
assert.equal(legacy['event-label'].textContent,'Encontro online · Terça-feira, às 19h');

const els={editor:el({elements:Object.fromEntries(['inviter','button_url','event_date','event_time','public_slug'].map(x=>[x,el()]))}),
  login:el({elements:{email:el({value:'admin@example.org'}),password:el({value:'fake'}),remember:el({checked:false})}})};
let rows=[{id:2,slug:uuid,public_slug:'ana-clara-terca',...valid}],savedRequests=[];
const baseRow={id:1,inviter:'Guilherme Campara',button_url:'https://example.com/main',event_date:null,event_time:null};
const ctx=setup('https://www.antevisan.com.br/convite-comunidade/admin',(url,opts)=>{
  if(url.includes('auth/v1/token'))return Promise.resolve(response({access_token:'fake'}));
  if(url.includes('fx_is_admin'))return Promise.resolve(response(true));
  if(url.includes('community_invite_settings'))return Promise.resolve(response([baseRow]));
  if(url.includes('community_invite_links')){
    if(opts.method==='POST'){
      const values=JSON.parse(opts.body);savedRequests.push(values);
      rows.push({...values,id:3,slug:'12345678-1234-1234-1234-123456789abc'});
      return Promise.resolve(response([rows.at(-1)]));
    }
    if(opts.method==='PATCH'){
      const values=JSON.parse(opts.body);savedRequests.push(values);
      rows[1]={...rows[1],...values};return Promise.resolve(response([rows[1]]));
    }
    return Promise.resolve(response(rows));
  }
  throw Error('Unexpected '+url);
},els);
vm.runInContext('const inviteAdminSession={signIn:async()=>({token:"test",remembered:false}),accessToken:async()=>"test",onInvalidated(){},hasSaved:()=>false};',ctx);vm.runInContext(admin,ctx);
await els.login.handlers.submit({preventDefault(){},submitter:el()});
els['new-invite'].handlers.click();
const f=els.editor.elements;
f.inviter.value='João da Silva';f.inviter.handlers.input();
f.button_url.value='https://example.com/joao';f.event_date.value='2027-01-07';f.event_date.handlers.input();
f.event_time.value='20:15';f.event_time.handlers.input();
assert.equal(f.public_slug.value,'joao-da-silva-quinta-20h15');
await els.editor.handlers.submit({preventDefault(){}});
assert.equal(savedRequests.length,1);
assert.equal(savedRequests[0].event_time,'20:15');
assert(els['share-url'].value.endsWith('/convite-comunidade/c/joao-da-silva-quinta-20h15'));
assert(f.public_slug.readOnly);
const newUrl=els['share-url'].value;
f.event_date.value='2027-01-12';f.event_time.value='18:45';
await els.editor.handlers.submit({preventDefault(){}});
assert.equal(savedRequests.length,2);assert.equal(els['share-url'].value,newUrl);
assert.equal(savedRequests[1].public_slug,'joao-da-silva-quinta-20h15');
assert.match(adminHtml,/name="event_date"/);assert.match(adminHtml,/name="event_time"/);
console.log('PASS: initial HTML, delayed data, correct name, legacy UUID/date fallback, custom path, shared preview, unknown/invalid invite, create and edit date with stable alias.');
