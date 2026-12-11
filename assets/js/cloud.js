/* Avino cloud sync: Supabase REST, public key + staff session tokens */
/* demo mode: ?demo=1 keeps everything on the visitor's device so a stranger's trial never reaches the restaurant */
const DEMO_LOCAL = new URLSearchParams(location.search).get('demo') === '1';
const CLOUD = { url: 'https://yrcfbswlwjgupshfnetk.supabase.co', key: 'sb_publishable_Vzm4nkM0lu_Gft23D1CnAw_LSqW9cPR' };

function staffToken() { try { return JSON.parse(sessionStorage.getItem('avino.staff') || 'null')?.token || ''; } catch (e) { return ''; } }
function staffSession() { try { return JSON.parse(sessionStorage.getItem('avino.staff') || 'null'); } catch (e) { return null; } }
function setStaffSession(s) { if (s) sessionStorage.setItem('avino.staff', JSON.stringify(s)); else sessionStorage.removeItem('avino.staff'); }
function staffRole() { return (staffSession() || {}).role || ''; }
const canManage = () => ['owner', 'manager'].includes(staffRole());
const isOwner = () => staffRole() === 'owner';

async function sb(path, opts = {}) {
  const t = staffToken();
  const r = await fetch(CLOUD.url + '/rest/v1/' + path, {
    ...opts,
    headers: {
      apikey: CLOUD.key, Authorization: 'Bearer ' + CLOUD.key,
      'Content-Type': 'application/json', ...(t ? { 'x-staff-token': t } : {}), ...(opts.headers || {})
    }
  });
  if (!r.ok) throw new Error('cloud ' + r.status);
  const txt = await r.text(); return txt ? JSON.parse(txt) : null;
}
const rpc = (fn, args) => sb('rpc/' + fn, { method: 'POST', body: JSON.stringify(args) });

/* staff auth */
async function cloudLogin(email, pass) {
  const r = await rpc('staff_login', { p_email: email, p_pass: pass });
  if (r && r.token) { setStaffSession(r); return r; }
  throw new Error((r && r.error) || 'login failed');
}
async function cloudLogout() {
  const t = staffToken();
  setStaffSession(null);
  if (t) { try { await rpc('staff_logout', { p_token: t }); } catch (e) { } }
}
async function staffExists() {
  try { const r = await rpc('staff_ready', {}); return r === true || r === 'true'; }
  catch (e) { return true; }
}
const staffBootstrap = (email, pass, name) => rpc('staff_bootstrap', { p_email: email, p_pass: pass, p_name: name });
const staffList = () => rpc('staff_list', { p_token: staffToken() });
const staffAdd = (email, pass, name, role) => rpc('staff_add', { p_token: staffToken(), p_email: email, p_pass: pass, p_name: name, p_role: role });
const staffUpdate = (id, role, active) => rpc('staff_update', { p_token: staffToken(), p_id: id, p_role: role, p_active: active });

/* customer side */
async function cloudPushOrder(o) {
  if (DEMO_LOCAL) return;
  // only columns that exist on the orders table; anything else makes PostgREST reject the whole row
  const row = { id: o.id, number: o.number, at: o.at, type: o.type, items: o.items, sub: o.sub, disc: o.disc,
    fee: o.fee, total: o.total, promo: o.promo, customer: o.customer, pay: o.pay, status: o.status,
    history: o.history, rating: o.rating, review: o.review };
  try { await sb('orders', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify([row]) }); }
  catch (e) { console.warn('push order', e.message); }
}
async function trackOrder(token) {
  try { return await rpc('track_order', { t: token }); } catch (e) { return null; }
}
async function rateOrderCloud(token, rating, review) {
  try { return await rpc('rate_order', { t: token, p_rating: rating, p_review: review || '' }); } catch (e) { return null; }
}
async function cloudPushBooking(b) {
  if (DEMO_LOCAL) return;
  try { await sb('bookings', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify([b]) }); }
  catch (e) { console.warn('push booking', e.message); }
}

/* staff side */
async function cloudPatchOrder(id, patch) {
  if (DEMO_LOCAL) return;
  const clean = {};
  for (const k of ['status', 'history', 'customer', 'rating', 'review', 'pay']) if (patch[k] !== undefined) clean[k] = patch[k];
  try { await sb('orders?id=eq.' + encodeURIComponent(id), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(clean) }); }
  catch (e) { console.warn('patch order', e.message); }
}
async function cloudDeleteOrder(id) {
  if (DEMO_LOCAL) return true;
  try { await sb('orders?id=eq.' + encodeURIComponent(id), { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); return true; }
  catch (e) { console.warn('delete order', e.message); return false; }
}
async function cloudPushState() {
  try {
    await sb('app_state', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ id: 1, data: { items: S.items, categories: S.categories, promos: S.promos, settings: S.settings, seq: S.seq }, updated_at: new Date().toISOString() }]) });
  } catch (e) { console.warn('push state', e.message); }
}

function mergeOrders(remote) {
  // staff view: the database is the source of truth; keep only very recent local orders still being pushed
  const byId = {}, remoteIds = new Set(remote.map(r => r.id)), inflight = Date.now() - 3 * 60 * 1000;
  S.orders.filter(o => !remoteIds.has(o.id) && new Date(o.at).getTime() > inflight).forEach(o => byId[o.id] = o);
  remote.forEach(r => { byId[r.id] = { ...(byId[r.id] || {}), ...r, at: r.at || new Date().toISOString() }; });
  S.orders = Object.values(byId).sort((a, b) => new Date(b.at) - new Date(a.at));
}

async function cloudPullPublic() {
  try {
    const state = await sb('app_state?select=*&id=eq.1');
    const st = state && state[0] && state[0].data;
    if (st && st.items && st.items.length) {
      const stamp = state[0].updated_at;
      if (!S.stateStamp || !stamp || new Date(stamp) > new Date(S.stateStamp)) {
        S.items = st.items; S.categories = st.categories || S.categories;
        S.promos = st.promos || S.promos; S.settings = st.settings || S.settings;
        if (st.seq) S.seq = Math.max(S.seq, st.seq);
        S.stateStamp = stamp; save();
      }
    }
    return true;
  } catch (e) { return false; }
}

async function cloudPull() {
  if (!staffToken()) return false;
  try {
    const [orders, bookings, state] = await Promise.all([
      sb('orders?select=*&order=at.desc&limit=300'),
      sb('bookings?select=*&order=at.desc&limit=300'),
      sb('app_state?select=*&id=eq.1')
    ]);
    if (Array.isArray(orders)) mergeOrders(orders);
    if (Array.isArray(bookings)) {
      const ids = new Set(S.bookings.map(b => b.id));
      bookings.forEach(b => { if (!ids.has(b.id)) S.bookings.push(b); else { const l = S.bookings.find(x => x.id === b.id); if (l && b.status !== l.status) l.status = b.status; } });
    }
    const st = state && state[0] && state[0].data;
    if (st && st.items && st.items.length) {
      const stamp = state[0].updated_at;
      if (!S.stateStamp || !stamp || new Date(stamp) > new Date(S.stateStamp)) {
        S.items = st.items; S.categories = st.categories || S.categories; S.promos = st.promos || S.promos; S.settings = st.settings || S.settings;
        if (st.seq) S.seq = Math.max(S.seq, st.seq);
        S.stateStamp = stamp;
      }
    }
    save(); return true;
  } catch (e) { console.warn('pull', e.message); return false; }
}

let _cloudTimer = null;
function playPing() {
  try {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const ctx = new A(), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.12;
    o.connect(g); g.connect(ctx.destination); o.start();
    setTimeout(() => { o.frequency.value = 1180; }, 160);
    setTimeout(() => { o.stop(); ctx.close(); }, 380);
  } catch (e) { }
}

let _knownOrderIds = null;
function startCloudWatch() {
  if (_cloudTimer) return;
  _cloudTimer = setInterval(async () => {
    if (!location.hash.startsWith('#/admin') || !staffToken()) return;
    const before = new Set((S.orders || []).map(o => o.id));
    const ok = await cloudPull();
    if (ok) {
      const fresh = (S.orders || []).filter(o => !before.has(o.id) && o.status === 'new');
      if (_knownOrderIds && fresh.length) {
        playPing();
        if (typeof toast === 'function') toast('🔔 طلب جديد وصل');
      }
      _knownOrderIds = before;
    }
    if (ok && typeof renderAdmin === 'function') renderAdmin();
  }, 15000);
}
