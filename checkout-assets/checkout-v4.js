
const lerBloco = id => { try { return JSON.parse(document.getElementById(id).textContent); } catch { return null; } };
const reais = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const arteDoClube = document.getElementById('banner-fallback').innerHTML;
const bannerInicial = document.getElementById('banner');
const imagemInicial = bannerInicial.querySelector('img');
const mostrarArteReserva = () => { bannerInicial.innerHTML = arteDoClube; };
imagemInicial.addEventListener('error', mostrarArteReserva, {once:true});
if (imagemInicial.complete && !imagemInicial.naturalWidth) mostrarArteReserva();
let textoBotao = 'Continuar para pagamento';
let arteAtual = imagemInicial.getAttribute('src') + '|' + bannerInicial.querySelector('source')?.getAttribute('srcset');

// Monta a tela. "previa" mostra também valores ainda não liberados (só o editor usa).
function montar(global, ticket, previa = false) {
  const el = (tag, texto) => Object.assign(document.createElement(tag), { textContent: texto });
  const $ = id => document.getElementById(id);

  // Banner: imagem própria ou, se vazia ou quebrada, a arte do Clube
  const { imagem, celular, altura, posicao, zoom } = global.banner;
  const entre = (v, min, max, padrao) => Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : padrao;
  const css = (nome, v) => $('banner').style.setProperty(nome, v);
  css('--alt-pc', entre(altura?.computador, 180, 560, 340) + 'px');
  css('--alt-cel', entre(altura?.celular, 140, 420, 220) + 'px');
  css('--pos-pc', entre(posicao?.computador, 0, 100, 50));
  css('--pos-cel', entre(posicao?.celular, 0, 100, 50));
  css('--zoom-pc', entre(zoom?.computador, 100, 200, 100));
  css('--zoom-cel', entre(zoom?.celular, 100, 200, 100));
  if (arteAtual !== imagem + '|' + celular) {
    arteAtual = imagem + '|' + celular;
    if (imagem || celular) {
      const picture = document.createElement('picture');
      if (celular) {
        const fonte = document.createElement('source');
        fonte.media = '(max-width:639px)';
        fonte.srcset = celular;
        picture.append(fonte);
      }
      const img = document.createElement('img');
      img.alt = global.nome;
      img.onerror = () => { $('banner').innerHTML = arteDoClube; };
      img.src = imagem || celular;
      picture.append(img);
      $('banner').replaceChildren(picture);
    } else {
      $('banner').innerHTML = arteDoClube;
    }
  }

  // Preço: mostra só o que foi informado
  const valido = Number(ticket?.pix) > 0;
  $('indisponivel').hidden = valido;
  $('checkout').hidden = !valido;
  if (valido) {
    const { pix, vezes, parcela, anterior } = ticket;
    const temParcela = vezes > 1 && parcela > 0 && (previa || ticket.parcelaConferida === true);
    const temAnterior = anterior > pix && (previa || ticket.anteriorConferido === true);
    const avista = el(temParcela ? 'span' : 'strong', temParcela ? 'ou ' : '');
    if (temAnterior) {
      avista.append(Object.assign(el('i', 'preço anterior '), { className: 'leitor' }), el('s', reais(anterior)), ' ',
        Object.assign(el('i', 'preço atual '), { className: 'leitor' }));
    }
    avista.append(el('b', reais(pix)), ' à vista');
    $('preco').replaceChildren(...(temParcela ? [el('strong', `${vezes}x de ${reais(parcela)}`)] : []), avista);
  }

  textoBotao = global.botao || 'Continuar para pagamento';
  estado('pronto');

  // Rodapé mínimo
  const { empresa, privacidade } = global.rodape;
  const partes = [el('div', 'Pagamento processado pela InfinitePay')];
  if (empresa) partes.push(el('div', empresa));
  if (/^https:\/\//.test(privacidade)) {
    partes.push(Object.assign(el('a', 'Política de privacidade'), { href: privacidade, target: '_blank', rel: 'noopener' }));
  }
  $('rodape').replaceChildren(...partes);
}

const form = document.getElementById('checkout');
const botao = document.getElementById('continuar');
const aviso = document.getElementById('aviso');
const digitos = v => v.replace(/\D/g, '');

// Brasil: DDD (sem zero) + celular com 9 ou fixo, com ou sem 55 na frente.
const local = v => {
  const d = digitos(v);
  return /^55\d{10,11}$/.test(d) ? d.slice(2) : d;
};
const estrangeiro = v => /^\s*\+(?!55)/.test(v);
// Aceita @usuario, usuario ou o link do perfil.
const usuario = v => v.trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '').toLowerCase();

const regras = {
  nome: v => !v ? 'Informe seu nome completo.' : /\S+\s+\S+/.test(v) ? '' : 'Falta o sobrenome.',
  email: v => !v ? 'Informe seu e-mail.' : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Confira o e-mail.',
  telefone: v => !v ? 'Informe seu telefone com DDD.'
    : (estrangeiro(v) ? /^\d{8,15}$/.test(digitos(v)) : /^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(local(v))) ? '' : 'Confira o DDD e o número.',
  instagram: v => !v || /^(?!.*\.\.)(?!.*\.$)[a-z0-9_][a-z0-9._]{0,29}$/.test(usuario(v)) ? '' : 'Use @usuario ou deixe em branco.'
};
const arrumar = {
  telefone: v => {
    const m = !estrangeiro(v) && local(v).match(/^(\d{2})(\d{4,5})(\d{4})$/);
    return m ? `(${m[1]}) ${m[2]}-${m[3]}` : v;
  },
  instagram: v => v.trim() && !regras.instagram(v) ? '@' + usuario(v) : v
};

function validar(campo) {
  const msg = regras[campo.id](campo.value.trim());
  document.getElementById(campo.id + '-erro').textContent = msg;
  if (msg) campo.setAttribute('aria-invalid', 'true'); else campo.removeAttribute('aria-invalid');
  return !msg;
}

const campos = Object.keys(regras).map(id => document.getElementById(id));
for (const campo of campos) {
  campo.addEventListener('blur', () => { if (arrumar[campo.id]) campo.value = arrumar[campo.id](campo.value); });
  // O erro some assim que o dado fica correto.
  campo.addEventListener('input', () => { if (campo.hasAttribute('aria-invalid')) validar(campo); });
}

// O que vai para o NOSSO servidor. Sem preço, documento ou dado de cartão.
function dadosDoFormulario() {
  const v = id => document.getElementById(id).value.trim();
  const tel = v('telefone');
  return {
    nome: v('nome').replace(/\s+/g, ' '),
    email: v('email'),
    telefone: estrangeiro(tel) ? '+' + digitos(tel) : '+55' + local(tel),
    instagram: v('instagram') ? '@' + usuario(v('instagram')) : null
  };
}

// Estados da tela: 'pronto', 'gerando' ou 'falha'
let ocupado = false;
function estado(nome, mensagem = '') {
  ocupado = nome === 'gerando';
  botao.setAttribute('aria-disabled', String(ocupado));
  botao.textContent = ocupado ? 'Abrindo pagamento…' : textoBotao;
  aviso.classList.toggle('falha', nome === 'falha');
  aviso.textContent = mensagem;
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  if (ocupado) return;
  const invalidos = campos.filter(c => !validar(c));
  if (invalidos.length) { estado('pronto'); invalidos[0].focus(); return; }

  estado('gerando');
  try {
    await continuar(dadosDoFormulario());
  } catch {
    estado('falha', 'Não foi possível abrir o pagamento. Tente de novo.');
  }
});

// Enter em uma das opções faz o mesmo que o botão.

for (const opcao of document.getElementsByName('preferencia')) {
  opcao.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); form.requestSubmit(); }
  });
}

// DEMONSTRAÇÃO: nada é enviado. Em produção, troque só o conteúdo desta função:
// POST de "dados" para o nosso servidor e, com a resposta, ir para o link gerado.
async function continuar(dados) {
  document.getElementById('nome').value = dados.nome;
  document.getElementById('telefone').value = dados.telefone;
  document.getElementById('instagram').value = dados.instagram || '';
  HTMLFormElement.prototype.submit.call(form);
}

// Volta do navegador: libera o botão se a página vier do cache.
addEventListener('pageshow', e => { if (e.persisted) estado('pronto'); });

const erroServidor=aviso.textContent;
montar(lerBloco('config-global'), lerBloco('config-ticket'));
if(erroServidor) estado('falha',erroServidor);

const detalhes = [...document.querySelectorAll('details[name=checkout-info]')];
for (const item of detalhes) item.addEventListener('toggle', () => { if(item.open) for (const outro of detalhes) if(outro !== item) outro.open = false; });

// Formatação progressiva preservando a posição de edição.
const telefoneCampo = document.getElementById('telefone');
function mascaraTelefone(v) {
  if (/^\s*\+(?!55)/.test(v)) return v;
  let d = digitos(v);
  if (/^\s*\+55/.test(v) || (d.length >= 12 && d.startsWith('55'))) d=d.slice(2);
  if (!d) return '';
  if (d.length > 11) return v;
  if (d.length <= 2) return '('+d;
  let num=d.slice(2), corte=num[0]==='9'?5:4;
  return '('+d.slice(0,2)+') '+num.slice(0,corte)+(num.length>corte?'-'+num.slice(corte):'');
}
telefoneCampo.addEventListener('beforeinput',e=>{
  if(e.inputType!=='deleteContentBackward' || telefoneCampo.selectionStart!==telefoneCampo.selectionEnd)return;
  let pos=telefoneCampo.selectionStart,v=telefoneCampo.value;
  if(pos>0 && /[() -]/.test(v[pos-1])){
    let j=pos-1;while(j>=0&&!/\d/.test(v[j]))j--;
    if(j>=0){e.preventDefault();telefoneCampo.value=v.slice(0,j)+v.slice(pos);telefoneCampo.setSelectionRange(j,j);telefoneCampo.dispatchEvent(new Event('input',{bubbles:true}));}
  }
});
telefoneCampo.addEventListener('input',()=>{
  let valor=telefoneCampo.value,pos=telefoneCampo.selectionStart??valor.length;
  let n=digitos(valor.slice(0,pos)).length,novo=mascaraTelefone(valor);
  if(novo===valor)return;
  telefoneCampo.value=novo;
  if(pos===valor.length){telefoneCampo.setSelectionRange(novo.length,novo.length);return;}
  let i=0,count=0;while(i<novo.length&&count<n){if(/\d/.test(novo[i]))count++;i++;}
  telefoneCampo.setSelectionRange(i,i);
});
// Sugestão opcional, sem alterar automaticamente o endereço escolhido.
const emailCampo=document.getElementById('email');
const emailSugestao=document.getElementById('email-suggestion');
function sugestaoGmail(v){
  const m=v.trim().match(/^([^\s@]+)(?:@([^\s@]*))?$/);
  if(!m)return '';
  const dominio=(m[2]||'').toLowerCase();
  return 'gmail.com'.startsWith(dominio)&&dominio!=='gmail.com'?m[1]+'@gmail.com':'';
}
function mostrarSugestao(){
  const sugestao=sugestaoGmail(emailCampo.value);
  emailSugestao.hidden=!sugestao;
}
emailCampo.addEventListener('input',mostrarSugestao);
emailCampo.addEventListener('focus',mostrarSugestao);
emailCampo.addEventListener('blur',e=>{if(e.relatedTarget!==emailSugestao)emailSugestao.hidden=true;});
emailCampo.addEventListener('keydown',e=>{if(e.key==='Escape')emailSugestao.hidden=true;});
emailSugestao.addEventListener('mousedown',e=>e.preventDefault());
emailSugestao.addEventListener('click',()=>{
  const sugestao=sugestaoGmail(emailCampo.value);
  if(sugestao){emailCampo.value=sugestao;emailCampo.focus();emailCampo.dispatchEvent(new Event('input',{bubbles:true}));}
  emailSugestao.hidden=true;
});
emailSugestao.addEventListener('blur',()=>{if(document.activeElement!==emailCampo)emailSugestao.hidden=true;});

// Prefixo único e automático; campo vazio continua opcional.
const instagramCampo=document.getElementById('instagram');
instagramCampo.addEventListener('input',()=>{
  const valor=instagramCampo.value,pos=instagramCampo.selectionStart??valor.length;
  const semArroba=valor.trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i,'').replace(/@/g,'');
  const novo=semArroba?'@'+semArroba:'';
  if(novo!==valor){instagramCampo.value=novo;const caret=pos===valor.length?novo.length:Math.min(novo.length,Math.max(1,pos+novo.length-valor.length));instagramCampo.setSelectionRange(caret,caret);}
});
