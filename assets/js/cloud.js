/* Avino cloud sync (Supabase REST, publishable key) */
const CLOUD = { url: 'https://yrcfbswlwjgupshfnetk.supabase.co', key: 'sb_publishable_Vzm4nkM0lu_Gft23D1CnAw_LSqW9cPR' };

async function sb(path, opts = {}) {
  const r = await fetch(CLOUD.url + '/rest/v1/' + path, {
    ...opts,
    headers: { apikey: CLOUD.key, Authorization: 'Bearer ' + CLOUD.key, 'Content-Type': 'application/json', ...(opts.headers || {}) }
  });
  if (!r.ok) throw new Error('cloud ' + r.status);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}

async function cloudPushOrder(o) {
  try { await sb('orders', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ ...o, at: o.at }]) }); } catch (e) { console.warn('push order', e.message); }
}
async function cloudPatchOrder(id, patch) {
  try { await sb('orders?id=eq.' + encodeURIComponent(id), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) }); } catch (e) { console.warn('patch order', e.message); }
}
async function cloudPushBooking(b) {
  try { await sb('bookings', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([b]) }); } catch (e) { console.warn('push booking', e.message); }
}
async function cloudPushState() {
  try {
    await sb('app_state', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ id: 1, data: { items: S.items, categories: S.categories, promos: S.promos, settings: S.settings, seq: S.seq }, updated_at: new Date().toISOString() }]) });
  } catch (e) { console.warn('push state', e.message); }
}

function mergeOrders(remote) {
  const byId = {};
  const remoteIds = new Set(remote.map(r => r.id));
  const fresh = Date.now() - 15 * 60 * 1000;
  // drop local-only orders older than 15 min: the cloud is the source of truth for orders
  S.orders.filter(o => remoteIds.has(o.id) || new Date(o.at).getTime() > fresh).forEach(o => byId[o.id] = o);
  remote.forEach(r => {
    const o = { ...r, at: r.at || new Date().toISOString() };
    const local = byId[o.id];
    if (!local) byId[o.id] = o;
    else if (new Date(o.at) >= new Date(local.at)) byId[o.id] = { ...local, ...o };
  });
  S.orders = Object.values(byId).sort((a, b) => new Date(b.at) - new Date(a.at));
}

async function cloudPull() {
  try {
    const [orders, bookings, state] = await Promise.all([
      sb('orders?select=*&order=at.desc&limit=200'),
      sb('bookings?select=*&order=at.desc&limit=200'),
      sb('app_state?select=*&id=eq.1')
    ]);
    if (Array.isArray(orders)) mergeOrders(orders);
    if (Array.isArray(bookings)) {
      const ids = new Set(S.bookings.map(b => b.id));
      bookings.forEach(b => { if (!ids.has(b.id)) S.bookings.push(b); else { const l = S.bookings.find(x => x.id === b.id); if (l && b.status !== l.status) l.status = b.status; } });
    }
    const st = state && state[0] && state[0].data;
    if (st && st.items && st.items.length) {
      const stamp = st.updated_at || (state[0] && state[0].updated_at);
      if (!S.stateStamp || !stamp || new Date(stamp) > new Date(S.stateStamp)) {
        S.items = st.items; S.categories = st.categories || S.categories; S.promos = st.promos || S.promos; S.settings = st.settings || S.settings;
        if (st.seq) S.seq = Math.max(S.seq, st.seq);
        S.stateStamp = stamp;
      }
    }
    save();
    return true;
  } catch (e) { console.warn('pull', e.message); return false; }
}

/* background refresh for the admin board */
let _cloudTimer = null;
function startCloudWatch() {
  if (_cloudTimer) return;
  _cloudTimer = setInterval(async () => {
    if (!location.hash.startsWith('#/admin')) return;
    const ok = await cloudPull();
    if (ok) { if (typeof renderAdmin === 'function') renderAdmin(); }
  }, 20000);
}
