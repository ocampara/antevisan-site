import test from 'node:test';import assert from 'node:assert/strict';import crypto from 'node:crypto';
import {resolveOffer,createNonce,verifyNonce,validCustomer,providerUrl,checkoutPage,ALLOWED_PRICES} from '../lib/club-checkout.mjs';
const code=crypto.randomBytes(32).toString('base64url'),hash=crypto.createHash('sha256').update(code).digest('hex'),env={CLUB_CHECKOUT_OFFERS:JSON.stringify([{price:797,hash,active:true},{price:397,hash:'a'.repeat(64),active:true}])};
test('exact amount and opaque token must match',()=>{assert.equal(resolveOffer('797',code,env).cents,79700);for(const x of ['397','497','0797','797.0','999'])assert.equal(resolveOffer(x,code,env),null);assert.equal(resolveOffer('797',code.slice(0,-1)+'!',env),null)});
test('no offer list in html',()=>{let p=checkoutPage(resolveOffer('797',code,env),{nonce:'test'});assert.ok(p.includes('797,00'));assert.ok(!p.includes('397,00'));assert.ok(!p.includes('CLUB_CHECKOUT_OFFERS'));assert.ok(p.includes('noindex,nofollow'))});
test('nonce signed and expires',()=>{let k='local-test-key',n=createNonce(k);assert.ok(verifyNonce(n,k));assert.equal(verifyNonce(n,'wrong'),null);assert.equal(verifyNonce(n+'x',k),null)});
test('customer input and redirects',()=>{assert.ok(validCustomer({name:'Teste Pessoa',email:'x@example.com',phone:'11999999999',consent:'yes'}));assert.equal(validCustomer({name:'Teste',email:'a@b',phone:'123',consent:'no'}),null);assert.ok(providerUrl('https://checkout.infinitepay.io/test'));assert.equal(providerUrl('https://infinitepay.io.evil.example/test'),null);assert.equal(ALLOWED_PRICES.length,6)});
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
 try{let url=await registerOrder(resolveOffer('797',code,env),{name:'Test',email:'test@example.invalid',phone_number:'+5511999999999'},id,config);
 assert.equal(url,'https://checkout.infinitepay.io/example');assert.equal(providerPayload.items[0].price,79700);assert.equal(providerPayload.options.single_payment,true);assert.equal(providerPayload.options.require_delivery_address,false);assert.equal(providerPayload.options.assured_installments,0);
 let data={order_nsu:id,transaction_nsu:txn,invoice_slug:'example'};verifiedAmount=39700;assert.equal(await verifyPayment(data,config),false);assert.equal(markPaid,0);verifiedAmount=79700;assert.equal(await verifyPayment(data,config),true);assert.equal(markPaid,1);assert.equal(await verifyPayment(data,config),true);assert.equal(markPaid,1);
 }finally{globalThis.fetch=saved}
});
