const login = document.getElementById('login');
const editor = document.getElementById('editor');
const navigation = document.getElementById('navigation');
const workspace=document.getElementById('workspace');
const inviteList=document.getElementById('invite-list');
const draftBadge=document.getElementById('draft-badge');
const statusMessage = document.getElementById('status');
const saveToast=document.getElementById('save-toast');
let saveToastTimer;
function clearSaveToast(){
  if(saveToastTimer&&typeof clearTimeout==='function')clearTimeout(saveToastTimer);
  saveToast.hidden=true;saveToast.textContent='';
}
function showSaveToast(message){
  clearSaveToast();saveToast.textContent=message;saveToast.hidden=false;
  if(typeof setTimeout==='function')saveToastTimer=setTimeout(clearSaveToast,3200);
}
const share = document.getElementById('share');
const shareUrl = document.getElementById('share-url');
const previous = document.getElementById('previous');
const next = document.getElementById('next');
const newInvite = document.getElementById('new-invite');
const signOut = document.getElementById('sign-out');
let token;
let allInvitations = [];
let invitations = [];
let activeFilter='all';
const dayFilter=document.getElementById('day-filter');
const filterPanel=document.getElementById('filter-panel');
const otherDayFilter=document.getElementById('other-day-filter');
const dayTabs=[...filterPanel.querySelectorAll('button[data-day]')];
function updateFilterTabs(){
  for(const tab of dayTabs)tab.setAttribute('aria-pressed',String(tab.dataset.day===activeFilter));
  otherDayFilter.value=['all','2','4'].includes(activeFilter)?'':activeFilter;
}
function applyFilter(value){
  dayFilter.value=value;
  dayFilter.dispatchEvent(new Event('change'));
  updateFilterTabs();
}
for(const tab of dayTabs)tab.addEventListener('click',()=>applyFilter(tab.dataset.day));
otherDayFilter.addEventListener('change',()=>applyFilter(otherDayFilter.value||'all'));
const legacyTuesday=new Set(['56ac6f83-929d-4292-8377-b1070146df42','5aaa95be-8680-41de-a72d-4023d750368d']);
const legacyThursday=new Set(['5e9f09f9-bc7c-4f40-a8e4-9789a3844180']);
function invitationDay(invite){
  if(invite.event_date){const d=new Date(invite.event_date+'T12:00:00Z');if(Number.isFinite(d.getTime()))return String(d.getUTCDay());}
  if(invite.main||legacyThursday.has(invite.slug))return '4';
  if(legacyTuesday.has(invite.slug))return '2';
  return 'unknown';
}
function visibleInvitations(){return activeFilter==='all'?[...allInvitations]:allInvitations.filter(x=>invitationDay(x)===activeFilter);}
function matchInvite(a,b){return a&&b&&a.id===b.id&&a.main===b.main;}
let index = 0;
let busy = false;
let touchStart;
let suggestedSlug='';
const els=editor.elements;
const tuesdayPreset=document.getElementById('preset-tuesday');
const thursdayPreset=document.getElementById('preset-thursday');
const dateNote=document.getElementById('date-note');
let initialDate='',initialTime='',dateTouched=false;
const formPreview=document.getElementById('form-preview');
const formPreviewFrame=document.getElementById('form-preview-frame');
const formPreviewNote=document.getElementById('form-preview-note');
const formPreviewOpen=document.getElementById('form-preview-open');
function clearFormPreview(){
  formPreviewFrame.hidden=true;formPreviewFrame.removeAttribute('src');
  formPreviewOpen.hidden=true;formPreviewOpen.removeAttribute('href');
  formPreviewNote.hidden=true;
}
function refreshFormPreview(){
  clearFormPreview();
  if(!formPreview.open)return;
  let url;
  try{url=new URL(els.button_url.value.trim());}catch{}
  if(!url||url.protocol!=='https:'||url.username||url.password){
    formPreviewNote.textContent='Informe um link HTTPS válido.';formPreviewNote.hidden=false;return;
  }
  formPreviewOpen.href=url.href;formPreviewOpen.hidden=false;
  if(url.origin!=='https://docs.google.com'||!/^\/forms\/(?:u\/\d+\/)?d\/(?:e\/)?[A-Za-z0-9_-]+\/viewform\/?$/.test(url.pathname)){
    formPreviewNote.textContent='Abra o formulário pelo link abaixo; a prévia integrada exige um link direto do Google Forms.';
    formPreviewNote.hidden=false;return;
  }
  url.searchParams.set('embedded','true');
  formPreviewFrame.src=url.href;formPreviewFrame.hidden=false;
}
formPreview.addEventListener('toggle',refreshFormPreview);
els.button_url.addEventListener('change',refreshFormPreview);
els.button_url.addEventListener('input',()=>{if(formPreview.open)clearFormPreview();});
function resetFormPreview(){formPreview.open=false;clearFormPreview();}

function nextDate(weekday,now=new Date()){
  // Calculate the calendar date in Brasília regardless of the device timezone.
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const get=type=>parts.find(p=>p.type===type).value;
  const date=new Date(Date.UTC(Number(get('year')),Number(get('month'))-1,Number(get('day')),12));
  date.setUTCDate(date.getUTCDate()+(Number(weekday)-date.getUTCDay()+7)%7);
  return date.toISOString().slice(0,10);
}
function selectedWeekday(){
  return els.event_date.value?new Date(els.event_date.value+'T12:00:00Z').getUTCDay():-1;
}
function displayTime(time){
  const [hours,minutes]=time.split(':');
  return `${Number(hours)}h${minutes==='00'?'':minutes}`;
}
function refreshPresets(){
  const day=selectedWeekday();
  for(const [button,weekday] of [[tuesdayPreset,2],[thursdayPreset,4]]){
    const selected=day===weekday;
    button.setAttribute('aria-pressed',String(selected));
    button.querySelector('strong').textContent=displayTime(selected&&els.event_time.value?els.event_time.value:'19:00');
  }
}
function touchDate(){
  dateTouched=true;dateNote.hidden=true;updateSuggestion();refreshPresets();updateDraftBadge();
}
function choosePreset(day){
  if(busy)return;
  if(selectedWeekday()!==day){
    els.event_date.value=nextDate(day);els.event_time.value='19:00';
  }else if(!els.event_time.value){els.event_time.value='19:00';}
  touchDate();
}
tuesdayPreset.addEventListener('click',()=>choosePreset(2));
thursdayPreset.addEventListener('click',()=>choosePreset(4));
function proposeAlias() {
  const name=els.inviter.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/,'');
  if(!name) return '';
  const weekday=els.event_date.value ? ['domingo','segunda','terca','quarta','quinta','sexta','sabado'][new Date(els.event_date.value+'T12:00:00Z').getUTCDay()] : 'convite';
  const time=els.event_time.value?displayTime(els.event_time.value):'19h';
  const base=name+'-'+weekday+'-'+time;
  let result=base;
  const used=new Set(allInvitations.map(x=>x.public_slug));
  for(let n=2;used.has(result)||inviteBackend.reservedAlias(result);n++) result=base+'-'+n;
  return result;
}
function updateSuggestion() {
  if (els.public_slug.readOnly || (els.public_slug.value && els.public_slug.value!==suggestedSlug)) return;
  suggestedSlug=proposeAlias();
  els.public_slug.value=suggestedSlug;
}
els.inviter.addEventListener('input',updateSuggestion);
els.event_date.addEventListener('input',touchDate);
els.event_time.addEventListener('input',touchDate);

function renderInvitationList(animateSelection=false){
  const source=animateSelection&&(inviteList.querySelector('.invite-selection-flight')||inviteList.querySelector('.invite-card[aria-current="true"]'));
  const origin=source&&typeof source.getBoundingClientRect==='function'?source.getBoundingClientRect():null;
  if(inviteList.classList)inviteList.classList.remove('selection-moving');
  updateFilterTabs();
  document.getElementById('invite-count').textContent=String(invitations.length);
  inviteList.replaceChildren();
  if(!invitations.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='Nenhum convite neste dia.';inviteList.append(empty);return;}
  const dayNames=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
  const groups=new Map();
  invitations.forEach((invite,i)=>{
    const day=invitationDay(invite);
    if(!groups.has(day))groups.set(day,[]);
    groups.get(day).push([invite,i]);
  });
  for(const [day,entries] of groups){
    const group=document.createElement('div');group.className='invite-group';
    if(activeFilter==='all'){
      const heading=document.createElement('div');heading.className='invite-group-heading';
      heading.textContent=day==='unknown'?'Sem dia definido':dayNames[Number(day)];
      group.append(heading);
    }
    for(const [invite,i] of entries){
      const card=document.createElement('button');card.type='button';card.className='invite-card';
      card.setAttribute('aria-current',String(i===index));card.disabled=busy;
      const name=document.createElement('strong');name.textContent=invite.inviter;
      const date=document.createElement('small');
      date.textContent=inviteBackend.formatEvent(invite.event_date,invite.event_time)?.replace(/^Encontro online · [^,]+, /,'')||(day==='unknown'?'Sem data definida':'19h · padrão');
      card.append(name,date);card.addEventListener('click',()=>goTo(i));group.append(card);
    }
    inviteList.append(group);
  }
  if(origin&&inviteList.classList&&typeof matchMedia==='function'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const target=inviteList.querySelector('.invite-card[aria-current="true"]');
    if(target&&typeof target.getBoundingClientRect==='function'){
      const end=target.getBoundingClientRect(),list=inviteList.getBoundingClientRect();
      const delta=origin.top-end.top;
      if(Math.abs(delta)>1){
        const highlight=document.createElement('div');highlight.className='invite-selection-flight';
        highlight.setAttribute('aria-hidden','true');
        highlight.style.top=(end.top-list.top+inviteList.scrollTop)+'px';
        highlight.style.left=(end.left-list.left+inviteList.scrollLeft)+'px';
        highlight.style.width=end.width+'px';highlight.style.height=end.height+'px';
        inviteList.prepend(highlight);
        if(typeof highlight.animate==='function'){
          inviteList.classList.add('selection-moving');
          const motion=highlight.animate([{transform:'translateY('+delta+'px)',height:origin.height+'px'},{transform:'translateY(0)',height:end.height+'px'}],{duration:290,easing:'cubic-bezier(.22,.72,.21,1)'});
          motion.finished.then(()=>{if(highlight.isConnected){highlight.remove();inviteList.classList.remove('selection-moving');}}).catch(()=>{if(highlight.isConnected){highlight.remove();inviteList.classList.remove('selection-moving');}});
        }else highlight.remove();
      }
    }
  }
}
function updateDraftBadge(){draftBadge.hidden=!hasUnsavedChanges();}
editor.addEventListener('input',updateDraftBadge);
function refreshButtons() {
  previous.disabled = busy || index === 0;
  next.disabled = busy || index >= invitations.length - 1;
  newInvite.disabled = busy || index === invitations.length;
  signOut.disabled = busy;
  dayFilter.disabled=busy;otherDayFilter.disabled=busy;for(const tab of dayTabs)tab.disabled=busy;
  tuesdayPreset.disabled=thursdayPreset.disabled=busy;
  const submit=document.getElementById('submit-invite');
  submit.disabled=busy;
  submit.textContent=busy?'Salvando…':invitations[index]?'Salvar alterações':'Criar convite';
  for(const card of inviteList.querySelectorAll('button'))card.disabled=busy;
}

function showInvitation(target,animateSelection=false) {
  clearSaveToast();resetFormPreview();
  index = target;
  const invite = invitations[index];
  editor.elements.inviter.value = invite?.inviter ?? '';
  editor.elements.button_url.value = invite?.button_url ?? '';
  const preferredDay=invite?invitationDay(invite):activeFilter;
  const day=/^[0-6]$/.test(preferredDay)?preferredDay:'4';
  els.event_date.value=invite?.event_date??nextDate(day);
  els.event_time.value=(invite?.event_time??'19:00').slice(0,5);
  initialDate=els.event_date.value;initialTime=els.event_time.value;dateTouched=false;
  dateNote.hidden=!(invite&&!invite.event_date);
  refreshPresets();
  els.event_date.required=els.event_time.required=!invite;
  els.public_slug.value=invite?.public_slug??'';
  const legacyAlias=inviteBackend.legacyAlias(invite);
  els.public_slug.readOnly=!!(invite?.main||invite?.public_slug||legacyAlias);
  els.public_slug.required=!invite;
  document.getElementById('slug-label').hidden=!!(invite?.main||legacyAlias&&!invite?.public_slug);
  document.getElementById('submit-invite').textContent=invite?'Salvar alterações':'Criar convite';
  suggestedSlug='';
  document.getElementById('position').textContent = invite
    ? (invite.main ? 'Principal' : 'Convite ' + (index + 1)) + ' · ' + (index + 1) + ' de ' + invitations.length
    : 'Novo convite';
  share.hidden = !invite;
  document.getElementById('share-empty').hidden=!!invite;
  document.getElementById('editing-title').textContent=invite?invite.inviter:'Novo convite';
  document.getElementById('editing-subtitle').textContent=invite?'Edite os dados sem alterar o endereço já divulgado.':'Preencha os dados para criar o link de uma pessoa.';
  draftBadge.hidden=true;
  renderInvitationList(animateSelection);
  if (invite) {
    const url = new URL('/convite-comunidade/', location.origin);
    const shareAlias=invite.public_slug||legacyAlias;
    if(shareAlias)url.pathname='/convite-comunidade/c/'+shareAlias;
    else if(!invite.main)url.searchParams.set('convite',invite.slug);
    shareUrl.value = url.href;
    document.getElementById('open-invite').href = url.href;
  }
  statusMessage.textContent = '';
  refreshButtons();
}

function hasUnsavedChanges(){
  const current = invitations[index];
  return editor.elements.inviter.value !== (current?.inviter ?? '')
    || editor.elements.button_url.value !== (current?.button_url ?? '')
    || els.event_date.value!==initialDate
    || els.event_time.value!==initialTime
    || (dateTouched&&!!current&&!current.event_date)
    || els.public_slug.value!==(current?.public_slug??'');
  }
function goTo(target) {
  if (busy || target === index || target < 0 || target > invitations.length) return;
  if (hasUnsavedChanges()) {
    statusMessage.textContent = 'Salve as alterações antes de trocar de convite.';
    return;
  }
  showInvitation(target,true);
}

dayFilter.addEventListener('change',()=>{
  if(busy||hasUnsavedChanges()){
    dayFilter.value=activeFilter;
    statusMessage.textContent='Salve as alterações antes de trocar o dia.';
    return;
  }
  activeFilter=dayFilter.value;
  invitations=visibleInvitations();
  showInvitation(0);
  if(!invitations.length)statusMessage.textContent='Nenhum convite neste dia. Você pode criar um novo.';
});

previous.addEventListener('click', () => goTo(index - 1));
next.addEventListener('click', () => goTo(index + 1));
newInvite.addEventListener('click', () => goTo(invitations.length));
editor.addEventListener('touchstart', event => {
  touchStart = event.target.closest('input,button') ? undefined : event.changedTouches[0];
}, {passive: true});
editor.addEventListener('touchend', event => {
  if (!touchStart) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - touchStart.clientX;
  const dy = end.clientY - touchStart.clientY;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    const target = index + (dx < 0 ? 1 : -1);
    if (target < invitations.length) goTo(target);
  }
  touchStart = undefined;
}, {passive: true});

document.getElementById('copy-link').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(shareUrl.value);
    statusMessage.textContent = 'Link copiado.';
    const button=document.getElementById('copy-link');button.textContent='Link copiado';setTimeout(()=>button.textContent='Copiar link',1600);
  } catch {
    shareUrl.select();
    statusMessage.textContent = 'Selecione e copie o link do campo acima.';
  }
});

function showLoggedOut(message=''){
  clearSaveToast();resetFormPreview();
  token=undefined;allInvitations=[];invitations=[];activeFilter=dayFilter.value='all';
  filterPanel.hidden=workspace.hidden=editor.hidden=navigation.hidden=share.hidden=true;
  editor.reset();inviteList.replaceChildren();login.hidden=false;login.elements.password.value='';
  statusMessage.textContent=message;
}
async function openAdmin(accessToken,remembered){
  token=accessToken;
  allInvitations=await inviteBackend.list(token);
  activeFilter=dayFilter.value='all';invitations=visibleInvitations();
  if(!invitations.length)throw new Error('O convite principal ainda não foi configurado.');
  login.hidden=true;
  workspace.hidden=navigation.hidden=editor.hidden=filterPanel.hidden=false;
  showInvitation(0);
  statusMessage.textContent='';
}
login.addEventListener('submit', async event => {
  event.preventDefault();
  const button=event.submitter;
  button.disabled=true;button.textContent='Entrando…';button.setAttribute('aria-busy','true');statusMessage.textContent='';
  try {
    const remember=login.elements.remember.checked;
    const session=await inviteAdminSession.signIn(login.elements.email.value.trim(),login.elements.password.value,remember);
    await openAdmin(session.token,session.remembered);
    if(remember&&!session.remembered)statusMessage.textContent='A sessão não pôde ser salva neste navegador; você entrou normalmente.';
    editor.elements.inviter.focus();
  }catch(error){
    token=undefined;statusMessage.textContent=error.message;
  }finally{
    login.elements.password.value='';button.disabled=false;button.textContent='Entrar';button.removeAttribute('aria-busy');
  }
});
async function restoreAdmin(){
  if(!inviteAdminSession.hasSaved())return;
  login.hidden=true;statusMessage.textContent='Restaurando sua sessão…';
  try{
    const session=await inviteAdminSession.restore();
    if(!session){showLoggedOut();return;}
    await openAdmin(session.token,session.remembered);
  }catch(error){
    showLoggedOut(error.status===400||error.status===401||error.status===403?'Sua sessão expirou. Entre novamente.':'Não foi possível restaurar a sessão. Tente recarregar ou entre novamente.');
  }
}
editor.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const inviter = editor.elements.inviter.value.trim();
  let buttonUrl;
  try {buttonUrl = new URL(editor.elements.button_url.value);} catch {statusMessage.textContent='Informe um link público válido.';return;}
  const current=invitations[index];
  const public_slug=els.public_slug.value.trim()||null;
  // Legacy links with no date get a suggestion, not an accidental new edition
  // upon saving an unrelated field. Creating a new named link confirms its date.
  const keepLegacyDefault=current&&!current.event_date&&!dateTouched&&!public_slug;
  const event_date=keepLegacyDefault?null:(els.event_date.value||null);
  const event_time=keepLegacyDefault?null:(els.event_time.value||null);
  if(((!current||public_slug)&&(!event_date||!event_time))||!!event_date!==!!event_time) {
    statusMessage.textContent='Preencha data e horário juntos.';return;
  }
  if(!current?.main && ((!current&&!public_slug)||(public_slug&&!inviteBackend.validAlias(public_slug)))) {
    statusMessage.textContent='Escolha um endereço com letras minúsculas, números e hífens.';return;
  }
  if(public_slug&&public_slug!==current?.public_slug&&inviteBackend.reservedAlias(public_slug)){statusMessage.textContent='Esse endereço já pertence a outro convite.';return;}
  if (!inviter || buttonUrl.protocol !== 'https:' || buttonUrl.username || buttonUrl.password) {
    statusMessage.textContent = 'Informe um nome e um link público que comece com https://.';
    return;
  }
  busy = true;
  refreshButtons();
  statusMessage.textContent = '';
  try {
    const values={inviter,button_url:buttonUrl.href,event_date,event_time};
    if(!current?.main) values.public_slug=current?.public_slug??public_slug;
    token=await inviteAdminSession.accessToken();
    const saved=await inviteBackend.save(token,current,values);
    const allIndex=allInvitations.findIndex(x=>matchInvite(x,saved));
    if(allIndex<0)allInvitations.push(saved);else allInvitations[allIndex]=saved;
    if(activeFilter!=='all' && invitationDay(saved)!==activeFilter) {
      activeFilter=dayFilter.value=invitationDay(saved);
    }
    invitations=visibleInvitations();
    showInvitation(invitations.findIndex(x=>matchInvite(x,saved)));
    showSaveToast(current?'Atualizado':'Criado');
  } catch (error) {
    if(error.status===401||error.status===403){inviteAdminSession.forget();showLoggedOut('Sua sessão expirou. Entre novamente.');}
    else statusMessage.textContent = error.message;
  } finally {
    busy = false;
    refreshButtons();
  }
});

signOut.addEventListener('click',async()=>{
  const revoke=inviteAdminSession.signOut();
  showLoggedOut();
  const submit=login.querySelector('button[type="submit"]');submit.disabled=true;
  try{await revoke;}catch{statusMessage.textContent='Você saiu deste navegador. A revogação remota não pôde ser confirmada.';}finally{submit.disabled=false;}
  login.elements.email.focus();
});
inviteAdminSession.onInvalidated(()=>showLoggedOut('Sessão encerrada ou alterada. Entre novamente.'));
restoreAdmin();
