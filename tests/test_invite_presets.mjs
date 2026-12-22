import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../convite-comunidade/admin.js',import.meta.url),'utf8');
const config=fs.readFileSync(new URL('../convite-comunidade/config.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../convite-comunidade/admin.html',import.meta.url),'utf8');
assert.match(html,/id="day-filter"/);
function el(init={}){const handlers={};return {value:'',textContent:'',hidden:false,disabled:false,readOnly:false,handlers,addEventListener:(n,f)=>handlers[n]=f,setAttribute(){},removeAttribute(){},focus(){},querySelector:()=>({disabled:false}),querySelectorAll:()=>[],replaceChildren(){},append(){},...init};}
const main={id:1,inviter:'Guilherme',button_url:'https://example.org/q',event_date:null,event_time:null};
const rows=[{id:2,slug:'56ac6f83-929d-4292-8377-b1070146df42',inviter:'Guilherme terça',button_url:'https://example.org/t',event_date:null,event_time:null},{id:3,slug:'5e9f09f9-bc7c-4f40-a8e4-9789a3844180',inviter:'Ana quinta',button_url:'https://example.org/aq',event_date:null,event_time:null},{id:4,slug:'5aaa95be-8680-41de-a72d-4023d750368d',inviter:'Ana terça',button_url:'https://example.org/at',event_date:null,event_time:null},{id:5,slug:'00000000-0000-0000-0000-000000000000',inviter:'Pessoa sábado',button_url:'https://example.org/s',public_slug:'pessoa-sabado',event_date:'2027-01-09',event_time:'19:00:00'}];
const els={editor:el({elements:Object.fromEntries(['inviter','button_url','event_date','event_time','public_slug'].map(x=>[x,el()]))}),login:el({elements:{email:el({value:'admin@example.org'}),password:el({value:'test'}),remember:el({checked:false})}})};
const resp=data=>({ok:true,status:200,json:async()=>data});
let lastSaved;
class TestDate extends Date {constructor(...args){super(...(args.length?args:['2026-12-22T16:00:00Z']));}}
const ctx=vm.createContext({URL,URLSearchParams,Intl,Date:TestDate,console,navigator:{clipboard:{writeText:async()=>{}}},location:new URL('https://example.org/convite-comunidade/admin'),document:{getElementById:id=>els[id]??(els[id]=el()),createElement:()=>el()},fetch:async(url,opts)=>{
 if(url.includes('auth/v1/token'))return resp({access_token:'test'});
 if(url.includes('fx_is_admin'))return resp(true);
 if(url.includes('community_invite_settings')){if(opts.method==='PATCH'){Object.assign(main,JSON.parse(opts.body));lastSaved=main;}return resp([main]);}
 if(url.includes('community_invite_links')){
  if(opts.method==='PATCH'){const id=Number(url.split('id=eq.')[1]);const row=rows.find(x=>x.id===id);Object.assign(row,JSON.parse(opts.body));lastSaved=row;return resp([row]);}
  if(opts.method==='POST'){const record={id:6,slug:'12345678-1234-1234-1234-123456789abc',...JSON.parse(opts.body)};rows.push(record);lastSaved=record;return resp([record]);}
  return resp(rows);
 }
 throw Error(url);
}});
vm.runInContext(config,ctx);vm.runInContext('const inviteAdminSession={signIn:async()=>({token:"test",remembered:false}),accessToken:async()=>"test",onInvalidated(){},hasSaved:()=>false};',ctx);vm.runInContext(source,ctx);await els.login.handlers.submit({preventDefault(){},submitter:el()});
const f=els.editor.elements,filter=els['day-filter'];
assert.equal(f.inviter.value,'Guilherme');assert.equal(f.event_date.value,'2026-12-24');assert.equal(f.event_time.value,'19:00');
f.button_url.value='https://example.org/updated';await els.editor.handlers.submit({preventDefault(){}});assert.equal(lastSaved.event_date,null);assert.equal(lastSaved.event_time,null);
filter.value='2';filter.handlers.change();
assert.equal(f.inviter.value,'Guilherme terça');assert.equal(f.event_date.value,'2026-12-22');assert.equal(f.event_time.value,'19:00');els.next.handlers.click();assert.equal(f.inviter.value,'Ana terça');assert(els.next.disabled);
filter.value='4';filter.handlers.change();assert.equal(f.inviter.value,'Guilherme');els.next.handlers.click();assert.equal(f.inviter.value,'Ana quinta');assert(els.next.disabled);
filter.value='6';filter.handlers.change();assert.equal(f.inviter.value,'Pessoa sábado');
f.event_date.value='2027-01-12';filter.value='4';filter.handlers.change();assert.equal(filter.value,'6');
await els.editor.handlers.submit({preventDefault(){}});assert.equal(filter.value,'2');assert.equal(f.inviter.value,'Pessoa sábado');assert.equal(lastSaved.event_date,'2027-01-12');
filter.value='3';filter.handlers.change();assert.equal(f.inviter.value,'');assert.equal(f.event_date.value,'2026-12-23');assert.equal(f.event_time.value,'19:00');els['preset-thursday'].handlers.click();assert.equal(f.event_date.value,'2026-12-24');els['preset-tuesday'].handlers.click();assert.equal(f.event_date.value,'2026-12-22');assert.equal(f.event_time.value,'19:00');
f.inviter.value='Teste quarta';f.inviter.handlers.input();f.button_url.value='https://example.org/quarta';f.event_date.value='2027-01-13';f.event_date.handlers.input();f.event_time.value='19:00';await els.editor.handlers.submit({preventDefault(){}});assert.equal(filter.value,'3');assert.equal(f.inviter.value,'Teste quarta');
filter.value='all';filter.handlers.change();assert.equal(f.inviter.value,'Guilherme');assert.equal(els.position.textContent,'Principal · 1 de 6');
console.log('PASS filtros + defaults: data/hora de Brasília, terça/quinta, outras datas, criação e convites legados sem alterações implícitas.');
