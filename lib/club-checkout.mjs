import crypto from 'node:crypto';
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
 if(name.length<2||name.length>100||email.length>150||!/^\S+@\S+\.\S+$/.test(email)||!/^(?:55)?\d{10,11}$/.test(phone)||body.consent!=='yes')return null;
 return{name,email,phone_number:'+'+(phone.length>11?phone:'55'+phone)};
}
export function createNonce(key){let val=crypto.randomUUID()+'.'+Date.now();return val+'.'+sign(val,key)}
export function verifyNonce(n,key){if(typeof n!=='string'||n.length>180)return null;let i=n.lastIndexOf('.');if(i<0)return null;let base=n.slice(0,i),parts=base.split('.');if(parts.length!==2||!/^[0-9a-f-]{36}$/.test(parts[0])||Math.abs(Date.now()-Number(parts[1]))>3600e3||!equal(n.slice(i+1),sign(base,key)))return null;return parts[0]}
const basePage=(body,title='Checkout | +Novos da Mesa Club')=>`<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>${title}</title><link rel="stylesheet" href="/checkout-assets/checkout.css"></head><body><main class="shell"><header class="header"><div class="brand"><img class="logo" src="/checkout-assets/club-logo.png" alt="+NM"><span>+Novos da Mesa Club</span></div><div class="secure"><svg viewBox="0 0 24 24" stroke-width="1.7"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/></svg>Pagamento seguro</div></header>${body}<footer class="footer">+Novos da Mesa Club &nbsp;·&nbsp; Pagamento processado pela InfinitePay</footer></main></body></html>`;
export function checkoutPage(offer,{nonce='',error='',preview=false}={}){
 const pay=offer.price.toLocaleString('pt-BR',{minimumFractionDigits:2});
 return basePage(`<div class="grid"><section><p class="eyebrow">Acesso ao Club</p><h1 class="headline">Construa o próximo nível.<br><em>Com as pessoas certas.</em></h1><p class="lead">Faça parte de uma comunidade de jovens empresários que compartilham experiências, conhecimento e oportunidades reais de evolução.</p><div class="details"><div class="detail"><i>↗</i><div><b>Conexões e oportunidades</b><small>Troca com pessoas que também estão construindo negócios.</small></div></div><div class="detail"><i>◷</i><div><b>Encontros e conteúdo</b><small>Conversas, aulas e experiências com os membros.</small></div></div><div class="detail"><i>◎</i><div><b>Direcionamento</b><small>Um primeiro alinhamento ao entrar na comunidade.</small></div></div></div></section><section class="card"><h2>Finalize sua entrada</h2><p class="sub">Preencha seus dados para continuar.</p>${preview?'<p class="preview">PRÉVIA VISUAL · nenhum pagamento será realizado.</p>':''}${error?'<p class="error">'+enc(error)+'</p>':''}<div class="summary"><div class="caption">+Novos da Mesa Club</div><div class="price"><span>R$</span>${pay}</div><small>Pagamento único · Pix ou cartão</small></div><form action="/checkout-${offer.price}-${enc(offer.code)}" method="post"><input type="hidden" name="nonce" value="${enc(nonce)}"><div class="field"><label for="name">Nome completo</label><input id="name" name="name" autocomplete="name" required maxlength="100" placeholder="Seu nome"></div><div class="field"><label for="email">E-mail</label><input id="email" name="email" type="email" autocomplete="email" required maxlength="150" placeholder="seu@email.com"></div><div class="field"><label for="phone">WhatsApp com DDD</label><input id="phone" name="phone" type="tel" autocomplete="tel" required maxlength="22" placeholder="(11) 99999-9999"></div><label class="note"><input type="checkbox" required name="consent" value="yes"> Autorizo o uso dos dados para processar a compra e administrar meu acesso.</label><div class="paytypes"><span><b>◆</b> Pix</span><span><b>▤</b> Cartão até 12x</span></div><button class="cta" type="submit" ${preview?'disabled':''}>Continuar para pagamento →</button><p class="note">Você será direcionado à InfinitePay. As opções de parcelamento e eventuais taxas aparecem antes da confirmação. Nenhum dado de cartão passa por este site.</p></form></section></div>`);
}
export function statusPage(paid){return basePage(`<section class="card success"><div class="check">${paid?'✓':'◷'}</div><h1>${paid?'Pagamento confirmado':'Pagamento em conferência'}</h1><p>${paid?'Seu pagamento foi validado pela InfinitePay. Nossa equipe dará continuidade ao seu acesso ao Club.':'Ainda não foi possível confirmar o pagamento. Aguarde a confirmação da InfinitePay e não realize um novo pagamento.'}</p></section>`)}
export function headers(res){res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");}
export function providerUrl(raw){let u;try{u=new URL(raw)}catch{return null}return u.protocol==='https:'&&(u.hostname==='infinitepay.io'||u.hostname.endsWith('.infinitepay.io'))&&!u.username&&!u.password?u.toString():null}
async function jsonFetch(url,opts){let r=await fetch(url,{...opts,signal:AbortSignal.timeout(9000)});if(!r.ok)throw new Error('provider error');return r.json()}
async function rpc(env,action,id,data={}){
 if(!env.CLUB_STORAGE_TOKEN)throw new Error('storage not configured');
 return jsonFetch(STORAGE_ORIGIN+'/rest/v1/rpc/club_checkout_rpc',{method:'POST',headers:{apikey:STORAGE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_secret:env.CLUB_STORAGE_TOKEN,p_action:action,p_id:id,p_data:data})});
}
export async function registerOrder(offer,customer,id,env=process.env){
 if(!env.INFINITEPAY_API_KEY)throw new Error('checkout not configured');const creation=await rpc(env,'create',id,{amount:offer.cents,buyer_name:customer.name,buyer_email:customer.email,buyer_phone:customer.phone_number});
 if(!creation?.created){const old=await rpc(env,'get',id);if(old?.payment_url&&old.amount===offer.cents&&old.buyer_email===customer.email&&old.status==='pending')return old.payment_url;throw new Error('order already exists')}
 const payload={items:[{quantity:1,price:offer.cents,description:'+Novos da Mesa Club'}],customer,order_nsu:id,redirect_url:HOST+'/api/club-payment-return',webhook_url:HOST+'/api/club-infinitepay-webhook',options:{require_delivery_address:false,single_payment:true,valid_until:new Date(Date.now()+86400e3).toISOString(),assured_installments:offer.absorb,payment_methods_enabled:['credit_card','pix']}};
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
 if(result.success!==true||result.paid!==true||Number(result.amount)!==order.amount||Number(result.paid_amount)<order.amount)return false;
 const changed=await rpc(env,'mark_paid',id,{transaction_nsu:txn,invoice_slug:slug,paid_amount:Number(result.paid_amount),capture_method:String(result.capture_method||''),installments:Number(result.installments||1)});
 return !!changed||(await rpc(env,'get',id))?.transaction_nsu===txn;
}
