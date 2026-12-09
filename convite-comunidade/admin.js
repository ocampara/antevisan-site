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
let invitations = [];
let index = 0;
let busy = false;
let touchStart;

function refreshButtons() {
  previous.disabled = busy || index === 0;
  next.disabled = busy || index >= invitations.length - 1;
  newInvite.disabled = busy || index === invitations.length;
  signOut.disabled = busy;
  editor.querySelector('button[type="submit"], button:not([type])').disabled = busy;
}

function showInvitation(target) {
  index = target;
  const invite = invitations[index];
  editor.elements.inviter.value = invite?.inviter ?? '';
  editor.elements.button_url.value = invite?.button_url ?? '';
  document.getElementById('position').textContent = invite
    ? (invite.id === 1 ? 'Principal' : 'Convite ' + (index + 1)) + ' · ' + (index + 1) + ' de ' + invitations.length
    : 'Novo convite';
  share.hidden = !invite;
  if (invite) {
    const url = new URL('/convite-comunidade/', location.origin);
    if (invite.id !== 1) url.searchParams.set('convite', invite.slug);
    shareUrl.value = url.href;
    document.getElementById('open-invite').href = url.href;
  }
  statusMessage.textContent = '';
  refreshButtons();
}

function goTo(target) {
  if (busy || target === index || target < 0 || target > invitations.length) return;
  const current = invitations[index];
  const changed = editor.elements.inviter.value !== (current?.inviter ?? '')
    || editor.elements.button_url.value !== (current?.button_url ?? '');
  if (changed) {
    statusMessage.textContent = 'Salve as alterações antes de trocar de convite.';
    return;
  }
  showInvitation(target);
}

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
    invitations = await inviteBackend.list(token);
    if (!invitations.length) throw new Error('O convite principal ainda não foi configurado.');
    login.hidden = true;
    navigation.hidden = editor.hidden = false;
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
  const buttonUrl = new URL(editor.elements.button_url.value);
  if (!inviter || buttonUrl.protocol !== 'https:' || buttonUrl.username || buttonUrl.password) {
    statusMessage.textContent = 'Informe um nome e um link público que comece com https://.';
    return;
  }
  busy = true;
  refreshButtons();
  statusMessage.textContent = 'Salvando…';
  try {
    const id = invitations[index]?.id;
    const saved = await inviteBackend.save(token, id, {inviter, button_url: buttonUrl.href});
    invitations[index] = saved;
    showInvitation(index);
    statusMessage.textContent = id ? 'Convite atualizado.' : 'Convite criado. O link já pode ser compartilhado.';
  } catch (error) {
    statusMessage.textContent = error.message;
  } finally {
    busy = false;
    refreshButtons();
  }
});

signOut.addEventListener('click', () => {
  token = undefined;
  invitations = [];
  editor.reset();
  editor.hidden = navigation.hidden = share.hidden = true;
  login.hidden = false;
  statusMessage.textContent = '';
  login.elements.email.focus();
});
