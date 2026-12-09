// NITRO AGHQ backend bridge: gives the page the same storage and sign-in it had on Claude, using Supabase.
(function(){
  const C = window.AGHQ_CONFIG || {};
  const gate = document.getElementById('gate');
  const gmsg = document.getElementById('gateMsg');
  const show = (t, err) => { gate.hidden = false; gmsg.textContent = t || ''; gmsg.className = err ? 'gmsg err' : 'gmsg'; };
  if (!window.supabase || !C.SUPABASE_URL || /YOUR-/.test(C.SUPABASE_URL + C.SUPABASE_ANON_KEY)) {
    show('This copy is not connected to its database yet. Fill in config.js (see README).', true);
    window.AGHQ = { ready: new Promise(() => {}) };
    window.claude = { use: () => new Promise(() => {}) };
    return;
  }
  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
  const here = location.origin + location.pathname;
  document.getElementById('gDomain').textContent = C.STAFF_DOMAIN ? '@' + C.STAFF_DOMAIN : 'your Nitro';
  const gBtn = document.getElementById('gGoogle');
  if (C.MICROSOFT_SIGN_IN === false) gBtn.hidden = true;
  gBtn.addEventListener('click', () => {
    sb.auth.signInWithOAuth({ provider: 'azure', options: { redirectTo: here, scopes: 'email', queryParams: C.STAFF_DOMAIN ? { domain_hint: C.STAFF_DOMAIN } : {} } });
  });
  document.getElementById('gForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = document.getElementById('gEmail').value.trim();
    if (!email) return;
    show('Sending…');
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: here } });
    show(error ? 'Could not send the link: ' + error.message : 'Check ' + email + ' for a sign-in link. Open it on this device.', !!error);
  });

  let resolveReady;
  const ready = new Promise(r => resolveReady = r);

  async function start(session) {
    if (window.__aghqStarted) return; window.__aghqStarted = true;
    const u = session.user;
    const name = (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || u.email;
    // Who am I allowed to be?
    const mem = await sb.rpc('is_member');
    if (mem.error || mem.data !== true) {
      show(u.email + ' is not on the Nitro staff list. Sign in with your Nitro email, or ask the site owner to add you.', true);
      document.getElementById('gOut').hidden = false;
      return;
    }
    await sb.from('profiles').upsert({ id: u.id, name, email: u.email, updated_at: new Date().toISOString() });
    const owner = (await sb.rpc('is_owner')).data === true;
    const sheet = await sb.from('sheet_data').select('data').eq('id', 1).maybeSingle();
    if (sheet.error || !sheet.data) {
      show('Signed in, but the sheet data is missing. Run seed.sql (see README).', true);
      return;
    }
    gate.hidden = true;
    document.getElementById('signedAs').textContent = name;

    const subs = {};
    function collection(c) {
      return {
        onSnapshot(cb, onErr) {
          const load = async () => {
            const { data, error } = await sb.from('docs').select('id,data').eq('collection', c);
            if (error) { onErr && onErr(error); return; }
            cb({ docs: data.map(r => ({ id: r.id, data: () => r.data })), metadata: { fromCache: false } });
          };
          load();
          if (!subs[c]) {
            subs[c] = sb.channel('docs-' + c)
              .on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: 'collection=eq.' + c }, load)
              .subscribe();
          }
          setInterval(load, 60000);
          document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
          return () => {};
        },
        doc(id) {
          return {
            async set(v) {
              const { error } = await sb.from('docs').upsert({ collection: c, id, data: v, updated_by: u.id, updated_at: new Date().toISOString() });
              if (error) throw error;
            },
            async delete() {
              const { error } = await sb.from('docs').delete().eq('collection', c).eq('id', id);
              if (error) throw error;
            }
          };
        }
      };
    }
    const db = { collection };
    const user = {
      async isOwner() { return owner; },
      async canEdit() { return owner; },
      async id() { return u.id; },
      async me() { return { id: u.id, name, isOwner: owner }; },
      async profiles(ids) {
        ids = [...new Set([].concat(ids || []))];
        const out = {};
        ids.forEach(i => out[i] = { id: i, name: '', isMe: i === u.id });
        if (!ids.length) return out;
        const { data } = await sb.from('profiles').select('id,name').in('id', ids);
        (data || []).forEach(p => out[p.id] = { id: p.id, name: p.name || '', isMe: p.id === u.id });
        return out;
      },
      async members() {
        const { data } = await sb.from('profiles').select('id,name,email,created_at').order('created_at', { ascending: false });
        return (data || []).map(p => ({ id: p.id, name: p.name || p.email, email: p.email, joined: p.created_at }));
      },
      async search(q) {
        q = (q || '').trim();
        let req = sb.from('profiles').select('id,name,email').order('name').limit(8);
        if (q) req = req.or('name.ilike.%' + q.replace(/[%,()]/g, '') + '%,email.ilike.%' + q.replace(/[%,()]/g, '') + '%');
        const { data } = await req;
        return (data || []).filter(p => p.name).map(p => ({ id: p.id, name: p.name, isMe: p.id === u.id }));
      }
    };
    window.claude = { use: async n => n === 'db' ? db : n === 'user' ? user : null };
    resolveReady(sheet.data.data);
  }

  window.claude = { use: async n => { await ready; return window.claude.use(n); } };
  window.AGHQ = {
    ready,
    signOut: async () => { await sb.auth.signOut(); location.reload(); }
  };
  document.getElementById('gOut').addEventListener('click', () => window.AGHQ.signOut());

  sb.auth.getSession().then(({ data }) => {
    if (data.session) start(data.session); else show('');
  });
  sb.auth.onAuthStateChange((ev, session) => {
    if ((ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') && session) start(session);
  });
})();
