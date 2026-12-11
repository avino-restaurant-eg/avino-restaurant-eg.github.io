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
  app.innerHTML = `<div class="alogin"><div id="loginbox"><h1>لوحة إدارة المطعم</h1><p>جارٍ التحقق…</p></div></div>`;
  staffExists().then(exists => {
    const box = $('#loginbox'); if (!box) return;
    box.innerHTML = exists
      ? `<h1>لوحة إدارة المطعم</h1><p>ادخل ببيانات حسابك</p>
        <div class="field"><label>الإيميل</label><input id="aemail" type="email" inputmode="email" placeholder="owner@restaurant.com"></div>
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
  document.body.classList.add('admin');
  $('#cartbar').innerHTML = ''; $('#nav').innerHTML = '';
  if (!isAdmin()) { loginScreen(); return; }
  const app = $('#app');
  const all = [['dash', '📊 الرئيسية', ['owner', 'manager']], ['orders', '🧾 الطلبات', ['owner', 'manager', 'cashier', 'kitchen']], ['kitchen', '👨‍🍳 المطبخ', ['owner', 'manager', 'kitchen']], ['menu', '📖 المنيو', ['owner', 'manager']], ['bookings', '🍽️ الحجوزات', ['owner', 'manager', 'cashier']], ['customers', '👥 العملاء', ['owner', 'manager', 'cashier']], ['promos', '🎁 العروض', ['owner', 'manager']], ['staff', '👤 الفريق', ['owner']], ['settings', '⚙️ الإعدادات', ['owner', 'manager']]];
  const role = staffRole();
  const tabs = all.filter(t => t[2].includes(role)).map(t => [t[0], t[1]]);
  if (!tabs.find(t => t[0] === adminTab)) adminTab = tabs[0][0];
  $('#topbar').innerHTML = `<div class="atop"><a class="logo" href="#/admin"><i>A</i>أفينو — إدارة</a><span class="spacer"></span>
    <span class="pill ${S.settings.open ? '' : 'off'}" style="background:rgba(255,255,255,.15);color:#fff"><i></i>${S.settings.open ? 'مفتوح' : 'مغلق'}</span>
    <span style="font-size:11.5px;opacity:.85">${esc((staffSession() || {}).name || '')} · ${esc(roleLabel(role))}</span>
    <a class="iconbtn" href="#/" title="الموقع">🌐</a><button class="iconbtn" data-act="adminout">⏻</button></div>
    <div class="atabs">${tabs.map(([k, t]) => `<button class="atab ${adminTab === k ? 'on' : ''}" data-act="adminTab" data-tab="${k}">${t}</button>`).join('')}</div>`;
  const v = { dash: adminDash, orders: adminOrders, kitchen: adminKitchen, menu: adminMenu, bookings: adminBookings, customers: adminCustomers, promos: adminPromos, staff: adminStaff, settings: adminSettings };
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
    <div class="h" style="margin-top:8px"><b style="font-size:15px">${fmt(o.total)}</b>${o.disc ? `<span class="m">خصم ${fmt(o.disc)}</span>` : ''}</div>
    <div class="acts">
      ${o.status === 'new' ? `<button class="btn sm" data-act="admStatus" data-id="${o.id}" data-s="accepted">✅ قبول</button><button class="btn sm danger" data-act="admStatus" data-id="${o.id}" data-s="cancelled">✖ رفض</button>` : ''}
      ${STATUS[o.status].next ? `<button class="btn sm gold" data-act="admStatus" data-id="${o.id}" data-s="${STATUS[o.status].next}">➡ ${STATUS[o.status].next === 'delivering' ? 'خرج للتوصيل' : STATUS[o.status].next === 'done' ? 'تم التسليم' : 'ابدأ التحضير'}</button>` : ''}
      ${['new', 'accepted'].includes(o.status) ? `<button class="btn sm ghost" data-act="admStatus" data-id="${o.id}" data-s="cancelled">إلغاء</button>` : ''}
      <a class="btn sm ghost" href="tel:${esc(o.customer.phone)}">📞</a>${isOwner() ? `<button class="btn sm danger" data-act="admDeleteOrder" data-id="${o.id}">🗑</button>` : ''}</div></div>`).join('') : `<div class="empty"><div class="e">🧾</div>مفيش طلبات في القسم ده</div>`}`;
}

function adminMenu() {
  return `<div style="display:flex;gap:8px;margin-bottom:12px"><button class="btn sm gold" data-act="admNewItem">+ صنف جديد</button><a class="btn sm ghost" href="#/menu">شكل المنيو للعميل</a></div>
  ${S.categories.map(c => `<div class="chart"><h3>${esc(c.name)}</h3>
    ${S.items.filter(i => i.cat === c.id).map(i => `<div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid #f2eee5">
      <img src="${i.img}" style="width:46px;height:38px;border-radius:8px;object-fit:cover">
      <div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:700">${esc(i.name)}</div><div style="font-size:11px;color:#7d7a70">${fmt(i.price)} ${i.available ? '' : '• غير متوفر'}</div></div>
      <button class="btn sm ghost" data-act="admToggleItem" data-id="${i.id}">${i.available ? 'إيقاف' : 'تشغيل'}</button>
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

function adminCustomers() {
  const map = {};
  S.orders.forEach(o => { const k = o.customer.phone; map[k] = map[k] || { name: o.customer.name, phone: k, count: 0, total: 0, last: o.at }; map[k].count++; map[k].total += o.total; if (o.at > map[k].last) map[k].last = o.at; });
  const list = Object.values(map).sort((a, b) => b.total - a.total);
  return list.length ? `<table class="tbl"><tr><th>العميل</th><th>الطلبات</th><th>الإجمالي</th><th>آخر طلب</th></tr>
    ${list.map(c => `<tr><td><b>${esc(c.name)}</b><br><span style="color:#7d7a70;font-size:11.5px">${esc(c.phone)}</span></td><td>${c.count}</td><td>${fmt(c.total)}</td><td>${new Date(c.last).toLocaleDateString('ar-EG')}</td></tr>`).join('')}</table>` : `<div class="empty"><div class="e">👥</div>مفيش عملاء لسه</div>`;
}

function adminPromos() {
  return `<button class="btn sm gold" style="margin-bottom:12px" data-act="admNewPromo">+ كود خصم</button>
  ${S.promos.map(p => `<div class="ocard"><div class="h"><div><b>${esc(p.code)}</b><div class="m">${esc(p.desc)} • الحد الأدنى ${fmt(p.min)}</div></div>
    <button class="btn sm ${p.active === false ? 'ghost' : ''}" data-act="admPromo" data-id="${esc(p.code)}">${p.active === false ? 'معطّل' : 'نشط'}</button></div></div>`).join('')}`;
}
function adminNewPromo() {
  const code = prompt('كود الخصم (بالعربي أو الإنجليزي)'); if (!code) return;
  const val = +prompt('قيمة الخصم (نسبة % أو مبلغ ج.م)') || 0;
  const type = confirm('خصم بنسبة مئوية؟ (إلغاء = مبلغ ثابت)') ? 'percent' : 'fixed';
  const min = +prompt('الحد الأدنى للطلب') || 0;
  S.promos.push({ code: code.trim().toUpperCase(), type, value: val, min, desc: type === 'percent' ? `خصم ${val}%` : `خصم ${val} جنيه`, active: true });
  save(); cloudPushState(); renderAdmin(); toast('تم إضافة الكود');
}

function adminSettings() {
  const st = S.settings;
  return `<div class="switch"><span>المطعم ${st.open ? 'مفتوح' : 'مغلق'} للطلبات</span><div class="sw ${st.open ? 'on' : ''}" data-act="admSetting" data-k="open"></div></div>
  <div class="chart"><h3>بيانات المطعم</h3>
    <div class="field"><label>اسم المطعم</label><input id="sname" value="${esc(st.name)}"></div>
    <div class="field"><label>الموبايل</label><input id="sphone" value="${esc(st.phone)}"></div>
    <div class="field"><label>العنوان</label><input id="saddr" value="${esc(st.address)}"></div>
    <div class="two"><div class="field"><label>من</label><input id="sfrom" value="${esc(st.hoursFrom)}"></div><div class="field"><label>إلى</label><input id="sto" value="${esc(st.hoursTo)}"></div></div>
    <div class="two"><div class="field"><label>سعر التوصيل</label><input id="sfee" type="number" value="${st.deliveryFee}"></div><div class="field"><label>الحد الأدنى</label><input id="smin" type="number" value="${st.minOrder}"></div></div>
    <div class="field"><label>وقت التحضير (دقيقة)</label><input id="sprep" type="number" value="${st.prepMinutes}"></div>
    <div class="field"><label>شريط الإعلان</label><input id="sann" value="${esc(st.announcement)}"></div>
    <button class="btn block gold" data-act="admSaveSettings">حفظ الإعدادات</button></div>
  <div class="chart"><h3>الأدوات</h3><div style="display:grid;gap:8px">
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
