/* Avino welcome card: first-open greeting + first-order offer + notification opt-in.
   Shows once per device, never to a customer who already ordered, and never blocks ordering. */
const WELCOME_LS = 'avino.welcome.v1';

function welcomeSeen() { try { return !!JSON.parse(localStorage.getItem(WELCOME_LS) || 'null'); } catch (e) { return false; } }
function welcomeMarkSeen() { try { localStorage.setItem(WELCOME_LS, JSON.stringify({ at: Date.now() })); } catch (e) { } }
function welcomeOrdered() {
  if ((S.orders || []).length) return true;
  return !!(S.loyalty && S.loyalty.ok && (S.loyalty.orders_count || 0) > 0);
}

/* the offer comes from the codes the database serves, never from a hardcoded one */
function welcomeOffer() {
  const list = (S.promos || []).filter(p => p && p.code);
  const pick = list.find(p => p.code === 'WELCOME25') || list.find(p => p.type === 'fixed') || list.find(p => p.type === 'percent') || list[0];
  if (!pick) return null;
  const amount = pick.type === 'percent' ? 'خصم ' + pick.value + '%'
    : pick.type === 'fixed' ? 'خصم ' + Math.round(pick.value) + ' جنيه'
      : 'توصيل مجاني';
  const min = pick.min ? 'لأي أوردر من ' + Math.round(pick.min) + ' جنيه' : 'على أول أوردر ليك';
  return { code: pick.code, amount, min };
}

function welcomeRoute() {
  const h = (location.hash || '#/').replace(/^#\/?/, '').split('?')[0];
  const view = h.split('/')[0];
  return view === '' || view === 'menu';
}

async function paintWelcomeNotif() {
  const box = document.getElementById('wnotif'); if (!box) return;
  let st = 'off';
  try { st = await pushState(); } catch (e) { }
  if (st === 'unsupported' || st === 'demo') { box.style.display = 'none'; return; }
  box.style.display = '';
  if (st === 'on') {
    box.innerHTML = `<div class="wn-t"><b>🔔 الإشعارات مفعّلة</b><span>هنبلغك أول ما طلبك يتقبل، يتحضّر، يخرج للتوصيل، ويوصل.</span></div><span class="pstate on">مفعّلة</span>`;
    return;
  }
  if (st === 'blocked') {
    box.innerHTML = `<div class="wn-t"><b>🔔 الإشعارات مقفولة</b><span>المتصفح مانع إشعارات الموقع. عشان تعرف حالة طلبك: إعدادات المتصفح ← الإشعارات ← اسمح للموقع، وبعدها ارجع فعّلها من "حسابي".</span></div>`;
    return;
  }
  box.innerHTML = `<div class="wn-t"><b>🔔 إشعارات الطلب</b><span>فعّل الإشعارات وهنقولك أول ما طلبك يتقبل، يخرج للتوصيل، ويوصل.</span></div><button class="btn sm" id="wpushbtn" data-act="welcomePush">فعّل الإشعارات</button>`;
}

function mountWelcome() {
  if (welcomeSeen() || welcomeOrdered()) return;
  if (!welcomeRoute() || location.hash.startsWith('#/admin')) return;
  if (document.getElementById('welcome')) return;
  const off = welcomeOffer();
  if (!off) return;                    /* no live code: nothing honest to offer */
  welcomeMarkSeen();                   /* one showing per device, even if they reload instead of dismissing */
  const el = document.createElement('div');
  el.id = 'welcome';
  el.className = 'wmask';
  el.innerHTML = `<div class="wcard" role="dialog" aria-modal="true" aria-label="أهلاً بيك في أفينو">
    <button class="wx" data-act="welcomeClose" aria-label="إغلاق">✕</button>
    <div class="wtop">
      <div class="wlogo">${esc((S.settings.name || 'أ')[0])}</div>
      <h2>أهلاً بيك في ${esc(S.settings.name || 'أفينو')} 👋</h2>
      <p>أول أوردر معانا عليه هدية، وهنبلغك بحالة طلبك أول بأول.</p>
    </div>
    <div class="woffer">
      <div class="wo-h">🎁 هدية أول طلب</div>
      <div class="wo-v">${esc(off.amount)}</div>
      <div class="wo-d">${esc(off.min)} — استخدم الكود:</div>
      <div class="wcode"><b id="wcode">${esc(off.code)}</b><button class="btn sm gold" data-act="welcomeCopy">انسخ الكود</button></div>
    </div>
    <div class="wnotif" id="wnotif"></div>
    <div class="wfoot">
      <button class="btn block gold" data-act="welcomeUse">اطلب دلوقتي واستخدم الكود</button>
      <button class="btn block ghost" data-act="welcomeClose">أشوف المنيو الأول</button>
    </div>
  </div>`;
  document.body.appendChild(el);
  el.addEventListener('click', e => { if (e.target === el) dismissWelcome(); });
  paintWelcomeNotif();
}

function dismissWelcome() {
  const el = document.getElementById('welcome');
  if (el) { el.style.transition = 'opacity .14s ease'; el.style.opacity = '0'; setTimeout(() => el.remove(), 150); }
  welcomeMarkSeen();
}

async function welcomeCopy() {
  const b = document.getElementById('wcode');
  const code = ((b && b.textContent) || '').trim(); if (!code) return;
  let ok = false;
  try { await navigator.clipboard.writeText(code); ok = true; } catch (e) { }
  if (!ok) {
    try {
      const t = document.createElement('textarea');
      t.value = code; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove();
    } catch (e) { }
  }
  toast(ok ? 'اتنسخ الكود ' + code + ' ✅' : 'الكود: ' + code);
}

function welcomeUse() {
  const off = welcomeOffer();
  if (off) { S.promoPre = off.code; save(); }
  dismissWelcome();
  toast(off ? 'كود ' + off.code + ' جاهز في السلة' : 'اختار اللي يعجبك');
  location.hash = '#/menu';
}

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act;
  if (a === 'welcomeClose') dismissWelcome();
  else if (a === 'welcomeCopy') welcomeCopy();
  else if (a === 'welcomeUse') welcomeUse();
  else if (a === 'welcomePush') {
    t.disabled = true; t.textContent = 'بنجهز…';
    let ok = false; try { ok = await pushEnable(''); } catch (err) { }
    if (ok) toast('تم تفعيل الإشعارات ✅');
    paintWelcomeNotif();
  }
});

function welcomeInit() { setTimeout(mountWelcome, 250); }
window.addEventListener('hashchange', () => setTimeout(mountWelcome, 120));
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', welcomeInit);
else welcomeInit();
