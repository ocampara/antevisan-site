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
    if (!response.ok) throw new Error('Falha na solicitação (' + response.status + ').');
    return response.json();
  }

  const principal = '/rest/v1/community_invite_settings?id=eq.1&select=id,inviter,button_url';
  const table = '/rest/v1/community_invite_links';
  const fields = 'id,slug,inviter,button_url';
  return {
    async read(slug) {
      if (!slug) return (await request(principal))[0];
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(slug)) return undefined;
      return (await request('/rest/v1/rpc/community_invite_by_slug', {
        method: 'POST', body: JSON.stringify({invite_slug: slug})
      }))[0];
    },
    async list(token) {
      const [main, others] = await Promise.all([
        request(principal, {token}),
        request(table + '?select=' + fields + '&order=id.asc', {token})
      ]);
      return [...main, ...others];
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
    async save(token, id, values) {
      const filter = id ? '&id=eq.' + id : '';
      const path = id === 1 ? principal : table + '?select=' + fields + filter;
      const [saved] = await request(path, {
        method: id ? 'PATCH' : 'POST', token, headers: {Prefer: 'return=representation'},
        body: JSON.stringify(values)
      });
      if (!saved) throw new Error('A alteração não foi salva. Entre novamente e tente de novo.');
      return saved;
    }
  };
})();
