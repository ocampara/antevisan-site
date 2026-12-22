const login = document.getElementById('login');
const editor = document.getElementById('editor');
const navigation = document.getElementById('navigation');
const statusMessage = document.getElementById('status');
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
function nextDate(weekday,now=new Date()){
  // Calculate the calendar date in Brasília regardless of the device timezone.
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const get=type=>parts.find(p=>p.type===type).value;
  const date=new Date(Date.UTC(Number(get('year')),Number(get('month'))-1,Number(get('day')),12));
  date.setUTCDate(date.getUTCDate()+(Number(weekday)-date.getUTCDay()+7)%7);
  return date.toISOString().slice(0,10);
}
function refreshPresets(){
  const day=els.event_date.value?new Date(els.event_date.value+'T12:00:00Z').getUTCDay():-1;
  tuesdayPreset.setAttribute('aria-pressed',String(day===2&&els.event_time.value==='19:00'));
  thursdayPreset.setAttribute('aria-pressed',String(day===4&&els.event_time.value==='19:00'));
}
function touchDate(){
  dateTouched=true;dateNote.hidden=true;updateSuggestion();refreshPresets();
}
function choosePreset(day){
  if(busy)return;
  els.event_date.value=nextDate(day);els.event_time.value='19:00';
  touchDate();
}
tuesdayPreset.addEventListener('click',()=>choosePreset(2));
thursdayPreset.addEventListener('click',()=>choosePreset(4));
function proposeAlias() {
  const name=els.inviter.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/,'');
  if(!name) return '';
  const weekday=els.event_date.value ? ['domingo','segunda','terca','quarta','quinta','sexta','sabado'][new Date(els.event_date.value+'T12:00:00Z').getUTCDay()] : 'convite';
  let result=name+'-'+weekday;
  const used=new Set(allInvitations.map(x=>x.public_slug));
  for(let n=2;used.has(result);n++) result=name+'-'+weekday+'-'+n;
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

function refreshButtons() {
  previous.disabled = busy || index === 0;
  next.disabled = busy || index >= invitations.length - 1;
  newInvite.disabled = busy || index === invitations.length;
  signOut.disabled = busy;
  dayFilter.disabled=busy;
  tuesdayPreset.disabled=thursdayPreset.disabled=busy;
  editor.querySelector('button[type="submit"], button:not([type])').disabled = busy;
}

function showInvitation(target) {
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
  els.public_slug.readOnly=!!(invite?.main||invite?.public_slug);
  els.public_slug.required=!invite;
  document.getElementById('slug-label').hidden=!!invite?.main;
  document.getElementById('submit-invite').textContent=invite?'Salvar alterações':'Criar convite';
  suggestedSlug='';
  document.getElementById('position').textContent = invite
    ? (invite.main ? 'Principal' : 'Convite ' + (index + 1)) + ' · ' + (index + 1) + ' de ' + invitations.length
    : 'Novo convite';
  share.hidden = !invite;
  if (invite) {
    const url = new URL('/convite-comunidade/', location.origin);
    if (!invite.main) {
      if(invite.public_slug) url.pathname='/convite-comunidade/c/'+invite.public_slug;
      else url.searchParams.set('convite',invite.slug);
    }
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
  showInvitation(target);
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
  } catch {
    shareUrl.select();
    statusMessage.textContent = 'Selecione e copie o link do campo acima.';
  }
});

login.addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  statusMessage.textContent = 'Entrando…';
  try {
    token = await inviteBackend.signIn(login.elements.email.value.trim(), login.elements.password.value);
    allInvitations = await inviteBackend.list(token);
    activeFilter=dayFilter.value='all';
    invitations=visibleInvitations();
    if (!invitations.length) throw new Error('O convite principal ainda não foi configurado.');
    login.hidden = true;
    navigation.hidden = editor.hidden = filterPanel.hidden = false;
    showInvitation(0);
    editor.elements.inviter.focus();
  } catch (error) {
    token = undefined;
    statusMessage.textContent = error.message;
  } finally {
    login.elements.password.value = '';
    button.disabled = false;
  }
});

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
  if (!inviter || buttonUrl.protocol !== 'https:' || buttonUrl.username || buttonUrl.password) {
    statusMessage.textContent = 'Informe um nome e um link público que comece com https://.';
    return;
  }
  busy = true;
  refreshButtons();
  statusMessage.textContent = 'Salvando…';
  try {
    const values={inviter,button_url:buttonUrl.href,event_date,event_time};
    if(!current?.main) values.public_slug=current?.public_slug??public_slug;
    const saved=await inviteBackend.save(token,current,values);
    const allIndex=allInvitations.findIndex(x=>matchInvite(x,saved));
    if(allIndex<0)allInvitations.push(saved);else allInvitations[allIndex]=saved;
    if(activeFilter!=='all' && invitationDay(saved)!==activeFilter) {
      activeFilter=dayFilter.value=invitationDay(saved);
    }
    invitations=visibleInvitations();
    showInvitation(invitations.findIndex(x=>matchInvite(x,saved)));
    statusMessage.textContent = current ? 'Convite atualizado.' : 'Convite criado. O link já pode ser compartilhado.';
  } catch (error) {
    statusMessage.textContent = error.message;
  } finally {
    busy = false;
    refreshButtons();
  }
});

signOut.addEventListener('click', () => {
  token = undefined;
  allInvitations = [];
  invitations = [];
  activeFilter=dayFilter.value='all';
  filterPanel.hidden=true;
  editor.reset();
  editor.hidden = navigation.hidden = share.hidden = true;
  login.hidden = false;
  statusMessage.textContent = '';
  login.elements.email.focus();
});
