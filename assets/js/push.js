/* Avino push notifications: Web Push subscriptions + admin broadcast client */
const VAPID_PUBLIC = 'BILOi1y-kyw3MHMmjz_z0wTLu5KMNv-QZm20LzFvisRyRgyhEVACl3V0qQtFjY_GDliFkRGL_fD7ZAS3mkH8Dnw';
const PUSH_LS = 'avino.push';

function pushPrefs() { try { return JSON.parse(localStorage.getItem(PUSH_LS) || '{}') || {}; } catch (e) { return {}; } }
function pushSavePrefs(o) { try { localStorage.setItem(PUSH_LS, JSON.stringify({ ...pushPrefs(), ...o })); } catch (e) { } }

function b64urlToU8(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const b = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...b].map(c => c.charCodeAt(0)));
}
function pushSupported() {
  return !DEMO_LOCAL && ('Notification' in window) && ('serviceWorker' in navigator) && ('PushManager' in window) && window.isSecureContext;
}
/* off | on | blocked | unsupported | demo */
async function pushState() {
  if (DEMO_LOCAL) return 'demo';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub && Notification.permission === 'granted') return 'on';
  } catch (e) { }
  return 'off';
}

async function pushEnable(token) {
  if (!pushSupported()) { toast('المتصفح ده مش بيدعم الإشعارات'); return false; }
  let perm = Notification.permission;
  if (perm === 'default') { try { perm = await Notification.requestPermission(); } catch (e) { perm = 'denied'; } }
  if (perm !== 'granted') {
    toast(perm === 'denied' ? 'الإشعارات مقفولة — افتح إعدادات المتصفح واسمح للموقع' : 'محتاجين إذن الإشعارات');
    return false;
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToU8(VAPID_PUBLIC) });
    const j = sub.toJSON();
    const pr = S.profile || {};
    await rpc('push_subscribe', {
      p_endpoint: sub.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth,
      p_token: token || null, p_name: pr.name || '', p_phone: pr.phone || '', p_ua: navigator.userAgent || ''
    });
    pushSavePrefs({ enabled: true, at: Date.now(), snooze: 0 });
    return true;
  } catch (e) {
    console.warn('push subscribe', e.message);
    toast('مش قادر أفعل الإشعارات دلوقتي');
    return false;
  }
}

async function pushDisable() {
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) {
      try { await rpc('push_unsubscribe', { p_endpoint: sub.endpoint }); } catch (e) { }
      await sub.unsubscribe();
    }
  } catch (e) { }
  pushSavePrefs({ enabled: false, at: Date.now() });
}

/* keep this device bound to every order it places, so status pushes reach it */
async function pushBindOrder(token) {
  if (!token || DEMO_LOCAL) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && await reg.pushManager.getSubscription();
    if (!sub || Notification.permission !== 'granted') return;
    await rpc('push_bind_token', { p_endpoint: sub.endpoint, p_token: token });
  } catch (e) { }
}

/* the card shown on the order tracking page right after a first order */
async function mountPushCard(token) {
  const el = document.getElementById('pushcard'); if (!el) return;
  const st = await pushState();
  if (st === 'on') { el.innerHTML = `<div class="pushnote ok">🔔 تمام — هنبعتلك إشعار على الموبايل كل ما حالة طلبك تتغير.</div>`; return; }
  if (st === 'blocked') { el.innerHTML = `<div class="pushnote">🔕 الإشعارات مقفولة للموقع ده من إعدادات المتصفح. لو عايز تعرف حالة طلبك أول بأول، افتح إعدادات المتصفح ← الإشعارات ← اسمح للموقع.</div>`; return; }
  if (st === 'unsupported' || st === 'demo') return;
  const p = pushPrefs();
  if (p.snooze && Date.now() < p.snooze) return;
  el.innerHTML = `<div class="pushcard">
    <div class="pc-ic">🔔</div>
    <div class="pc-t"><b>تعرف حالة طلبك أول بأول</b><span>فعّل الإشعارات وهنبلغك كل ما طلبك يتقبل، يتحضّر، يخرج للتوصيل، ويوصل.</span></div>
    <div class="pc-a"><button class="btn sm gold" data-act="pushEnable" data-token="${esc(token || '')}">تفعيل الإشعارات</button><button class="btn sm ghost" data-act="pushLater">مش دلوقتي</button></div></div>`;
}

/* account page row */
async function mountAccountPush() {
  const el = document.getElementById('pushrow'); if (!el) return;
  const st = await pushState();
  const label = { on: 'مفعّلة', off: 'مقفولة', blocked: 'مقفولة من المتصفح', unsupported: 'المتصفح مش بيدعمها', demo: 'مش متاحة في الديمو' }[st] || '';
  el.innerHTML = `<div class="pushrow"><div><b>🔔 الإشعارات</b><span>${st === 'on' ? 'هنبلغك بكل تحديث في طلبك وبعروض المطعم.' : st === 'blocked' ? 'الموقع ممنوع من الإشعارات في إعدادات المتصفح.' : st === 'unsupported' ? 'متصفحك مش بيدعم الإشعارات.' : 'فعّلها عشان تعرف حالة طلبك والعروض أول بأول.'}</span></div>
    <div style="display:flex;gap:6px;align-items:center"><span class="pstate ${st === 'on' ? 'on' : ''}">${label}</span>
    ${st === 'on' ? `<button class="btn sm ghost" data-act="pushOff">إيقاف</button>` : (st === 'off' ? `<button class="btn sm gold" data-act="pushOn">تفعيل</button>` : '')}</div></div>`;
}

/* admin: broadcast through the edge function, staff token verified server-side */
async function pushSendBroadcast(title, body) {
  const r = await fetch(CLOUD.url + '/functions/v1/notify', {
    method: 'POST',
    headers: { apikey: CLOUD.key, 'Content-Type': 'application/json', 'x-staff-token': staffToken() },
    body: JSON.stringify({ kind: 'promo', title, body })
  });
  let j = {}; try { j = await r.json(); } catch (e) { }
  if (!r.ok) throw new Error((j && (j.error || j.message)) || ('http ' + r.status));
  return j;
}
async function pushStats() { try { return await rpc('push_stats', { p_token: staffToken() }) || {}; } catch (e) { return {}; } }

/* in-app banner when a push lands while the app is open (also proof of delivery in tests) */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', e => {
    const d = e.data || {};
    if (d.type !== 'avino-push') return;
    if (typeof toast === 'function') toast('🔔 ' + (d.title || 'إشعار') + ' — ' + (d.body || ''));
  });
}
