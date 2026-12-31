import crypto from 'node:crypto';
import {markup,globalConfig,ticketConfig} from './club-checkout-template.mjs';
import {STORAGE_ORIGIN,STORAGE_PUBLISHABLE_KEY} from './club-storage-public.mjs';
export const ALLOWED_PRICES=[397,497,597,697,797,997];
export const HOST='https://www.antevisan.com.br';
const API='https://api.checkout.infinitepay.io';
const enc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b));
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const sign=(value,key)=>crypto.createHmac('sha256',key).update(value).digest('base64url');
export function resolveOffer(rawPrice,code,env=process.env){
 if(!/^(397|497|597|697|797|997)$/.test(String(rawPrice))||!/^[A-Za-z0-9_-]{32,64}$/.test(String(code)))return null;
 let offers;try{offers=JSON.parse(env.CLUB_CHECKOUT_OFFERS||'[]')}catch{return null}
 const price=Number(rawPrice),o=offers.find(x=>x.price===price&&x.active===true&&equal(x.hash,hash(String(code))));
 if(!o)return null;
 return {price,cents:price*100,code:String(code),absorb: Number.isInteger(o.absorb)&&o.absorb>=0&&o.absorb<=12?o.absorb:0};
}
export function validCustomer(body){
 const name=String(body.name||'').trim(),email=String(body.email||'').trim().toLowerCase(),phone=String(body.phone||'').replace(/\D/g,'');
 if(name.length<2||name.length>100||!/\S+\s+\S+/.test(name)||email.length>150||!/^\S+@\S+\.\S+$/.test(email)||!/^(?:55)?\d{10,11}$/.test(phone))return null;
 const ig=String(body.instagram||'').trim().replace(/^@/,'').toLowerCase();
 if(ig&&!/^(?!.*\.\.)(?!.*\.$)[a-z0-9_][a-z0-9._]{0,29}$/.test(ig))return null;
 const method=String(body.preferencia||'');if(!['pix','credit_card'].includes(method))return null;
 return{name,email,phone_number:'+'+(phone.length>11?phone:'55'+phone),instagram:ig?'@'+ig:null,method};
}
export function createNonce(key){let val=crypto.randomUUID()+'.'+Date.now();return val+'.'+sign(val,key)}
export function verifyNonce(n,key){if(typeof n!=='string'||n.length>180)return null;let i=n.lastIndexOf('.');if(i<0)return null;let base=n.slice(0,i),parts=base.split('.');if(parts.length!==2||!/^[0-9a-f-]{36}$/.test(parts[0])||Math.abs(Date.now()-Number(parts[1]))>3600e3||!equal(n.slice(i+1),sign(base,key)))return null;return parts[0]}
const basePage=(body,title='Checkout | +Novos da Mesa Club')=>`<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="same-origin"><title>${title}</title><link rel="stylesheet" href="/checkout-assets/checkout.css"><link rel="icon" type="image/png" sizes="64x64" href="/convite-comunidade/favicon-selo-v2.png"></head><body><main class="shell"><header class="header"><div class="brand"><img class="logo" src="/checkout-assets/club-logo.png" alt="+NM"><span>+Novos da Mesa Club</span></div><div class="secure"><svg viewBox="0 0 24 24" stroke-width="1.7"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/></svg>Pagamento seguro</div></header>${body}<footer class="footer">+Novos da Mesa Club &nbsp;·&nbsp; Pagamento processado pela InfinitePay</footer></main></body></html>`;
const safeJson=x=>JSON.stringify(x).replace(/</g,'\\u003c');
export function checkoutPage(offer,{nonce='',error='',preview=false,values={}}={}){
 const ticket=ticketConfig[offer.price];
 if(!ticket) return basePage('<p>Oferta indisponível.</p>');
 const info={...ticket,anteriorConferido:preview||process.env.CLUB_STRUCK_PRICES_VERIFIED==='true'};
 return markup.replace('__GLOBAL_CONFIG__',()=>safeJson(globalConfig)).replace('__TICKET_CONFIG__',()=>safeJson(info)).replace('__FORM_ACTION__',()=>'/checkout-'+offer.price+'-'+enc(offer.code)).replace('__NONCE__',()=>enc(nonce)).replace('__ERROR__',()=>enc(error)).replace('__FIELD_NAME__',()=>enc(String(values.name||'').slice(0,100))).replace('__FIELD_EMAIL__',()=>enc(String(values.email||'').slice(0,150))).replace('__FIELD_PHONE__',()=>enc(String(values.phone||'').slice(0,22))).replace('__FIELD_IG__',()=>enc(String(values.instagram||'').slice(0,100))).replace('__PIX_CHECKED__',()=>values.preferencia==='credit_card'?'':'checked').replace('__CARD_CHECKED__',()=>values.preferencia==='credit_card'?'checked':'');
}
export function statusPage(paid){return basePage(`<section class="card success"><div class="check">${paid?'✓':'◷'}</div><h1>${paid?'Pagamento confirmado':'Pagamento em conferência'}</h1><p>${paid?'Seu pagamento foi validado pela InfinitePay. Nossa equipe dará continuidade ao seu acesso ao Club.':'Ainda não foi possível confirmar o pagamento. Aguarde a confirmação da InfinitePay e não realize um novo pagamento.'}</p></section>`)}
export function headers(res){res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'self'; script-src 'self'; font-src 'self'; img-src 'self'; form-action 'self' https://checkout.infinitepay.io https://checkout.infinitepay.com.br; base-uri 'none'; frame-ancestors 'none'");}
export function providerUrl(raw){let u;try{u=new URL(raw)}catch{return null}return u.protocol==='https:'&&(['checkout.infinitepay.io','checkout.infinitepay.com.br'].includes(u.hostname))&&!u.username&&!u.password?u.toString():null}
async function jsonFetch(url,opts){let r=await fetch(url,{...opts,signal:AbortSignal.timeout(9000)});if(!r.ok)throw new Error('provider error');return r.json()}
async function rpc(env,action,id,data={}){
 if(!env.CLUB_STORAGE_TOKEN)throw new Error('storage not configured');
 return jsonFetch(STORAGE_ORIGIN+'/rest/v1/rpc/club_checkout_rpc',{method:'POST',headers:{apikey:STORAGE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_secret:env.CLUB_STORAGE_TOKEN,p_action:action,p_id:id,p_data:data})});
}
export async function registerOrder(offer,customer,id,env=process.env){
 if(!env.INFINITEPAY_API_KEY)throw new Error('checkout not configured');const creation=await rpc(env,'create',id,{amount:offer.cents,buyer_name:customer.name,buyer_email:customer.email,buyer_phone:customer.phone_number,buyer_instagram:customer.instagram??null,preferred_method:customer.method??'credit_card'});
 if(!creation?.created){const old=await rpc(env,'get',id);if(old?.payment_url&&old.amount===offer.cents&&old.buyer_email===customer.email&&old.preferred_method===(customer.method??'credit_card')&&old.status==='pending')return old.payment_url;throw new Error('order already exists')}
 const payload={items:[{quantity:1,price:offer.cents,description:'+Novos da Mesa Club — acesso por 1 ano'}],customer:{name:customer.name,email:customer.email,phone_number:customer.phone_number},order_nsu:id,redirect_url:HOST+'/api/club-payment-return',webhook_url:HOST+'/api/club-infinitepay-webhook',options:{require_delivery_address:false,single_payment:true,valid_until:new Date(Date.now()+86400e3).toISOString(),assured_installments:0,payment_methods_enabled:customer.method==='pix'?['credit_card','pix']:['credit_card']}};
 const data=await jsonFetch(API+'/links',{method:'POST',headers:{'Content-Type':'application/json','X-Api-Key':env.INFINITEPAY_API_KEY},body:JSON.stringify(payload)});
 const target=providerUrl(data.url);if(!target)throw new Error('invalid payment link');
 const saved=await rpc(env,'set_link',id,{payment_url:target});if(!saved)throw new Error('order link not saved');return target;
}
export async function verifyPayment(input,env=process.env){
 const id=String(input.order_nsu||''),txn=String(input.transaction_nsu||''),slug=String(input.slug||input.invoice_slug||'');
 if(!/^[0-9a-f-]{36}$/.test(id)||!txn||txn.length>150||!slug||slug.length>150)return false;
 const order=await rpc(env,'get',id);if(!order||!['pending','paid'].includes(order.status))return false;
 if(order.status==='paid')return order.transaction_nsu===txn;
 const result=await jsonFetch(API+'/payment_check',{method:'POST',headers:{'Content-Type':'application/json','X-Api-Key':env.INFINITEPAY_API_KEY},body:JSON.stringify({handle:env.INFINITEPAY_HANDLE,order_nsu:id,transaction_nsu:txn,slug})});
 if(result.success!==true||result.paid!==true||Number(result.amount)!==order.amount||Number(result.paid_amount)<order.amount||(order.preferred_method==='credit_card'&&result.capture_method!=='credit_card'))return false;
 const changed=await rpc(env,'mark_paid',id,{transaction_nsu:txn,invoice_slug:slug,paid_amount:Number(result.paid_amount),capture_method:String(result.capture_method||''),installments:Number(result.installments||1)});
 return !!changed||(await rpc(env,'get',id))?.transaction_nsu===txn;
}
