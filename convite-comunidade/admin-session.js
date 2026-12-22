/* SPA admin uses the vendored official Supabase JS SDK. Never persist a password.
   Storage key is exclusive to this panel; unchecked sessions live only in memory. */
const inviteAdminSession=(()=>{
  const KEY='plusnm:invite-admin:session:v1';
  let client=null,subscription=null,keep=false,userId=null,invalidated=()=>{};
  const memory=new Map();
  const memoryStorage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)};
  function browserStorage(){
    try{
      const s=window.localStorage;
      // Test availability without touching session data.
      const probe=KEY+':probe';s.setItem(probe,'1');s.removeItem(probe);return s;
    }catch{return null;}
  }
  function removeLocal(){
    try{window.localStorage.removeItem(KEY);}catch{}
  }
  function hasSaved(){
    try{return !!window.localStorage.getItem(KEY);}catch{return false;}
  }
  function authError(message='Sua sessão expirou. Entre novamente.'){const e=new Error(message);e.status=401;return e;}
  function stopClient(){
    subscription?.unsubscribe();subscription=null;
    client?.auth.stopAutoRefresh();client=null;userId=null;keep=false;
  }
  function newClient(remember){
    stopClient();memory.clear();
    const storage=remember?browserStorage():null;
    keep=!!storage;
    client=inviteBackend.createAdminAuthClient(storage||memoryStorage);
    return client;
  }
  async function check(session){
    if(!session?.access_token)throw authError();
    const {data,error}=await client.auth.getUser(session.access_token);
    if(error)throw error;
    if(!data?.user?.id)throw authError();
    if(userId&&userId!==data.user.id)throw authError('A conta desta sessão mudou. Entre novamente.');
    await inviteBackend.verifyAdmin(session.access_token);
    userId=data.user.id;
    return session.access_token;
  }
  async function revokeLocal(){
    const old=client,remembered=keep;
    let before=null;
    if(remembered)try{before=window.localStorage.getItem(KEY);}catch{}
    stopClient();
    // The SDK needs the session storage until local signOut finishes.
    try{return await old?.auth.signOut({scope:'local'});}
    finally{
      if(remembered)try{if(window.localStorage.getItem(KEY)===before)removeLocal();}catch{}
      memory.clear();
    }
  }
  function watch(){
    const current=client;
    subscription=current.auth.onAuthStateChange((event,session)=>{
      // Avoid async calls within the SDK auth lock.
      setTimeout(async()=>{
        if(client!==current)return;
        if(event==='SIGNED_OUT'||(session?.user?.id&&userId&&session.user.id!==userId)){
          stopClient();memory.clear();invalidated();return;
        }
        if(event!=='TOKEN_REFRESHED')return;
        try{await check(session);}catch(e){
          if([400,401,403].includes(e.status)){revokeLocal()?.catch(()=>{});invalidated();}
        }
      },0);
    }).data.subscription;
  }
  return {
    hasSaved,
    onInvalidated(fn){invalidated=fn;},
    async signIn(email,password,remember){
      // Declining remember-me does not create persistent browser storage.
      if(!remember)removeLocal();
      const sdk=newClient(remember);
      try{
        const {data,error}=await sdk.auth.signInWithPassword({email,password});
        if(error)throw error;
        const token=await check(data.session);
        watch();return {token,remembered:keep};
      }catch(e){await revokeLocal()?.catch(()=>{});throw e;}
    },
    async restore(){
      if(!hasSaved())return null;
      const sdk=newClient(true);
      if(!keep){stopClient();return null;}
      try{
        const {data,error}=await sdk.auth.getSession();
        if(error)throw error;
        const token=await check(data.session);
        watch();return {token,remembered:keep};
      }catch(e){
        if([400,401,403].includes(e.status))await revokeLocal()?.catch(()=>{});
        else stopClient();
        throw e;
      }
    },
    async accessToken(){
      if(!client)throw authError();
      const {data,error}=await client.auth.getSession();if(error)throw error;
      return check(data.session);
    },
    async signOut(){
      const result=await revokeLocal();
      if(result?.error)throw result.error;
    },
    forget(){revokeLocal()?.catch(()=>{});}
  };
})();