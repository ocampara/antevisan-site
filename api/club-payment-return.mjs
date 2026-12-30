import {headers,statusPage,verifyPayment} from '../lib/club-checkout.mjs';
export default async function(req,res){headers(res);res.setHeader('Content-Type','text/html; charset=utf-8');let confirmed=false;if(req.method!=='GET'){res.statusCode=405;return res.end('Método não permitido.')}try{confirmed=await verifyPayment(req.query||{})}catch{}return res.end(statusPage(confirmed))}
