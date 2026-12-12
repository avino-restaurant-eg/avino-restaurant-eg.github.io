/* Avino admin dashboard */
let adminTab = 'dash';
const isAdmin = () => !!staffToken();
async function adminLogin() {
  const email = (($('#aemail') || {}).value || '').trim(), pass = ($('#apass') || {}).value || '';
  if (!email || !pass) return toast('اكتب الإيميل وكلمة المرور');
  try { await cloudLogin(email, pass); toast('أهلاً بيك'); adminTab = 'dash'; renderAdmin(); }
  catch (e) { toast('الإيميل أو كلمة المرور غلط'); }
}
async function adminSetup() {
  const name = (($('#aname') || {}).value || '').trim(), email = (($('#aemail') || {}).value || '').trim(), pass = ($('#apass') || {}).value || '';
  if (!email || pass.length < 8) return toast('اكتب الإيميل وكلمة مرور 8 حروف على الأقل');
  try {
    const r = await staffBootstrap(email, pass, name);
    if (r && r.error) return toast('الحساب موجود بالفعل');
    await cloudLogin(email, pass); toast('تم إنشاء حساب المالك ✅'); renderAdmin();
  } catch (e) { toast('مش قادر أنشئ الحساب'); }
}
function adminLogout() { cloudLogout().then(() => { adminTab = 'dash'; renderAdmin(); }); }

function loginScreen() {
  const app = $('#app'); $('#topbar').innerHTML = ''; $('#nav').innerHTML = ''; $('#cartbar').innerHTML = '';
  app.innerHTML = `<div class="alogin"><div id="loginbox"><h1>لوحة إدارة ${esc(S.settings.name || 'المطعم')}</h1><p>جارٍ التحقق…</p></div></div>`;
  staffExists().then(exists => {
    const box = $('#loginbox'); if (!box) return;
    box.innerHTML = exists
      ? `<h1>لوحة إدارة ${esc(S.settings.name || 'المطعم')}</h1><p>ادخل بإيميل المطعم والباسورد</p>
        <div class="field"><label>الإيميل</label><input id="aemail" type="email" inputmode="email" placeholder="الإيميل"></div>
        <div class="field"><label>كلمة المرور</label><input id="apass" type="password" placeholder="••••••••"></div>
        <button class="btn block gold" data-act="adminlogin">دخول</button>
        <a class="btn block ghost" style="margin-top:8px" href="#/">رجوع للموقع</a>`
      : `<h1>إعداد المالك</h1><p>أول مرة: أنشئ حساب المالك للمطعم</p>
        <div class="field"><label>اسم المطعم / المالك</label><input id="aname" placeholder="اسمك"></div>
        <div class="field"><label>الإيميل</label><input id="aemail" type="email" inputmode="email"></div>
        <div class="field"><label>كلمة المرور</label><input id="apass" type="password" placeholder="8 حروف على الأقل"></div>
        <button class="btn block gold" data-act="adminsetup">إنشاء حساب المالك</button>
        <a class="btn block ghost" style="margin-top:8px" href="#/">رجوع للموقع</a>`;
    const pass = $('#apass'); if (pass) pass.addEventListener('keydown', e => { if (e.key === 'Enter') (exists ? adminLogin() : adminSetup()); });
  });
}

function renderAdmin() {
  /* an async admin action can finish after the user has left the dashboard */
  if (!location.hash.startsWith('#/admin')) return;
  document.body.classList.add('admin');
  $('#cartbar').innerHTML = ''; $('#nav').innerHTML = '';
  if (!isAdmin()) { loginScreen(); return; }
  const app = $('#app');
  const all = [['dash', '📊 الرئيسية', ['owner', 'manager']], ['orders', '🧾 الطلبات', ['owner', 'manager', 'cashier', 'kitchen']], ['kitchen', '👨‍🍳 المطبخ', ['owner', 'manager', 'kitchen']], ['reports', '📈 التقارير', ['owner', 'manager']], ['menu', '📖 المنيو', ['owner', 'manager']], ['inventory', '📦 المخزون', ['owner', 'manager', 'kitchen']], ['bookings', '🍽️ الحجوزات', ['owner', 'manager', 'cashier']], ['customers', '👥 العملاء', ['owner', 'manager', 'cashier']], ['promos', '🎁 العروض', ['owner', 'manager']], ['notifs', '🔔 الإشعارات', ['owner', 'manager']], ['staff', '👤 الفريق', ['owner']], ['settings', '⚙️ الإعدادات', ['owner', 'manager']]];
  const role = staffRole();
  const tabs = all.filter(t => t[2].includes(role)).map(t => [t[0], t[1]]);
  if (!tabs.find(t => t[0] === adminTab)) adminTab = tabs[0][0];
  $('#topbar').innerHTML = `<div class="atop"><a class="logo" href="#/admin">${S.settings.logo ? `<img class="logopic" src="${S.settings.logo}" alt="">` : `<i>${esc((S.settings.name || 'م')[0])}</i>`}${esc(S.settings.name || 'المطعم')} — إدارة</a><span class="spacer"></span>
    <span class="pill ${S.settings.open ? '' : 'off'}" style="background:rgba(255,255,255,.15);color:#fff"><i></i>${S.settings.open ? 'مفتوح' : 'مغلق'}</span>
    <span style="font-size:11.5px;opacity:.85">${esc((staffSession() || {}).name || '')} · ${esc(roleLabel(role))}</span>
    <a class="iconbtn" href="#/" title="الموقع">🌐</a><button class="iconbtn" data-act="adminout">⏻</button></div>
    <div class="atabs">${tabs.map(([k, t]) => `<button class="atab ${adminTab === k ? 'on' : ''}" data-act="adminTab" data-tab="${k}">${t}</button>`).join('')}</div>`;
  const v = { dash: adminDash, orders: adminOrders, kitchen: adminKitchen, reports: adminReports, menu: adminMenu, inventory: adminInventory, bookings: adminBookings, customers: adminCustomers, promos: adminPromos, notifs: adminNotifs, staff: adminStaff, settings: adminSettings };
  app.innerHTML = `<div class="apanel">${(v[adminTab] || adminDash)()}</div>`;
}


function todayKey(d) { return new Date(d).toISOString().slice(0, 10); }
function adminStatus(id, st) {
  const o = S.orders.find(x => x.id === id); if (!o) return;
  o.status = st; o.history.push({ s: st, at: nowISO() }); save();
  cloudPatchOrder(o.id, { status: st, history: o.history });
  renderAdmin(); toast('تم تحديث حالة الطلب #' + o.number);
}

function adminDash() {
  const today = todayKey(new Date());
  const to = S.orders.filter(o => todayKey(o.at) === today);
  const rev = to.filter(o => o.status !== 'cancelled').reduce((a, o) => a + o.total, 0);
  const pending = S.orders.filter(o => o.status === 'new').length;
  const active = S.orders.filter(o => ['accepted', 'preparing', 'delivering'].includes(o.status)).length;
  const avg = to.length ? Math.round(rev / to.length) : 0;
  const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); const k = todayKey(d);
    const total = S.orders.filter(o => todayKey(o.at) === k && o.status !== 'cancelled').reduce((a, o) => a + o.total, 0);
    return { k, label: d.toLocaleDateString('ar-EG', { weekday: 'short' }), total }; });
  const max = Math.max(1, ...days.map(d => d.total));
  const counts = {};
  S.orders.forEach(o => o.items.forEach(i => counts[i.name] = (counts[i.name] || 0) + i.qty));
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const ratings = S.orders.filter(o => o.rating);
  return `<div class="statgrid" style="padding:0">
    <div class="stat"><div class="k">طلبات النهاردة</div><div class="v">${to.length}</div><div class="d">${pending} جديد • ${active} شغال</div></div>
    <div class="stat"><div class="k">مبيعات النهاردة</div><div class="v">${fmt(rev)}</div><div class="d">متوسط ${fmt(avg)}</div></div>
    <div class="stat"><div class="k">إجمالي الطلبات</div><div class="v">${S.orders.length}</div></div>
    <div class="stat"><div class="k">تقييم العملاء</div><div class="v">${ratings.length ? (ratings.reduce((a, o) => a + o.rating, 0) / ratings.length).toFixed(1) : '—'} ★</div><div class="d">${ratings.length} تقييم</div></div></div>
  <div class="chart"><h3>مبيعات آخر 7 أيام</h3><div class="bars">${days.map(d => `<div class="bar" style="height:${Math.round(d.total / max * 85) + 6}px" title="${fmt(d.total)}"><span>${d.label}</span></div>`).join('')}</div><div style="height:16px"></div></div>
  <div class="chart"><h3>الأصناف الأكثر طلباً</h3>${top.length ? top.map(([n, c]) => `<div style="display:flex;justify-content:space-between;font-size:13px;padding:5px 0;border-bottom:1px solid #f2eee5"><span>${esc(n)}</span><b>${c}</b></div>`).join('') : '<p style="font-size:13px;color:#7d7a70">لسه مفيش طلبات</p>'}</div>
  ${(function () {
      const low = S.items.filter(i => stockState(i.id) === 'out' || stockState(i.id) === 'low');
      if (!low.length) return '';
      return `<div class="chart"><h3>تنبيهات المخزون ⚠️</h3>${low.map(i => `<div style="display:flex;justify-content:space-between;font-size:13px;padding:5px 0;border-bottom:1px solid #f2eee5"><span>${esc(i.name)}</span><b style="color:${stockState(i.id) === 'out' ? '#d64545' : '#c07a13'}">${stockState(i.id) === 'out' ? 'نفد' : 'باقي ' + invOf(i.id).qty}</b></div>`).join('')}
        <button class="btn sm ghost" style="margin-top:10px" data-act="adminTab" data-tab="inventory">افتح المخزون</button></div>`;
    })()}
  <div class="chart"><h3>آخر الطلبات</h3>${S.orders.slice(0, 5).map(o => `<div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;padding:6px 0;border-bottom:1px solid #f2eee5"><span>#${o.number} • ${esc(o.customer.name)}</span><span class="badge-st ${STATUS[o.status].cls}">${STATUS[o.status].label}</span><b>${fmt(o.total)}</b></div>`).join('') || '<p style="font-size:13px;color:#7d7a70">مفيش طلبات لسه</p>'}</div>`;
}

function adminOrders() {
  const f = window._adminFilter || 'new';
  const chips = [['new', 'جديد'], ['accepted', 'مقبول'], ['preparing', 'تحضير'], ['delivering', 'في الطريق'], ['done', 'مكتمل'], ['cancelled', 'ملغي'], ['all', 'الكل']];
  const list = S.orders.filter(o => f === 'all' || o.status === f);
  return `<div class="chips" style="padding:0 0 10px">${chips.map(([k, t]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="adminFilter" data-f="${k}">${t} (${k === 'all' ? S.orders.length : S.orders.filter(o => o.status === k).length})</button>`).join('')}</div>
  ${list.length ? list.map(o => `<div class="ocard"><div class="h"><div><b>#${o.number} — ${esc(o.customer.name)}</b><div class="m">${new Date(o.at).toLocaleString('ar-EG')} • ${o.type === 'delivery' ? 'توصيل' : 'استلام'} • ${o.pay === 'cash' ? 'كاش' : 'فيزا'}</div></div><span class="badge-st ${STATUS[o.status].cls}">${STATUS[o.status].label}</span></div>
    <div class="items">${o.items.map(i => `${i.qty}× ${esc(i.name)}${(i.opts || []).length ? ' <span style="color:#9a948a">(' + esc(i.opts.join(' • ')) + ')</span>' : ''}${i.note ? ' — ' + esc(i.note) : ''}`).join('<br>')}</div>
    ${o.type === 'delivery' ? `<div class="m">📍 ${esc(o.customer.area)} — ${esc(o.customer.address)}<br>📞 ${esc(o.customer.phone)}</div>` : `<div class="m">🏬 استلام من الفرع • 📞 ${esc(o.customer.phone)}</div>`}
    ${o.customer.notes ? `<div class="m">📝 ${esc(o.customer.notes)}</div>` : ''}
    ${o.customer.sched && o.customer.sched !== 'asap' ? `<div class="m">⏰ مجدول بعد ${esc(o.customer.sched)} دقيقة</div>` : ''}
    ${o.sched && o.sched !== 'asap' ? `<div class="m">⏰ مجدول بعد ${esc(o.sched)} دقيقة</div>` : ''}
    ${o.type === 'delivery' ? `<div class="m" style="display:flex;gap:6px;align-items:center;margin-top:6px"><span>🛵 المندوب:</span><input id="drv-${o.id}" value="${esc(o.driver || '')}" placeholder="اسم المندوب" style="padding:6px 8px;font-size:12.5px"><button class="btn sm ghost" data-act="admDriver" data-id="${o.id}">حفظ</button></div>` : ''}
    <div class="h" style="margin-top:8px"><b style="font-size:15px">${fmt(o.total)}</b>${o.disc ? `<span class="m">خصم ${esc(o.coupon_code || o.promo || '')} ${fmt(o.disc)}</span>` : ''}${o.points_used ? `<span class="m">نقاط −${fmt(o.points_disc || 0)}</span>` : ''}</div>
    <div class="acts">
      ${o.status === 'new' ? `<button class="btn sm" data-act="admStatus" data-id="${o.id}" data-s="accepted">✅ قبول</button><button class="btn sm danger" data-act="admStatus" data-id="${o.id}" data-s="cancelled">✖ رفض</button>` : ''}
      ${STATUS[o.status].next ? `<button class="btn sm gold" data-act="admStatus" data-id="${o.id}" data-s="${STATUS[o.status].next}">➡ ${STATUS[o.status].next === 'delivering' ? 'خرج للتوصيل' : STATUS[o.status].next === 'done' ? 'تم التسليم' : 'ابدأ التحضير'}</button>` : ''}
      ${['new', 'accepted'].includes(o.status) ? `<button class="btn sm ghost" data-act="admStatus" data-id="${o.id}" data-s="cancelled">إلغاء</button>` : ''}
      <a class="btn sm ghost" href="tel:${esc(o.customer.phone)}">📞</a><button class="btn sm ghost" data-act="admPrint" data-id="${o.id}">🖨️</button>${isOwner() ? `<button class="btn sm danger" data-act="admDeleteOrder" data-id="${o.id}">🗑</button>` : ''}</div></div>`).join('') : `<div class="empty"><div class="e">🧾</div>مفيش طلبات في القسم ده</div>`}`;
}

function adminMenu() {
  return `<div style="display:flex;gap:8px;margin-bottom:12px"><button class="btn sm gold" data-act="admNewItem">+ صنف جديد</button><a class="btn sm ghost" href="#/menu">شكل المنيو للعميل</a></div>
  ${S.categories.map(c => `<div class="chart"><h3>${esc(c.name)}</h3>
    ${S.items.filter(i => i.cat === c.id).map(i => `<div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid #f2eee5">
      <img src="${i.img}" style="width:46px;height:38px;border-radius:8px;object-fit:cover">
      <div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:700">${esc(i.name)}</div><div style="font-size:11px;color:#7d7a70">${fmt(i.price)} ${i.available ? '' : '• مخفي من المنيو'}</div></div>
      <span class="chip-mini ${stockState(i.id) === 'out' ? 'bad' : stockState(i.id) === 'low' ? 'warn' : 'ok'}">${stockState(i.id) === 'out' ? 'نفد' : stockState(i.id) === 'low' ? 'باقي ' + invOf(i.id).qty : 'متوفر'}</span>
      <button class="btn sm ${stockState(i.id) === 'out' ? 'gold' : 'danger'}" data-act="admInvOut" data-id="${i.id}" data-out="${stockState(i.id) === 'out' ? 'false' : 'true'}">${stockState(i.id) === 'out' ? 'رجّعه' : 'نفد'}</button>
      <button class="btn sm ghost" data-act="admToggleItem" data-id="${i.id}">${i.available ? 'إخفاء' : 'إظهار'}</button>
      <button class="btn sm" data-act="admItem" data-id="${i.id}">تعديل</button></div>`).join('')}</div>`).join('')}`;
}

function adminEditItem(id) {
  const it = id ? itemById(id) : { id: '', cat: S.categories[0].id, name: '', desc: '', price: 0, img: 'assets/img/margherita.jpg', available: true, tags: [], opts: [] };
  window._editItem = it;
  $('#sheet').innerHTML = `<div class="mask"><div class="sheet"><div class="grab"></div>
    <div class="hd"><h3>${id ? 'تعديل صنف' : 'صنف جديد'}</h3><button class="iconbtn" data-act="closeSheet">✕</button></div>
    <div class="bd">
      <div class="field"><label>الاسم</label><input id="iname" value="${esc(it.name)}"></div>
      <div class="field"><label>الوصف</label><input id="idesc" value="${esc(it.desc)}"></div>
      <div class="two"><div class="field"><label>السعر (ج.م)</label><input id="iprice" type="number" value="${it.price}"></div>
      <div class="field"><label>القسم</label><select id="icat">${S.categories.map(c => `<option value="${c.id}" ${it.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div></div>
      <div class="field"><label>رابط الصورة</label><input id="iimg" value="${esc(it.img)}"></div>
      <div class="field"><label>شارة (اختياري)</label><input id="itag" value="${esc((it.tags || [])[0] || '')}" placeholder="مميز / الأكثر طلباً / حار"></div>
      <button class="btn block gold" data-act="admSaveItem" data-id="${it.id}">حفظ الصنف</button>
    </div></div></div>`;
}
function adminSaveItem(id) {
  const name = $('#iname').value.trim(), price = +$('#iprice').value;
  if (!name || !(price > 0)) return toast('اكتب الاسم والسعر');
  const data = { name, desc: $('#idesc').value.trim(), price, cat: $('#icat').value, img: $('#iimg').value.trim() || 'assets/img/margherita.jpg', tags: $('#itag').value.trim() ? [$('#itag').value.trim()] : [] };
  if (id) { const it = itemById(id); Object.assign(it, data); }
  else S.items.push({ id: uid('n'), available: true, opts: OPT[data.cat] || [], ...data });
  save(); cloudPushState(); $('#sheet').innerHTML = ''; renderAdmin(); toast('تم الحفظ');
}

function adminBookings() {
  const list = S.bookings;
  return list.length ? list.map(b => `<div class="ocard"><div class="h"><div><b>${esc(b.name)} — ${b.guests} أفراد</b><div class="m">${b.date} • ${b.time} • ${esc(b.phone)}</div></div>
    <span class="badge-st ${b.status === 'confirmed' ? 'st-done' : b.status === 'cancelled' ? 'st-cancelled' : 'st-new'}">${b.status === 'confirmed' ? 'مؤكد' : b.status === 'cancelled' ? 'ملغي' : 'قيد المراجعة'}</span></div>
    ${b.notes ? `<div class="m">📝 ${esc(b.notes)}</div>` : ''}
    <div class="acts">${b.status === 'pending' ? `<button class="btn sm" data-act="admBooking" data-id="${b.id}" data-s="confirmed">✅ تأكيد</button><button class="btn sm danger" data-act="admBooking" data-id="${b.id}" data-s="cancelled">رفض</button>` : ''}<a class="btn sm ghost" href="tel:${esc(b.phone)}">📞 اتصل</a></div></div>`).join('') : `<div class="empty"><div class="e">🍽️</div>مفيش حجوزات</div>`;
}

/* ---------- customers: saved details + loyalty, from the database ---------- */
let CUSTOMERS = null;
async function loadCustomers(force) {
  if (CUSTOMERS && !force) return CUSTOMERS;
  try { const r = await customersAdmin(); CUSTOMERS = Array.isArray(r) ? r : []; } catch (e) { CUSTOMERS = null; }
  return CUSTOMERS;
}
function adminCustomers() {
  setTimeout(async () => {
    const list = await loadCustomers(true);
    const el = document.getElementById('custlist'); if (!el) return;
    if (!list) {
      /* offline fallback: derive from the orders we have */
      const map = {};
      S.orders.forEach(o => { const k = (o.customer || {}).phone || '—'; map[k] = map[k] || { name: (o.customer || {}).name, phone: k, orders_count: 0, spend: 0, points: 0, last_at: o.at }; map[k].orders_count++; map[k].spend += (+o.total || 0); if (o.at > map[k].last_at) map[k].last_at = o.at; });
      el.innerHTML = renderCustomerRows(Object.values(map).sort((a, b) => b.spend - a.spend));
      return;
    }
    el.innerHTML = renderCustomerRows(list);
  }, 40);
  return `<div class="statgrid" style="padding:0 0 10px">
    <div class="stat"><div class="k">عملاء مسجلين</div><div class="v" id="cnum">—</div><div class="d">بموبايلهم وطلباتهم</div></div>
    <div class="stat"><div class="k">نقاط ولاء متاحة</div><div class="v" id="cpts">—</div><div class="d">عند العملاء دلوقتي</div></div></div>
  <div class="chart"><h3>العملاء</h3><p style="font-size:12px;color:#7d7a70;margin-bottom:10px">بيانات كل عميل محفوظة على السيرفر: الاسم والموبايل والعنوان ونقاط الولاء — فأول ما يطلب تاني مش بيكتب حاجة.</p>
    <div id="custlist"><p style="font-size:13px;color:#7d7a70">جارٍ التحميل…</p></div></div>`;
}
function renderCustomerRows(list) {
  const n = document.getElementById('cnum'), p = document.getElementById('cpts');
  if (n) n.textContent = list.length;
  if (p) p.textContent = list.reduce((a, c) => a + (+c.points || 0), 0);
  return list.length ? `<table class="tbl"><tr><th>العميل</th><th>الطلبات</th><th>الإجمالي</th><th>نقاط</th><th>آخر طلب</th></tr>
    ${list.map(c => `<tr><td><b>${esc(c.name || '—')}</b><br><span style="color:#7d7a70;font-size:11.5px">${esc(c.phone)}</span>${c.address ? `<br><span style="color:#9a948a;font-size:11px">${esc(c.area || '')} — ${esc(c.address)}</span>` : ''}</td><td>${c.orders_count || 0}</td><td>${fmt(c.spend || 0)}</td><td>${c.points || 0}</td><td>${c.last_at ? new Date(c.last_at).toLocaleDateString('ar-EG') : '—'}</td></tr>`).join('')}</table>`
    : `<div class="empty"><div class="e">👥</div>مفيش عملاء لسه — أول طلب بيسجل العميل أوتوماتيك</div>`;
}

/* ---------- coupons: codes live in the database, the discount is re-priced server-side ---------- */
let COUPONS = null;
async function loadCoupons(force) {
  if (COUPONS && !force) return COUPONS;
  try { const r = await couponsAdmin(); COUPONS = Array.isArray(r) ? r : []; } catch (e) { COUPONS = null; }
  return COUPONS;
}
function couponKindLabel(k) { return k === 'percent' ? 'نسبة %' : k === 'fixed' ? 'مبلغ ثابت' : 'توصيل مجاني'; }
function adminPromos() {
  setTimeout(async () => {
    const list = await loadCoupons(true);
    const el = document.getElementById('couponlist'); if (!el) return;
    if (!list) { el.innerHTML = '<p style="font-size:13px;color:#d64545">مش قادر أجيب الأكواد من السيرفر — اتأكد من النت</p>'; return; }
    const today = new Date().toISOString().slice(0, 10);
    const live = list.filter(c => c.active && (!c.expires_at || c.expires_at >= today) && (c.max_uses === null || c.max_uses === undefined || c.used < c.max_uses));
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set('cnlive', live.length);
    set('cnused', list.reduce((a, c) => a + (+c.used || 0), 0));
    set('cndisc', fmt(list.reduce((a, c) => a + (+c.revenue || 0), 0)));
    el.innerHTML = list.length ? list.map(c => {
      const expired = c.expires_at && c.expires_at < today;
      const out = c.max_uses !== null && c.max_uses !== undefined && c.used >= c.max_uses;
      const state = !c.active ? ['موقوف', 'st-cancelled'] : expired ? ['منتهي', 'st-cancelled'] : out ? ['خلص', 'st-cancelled'] : ['شغال', 'st-done'];
      return `<div class="ocard"><div class="h"><div><b>${esc(c.code)}</b><div class="m">${couponKindLabel(c.kind)}${c.kind === 'delivery' ? '' : ' — ' + (c.kind === 'percent' ? c.value + '%' : fmt(c.value))} • الحد الأدنى ${fmt(c.min_order)}${c.expires_at ? ' • لحد ' + esc(c.expires_at) : ''}</div></div>
        <span class="badge-st ${state[1]}">${state[0]}</span></div>
      ${c.note ? `<div class="m">${esc(c.note)}</div>` : ''}
      <div class="m">اتستخدم ${c.used || 0}${c.max_uses ? ' من ' + c.max_uses : ''} مرة • إجمالي خصومات ${fmt(c.revenue || 0)}</div>
      <div class="acts"><button class="btn sm ${c.active ? 'ghost' : ''}" data-act="admCouponToggle" data-c="${esc(c.code)}" data-on="${c.active ? 'false' : 'true'}">${c.active ? 'إيقاف' : 'تشغيل'}</button>
        ${isOwner() ? `<button class="btn sm danger" data-act="admCouponDel" data-c="${esc(c.code)}">حذف</button>` : ''}</div></div>`;
    }).join('') : '<p style="font-size:13px;color:#7d7a70">لسه مفيش أكواد — اعمل أول كود من الفورم فوق.</p>';
  }, 40);
  return `<div class="statgrid" style="padding:0 0 10px">
    <div class="stat"><div class="k">أكواد شغالة</div><div class="v" id="cnlive">—</div></div>
    <div class="stat"><div class="k">مرات استخدام</div><div class="v" id="cnused">—</div></div>
    <div class="stat"><div class="k">خصومات اتاخدت</div><div class="v" id="cndisc">—</div></div></div>
  <div class="chart"><h3>كود خصم جديد</h3>
    <div class="two"><div class="field"><label>الكود</label><input id="ccode" placeholder="NIGHT20" style="text-transform:uppercase"></div>
      <div class="field"><label>نوع الخصم</label><select id="ckind"><option value="percent">نسبة %</option><option value="fixed">مبلغ ثابت</option><option value="delivery">توصيل مجاني</option></select></div></div>
    <div class="two"><div class="field"><label>القيمة</label><input id="cvalue" type="number" inputmode="decimal" placeholder="20"></div>
      <div class="field"><label>الحد الأدنى للطلب</label><input id="cmin" type="number" inputmode="decimal" placeholder="0"></div></div>
    <div class="two"><div class="field"><label>أقصى عدد استخدامات</label><input id="cmax" type="number" inputmode="numeric" placeholder="بدون حد"></div>
      <div class="field"><label>ينتهي في</label><input id="cexp" type="date"></div></div>
    <div class="field"><label>وصف يظهر للعميل</label><input id="cnote" placeholder="خصم 20% لحد 12 بالليل"></div>
    <button class="btn block gold" data-act="admCouponSave">حفظ الكود</button>
    <p style="font-size:11.5px;color:#7d7a70;margin-top:8px">الخصم بيتحسب ويتأكد على السيرفر وقت الطلب — يعني مفيش طريقة حد يستخدم كود منتهي أو يعدي حد الاستخدامات.</p></div>
  <div class="chart"><h3>الأكواد</h3><div id="couponlist"><p style="font-size:13px;color:#7d7a70">جارٍ التحميل…</p></div></div>
  <div class="chart"><h3>قواعد نقاط الولاء</h3>
    <p style="font-size:12.5px;color:#7d7a70;margin-bottom:10px">النقاط بتتحسب على السيرفر وقت ما الطلب يوصل، والعميل بيستخدمها في الطلب الجاي.</p>
    <div class="two"><div class="field"><label>كل كام جنيه = نقطة</label><input id="lrearn" type="number" value="${loyaltyConf().earn_per}"></div>
      <div class="field"><label>قيمة النقطة (ج.م)</label><input id="lpval" type="number" step="0.05" value="${loyaltyConf().point_value}"></div></div>
    <div class="two"><div class="field"><label>أقل عدد نقاط للاستخدام</label><input id="lmin" type="number" value="${loyaltyConf().min_redeem}"></div>
      <div class="field"><label>أقصى نسبة من الطلب %</label><input id="lmax" type="number" value="${loyaltyConf().max_pct}"></div></div>
    <button class="btn block" data-act="admLoyaltySave">حفظ قواعد النقاط</button></div>`;
}
async function admCouponSave() {
  const g = id => ((document.getElementById(id) || {}).value || '');
  const code = g('ccode'), kind = g('ckind') || 'percent', value = g('cvalue'), min = g('cmin'), max = g('cmax'), exp = g('cexp'), note = g('cnote');
  if (!code.trim()) return toast('اكتب الكود');
  if (kind !== 'delivery' && !(+value > 0)) return toast('اكتب قيمة الخصم');
  try {
    const r = await couponSave({ code, kind, value, min, max_uses: max, expires: exp, note, active: true });
    if (r && r.error) return toast(r.error);
    COUPONS = null; await cloudPullCoupons(); renderAdmin();
    toast('تم حفظ الكود ' + (r.code || code));
  } catch (e) { toast('مش قادر أحفظ الكود'); }
}
async function admCouponToggle(code, on) {
  try { await couponToggle(code, on); COUPONS = null; await cloudPullCoupons(); renderAdmin(); }
  catch (e) { toast('فشل التحديث'); }
}
async function admCouponDel(code) {
  if (!confirm('حذف الكود ' + code + '؟')) return;
  try { await couponDelete(code); COUPONS = null; await cloudPullCoupons(); renderAdmin(); toast('اتحذف'); }
  catch (e) { toast('فشل الحذف'); }
}

function adminSettings() {
  const st = S.settings;
  return `<div class="switch"><span>المطعم ${st.open ? 'مفتوح' : 'مغلق'} للطلبات</span><div class="sw ${st.open ? 'on' : ''}" data-act="admSetting" data-k="open"></div></div>
  <div class="chart"><h3>بيانات المطعم</h3>
    <div class="field"><label>اسم المطعم</label><input id="sname" value="${esc(st.name)}"></div>
    <div class="field"><label>شعار المطعم</label>
      <div style="display:flex;gap:8px;align-items:center">
        <div style="width:52px;height:52px;border-radius:12px;background:#f2eee2;display:flex;align-items:center;justify-content:center;overflow:hidden">${st.logo ? `<img src="${st.logo}" style="width:100%;height:100%;object-fit:cover">` : `<b style="color:#123a2c">${esc((st.name || 'م')[0])}</b>`}</div>
        <input type="file" id="slogo" accept="image/*" style="font-size:12px;flex:1">
        ${st.logo ? '<button class="btn sm ghost" data-act="admLogoClear">مسح</button>' : ''}
      </div></div>
    <div class="field"><label>الموبايل</label><input id="sphone" value="${esc(st.phone)}"></div>
    <div class="field"><label>العنوان</label><input id="saddr" value="${esc(st.address)}"></div>
    <div class="two"><div class="field"><label>من</label><input id="sfrom" value="${esc(st.hoursFrom)}"></div><div class="field"><label>إلى</label><input id="sto" value="${esc(st.hoursTo)}"></div></div>
    <div class="two"><div class="field"><label>سعر التوصيل</label><input id="sfee" type="number" value="${st.deliveryFee}"></div><div class="field"><label>الحد الأدنى</label><input id="smin" type="number" value="${st.minOrder}"></div></div>
    <div class="field"><label>وقت التحضير (دقيقة)</label><input id="sprep" type="number" value="${st.prepMinutes}"></div>
    <div class="field"><label>شريط الإعلان</label><input id="sann" value="${esc(st.announcement)}"></div>
    <button class="btn block gold" data-act="admSaveSettings">حفظ الإعدادات</button></div>
  <div class="chart"><h3>QR المنيو للطاولات</h3><p style="font-size:12px;color:#7d7a70;margin-bottom:8px">كل كود يفتح منيو المطعم مربوط برقم الطاولة.</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px">${[1, 2, 3, 4, 5, 6].map(n => `<div style="text-align:center;font-size:12px"><img src="https://quickchart.io/qr?size=180&margin=1&text=${encodeURIComponent(location.origin + location.pathname + '#/menu?table=' + n)}" style="width:100%;border-radius:10px;background:#fff" alt="QR طاولة ${n}" loading="lazy"><div>طاولة ${n}</div></div>`).join('')}</div></div>
  <div class="chart"><h3>الأدوات</h3><div style="display:grid;gap:8px">
    <button class="btn ghost" data-act="admDemo">🎬 تحميل بيانات ديمو للعرض</button>
    <button class="btn ghost" data-act="admDemoClear">🧹 مسح بيانات الديمو</button>
    <button class="btn ghost" data-act="admExport">⬇ تصدير الطلبات CSV</button>
    <button class="btn ghost danger" data-act="admReset">🗑 إعادة ضبط بيانات الديمو</button></div></div>`;
}
function adminToggleSetting(k) { S.settings[k] = !S.settings[k]; save(); cloudPushState(); renderAdmin(); }
function adminSaveSettings() {
  const st = S.settings;
  st.name = $('#sname').value.trim() || st.name; st.phone = $('#sphone').value.trim(); st.address = $('#saddr').value.trim();
  st.hoursFrom = $('#sfrom').value; st.hoursTo = $('#sto').value;
  st.deliveryFee = +$('#sfee').value || 0; st.minOrder = +$('#smin').value || 0; st.prepMinutes = +$('#sprep').value || 25;
  st.announcement = $('#sann').value;
  const f = $('#slogo') && $('#slogo').files && $('#slogo').files[0];
  if (f) {
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = 192;
        const x = c.getContext('2d'); const side = Math.min(im.width, im.height);
        x.drawImage(im, (im.width - side) / 2, (im.height - side) / 2, side, side, 0, 0, 192, 192);
        st.logo = c.toDataURL('image/png');
        save(); cloudPushState(); renderAdmin(); toast('تم حفظ الشعار والإعدادات');
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
    return;
  }
  save(); cloudPushState(); renderAdmin(); toast('تم حفظ الإعدادات');
}
function adminExport() {
  const rows = [['رقم', 'التاريخ', 'الاسم', 'الموبايل', 'النوع', 'الحالة', 'الإجمالي']];
  S.orders.forEach(o => rows.push([o.number, o.at, o.customer.name, o.customer.phone, o.type, o.status, o.total]));
  const csv = '\ufeff' + rows.map(r => r.join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'avino-orders.csv'; a.click();
}
function admReset() { if (confirm('هتتمسح كل الطلبات والحجوزات وترجع المنيو الأصلية. متأكد؟')) { localStorage.removeItem('avino.v3'); location.reload(); } }

function roleLabel(r) { return ({ owner: 'مالك', manager: 'مدير', cashier: 'كاشير', kitchen: 'مطبخ' })[r] || r; }

/* kitchen screen */
function adminKitchen() {
  const live = S.orders.filter(o => ['new', 'accepted', 'preparing'].includes(o.status));
  if (!live.length) return `<div class="empty"><div class="e">👨‍🍳</div>مفيش طلبات في المطبخ دلوقتي</div>`;
  return `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h2 style="font-size:17px">طلبات المطبخ (${live.length})</h2><span style="font-size:12px;color:#7d7a70">تحديث تلقائي</span></div>
  ${live.map(o => {
    const mins = Math.round((Date.now() - new Date(o.at).getTime()) / 60000);
    const late = mins > 20;
    return `<div class="ocard" style="${late ? 'border-right:5px solid #d64545' : 'border-right:5px solid #2e8b57'}">
      <div class="h"><div><b style="font-size:18px">#${o.number}</b><div class="m">${o.type === 'delivery' ? 'توصيل' : 'استلام'} • ${mins} دقيقة ${late ? '⚠️ متأخر' : ''}</div></div>
        <span class="badge-st ${STATUS[o.status].cls}">${STATUS[o.status].label}</span></div>
      <div style="margin:8px 0;font-size:15px;line-height:1.9">${o.items.map(i => `<div><b>${i.qty}×</b> ${esc(i.name)}${(i.opts || []).length ? ` <span style="font-size:12px;color:#9a948a">(${esc(i.opts.join(' • '))})</span>` : ''}${i.note ? `<div style="font-size:12px;color:#c07a13">📝 ${esc(i.note)}</div>` : ''}</div>`).join('')}</div>
      <div class="acts">
        ${o.status === 'new' ? `<button class="btn" data-act="admStatus" data-id="${o.id}" data-s="accepted">قبول</button>` : ''}
        ${o.status === 'accepted' ? `<button class="btn gold" data-act="admStatus" data-id="${o.id}" data-s="preparing">ابدأ التحضير</button>` : ''}
        ${o.status === 'preparing' ? `<button class="btn" data-act="admStatus" data-id="${o.id}" data-s="${o.type === 'pickup' ? 'done' : 'delivering'}">${o.type === 'pickup' ? 'جاهز للاستلام' : 'خرج للتوصيل'}</button>` : ''}
      </div></div>`;
  }).join('')}`;
}

/* ---------- notifications: status pushes are automatic, promos are composed here ---------- */
const PUSH_PRESETS = [
  ['🔥 عرض الليلة', 'خصم 20% على البيتزا لحد 12 بالليل — استخدم كود NIGHT20 عند الطلب.'],
  ['🎁 كومبو العيلة', 'كومبو العيلة بـ 450 ج.م بس: بيتزا كبيرة + 4 قطع دجاج + بطاطس + 2 مشروب.'],
  ['🛵 توصيل مجاني', 'توصيل مجاني على كل الطلبات فوق 200 ج.م النهاردة — استخدم كود FREEDEL.'],
  ['🕒 مفتوح لحد متأخر', 'أفينو مفتوح لحد 2 بعد منتصف الليل — اطلب دلوقتي وهنوصلك سخن.']
];
function pushPrev(title, body) {
  return `<div class="pushprev"><div class="pp-h">🟢 ${esc(S.settings.name || 'أفينو')} · دلوقتي</div>
    <div class="pp-t">${esc(title || 'عنوان الإشعار')}</div>
    <div class="pp-b">${esc(body || 'نص الرسالة هيظهر هنا')}</div>
    <div class="pp-a">اضغط للفتح</div></div>`;
}
function adminNotifs() {
  setTimeout(() => {
    const t = document.getElementById('ptitle'), b = document.getElementById('pbody');
    if (t && b) {
      const upd = () => { const pv = document.getElementById('pprev'); if (pv) pv.innerHTML = pushPrev(t.value, b.value); };
      t.oninput = upd; b.oninput = upd; upd();
    }
    loadPushStats();
  }, 40);
  return `<div class="statgrid" style="padding:0 0 10px">
    <div class="stat"><div class="k">عملاء مفعّلين الإشعارات</div><div class="v" id="psubs">—</div><div class="d">على موبايلهم</div></div>
    <div class="stat"><div class="k">إشعارات اتبعتت</div><div class="v" id="psent">—</div><div class="d">آخر 7 أيام</div></div></div>
  <div class="chart"><h3>إشعار عروض لكل العملاء</h3>
    <p style="font-size:12.5px;color:#7d7a70;margin-bottom:10px">اكتب رسالة قصيرة وهتوصل لكل عميل مفعّل الإشعارات. راجعها قبل الإرسال، ومفيش رجوع بعد كده.</p>
    <div class="chips" style="padding:0 0 10px">${PUSH_PRESETS.map((p, i) => `<button class="chip" data-act="admPushPreset" data-i="${i}">${esc(p[0])}</button>`).join('')}</div>
    <div class="field"><label>العنوان</label><input id="ptitle" maxlength="60" value="${esc(S.settings.name || 'أفينو')}"></div>
    <div class="field"><label>نص الرسالة</label><textarea id="pbody" rows="3" maxlength="200" placeholder="مثال: النهاردة خصم 20% على البيتزا لحد 12 بالليل 🍕"></textarea></div>
    <div id="pprev">${pushPrev(S.settings.name || 'أفينو', '')}</div>
    <button class="btn block gold" id="psendbtn" data-act="admPushSend">إرسال لكل المشتركين</button>
    <p style="font-size:11.5px;color:#7d7a70;margin-top:8px">الإرسال بيمشي من السيرفر بمفتاح خاص مش موجود في الموقع، والعميل يقدر يوقف الإشعارات من حسابه في أي وقت.</p>
  </div>
  <div class="chart"><h3>إشعارات حالة الطلب</h3>
    <p style="font-size:12.5px;color:#7d7a70;line-height:1.8">بتتبعت تلقائي من السيرفر للعميل صاحب الطلب لوحده، أول ما تغيّر حالة الطلب من تاب الطلبات أو شاشة المطبخ: اتقبل، في التحضير، خرج للتوصيل، وصل، أو اتلغى. كل إشعار بيحمل رقم الطلب، وإشعار جديد لنفس الطلب بيستبدل القديم عشان شاشة العميل متتكدسش.</p></div>
  <div class="chart"><h3>سجل الإرسال</h3><div id="pushlog"><p style="font-size:13px;color:#7d7a70">جارٍ التحميل…</p></div></div>
  <div class="chart"><h3>تأكيدات الاستلام</h3><div id="pushreceipts"><p style="font-size:13px;color:#7d7a70">جارٍ التحميل…</p></div></div>`;
}
async function loadPushStats() {
  const r = await pushStats();
  window._pushSubs = r.subs || 0;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('psubs', window._pushSubs); set('psent', r.sent7 || 0);
  const btn = document.getElementById('psendbtn');
  if (btn) btn.textContent = `إرسال لكل المشتركين (${window._pushSubs})`;
  const log = document.getElementById('pushlog');
  if (log) {
    const rows = r.log || [];
    log.innerHTML = rows.length ? rows.map(x => `<div class="plogrow"><div><b>${esc(x.title || '—')}</b><span>${esc((x.body || '').slice(0, 60))}</span></div>
      <div style="text-align:left;white-space:nowrap"><span class="pstate ${x.kind === 'promo' ? 'on' : ''}">${x.kind === 'promo' ? 'عروض' : 'حالة طلب'}</span><br><small>${new Date(x.at).toLocaleString('ar-EG')} · ${x.sent || 0}/${x.targeted || 0}</small></div></div>`).join('')
      : '<p style="font-size:13px;color:#7d7a70">لسه مفيش إشعارات اتبعتت</p>';
  }
  const rc = document.getElementById('pushreceipts');
  if (rc) {
    const rs = r.receipts || [];
    rc.innerHTML = rs.length ? rs.map(x => `<div style="font-size:12px;padding:5px 0;border-bottom:1px solid #f2eee5"><b>${esc(x.title || '')}</b> · <span style="color:#7d7a70">${new Date(x.at).toLocaleString('ar-EG')}</span></div>`).join('')
      : '<p style="font-size:12.5px;color:#7d7a70">بتظهر هنا لما إشعار يوصل فعلاً على موبايل عميل.</p>';
  }
}
function admPushConfirm() {
  const title = ((document.getElementById('ptitle') || {}).value || '').trim();
  const body = ((document.getElementById('pbody') || {}).value || '').trim();
  if (body.length < 3) return toast('اكتب نص الرسالة الأول');
  if (!(window._pushSubs > 0)) return toast('مفيش عملاء مفعّلين الإشعارات لسه');
  window._pushDraft = { title: title || 'أفينو', body };
  $('#sheet').innerHTML = `<div class="mask"><div class="sheet"><div class="grab"></div>
    <div class="hd"><h3>تأكيد إرسال الإشعار</h3><button class="iconbtn" data-act="closeSheet">✕</button></div>
    <div class="bd">${pushPrev(window._pushDraft.title, window._pushDraft.body)}
      <p style="font-size:13px;color:#7d7a70;margin:10px 0;line-height:1.8">هيوصل دلوقتي لـ <b>${window._pushSubs}</b> عميل مفعّل الإشعارات. مش هيتبعت لحد تاني، ومفيش رجوع بعد الإرسال.</p>
      <button class="btn block gold" data-act="admPushGo">إرسال دلوقتي</button>
      <button class="btn block ghost" data-act="closeSheet" style="margin-top:8px">إلغاء</button></div></div></div>`;
}
async function admPushGo() {
  const d = window._pushDraft || {}; if (!d.body) return;
  const btn = document.querySelector('[data-act="admPushGo"]');
  if (btn) { btn.disabled = true; btn.textContent = 'جارٍ الإرسال…'; }
  try {
    const r = await pushSendBroadcast(d.title, d.body);
    $('#sheet').innerHTML = '';
    toast(`تم إرسال الإشعار لـ ${r.sent || 0} عميل${r.failed ? ' — فشل ' + r.failed : ''}`);
    const bi = document.getElementById('pbody'); if (bi) bi.value = '';
    loadPushStats();
  } catch (e) {
    if (btn) { btn.disabled = false; btn.textContent = 'إرسال دلوقتي'; }
    toast('مش قادر أبعت: ' + (e.message || 'خطأ'));
  }
}

/* staff */
function adminStaff() {
  const el = $('#stafflist');
  if (!el) setTimeout(loadStaff, 50);
  return `<div class="chart"><h3>إضافة عضو فريق</h3>
    <div class="two"><div class="field"><label>الاسم</label><input id="stname" placeholder="اسم الموظف"></div>
    <div class="field"><label>الإيميل</label><input id="stemail" type="email" placeholder="staff@restaurant.com"></div></div>
    <div class="two"><div class="field"><label>كلمة المرور</label><input id="stpass" type="password" placeholder="8 حروف على الأقل"></div>
    <div class="field"><label>الدور</label><select id="strole"><option value="cashier">كاشير</option><option value="kitchen">مطبخ</option><option value="manager">مدير</option></select></div></div>
    <button class="btn block gold" data-act="admStaffAdd">إضافة العضو</button></div>
  <div class="chart"><h3>الفريق</h3><div id="stafflist"><p style="font-size:13px;color:#7d7a70">جارٍ التحميل…</p></div></div>
  <p style="font-size:12px;color:#7d7a70">الأدوار: المالك كل الصلاحيات، المدير كل حاجة ما عدا الفريق، الكاشير الطلبات والحجوزات والعملاء، المطبخ شاشة المطبخ فقط.</p>`;
}
async function loadStaff() {
  const el = $('#stafflist'); if (!el) return;
  try {
    const list = await staffList();
    el.innerHTML = (list || []).map(s => `<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid #f2eee5;flex-wrap:wrap">
      <div style="flex:1;min-width:120px"><b style="font-size:13.5px">${esc(s.name || s.email)}</b><div style="font-size:11.5px;color:#7d7a70">${esc(s.email)}</div></div>
      <select data-act="admStaffRole" data-id="${s.id}" style="width:auto;padding:6px 8px;font-size:12.5px">
        ${['owner', 'manager', 'cashier', 'kitchen'].map(r => `<option value="${r}" ${s.role === r ? 'selected' : ''}>${roleLabel(r)}</option>`).join('')}
      </select>
      <button class="btn sm ${s.active ? 'ghost' : 'danger'}" data-act="admStaffToggle" data-id="${s.id}" data-active="${s.active}">${s.active ? 'نشط' : 'موقوف'}</button>
    </div>`).join('') || '<p style="font-size:13px;color:#7d7a70">مفيش أعضاء لسه</p>';
  } catch (e) { el.innerHTML = '<p style="font-size:13px;color:#d64545">مش قادر أجيب الفريق</p>'; }
}
async function admStaffAdd() {
  const name = $('#stname').value.trim(), email = $('#stemail').value.trim(), pass = $('#stpass').value, role = $('#strole').value;
  if (!email || pass.length < 8) return toast('الإيميل وكلمة مرور 8 حروف على الأقل');
  try { const r = await staffAdd(email, pass, name, role); if (r && r.error) return toast('مش مسموح'); toast('تمت إضافة العضو'); renderAdmin(); }
  catch (e) { toast('الإيميل مستخدم بالفعل'); }
}
async function admStaffRole(id, role) { try { await staffUpdate(id, role, null); toast('تم تحديث الدور'); } catch (e) { toast('فشل التحديث'); } }
async function admStaffToggle(id, active) { try { await staffUpdate(id, null, !active); loadStaff(); } catch (e) { toast('فشل التحديث'); } }

/* printable receipt (80mm) */
function printReceipt(id) {
  const o = S.orders.find(x => x.id === id); if (!o) return;
  const st = S.settings;
  const rows = o.items.map(i => `<tr><td>${i.qty}×</td><td>${esc(i.name)}${(i.opts || []).length ? `<div class="sm">${esc(i.opts.join(' • '))}</div>` : ''}</td><td>${fmt(i.price * i.qty)}</td></tr>`).join('');
  const w = window.open('', '_blank', 'width=380,height=640');
  if (!w) return toast('المتصفح منع نافذة الطباعة');
  w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>فاتورة #${o.number}</title>
  <style>body{font-family:Tajawal,system-ui,sans-serif;width:76mm;margin:0 auto;padding:6mm 3mm;font-size:12px;color:#000}
  h1{font-size:16px;text-align:center;margin:0 0 2px}.c{text-align:center;font-size:11px;margin-bottom:6px}
  table{width:100%;border-collapse:collapse;margin:6px 0}td{padding:3px 0;vertical-align:top;border-bottom:1px dashed #bbb}
  td:last-child{text-align:left;white-space:nowrap}.sm{font-size:10px;color:#444}
  .tot{display:flex;justify-content:space-between;font-size:12px;padding:2px 0}.grand{font-size:15px;font-weight:800;border-top:1px solid #000;margin-top:4px;padding-top:4px}
  .f{text-align:center;font-size:10px;margin-top:8px}@media print{@page{margin:0}}</style></head><body>
  ${st.logo ? `<div style="text-align:center"><img src="${st.logo}" style="width:48px;height:48px;object-fit:cover;border-radius:8px"></div>` : ''}<h1>${esc(st.name)}</h1><div class="c">${esc(st.address)}<br>${esc(st.phone)}</div>
  <div style="display:flex;justify-content:space-between;font-size:11px"><span>طلب #${o.number}</span><span>${new Date(o.at).toLocaleString('ar-EG')}</span></div>
  <div style="font-size:11px">${o.type === 'delivery' ? 'توصيل' : o.type === 'pickup' ? 'استلام' : 'طاولة'}${o.table ? ' — طاولة ' + esc(o.table) : ''}${o.customer && o.customer.name ? ' — ' + esc(o.customer.name) : ''}</div>
  ${o.type === 'delivery' && o.customer ? `<div class="sm">${esc(o.customer.area || '')} ${esc(o.customer.address || '')}<br>${esc(o.customer.phone || '')}</div>` : ''}
  <table>${rows}</table>
  <div class="tot"><span>المجموع</span><span>${fmt(o.sub)}</span></div>
  ${o.disc ? `<div class="tot"><span>خصم ${esc(o.coupon_code || o.promo || '')}</span><span>-${fmt(o.disc)}</span></div>` : ''}
  ${o.points_used ? `<div class="tot"><span>نقاط ولاء (${o.points_used})</span><span>-${fmt(o.points_disc || 0)}</span></div>` : ''}
  ${o.fee ? `<div class="tot"><span>التوصيل</span><span>${fmt(o.fee)}</span></div>` : ''}
  <div class="tot grand"><span>الإجمالي</span><span>${fmt(o.total)}</span></div>
  <div class="f">شكراً لطلبك من ${esc(st.name)}<br>${esc(st.tagline || '')}</div>
  <script>setTimeout(()=>window.print(),350)<\/script></body></html>`);
  w.document.close();
}

/* demo data for sales demos */
function loadDemo() {
  const names = ['أحمد', 'منى', 'خالد', 'سلمى', 'يوسف', 'نورهان'];
  const sts = ['new', 'accepted', 'preparing', 'delivering', 'done', 'cancelled'];
  const items = S.items.slice(0, 12);
  const demo = sts.map((st, i) => {
    const its = [items[i % items.length], items[(i + 3) % items.length]];
    const lines = its.map(it => ({ id: it.id, name: it.name, price: it.price, qty: 1 + (i % 2), opts: [], note: '' }));
    const sub = lines.reduce((a, l) => a + l.price * l.qty, 0);
    const at = new Date(Date.now() - i * 37 * 60000).toISOString();
    return { id: 'DEMO' + i, number: 900 + i, at, type: i % 3 === 0 ? 'pickup' : 'delivery', token: 'demo' + i, driver: '', table: '',
      items: lines, sub, disc: 0, fee: i % 3 === 0 ? 0 : S.settings.deliveryFee, total: sub + (i % 3 === 0 ? 0 : S.settings.deliveryFee),
      promo: '', customer: { name: names[i % names.length], phone: '0100000000' + i, area: 'الشرق', address: 'شارع الديمو ' + (i + 1), notes: '' },
      pay: 'cash', status: st, history: [{ s: st, at }], rating: st === 'done' ? 5 : 0, review: '', demo: true };
  });
  S.orders = [...demo, ...S.orders.filter(o => !o.demo)];
  S.bookings = [...[0, 1, 2].map(i => ({ id: 'DBK' + i, at: new Date().toISOString(), date: new Date(Date.now() + (i + 1) * 86400000).toISOString().slice(0, 10), time: ['20:00', '21:00', '19:30'][i], guests: 2 + i, name: names[i], phone: '0100000000' + i, notes: '', status: i === 0 ? 'pending' : 'confirmed', demo: true })), ...S.bookings.filter(b => !b.demo)];
  save(); toast('تم تحميل بيانات الديمو'); renderAdmin();
}
function clearDemo() {
  S.orders = S.orders.filter(o => !o.demo); S.bookings = S.bookings.filter(b => !b.demo);
  save(); toast('تم مسح بيانات الديمو'); renderAdmin();
}

/* ---------- inventory: the owner sets quantities; the database decrements on every order ---------- */
let INVROWS = null;
async function loadInventoryAdmin(force) {
  if (INVROWS && !force) return INVROWS;
  try { const r = await inventoryAdmin(); INVROWS = Array.isArray(r) ? r : []; } catch (e) { INVROWS = null; }
  return INVROWS;
}
function adminInventory() {
  setTimeout(async () => {
    const rows = await loadInventoryAdmin(true);
    const el = document.getElementById('invlist'); if (!el) return;
    if (!rows) { el.innerHTML = '<p style="font-size:13px;color:#d64545">مش قادر أجيب المخزون — اتأكد من النت</p>'; return; }
    const map = {};
    rows.forEach(r => { map[r.item_id] = r; INV[r.item_id] = { qty: r.qty, sold_out: !!r.sold_out, low_at: r.low_at }; });
    const outN = rows.filter(r => r.sold_out || (r.qty !== null && r.qty <= 0)).length;
    const lowN = rows.filter(r => !r.sold_out && r.qty !== null && r.qty > 0 && r.qty <= (r.low_at || 3)).length;
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set('invout', outN); set('invlow', lowN);
    el.innerHTML = S.categories.map(c => {
      const items = S.items.filter(i => i.cat === c.id);
      if (!items.length) return '';
      return `<div class="chart"><h3>${esc(c.name)}</h3>${items.map(i => {
        const r = map[i.id] || { qty: null, sold_out: false, low_at: 3 };
        const off = r.sold_out || (r.qty !== null && r.qty <= 0);
        const low = !off && r.qty !== null && r.qty <= (r.low_at || 3);
        return `<div class="invrow${off ? ' off' : ''}">
          <div class="iv-n"><b>${esc(i.name)}</b><span>${fmt(i.price)} • ${r.qty === null || r.qty === undefined ? 'العدد غير متتبع' : 'باقي ' + r.qty}${low ? ' ⚠️' : ''}</span></div>
          <div class="iv-c">
            <button class="btn sm ghost" data-act="admInvStep" data-id="${i.id}" data-d="-1">−</button>
            <input id="inv-${i.id}" value="${r.qty === null || r.qty === undefined ? '' : r.qty}" inputmode="numeric" placeholder="—" onchange="admInvSave('${i.id}', this.value)">
            <button class="btn sm ghost" data-act="admInvStep" data-id="${i.id}" data-d="1">+</button>
            <button class="btn sm ${off ? 'gold' : 'danger'}" data-act="admInvOut" data-id="${i.id}" data-out="${off ? 'false' : 'true'}">${off ? 'رجّعه' : 'نفد'}</button>
          </div></div>`;
      }).join('')}</div>`;
    }).join('');
  }, 40);
  return `<div class="statgrid" style="padding:0 0 10px">
    <div class="stat"><div class="k">أصناف نفدت</div><div class="v" id="invout">—</div><div class="d">مش بتظهر للطلب</div></div>
    <div class="stat"><div class="k">قربت تخلص</div><div class="v" id="invlow">—</div><div class="d">باقي 3 أو أقل</div></div></div>
  <div class="chart"><h3>إزاي بيشتغل</h3><p style="font-size:12.5px;color:#7d7a70;line-height:1.9">حدّد عدد الأصناف اللي عندك، والعدد بيقل أوتوماتيك مع كل طلب من السيرفر. لما يوصل صفر الصنف بيتقفل لوحده والعميل بيلاقيه "نفد" في المنيو ومش يقدر يطلبه. تقدر كمان تدوس "نفد" يدويًا. سيب الخانة فاضية لو مش عايز تتبع عدد الصنف ده.</p></div>
  <div id="invlist"><p style="font-size:13px;color:#7d7a70">جارٍ التحميل…</p></div>`;
}
async function admInvSave(itemId, value) {
  const v = String(value == null ? '' : value).trim();
  const qty = v === '' ? null : Math.max(0, parseInt(v, 10) || 0);
  const cur = INV[itemId] || {};
  const soldOut = qty === null ? !!cur.sold_out : qty <= 0;
  try {
    await inventorySet(itemId, qty, soldOut);
    INVROWS = null; await cloudPullInventory(); renderAdmin();
    toast(qty === null ? 'العدد بقى غير متتبع' : 'تم الحفظ — باقي ' + qty);
  } catch (e) { toast('فشل الحفظ'); }
}
async function admInvStep(itemId, d) {
  const cur = INV[itemId] || { qty: null };
  const base = cur.qty === null || cur.qty === undefined ? 0 : cur.qty;
  const qty = Math.max(0, base + d);
  try {
    await inventorySet(itemId, qty, qty <= 0);
    INVROWS = null; await cloudPullInventory(); renderAdmin();
  } catch (e) { toast('فشل التحديث'); }
}
async function admInvOut(itemId, out) {
  const cur = INV[itemId] || { qty: null };
  const qty = cur.qty === null || cur.qty === undefined ? null : (out ? cur.qty : Math.max(cur.qty, 1));
  try {
    await inventorySet(itemId, qty, out);
    INVROWS = null; await cloudPullInventory(); renderAdmin();
    toast(out ? 'اتقفل — مش هيتطلب' : 'رجع متاح للطلب');
  } catch (e) { toast('فشل التحديث'); }
}

/* ---------- reports: every number comes from the orders in the database ---------- */
function reportWindow(period) {
  const now = new Date(), start = new Date(now);
  if (period === 'today') start.setHours(0, 0, 0, 0);
  else { start.setDate(start.getDate() - (Number(period) - 1)); start.setHours(0, 0, 0, 0); }
  const span = Math.max(60000, now.getTime() - start.getTime());
  const prevEnd = new Date(start.getTime() - 1000);
  const prevStart = new Date(prevEnd.getTime() - span);
  return { start, end: now, prevStart, prevEnd };
}
function inWindow(o, a, b) { const t = new Date(o.at).getTime(); return t >= a.getTime() && t <= b.getTime(); }
function reportData(period) {
  const w = reportWindow(period);
  const live = S.orders.filter(o => o.status !== 'cancelled');
  const cur = live.filter(o => inWindow(o, w.start, w.end));
  const prev = live.filter(o => inWindow(o, w.prevStart, w.prevEnd));
  const sum = a => a.reduce((x, o) => x + (+o.total || 0), 0);
  const rev = sum(cur), prevRev = sum(prev);
  const items = {};
  cur.forEach(o => (o.items || []).forEach(i => {
    const k = i.name || '—';
    items[k] = items[k] || { name: k, qty: 0, rev: 0 };
    items[k].qty += (+i.qty || 0);
    items[k].rev += (+i.qty || 0) * (+i.price || 0);
  }));
  const top = Object.values(items).sort((a, b) => b.rev - a.rev);
  const hours = new Array(24).fill(0), weekdays = new Array(7).fill(0);
  cur.forEach(o => { const d = new Date(o.at); hours[d.getHours()] += 1; weekdays[d.getDay()] += 1; });
  const cancelled = S.orders.filter(o => o.status === 'cancelled' && inWindow(o, w.start, w.end)).length;
  const pay = { cash: 0, card: 0 }, kind = { delivery: 0, pickup: 0 };
  cur.forEach(o => { pay[o.pay === 'card' ? 'card' : 'cash'] += (+o.total || 0); kind[o.type === 'pickup' ? 'pickup' : 'delivery'] += 1; });
  const newCust = cur.filter(o => { const first = S.orders.filter(x => ((x.customer || {}).phone || '') === ((o.customer || {}).phone || '')).sort((a, b) => new Date(a.at) - new Date(b.at))[0]; return first && first.id === o.id; }).length;
  return { w, cur, prev, rev, prevRev, ticket: cur.length ? rev / cur.length : 0, prevTicket: prev.length ? prevRev / prev.length : 0, top, hours, weekdays, cancelled, pay, kind, newCust };
}
function deltaTag(now, before, invert) {
  if (!before) return now ? '<span class="dlt new">أول فترة فيها بيانات</span>' : '';
  const p = Math.round((now - before) / before * 100);
  if (!isFinite(p)) return '';
  const good = invert ? p <= 0 : p >= 0;
  return `<span class="dlt ${good ? 'up' : 'down'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p)}%</span>`;
}
function adminReports() {
  const period = window._repPeriod || '7';
  const d = reportData(period);
  const chips = [['today', 'النهاردة'], ['7', 'آخر 7 أيام'], ['30', 'آخر 30 يوم']];
  const hourMax = Math.max(1, ...d.hours);
  const dayNames = ['الأحد', 'الاتنين', 'التلاتا', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
  const dayMax = Math.max(1, ...d.weekdays);
  const topMax = d.top.length ? d.top[0].rev : 1;
  const empty = !d.cur.length;
  const hourRows = d.hours.map((n, h) => ({ h, n })).filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3);
  const label = x => x.h + ':00';
  return `<div class="chips" style="padding:0 0 10px">${chips.map(([k, t]) => `<button class="chip ${period === k ? 'on' : ''}" data-act="admReport" data-p="${k}">${t}</button>`).join('')}
    <button class="chip" data-act="admReportCsv">⬇ تصدير CSV</button></div>
  <div class="statgrid" style="padding:0 0 10px">
    <div class="stat"><div class="k">المبيعات</div><div class="v">${fmt(d.rev)}</div><div class="d">${deltaTag(d.rev, d.prevRev)} مقابل الفترة اللي قبلها</div></div>
    <div class="stat"><div class="k">عدد الطلبات</div><div class="v">${d.cur.length}</div><div class="d">${deltaTag(d.cur.length, d.prev.length)}</div></div>
    <div class="stat"><div class="k">متوسط الفاتورة</div><div class="v">${fmt(d.ticket)}</div><div class="d">${deltaTag(d.ticket, d.prevTicket)}</div></div>
    <div class="stat"><div class="k">أصناف اتباعت</div><div class="v">${d.top.reduce((a, x) => a + x.qty, 0)}</div><div class="d">${d.cancelled} طلب ملغي • ${d.newCust} عميل جديد</div></div></div>
  ${empty ? `<div class="empty"><div class="e">📈</div>مفيش طلبات في الفترة دي لسه<br><span style="font-size:12.5px;color:#7d7a70">الأرقام بتتحسب من الطلبات الحقيقية — أول ما يبدأ يجيلك طلبات هتلاقي هنا كل حاجة.</span></div>` : `
  <div class="chart"><h3>الأصناف الأكثر مبيعاً</h3>
    ${d.top.slice(0, 8).map((t, i) => `<div class="barrow"><div class="br-n"><b>${i + 1}. ${esc(t.name)}</b><span>${t.qty} صنف • ${fmt(t.rev)}</span></div>
      <div class="br-t"><i style="width:${Math.max(4, Math.round(t.rev / topMax * 100))}%"></i></div></div>`).join('')}</div>
  <div class="chart"><h3>ساعات الزحمة</h3>
    <div class="bars">${d.hours.map((n, h) => `<div class="bar" style="height:${Math.round(n / hourMax * 85) + 4}px" title="${label({ h })} — ${n} طلب">${h % 3 === 0 ? `<span>${h}</span>` : ''}</div>`).join('')}</div><div style="height:16px"></div>
    <p style="font-size:12.5px;color:#7d7a70">${hourRows.length ? 'أكتر ساعات:' : 'مفيش بيانات كفاية'} ${hourRows.map(x => `<b>${label(x)}</b> (${x.n})`).join(' • ')}</p></div>
  <div class="chart"><h3>أيام الأسبوع</h3>
    <div class="bars">${d.weekdays.map((n, i) => `<div class="bar" style="height:${Math.round(n / dayMax * 85) + 4}px" title="${dayNames[i]} — ${n} طلب"><span>${dayNames[i].slice(0, 3)}</span></div>`).join('')}</div><div style="height:16px"></div></div>
  <div class="chart"><h3>تفاصيل الفترة</h3>
    <div class="sum"><div><span>كاش</span><span>${fmt(d.pay.cash)}</span></div>
      <div><span>فيزا</span><span>${fmt(d.pay.card)}</span></div>
      <div><span>توصيل / استلام</span><span>${d.kind.delivery} / ${d.kind.pickup}</span></div>
      <div><span>نسبة الإلغاء</span><span>${d.cur.length + d.cancelled ? Math.round(d.cancelled / (d.cur.length + d.cancelled) * 100) : 0}%</span></div>
      <div class="tot"><span>متوسط الفاتورة</span><span>${fmt(d.ticket)}</span></div></div></div>`}`;
}
function adminReportCsv() {
  const period = window._repPeriod || '7';
  const d = reportData(period);
  const rows = [['الفترة', 'المبيعات', 'عدد الطلبات', 'متوسط الفاتورة', 'ملغي', 'كاش', 'فيزا']];
  rows.push([period === 'today' ? 'النهاردة' : period + ' يوم', Math.round(d.rev), d.cur.length, Math.round(d.ticket), d.cancelled, Math.round(d.pay.cash), Math.round(d.pay.card)]);
  rows.push([]);
  rows.push(['الصنف', 'الكمية', 'الإيراد']);
  d.top.forEach(t => rows.push([t.name, t.qty, Math.round(t.rev)]));
  rows.push([]);
  rows.push(['الساعة', 'عدد الطلبات']);
  d.hours.forEach((n, h) => { if (n) rows.push([h + ':00', n]); });
  const csv = '\ufeff' + rows.map(r => r.join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'avino-report-' + period + '.csv';
  a.click();
}
async function admLoyaltySave() {
  const g = id => +((document.getElementById(id) || {}).value || 0);
  try {
    const r = await loyaltyRulesSave({ earn_per: g('lrearn'), point_value: g('lpval'), min_redeem: g('lmin'), max_pct: g('lmax') });
    if (r && r.error) return toast(r.error);
    await cloudPullLoyaltyRules(); renderAdmin(); toast('تم حفظ قواعد النقاط');
  } catch (e) { toast('فشل الحفظ'); }
}
