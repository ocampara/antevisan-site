import test from 'node:test';import assert from 'node:assert/strict';import crypto from 'node:crypto';
import {resolveOffer,createNonce,verifyNonce,validCustomer,providerUrl,checkoutPage,ALLOWED_PRICES} from '../lib/club-checkout.mjs';
const code=crypto.randomBytes(32).toString('base64url'),hash=crypto.createHash('sha256').update(code).digest('hex'),env={CLUB_CHECKOUT_OFFERS:JSON.stringify([{price:797,hash,active:true},{price:397,hash:'a'.repeat(64),active:true}])};
test('exact amount and opaque token must match',()=>{assert.equal(resolveOffer('797',code,env).cents,79700);for(const x of ['397','497','0797','797.0','999'])assert.equal(resolveOffer(x,code,env),null);assert.equal(resolveOffer('797',code.slice(0,-1)+'!',env),null)});
test('no offer list in html',()=>{let p=checkoutPage(resolveOffer('797',code,env),{nonce:'test'});const info=JSON.parse(p.match(/<script type="application\/json" id="config-ticket">(.*?)<\/script>/s)[1]);assert.equal(info.pix,797);assert.equal(info.parcela,79.69);assert.ok(!p.includes('\"397\":')); assert.ok(!p.includes('CLUB_CHECKOUT_OFFERS'));assert.ok(p.includes('noindex,nofollow'))});
test('nonce signed and expires',()=>{let k='local-test-key',n=createNonce(k);assert.ok(verifyNonce(n,k));assert.equal(verifyNonce(n,'wrong'),null);assert.equal(verifyNonce(n+'x',k),null)});
test('customer input and redirects',()=>{assert.ok(validCustomer({name:'Teste Pessoa',email:'x@example.com',phone:'11999999999',preferencia:'pix',instagram:'@teste'}));assert.equal(validCustomer({name:'Teste',email:'a@b',phone:'123',preferencia:'pix'}),null);assert.ok(providerUrl('https://checkout.infinitepay.io/test'));assert.ok(providerUrl('https://checkout.infinitepay.com.br/test'));assert.equal(providerUrl('https://checkout.infinitepay.com.br.evil.example/test'),null);assert.equal(providerUrl('https://infinitepay.io.evil.example/test'),null);assert.equal(ALLOWED_PRICES.length,6)});
import {registerOrder,verifyPayment} from '../lib/club-checkout.mjs';
test('create link uses fixed server price and validates payment before recording',async()=>{
 const saved=globalThis.fetch;let stored=null,providerPayload,verifiedAmount=79700,markPaid=0;
 const config={INFINITEPAY_API_KEY:'test-only',CLUB_STORAGE_TOKEN:'test-only-storage',INFINITEPAY_HANDLE:'test-only-handle'};
 const id=crypto.randomUUID(),txn=crypto.randomUUID();
 globalThis.fetch=async(url,opts)=>{
  const b=JSON.parse(opts.body);let value;
  if(url.endsWith('/rpc/club_checkout_rpc')){
   assert.equal(b.p_secret,config.CLUB_STORAGE_TOKEN);
   if(b.p_action==='create'){stored={...b.p_data,id:b.p_id,status:'creating'};value={created:true,order:stored}}
   if(b.p_action==='set_link'){stored={...stored,status:'pending',...b.p_data};value=stored}
   if(b.p_action==='get')value=stored;
   if(b.p_action==='mark_paid'){markPaid++;stored={...stored,status:'paid',...b.p_data};value=stored}
  }else if(url.endsWith('/links')){providerPayload=b;value={url:'https://checkout.infinitepay.io/example'}}
  else if(url.endsWith('/payment_check')){assert.equal(b.order_nsu,id);value={success:true,paid:true,amount:verifiedAmount,paid_amount:verifiedAmount+1000,capture_method:'credit_card',installments:1}}
  else throw new Error('unexpected endpoint');
  return {ok:true,json:async()=>value};
 };
 try{let url=await registerOrder(resolveOffer('797',code,env),{name:'Test',email:'test@example.invalid',phone_number:'+5511999999999',instagram:'@test',method:'pix'},id,config);
 assert.equal(url,'https://checkout.infinitepay.io/example');assert.equal(providerPayload.items[0].price,79700);assert.equal(providerPayload.options.single_payment,true);assert.equal(providerPayload.options.require_delivery_address,false);assert.equal(providerPayload.options.assured_installments,0);assert.deepEqual(providerPayload.options.payment_methods_enabled,['credit_card','pix']);assert.equal(providerPayload.customer.instagram,undefined);assert.equal(stored.buyer_instagram,'@test');assert.equal(stored.preferred_method,'pix');
 let data={order_nsu:id,transaction_nsu:txn,invoice_slug:'example'};verifiedAmount=39700;assert.equal(await verifyPayment(data,config),false);assert.equal(markPaid,0);verifiedAmount=79700;assert.equal(await verifyPayment(data,config),true);assert.equal(markPaid,1);assert.equal(await verifyPayment(data,config),true);assert.equal(markPaid,1);
 }finally{globalThis.fetch=saved}
});

test('all six tickets render only their own configuration, correct price and selected method controls',()=>{const expected=[39.7,49.7,59.7,69.7,79.69,99.69]; for(const [i,price] of ALLOWED_PRICES.entries()){const h=checkoutPage({price,code:'test-code'},{nonce:'test',preview:true});const t=JSON.parse(h.match(/<script type="application\/json" id="config-ticket">(.*?)<\/script>/s)[1]);assert.equal(t.pix,price);assert.equal(t.parcela,expected[i]);assert.equal(t.anteriorConferido,true);assert.ok(h.includes('name="preferencia" value="pix"'));assert.ok(h.includes('name="preferencia" value="credit_card"'));assert.ok(h.includes('name="instagram"'));assert.ok(h.includes('name="nonce" value="test"'));assert.ok(h.includes('/checkout-'+price+'-test-code'));}});
test('card only link disables pix and repasses rates',async()=>{const saved=globalThis.fetch;let st,payload;globalThis.fetch=async(url,opts)=>{const b=JSON.parse(opts.body);let value;if(url.endsWith('/rpc/club_checkout_rpc')){if(b.p_action==='create'){st={...b.p_data,status:'creating'};value={created:true}}else if(b.p_action==='set_link'){value={status:'pending'}}else value=st;}else if(url.endsWith('/links')){payload=b;value={url:'https://checkout.infinitepay.com.br/example'}}else throw Error('unexpected');return {ok:true,json:async()=>value}}; try{await registerOrder({cents:39700,absorb:12},{name:'Test Person',email:'test@example.invalid',phone_number:'+5511999999999',instagram:null,method:'credit_card'},crypto.randomUUID(),{INFINITEPAY_API_KEY:'test',CLUB_STORAGE_TOKEN:'test'});assert.deepEqual(payload.options.payment_methods_enabled,['credit_card']);assert.equal(payload.options.assured_installments,0);assert.equal(st.preferred_method,'credit_card');}finally{globalThis.fetch=saved}});

test('checkout is clean and accepts valid buyer data without a checkbox',()=>{for(const price of ALLOWED_PRICES){const h=checkoutPage({price,code:'test-code'},{nonce:'test',preview:true});assert.ok(!h.includes('name="consent"'));assert.ok(!h.includes('nota-forma'));assert.ok(h.includes('class="privacy-info"'));assert.ok(h.includes('checkout-v4.js?v=4'));}for(const preferencia of ['pix','credit_card'])assert.ok(validCustomer({name:'Teste Pessoa',email:'test@example.invalid',phone:'11999999999',preferencia}));assert.equal(validCustomer({name:'Teste Pessoa',email:'test@example.invalid',phone:'11999999999',preferencia:'invalid'}),null);});

test('all offers reuse the invitation seal favicon',()=>{for(const price of ALLOWED_PRICES){assert.ok(checkoutPage({price,code:'test-code'},{preview:true}).includes('href="/convite-comunidade/favicon-selo-v2.png"'));}});

test('first paint uses approved banner and grouped details',()=>{const h=checkoutPage({price:397,code:'test-code'},{preview:true});assert.match(h,/<h1 class="banner" id="banner"><picture>/);assert.ok(h.includes('fetchpriority="high"'));assert.equal((h.match(/name="checkout-info"/g)||[]).length,2);});

test('email completion does not submit the checkout',()=>{const h=checkoutPage({price:397,code:'test-code'},{preview:true});assert.ok(h.includes('id="email-suggestion" type="button" hidden'));});

import {headers} from '../lib/club-checkout.mjs';
test('browser POST retains same-origin Origin and cross-origin URLs remain private',()=>{const h=checkoutPage({price:397,code:'test'},{preview:true});assert.ok(h.includes('name="referrer" content="same-origin"'));const head={};headers({setHeader(k,v){head[k]=v}});assert.equal(head['Referrer-Policy'],'same-origin');assert.ok(head['Content-Security-Policy'].includes("form-action 'self' https://checkout.infinitepay.io https://checkout.infinitepay.com.br;"));assert.ok(head['Content-Security-Policy'].includes("frame-ancestors 'none'"));});
