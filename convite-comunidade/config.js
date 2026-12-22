// The public invitation (including personalized paths) and admin share the seal.
if(typeof document!=='undefined'&&document.head&&!document.head.querySelector('link[rel~="icon"]')){
  const favicon=document.createElement('link');
  favicon.rel='icon';favicon.type='image/png';favicon.sizes='64x64';
  favicon.href='/convite-comunidade/favicon-selo-v2.png';
  document.head.appendChild(favicon);
}
const inviteBackend = (() => {
  const origin = 'https://arsdoxmbwtsjplkewyid.supabase.co';
  const key = 'sb_publishable_1f0SAt3RHKVhJhD2er3rDA_-hk5NuC1';

  async function request(path, {token, headers, ...options} = {}) {
    const response = await fetch(origin + path, {
      cache: 'no-store',
      ...options,
      headers: {
        apikey: key,
        'Content-Type': 'application/json',
        ...(token ? {Authorization: 'Bearer ' + token} : {}),
        ...headers
      }
    });
    if (!response.ok) {
      const error = new Error(response.status===409?'Esse endereço já existe. Escolha outro.':'Falha na solicitação (' + response.status + ').');
      error.status=response.status;
      throw error;
    }
    return response.json();
  }

  const principal = '/rest/v1/community_invite_settings?id=eq.1&select=id,inviter,button_url,event_date,event_time';
  const table = '/rest/v1/community_invite_links';
  const fields = 'id,slug,inviter,button_url,public_slug,event_date,event_time';
  const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const alias=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  // Stable names for the four pre-existing invitations; the identifiers and
  // original URLs remain unchanged. New links use their persisted public_slug.
  const legacyAliases=Object.freeze({
    'guilherme-campara-quinta-19h':null,
    'ana-pascual-quinta-19h':'5e9f09f9-bc7c-4f40-a8e4-9789a3844180',
    'guilherme-campara-terca-19h':'56ac6f83-929d-4292-8377-b1070146df42',
    'ana-pascual-terca-19h':'5aaa95be-8680-41de-a72d-4023d750368d'
  });
  function formatEvent(date,time) {
    if (!date || !time) return '';
    const day=new Date(date+'T12:00:00Z');
    if (!Number.isFinite(day.getTime()) || !/^\d{2}:\d{2}/.test(time)) return '';
    const weekday=new Intl.DateTimeFormat('pt-BR',{weekday:'long',timeZone:'UTC'}).format(day);
    const [h,m]=time.split(':');
    return 'Encontro online · '+weekday[0].toUpperCase()+weekday.slice(1)+', '+date.split('-').reverse().join('/')+', às '+Number(h)+'h'+(m==='00'?'':m);
  }

  return {
    formatEvent,
    reservedAlias(value){return Object.prototype.hasOwnProperty.call(legacyAliases,value);},
    legacyAlias(invite){
      if(!invite)return '';
      const id=invite.main?null:invite.slug;
      return Object.keys(legacyAliases).find(key=>legacyAliases[key]===id)||'';
    },
    async verifyAdmin(token){
      const isAdmin=await request('/rest/v1/rpc/fx_is_admin',{method:'POST',token,body:'{}'});
      if(isAdmin!==true){const error=new Error('Esta conta não tem acesso ao painel.');error.status=403;throw error;}
    },
    createAdminAuthClient(storage){
      if(!window.supabase?.createClient)throw new Error('Não foi possível carregar o login. Atualize a página.');
      return window.supabase.createClient(origin,key,{auth:{
        storageKey:'plusnm:invite-admin:session:v1',storage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false
      }});
    },
    validAlias(value) {return typeof value==='string' && value.length>=3 && value.length<=80 && alias.test(value) && !uuid.test(value);},
    async read(slug) {
      if (slug!==null && (typeof slug!=='string' || (!uuid.test(slug) && !this.validAlias(slug)))) return undefined;
      if(this.reservedAlias(slug))slug=legacyAliases[slug];
      try {
        return (await request('/rest/v1/rpc/community_invite_public_v2', {
          method:'POST',body:JSON.stringify({invite_key:slug})
        }))[0];
      } catch(error) {
        // Rollout safety: if v2 is not installed yet, legacy links remain resolvable.
        if(error.status!==404) throw error;
        if(slug===null) return (await request('/rest/v1/community_invite_settings?id=eq.1&select=id,inviter,button_url'))[0];
        if(uuid.test(slug)) return (await request('/rest/v1/rpc/community_invite_by_slug',{
          method:'POST',body:JSON.stringify({invite_slug:slug})
        }))[0];
        throw error;
      }
    },
    async list(token) {
      const [main, others] = await Promise.all([
        request(principal, {token}),
        request(table + '?select=' + fields + '&order=id.asc', {token})
      ]);
      return [...main.map(x=>({...x,main:true})), ...others.map(x=>({...x,main:false}))];
    },
    async signIn(email, password) {
      const {access_token: token} = await request('/auth/v1/token?grant_type=password', {
        method: 'POST', body: JSON.stringify({email, password})
      });
      const isAdmin = await request('/rest/v1/rpc/fx_is_admin', {
        method: 'POST', token, body: '{}'
      });
      if (isAdmin !== true) throw new Error('Esta conta não tem acesso ao painel.');
      return token;
    },
    async save(token, current, values) {
      const id=current?.id;
      const filter = id ? '&id=eq.' + id : '';
      const path = current?.main ? principal : table + '?select=' + fields + filter;
      const [saved] = await request(path, {
        method: id ? 'PATCH' : 'POST', token, headers: {Prefer: 'return=representation'},
        body: JSON.stringify(values)
      });
      if (!saved) throw new Error('A alteração não foi salva. Entre novamente e tente de novo.');
      return {...saved,main:!!current?.main};
    }
  };
})();
