/* Ghazala data layer - Supabase REST, no dependencies.
   Public key only; the admin gets a session token by signing in. */
const GZ = (() => {
  const BASE = 'https://yoevsherkkdzhmqzpnyq.supabase.co';
  const KEY = 'sb_publishable_mDxKqh--ZIo3F_4p-xuWMg_B_Ac1h2O';
  const SKEY = 'gz_admin_session';
  let session = null;

  function readSession() {
    try { session = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { session = null; }
    return session;
  }
  function writeSession(s) {
    session = s || null;
    if (session) localStorage.setItem(SKEY, JSON.stringify(session));
    else localStorage.removeItem(SKEY);
  }

  function expired(s) {
    return !s || !s.expires_at || (s.expires_at * 1000) < Date.now() + 30000;
  }

  async function refresh() {
    const s = session;
    if (!s || !s.refresh_token) return null;
    const r = await fetch(BASE + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    });
    if (!r.ok) { writeSession(null); return null; }
    const d = await r.json();
    const next = {
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
      email: (d.user && d.user.email) || s.email
    };
    writeSession(next);
    return next;
  }

  async function token() {
    if (!session) readSession();
    if (!session) return null;
    if (expired(session)) {
      const t = await refresh();
      return t ? t.access_token : null;
    }
    return session.access_token;
  }

  async function signIn(email, password) {
    const r = await fetch(BASE + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = (d.error_description || d.msg || d.message || '').toLowerCase();
      if (msg.indexOf('invalid') >= 0) throw new Error('الإيميل أو الباسورد غلط');
      throw new Error('مش عارفين ندخل دلوقتي، جرب تاني');
    }
    writeSession({
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
      email: (d.user && d.user.email) || email
    });
    return session;
  }

  function signOut() { writeSession(null); }

  async function currentEmail() {
    if (!session) readSession();
    return session ? session.email : null;
  }

  async function api(path, opts = {}, needAuth = false) {
    const headers = Object.assign({ apikey: KEY, 'Content-Type': 'application/json' }, opts.headers || {});
    if (needAuth) {
      const t = await token();
      if (!t) throw new Error('محتاج تسجيل دخول');
      headers.Authorization = 'Bearer ' + t;
    } else {
      headers.Authorization = 'Bearer ' + KEY;
    }
    const r = await fetch(BASE + '/rest/v1/' + path, Object.assign({}, opts, { headers }));
    const text = await r.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!r.ok) {
      const msg = (data && (data.message || data.hint || data.error)) || ('خطأ ' + r.status);
      const err = new Error(msg);
      err.status = r.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  /* Compress a picked image to a small JPEG before upload. */
  function shrink(file){
    return new Promise((res, rej)=>{
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = function(){
        const max = 1000;
        let w = img.naturalWidth, h = img.naturalHeight;
        if (w > max || h > max){ const k = Math.min(max/w, max/h); w = Math.round(w*k); h = Math.round(h*k); }
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        c.toBlob(function(b){ b ? res(b) : rej(new Error('الصورة مش راضية تترفع')); }, 'image/jpeg', 0.82);
      };
      img.onerror = function(){ rej(new Error('الملف ده مش صورة')); };
      img.src = url;
    });
  }

  return {
    KEY: KEY,
    BASE: BASE,
    readSession: readSession,
    signIn: signIn,
    signOut: signOut,
    currentEmail: currentEmail,
    token: token,
    api: api,

    /* ---------- public reads ---------- */
    products: () => api('ghazala_products?select=*&active=eq.true&order=sort.asc,name.asc'),
    settings: () => api('ghazala_settings?select=*'),

    /* ---------- customer order ---------- */
    async placeOrder(o) {
      const r = await fetch(BASE + '/rest/v1/rpc/ghazala_place_order2', {
        method: 'POST',
        headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          p_name: o.name,
          p_phone: o.phone,
          p_address: o.address || '',
          p_note: o.note || '',
          p_items: o.items,
          p_subtotal: o.subtotal,
          p_code: o.code || '',
          p_delivery: Number(o.delivery) || 0,
          p_gov: o.gov || null,
          p_km: (o.km == null || o.km === '') ? null : Number(o.km),
          p_loc: o.loc || null
        })
      });
      const text = await r.text();
      let d = null;
      try { d = text ? JSON.parse(text) : null; } catch (e) { d = null; }
      if (!r.ok) {
        const msg = (d && (d.message || d.hint)) || 'مش عارفين نسجل الطلب';
        throw new Error(msg);
      }
      const row = Array.isArray(d) ? d[0] : d;
      if (!row) throw new Error('مش عارفين نسجل الطلب');
      return row;
    },

    /* ---------- admin ---------- */
    orders: () => api('ghazala_orders?select=*&order=created_at.desc&limit=500', {}, true),
    setOrderStatus: (id, status) => api('ghazala_orders?id=eq.' + id, { method: 'PATCH', body: JSON.stringify({ status }) }, true),
    deleteOrder: (id) => api('ghazala_orders?id=eq.' + id, { method: 'DELETE' }, true),

    allProducts: () => api('ghazala_products?select=*&order=sort.asc,name.asc', {}, true),
    saveProduct: (p) => p.id
      ? api('ghazala_products?id=eq.' + p.id, { method: 'PATCH', body: JSON.stringify(p) }, true)
      : api('ghazala_products', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(p) }, true),

    codes: () => api('ghazala_codes?select=*&order=created_at.desc', {}, true),
    saveCode: (c) => c.id
      ? api('ghazala_codes?id=eq.' + c.id, { method: 'PATCH', body: JSON.stringify(c) }, true)
      : api('ghazala_codes', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(c) }, true),
    deleteCode: (id) => api('ghazala_codes?id=eq.' + id, { method: 'DELETE' }, true),

    saveSetting: (key, value) => api('ghazala_settings', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({ key, value, updated_at: new Date().toISOString() })
    }, true),

    /* ---------- photo upload (storage bucket product-photos) ---------- */
    async uploadPhoto(file){
      const t = await token();
      if (!t) throw new Error('سجل دخول تاني');
      const blob = await shrink(file);
      const name = 'p-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.jpg';
      const r = await fetch(BASE + '/storage/v1/object/product-photos/' + name, {
        method: 'POST',
        headers: {
          apikey: KEY,
          Authorization: 'Bearer ' + t,
          'Content-Type': 'image/jpeg',
          'cache-control': 'max-age=31536000',
          'x-upsert': 'true'
        },
        body: blob
      });
      if (!r.ok){
        let msg = 'الصورة مش راضية تترفع';
        try { const d = await r.json(); if (d && (d.message || d.error)) msg += ' (' + (d.message || d.error) + ')'; } catch(e){}
        throw new Error(msg);
      }
      return BASE + '/storage/v1/object/public/product-photos/' + name;
    }
  };
})();
