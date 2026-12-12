/* Avino app core: store, shell, router */
const LS = 'avino.v3';
const $ = s => document.querySelector(s);
const fmt = n => Math.round(n) + ' ج.م';
const uid = p => p + Math.random().toString(36).slice(2, 7).toUpperCase();
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nowISO = () => new Date().toISOString();
const randHex = (n = 16) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');

function defaults() {
  return {
    settings: { ...SETTINGS }, categories: CATEGORIES.map(c => ({ ...c })),
    items: ITEMS.map(i => ({ available: true, ...i })), promos: PROMOS.map(p => ({ ...p })),
    orders: [], bookings: [], favorites: [], cart: [],
    profile: { name: '', phone: '', area: '', address: '' }, seq: 1001,
    loyalty: { ok: false, points: 0, orders_count: 0, spend: 0 },
    loyaltyCfg: { ...LOYALTY }, usePoints: false, promoMsg: '', promoPre: ''
  };
}
let S = (() => {
  try {
    const r = JSON.parse(localStorage.getItem(LS));
    if (r && r.items) {
      r.items.forEach(i => { if (i.available === undefined) i.available = true; });
      if (!r.loyalty) r.loyalty = { ok: false, points: 0, orders_count: 0, spend: 0 };
      if (!r.loyaltyCfg) r.loyaltyCfg = { ...LOYALTY };
      if (r.usePoints === undefined) r.usePoints = false;
      if (r.promoMsg === undefined) r.promoMsg = '';
      if (r.promoPre === undefined) r.promoPre = '';
      return r;
    }
  } catch (e) { }
  const d = defaults(); localStorage.setItem(LS, JSON.stringify(d)); return d;
})();
function save() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { } }
function toast(msg) {
  const t = $('#toast'); t.innerHTML = `<div class="toast">${esc(msg)}</div>`;
  clearTimeout(window._tt); window._tt = setTimeout(() => t.innerHTML = '', 2600);
}
const itemById = id => S.items.find(i => i.id === id);
const catById = id => S.categories.find(c => c.id === id);
const loyaltyConf = () => Object.assign({ ...LOYALTY }, S.loyaltyCfg || {});
const earnPoints = total => Math.floor(Math.max(total, 0) / (loyaltyConf().earn_per || 10));

/* cart */
function cartCount() { return S.cart.reduce((a, c) => a + c.qty, 0); }
function cartSubtotal() { return S.cart.reduce((a, c) => a + c.price * c.qty, 0); }
function activePromo() { return S.promo ? S.promos.find(p => p.code === S.promo) : null; }
function cartTotals() {
  const sub = cartSubtotal(), p = activePromo();
  const cfg = Object.assign({ ...LOYALTY }, S.loyaltyCfg || {});
  let fee = S.settings.deliveryFee, disc = 0, freeDel = false;
  if (p && sub >= (p.min || 0)) {
    if (p.type === 'percent') disc = Math.round(sub * p.value / 100);
    else if (p.type === 'fixed') disc = Math.min(p.value, sub);
    else if (p.type === 'delivery') freeDel = true;
  }
  /* نقاط الولاء: العميل يختار يستخدمها، والحد الأقصى نسبة من قيمة الطلب */
  let pointsUsed = 0, pointsDisc = 0;
  if (S.usePoints && S.loyalty && S.loyalty.ok && cfg.point_value > 0) {
    const cap = Math.floor(Math.max(sub - disc, 0) * cfg.max_pct / 100 / cfg.point_value);
    pointsUsed = Math.min(S.loyalty.points || 0, cap);
    if (pointsUsed < cfg.min_redeem) pointsUsed = 0;
    pointsDisc = Math.round(pointsUsed * cfg.point_value);
  }
  return { sub, fee: freeDel ? 0 : fee, disc, pointsUsed, pointsDisc, freeDel, total: Math.max(0, sub - disc - pointsDisc) + (freeDel ? 0 : fee) };
}
function addToCart(line) {
  const same = S.cart.find(c => c.id === line.id && JSON.stringify(c.opts) === JSON.stringify(line.opts) && (c.note || '') === (line.note || ''));
  if (same) same.qty += line.qty; else S.cart.push(line);
  save(); toast('تمت الإضافة للسلة'); paintShell(); if (location.hash.startsWith('#/cart')) route();
}
function setQty(idx, d) {
  const c = S.cart[idx]; if (!c) return; c.qty += d; if (c.qty <= 0) S.cart.splice(idx, 1);
  save(); paintShell(); route();
}

/* shell */
function applyTheme() {
  const t = (S.settings && S.settings.theme) || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', t);
}

function paintShell() {
  const demoBar = DEMO_LOCAL ? '<div style="background:#8a6d3b;color:#fff;font-size:12px;text-align:center;padding:6px 10px">وضع ديمو — كل حاجة على جهازك، مفيش طلبات بتوصل للمطعم</div>' : '';
  if (DEMO_LOCAL && !document.getElementById('demobar')) { const d = document.createElement('div'); d.id = 'demobar'; d.innerHTML = demoBar; document.body.prepend(d); }
  const st = S.settings;
  $('#topbar').innerHTML = `<div class="top"><div class="bar">
    <a class="logo" href="#/">${S.settings.logo ? `<img class="logopic" src="${S.settings.logo}" alt="">` : `<i>${esc((S.settings.name||"مطعم")[0])}</i>`}${esc(S.settings.name||"مطعم")}</a>
    <span class="spacer"></span>
    <span class="pill ${st.open ? '' : 'off'}"><i></i>${st.open ? 'مفتوح' : 'مغلق'}</span>
    <button class="iconbtn" data-act="themeToggle" title="الوضع الليلي">🌙</button>
    <a class="iconbtn" href="#/cart">🛒${cartCount() ? `<span class="badge">${cartCount()}</span>` : ''}</a>
  </div>${st.announcement ? `<div class="announce">${esc(st.announcement)}</div>` : ''}</div>`;

  const h = location.hash || '#/';
  const nav = [['#/', '🏠', 'الرئيسية'], ['#/menu', '📖', 'المنيو'], ['#/orders', '🧾', 'طلباتي'], ['#/account', '👤', 'حسابي']];
  $('#nav').innerHTML = `<nav class="nav">${nav.map(([u, i, t]) => `<a href="${u}" class="${h === u || (u !== '#/' && h.startsWith(u)) ? 'on' : ''}"><span class="i">${i}</span>${t}</a>`).join('')}</nav>`;

  const c = cartCount();
  $('#cartbar').innerHTML = (c && !['#/cart', '#/checkout'].includes(h)) ?
    `<a class="cartbar" href="#/cart"><div><b>${c} صنف في السلة</b><br><span>${fmt(cartTotals().total)}</span></div><b>عرض السلة ←</b></a>` : '';
}

/* router */
function route() {
  document.title = (S.settings.name || 'المطعم') + ' | اطلب أونلاين';
  const tm = (location.hash || '').match(/[?&]table=(\d+)/); if (tm) window._table = tm[1];
  const h = (location.hash || '#/').replace(/^#\/?/, '').split('?')[0];
  const [view, a] = h.split('/');
  paintShell();
  const app = $('#app');
  if (view === 'admin') { renderAdmin(); return; }
  const map = { '': homeView, item: itemView, menu: menuView, cart: cartView, checkout: checkoutView, track: trackView, orders: ordersView, account: accountView, booking: bookingView, offers: offersView, about: aboutView };
  (map[view] || homeView)(a);
  window.scrollTo(0, 0);
}

/* home */
function homeView() {
  const st = S.settings;
  const top = S.items.filter(i => (i.tags || []).length).slice(0, 6);
  $('#app').innerHTML = `
  <div class="hero"><img src="assets/img/hero.jpg" alt="أفينو"><div class="ov">
    <h1>${esc(st.name)} — ${esc(st.tagline)}</h1>
    <p>اطلب أونلاين وتابع طلبك لحظة بلحظة. توصيل ${fmt(st.deliveryFee)} • ${esc(st.hoursFrom)} - ${esc(st.hoursTo)}</p>
    <div class="cta"><a class="btn gold" href="#/menu">اطلب دلوقتي</a><a class="btn ghost" href="#/booking">احجز ترابيزة</a></div>
  </div></div>
  <div class="cats">${S.categories.map(c => `<a class="cat" href="#/menu/${c.id}"><div class="ic"><img src="${c.img}" alt="${esc(c.name)}"></div>${esc(c.name)}</a>`).join('')}</div>
  <div class="sec"><h2>الأكثر طلباً 🔥</h2><a href="#/menu">كل المنيو</a></div>
  <div class="grid">${top.map(card).join('')}</div>
  <div class="sec"><h2>عروض اليوم 🎁</h2><a href="#/offers">كل العروض</a></div>
  <div class="rows">${S.promos.map(p => `<div class="row"><div class="ph" style="display:grid;place-items:center;background:#f3eddf;font-size:24px">🎁</div><div class="info"><h3>${esc(p.code)} — ${p.type === 'percent' ? p.value + '% خصم' : p.type === 'fixed' ? fmt(p.value) + ' خصم' : 'توصيل مجاني'}</h3><p>${esc(p.desc)}</p></div></div>`).join('')}</div>
  <div class="sec"><h2>ليه أفينو؟</h2></div>
  <div class="statgrid">
    <div class="stat"><div class="k">وقت التحضير</div><div class="v">${st.prepMinutes} دقيقة</div><div class="d">متوسط التجهيز</div></div>
    <div class="stat"><div class="k">الحد الأدنى</div><div class="v">${fmt(st.minOrder)}</div><div class="d">للطلب والتوصيل</div></div>
    <div class="stat"><div class="k">تقييم العملاء</div><div class="v">4.8 ★</div><div class="d">من 240 تقييم</div></div>
    <div class="stat"><div class="k">الدفع</div><div class="v">عند الاستلام</div><div class="d">كاش أو فيزا</div></div>
  </div>
  <div style="padding:8px 14px 20px"><a class="btn block ghost" href="#/booking">🍽️ احجز ترابيزة في المطعم</a></div>`;
}

function card(it) {
  const stock = stockState(it.id);
  const off = it.available === false || stock === 'out';
  const low = !off && stock === 'low' ? (invOf(it.id) || {}).qty : null;
  return `<div class="card"><a class="ph" href="#/item/${it.id}"><img src="${it.img}" alt="${esc(it.name)}" loading="lazy">
    ${(it.tags || []).includes('الأكثر طلباً') ? '<span class="tag">الأكثر طلباً</span>' : (it.tags || []).includes('مميز') ? '<span class="tag">مميز</span>' : (it.tags || []).includes('حار') ? '<span class="tag hot">حار</span>' : ''}
    <button class="fav" data-act="fav" data-id="${it.id}">${S.favorites.includes(it.id) ? '❤️' : '🤍'}</button>
    ${off ? '<div class="sold">نفد دلوقتي</div>' : low !== null ? `<div class="lowstock">باقي ${low} بس</div>` : ''}</a>
    <div class="bd"><h3>${esc(it.name)}</h3><div class="ds">${esc(it.desc)}</div>
      <div class="row"><div class="price">${fmt(it.price)} <small>يبدأ من</small></div>
      ${off ? '' : `<button class="add" data-act="add" data-id="${it.id}">+</button>`}</div></div></div>`;
}

/* menu */
let q = '', activeCat = 'all';
function menuView(cat) {
  if (cat) activeCat = cat;
  const list = S.items.filter(i => (activeCat === 'all' || i.cat === activeCat) && (!q || (i.name + ' ' + i.desc).includes(q)));
  $('#app').innerHTML = `
  <div class="search"><span>🔍</span><input id="q" placeholder="دوّر على أكلة..." value="${esc(q)}"></div>
  <div class="chips"><button class="chip ${activeCat === 'all' ? 'on' : ''}" data-act="cat" data-id="all">الكل</button>
  ${S.categories.map(c => `<button class="chip ${activeCat === c.id ? 'on' : ''}" data-act="cat" data-id="${c.id}">${esc(c.name)}</button>`).join('')}</div>
  <div class="sec"><h2>${activeCat === 'all' ? 'كل المنيو' : esc((catById(activeCat) || {}).name || '')} <small style="font-weight:600;color:#7d7a70;font-size:12px">(${list.length} صنف)</small></h2>${window._table ? `<span class="pill">🍽️ طاولة ${esc(window._table)}</span>` : ''}</div>
  ${list.length ? `<div class="grid">${list.map(card).join('')}</div>` : `<div class="empty"><div class="e">🍽️</div>مفيش نتايج للبحث ده</div>`}
  <div style="height:16px"></div>`;
  const qi = $('#q');
  qi.oninput = e => { q = e.target.value; const p = qi.selectionStart; menuView(); const n = $('#q'); n.focus(); n.setSelectionRange(p, p); };
}

/* item detail */
function itemView(id) {
  const it = itemById(id); if (!it) return homeView();
  const off = !itemOrderable(it);
  const sel = { opts: {}, qty: 1, note: '' };
  (it.opts || []).forEach(g => { const d = g.required ? (g.multi ? [] : g.choices[0].id) : (g.multi ? [] : null); sel.opts[g.id] = d; });
  const priceOf = () => {
    let p = it.price;
    (it.opts || []).forEach(g => {
      const v = sel.opts[g.id];
      if (g.multi) (v || []).forEach(cid => p += (g.choices.find(c => c.id === cid) || {}).price || 0);
      else if (v) p += (g.choices.find(c => c.id === v) || {}).price || 0;
    });
    return p;
  };
  const paint = () => {
    $('#app').innerHTML = `
    <div class="dish"><img src="${it.img}" alt="${esc(it.name)}"></div>
    <div class="wrap" style="padding-top:14px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
        <div><h1 style="font-size:21px;font-weight:800">${esc(it.name)}</h1><p style="color:#7d7a70;font-size:13px;margin-top:4px">${esc(it.desc)}</p></div>
        <div class="price" style="font-size:18px">${fmt(it.price)}</div></div>
      ${(it.opts || []).map(g => `<div class="optgroup"><h4>${esc(g.name)} <span>${g.required ? 'مطلوب' : 'اختياري'}</span></h4>
        ${g.choices.map(c => { const on = g.multi ? (sel.opts[g.id] || []).includes(c.id) : sel.opts[g.id] === c.id;
          return `<div class="opt ${on ? 'on' : ''}" data-act="opt" data-g="${g.id}" data-c="${c.id}" data-multi="${g.multi ? 1 : 0}"><div class="${g.multi ? 'c' : 'r'}">${g.multi && on ? '✓' : ''}</div><div>${esc(c.name)}</div>${c.price ? `<div class="p">${c.price > 0 ? '+' : ''}${c.price} ج.م</div>` : ''}</div>`; }).join('')}
      </div>`).join('')}
      <div class="field"><label>ملاحظات على الصنف (اختياري)</label><input id="note" placeholder="مثال: بدون بصل، حار زيادة" value="${esc(sel.note)}"></div>
      <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0 16px">
        <div class="qty"><button data-act="q" data-d="-1">−</button><span id="qv">${sel.qty}</span><button data-act="q" data-d="1">+</button></div>
        <div class="price" style="font-size:19px" id="tp">${fmt(priceOf() * sel.qty)}</div></div>
      ${off ? `<div class="pushnote">😔 الصنف ده نفد دلوقتي — بنجهزه تاني قريب. اختار حاجة تانية من المنيو.</div>` : `<button class="btn block gold" data-act="addline" style="margin-bottom:14px">أضف للسلة — <span id="bt">${fmt(priceOf() * sel.qty)}</span></button>`}
      <a class="btn block ghost" href="#/menu" style="margin-bottom:20px">رجوع للمنيو</a>
    </div>`;
    $('#note').oninput = e => sel.note = e.target.value;
  };
  window._item = { it, sel, priceOf, paint };
  paint();
  document.addEventListener('click', itemClicks);
}
function itemClicks(e) {
  const t = e.target.closest('[data-act]'); if (!t || !window._item) return;
  const { it, sel, priceOf, paint } = window._item; const a = t.dataset.act;
  if (a === 'opt') {
    const g = (it.opts || []).find(x => x.id === t.dataset.g); const cid = t.dataset.c;
    if (g.multi) { const arr = sel.opts[g.id] || []; const i = arr.indexOf(cid); i >= 0 ? arr.splice(i, 1) : arr.push(cid); sel.opts[g.id] = arr; }
    else sel.opts[g.id] = cid;
    paint();
  } else if (a === 'q') { sel.qty = Math.max(1, sel.qty + (+t.dataset.d)); paint(); }
  else if (a === 'addline') {
    if (!itemOrderable(it)) return toast('الصنف ده نفد دلوقتي');
    const opts = [];
    (it.opts || []).forEach(g => { const v = sel.opts[g.id]; if (g.multi) (v || []).forEach(c => opts.push(g.choices.find(x => x.id === c).name)); else if (v) opts.push(g.choices.find(x => x.id === v).name); });
    addToCart({ key: uid('L'), id: it.id, name: it.name, img: it.img, price: priceOf(), qty: sel.qty, opts, note: sel.note || '' });
    location.hash = '#/cart';
  }
}

/* شيل من السلة أي صنف نفد أو اتشال من المنيو */
function pruneCart() {
  if (!S.cart.length || typeof stockState !== 'function') return;
  const gone = S.cart.filter(c => { const it = itemById(c.id); return !it || !itemOrderable(it); });
  if (!gone.length) return;
  S.cart = S.cart.filter(c => gone.indexOf(c) < 0);
  save();
  setTimeout(() => toast('اتشال من السلة: ' + gone.map(g => g.name).join('، ') + ' — نفد'), 80);
}

function orderError(e) {
  const m = (e && e.message) || '';
  if (m.indexOf('SOLD_OUT:') === 0) {
    const it = itemById(m.split(':')[1]);
    return 'الصنف ' + (it ? it.name : '') + ' نفد قبل ما الطلب يوصل — شيله من السلة وجرب تاني';
  }
  if (m === 'COUPON_INVALID') return 'كود الخصم مش صحيح — شيله وجرب تاني';
  if (m === 'COUPON_INACTIVE') return 'كود الخصم مش شغال دلوقتي';
  if (m === 'COUPON_EXPIRED') return 'كود الخصم انتهت صلاحيته';
  if (m === 'COUPON_USED_UP') return 'كود الخصم خلص عدد مراته';
  if (m === 'COUPON_MIN') return 'قيمة الطلب أقل من الحد الأدنى للكود';
  return 'مش قادر أبعت الطلب — اتأكد من النت وجرب تاني';
}

async function applyCoupon() {
  const el = document.getElementById('promo'); if (!el) return;
  const code = (el.value || '').trim().toUpperCase();
  if (!code) return toast('اكتب كود الخصم');
  try {
    const r = await couponCheck(code, cartSubtotal());
    if (!r || !r.ok) { S.promo = ''; S.promoMsg = (r && r.error) || 'كود غير صحيح'; save(); route(); return; }
    S.promo = r.code;
    S.promoPre = '';
    S.promoMsg = '✓ ' + (r.free_delivery ? 'توصيل مجاني' : 'خصم ' + fmt(r.disc)) + (r.note ? ' — ' + r.note : '');
    save(); toast('تم تطبيق ' + r.code); route();
  } catch (e) {
    S.promoMsg = 'مش قادر أتحقق من الكود — جرب تاني'; save(); route();
  }
}

/* cart */
function cartView() {
  pruneCart();
  const t = cartTotals(), p = activePromo();
  const cfg = Object.assign({ ...LOYALTY }, S.loyaltyCfg || {});
  const canPoints = !!(S.loyalty && S.loyalty.ok && (S.loyalty.points || 0) >= cfg.min_redeem);
  $('#app').innerHTML = `
  <div class="sec"><h2>سلة الطلبات</h2><a href="#/menu">+ أضف أصناف</a></div>
  ${S.cart.length ? `<div class="rows">${S.cart.map((c, i) => `<div class="row"><div class="ph"><img src="${c.img}"></div>
    <div class="info"><h3>${esc(c.name)}</h3><p>${esc((c.opts || []).join(' • ') || 'بدون إضافات')}${c.note ? ' • ' + esc(c.note) : ''}</p>
    <div style="display:flex;align-items:center;justify-content:space-between;margin-top:6px"><div class="qty"><button data-act="cq" data-i="${i}" data-d="-1">−</button><span>${c.qty}</span><button data-act="cq" data-i="${i}" data-d="1">+</button></div><b class="price">${fmt(c.price * c.qty)}</b></div></div></div>`).join('')}</div>
  <div class="wrap">
    <div class="field" style="display:flex;gap:8px"><input id="promo" placeholder="كود الخصم" value="${esc(S.promo || S.promoPre || '')}" ${p ? 'disabled' : ''}><button class="btn sm ${p ? 'ghost' : ''}" data-act="${p ? 'clearpromo' : 'applycoupon'}">${p ? 'إلغاء' : 'تطبيق'}</button></div>
    ${S.promoMsg ? `<p class="pmsg ${p ? 'ok' : 'bad'}">${esc(S.promoMsg)}</p>` : (!p && S.promoPre ? `<p class="pmsg ok">🎁 كود الترحيب ${esc(S.promoPre)} جاهز — دوس تطبيق عشان ينزل خصمه.</p>` : '')}
    ${canPoints ? `<div class="loyaltyrow"><div><b>عندك ${S.loyalty.points} نقطة ولاء</b><span>كل ${cfg.min_redeem} نقطة = ${fmt(cfg.min_redeem * cfg.point_value)} خصم، بحد أقصى ${cfg.max_pct}% من الطلب</span></div><div class="sw ${S.usePoints ? 'on' : ''}" role="switch" tabindex="0" aria-checked="${S.usePoints ? 'true' : 'false'}" aria-label="استخدام نقاط الولاء" data-act="togglepoints"></div></div>` : ''}
    <div class="sum"><div><span>المجموع</span><span>${fmt(t.sub)}</span></div>
      ${t.disc ? `<div style="color:#d64545"><span>خصم ${esc(S.promo || '')}</span><span>-${fmt(t.disc)}</span></div>` : ''}
      ${t.pointsDisc ? `<div style="color:#d64545"><span>نقاط الولاء (${t.pointsUsed})</span><span>-${fmt(t.pointsDisc)}</span></div>` : ''}
      <div><span>التوصيل</span><span>${t.fee ? fmt(t.fee) : 'مجاني'}</span></div>
      <div class="tot"><span>الإجمالي</span><span>${fmt(t.total)}</span></div></div>
    ${t.sub < S.settings.minOrder ? `<p style="font-size:12.5px;color:#d64545;margin-top:10px">الحد الأدنى للطلب ${fmt(S.settings.minOrder)} — باقي ${fmt(S.settings.minOrder - t.sub)}</p>` : ''}
    <button class="btn block gold" style="margin:14px 0 20px" data-act="checkout" ${t.sub < S.settings.minOrder ? 'disabled' : ''}>متابعة الطلب ←</button>
  </div>` : `<div class="empty"><div class="e">🛒</div>سلتك فاضية<br><br><a class="btn gold" href="#/menu">اتفرج على المنيو</a></div>`}`;
}

/* checkout */
function checkoutView() {
  if (!S.cart.length) return cartView();
  const t = cartTotals(), pr = S.profile;
  const saved = !!(pr.name && pr.phone && pr.address);
  const edit = window._ckEdit === undefined ? !saved : window._ckEdit;
  const cfg = Object.assign({ ...LOYALTY }, S.loyaltyCfg || {});
  const canPoints = !!(S.loyalty && S.loyalty.ok && (S.loyalty.points || 0) >= cfg.min_redeem);
  $('#app').innerHTML = `
  <div class="sec"><h2>إتمام الطلب</h2><a href="#/cart">رجوع للسلة</a></div>
  <div class="wrap">
    <div class="seg" style="margin-bottom:14px"><button class="on" id="segd">🛵 توصيل</button><button id="segp">🏬 استلام من الفرع</button></div>
    ${saved && !edit ? `<div class="savedcard" id="savedcard">
      <div class="sc-h"><b>👤 بياناتك المحفوظة</b><button class="btn sm ghost" data-act="ckEdit">تعديل</button></div>
      <div class="sc-b"><b>${esc(pr.name)}</b> · ${esc(pr.phone)}<br>${esc(pr.area)} — ${esc(pr.address)}</div>
      <div class="sc-f">الطلب هيتبعت بنفس البيانات دي من غير ما تكتب حاجة.</div>
    </div>` : `<div id="addrbox">
      <div class="field"><label>الاسم</label><input id="cname" value="${esc(pr.name)}" placeholder="اسمك"></div>
      <div class="field"><label>رقم الموبايل</label><input id="cphone" inputmode="tel" value="${esc(pr.phone)}" placeholder="01xxxxxxxxx"></div>
      <div class="field"><label>المنطقة</label><select id="carea">${S.settings.areas.map(a => `<option ${pr.area === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></div>
      <div class="field"><label>العنوان بالتفصيل</label><input id="caddr" value="${esc(pr.address)}" placeholder="شارع، رقم العمارة، الدور، علامة مميزة"></div>
    </div>`}
    <div class="field"><label>ملاحظات للأوردر</label><input id="cnotes" placeholder="مثال: من فضلك اتصل قبل الوصول"></div>
    <div class="two">
      <div class="field"><label>وقت الطلب</label><select id="csched"><option value="asap">في أقرب وقت</option><option value="30">بعد 30 دقيقة</option><option value="60">بعد ساعة</option><option value="120">بعد ساعتين</option></select></div>
      <div class="field"><label>طريقة الدفع</label><select id="cpay"><option value="cash">كاش عند الاستلام</option><option value="card">فيزا عند الاستلام</option></select></div>
    </div>
    ${canPoints ? `<div class="loyaltyrow"><div><b>نقاطك: ${S.loyalty.points}</b><span>استخدمها دلوقتي (كل ${cfg.min_redeem} نقطة = ${fmt(cfg.min_redeem * cfg.point_value)})</span></div><div class="sw ${S.usePoints ? 'on' : ''}" role="switch" tabindex="0" aria-checked="${S.usePoints ? 'true' : 'false'}" aria-label="استخدام نقاط الولاء" data-act="togglepoints"></div></div>` : ''}
    <div class="sum" style="margin-top:14px"><div><span>${S.cart.length} صنف</span><span>${fmt(t.sub)}</span></div>
      ${t.disc ? `<div style="color:#d64545"><span>خصم ${esc(S.promo || '')}</span><span>-${fmt(t.disc)}</span></div>` : ''}
      ${t.pointsDisc ? `<div style="color:#d64545"><span>نقاط الولاء (${t.pointsUsed})</span><span>-${fmt(t.pointsDisc)}</span></div>` : ''}
      <div id="feeline"><span>التوصيل</span><span>${t.fee ? fmt(t.fee) : 'مجاني'}</span></div>
      <div class="tot"><span>الإجمالي</span><span id="ttot">${fmt(t.total)}</span></div></div>
    <p style="font-size:11.5px;color:#7d7a70;margin:10px 0">وقت التوصيل المتوقع ${S.settings.prepMinutes + 10}–${S.settings.prepMinutes + 20} دقيقة</p>
    <button class="btn block gold" id="placebtn" data-act="place" style="margin:6px 0 20px">تأكيد الطلب ✅</button>
  </div>`;
  let type = 'delivery';
  const upd = () => {
    const ab = $('#addrbox'); if (ab) ab.style.display = type === 'delivery' ? '' : 'none';
    const sc = $('#savedcard'); if (sc) sc.style.display = type === 'delivery' ? '' : 'none';
    $('#segd').classList.toggle('on', type === 'delivery'); $('#segp').classList.toggle('on', type === 'pickup');
    const tt = cartTotals(); const fee = type === 'delivery' ? tt.fee : 0;
    $('#feeline').lastElementChild.textContent = fee ? fmt(fee) : 'مجاني';
    $('#ttot').textContent = fmt(tt.sub - tt.disc - tt.pointsDisc + fee);
  };
  $('#segd').onclick = () => { type = 'delivery'; upd(); };
  $('#segp').onclick = () => { type = 'pickup'; upd(); };
  window._checkoutType = () => type;
}

/* place order — the database confirms it before the customer sees success */
async function placeOrder() {
  const btn = document.getElementById('placebtn');
  const type = window._checkoutType ? window._checkoutType() : 'delivery';
  const val = id => { const el = document.getElementById(id); return el ? el.value : null; };
  const pr = S.profile || {};
  const name = (val('cname') !== null ? String(val('cname')) : (pr.name || '')).trim();
  const phone = (val('cphone') !== null ? String(val('cphone')) : (pr.phone || '')).trim();
  const area = val('carea') !== null ? val('carea') : (pr.area || '');
  const addr = (val('caddr') !== null ? String(val('caddr')) : (pr.address || '')).trim();
  const notes = (val('cnotes') || '').trim(), pay = val('cpay') || 'cash', sched = val('csched') || 'asap';
  if (name.length < 2) return toast('اكتب اسمك من فضلك');
  if (!/^01[0-9]{9}$/.test(phone)) return toast('رقم الموبايل مش صح (11 رقم يبدأ بـ 01)');
  if (type === 'delivery' && addr.length < 5) return toast('اكتب العنوان بالتفصيل');
  pruneCart();
  if (!S.cart.length) { route(); return; }
  const q = cartTotals();
  const fee = type === 'delivery' ? q.fee : 0;
  const order = {
    id: uid('ORD'), number: S.seq++, at: nowISO(), type, token: randHex(16), driver: '', table: window._table || '',
    items: S.cart.map(c => ({ id: c.id, name: c.name, price: c.price, qty: c.qty, opts: c.opts, note: c.note })),
    sub: q.sub, disc: q.disc, points_used: q.pointsUsed, fee,
    total: Math.max(0, q.sub - q.disc - q.pointsDisc) + fee,
    promo: S.promo || '', customer: { name, phone, area, address: addr, notes, sched }, pay,
    status: 'new', history: [{ s: 'new', at: nowISO() }], rating: 0, review: ''
  };
  if (btn) { btn.disabled = true; btn.textContent = 'جارٍ إرسال الطلب…'; }
  try {
    await cloudPushOrder(order);
  } catch (e) {
    if (btn) { btn.disabled = false; btn.textContent = 'تأكيد الطلب ✅'; }
    toast(orderError(e));
    await cloudPullExtras();
    route();
    return;
  }
  S.orders.unshift(order);
  /* رقم الطلب والإجمالي النهائي من السيرفر (المتصفح مش اللي بيحددهم) */
  try {
    const rem = await trackOrder(order.token);
    if (rem) {
      if (rem.number != null) order.number = rem.number;
      if (rem.total != null) order.total = +rem.total;
      if (rem.disc != null) order.disc = +rem.disc;
      if (rem.points_used != null) order.points_used = +rem.points_used;
      if (rem.points_disc != null) order.points_disc = +rem.points_disc;
      if (rem.items) order.items = rem.items;
    }
  } catch (e) { }
  S.profile = { ...S.profile, name, phone, area: area || S.profile.area || '', address: addr || S.profile.address || '' };
  S.cart = []; S.promo = ''; S.promoMsg = ''; S.usePoints = false; window._ckEdit = undefined;
  rememberToken(order.token);
  save(); cloudRefreshMe();
  if (typeof pushBindOrder === 'function') pushBindOrder(order.token);
  location.hash = '#/track/' + order.id;
  toast('تم إرسال طلبك ✅');
}

/* track */
let _trackTimer = null;
function trackView(id) {
  if (_trackTimer) { clearInterval(_trackTimer); _trackTimer = null; }
  const o = S.orders.find(x => x.id === id); if (!o) return ordersView();
  _trackTimer = setInterval(async () => {
    if (!location.hash.startsWith('#/track/')) { clearInterval(_trackTimer); _trackTimer = null; return; }
    const cur = S.orders.find(x => x.id === id); if (!cur || !cur.token) return;
    const rem = await trackOrder(cur.token);
    if (rem) {
      let changed = false;
      if (rem.number && rem.number !== cur.number) { cur.number = rem.number; changed = true; }
      if (rem.total != null && +rem.total !== +cur.total) { cur.total = +rem.total; changed = true; }
      if (rem.status && rem.status !== cur.status) {
        cur.status = rem.status; if (rem.history) cur.history = rem.history; if (rem.driver) cur.driver = rem.driver; changed = true;
      }
      if (changed) { save(); trackView(id); paintShell(); }
    }
  }, 15000);
  const flow = o.type === 'pickup' ? ['new', 'accepted', 'preparing', 'done'] : ['new', 'accepted', 'preparing', 'delivering', 'done'];
  const labels = { new: 'تم استلام الطلب', accepted: 'المطعم قبِل الطلب', preparing: 'جاري التحضير', delivering: 'في الطريق إليك', done: 'تم التسليم' };
  const idx = flow.indexOf(o.status);
  const canCancel = o.status === 'new' || o.status === 'accepted';
  $('#app').innerHTML = `
  <div class="wrap" style="padding-top:16px">
    <div style="display:flex;justify-content:space-between;align-items:center"><h1 style="font-size:20px;font-weight:800">طلب رقم #${o.number}</h1>
      <span class="badge-st ${STATUS[o.status].cls}">${STATUS[o.status].label}</span></div>
    <p style="font-size:12.5px;color:#7d7a70;margin:4px 0 14px">${new Date(o.at).toLocaleString('ar-EG')} • ${o.type === 'delivery' ? 'توصيل' : 'استلام'}${o.customer && o.customer.sched && o.customer.sched !== 'asap' ? ' • مجدول بعد ' + o.customer.sched + ' دقيقة' : ''}${o.driver ? ' • المندوب: ' + esc(o.driver) : ''}</p>
    ${o.status === 'cancelled' ? `<div class="sum" style="color:#d64545">تم إلغاء الطلب</div>` : `<div class="steps">${flow.map((s, i) => `<div class="step ${i < idx ? 'done' : ''} ${i === idx ? 'now' : ''}"><div class="dot">${i < idx ? '✓' : i + 1}</div><div><div class="t">${labels[s]}</div><div class="s">${i === idx ? 'الوقت المتوقع: ' + (S.settings.prepMinutes + (o.type === 'delivery' ? 15 : 0)) + ' دقيقة من الاستلام' : ''}</div></div></div>`).join('')}</div>`}
    <div class="sum"><div><span>الأصناف</span><span>${o.items.reduce((a, c) => a + c.qty, 0)}</span></div>
      ${o.items.map(i => `<div style="font-size:12.5px;color:#4a5a52"><span>${i.qty}× ${esc(i.name)}</span><span>${fmt(i.price * i.qty)}</span></div>`).join('')}
      ${o.disc ? `<div style="color:#d64545"><span>خصم</span><span>-${fmt(o.disc)}</span></div>` : ''}
      <div><span>التوصيل</span><span>${o.fee ? fmt(o.fee) : 'مجاني'}</span></div>
      <div class="tot"><span>الإجمالي</span><span>${fmt(o.total)}</span></div></div>
    <div style="display:flex;gap:8px;margin:14px 0"><a class="btn ghost" style="flex:1" href="tel:${esc(S.settings.phone)}">📞 اتصل بالمطعم</a>
      ${canCancel ? `<button class="btn danger" style="flex:1" data-act="cancel" data-id="${o.id}">إلغاء الطلب</button>` : `<a class="btn" style="flex:1" href="#/menu">اطلب تاني</a>`}</div>
    ${o.status === 'done' && !o.rating ? `<div class="sum" style="text-align:center"><b>قيّم تجربتك</b><div class="stars">${[1, 2, 3, 4, 5].map(n => `<i data-act="rate" data-id="${o.id}" data-n="${n}">★</i>`).join('')}</div><p style="font-size:12px;color:#7d7a70">اضغط على النجوم للتقييم</p></div>` : o.rating ? `<div class="sum" style="text-align:center"><div class="rate">${'★'.repeat(o.rating)}${'☆'.repeat(5 - o.rating)}</div><p style="font-size:12px;color:#7d7a70">شكراً لتقييمك!</p></div>` : ''}
    <div id="pushcard"></div>
    ${o.status === 'done' ? `<div class="pushnote ok">🎁 كسبت ${earnPoints(o.total)} نقطة ولاء من الطلب ده — استخدمها في طلبك الجاي.</div>` : ''}
  </div>`;
  if (typeof mountPushCard === 'function') mountPushCard(o.token);
}

/* orders */
function ordersView() {
  $('#app').innerHTML = `<div class="sec"><h2>طلباتي</h2><a href="#/menu">اطلب جديد</a></div>
  ${S.orders.length ? `<div class="rows">${S.orders.map(o => `<div class="row" style="align-items:flex-start"><div class="ph" style="display:grid;place-items:center;background:#f3eddf;font-size:22px">🧾</div>
    <div class="info"><h3>#${o.number} — ${fmt(o.total)}</h3><p>${new Date(o.at).toLocaleDateString('ar-EG')} • ${o.items.reduce((a, c) => a + c.qty, 0)} صنف • ${o.type === 'delivery' ? 'توصيل' : 'استلام'}</p>
    <div style="display:flex;gap:6px;margin-top:6px"><span class="badge-st ${STATUS[o.status].cls}">${STATUS[o.status].label}</span>
    <a class="btn sm ghost" href="#/track/${o.id}">تفاصيل</a><button class="btn sm" data-act="reorder" data-id="${o.id}">اطلب تاني</button></div></div></div>`).join('')}</div>` :
    `<div class="empty"><div class="e">🧾</div>مفيش طلبات لسه<br><br><a class="btn gold" href="#/menu">ابدأ طلبك</a></div>`}`;
}

/* account */
function accountView() {
  const pr = S.profile;
  const cfg = loyaltyConf();
  const live = !!(S.loyalty && S.loyalty.ok);
  const points = live ? (S.loyalty.points || 0) : Math.floor(S.orders.filter(o => o.status === 'done').reduce((a, o) => a + o.total, 0) / cfg.earn_per);
  const ordersN = live ? (S.loyalty.orders_count || 0) : S.orders.length;
  $('#app').innerHTML = `<div class="wrap" style="padding-top:16px">
  <div style="display:flex;align-items:center;gap:12px;background:#fff;padding:14px;border-radius:18px;box-shadow:var(--sh)">
    <div style="width:52px;height:52px;border-radius:16px;background:var(--g);color:var(--gold);display:grid;place-items:center;font-size:22px;font-weight:800">${esc((pr.name || 'أ')[0])}</div>
    <div><h2 style="font-size:17px;font-weight:800">${esc(pr.name || 'أهلاً بيك في أفينو')}</h2><p style="font-size:12.5px;color:#7d7a70">${esc(pr.phone || 'ضيف بياناتك عشان نسرّع طلبك')}</p></div></div>
  <div class="statgrid" style="padding:12px 0"><div class="stat"><div class="k">طلباتي</div><div class="v">${ordersN}</div></div>
    <div class="stat"><div class="k">نقاط الولاء</div><div class="v">${points}</div><div class="d">تساوي ${fmt(points * cfg.point_value)} خصم</div></div></div>
  ${pr.address ? `<div class="savedcard"><div class="sc-h"><b>📍 عنوانك المحفوظ</b><a class="btn sm ghost" href="#/menu">اطلب بضغطة</a></div><div class="sc-b">${esc(pr.name)} · ${esc(pr.phone)}<br>${esc(pr.area)} — ${esc(pr.address)}</div><div class="sc-f">محفوظ مع طلباتك على السيرفر — أول ما تطلب تاني مش هتكتب حاجة.</div></div>` : ''}
  <div class="field"><label>الاسم</label><input id="pname" value="${esc(pr.name)}"></div>
  <div class="field"><label>الموبايل</label><input id="pphone" value="${esc(pr.phone)}" inputmode="tel"></div>
  <div class="field"><label>المنطقة</label><select id="parea">${S.settings.areas.map(a => `<option ${pr.area === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></div>
  <div class="field"><label>العنوان</label><input id="paddr" value="${esc(pr.address)}"></div>
  <button class="btn block" data-act="saveprofile">حفظ البيانات</button>
  <div class="sec" style="padding:18px 0 6px"><h2>المفضلة ❤️</h2></div>
  ${S.favorites.length ? `<div class="rows" style="padding:0">${S.favorites.map(id => { const it = itemById(id); return it ? `<div class="row"><div class="ph"><img src="${it.img}"></div><div class="info"><h3>${esc(it.name)}</h3><p>${fmt(it.price)}</p></div><button class="btn sm" data-act="add" data-id="${it.id}">أضف</button></div>` : ''; }).join('')}</div>` : `<p style="font-size:13px;color:#7d7a70">دوس على القلب في أي صنف لحفظه هنا.</p>`}
  <div style="display:grid;gap:8px;margin:16px 0">
    <a class="btn ghost" href="#/booking">🍽️ حجز ترابيزة</a>
    <a class="btn ghost" href="#/offers">🎁 العروض والكوبونات</a>
    <a class="btn ghost" href="#/about">ℹ️ عن المطعم ومواعيد العمل</a>
    <a class="btn ghost" href="product.html">🚀 عن النظام (عرض المنتج)</a>
    <div id="pushrow"></div>
    <button class="btn ghost" data-act="install">📲 ثبّت التطبيق على موبايلك</button>
    <a class="btn ghost" href="#/admin" style="opacity:.55">🔐 لوحة التحكم</a>
  </div></div>`;
  if (typeof mountAccountPush === 'function') mountAccountPush();
}

/* booking */
function bookingView() {
  const days = [...Array(10)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
  const slots = ['13:00', '14:00', '15:00', '16:00', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00'];
  window._bk = { date: days[0].toISOString().slice(0, 10), time: '20:00', guests: 2 };
  const paint = () => {
    $('#app').innerHTML = `<div class="sec"><h2>حجز ترابيزة</h2><a href="#/">رجوع</a></div>
    <div class="wrap">
      <p style="font-size:13px;color:#7d7a70;margin-bottom:12px">اختار اليوم والوقت وعدد الأفراد، وهنأكدلك الحجز على الموبايل.</p>
      <div class="chips" style="padding:0 0 10px">${days.map(d => `<button class="chip ${window._bk.date === d.toISOString().slice(0, 10) ? 'on' : ''}" data-act="bkdate" data-d="${d.toISOString().slice(0, 10)}">${d.toLocaleDateString('ar-EG', { weekday: 'short', day: 'numeric', month: 'short' })}</button>`).join('')}</div>
      <div class="chips" style="padding:0 0 10px">${slots.map(s => `<button class="chip ${window._bk.time === s ? 'on' : ''}" data-act="bktime" data-t="${s}">${s}</button>`).join('')}</div>
      <div class="field"><label>عدد الأفراد</label><div class="qty" style="display:inline-flex"><button data-act="bkg" data-d="-1">−</button><span>${window._bk.guests}</span><button data-act="bkg" data-d="1">+</button></div></div>
      <div class="field"><label>الاسم</label><input id="bname" value="${esc(S.profile.name)}"></div>
      <div class="field"><label>الموبايل</label><input id="bphone" value="${esc(S.profile.phone)}" inputmode="tel"></div>
      <div class="field"><label>ملاحظات</label><input id="bnotes" placeholder="ترابيزة بره، عيد ميلاد..."></div>
      <button class="btn block gold" data-act="book" style="margin-bottom:20px">تأكيد الحجز</button>
      ${S.bookings.length ? `<div class="sec" style="padding:0 0 8px"><h2>حجوزاتي</h2></div>${S.bookings.map(b => `<div class="row"><div class="ph" style="display:grid;place-items:center;background:#f3eddf;font-size:20px">🍽️</div><div class="info"><h3>${b.date} — ${b.time}</h3><p>${b.guests} أفراد • ${b.status === 'confirmed' ? 'مؤكد' : b.status === 'cancelled' ? 'ملغي' : 'قيد المراجعة'}</p></div></div>`).join('')}` : ''}
    </div>`;
  };
  window._bkPaint = paint; paint();
}

/* offers + about */
function offersView() {
  const cfg = loyaltyConf();
  $('#app').innerHTML = `<div class="sec"><h2>العروض والكوبونات</h2></div>
  ${S.promos.length ? `<div class="rows">${S.promos.map(p => `<div class="row"><div class="ph" style="display:grid;place-items:center;background:#f3eddf;font-size:24px">🎁</div>
    <div class="info"><h3>${esc(p.code)}</h3><p>${esc(p.desc || (p.type === 'percent' ? 'خصم ' + p.value + '%' : p.type === 'fixed' ? 'خصم ' + fmt(p.value) : 'توصيل مجاني'))}</p>
    <p style="color:#c9a15c;font-weight:700">الحد الأدنى ${fmt(p.min)}${p.expires_at ? ' • لحد ' + esc(p.expires_at) : ''}${p.left !== null && p.left !== undefined ? ' • باقي ' + p.left : ''}</p></div>
    <button class="btn sm gold" data-act="usecode" data-c="${esc(p.code)}">استخدم</button></div>`).join('')}</div>` : `<div class="empty"><div class="e">🎁</div>مفيش عروض شغالة دلوقتي — تابعنا قريب</div>`}
  <div class="chart" style="margin:12px 14px"><h3>نقاط الولاء 🎯</h3>
    <p style="font-size:13px;color:#7d7a70;line-height:1.9">كل ${fmt(cfg.earn_per)} في طلبك = نقطة. كل ${cfg.min_redeem} نقطة = ${fmt(cfg.min_redeem * cfg.point_value)} خصم، وتقدر تستخدمها لحد ${cfg.max_pct}% من قيمة الطلب.</p>
    <p style="font-size:13px;margin-top:8px">${S.loyalty && S.loyalty.ok ? `رصيدك الحالي: <b>${S.loyalty.points} نقطة</b> (${fmt(S.loyalty.points * cfg.point_value)})` : 'اطلب أول أوردر وهتبدأ تجمع نقاط.'}</p></div>
  <div class="sec"><h2>كومبو العيلة 👨‍👩‍👧</h2></div>
  <div class="rows"><div class="row"><div class="ph"><img src="assets/img/hero.jpg"></div><div class="info"><h3>كومبو العيلة — 4 أفراد</h3><p>بيتزا كبيرة + 4 قطع دجاج + بطاطس + 2 مشروب</p></div><b class="price">450 ج.م</b></div></div>`;
}
function aboutView() {
  const st = S.settings;
  $('#app').innerHTML = `<div class="sec"><h2>عن أفينو</h2></div><div class="wrap">
  <img src="assets/img/about.jpg" style="border-radius:18px;margin-bottom:14px" alt="أفينو">
  <p style="font-size:14px;line-height:1.9">مطبخ متوسطي في قلب بورسعيد، بنقدم بيتزا طازة على الحجر، مشويات على الفحم، وباستا إيطالي. كل الأطباق بتتحضر بعد الأوردر على طول.</p>
  <div class="sum" style="margin-top:14px"><div><span>المواعيد</span><span>${esc(st.hoursFrom)} - ${esc(st.hoursTo)}</span></div>
  <div><span>الموبايل</span><span>${esc(st.phone)}</span></div><div><span>العنوان</span><span>${esc(st.address)}</span></div>
  <div><span>التوصيل</span><span>${fmt(st.deliveryFee)} • الحد الأدنى ${fmt(st.minOrder)}</span></div></div>
  <a class="btn block" style="margin:14px 0" href="tel:${esc(st.phone)}">اتصل بينا</a></div>`;
}

/* global actions */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act, id = t.dataset.id;
  if (a === 'fav') { const i = S.favorites.indexOf(id); i >= 0 ? S.favorites.splice(i, 1) : S.favorites.push(id); save(); route(); }
  else if (a === 'add') { location.hash = '#/item/' + id; }
  else if (a === 'cat') { activeCat = id; menuView(id); paintShell(); }
  else if (a === 'cq') { setQty(+t.dataset.i, +t.dataset.d); }
  else if (a === 'applycoupon') { applyCoupon(); }
  else if (a === 'clearpromo') { S.promo = ''; S.promoPre = ''; S.promoMsg = ''; save(); route(); }
  else if (a === 'togglepoints') { S.usePoints = !S.usePoints; save(); route(); }
  else if (a === 'ckEdit') { window._ckEdit = !window._ckEdit; route(); }
  else if (a === 'checkout') { location.hash = '#/checkout'; }
  else if (a === 'place') { placeOrder(); }
  else if (a === 'cancel') { const o = S.orders.find(x => x.id === id); if (o) { o.status = 'cancelled'; o.history.push({ s: 'cancelled', at: nowISO() }); save(); cloudPatchOrder(o.id,{status:'cancelled',history:o.history}); toast('تم إلغاء الطلب'); route(); } }
  else if (a === 'rate') { const o = S.orders.find(x => x.id === id); if (o) { o.rating = +t.dataset.n; save(); if (o.token) rateOrderCloud(o.token, o.rating, o.review || ''); toast('شكراً لتقييمك ' + '★'.repeat(o.rating)); route(); } }
  else if (a === 'reorder') { const o = S.orders.find(x => x.id === id); if (o) { o.items.forEach(i => { const it = itemById(i.id); if (it) S.cart.push({ key: uid('L'), id: it.id, name: it.name, img: it.img, price: i.price, qty: i.qty, opts: i.opts || [], note: i.note || '' }); }); save(); toast('تمت إضافة أصناف الطلب للسلة'); location.hash = '#/cart'; } }
  else if (a === 'saveprofile') { S.profile = { name: $('#pname').value.trim(), phone: $('#pphone').value.trim(), area: $('#parea').value, address: $('#paddr').value.trim() }; save(); toast('تم الحفظ'); }
  else if (a === 'usecode') { S.promo = t.dataset.c; save(); toast('الكود اتحفظ — هيتطبق في السلة'); location.hash = '#/menu'; }
  else if (a === 'bkdate') { window._bk.date = t.dataset.d; window._bkPaint(); }
  else if (a === 'bktime') { window._bk.time = t.dataset.t; window._bkPaint(); }
  else if (a === 'bkg') { window._bk.guests = Math.max(1, window._bk.guests + (+t.dataset.d)); window._bkPaint(); }
  else if (a === 'book') {
    const name = $('#bname').value.trim(), phone = $('#bphone').value.trim();
    if (name.length < 2) return toast('اكتب اسمك');
    if (!/^01[0-9]{9}$/.test(phone)) return toast('رقم الموبايل مش صح');
    S.bookings.unshift({ id: uid('BK'), at: nowISO(), date: window._bk.date, time: window._bk.time, guests: window._bk.guests, name, phone, notes: $('#bnotes').value.trim(), status: 'pending' });
    const bk = S.bookings[0]; save(); cloudPushBooking(bk); toast('تم إرسال الحجز ✅ هنأكدلك قريب'); route();
  }
  else if (a === 'install') { if (window._installPrompt) { window._installPrompt.prompt(); window._installPrompt = null; } else toast('من متصفح الموبايل: مشاركة ← إضافة إلى الشاشة الرئيسية'); }
  else if (a === 'pushEnable') { pushEnable(t.dataset.token || '').then(ok => { if (ok) toast('تم تفعيل الإشعارات ✅'); route(); }); }
  else if (a === 'pushLater') { pushSavePrefs({ snooze: Date.now() + 3 * 86400000 }); const pc = document.getElementById('pushcard'); if (pc) pc.innerHTML = ''; }
  else if (a === 'pushOn') { pushEnable('').then(ok => { if (ok) toast('تم تفعيل الإشعارات ✅'); route(); }); }
  else if (a === 'pushOff') { pushDisable().then(() => { toast('تم إيقاف الإشعارات'); route(); }); }
  else if (a === 'adminlogin') { adminLogin(); }
  else if (a === 'adminout') { adminLogout(); }
  else if (a === 'adminsetup') { adminSetup(); }
  else if (a === 'admStaffAdd') { admStaffAdd(); }
  else if (a === 'admStaffRole') { admStaffRole(id, t.value); }
  else if (a === 'admStaffToggle') { admStaffToggle(id, t.dataset.active === 'true'); }
  else if (a === 'adminTab') { adminTab = t.dataset.tab; renderAdmin(); }
  else if (a === 'admPrint') { printReceipt(id); }
  else if (a === 'admDemo') { loadDemo(); }
  else if (a === 'admDemoClear') { clearDemo(); }
  else if (a === 'admPushPreset') { const pr = PUSH_PRESETS[+t.dataset.i]; if (pr) { const ti = document.getElementById('ptitle'), bi = document.getElementById('pbody'); if (ti && bi) { ti.value = pr[0]; bi.value = pr[1]; if (ti.oninput) ti.oninput(); } } }
  else if (a === 'admPushSend') { admPushConfirm(); }
  else if (a === 'admPushGo') { admPushGo(); }
  else if (a === 'admStatus') { adminStatus(id, t.dataset.s); }
  else if (a === 'admItem') { adminEditItem(id); }
  else if (a === 'admDel' || a === 'admDeleteOrder') {
    if (!isOwner()) return toast('المالك بس اللي يقدر يحذف');
    S.orders = S.orders.filter(x => x.id !== id); save(); renderAdmin();
    cloudDeleteOrder(id).then(ok => toast(ok ? 'تم حذف الطلب' : 'اتحذف من الشاشة بس — مش من السيرفر'));
  }
  else if (a === 'admDriver') {
    const el = document.getElementById('drv-' + id), o = S.orders.find(x => x.id === id);
    if (!el || !o) return;
    o.driver = el.value.trim(); o.customer = o.customer || {}; o.customer.driver = o.driver;
    save(); cloudPatchOrder(id, { customer: o.customer }); toast('تم حفظ المندوب');
  }
  else if (a === 'admToggleItem') { const it = itemById(id); it.available = !it.available; save(); cloudPushState(); renderAdmin(); }
  else if (a === 'admSaveItem') { adminSaveItem(id); }
  else if (a === 'admNewItem') { adminEditItem(null); }
  else if (a === 'admBooking') { const b = S.bookings.find(x => x.id === id); if (b) { b.status = t.dataset.s; save(); renderAdmin(); } }
  else if (a === 'admCouponSave') { admCouponSave(); }
  else if (a === 'admCouponToggle') { admCouponToggle(t.dataset.c, t.dataset.on === 'true'); }
  else if (a === 'admCouponDel') { admCouponDel(t.dataset.c); }
  else if (a === 'admLoyaltySave') { admLoyaltySave(); }
  else if (a === 'admInvStep') { admInvStep(id, +t.dataset.d); }
  else if (a === 'admInvOut') { admInvOut(id, t.dataset.out === 'true'); }
  else if (a === 'admReport') { window._repPeriod = t.dataset.p; renderAdmin(); }
  else if (a === 'admReportCsv') { adminReportCsv(); }
  else if (a === 'admSetting') { adminToggleSetting(t.dataset.k); }
  else if (a === 'themeToggle') { S.settings.theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; save(); applyTheme(); cloudPushState(); }
  else if (a === 'admLogoClear') { S.settings.logo = ''; save(); cloudPushState(); renderAdmin(); }
  else if (a === 'admSaveSettings') { adminSaveSettings(); }
  else if (a === 'adminFilter') { window._adminFilter = t.dataset.f; renderAdmin(); }
  else if (a === 'admExport') { adminExport(); }
  else if (a === 'admReset') { admReset(); }
  else if (a === 'closeSheet') { $('#sheet').innerHTML = ''; }
});

/* white-label: PWA name and icon follow the restaurant's settings */
function applyBrand() {
  try {
    const st = S.settings || {};
    const icons = st.logo
      ? [{ src: st.logo, sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: st.logo, sizes: '512x512', type: 'image/png', purpose: 'any' }]
      : [{ src: 'assets/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
         { src: 'assets/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
         { src: 'assets/icons/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }];
    const mf = { name: (st.name || 'المطعم') + ' — اطلب أونلاين', short_name: st.name || 'المطعم',
      description: st.tagline || '', lang: 'ar', dir: 'rtl', start_url: './', scope: './', display: 'standalone',
      orientation: 'portrait', background_color: '#faf7f0', theme_color: '#123a2c', icons };
    const url = URL.createObjectURL(new Blob([JSON.stringify(mf)], { type: 'application/manifest+json' }));
    const link = document.querySelector('link[rel=manifest]');
    if (link && !link.dataset.dynamic) { link.dataset.dynamic = '1'; link.href = url; }
  } catch (e) { }
}

/* boot */
function boot() {
  window.addEventListener('hashchange', route);
  window.addEventListener('storage', () => { S = JSON.parse(localStorage.getItem(LS) || '{}').items ? JSON.parse(localStorage.getItem(LS)) : S; paintShell(); });
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window._installPrompt = e; });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  applyBrand(); applyTheme();
  route();
  (staffToken() ? cloudPull() : cloudPullPublic()).then(ok => {
    if (ok) { paintShell(); route(); }
    cloudPullExtras().then(() => { if (!location.hash.startsWith('#/admin')) route(); });
  });
  startCloudWatch();
}
