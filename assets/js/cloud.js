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
  if (!r.ok) {
    let msg = '', code = '';
    try { const j = await r.json(); msg = j.message || j.error_description || j.error || ''; code = j.code || ''; } catch (e) { }
    const err = new Error(msg || ('cloud ' + r.status)); err.status = r.status; err.code = code; throw err;
  }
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
  if (DEMO_LOCAL) return { ok: true, demo: true };
  // only columns that exist on the orders table; anything else makes PostgREST reject the whole row
  const row = { id: o.id, number: o.number, at: o.at, type: o.type, items: o.items, sub: o.sub, disc: o.disc,
    fee: o.fee, total: o.total, promo: o.promo, customer: o.customer, pay: o.pay, status: o.status,
    history: o.history, rating: o.rating, review: o.review, driver: o.driver || '',
    track_token: o.token || null, points_used: o.points_used || 0 };
  // the database re-prices the order (coupon, loyalty, stock). A refusal here means the order did NOT go through.
  await sb('orders', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify([row]) });
  return { ok: true };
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
      sb('orders?select=*&order=at.desc&limit=600'),
      sb('bookings?select=*&order=at.desc&limit=300'),
      sb('app_state?select=*&id=eq.1')
    ]);
    cloudPullInventory(); cloudPullCoupons();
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

/* ================= feature layer: stock, coupons, saved customers, loyalty ================= */

/* ---- inventory (stock per menu item) ---- */
let INV = {};
const invOf = id => INV[id] || null;
/* 'ok' | 'low' | 'out' */
function stockState(id) {
  const inv = INV[id]; if (!inv) return 'ok';
  if (inv.sold_out) return 'out';
  if (inv.qty === null || inv.qty === undefined) return 'ok';
  if (inv.qty <= 0) return 'out';
  return inv.qty <= (inv.low_at || 3) ? 'low' : 'ok';
}
function itemOrderable(it) { return !!it && it.available !== false && stockState(it.id) !== 'out'; }
async function cloudPullInventory() {
  try {
    const rows = await sb('inventory?select=item_id,qty,sold_out,low_at');
    const m = {};
    (rows || []).forEach(r => { m[r.item_id] = { qty: r.qty, sold_out: !!r.sold_out, low_at: r.low_at }; });
    INV = m; return true;
  } catch (e) { return false; }
}
const inventoryAdmin = () => rpc('inventory_admin', { p_token: staffToken() });
const inventorySet = (item, qty, soldOut) => rpc('inventory_set', { p_token: staffToken(), p_item: item, p_qty: qty, p_sold_out: !!soldOut });

/* ---- coupons: the database owns the codes, the discount and the usage count ---- */
async function cloudPullCoupons() {
  try {
    const list = await rpc('coupons_public', {});
    if (Array.isArray(list)) {
      S.promos = list.map(c => ({
        code: c.code, type: c.kind, value: +c.value, min: +c.min_order, desc: c.note || '',
        expires_at: c.expires_at || null, left: c.left === null || c.left === undefined ? null : +c.left
      }));
      if (S.promo && !S.promos.find(p => p.code === S.promo)) { S.promo = ''; S.promoInfo = null; }
      save();
    }
    return true;
  } catch (e) { return false; }
}
const couponCheck = (code, sub) => rpc('coupon_check', { p_code: code, p_sub: sub });
const couponsAdmin = () => rpc('coupons_admin', { p_token: staffToken() });
const couponSave = o => rpc('coupon_save', {
  p_token: staffToken(), p_code: o.code, p_kind: o.kind, p_value: +o.value || 0, p_min: +o.min || 0,
  p_max_uses: (o.max_uses === '' || o.max_uses === null || o.max_uses === undefined) ? null : +o.max_uses,
  p_expires: o.expires || '', p_note: o.note || '', p_active: o.active !== false
});
const couponToggle = (code, active) => rpc('coupon_toggle', { p_token: staffToken(), p_code: code, p_active: !!active });
const couponDelete = code => rpc('coupon_delete', { p_token: staffToken(), p_code: code });

/* ---- saved customers + loyalty points ---- */
const TOKENS_LS = 'avino.tokens';
function myTokens() { try { return JSON.parse(localStorage.getItem(TOKENS_LS) || '[]') || []; } catch (e) { return []; } }
function rememberToken(t) {
  if (!t) return;
  const a = myTokens().filter(x => x !== t); a.unshift(t);
  try { localStorage.setItem(TOKENS_LS, JSON.stringify(a.slice(0, 20))); } catch (e) { }
}
/* the device proves it is this customer by holding a tracking token of one of their orders */
async function cloudRefreshMe() {
  const phone = (S.profile || {}).phone || '';
  const tok = myTokens()[0] || '';
  if (!phone || !tok) return false;
  try {
    const me = await rpc('customer_me', { p_phone: phone, p_token: tok });
    if (!me || !me.ok) return false;
    S.loyalty = { ok: true, points: me.points || 0, orders_count: me.orders_count || 0, spend: me.spend || 0 };
    const pr = S.profile || {};
    if (!pr.name && me.name) pr.name = me.name;
    if (!pr.area && me.area) pr.area = me.area;
    if (!pr.address && me.address) pr.address = me.address;
    S.profile = pr; save();
    return true;
  } catch (e) { return false; }
}
async function cloudPullLoyaltyRules() {
  try {
    const r = await rpc('loyalty_rules', {});
    if (r) { S.loyaltyCfg = Object.assign({}, LOYALTY, r); save(); }
    return true;
  } catch (e) { return false; }
}
const customersAdmin = () => rpc('customers_admin', { p_token: staffToken() });
const loyaltyRulesSave = j => rpc('loyalty_rules_save', { p_token: staffToken(), p_json: j });

async function cloudPullExtras() {
  await Promise.all([cloudPullInventory(), cloudPullCoupons(), cloudPullLoyaltyRules()]);
  await cloudRefreshMe();
  return true;
}
