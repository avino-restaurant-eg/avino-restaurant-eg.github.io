// Avino push sender: Web Push (VAPID) for order-status updates and promo broadcasts.
// Deploy: supabase functions deploy notify --no-verify-jwt
// Secrets: VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT, AVINO_HOOK_SECRET, AVINO_PHONE
import webpush from 'npm:web-push@3.6.7';

const SB_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const HOOK = Deno.env.get('AVINO_HOOK_SECRET') ?? '';
const PUB = Deno.env.get('VAPID_PUBLIC') ?? '';
const PRIV = Deno.env.get('VAPID_PRIVATE') ?? '';
const SUBJ = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:owner@avino.example';
const PHONE = Deno.env.get('AVINO_PHONE') ?? '';

if (PUB && PRIV) webpush.setVapidDetails(SUBJ, PUB, PRIV);

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-staff-token, x-avino-hook',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const HEAD = { apikey: SERVICE, Authorization: 'Bearer ' + SERVICE, 'Content-Type': 'application/json' };

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(SB_URL + '/rest/v1/' + path, { ...init, headers: { ...HEAD, ...(init.headers as Record<string, string> || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error('rest ' + r.status + ' ' + t.slice(0, 200));
  return t ? JSON.parse(t) : null;
}

async function whoami(token: string) {
  if (!token) return null;
  try { return await rest('rpc/staff_whoami', { method: 'POST', body: JSON.stringify({ p_token: token }) }); }
  catch (_e) { return null; }
}

function statusMessage(status: string, order: any) {
  const n = order?.number ? '#' + order.number : '';
  const driver = (order?.driver || '').trim();
  switch (status) {
    case 'accepted':
      return { title: `طلبك ${n} اتقبل ✅`, body: 'أفينو استلم طلبك وبدأ التحضير — هنبلغك أول ما يتجهز.' };
    case 'preparing':
      return { title: `طلبك ${n} في التحضير 👨‍🍳`, body: 'المطبخ شغال على طلبك دلوقتي، قريب جدًا.' };
    case 'delivering':
      return { title: `طلبك ${n} في الطريق 🛵`, body: driver ? `المندوب ${driver} استلم طلبك وجاي عليك.` : 'المندوب استلم طلبك وجاي عليك.' };
    case 'done':
      return { title: `طلبك ${n} وصل 🎉`, body: 'بالهنا والشفا! لو حابب، قيّم تجربتك من صفحة الطلب.' };
    case 'cancelled':
      return { title: `طلبك ${n} اتلغى`, body: PHONE ? `لو محتاج توضيح اتصل بينا على ${PHONE}.` : 'لو محتاج توضيح اتصل بينا.' };
    default:
      return { title: `تحديث على طلبك ${n}`, body: 'حالة طلبك اتغيرت.' };
  }
}

async function sendAll(subs: any[], payload: Record<string, unknown>) {
  let sent = 0, failed = 0;
  const gone: string[] = [];
  const errs: Record<string, number> = {};
  const bump = (k: string) => { errs[k] = (errs[k] || 0) + 1; };
  const chunks: any[][] = [];
  for (let i = 0; i < subs.length; i += 25) chunks.push(subs.slice(i, i + 25));
  for (const chunk of chunks) {
    await Promise.all(chunk.map(async (s) => {
      const sub = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } };
      const body = JSON.stringify({ ...payload, sub_id: s.id });
      let last: any = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await webpush.sendNotification(sub, body, { TTL: 3600, urgency: 'high' });
          sent++;
          return;
        } catch (e: any) {
          last = e;
          const code = e?.statusCode;
          // 4xx other than 429 is final: the subscription itself is the problem
          if (code && code < 500 && code !== 429) break;
          await new Promise((r) => setTimeout(r, 400));
        }
      }
      failed++;
      const code = last?.statusCode;
      bump(code ? String(code) : 'neterr');
      if (code === 404 || code === 410) gone.push(s.id);
    }));
  }
  if (gone.length) {
    try { await rest('push_subs?id=in.(' + gone.join(',') + ')', { method: 'PATCH', body: JSON.stringify({ active: false }) }); } catch (_e) { /* best effort */ }
  }
  return { sent, failed, cleaned: gone.length, errors: Object.entries(errs).map(([k, v]) => k + ':' + v).join(',') };
}

async function logRow(row: Record<string, unknown>) {
  try { await rest('push_log', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify([row]) }); } catch (_e) { /* log is not critical */ }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method === 'GET') return json({ ok: true, configured: !!(PUB && PRIV && SERVICE && HOOK) });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  let body: any = {};
  try { body = await req.json(); } catch (_e) { return json({ error: 'bad json' }, 400); }

  try {
    if (body.kind === 'status') {
      if (!HOOK || req.headers.get('x-avino-hook') !== HOOK) return json({ error: 'forbidden' }, 403);
      const rows = await rest('orders?id=eq.' + encodeURIComponent(String(body.order_id || '')) + '&select=id,number,status,track_token,driver,customer');
      const order = rows && rows[0];
      if (!order) return json({ error: 'order not found' }, 404);
      if (order.status !== body.status) return json({ error: 'status changed again', now: order.status }, 409);
      const token = order.track_token;
      if (!token) return json({ ok: true, targeted: 0, sent: 0, failed: 0, reason: 'no track token' });
      const all = await rest('push_subs?select=id,endpoint,p256dh,auth,tokens&active=eq.true');
      const subs = (all || []).filter((s: any) => Array.isArray(s.tokens) && s.tokens.includes(token));
      const msg = statusMessage(body.status, order);
      const payload = { title: msg.title, body: msg.body, kind: 'status', order_id: order.id, tag: 'order-' + order.id, url: './#/track/' + encodeURIComponent(order.id) };
      const res = await sendAll(subs, payload);
      await logRow({ kind: 'status', title: msg.title, body: msg.body, order_id: order.id, status: body.status, targeted: subs.length, sent: res.sent, failed: res.failed, errors: res.errors });
      return json({ ok: true, targeted: subs.length, ...res });
    }

    if (body.kind === 'promo') {
      const who = await whoami(req.headers.get('x-staff-token') || '');
      if (!who || !['owner', 'manager'].includes(who.role)) return json({ error: 'not allowed' }, 403);
      const title = String(body.title || '').trim().slice(0, 80) || 'أفينو';
      const text = String(body.body || '').trim().slice(0, 240);
      if (text.length < 3) return json({ error: 'empty message' }, 400);
      const subs = (await rest('push_subs?select=id,endpoint,p256dh,auth&active=eq.true')) || [];
      const payload = { title, body: text, kind: 'promo', tag: 'promo-' + Date.now(), url: './' };
      const res = await sendAll(subs, payload);
      await logRow({ kind: 'promo', title, body: text, staff: who.email || who.name || '', targeted: subs.length, sent: res.sent, failed: res.failed, errors: res.errors });
      return json({ ok: true, targeted: subs.length, ...res });
    }

    return json({ error: 'unknown kind' }, 400);
  } catch (e: any) {
    return json({ error: String(e?.message || e) }, 500);
  }
});
