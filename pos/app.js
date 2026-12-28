(function () {
  'use strict';
  var h = React.createElement, M = window.Margreeta;
  var useState = React.useState, useEffect = React.useEffect, useRef = React.useRef;
  /* Photos and logo live as files in img/ (they used to be inlined as base64). */
  var LOGO = 'img/logo.png';
  var PHOTOS = {};
  ['margherita', 'diavola', 'veggi', 'funghi', 'marinara', 'hot-honey-pepperoni', 'cheese-lovers', 'pastrami', 'nutella-star'].forEach(function (id) { PHOTOS[id] = 'img/' + id + '.jpg'; });
  PHOTOS['funghi-red'] = 'img/funghi-red.jpg';
  function photoOf(m) { return PHOTOS[m.photo || m.id]; }

  /* ------------------------------------------------------------------ land partner (read-only sales view) */
  // Logins listed here open the read-only Sales view instead of the POS. Firebase's rules are what actually
  // stop them changing anything (see firebase/firestore.rules: they may only READ the sales collection).
  var PARTNER_EMAILS = ['partner@margreeta.com'];
  var PARTNER_SHARE = 0.10; // 10% of paid sales (after discounts; unpaid, voided and charity orders not included)
  // Counter-only logins (e.g. the truck tablet): can take orders and payments, but cannot void orders,
  // see totals/reports, or use the Orders tools. Firebase rules enforce the important parts (no void, no delete, no moving days).
  var CASHIER_EMAILS = ['truck@margreeta.com'];
  function isCashierEmail(e) { return CASHIER_EMAILS.indexOf(String(e || '').toLowerCase()) >= 0; }
  var ROLE = { cashier: false };
  function isPartnerEmail(e) { return PARTNER_EMAILS.indexOf(String(e || '').toLowerCase()) >= 0; }

  /* ------------------------------------------------------------------ firebase (config comes from firebase-config.js) */
  var CFG = window.MARGREETA_FIREBASE || {};
  var NEEDS_SETUP = !CFG.apiKey || /PASTE/i.test(CFG.apiKey);
  var FB = (function () {
    if (NEEDS_SETUP || !window.firebase) return null; // SDK didn't load: run on this device only
    try {
      firebase.initializeApp(CFG);
      var auth = firebase.auth(), db = firebase.firestore();
      if (CFG.emulator) { auth.useEmulator('http://' + CFG.emulator.auth, { disableWarnings: true }); var p = CFG.emulator.firestore.split(':'); db.useEmulator(p[0], Number(p[1])); }
      // Offline persistence: orders are kept on the device and synced when the connection comes back.
      db.enablePersistence({ synchronizeTabs: true }).catch(function (e) { if (window.console) console.warn('Offline persistence is off on this device:', e && e.code); });
      return { auth: auth, db: db };
    } catch (e) { if (window.console) console.error('Firebase failed to start', e); return null; }
  })();

  /* ------------------------------------------------------------------ menu (from the World Tour menu) */
  var CATS = [
    { id: 'italy', stop: '01', label: 'Italy' }, { id: 'america', stop: '02', label: 'America' },
    { id: 'egypt', stop: '03', label: 'Egypt' }, { id: 'nutella', stop: '04', label: 'Nutella World' }, { id: 'drinks', label: 'Drinks' }
  ];
  var SIZES = ['Mini', 'Medium', 'Regular'];
  var MAKE_IT_YOURS = [['Buffalo mozzarella', 30], ['Parmesan', 35], ['Mushroom', 30], ['Olive oil', 20], ['Chili flakes', 15], ['Vegetables', 30]];
  var NUTELLA_TOPS = [['Nuts', 45], ['Marshmallows', 45], ["M&M's", 45]];
  var MENU = [
    { id: 'margherita', cat: 'italy', name: 'Margherita', ar: 'مارجريتا', prices: [null, 160, 260], extra: ['Extra basil', 15], desc: 'Tomato sauce · Parmesan · Buffalo mozzarella · Fresh basil · Extra virgin olive oil' },
    { id: 'diavola', cat: 'italy', name: 'Diavola', ar: 'ديابولا', prices: [null, 220, 360], extra: ['Extra salami', 35], desc: 'Tomato sauce · Parmesan · Buffalo mozzarella · Salami · Olive oil' },
    { id: 'veggi', cat: 'italy', name: 'Veggi', ar: 'فيجي', prices: [null, 180, 290], extra: ['Extra arugula', 20], desc: 'Tomato sauce · Parmesan · Buffalo mozzarella · Fresh basil · Olive oil · Onion · Green pepper · Arugula' },
    { id: 'funghi-red', cat: 'italy', name: 'Red Funghi', ar: 'فونجي أحمر', photo: 'funghi-red', prices: [null, 210, 340], tags: ['chefs'], desc: 'Tomato sauce · Parmesan · Buffalo mozzarella · Fresh basil · Extra virgin olive oil · Fresh mushroom' },
    { id: 'funghi-white', cat: 'italy', name: 'White Funghi', ar: 'فونجي أبيض', photo: 'funghi', prices: [null, 220, 355], tags: ['chefs'], desc: 'Fresh cream base · Parmesan · Buffalo mozzarella · Fresh basil · Extra virgin olive oil · Fresh mushroom' },
    // Old single Funghi: no longer on sale (hidden), kept so past orders still count as pizzas in reports.
    { id: 'funghi', cat: 'italy', name: 'Funghi', ar: 'فونجي', hidden: true, prices: [null, 210, 340], desc: 'Tomato sauce · Parmesan · Buffalo mozzarella · Fresh basil · Extra virgin olive oil · Fresh mushroom' },
    { id: 'marinara', cat: 'italy', name: 'Marinara', ar: 'مارينارا', prices: [null, 135, 215], extra: ['Extra garlic', 15], desc: 'Tomato sauce · Parmesan · Fresh basil · Extra virgin olive oil · Garlic' },
    { id: 'hot-honey-pepperoni', cat: 'america', name: 'Hot Honey Pepperoni', short: 'Hot Honey Pep', ar: 'بيبروني بالعسل الحار', prices: [null, 240, 390], extra: ['Extra pepperoni', 30], tags: ['chefs', 'spicy'], desc: 'Tomato sauce · Parmesan · Buffalo mozzarella · Pepperoni · Hot honey sauce' },
    { id: 'cheese-lovers', cat: 'america', name: 'Cheese Lovers', ar: 'عشاق الجبنة', prices: [null, 215, 350], extra: ['Extra blue cheese', 35], desc: 'Tomato sauce · Mozzarella · Parmesan · Blue cheese' },
    { id: 'pastrami', cat: 'egypt', name: 'Pastrami', ar: 'باسترامي', prices: [null, 225, 365], extra: ['Extra pastrami', 40], tags: ['chefs'], desc: 'Tomato sauce · Buffalo mozzarella · Premium pastrami · Fresh parsley · Extra virgin olive oil' },
    { id: 'nutella-star', cat: 'nutella', name: 'Nutella Star', ar: 'نجمة نوتيلا', prices: [null, 165, 275], toppings: true, desc: 'Authentic Nutella · Nutella-filled crust · Neapolitan-style dough · Powdered sugar' },
    // Drinks: no longer sold (hidden), kept so past orders still show their names and count as drinks in reports.
    { id: 'sodas', cat: 'drinks', name: 'Sodas', hidden: true, ar: 'مشروبات غازية', price: 40, variants: ['Pepsi', 'Pepsi Diet', '7Up', 'Coca-Cola', 'Coca-Cola Zero', 'Sprite'], desc: '330ml can' },
    { id: 'schweppes', cat: 'drinks', name: 'Schweppes', hidden: true, ar: 'شويبس', price: 45, variants: ['Pomegranate', 'Tangerine'], desc: 'Sparkling · can' },
    { id: 'fayrouz', cat: 'drinks', name: 'Fayrouz', hidden: true, ar: 'فيروز', price: 45, variants: ['Pineapple', 'Apple', 'Pear'], desc: 'Malt drink · 330ml' },
    { id: 'water', cat: 'drinks', name: 'Water', hidden: true, ar: 'مياه معدنية', price: 25, variants: ['Still'], desc: 'Mineral · 600ml' }
  ];
  var BY_ID = {}; MENU.forEach(function (m) { BY_ID[m.id] = m; });
  var CHANNELS = [['pickup', 'Pickup'], ['delivery', 'Delivery'], ['website', 'margreeta.com'], ['talabat', 'Talabat'], ['clubhouse', 'Clubhouse'], ['cafe', 'Cafe']]; // all channels, for labels and reports
  function chName(id) { var c = CHANNELS.filter(function (c) { return c[0] === id; })[0]; return c ? c[1] : (id || ''); }
  var COUNTER_CHANNELS = ['clubhouse', 'pickup', 'delivery', 'cafe'];
  // Cafe orders are anonymous: no customer name or phone asked for or saved.
  var NO_CUSTOMER = ['cafe']; // the choices under New order, in this order
  // Delivery compounds (same as the website's list, plus NEOM October). 'Other…' lets the cashier type any other place.
  var COMPOUNDS = ['Grand Heights', 'Kayan', 'Mountain View iCity', 'Mountain View Chillout Park', 'Green 5', 'Nyoum', 'SODIC October Plaza', 'NEOM October'];

  /* ------------------------------------------------------------------ helpers */
  function uid(n) { var s = ''; var c = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789'; for (var i = 0; i < (n || 6); i++) s += c[Math.floor(Math.random() * c.length)]; return s; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function fmt(n) { return M.formatMoney(n); }
  function egp(n) { return 'EGP ' + fmt(n); }
  function lineTotal(l) { return l.state === 'void' ? 0 : l.unit * l.qty; }
  function grossTotal(o) { return (o.lines || []).reduce(function (a, l) { return a + lineTotal(l); }, 0); }
  // Website promo codes (LOYAL10/LOYAL20) arrive as an order-level discount.
  function loyaltyAmt(o) { return o.loyaltyFree ? Number(o.loyaltyFree.amount) || 0 : 0; }
  // Cafe orders: 12% service fee on top of the total after discounts. Saved on the order (servicePct) when it is made,
  // so orders from before this rule, and other channels, never change.
  var SERVICE_PCT = { cafe: 12 };
  // Of the cafe's 12% service, Margreeta's share is 3% (the cafe keeps the other 9%).
  var SHARE_PCT = 3;
  function baseTotal(o) { return Math.max(0, grossTotal(o) - (Number(o.discount) || 0) - loyaltyAmt(o)); }
  function shareTotal(o) { var b = baseTotal(o); return b + serviceFor(b, Number(o.sharePct) || (o.servicePct ? SHARE_PCT : 0)); }
  // Three cafe amounts: the order without fees, with the 12% (what the customer pays), and with Margreeta's 3%.
  function CafeSplit(props) {
    var b = props.base, svc = serviceFor(b, props.svcPct), share = serviceFor(b, props.sharePct || SHARE_PCT);
    return h('div', { className: 'cafe-split ps-card' },
      [['Order (no fees)', b, ''], ['With ' + props.svcPct + '% \u00b7 customer pays', b + svc, '+' + fmt(svc)], ['With ' + (props.sharePct || SHARE_PCT) + '% \u00b7 your share', b + share, '+' + fmt(share)]].map(function (r, i) {
        return h('div', { key: i, className: 'cafe-split-row' + (i === 2 ? ' is-share' : '') }, h('span', { className: 'body' }, r[0]), h('span', { className: 'meta' }, r[2]), h('span', { className: 'price' }, egp(r[1])));
      }));
  }
  function serviceFor(base, pct) { return pct ? Math.round(Math.max(0, base) * pct / 100) : 0; }
  function serviceAmt(o) { return serviceFor(grossTotal(o) - (Number(o.discount) || 0) - loyaltyAmt(o), Number(o.servicePct) || 0); }
  // How much of a paid order came in by each method. A split payment ('split') is part cash (in the till), rest InstaPay.
  function payMethod(o) { return (o.payment && o.payment.method) || 'cash'; }
  function paidBy(o, m) {
    var t = orderTotal(o), pm = payMethod(o);
    if (pm === 'split') { var c = Math.min(t, Number(o.payment.cash) || 0); return m === 'cash' ? c : m === 'instapay' ? t - c : 0; }
    return pm === m ? t : 0;
  }
  function refundBy(o, m) { var r = o.refund; if (!r) return 0; if (r.method === 'split') return m === 'cash' ? Number(r.cash) || 0 : m === 'instapay' ? Number(r.instapay) || 0 : 0; return (r.method || 'cash') === m ? Number(r.amount) || 0 : 0; }
  // Delivery fee (same as the website): EGP 20 for Grand Heights, EGP 30 for any other compound. It is added after
  // discounts and is part of what the customer pays. Orders already paid before the fee was counted keep their old total.
  var DELIVERY_FEES = { 'Grand Heights': 20 }, DEFAULT_DELIVERY_FEE = 30, FEE_SINCE = 1798130336000;
  function feeForCompound(c) { return c ? (DELIVERY_FEES[String(c).trim()] != null ? DELIVERY_FEES[String(c).trim()] : DEFAULT_DELIVERY_FEE) : 0; }
  function feeIn(o) { var f = Number(o.deliveryFee) || 0; return f > 0 && !o.charity && (!o.paid || o.feeIn || (o.paidAt || 0) >= FEE_SINCE) ? f : 0; }
  function orderTotal(o) { var base = Math.max(0, grossTotal(o) - (Number(o.discount) || 0) - loyaltyAmt(o)); return base + serviceFor(base, Number(o.servicePct) || 0) + feeIn(o); }
  // Checkout discounts (Take payment): none, 10%, 15% or 20% of the items. Website promo codes (LOYAL10/LOYAL20) map onto the same choices.
  var DISCOUNTS = [0, 10, 15, 20];
  function promoPct(code) { var m = /(\d+)$/.exec(code || ''); return m ? Number(m[1]) : 0; }
  function startPct(o) { var p = o.discountPct != null ? Number(o.discountPct) : promoPct(o.promoCode); return DISCOUNTS.indexOf(p) >= 0 ? p : 0; }
  function discountFor(gross, pct) { return Math.round(gross * pct / 100); }
  function discountLabel(o) { var p = o.discountPct != null ? Number(o.discountPct) : promoPct(o.promoCode); return (p ? 'Discount ' + p + '%' : 'Discount') + (o.promoCode && promoPct(o.promoCode) === p ? ' · ' + o.promoCode : ''); }
  // Record the discount chosen at payment on the order.
  function applyDiscount(o, d) {
    o.discountPct = d.pct; o.discount = d.amount;
    if ('free' in d) { if (d.free) o.loyaltyFree = d.free; else delete o.loyaltyFree; }
    if (o.promoCode && promoPct(o.promoCode) !== d.pct) o.promoCode = '';
    o.total = orderTotal(o); return o;
  }
  // Customer details rules (Counter): full name = at least two names; phone = exactly 11 digits (e.g. 01012345678).
  function nameOk(n) { return String(n || '').trim().split(/\s+/).filter(function (w) { return w.length >= 2; }).length >= 2; }
  // Numbers typed on an Arabic keyboard (٠١٢٣ or ۰۱۲۳) become 0123; anything else is dropped.
  function digitsOnly(v) { return String(v == null ? '' : v).replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); }).replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); }).replace(/\D/g, ''); }
  function cleanPhone(v) { return String(v || '').replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); }).replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); }).replace(/\D/g, '').slice(0, 11); }
  function phoneOk(p) { return /^[0-9]{11}$/.test(String(p || '')); }
  /* ---- Loyalty: every 7 paid pizzas (any size) earn 1 free pizza on a later order. Customers are matched by phone.
     Counted: pizzas in paid orders (not void, not charity, not the free pizza itself). Drinks don't count. */
  var LOYALTY_EVERY = 7;
  function pizzasIn(o) { var n = 0; (o.lines || []).forEach(function (l) { if (l.state !== 'void' && isPizza(l)) n += l.qty; }); return n; }
  function loyaltyFrom(list, excludeId) {
    var counted = 0, redeemed = 0, name = '', last = 0;
    list.forEach(function (o) {
      if (o.id === excludeId || o.status === 'void') return;
      var fc = o.loyaltyFree ? Number(o.loyaltyFree.count) || 1 : 0;
      redeemed += fc;
      if (o.paid && !o.charity) counted += Math.max(0, pizzasIn(o) - fc);
      if (o.customer && (o.createdAt || 0) >= last) { name = o.customer; last = o.createdAt || 0; }
    });
    var earned = Math.floor(counted / LOYALTY_EVERY);
    return { counted: counted, redeemed: redeemed, earned: earned, available: Math.max(0, earned - redeemed), progress: counted - earned * LOYALTY_EVERY, name: name };
  }
  // All orders for one phone number (all months), merged with this device's latest copies.
  function fetchByPhone(phone) {
    var local = Object.keys(Store.orders).map(function (k) { return Store.orders[k]; }).filter(function (o) { return o.phone === phone; });
    var merge = function (remote) { var m = {}; remote.forEach(function (o) { m[o.id] = o; }); local.forEach(function (o) { m[o.id] = o; }); return Object.keys(m).map(function (k) { return m[k]; }); };
    if (!Store.db) return Promise.resolve(local);
    return Store.db.collection('orders').where('phone', '==', phone).get().then(function (snap) { return merge(snap.docs.map(function (d) { return fromDb(d.data()); })); }).catch(function () { return local; });
  }
  function useLoyalty(phone, excludeId) {
    var S = useStore(), st = useState(null), ok = phoneOk(phone);
    useEffect(function () {
      if (!ok) { st[1](null); return; }
      var alive = true; fetchByPhone(phone).then(function (list) { if (alive) st[1](list); });
      return function () { alive = false; };
    }, [phone, S.loyaltyVer]);
    return ok && st[0] ? loyaltyFrom(st[0], excludeId) : null;
  }
  // How many pizzas in this order are free: paid pizzas so far + this order's pizzas, every 8th one free
  // (also uses up any free pizza still waiting from before).
  function freeCountFor(loy, n) {
    if (!loy || !n) return 0;
    var f = 0; while (f < n && Math.floor((loy.counted + n - (f + 1)) / LOYALTY_EVERY) - loy.redeemed >= f + 1) f++;
    return f;
  }
  // The cheapest n pizzas in the order (one pizza each).
  function cheapestPizzas(o, n) {
    var units = []; (o.lines || []).forEach(function (l) { if (l.state !== 'void' && isPizza(l)) for (var i = 0; i < l.qty; i++) units.push(l); });
    units.sort(function (a, b) { return a.unit - b.unit; }); units = units.slice(0, n);
    if (!units.length) return null;
    return { amount: units.reduce(function (a, l) { return a + l.unit; }, 0), count: units.length,
      item: units.length === 1 ? units[0].name : units.map(function (l) { return l.name + ' ' + sizeShort(l.size); }).join(', '), size: units.length === 1 ? units[0].size || '' : '' };
  }
  function freeLabel(f) { return (f.count > 1 ? f.count + ' free pizzas' : 'Free pizza') + ': ' + f.item + (f.size ? ' ' + sizeShort(f.size) : ''); }
  function chanLabel(id) { var c = CHANNELS.filter(function (x) { return x[0] === id; })[0]; return c ? c[1] : id; }
  function source(o) {
    if (o.channel === 'website' && o.fulfillment) return 'margreeta.com' + (o.customer ? ' · ' + o.customer : '') + (o.fulfillment === 'delivery' ? ' · Delivery ' + (o.compound ? o.compound.replace('Mountain View ', '') : '') : ' · Pickup' + (o.pickupTime ? ' ' + o.pickupTime : ''));
    if (o.channel === 'delivery') return 'Delivery · ' + (o.compound ? o.compound.replace('Mountain View ', '') : '') + (o.unit ? ' ' + o.unit : '');
    if (o.channel === 'pickup') return 'Pickup' + (o.customer ? ' · ' + o.customer : '');
    return chanLabel(o.channel) + (o.customer ? ' · ' + o.customer : '');
  }
  // Orders are shown by customer name, with the order code underneath. No name (old orders): the code.
  function orderName(o) { return String(o.customer || '').trim() || o.id; }
  // Where the order is going, without the customer name (the name is shown on its own line).
  function channelText(o) { return source(Object.assign({}, o, { customer: '' })); }
  function clock(ts) { var d = new Date(ts); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  // The middle size is saved as 'Medium' (so past orders and dough stock stay correct) but shown to staff as 'Small'.
  var SIZE_LABEL = { Medium: 'Small', NutellaSmall: 'Small Nutella' };
  function sizeName(s) { return SIZE_LABEL[s] || s; }
  function sizeShort(s) { return s === 'Regular' ? 'Reg' : sizeName(s); }
  function fromPrice(m) { return m.prices.filter(function (p) { return p != null; })[0]; }
  function isToday(ts) { var a = new Date(ts), b = new Date(); return a.toDateString() === b.toDateString(); }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* ------------------------------------------------------------------ store: shared db when available, this browser otherwise */
  /* Firestore can't store arrays inside arrays, so a line's extras ([[name, price]] in the app)
     are stored as [{name, price}] in the database and turned back into pairs when read. */
  function toDb(o) {
    o = clone(o); (o.lines || []).forEach(function (l) { l.extras = (l.extras || []).map(function (e) { return Array.isArray(e) ? { name: e[0], price: e[1] } : e; }); });
    // A website order is shown with Firebase's receive time (see fromDb), but it is saved back exactly as it was stored:
    // the original createdAt unless the owner moved the order to another day (the truck login may not change an order's date) and receivedAt as a Firebase time.
    if (o.sentAt != null && o.createdAt === o.shownAt && o.receivedAt === o.shownAt) { o.createdAt = o.sentAt; if (window.firebase && firebase.firestore) o.receivedAt = firebase.firestore.Timestamp.fromMillis(o.receivedAt); }
    delete o.sentAt; delete o.shownAt;
    if (o.declined && o.status === 'void') o.status = 'declined'; // saved as 'declined' so the truck login may save it; the app treats it as void
    return o;
  }
  function fromDb(o) {
    if (o.status === 'declined') { o.status = 'void'; o.declined = true; }
    (o.lines || []).forEach(function (l) { l.extras = (l.extras || []).map(function (e) { return Array.isArray(e) ? e : [e.name, e.price]; }); });
    // Website orders carry Firebase's own receive time. Use it instead of the customer's phone clock, which may be off.
    if (o.receivedAt && typeof o.receivedAt.toMillis === 'function') {
      var r = o.receivedAt.toMillis(), sent = o.createdAt;
      o.receivedAt = r;
      if (o.channel === 'website') { o.sentAt = sent; o.shownAt = r; o.createdAt = r; if (o.firedAt === sent) o.firedAt = r; (o.lines || []).forEach(function (l) { if (l.firedAt === sent) l.firedAt = r; }); }
    }
    return o;
  }
  function monthStart(y, m) { return new Date(y, m, 1).getTime(); }

  /* Live listener covers this month and last month (Today, Kitchen and the recent Month reports).
     Older months are fetched once when you open them in the Month report, so the app stays fast as orders pile up. */
  var Store = { mode: 'connecting', orders: {}, soldOut: {}, dough: null, payOpen: 0, loyaltyVer: 0, db: null, subs: [], live: {}, older: {}, loaded: {}, since: 0, fromCache: true, unsub: [] };
  function emit() { Store.subs.forEach(function (f) { f(); }); }
  function useStore() { var s = useState(0); useEffect(function () { var f = function () { s[1](function (x) { return x + 1; }); }; Store.subs.push(f); return function () { Store.subs = Store.subs.filter(function (g) { return g !== f; }); }; }, []); return Store; }
  function loadLocal() { Store.orders = lsGet('mg-pos-orders', {}); Store.soldOut = lsGet('mg-pos-soldout', {}); Store.dough = lsGet('mg-pos-dough', null); Store.doughWaste = lsGet('mg-pos-dough-waste', {}); Store.till = lsGet('mg-pos-till', { open: false }); }
  function goLocal() { stopStore(); Store.db = null; Store.mode = 'local'; loadLocal(); emit(); }
  function mergeOrders() { Store.orders = Object.assign({}, Store.older, Store.live); }
  function updateMode() { if (!Store.db) return; Store.mode = navigator.onLine && !Store.fromCache ? 'live' : 'offline'; }
  window.addEventListener('online', function () { updateMode(); emit(); });
  window.addEventListener('offline', function () { updateMode(); emit(); });
  var onAccessDenied = null;
  function storeError(e) {
    if (e && e.code === 'permission-denied') { if (onAccessDenied) onAccessDenied(); return; }
    goLocal(); toast('Lost the shared order list. Working on this device only — reload when the connection is back.');
  }
  function stopStore() { Store.unsub.forEach(function (u) { try { u(); } catch (e) {} }); Store.unsub = []; }
  function initStore() {
    stopStore();
    if (!FB) { goLocal(); return; }
    var db = FB.db, d = new Date();
    Store.db = db; Store.orders = {}; Store.live = {}; Store.older = {}; Store.loaded = {}; Store.soldOut = {};
    Store.since = monthStart(d.getFullYear(), d.getMonth() - 1); Store.fromCache = true; Store.mode = 'connecting'; Store.webSeeded = false; Store.webSeen = {}; emit();
    Store.unsub.push(db.collection('orders').where('createdAt', '>=', Store.since).onSnapshot({ includeMetadataChanges: true }, function (snap) {
      var o = {}; snap.docs.forEach(function (doc) { o[doc.id] = fromDb(doc.data()); });
      Store.live = o; Store.fromCache = snap.metadata.fromCache; mergeOrders(); updateMode(); emit();
      // New website orders: the first full list from the server is what was already there (no alert); anything added after that alerts.
      if (!Store.webSeeded) { if (!snap.metadata.fromCache) { snap.docs.forEach(function (d) { Store.webSeen[d.id] = true; }); Store.webSeeded = true; } }
      else snap.docChanges().forEach(function (c) {
        if (c.type !== 'added' || Store.webSeen[c.doc.id]) return; Store.webSeen[c.doc.id] = true;
        var n = o[c.doc.id]; if (n && n.channel === 'website' && n.status !== 'void' && Date.now() - (n.createdAt || 0) < 30 * 60e3) newWebsiteOrder(n);
      });
    }, storeError));
    // Make sure this month's and last month's orders have their sales copy (orders saved before the Sales view existed).
    db.collection('sales').where('createdAt', '>=', Store.since).get().then(function (have) {
      var got = {}, ver = {}; have.docs.forEach(function (d) { got[d.id] = d.data().updatedAt || 0; ver[d.id] = d.data().v || 1; });
      return db.collection('orders').where('createdAt', '>=', Store.since).get().then(function (snap) {
        var todo = snap.docs.map(function (d) { return fromDb(d.data()); }).filter(function (o) { return got[o.id] == null || (o.updatedAt || 0) > got[o.id] || ((Number(o.servicePct) || 0) > 0 && ver[o.id] < SALE_V); });
        for (var i = 0; i < todo.length; i += 400) { var b = db.batch(); todo.slice(i, i + 400).forEach(function (o) { b.set(db.doc('sales/' + o.id), toSale(o)); }); b.commit().catch(function () {}); }
      });
    }).catch(function () {
      // The truck login can't read the sales copies: once per device, rewrite its cafe orders' copies with the current rule.
      if (lsGet('mg-pos-sales-v', 1) >= SALE_V) return;
      db.collection('orders').where('createdAt', '>=', Store.since).get().then(function (snap) {
        var todo = snap.docs.map(function (d) { return fromDb(d.data()); }).filter(function (o) { return (Number(o.servicePct) || 0) > 0; });
        var jobs = [];
        for (var i = 0; i < todo.length; i += 400) { var b = db.batch(); todo.slice(i, i + 400).forEach(function (o) { b.set(db.doc('sales/' + o.id), toSale(o)); }); jobs.push(b.commit()); }
        return Promise.all(jobs).then(function () { lsSet('mg-pos-sales-v', SALE_V); });
      }).catch(function () {});
    });
    Store.unsub.push(db.doc('menu/state').onSnapshot(function (s) { Store.soldOut = (s.exists && s.data().soldOut) || {}; emit(); }, function () {}));
    restoreOnce(db, 'nutella-star', '2026-12-17');
    restoreOnce(db, 'margherita', '2026-12-23');
    Store.dough = null;
    Store.unsub.push(db.doc('menu/dough').onSnapshot(function (s) { Store.dough = s.exists ? s.data() : null; emit(); }, function () {}));
    Store.doughWaste = {};
    Store.doughLogDay = dayKey(); Store.doughLog = [];
    Store.unsub.push(db.doc('menu/dough-log-' + Store.doughLogDay).onSnapshot(function (s) { Store.doughLog = (s.exists && s.data().e) || []; emit(); }, function () {}));
    Store.custPrices = null;
    Store.unsub.push(db.doc('menu/customer-prices').onSnapshot(function (s) { Store.custPrices = s.exists ? s.data() : { list: [] }; emit(); }, function () {}));
    Store.till = null;
    Store.unsub.push(db.doc('menu/till-current').onSnapshot(function (s) { Store.till = s.exists ? s.data() : { open: false }; emit(); }, function () {}));
    Store.unsub.push(db.doc('menu/dough-waste').onSnapshot(function (s) { Store.doughWaste = s.exists ? s.data() : {}; emit(); }, function () {}));
  }
  /* Load an older month (before the live window) for the Month report. */
  function ensureMonth(ym) {
    var start = monthStart(ym[0], ym[1]), key = ym[0] + '-' + ym[1];
    if (!Store.db || start >= Store.since || Store.loaded[key]) return;
    Store.loaded[key] = true;
    Store.db.collection('orders').where('createdAt', '>=', start).where('createdAt', '<', monthStart(ym[0], ym[1] + 1)).get().then(function (snap) {
      var older = Object.assign({}, Store.older); snap.docs.forEach(function (doc) { older[doc.id] = fromDb(doc.data()); });
      Store.older = older; mergeOrders(); emit();
    }).catch(function () { Store.loaded[key] = false; toast('Couldn\'t load ' + MONTHS[ym[1]] + '. Check the connection.'); });
  }
  // Copy of an order for the partner's Sales view: amounts and items only, no customer name, phone, address or notes.
  // The partner's copy. A cafe order counts only as the pizza price (after discounts): no 12% cafe service fee and
  // no 3%. The 12% and 3% are shown only on the truck and owner screens. v: 3 = copies made with this rule.
  var SALE_V = 3;
  function toSale(o) {
    var cafe = (Number(o.servicePct) || 0) > 0;
    return { v: SALE_V, cafe: cafe, id: o.id, createdAt: o.createdAt, paidAt: o.paidAt || null, paid: !!o.paid, status: o.status, channel: o.channel,
      method: o.paid && o.payment ? o.payment.method || 'cash' : (o.payLater ? 'later' : ''), charity: !!o.charity, cashPart: o.paid ? paidBy(o, 'cash') : 0, instaPart: o.paid ? paidBy(o, 'instapay') : 0,
      gross: grossTotal(o), discount: (Number(o.discount) || 0) + loyaltyAmt(o), total: cafe ? baseTotal(o) : orderTotal(o), deliveryFee: feeIn(o), updatedAt: o.updatedAt || Date.now(),
      items: (o.lines || []).filter(function (l) { return l.state !== 'void'; }).map(function (l) { return { name: l.name, size: l.size || '', qty: l.qty, unit: l.unit }; }) };
  }
  /* Customer prices: a special price for a regular customer, by phone number (e.g. Margherita EGP 200).
     Kept in Firestore (menu/customer-prices), never in this public code. Applied to the customer's unpaid orders
     (POS and website) and to every new order with that number. Never raises a price: the lower of the two wins. */
  function phoneKey(p) { var d = String(p || '').replace(/\D/g, ''); if (d.length === 12 && d.indexOf('20') === 0) d = '0' + d.slice(2); if (d.length === 10 && d.charAt(0) === '1') d = '0' + d; return d; }
  function custRules(phone) { var k = phoneKey(phone); if (k.length < 11) return []; return ((Store.custPrices && Store.custPrices.list) || []).filter(function (r) { return phoneKey(r.phone) === k; }); }
  function specialFor(phone, itemId) { var r = custRules(phone).filter(function (x) { return x.item === itemId; })[0]; return r ? Number(r.price) || null : null; }
  function repriceLines(lines, phone) {
    var changed = false;
    var out = (lines || []).map(function (l) {
      var sp = specialFor(phone, l.itemId), item = MENU.filter(function (m) { return m.id === l.itemId; })[0];
      if (!sp || !item || !item.prices || l.state === 'void' || l.half) return l;
      var base = item.prices[SIZES.indexOf(l.size)]; if (base == null) return l;
      var extras = (Number(l.unit) || 0) - (l.special != null ? Math.min(base, Number(l.special)) : base);
      var want = extras + Math.min(base, sp);
      if (l.unit === want && l.special === sp) return l;
      changed = true; return Object.assign({}, l, { unit: want, special: sp });
    });
    return changed ? out : null;
  }
  function saveOrder(o) {
    o = settleDough(clone(o)); o.updatedAt = Date.now(); Store.loyaltyVer++;
    if (Store.db) { var bucket = o.createdAt >= Store.since ? 'live' : 'older'; Store[bucket] = Object.assign({}, Store[bucket]); Store[bucket][o.id] = o; }
    var next = Object.assign({}, Store.orders); next[o.id] = o; Store.orders = next; emit();
    // The sales copy is written separately, so an order always saves even if the sales copy can't be (it is caught up on the next sign-in).
    if (Store.db) Store.db.doc('sales/' + o.id).set(toSale(o)).catch(function () {});
    if (Store.db) { return Store.db.doc('orders/' + o.id).set(toDb(o)).catch(function (e) { toast(e && e.code === 'resource-exhausted' ? 'Firebase limit reached: ' + o.id + ' was not saved. Check the Firebase plan.' : e && e.code === 'permission-denied' ? 'Not allowed to save ' + o.id + '. Sign in again.' : 'Could not save ' + o.id + '. Check the connection and try again.'); }); }
    lsSet('mg-pos-orders', Store.orders); return Promise.resolve();
  }
  function deleteAll() {
    Object.keys(Store.orders).forEach(function (id) { var o = Store.orders[id]; if (o.doughUsed) claimDough(id, {}, o.doughUsed, 'return', 'returned (test orders cleared)'); });
    var ids = Object.keys(Store.orders); Store.orders = {}; Store.live = {}; Store.older = {}; emit();
    if (Store.db) {
      var db = Store.db;
      return db.collection('orders').get().then(function (snap) {
        var all = {}; ids.forEach(function (id) { all[id] = true; }); snap.docs.forEach(function (doc) { all[doc.id] = true; });
        var keys = Object.keys(all), jobs = [];
        for (var i = 0; i < keys.length; i += 200) { var b = db.batch(); keys.slice(i, i + 200).forEach(function (id) { b.delete(db.doc('orders/' + id)); }); var bs = db.batch(); keys.slice(i, i + 200).forEach(function (id) { bs.delete(db.doc('sales/' + id)); }); bs.commit().catch(function () {}); jobs.push(b.commit()); }
        return Promise.all(jobs);
      }).catch(function () { toast('Some orders could not be cleared. Try again.'); });
    }
    lsSet('mg-pos-orders', {}); return Promise.resolve();
  }
  /* ------------------------------------------------------------------ dough stock (menu/dough: { Mini, Medium, Regular }) */
  // Mini size is no longer sold, so there is no Mini dough to track (past Mini orders still show in reports).
  // Nutella Star: the Small one has its own dough balls (NutellaSmall); the Large one is made from a Small pizza ball (Medium).
  var DOUGH_SIZES = ['Medium', 'Regular', 'NutellaSmall'], DOUGH_LOW = 5;
  function doughKey(l) { return l.itemId === 'nutella-star' ? (l.size === 'Medium' ? 'NutellaSmall' : 'Medium') : l.size; }
  function doughLeft(size) { return Store.dough && Store.dough[size] != null ? Number(Store.dough[size]) : null; }
  // Pizzas in an order by dough size (voided lines and drinks don't use dough).
  function doughOf(o) { var u = {}; (o.lines || []).forEach(function (l) { var k = doughKey(l); if (l.state === 'void' || !isPizza(l) || DOUGH_SIZES.indexOf(k) < 0) return; u[k] = (u[k] || 0) + l.qty; }); return u; }
  // Change stock by a delta per size. Uses Firestore's atomic increment, so two tablets can't overwrite each other.
  // Dough history: every change is added to menu/dough-log-YYYY-MM-DD as { e: [{ t, size, d, why, order, by, set }] }.
  function logDough(delta, why, order, setTo) {
    var t = Date.now(), entries = Object.keys(delta).filter(function (k) { return delta[k] || setTo != null; }).map(function (k) {
      var e = { t: t, size: k, d: delta[k], why: why || '', by: Store.who || '', r: Math.random().toString(36).slice(2, 7) };
      if (order) e.order = order; if (setTo != null) e.set = setTo; return e;
    });
    if (!entries.length) return;
    var key = dayKey(t); if (Store.doughLogDay === key) { Store.doughLog = (Store.doughLog || []).concat(entries); emit(); }
    if (Store.db) Store.db.doc('menu/dough-log-' + key).set({ e: firebase.firestore.FieldValue.arrayUnion.apply(null, entries) }, { merge: true }).catch(function () {});
  }
  function changeDough(delta, why, order) {
    var keys = Object.keys(delta).filter(function (k) { return delta[k]; }); if (!keys.length) return;
    logDough(delta, why, order);
    var d = Object.assign({ Mini: 0, Medium: 0, Regular: 0 }, Store.dough); keys.forEach(function (k) { d[k] = Number(d[k] || 0) + delta[k]; });
    Store.dough = d; emit();
    if (Store.db) { var patch = { updatedAt: Date.now() }; keys.forEach(function (k) { patch[k] = firebase.firestore.FieldValue.increment(delta[k]); }); Store.db.doc('menu/dough').set(patch, { merge: true }).catch(function () { toast('Could not update the dough stock.'); }); }
    else lsSet('mg-pos-dough', d);
  }
  // Wasted dough: taken out of the stock and counted per day in menu/dough-waste.
  function dayKey(ts) { var d = new Date(ts == null ? Date.now() : ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function wastedOn(key, size) { var d = (Store.doughWaste || {})[key]; return d && d[size] ? Number(d[size]) : 0; }
  function wastedInMonth(ym, size) { var pre = ym[0] + '-' + String(ym[1] + 1).padStart(2, '0') + '-'; return Object.keys(Store.doughWaste || {}).filter(function (k) { return k.indexOf(pre) === 0; }).reduce(function (a, k) { return a + wastedOn(k, size); }, 0); }
  // What was thrown away: the ball alone, with sauce, or with sauce and toppings. Saved per day as kinds: { 'Medium-sauce': n, ... }.
  var WASTE_KINDS = [['dough', 'Dough only'], ['sauce', 'Dough + sauce'], ['topped', 'Dough + sauce + topping']];
  function wastedKindInMonth(ym, kind) {
    var pre = ym[0] + '-' + String(ym[1] + 1).padStart(2, '0') + '-';
    return Object.keys(Store.doughWaste || {}).filter(function (k) { return k.indexOf(pre) === 0; }).reduce(function (a, k) {
      var kinds = (Store.doughWaste[k] || {}).kinds || {}; return a + DOUGH_SIZES.reduce(function (b, size) { return b + (Number(kinds[size + '-' + kind]) || 0); }, 0);
    }, 0);
  }
  function wasteDough(size, n, kind, alreadyTaken, order) {
    var a = {}; a[size] = -n; if (!alreadyTaken) changeDough(a, 'wasted' + (kind ? ' (' + (WASTE_KINDS.filter(function (k) { return k[0] === kind; })[0] || ['', kind])[1].toLowerCase() + ')' : ''), order);
    var key = dayKey(), w = Object.assign({}, Store.doughWaste); w[key] = Object.assign({}, w[key]); w[key][size] = Number(w[key][size] || 0) + n;
    if (kind) { w[key].kinds = Object.assign({}, w[key].kinds); w[key].kinds[size + '-' + kind] = Number(w[key].kinds[size + '-' + kind] || 0) + n; }
    Store.doughWaste = w; emit();
    if (Store.db) { var patch = {}; patch[key] = {}; patch[key][size] = firebase.firestore.FieldValue.increment(n); if (kind) { patch[key].kinds = {}; patch[key].kinds[size + '-' + kind] = firebase.firestore.FieldValue.increment(n); } Store.db.doc('menu/dough-waste').set(patch, { merge: true }).catch(function () { toast('Could not save the wasted dough.'); }); }
    else lsSet('mg-pos-dough-waste', w);
  }
  function setDough(size, n) {
    var before = doughLeft(size), dd = {}; dd[size] = before == null ? n : n - before; logDough(dd, 'stock set', null, n);
    var d = Object.assign({ Mini: 0, Medium: 0, Regular: 0 }, Store.dough); d[size] = n; Store.dough = d; emit();
    if (Store.db) { var patch = { updatedAt: Date.now() }; patch[size] = n; Store.db.doc('menu/dough').set(patch, { merge: true }).catch(function () { toast('Could not update the dough stock.'); }); }
    else lsSet('mg-pos-dough', d);
  }
  // Called when the kitchen bumps an order (pizza made) and when payment is taken, whichever comes first.
  // What an order has taken is kept in menu/claim-<order id> and checked on the server in a transaction, so two tablets
  // acting on the same order at the same moment can never take its dough twice. o.doughUsed mirrors it on the order.
  function takeDough(o, why) {
    if (!Store.dough) return o; // dough stock never set up: nothing to count
    // Only sizes whose stock has been set are counted (a box still showing "tap to set" is left alone, never pushed below zero).
    var need = doughOf(o), used = o.doughUsed || {}, next = Object.assign({}, used), more = false;
    Object.keys(need).forEach(function (k) { if (doughLeft(k) == null) delete need[k]; });
    Object.keys(need).forEach(function (k) { if (need[k] > (Number(used[k]) || 0)) { next[k] = need[k]; more = true; } });
    if (!more) return o;
    o.doughUsed = next; claimDough(o.id, need, used, 'take', why || 'order'); return o;
  }
  // Move what an order has taken to target: 'take' only raises it (dough leaves the stock), 'return' only lowers it (dough goes back).
  function claimDough(id, target, prevUsed, mode, why) {
    function plan(claimed) {
      var next = Object.assign({}, claimed), delta = {}, any = false;
      DOUGH_SIZES.concat(Object.keys(claimed), Object.keys(target)).forEach(function (k) {
        var c = Number(claimed[k]) || 0, t = Number(target[k]) || 0, v = mode === 'take' ? Math.max(c, t) : Math.min(c, t);
        if (v !== c) { delta[k] = c - v; next[k] = v; any = true; }
      });
      return { next: next, delta: delta, any: any };
    }
    if (!Store.db) { var p0 = plan(prevUsed || {}); if (p0.any) changeDough(p0.delta, why, id); return; }
    var db = Store.db, cref = db.doc('menu/claim-' + id), dref = db.doc('menu/dough');
    db.runTransaction(function (tx) {
      return tx.get(cref).then(function (c) {
        var p = plan(c.exists ? c.data() : (prevUsed || {}));
        tx.set(cref, p.next);
        if (p.any) { var patch = { updatedAt: Date.now() }; Object.keys(p.delta).forEach(function (k) { patch[k] = firebase.firestore.FieldValue.increment(p.delta[k]); }); tx.set(dref, patch, { merge: true }); }
        return p;
      });
    }).then(function (p) { if (p.any) logDough(p.delta, why, id); })
      .catch(function () { // offline: take/return on this tablet now; it syncs when back online
        var p = plan(prevUsed || {}); cref.set(p.next).catch(function () {}); if (p.any) changeDough(p.delta, why, id);
      });
  }
  // On every save: dough of a voided or declined order, or of voided items, goes back to the stock, even if the kitchen
  // already bumped it. A void means the order was entered by mistake; pizzas really thrown away are logged with the waste button.
  function settleDough(o) {
    var used = o.doughUsed; if (!used || !Object.keys(used).some(function (k) { return used[k] > 0; })) return o;
    var target = o.status === 'void' ? {} : doughOf(o), back = false, next = Object.assign({}, used);
    Object.keys(used).forEach(function (k) { var t = Number(target[k]) || 0; if (used[k] > t) { next[k] = t; back = true; } });
    if (!back) return o;
    claimDough(o.id, target, used, 'return', o.status === 'void' ? (o.declined ? 'returned (order declined)' : 'returned (order voided)') : 'returned (item voided)');
    o.doughUsed = next; return o;
  }



  // One-time "back on" for an item, done by the first staff device online after an update. The done-marker lives in
  // its own doc (menu/restores) so later sold-out taps, which rewrite menu/state, can't make it run again.
  function restoreOnce(db, id, tag) {
    var key = id + '@' + tag;
    db.doc('menu/restores').get({ source: 'server' }).then(function (d) {
      if (d.exists && d.data()[key]) return;
      return db.doc('menu/state').update(new firebase.firestore.FieldPath('soldOut', id), firebase.firestore.FieldValue.delete())
        .catch(function () {}).then(function () { var m = {}; m[key] = Date.now(); return db.doc('menu/restores').set(m, { merge: true }); });
    }).catch(function () {});
  }
  function setSoldOut(id, on) {
    var s = Object.assign({}, Store.soldOut); if (on) s[id] = true; else delete s[id]; Store.soldOut = s; emit();
    if (Store.db) Store.db.doc('menu/state').set({ soldOut: s }).catch(function () { toast('Could not update sold-out list.'); });
    else lsSet('mg-pos-soldout', s);
  }

  /* toast */
  var toastFn = null; function toast(t) { if (toastFn) toastFn(t); }
  function Toast() {
    var s = useState(null);
    useEffect(function () { toastFn = function (t) { s[1]({ t: t, k: Date.now() }); }; }, []);
    useEffect(function () { if (!s[0]) return; var id = setTimeout(function () { s[1](null); }, 3200); return function () { clearTimeout(id); }; }, [s[0]]);
    return s[0] ? h('div', { className: 'toast ps-card', role: 'status' }, s[0].t) : null;
  }

  /* ------------------------------------------------------------------ "Update ready" banner */
  // A tablet can keep the POS open for days and never load a new version. Every 2 minutes (and whenever the screen
  // comes back on) the POS asks the server for index.html and compares the version stamps (?v=…) of its files.
  // If they changed, a banner offers to reload. Nothing reloads by itself, so an order being typed is never lost.
  function fileStamps(html) { var m = {}, re = /(app\.js|components\.js|pos\.css)\?v=([\w-]+)/g, x; while ((x = re.exec(html))) m[x[1]] = x[2]; return m; }
  var myStamps = fileStamps(Array.prototype.map.call(document.querySelectorAll('script[src],link[href]'), function (e) { return e.getAttribute('src') || e.getAttribute('href'); }).join(' '));
  function UpdateBanner() {
    var ready = useState(false);
    useEffect(function () {
      if (!Object.keys(myStamps).length) return;
      var stop = false;
      function check() {
        if (stop || document.visibilityState !== 'visible' || !navigator.onLine) return;
        fetch('index.html?check=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
          var now = fileStamps(html); if (!Object.keys(now).length) return;
          if (Object.keys(now).some(function (k) { return myStamps[k] && now[k] !== myStamps[k]; })) ready[1](true);
        }).catch(function () {});
      }
      var id = setInterval(check, 120000), t = setTimeout(check, 15000);
      document.addEventListener('visibilitychange', check);
      return function () { stop = true; clearInterval(id); clearTimeout(t); document.removeEventListener('visibilitychange', check); };
    }, []);
    if (!ready[0]) return null;
    return h('div', { className: 'update-banner ps-card', role: 'status' },
      h('span', { className: 'body' }, '\u2728 A new version of the POS is ready.'),
      h(M.Button, { variant: 'primary', onClick: function () { location.reload(); } }, 'Update now'),
      h('button', { className: 'link', onClick: function () { ready[1](false); } }, 'Later'));
  }

  /* ------------------------------------------------------------------ item sheet */
  function ItemSheet(props) {
    var item = props.item, isDrink = !!item.variants, editing = props.line;
    var sz = useState(editing ? editing.size : (isDrink ? item.variants[0] : 'Regular'));
    var ex = useState(editing ? editing.extras.map(function (e) { return e[0]; }) : []);
    var qty = useState(editing ? editing.qty : 1);
    var note = useState(editing ? editing.note || '' : '');
    var extrasList = isDrink ? [] : item.toppings ? NUTELLA_TOPS : (item.extra ? [item.extra] : []).concat(MAKE_IT_YOURS);
    // Half & half: two pizzas on one base. Price = (first pizza + second pizza) / 2 for the chosen size.
    var canHalf = !isDrink && !item.toppings && !!item.prices;
    var half = useState(editing && editing.half ? editing.half.itemId : null);
    var halfOpts = canHalf ? MENU.filter(function (m) { return m.id !== item.id && m.prices && !m.hidden && !m.toppings && !(Store.soldOut || {})[m.id]; }) : [];
    var halfItem = half[0] && BY_ID[half[0]] && BY_ID[half[0]].prices[SIZES.indexOf(sz[0])] != null ? BY_ID[half[0]] : null;
    var ownPrice = isDrink ? item.price : item.prices[SIZES.indexOf(sz[0])];
    var basePrice = halfItem ? Math.round((ownPrice + halfItem.prices[SIZES.indexOf(sz[0])]) / 2) : ownPrice;
    var chosen = extrasList.filter(function (e) { return ex[0].indexOf(e[0]) >= 0; });
    var unit = basePrice + chosen.reduce(function (a, e) { return a + e[1]; }, 0);
    function toggle(n) { ex[1](ex[0].indexOf(n) >= 0 ? ex[0].filter(function (x) { return x !== n; }) : ex[0].concat([n])); }
    function add() {
      var hn = halfItem ? { name: '\u00bd ' + item.name + ' + \u00bd ' + halfItem.name, short: '\u00bd ' + (item.short || item.name) + ' + \u00bd ' + (halfItem.short || halfItem.name) } : null;
      props.onAdd(Object.assign({ key: editing ? editing.key : uid(8), itemId: item.id, name: hn ? hn.name : item.name, short: hn ? hn.short : item.short || item.name, size: sz[0], extras: chosen, note: note[0].trim(), qty: qty[0], unit: unit, state: editing ? editing.state : 'new' }, halfItem ? { half: { itemId: halfItem.id, name: halfItem.name } } : {}));
    }
    useEffect(function () { var f = function (e) { if (e.key === 'Escape') props.onClose(); }; window.addEventListener('keydown', f); return function () { window.removeEventListener('keydown', f); }; }, []);
    var sizes = isDrink ? item.variants.map(function (v) { return { id: v, label: v, price: item.price }; }) : SIZES.map(function (s, i) { return { id: s, label: sizeName(s), price: item.prices[i] }; }).filter(function (s) { return s.price != null; });
    return h('div', { className: 'scrim', onClick: function (e) { if (e.target === e.currentTarget) props.onClose(); } },
      h('div', { className: 'sheet ps-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': item.name },
        h('div', { className: 'sheet-head' },
          photoOf(item) ? h('img', { className: 'ps-tile-photo sheet-photo', src: photoOf(item), alt: '' }) : null,
          h('div', { className: 'ps-col', style: { gap: '2px', minWidth: 0 } },
            h('h2', { className: 'title ps-up', style: { margin: 0 } }, item.name),
            h('span', { className: 'item-ar', style: { color: 'var(--arabic-ink)' }, lang: 'ar', dir: 'rtl' }, item.ar),
            h('span', { className: 'body', style: { color: 'var(--ink-muted)' } }, item.desc)),
          h('button', { className: 'close ps-press', onClick: props.onClose, 'aria-label': 'Close' }, h(M.Icon, { name: 'x', large: true }))),
        h('div', { className: 'sheet-sec' },
          h('div', { className: 'sticker sec-label' }, isDrink ? 'Flavour' : 'Size'),
          h('div', { className: 'size-wrap' }, h(M.SizePicker, { sizes: sizes, value: sz[0], onChange: sz[1], label: isDrink ? 'Flavour' : 'Size' }))),
        canHalf ? h('div', { className: 'sheet-sec half-sec' },
          h('div', { className: 'sticker sec-label' }, 'Half & half'),
          h('div', { className: 'meta', style: { color: 'var(--ink-muted)', marginBottom: '6px' } }, halfItem ? '\u00bd ' + item.name + ' + \u00bd ' + halfItem.name + ' = (' + ownPrice + ' + ' + halfItem.prices[SIZES.indexOf(sz[0])] + ') \u00f7 2 = ' + egp(basePrice) : 'Pick a second pizza for the other half. Price = the two pizzas \u00f7 2.'),
          h('div', { className: 'chips' },
            h('button', { type: 'button', className: 'chip ps-press' + (!halfItem ? ' on' : ''), 'aria-pressed': !halfItem, onClick: function () { half[1](null); } }, !halfItem ? h(M.Icon, { name: 'check' }) : null, h('span', null, 'Whole pizza')),
            halfOpts.map(function (m) {
              var p = m.prices[SIZES.indexOf(sz[0])]; if (p == null) return null;
              var on = halfItem && halfItem.id === m.id;
              return h('button', { key: m.id, type: 'button', className: 'chip ps-press' + (on ? ' on' : ''), 'aria-pressed': !!on, 'aria-label': 'Half ' + m.name, onClick: function () { half[1](on ? null : m.id); } },
                on ? h(M.Icon, { name: 'check' }) : null, h('span', null, '\u00bd ' + m.name), h('span', { className: 'chip-p' }, Math.round((ownPrice + p) / 2)));
            }))) : null,
        extrasList.length ? h('div', { className: 'sheet-sec' },
          h('div', { className: 'sticker sec-label' }, item.toppings ? 'Top it with' : 'Make it yours'),
          item.extra ? h('div', { className: 'note', style: { color: 'var(--brand-red)', marginBottom: '6px' } }, 'psst… add ' + item.extra[0].toLowerCase() + ' +' + item.extra[1]) : null,
          h('div', { className: 'chips' }, extrasList.map(function (e) {
            var on = ex[0].indexOf(e[0]) >= 0;
            return h('button', { key: e[0], type: 'button', className: 'chip ps-press' + (on ? ' on' : ''), 'aria-pressed': on, onClick: function () { toggle(e[0]); } },
              on ? h(M.Icon, { name: 'check' }) : null, h('span', null, e[0]), h('span', { className: 'chip-p' }, '+' + e[1]));
          }))) : null,
        h('div', { className: 'sheet-sec' },
          h('label', { className: 'sticker sec-label', htmlFor: 'line-note' }, 'Note for the kitchen'),
          h('input', { id: 'line-note', className: 'field', value: note[0], placeholder: 'e.g. cut in 8, well done', onChange: function (e) { note[1](e.target.value); } })),
        h('div', { className: 'sheet-foot' },
          h('div', { className: 'stepper' },
            h('button', { className: 'ps-key ps-press', onClick: function () { qty[1](Math.max(1, qty[0] - 1)); }, 'aria-label': 'One less' }, '−'),
            h('span', { className: 'price', 'aria-live': 'polite' }, qty[0]),
            h('button', { className: 'ps-key ps-press', onClick: function () { qty[1](qty[0] + 1); }, 'aria-label': 'One more' }, '+')),
          h(M.Button, { variant: 'send', size: 'lg', onClick: add, amount: egp(unit * qty[0]), className: 'grow' }, editing ? 'Update' : 'Add')),
        !editing ? h('button', { className: 'link', onClick: function () { if (!window.confirm('Mark ' + item.name + ' sold out? It can\u2019t be ordered on the POS or the website until you restore it.')) return; setSoldOut(item.id, true); props.onClose(); toast(item.name + ' marked sold out'); } }, 'Mark ' + item.name + ' sold out') : null));
  }

  /* ------------------------------------------------------------------ pay sheet */
  function PaySheet(props) {
    var gross = grossTotal(props.order);
    var pct = useState(startPct(props.order));
    var method = useState('cash'), cash = useState(''), done = useState(null);
    var charity = method[0] === 'charity';
    // Loyalty free pizza: on automatically when this customer has one waiting; an order that already used one keeps it.
    var loy = useLoyalty(props.order.phone, props.order.id), pre = props.order.loyaltyFree, nFree = freeCountFor(loy, pizzasIn(props.order)), cheap = nFree ? cheapestPizzas(props.order, nFree) : null;
    var canFree = !!cheap, useFree = useState(null);
    var freeObj = charity ? null : pre ? pre : (canFree && useFree[0] !== false ? cheap : null), free = freeObj ? Number(freeObj.amount) || 0 : 0;
    var discount = charity ? gross : discountFor(gross - free, pct[0]), svcPct = Number(props.order.servicePct) || 0, service = serviceFor(gross - free - discount, svcPct), dfee = charity ? 0 : Number(props.order.deliveryFee) || 0, total = gross - free - discount + service + dfee;
    var counts = !charity && loy, earnedNow = counts ? Math.floor((loy.counted + Math.max(0, pizzasIn(props.order) - (freeObj ? freeObj.count || 1 : 0))) / LOYALTY_EVERY) - loy.redeemed - (freeObj ? freeObj.count || 1 : 0) > 0 : false;
    // While this payment screen is open, the out-of-dough alarm waits so it doesn't cover the change due.
    useEffect(function () { Store.payOpen++; emit(); return function () { Store.payOpen--; emit(); }; }, []);
    var r50 = Math.ceil(total / 50) * 50, r100 = Math.ceil(total / 100) * 100, r200 = Math.ceil((total + 1) / 200) * 200;
    var quick = [total, r50 === total ? r50 + 50 : r50, r100 > r50 ? r100 : r100 + 100, r200].filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 3);
    var tendered = Number(cash[0] || 0);
    var split = method[0] === 'split', splitCash = Math.min(tendered, total), splitInsta = total - splitCash, splitOk = splitCash > 0 && splitCash < total;
    var half = Math.round(total / 2 / 50) * 50, squick = [half, Math.floor(total / 100) * 100, Math.floor(total / 200) * 200].filter(function (v, i, a) { return v > 0 && v < total && a.indexOf(v) === i; }).slice(0, 3);
    function finishSplit() {
      if (!splitOk) { toast('Type the cash part: more than 0 and less than ' + egp(total) + '.'); return; }
      var res = { method: 'split', cash: splitCash, instapay: splitInsta, tendered: splitCash, change: 0 };
      done[1](Object.assign({ total: total, earned: earnedNow }, res)); props.onPaid(res, { pct: pct[0], amount: discount, free: freeObj });
    }
    function finish(m, t) { var res = { method: m, tendered: t, change: Math.max(0, t - total) }; done[1](Object.assign({ total: total, earned: earnedNow }, res)); props.onPaid(res, { pct: pct[0], amount: discount, free: freeObj }); }
    // Pay later: the order goes to the kitchen and is saved as owed; payment is taken later from Orders.
    // Charity: free order (EGP 0); the pizzas' value is kept as a 100% discount so reports can show what was given.
    function giveCharity() { var res = { method: 'charity', tendered: 0, change: 0 }; done[1]({ method: 'charity', total: 0, value: gross }); props.onPaid(res, { pct: 100, amount: gross, free: null }); }
    function later() { done[1]({ method: 'later', total: total }); props.onPayLater({ pct: pct[0], amount: discount, free: freeObj }); }
    useEffect(function () { var f = function (e) { if (e.key === 'Escape' && !done[0]) props.onClose(); }; window.addEventListener('keydown', f); return function () { window.removeEventListener('keydown', f); }; }, [done[0]]);
    if (done[0]) {
      return h('div', { className: 'scrim' }, h('div', { className: 'sheet ps-card paid', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Paid' },
        h(M.Ribbon, { words: done[0].method === 'later' ? ['Pay later'] : done[0].method === 'charity' ? ['Charity', 'Grazie'] : ['Paid', 'Grazie'], repeat: 8 }),
        h('div', { className: 'paid-body' },
          orderName(props.order) !== props.orderId ? h('div', { className: 'title ps-up' }, orderName(props.order)) : null,
          h('div', { className: 'order-no' }, props.orderId),
          done[0].method === 'charity' ? h(React.Fragment, null,
            h('div', { className: 'sticker', style: { color: 'var(--ink-muted)' } }, 'CHARITY PIZZA · FREE'),
            h('div', { className: 'amount big-change' }, egp(0)),
            h('div', { className: 'body', style: { color: 'var(--ink-muted)' } }, 'Value given: ' + egp(done[0].value) + '. It went to the kitchen.')) :
          done[0].method === 'later' ? h(React.Fragment, null,
            h('div', { className: 'sticker', style: { color: 'var(--ink-muted)' } }, 'TO PAY LATER'),
            h('div', { className: 'amount big-change' }, egp(done[0].total)),
            h('div', { className: 'body', style: { color: 'var(--ink-muted)' } }, (props.order.customer || '') + (props.order.phone ? ' · ' + props.order.phone : '') + ' · take payment in Orders when it comes in.')) :
          done[0].method === 'split' ? h(React.Fragment, null,
            h('div', { className: 'sticker', style: { color: 'var(--ink-muted)' } }, 'PAID ' + egp(done[0].total) + ' · SPLIT'),
            h('div', { className: 'split-done' },
              h('div', null, h('span', { className: 'sticker' }, 'CASH · IN THE TILL'), h('span', { className: 'amount' }, egp(done[0].cash))),
              h('div', null, h('span', { className: 'sticker' }, 'INSTAPAY'), h('span', { className: 'amount' }, egp(done[0].instapay))))) :
          done[0].method === 'cash' ? h(React.Fragment, null,
            h('div', { className: 'sticker', style: { color: 'var(--ink-muted)' } }, 'CHANGE DUE'),
            h('div', { className: 'amount big-change' }, egp(done[0].change)),
            h('div', { className: 'body', style: { color: 'var(--ink-muted)' } }, 'Received ' + egp(done[0].tendered) + ' for ' + egp(done[0].total))) :
            h('div', { className: 'title' }, egp(done[0].total) + ' by ' + (done[0].method === 'card' ? 'card' : 'InstaPay')),
          done[0].earned ? h('div', { className: 'loyal-note' }, '🎉 ' + orderName(props.order) + ' has bought ' + LOYALTY_EVERY + ' — their NEXT pizza is FREE') : null,
          h('div', { className: 'body' }, props.sentNote)),
        h('div', { className: 'sheet-foot' }, h(M.Button, { variant: 'send', size: 'lg', block: true, onClick: props.onClose, icon: 'send' }, 'New order'))));
    }
    return h('div', { className: 'scrim', onClick: function (e) { if (e.target === e.currentTarget) props.onClose(); } },
      h('div', { className: 'sheet ps-card pay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Take payment' },
        h('div', { className: 'sheet-head' },
          h('div', { className: 'ps-col', style: { gap: '2px' } }, h('h2', { className: 'title ps-up', style: { margin: 0 } }, 'Take payment'), h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, props.orderId + ' · ' + props.sourceText)),
          h('button', { className: 'close ps-press', onClick: props.onClose, 'aria-label': 'Close' }, h(M.Icon, { name: 'x', large: true }))),
        h('div', { className: 'pay-grid' },
          h('div', { className: 'ps-col', style: { gap: '16px' } },
            h('div', { className: 'ps-col', style: { gap: '6px' } },
              h('span', { className: 'sticker sec-label' }, 'Discount'),
              h('div', { className: 'ps-sizes', role: 'radiogroup', 'aria-label': 'Discount' }, DISCOUNTS.map(function (p) {
                return h('button', { key: p, role: 'radio', 'aria-checked': pct[0] === p ? 'true' : 'false', className: 'ps-size ps-press', onClick: function () { pct[1](p); } }, h('span', { className: 'price' }, p ? p + '%' : 'None'));
              }))),
            !charity && (pre || canFree) ? h('button', { type: 'button', className: 'loyal-chip ps-press' + (freeObj ? ' on' : ''), 'aria-pressed': freeObj ? 'true' : 'false', disabled: !!pre,
                onClick: function () { useFree[1](freeObj ? false : true); } },
              h('span', null, (freeObj ? '✔ ' : '') + '🎁 ' + ((freeObj || cheap).count > 1 ? (freeObj || cheap).count + ' free pizzas' : 'Free pizza') + ' (8th pizza)'),
              h('span', { className: 'meta' }, (freeObj || cheap).item + ((freeObj || cheap).size ? ' ' + sizeShort((freeObj || cheap).size) : '') + ' −' + fmt((freeObj || cheap).amount) + (pre ? ' · already applied' : ''))) : null,
            h(M.OrderTotals, { subtotal: gross, discount: discount + free, discountLabel: charity ? 'Charity (free)' : free && discount ? 'Free pizza (8th) + ' + discountLabel({ discountPct: pct[0], promoCode: props.order.promoCode }) : free ? 'Free pizza (8th pizza)' : discountLabel({ discountPct: pct[0], promoCode: props.order.promoCode }), service: svcPct ? service : null, serviceLabel: 'Cafe service ' + svcPct + '%', delivery: dfee ? dfee : null, deliveryLabel: 'Delivery' + (props.order.compound ? ' \u00b7 ' + props.order.compound : ''), total: total }),
            svcPct && !charity ? h(CafeSplit, { base: gross - free - discount, svcPct: svcPct, sharePct: props.order.sharePct }) : null,
            h('div', { className: 'ps-sizes', role: 'radiogroup', 'aria-label': 'Payment method' }, [['cash', 'Cash'], ['instapay', 'InstaPay'], ['split', 'Cash + InstaPay']].concat(props.onPayLater ? [['later', 'Pay later']] : []).concat([['charity', 'Charity']]).map(function (m) {
              return h('button', { key: m[0], role: 'radio', 'aria-checked': method[0] === m[0] ? 'true' : 'false', className: 'ps-size ps-press', onClick: function () { if (m[0] !== method[0]) cash[1](''); method[1](m[0]); } }, h('span', { className: 'price' }, m[1]));
            })),
            method[0] === 'cash' ? h('div', { className: 'ps-col', style: { gap: '2px' } },
              h('span', { className: 'sticker', style: { color: 'var(--ink-muted)' } }, 'CHANGE'),
              h('span', { className: 'amount' }, tendered >= total ? fmt(tendered - total) : '—'),
              tendered > 0 && tendered < total ? h('span', { className: 'meta', style: { color: 'var(--red-ink)' } }, 'Short by ' + egp(total - tendered)) : null) :
              split ? h('div', { className: 'split-box ps-card' },
                h('div', { className: 'split-row' }, h('span', null, 'Cash (goes in the till)'), h('span', { className: 'price' }, tendered ? egp(splitCash) : '\u2014')),
                h('div', { className: 'split-row' }, h('span', null, 'InstaPay (the rest)'), h('span', { className: 'price' }, tendered ? egp(splitInsta) : '\u2014')),
                tendered >= total ? h('span', { className: 'meta', style: { color: 'var(--red-ink)' } }, 'The cash part must be less than ' + egp(total) + '. For all cash, choose Cash.') : null) :
              method[0] === 'later' ? h(M.Button, { variant: 'send', size: 'lg', block: true, onClick: later }, 'Confirm pay later · ' + egp(total)) :
              charity ? h(M.Button, { variant: 'send', size: 'lg', block: true, onClick: giveCharity }, 'Confirm charity · free (value ' + egp(gross) + ')') :
              h(M.Button, { variant: 'primary', size: 'lg', block: true, onClick: function () { finish(method[0], total); } }, 'Confirm ' + (method[0] === 'card' ? 'card' : 'InstaPay') + ' paid')),
          split ? h(M.Keypad, { value: cash[0], onChange: function (v) { cash[1](v.replace(/\..*/, '')); }, quick: squick, label: 'Cash part', submitLabel: splitOk ? 'Confirm · ' + fmt(splitCash) + ' cash + ' + fmt(splitInsta) + ' InstaPay' : 'Confirm split', onSubmit: finishSplit }) :
          method[0] === 'cash' ? h(M.Keypad, { value: cash[0], onChange: function (v) { cash[1](v.replace(/\..*/, '')); }, quick: quick, label: 'Cash received', submitLabel: 'Take cash', onSubmit: function () { if (tendered < total) { toast('Cash received is less than the total.'); return; } finish('cash', tendered); } }) : null)));
  }

  /* ------------------------------------------------------------------ dough stock row, edit sheet and out-of-dough alarm */
  function DoughBar() {
    var S = useStore(), edit = useState(null), waste = useState(null), today = dayKey();
    return h('div', { className: 'dough-bar' },
      h('span', { className: 'sticker sec-label' }, 'Dough in stock · tap to update'),
      h('div', { className: 'dough-row' }, DOUGH_SIZES.map(function (size) {
        var n = doughLeft(size), st = n == null ? '' : n <= 0 ? 'out' : n <= DOUGH_LOW ? 'low' : '', wasted = wastedOn(today, size);
        return h('div', { key: size, className: 'dough-cell' }, h('button', { type: 'button', className: 'dough ps-card ps-press' + (st ? ' dough-' + st : ''), onClick: function () { edit[1](size); }, 'aria-label': sizeName(size) + ' dough, ' + (n == null ? 'not set' : n + ' left') + '. Tap to update.' },
          h('span', { className: 'sticker' }, sizeName(size)),
          h('span', { className: 'amount dough-n' }, n == null ? '—' : n),
          h('span', { className: 'meta' }, n == null ? 'tap to set' : n <= 0 ? 'out of stock' : n <= DOUGH_LOW ? 'running low' : 'left')),
          h('button', { type: 'button', className: 'dough-waste ps-press', onClick: function () { waste[1](size); }, 'aria-label': 'Wasted ' + sizeName(size) + ' dough' + (wasted ? ', ' + wasted + ' today' : ''), title: 'Wasted dough' },
            h(TrashIcon), wasted ? h('span', { className: 'dough-waste-n' }, wasted) : null));
      })),
      edit[0] ? h(DoughSheet, { size: edit[0], onClose: function () { edit[1](null); } }) : null,
      waste[0] ? h(WasteSheet, { size: waste[0], onClose: function () { waste[1](null); } }) : null);
  }
  function TrashIcon() {
    return h('svg', { className: 'ps-icon ps-icon-lg', viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
      h('path', { d: 'M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.7 9h6.6l.7-9M6.7 7v4.5M9.3 7v4.5' }));
  }
  function WasteSheet(props) {
    var v = useState('1'), kind = useState(null), n = Number(v[0] || 0), now = doughLeft(props.size), today = wastedOn(dayKey(), props.size);
    useEffect(function () { var f = function (e) { if (e.key === 'Escape') props.onClose(); }; window.addEventListener('keydown', f); return function () { window.removeEventListener('keydown', f); }; }, []);
    return h('div', { className: 'scrim', onClick: function (e) { if (e.target === e.currentTarget) props.onClose(); } },
      h('div', { className: 'sheet ps-card dough-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Wasted ' + sizeName(props.size) + ' dough' },
        h('div', { className: 'sheet-head' },
          h('div', { className: 'ps-col', style: { gap: '2px' } }, h('h2', { className: 'title ps-up', style: { margin: 0 } }, 'Wasted ' + sizeName(props.size) + ' dough'),
            h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'In stock now: ' + (now == null ? 'not set yet' : now) + ' · wasted today: ' + today)),
          h('button', { className: 'close ps-press', onClick: props.onClose, 'aria-label': 'Close' }, h(M.Icon, { name: 'x', large: true }))),
        h('div', { className: 'sheet-sec' },
          h('span', { className: 'sticker sec-label' }, 'What was wasted?'),
          h('div', { className: 'ps-sizes waste-kinds', role: 'radiogroup', 'aria-label': 'What was wasted' }, WASTE_KINDS.map(function (k) {
            return h('button', { key: k[0], role: 'radio', 'aria-checked': kind[0] === k[0] ? 'true' : 'false', className: 'ps-size ps-press', onClick: function () { kind[1](k[0]); } }, h('span', { className: 'price' }, k[1]));
          }))),
        h('div', { className: 'sheet-sec' }, h(M.Keypad, { mode: 'qty', value: v[0], onChange: v[1], label: 'Balls thrown away' })),
        h('div', { className: 'sheet-foot dough-actions' },
          h(M.Button, { variant: 'danger', size: 'lg', disabled: !n || !kind[0], onClick: function () { wasteDough(props.size, n, kind[0]); toast(n + ' ' + sizeName(props.size) + ' wasted (' + WASTE_KINDS.filter(function (k) { return k[0] === kind[0]; })[0][1].toLowerCase() + ')'); props.onClose(); } },
            !kind[0] ? 'Pick what was wasted' : 'Waste ' + (n || '') + (now != null && n ? ' · stock ' + now + ' → ' + (now - n) : '')))));
  }
  // Dough history for one size: today's changes live, or yesterday's on request. Newest first.
  function DoughHistory(props) {
    var S = useStore(), day = useState(0), other = useState(null);
    useEffect(function () {
      if (!day[0] || !Store.db) { other[1](null); return; }
      other[1]('loading'); Store.db.doc('menu/dough-log-' + dayKey(Date.now() - day[0] * 864e5)).get().then(function (s) { other[1]((s.exists && s.data().e) || []); }).catch(function () { other[1]([]); });
    }, [day[0]]);
    var list = day[0] ? (Array.isArray(other[0]) ? other[0] : []) : (S.doughLog || []);
    list = list.filter(function (e) { return e.size === props.size; }).sort(function (a, b) { return b.t - a.t; });
    function sign(d) { return d > 0 ? '+' + d : d < 0 ? '\u2212' + (-d) : '0'; }
    return h('div', { className: 'sheet-sec dough-hist' },
      h('div', { className: 'dough-hist-head' }, h('span', { className: 'sticker' }, 'History'),
        h('div', { className: 'ps-seg', role: 'radiogroup', 'aria-label': 'Day' }, ['Today', 'Yesterday'].map(function (l, i) {
          return h('button', { key: l, type: 'button', role: 'radio', 'aria-checked': day[0] === i, className: 'chip ps-press' + (day[0] === i ? ' on' : ''), onClick: function () { day[1](i); } }, l); }))),
      other[0] === 'loading' && day[0] ? h('div', { className: 'meta' }, 'Loading\u2026') :
      !list.length ? h('div', { className: 'meta' }, 'No changes ' + (day[0] ? 'yesterday' : 'yet today') + '.') :
      h('ul', { className: 'dough-hist-list' }, list.slice(0, 60).map(function (e) {
        return h('li', { key: e.t + e.r + e.size, className: 'dough-hist-row' },
          h('span', { className: 'meta dh-time' }, clock(e.t)),
          h('span', { className: 'dh-d ' + (e.d < 0 ? 'neg' : 'pos') }, e.set != null ? '= ' + e.set : sign(e.d)),
          h('span', { className: 'body dh-why' }, (e.set != null ? 'Stock set (' + sign(e.d) + ')' : e.why.charAt(0).toUpperCase() + e.why.slice(1)) + (e.order ? ' \u00b7 ' + e.order : '')),
          h('span', { className: 'meta dh-by' }, e.by || ''));
      })));
  }
  function DoughSheet(props) {
    var v = useState(''), n = Number(v[0] || 0), now = doughLeft(props.size);
    useEffect(function () { var f = function (e) { if (e.key === 'Escape') props.onClose(); }; window.addEventListener('keydown', f); return function () { window.removeEventListener('keydown', f); }; }, []);
    return h('div', { className: 'scrim', onClick: function (e) { if (e.target === e.currentTarget) props.onClose(); } },
      h('div', { className: 'sheet ps-card dough-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': sizeName(props.size) + ' dough' },
        h('div', { className: 'sheet-head' },
          h('div', { className: 'ps-col', style: { gap: '2px' } }, h('h2', { className: 'title ps-up', style: { margin: 0 } }, sizeName(props.size) + ' dough'),
            h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'In stock now: ' + (now == null ? 'not set yet' : now))),
          h('button', { className: 'close ps-press', onClick: props.onClose, 'aria-label': 'Close' }, h(M.Icon, { name: 'x', large: true }))),
        h('div', { className: 'sheet-sec' }, h(M.Keypad, { mode: 'qty', value: v[0], onChange: v[1], label: 'Dough balls', quick: [10, 20, 30] })),
        h('div', { className: 'sheet-foot dough-actions' },
          h(M.Button, { variant: 'send', size: 'lg', disabled: !n, onClick: function () { var a = {}; a[props.size] = n; changeDough(a, 'added'); toast('Added ' + n + ' ' + sizeName(props.size) + ' dough'); props.onClose(); } }, 'Add ' + (n || '') + ' to stock'),
          h(M.Button, { size: 'lg', disabled: v[0] === '', onClick: function () { setDough(props.size, n); toast(sizeName(props.size) + ' dough set to ' + n); props.onClose(); } }, 'Set stock to ' + (v[0] === '' ? '…' : n))),
        h(DoughHistory, { size: props.size })));
  }
  // Sound for the alarm. Browsers only allow sound after the first tap, so the audio is unlocked on any tap.
  var audioCtx = null;
  function unlockAudio() { try { if (!audioCtx) { var C = window.AudioContext || window.webkitAudioContext; if (C) audioCtx = new C(); } if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) {} }
  window.addEventListener('pointerdown', unlockAudio, { passive: true }); window.addEventListener('keydown', unlockAudio);
  // Staff screens (owner and truck, never the partner) ask for notifications by themselves on the first tap.
  var askedNotify = false;
  window.addEventListener('pointerdown', function () {
    if (askedNotify || !window.__posStaff || !('Notification' in window) || Notification.permission !== 'default') return;
    askedNotify = true; try { Notification.requestPermission().then(function (p) { if (p === 'granted') { chime(); toast('Alerts on: sound + notification for new website orders'); } emit(); }); } catch (e) {}
  }, { passive: true });
  function beep() {
    try {
      if (!audioCtx) return; var t = audioCtx.currentTime;
      [0, 0.28, 0.56].forEach(function (d, i) { var o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'square'; o.frequency.value = i === 1 ? 660 : 880;
        g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.25, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.22);
        o.connect(g).connect(audioCtx.destination); o.start(t + d); o.stop(t + d + 0.25); });
    } catch (e) {}
  }
  // New website order: a bell-like chime (different from the dough alarm), a pop-up on every POS screen,
  // and a phone/tablet notification when alerts are turned on.
  function chime() {
    try {
      if (!audioCtx) return; if (audioCtx.state === 'suspended') audioCtx.resume(); var t = audioCtx.currentTime;
      [[988, 0], [1319, 0.18], [1568, 0.36], [1319, 0.9], [1568, 1.08], [1976, 1.26]].forEach(function (n) { var o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'sine'; o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, t + n[1]); g.gain.exponentialRampToValueAtTime(0.45, t + n[1] + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + 0.5);
        o.connect(g).connect(audioCtx.destination); o.start(t + n[1]); o.stop(t + n[1] + 0.55); });
      window.__chimes = (window.__chimes || 0) + 1;
    } catch (e) {}
  }
  function webAlertText(o) {
    var pz = (o.lines || []).filter(function (l) { return l.state !== 'void'; }).reduce(function (a, l) { return a + (Number(l.qty) || 0); }, 0);
    return [orderName(o), pz + (pz === 1 ? ' item' : ' items'), egp(orderTotal(o)), o.fulfillment === 'delivery' ? 'Delivery ' + (o.compound || '') : 'Pickup' + (o.pickupTime ? ' ' + o.pickupTime : '')].join(' · ');
  }
  function notifyOn() { return 'Notification' in window && Notification.permission === 'granted'; }
  // Telegram alarm for new orders made on the POS (website orders send their own from the website).
  // Same bot and groups as GenZCart.jsx. Only the order number, items, total and channel are sent: no name or phone.
  var TG_BOT_TOKEN = '9150235582:AAEnSfWv1M02K7KcaOCTYBSZcV8jWLbRcFM', TG_CHAT_IDS = ['-5482437290', '-5180421177'];
  function tgSend(text) {
    try {
      TG_CHAT_IDS.forEach(function (chat) {
        fetch('https://api.telegram.org/bot' + TG_BOT_TOKEN + '/sendMessage', { method: 'POST', mode: 'no-cors', keepalive: true,
          body: new URLSearchParams({ chat_id: chat, text: text, disable_web_page_preview: 'true' }) }).catch(function () {});
      });
    } catch (e) {}
  }
  function tgSummary(o) {
    var n = (o.lines || []).reduce(function (a, l) { return a + (l.state === 'void' ? 0 : (l.qty || 1)); }, 0);
    var where = o.channel === 'delivery' || (o.channel === 'website' && o.fulfillment === 'delivery') ? 'Delivery ' + (o.compound || '') : o.channel === 'website' ? 'Website pickup' : chName(o.channel);
    return n + (n === 1 ? ' item' : ' items') + ' \u00b7 EGP ' + orderTotal(o) + ' \u00b7 ' + String(where).trim();
  }
  function alertPhonesPos(o) {
    tgSend('\ud83e\uddfe New POS order ' + o.id + '\n' + tgSummary(o) + (o.paid ? ' \u00b7 Paid' : '') + '\nhttps://margreeta.com/pos/#kitchen');
  }
  function alertDeclined(o) {
    tgSend('\u274c Declined ' + (o.channel === 'website' ? 'website' : 'POS') + ' order ' + o.id + '\n' + tgSummary(o) + (o.paid ? ' \u00b7 was paid' : '') + '\nCall the customer: number is on the order in the POS');
  }
  function newWebsiteOrder(o) {
    Store.webAlerts = (Store.webAlerts || []).concat([o.id]); emit(); chime();
    try { if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) {}
    if (notifyOn()) {
      var title = '🍕 New website order', opts = { body: webAlertText(o), tag: 'web-' + o.id, renotify: true, requireInteraction: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', vibrate: [300, 150, 300], data: { url: location.pathname + '#kitchen' } };
      var show = function () { try { new Notification(title, opts); } catch (e) {} };
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(function (r) { if (r && r.showNotification) r.showNotification(title, opts).catch(show); else show(); }).catch(show); else show();
    }
  }
  // Pop-up for new website orders. The chime repeats every 8 seconds (up to 3 minutes) until someone taps OK.
  function WebOrderAlert(props) {
    var S = useStore(), ids = (S.webAlerts || []).filter(function (id) { return S.orders[id]; });
    useEffect(function () {
      if (!ids.length) return; var n = 0, t = setInterval(function () { if (++n > 22) { clearInterval(t); return; } chime(); }, 8000);
      return function () { clearInterval(t); };
    }, [ids.join()]);
    // While a payment screen is open (change due), the pop-up waits; the chime still plays.
    if (!ids.length || S.payOpen > 0) return null;
    function done() { Store.webAlerts = []; emit(); }
    return h('div', { className: 'scrim web-alert-scrim' },
      h('div', { className: 'sheet ps-card web-alert', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': 'New website order' },
        h(M.Ribbon, { words: ['New website order'], repeat: 6 }),
        h('div', { className: 'web-alert-body' },
          ids.map(function (id) { var o = S.orders[id]; return h('div', { key: id, className: 'web-alert-row' },
            h('div', { className: 'title' }, '🍕 ' + orderName(o)),
            h('div', { className: 'meta' }, webAlertText(o).split(' · ').slice(1).join(' · ')),
            o.phone ? h('div', { className: 'meta' }, '📞 ' + o.phone) : null); })),
        h('div', { className: 'sheet-foot web-alert-actions' },
          h(M.Button, { variant: 'send', size: 'lg', onClick: function () { done(); props.onOpen(); } }, 'Open kitchen'),
          h(M.Button, { size: 'lg', onClick: done }, 'OK'))));
  }
  function DoughAlarm() {
    var S = useStore(), ack = useState(lsGet('mg-pos-dough-ack', {})), add = useState(null);
    var out = S.dough ? DOUGH_SIZES.filter(function (k) { return doughLeft(k) != null && doughLeft(k) <= 0; }) : [];
    // A size that is back in stock can alarm again next time it runs out.
    useEffect(function () { if (!S.dough) return; var a = Object.assign({}, ack[0]), ch = false; Object.keys(a).forEach(function (k) { if (out.indexOf(k) < 0) { delete a[k]; ch = true; } }); if (ch) { ack[1](a); lsSet('mg-pos-dough-ack', a); } }, [out.join(), !!S.dough]);
    var showing = S.payOpen > 0 ? [] : out.filter(function (k) { return !ack[0][k]; });
    useEffect(function () {
      if (!showing.length || add[0]) return;
      beep(); var id = setInterval(beep, 2500); try { if (navigator.vibrate) navigator.vibrate([300, 150, 300]); } catch (e) {}
      return function () { clearInterval(id); };
    }, [showing.join(), add[0]]);
    function okAll() { var a = Object.assign({}, ack[0]); showing.forEach(function (k) { a[k] = true; }); ack[1](a); lsSet('mg-pos-dough-ack', a); }
    if (add[0]) return h(DoughSheet, { size: add[0], onClose: function () { add[1](null); } });
    if (!showing.length) return null;
    return h('div', { className: 'scrim' }, h('div', { className: 'sheet ps-card dough-alarm', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'dough-alarm-title' },
      h(M.Ribbon, { words: ['Out of dough'], repeat: 10 }),
      h('div', { className: 'paid-body' },
        h('h2', { id: 'dough-alarm-title', className: 'headline ps-pop', style: { margin: 0 } }, 'Out of dough'),
        h('div', { className: 'title' }, showing.map(sizeName).join(' · ') + ' dough ' + (showing.length > 1 ? 'are' : 'is') + ' at 0'),
        h('div', { className: 'body', style: { color: 'var(--ink-muted)' } }, 'Make more dough, then add it to the stock. Stock now: ' + DOUGH_SIZES.map(function (k) { return sizeName(k) + ' ' + (doughLeft(k) == null ? '—' : doughLeft(k)); }).join(' · '))),
      h('div', { className: 'sheet-foot dough-actions' },
        h(M.Button, { variant: 'send', size: 'lg', onClick: function () { okAll(); add[1](showing[0]); } }, 'Add ' + sizeName(showing[0]) + ' dough'),
        h(M.Button, { size: 'lg', onClick: okAll }, 'OK, got it'))));
  }

  /* ------------------------------------------------------------------ counter */
  function emptyDraft() { var d = lsGet('mg-pos-draft-meta', {}); return { id: null, channel: COUNTER_CHANNELS.indexOf(d.channel) >= 0 ? d.channel : 'clubhouse', customer: '', phone: '', compound: '', unit: '', lines: [] }; }
  // Customer book: every customer seen in past orders (phone -> latest full name, and last delivery address).
  // Built from the orders already loaded, plus one read of all orders per session so older customers are found too.
  var custAll = null, custLoading = false;
  function loadCustomers() {
    if (custAll || custLoading || !Store.db) return; custLoading = true;
    Store.db.collection('orders').get().then(function (snap) {
      custAll = snap.docs.map(function (d) { var o = d.data(); return { id: o.id || d.id, phone: o.phone, customer: o.customer, compound: o.compound, unit: o.unit, createdAt: o.createdAt, channel: o.channel, fulfillment: o.fulfillment }; });
      emit();
    }).catch(function () { custLoading = false; });
  }
  function customerBook() {
    var by = {}, seen = {}, src = Object.keys(Store.orders).map(function (k) { return Store.orders[k]; }).concat(custAll || []);
    src.forEach(function (o) {
      if (!phoneOk(o.phone) || seen[o.id]) return; seen[o.id] = true;
      var c = by[o.phone] || (by[o.phone] = { phone: o.phone, name: '', last: 0, nameAt: 0, compound: '', unit: '', addrAt: 0, n: 0 });
      var t = o.createdAt || 0; c.n++; if (t > c.last) c.last = t;
      if (nameOk(o.customer) && t >= c.nameAt) { c.name = String(o.customer).trim(); c.nameAt = t; }
      if ((o.channel === 'delivery' || o.fulfillment === 'delivery') && o.compound && t >= c.addrAt) { c.compound = o.compound; c.unit = o.unit || ''; c.addrAt = t; }
    });
    return by;
  }
  function custMatches(book, name, phone) {
    var words = normName(name).split(' ').filter(Boolean), digits = phone || '';
    if (!words.length && digits.length < 3) return [];
    return Object.keys(book).map(function (k) { return book[k]; }).filter(function (c) {
      if (!c.name) return false;
      if (words.length && !words.every(function (w) { return normName(c.name).indexOf(w) >= 0; })) return false;
      if (digits && c.phone.indexOf(digits) < 0) return false;
      return true;
    }).sort(function (a, b) { return b.last - a.last; }).slice(0, 5);
  }

  function Counter(props) {
    var S = useStore();
    var draft = props.draft, setDraft = props.setDraft;
    var sheet = useState(null), sel = useState(null), pay = useState(null), err = useState(''), checked = useState(false);
    var railRef = useRef(null);
    useEffect(function () { var nl = repriceLines(draft.lines, draft.phone); if (nl) setDraft(Object.assign({}, draft, { lines: nl })); });
    var myRules = custRules(draft.phone);
    // Whole menu on one screen (no category tabs): one row per country, then drinks.
    var qtyOf = {}; draft.lines.forEach(function (l) { if (l.state !== 'void') qtyOf[l.itemId] = (qtyOf[l.itemId] || 0) + l.qty; });
    var svcPct = SERVICE_PCT[draft.channel] || 0, dFee = draft.channel === 'delivery' ? feeForCompound(draft.compound) : 0, total = orderTotal(Object.assign({}, draft, { servicePct: svcPct, deliveryFee: dFee, paid: false }));
    var unsent = draft.lines.filter(function (l) { return l.state === 'new'; }).length;
    var existing = draft.id ? S.orders[draft.id] : null;
    var loy = useLoyalty(draft.phone, draft.id);
    useEffect(function () { loadCustomers(); }, []);
    var anonCh = NO_CUSTOMER.indexOf(draft.channel) >= 0, book = anonCh ? {} : customerBook(), known = book[draft.phone];
    var picked = known && known.name && normName(known.name) === normName(draft.customer);
    var sugg = anonCh || picked || draft.id ? [] : custMatches(book, phoneOk(draft.phone) ? '' : draft.customer, phoneOk(draft.phone) ? '' : draft.phone);
    function withAddr(p, c) { if (draft.channel === 'delivery' && c.compound && !draft.compound) { p.compound = c.compound; if (!draft.unit) p.unit = c.unit; } return p; }
    function pickCustomer(c) { set(withAddr({ customer: c.name, phone: c.phone, autoName: c.name }, c)); }
    function typePhone(v) {
      var ph = cleanPhone(v), c = book[ph], p = { phone: ph };
      // A known number fills the name (unless a different name was typed by hand).
      if (phoneOk(ph) && c && c.name && (!draft.customer.trim() || draft.customer === draft.autoName)) withAddr(Object.assign(p, { customer: c.name, autoName: c.name }), c);
      set(p);
    }
    var soldIds = Object.keys(S.soldOut || {}).filter(function (k) { return BY_ID[k]; });
    function set(p) { setDraft(Object.assign({}, draft, p)); }
    function addLine(l) {
      var lines = draft.lines.slice(), i = lines.findIndex(function (x) { return x.key === l.key; });
      if (i >= 0) lines[i] = l; else lines.push(l);
      set({ lines: lines }); sheet[1](null); sel[1](null);
    }
    function selLine() { return draft.lines.filter(function (l) { return l.key === sel[0]; })[0]; }
    function changeSel(fn) { set({ lines: draft.lines.map(function (l) { return l.key === sel[0] ? fn(Object.assign({}, l)) : l; }).filter(Boolean) }); }
    function validate() {
      if (!draft.lines.some(function (l) { return l.state !== 'void'; })) { err[1]('Add at least one item.'); return false; }
      var anon = NO_CUSTOMER.indexOf(draft.channel) >= 0;
      if (!anon && !nameOk(draft.customer)) { err[1]('Enter the customer\u2019s full name: at least two names.'); checked[1](true); return false; }
      if (!anon && !phoneOk(draft.phone)) { err[1]('Enter an 11-digit phone number, e.g. 01012345678.'); checked[1](true); return false; }
      if (draft.channel === 'delivery' && !String(draft.compound || '').trim()) { err[1](draft.otherCompound ? 'Type the compound or area for this delivery.' : 'Pick the compound for this delivery.'); return false; }
      err[1](''); checked[1](false); return true;
    }
    function buildOrder(sendNow) {
      var now = Date.now(), base = existing ? clone(existing) : { id: draft.id || ('MG-' + uid(6)), createdAt: now, status: 'open', paid: false };
      ['channel', 'customer', 'phone', 'compound', 'unit'].forEach(function (k) { base[k] = draft[k]; });
      if (draft.channel === 'delivery' && draft.compound) { base.deliveryFee = feeForCompound(draft.compound); base.feeIn = true; } else if (base.channel !== 'website') { delete base.deliveryFee; delete base.feeIn; }
      if (SERVICE_PCT[draft.channel]) { base.servicePct = SERVICE_PCT[draft.channel]; base.sharePct = SHARE_PCT; } else { delete base.servicePct; delete base.sharePct; }
      var hasNew = draft.lines.some(function (l) { return l.state === 'new'; });
      base.lines = draft.lines.map(function (l) { return sendNow && l.state === 'new' ? Object.assign({}, l, { state: 'sent', firedAt: now }) : l; });
      if (sendNow && hasNew) { var keep = existing && existing.status === 'kitchen' && existing.firedAt; base.firedAt = keep || now; base.status = 'kitchen'; }
      base.total = orderTotal(base);
      return base;
    }
    function send() {
      if (!validate()) return;
      var o = buildOrder(true); saveOrder(o); if (!existing) alertPhonesPos(o);
      toast(orderName(o) + (orderName(o) !== o.id ? ' (' + o.id + ')' : '') + ' sent to the kitchen'); lsSet('mg-pos-draft-meta', { channel: draft.channel }); setDraft(emptyDraft()); sel[1](null);
    }
    function charge() { if (!validate()) return; var o = buildOrder(false); if (!draft.id) set({ id: o.id }); pay[1](o); }
    function onPayLater(d) {
      var o = takeDough(applyDiscount(buildOrder(true), d), 'pay later'); // sent to the kitchen now, so the dough is used now
      o.payLater = true; o.payLaterAt = Date.now(); saveOrder(o); if (!existing) alertPhonesPos(o);
    }
    function onPaid(res, d) {
      var o = takeDough(applyDiscount(buildOrder(true), d), 'paid'); o.paid = true; o.paidAt = Date.now(); o.payment = res; if (res.method === 'charity') o.charity = true;
      if (o.status === 'open') o.status = 'done';
      saveOrder(o); if (!existing) alertPhonesPos(o);
    }
    function tile(m) {
      return h(M.MenuItemTile, { key: m.id, name: m.name, nameAr: m.ar, price: m.variants ? m.price : fromPrice(m), fromLabel: m.variants ? (m.variants.length > 1 ? 'each' : false) : 'from', image: photoOf(m), tags: m.tags, qty: qtyOf[m.id] || 0, soldOut: !!S.soldOut[m.id], onClick: function () { sheet[1]({ item: m }); } });
    }
    var sel0 = selLine();
    return h('div', { className: 'counter' },
      h('section', { className: 'menu-side', 'aria-label': 'Menu' },
        h(DoughBar),
        soldIds.length ? h('div', { className: 'sold-row' }, h('span', { className: 'sticker', style: { color: 'var(--ink-muted)' } }, 'SOLD OUT · TAP TO RESTORE'),
          soldIds.map(function (id) { return h('button', { key: id, className: 'chip ps-press', onClick: function () { setSoldOut(id, false); toast(BY_ID[id].name + ' is back on'); } }, h(M.Icon, { name: 'ban' }), BY_ID[id].name); })) : null,
        CATS.filter(function (c) { return MENU.some(function (m) { return m.cat === c.id && !m.hidden; }); }).map(function (c) {
          return h('section', { key: c.id, className: 'ps-col', style: { gap: '0' }, 'aria-label': c.label },
            h('span', { className: 'sticker sec-label' }, (c.stop ? c.stop + ' · ' : '') + c.label),
            h('div', { className: 'tile-grid' }, MENU.filter(function (m) { return m.cat === c.id && !m.hidden; }).map(tile)));
        })),
      h('aside', { className: 'rail ps-card', ref: railRef, 'aria-label': 'Current order' },
        h('div', { className: 'rail-head' },
          h('div', { className: 'rail-title' },
            draft.id ? h('span', { className: 'ps-col', style: { gap: '0', minWidth: 0 } }, h('span', { className: 'title ps-up' }, orderName(draft)), orderName(draft) !== draft.id ? h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, draft.id) : null) : h('span', { className: 'title ps-up' }, 'New order'),
            existing ? h(M.StatusBadge, { status: existing.paid ? 'paid' : existing.status === 'ready' ? 'ready' : existing.status === 'kitchen' ? 'firing' : 'neutral' }, existing.paid ? 'Paid' : existing.status === 'kitchen' ? 'In kitchen' : existing.status === 'ready' ? 'Ready' : 'Open') : null),
          h('div', { className: 'chan-row', role: 'radiogroup', 'aria-label': 'Channel' }, CHANNELS.filter(function (c) { return COUNTER_CHANNELS.indexOf(c[0]) >= 0; }).sort(function (a, b) { return COUNTER_CHANNELS.indexOf(a[0]) - COUNTER_CHANNELS.indexOf(b[0]); }).map(function (c) {
            return h('button', { key: c[0], role: 'radio', 'aria-checked': draft.channel === c[0] ? 'true' : 'false', className: 'chan ps-press', onClick: function () { set(NO_CUSTOMER.indexOf(c[0]) >= 0 ? { channel: c[0], customer: '', phone: '' } : { channel: c[0] }); checked[1](false); err[1](''); } }, c[1]);
          })),
          NO_CUSTOMER.indexOf(draft.channel) >= 0 ? h('div', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Cafe order · no customer name or phone needed') : h('div', { className: 'fields' },
            h('input', { id: 'cust-name', className: 'field', placeholder: 'Customer full name', autoComplete: 'off', value: draft.customer, onChange: function (e) { set({ customer: e.target.value }); }, 'aria-label': 'Customer full name', 'aria-invalid': checked[0] && !nameOk(draft.customer) ? 'true' : undefined }),
            h('input', { id: 'cust-phone', className: 'field', placeholder: 'Phone (11 digits)', inputMode: 'numeric', autoComplete: 'off', value: draft.phone, onChange: function (e) { typePhone(e.target.value); }, 'aria-label': 'Phone, 11 digits', 'aria-invalid': checked[0] && !phoneOk(draft.phone) ? 'true' : undefined }),
            sugg.length ? h('div', { className: 'cust-suggest', role: 'listbox', 'aria-label': 'Known customers' }, sugg.map(function (c) {
              return h('button', { key: c.phone, type: 'button', role: 'option', className: 'cust-opt ps-press', onClick: function () { pickCustomer(c); } },
                h('span', { className: 'item' }, c.name), h('span', { className: 'order-no' }, c.phone), h('span', { className: 'meta' }, c.n + (c.n === 1 ? ' order' : ' orders')));
            })) : null,
            picked && draft.customer === draft.autoName && !draft.id ? h('div', { className: 'meta cust-known' }, '\u2713 Returning customer \u00b7 ' + known.n + (known.n === 1 ? ' order' : ' orders') + ' \u00b7 last ' + dayText(known.last)) : null,
            draft.channel === 'delivery' ? h('select', { id: 'compound', className: 'field', value: COMPOUNDS.indexOf(draft.compound) >= 0 ? draft.compound : (draft.compound || draft.otherCompound ? '__other' : ''), onChange: function (e) { var v = e.target.value; set(v === '__other' ? { compound: '', otherCompound: true } : { compound: v, otherCompound: false }); }, 'aria-label': 'Compound' },
              h('option', { value: '' }, 'Compound…'), COMPOUNDS.map(function (c) { return h('option', { key: c, value: c }, c); }), h('option', { value: '__other' }, 'Other…')) : null,
            draft.channel === 'delivery' && (draft.otherCompound || (draft.compound && COMPOUNDS.indexOf(draft.compound) < 0)) ? h('input', { id: 'compound-other', className: 'field', placeholder: 'Compound / area name', autoComplete: 'off', value: draft.compound, onChange: function (e) { set({ compound: e.target.value.slice(0, 80), otherCompound: true }); }, 'aria-label': 'Other compound or area' }) : null,
            draft.channel === 'delivery' ? h('input', { id: 'unit', className: 'field', placeholder: 'Unit / building', value: draft.unit, onChange: function (e) { set({ unit: e.target.value }); }, 'aria-label': 'Unit' }) : null)),
        loy ? (function () {
          var n = pizzasIn(draft), f = freeCountFor(loy, n), who = draft.customer || loy.name || 'This customer';
          if (f > 0) return h('div', { className: 'loyal-banner', role: 'status' }, h('strong', null, '🎁 FREE PIZZA'), h('span', null, who + (f > 1 ? ' gets ' + f + ' free pizzas' : ' gets 1 free pizza') + ' in this order. It comes off automatically at Charge.'));
          if (loy.available > 0) return h('div', { className: 'loyal-banner', role: 'status' }, h('strong', null, '🎁 FREE PIZZA'), h('span', null, who + ' has bought ' + LOYALTY_EVERY + ': their next pizza is free. Add a pizza and it comes off at Charge.'));
          return h('div', { className: 'loyal-progress meta' }, 'Loyalty: ' + loy.progress + ' of ' + LOYALTY_EVERY + ' bought' + (n ? ' (+' + n + ' in this order)' : '') + ' — the 8th pizza is free');
        })() : null,
        h('div', { className: 'lines' }, draft.lines.length ? draft.lines.map(function (l) {
          var mods = [sizeName(l.size)].concat(l.extras.map(function (e) { return e[0]; }));
          return h(M.OrderLine, { key: l.key, qty: l.qty, name: l.name, modifiers: mods, note: l.note, price: lineTotal(l) || l.unit * l.qty, state: l.state, selected: sel[0] === l.key, onClick: function () { sel[1](sel[0] === l.key ? null : l.key); } });
        }) : h('div', { className: 'empty' }, h('div', { className: 'note', style: { color: 'var(--brand-red)' } }, 'first stop: pick a pizza'), h('div', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Tap a tile to choose size and extras.'))),
        sel0 ? h('div', { className: 'line-actions' },
          h('button', { className: 'ps-key ps-press mini', onClick: function () { changeSel(function (l) { if (l.qty > 1) l.qty--; return l; }); }, disabled: sel0.state !== 'new', 'aria-label': 'One less' }, '−'),
          h('button', { className: 'ps-key ps-press mini', onClick: function () { changeSel(function (l) { l.qty++; return l; }); }, disabled: sel0.state !== 'new', 'aria-label': 'One more' }, '+'),
          sel0.state === 'new' ? h(M.Button, { onClick: function () { sheet[1]({ item: BY_ID[sel0.itemId], line: sel0 }); } }, 'Edit') : null,
          sel0.state === 'new' || sel0.state === 'held' ? h(M.Button, { variant: 'quiet', icon: 'pause', onClick: function () { changeSel(function (l) { l.state = l.state === 'held' ? 'new' : 'held'; return l; }); } }, sel0.state === 'held' ? 'Release' : 'Hold') : null,
          sel0.state === 'new' ? h(M.Button, { variant: 'danger', icon: 'x', onClick: function () { set({ lines: draft.lines.filter(function (l) { return l.key !== sel[0]; }) }); sel[1](null); } }, 'Remove') :
            sel0.state !== 'void' && !ROLE.cashier ? h(M.Button, { variant: 'danger', icon: 'x', onClick: function () { changeSel(function (l) { l.state = 'void'; return l; }); sel[1](null); toast(sel0.name + ' voided'); } }, 'Void') : null) : null,
        h('div', { className: 'rail-foot' },
          h(M.OrderTotals, { subtotal: grossTotal(draft), discount: draft.discount || 0, discountLabel: discountLabel(draft), service: svcPct ? serviceAmt(Object.assign({}, draft, { servicePct: svcPct })) : null, serviceLabel: 'Cafe service ' + svcPct + '%', delivery: draft.channel === 'delivery' && draft.compound ? dFee : null, deliveryLabel: 'Delivery \u00b7 ' + (draft.compound || ''), total: total }),
          myRules.length ? h('div', { className: 'meta cust-special' }, '\u2605 Special price for this customer: ' + myRules.map(function (r) { var m = MENU.filter(function (x) { return x.id === r.item; })[0]; return (m ? m.name : r.item) + ' EGP ' + r.price; }).join(' \u00b7 ')) : null,
          draft.channel === 'delivery' && !draft.compound ? h('div', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Choose the compound to add the delivery fee (Grand Heights EGP 20, others EGP 30).') : null,
          svcPct ? h(CafeSplit, { base: baseTotal(draft), svcPct: svcPct }) : null,
          err[0] ? h('div', { className: 'meta', role: 'alert', style: { color: 'var(--red-ink)' } }, err[0]) : null,
          h('div', { className: 'foot-btns' },
            existing && existing.paid ? h(M.Button, { size: 'lg', onClick: function () { setDraft(emptyDraft()); } }, 'Done') :
              h(M.Button, { variant: 'primary', size: 'lg', amount: egp(total), disabled: !total, onClick: charge }, 'Charge'),
            h(M.Button, { variant: 'send', size: 'lg', icon: 'send', disabled: !unsent, onClick: send }, unsent ? 'Send to kitchen' : 'Nothing to send')),
          draft.lines.length || draft.id ? h('button', { className: 'link', onClick: function () { setDraft(emptyDraft()); sel[1](null); err[1](''); checked[1](false); } }, draft.id ? 'Close this order' : 'Clear order') : null)),
      total ? h('button', { className: 'jump ps-press', onClick: function () { railRef.current && railRef.current.scrollIntoView({ behavior: 'smooth' }); } }, h('span', null, draft.lines.length + ' items'), h('span', { className: 'price' }, egp(total))) : null,
      sheet[0] ? h(ItemSheet, { item: sheet[0].item, line: sheet[0].line, onAdd: addLine, onClose: function () { sheet[1](null); } }) : null,
      pay[0] ? h(PaySheet, { order: pay[0], orderId: pay[0].id, sourceText: source(pay[0]), sentNote: unsent ? 'Unsent items went to the kitchen.' : '', onPaid: onPaid, onPayLater: onPayLater, onClose: function () { var cur = Store.orders[pay[0].id], wasPaid = cur && (cur.paid || cur.payLater); pay[1](null); if (wasPaid) { lsSet('mg-pos-draft-meta', { channel: draft.channel }); setDraft(emptyDraft()); } } }) : null);
  }

  /* ------------------------------------------------------------------ kitchen */
  function Kitchen() {
    var S = useStore(), t = useState(Date.now());
    useEffect(function () { var id = setInterval(function () { t[1](Date.now()); }, 1000); return function () { clearInterval(id); }; }, []);
    var all = Object.keys(S.orders).map(function (k) { return S.orders[k]; });
    var firing = all.filter(function (o) { return o.status === 'kitchen'; }).sort(function (a, b) { return a.firedAt - b.firedAt; });
    var ready = all.filter(function (o) { return o.status === 'ready'; }).sort(function (a, b) { return a.readyAt - b.readyAt; });
    var declineAsk = useState(null);
    function decline(o) {
      var n = clone(o); n.status = 'void'; n.declined = true; n.declinedAt = Date.now(); saveOrder(n); alertDeclined(o); declineAsk[1](null);
      toast(orderName(o) + ' declined' + (o.phone ? '. Call the customer: ' + o.phone : ''));
    }
    function ticket(o, isReady) {
      var since = Math.max(0, (isReady ? o.readyAt - o.firedAt : t[0] - o.firedAt) / 1000); // never below 00:00 (tablet clocks can differ slightly)
      var items = (o.lines || []).filter(function (l) { return l.state === 'sent' || l.state === 'held'; }).map(function (l) {
        return { qty: l.qty, name: (l.short || l.name), size: BY_ID[l.itemId] && BY_ID[l.itemId].variants ? l.size : sizeShort(l.size), mods: l.extras.map(function (e) { return e[0].toLowerCase(); }).concat(l.note ? [l.note] : []).concat(l.state === 'held' ? ['hold — wait for call'] : []), done: isReady };
      });
      var newish = !isReady && since < 60;
      return h('div', { key: o.id, className: 'ticket-wrap' },
        h(M.KitchenTicket, { number: orderName(o), source: h(React.Fragment, null, (String(o.customer || '').trim() ? o.id + ' · ' : '') + channelText(o), o.phone ? h('a', { className: 'ticket-phone', href: 'tel:' + o.phone, onClick: function (e) { e.stopPropagation(); } }, '📞 ' + o.phone) : null), minutes: Math.floor(since / 60), seconds: Math.floor(since % 60), status: isReady ? 'ready' : newish ? 'new' : 'firing', items: items,
          onBump: function () { var n = clone(o); if (isReady) { n.status = 'kitchen'; delete n.readyAt; } else { n.status = 'ready'; n.readyAt = Date.now(); takeDough(n, 'bumped'); } saveOrder(n); } }),
        !isReady ? (declineAsk[0] === o.id
          ? h('div', { className: 'decline-ask' }, h('span', { className: 'meta' }, 'Decline ' + orderName(o) + '?'),
              h(M.Button, { variant: 'danger', icon: 'x', onClick: function () { decline(o); } }, 'Yes, decline'),
              h(M.Button, { onClick: function () { declineAsk[1](null); } }, 'Keep'))
          : h('button', { className: 'link decline-btn', onClick: function () { declineAsk[1](o.id); } }, 'Decline order')) : null,
        isReady ? h(M.Button, { variant: 'primary', block: true, onClick: function () { var n = clone(o); n.status = 'done'; n.doneAt = Date.now(); takeDough(n, 'picked up'); saveOrder(n); toast(orderName(o) + (o.channel === 'delivery' ? ' out for delivery' : ' handed over')); } }, o.channel === 'delivery' ? 'Out for delivery' : 'Picked up') : null,
        // Order price under every ticket, with whether it is paid (website delivery fee shown separately, as the customer pays it on delivery).
        h('div', { className: 'ticket-price' },
          h('span', { className: 'price ticket-total' }, o.charity ? 'Free' : egp(orderTotal(o))),
          Number(o.deliveryFee) > 0 && !o.charity ? h('span', { className: 'meta ticket-fee' }, (feeIn(o) ? 'incl. ' : '+ ') + egp(Number(o.deliveryFee)) + ' delivery') : null,
          serviceAmt(o) > 0 ? h('span', { className: 'meta ticket-fee' }, 'incl. ' + egp(serviceAmt(o)) + ' cafe service') : null,
          h('span', { className: 'sticker ' + (o.paid && !o.charity ? 'ticket-paid' : 'unpaid') }, o.charity ? 'CHARITY' : o.paid ? 'PAID · ' + (PAY_LABEL[(o.payment && o.payment.method) || 'cash'] || 'Cash').toUpperCase() : o.payLater ? 'PAY LATER' : 'NOT PAID YET')));
    }
    return h('div', { className: 'kitchen' },
      h('div', { className: 'k-head' },
        h('h2', { className: 'headline ps-pop' }, 'On the fire'),
        h('div', { className: 'k-stats' }, h(M.StatusBadge, { status: 'firing' }, firing.length + ' firing'), h(M.StatusBadge, { status: 'ready' }, ready.length + ' ready'))),
      h(DoughBar),
      firing.length ? h('div', { className: 'tickets' }, firing.map(function (o) { return ticket(o, false); })) :
        h('div', { className: 'k-empty' }, h('div', { className: 'note', style: { color: 'var(--gold)' } }, 'ovens are hot, no tickets yet'), h('div', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Orders sent from the counter appear here, oldest first.')),
      ready.length ? h(React.Fragment, null, h(M.Ribbon, { words: ['Ready at the pass'], repeat: 10 }), h('div', { className: 'tickets' }, ready.map(function (o) { return ticket(o, true); }))) : null);
  }

  /* ------------------------------------------------------------------ orders */
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var PAY_LABEL = { cash: 'Cash', card: 'Card', instapay: 'InstaPay', charity: 'Charity', split: 'Cash + InstaPay' };
  function inMonth(ts, ym) { var d = new Date(ts); return d.getFullYear() === ym[0] && d.getMonth() === ym[1]; }
  function isPizza(l) { return BY_ID[l.itemId] && !BY_ID[l.itemId].variants; }
  function live(o) { return o.status !== 'void'; }
  function summarize(list) {
    // Charity orders are free: not in paid revenue, the average or Money in (they have their own table).
    var orders = list.filter(live), paid = orders.filter(function (o) { return o.paid && !o.charity; });
    var revenue = paid.reduce(function (a, o) { return a + orderTotal(o); }, 0);
    var pizzas = 0; orders.forEach(function (o) { (o.lines || []).forEach(function (l) { if (l.state !== 'void' && isPizza(l)) pizzas += l.qty; }); });
    return { orders: orders, paid: paid, revenue: revenue, pizzas: pizzas, avg: paid.length ? Math.round(revenue / paid.length) : 0 };
  }
  function StatTiles(props) {
    return h('div', { className: 'stats' + (props.tiles.length === 3 ? ' stats-3' : '') }, props.tiles.map(function (s) {
      return h('div', { key: s[0], className: 'stat ps-card' }, h('div', { className: 'sticker', style: { color: 'var(--ink-muted)' } }, s[0].toUpperCase()), h('div', { className: 'amount stat-n' }, s[1]), s[2] ? h('div', { className: 'meta', style: { color: 'var(--ink-muted)' } }, s[2]) : null);
    }));
  }
  function DayChart(props) {
    var ym = props.ym, days = new Date(ym[0], ym[1] + 1, 0).getDate(), by = [];
    for (var i = 0; i < days; i++) by.push(0);
    props.paid.forEach(function (o) { by[new Date(o.paidAt || o.createdAt).getDate() - 1] += orderTotal(o); });
    var max = Math.max.apply(null, by.concat([1])), W = 700, H = 200, L = 8, B = 26, T = 22, bw = (W - L * 2) / days;
    var now = new Date(), todayIdx = now.getFullYear() === ym[0] && now.getMonth() === ym[1] ? now.getDate() - 1 : -1;
    var best = by.indexOf(Math.max.apply(null, by));
    return h('div', { className: 'ps-card chart-card' },
      h('div', { className: 'card-h' }, h('span', { className: 'ps-col', style: { gap: 0 } }, h('span', { className: 'title ps-up' }, 'Paid by day'), props.openDay ? h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Tap a day to see its sales') : null), max > 1 ? h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Best day: ' + (best + 1) + ' ' + MONTHS[ym[1]].slice(0, 3) + ' · ' + egp(by[best])) : null),
      h('svg', { className: 'chart', viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Paid revenue for each day of ' + MONTHS[ym[1]] },
        h('line', { className: 'c-axis', x1: L, x2: W - L, y1: H - B, y2: H - B }),
        by.map(function (v, i) {
          var bh = v ? Math.max(3, (H - B - T) * v / max) : 0, x = L + i * bw + 2;
          return h('g', { key: i, className: props.openDay ? 'c-day' : null, onClick: props.openDay ? function () { props.openDay(dayKey(new Date(ym[0], ym[1], i + 1).getTime())); } : null },
            props.openDay ? h('rect', { className: 'c-hit', x: L + i * bw, y: T, width: bw, height: H - T }, h('title', null, 'Open ' + (i + 1) + ' ' + MONTHS[ym[1]])) : null,
            v ? h('rect', { className: 'c-bar' + (i === todayIdx ? ' today' : ''), x: x, y: H - B - bh, width: Math.max(2, bw - 4), height: bh, rx: 3 }, h('title', null, (i + 1) + ' ' + MONTHS[ym[1]] + ': ' + egp(v))) : null,
            (i === 0 || (i + 1) % 5 === 0) ? h('text', { className: 'c-lbl', x: x + (bw - 4) / 2, y: H - 8, textAnchor: 'middle' }, i + 1) : null,
            i === best && v ? h('text', { className: 'c-val', x: Math.min(W - 40, Math.max(30, x + (bw - 4) / 2)), y: H - B - bh - 6, textAnchor: 'middle' }, fmt(v)) : null);
        })));
  }
  function Breakdown(props) {
    return h('div', { className: 'ps-card table-card' },
      h('div', { className: 'card-h' }, h('span', { className: 'title ps-up' }, props.title), props.note ? h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, props.note) : null),
      h('div', { className: 'tbl-wrap' }, h('table', { className: 'tbl' },
        h('thead', null, h('tr', null, props.cols.map(function (c, i) { return h('th', { key: i, className: 'sticker' + (i ? ' num' : '') }, c); }))),
        h('tbody', null, props.rows.length ? props.rows.map(function (r, i) { return h('tr', { key: i, className: r.total ? 'tot' : '' }, r.cells.map(function (c, j) { return h('td', { key: j, className: j ? 'num' : '' }, c); })); }) :
          h('tr', null, h('td', { colSpan: props.cols.length, className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Nothing this month yet.'))))));
  }
  function MonthReport(props) {
    var ym = props.ym, all = props.list, s = summarize(all);
    var label = MONTHS[ym[1]] + ' ' + ym[0];
    var items = {}, ordersCount = s.orders.length;
    s.orders.forEach(function (o) { (o.lines || []).forEach(function (l) {
      if (l.state === 'void') return;
      var k = l.itemId; var it = items[k] || (items[k] = { name: l.name, drink: !isPizza(l), Mini: 0, Medium: 0, Regular: 0, qty: 0, rev: 0, paidRev: 0 });
      if (!it.drink) it[l.size] = (it[l.size] || 0) + l.qty; it.qty += l.qty; it.rev += l.unit * l.qty;
    }); });
    var pizzaRows = MENU.filter(function (m) { return items[m.id] && !items[m.id].drink; }).map(function (m) { var it = items[m.id]; return it; }).sort(function (a, b) { return b.qty - a.qty; });
    var anyMini = pizzaRows.some(function (r) { return r.Mini > 0; }); // Mini no longer sold; column only shows for months that had Mini orders
    var drinkRows = MENU.filter(function (m) { return items[m.id] && items[m.id].drink; }).map(function (m) { return items[m.id]; }).sort(function (a, b) { return b.qty - a.qty; });
    var sum = function (arr, k) { return arr.reduce(function (a, x) { return a + x[k]; }, 0); };
    var pay = {}; s.paid.forEach(function (o) { ['cash', 'card', 'instapay'].forEach(function (m) { var v = paidBy(o, m); if (!v) return; pay[m] = pay[m] || { n: 0, v: 0 }; pay[m].n++; pay[m].v += v; }); });
    var chan = {}; s.orders.forEach(function (o) { chan[o.channel] = chan[o.channel] || { n: 0, v: 0 }; chan[o.channel].n++; chan[o.channel].v += orderTotal(o); });
    var unpaid = s.orders.filter(function (o) { return !o.paid; }), voided = all.filter(function (o) { return !live(o); });
    var unpaidV = unpaid.reduce(function (a, o) { return a + orderTotal(o); }, 0);
    return h('div', { className: 'month' },
      h(StatTiles, { tiles: [['Orders', ordersCount, unpaid.length ? unpaid.length + ' not paid yet' : 'all paid'], ['Paid revenue', egp(s.revenue)], ['Pizzas sold', s.pizzas, ordersCount ? (s.pizzas / ordersCount).toFixed(1) + ' per order' : ''], ['Average order', s.paid.length ? egp(s.avg) : '—', 'paid orders']] }),
      h('div', { className: 'meta', style: { color: 'var(--ink-muted)', marginTop: '-12px' } }, 'Land partner share (' + Math.round(PARTNER_SHARE * 100) + '% of paid revenue): ' + egp(Math.round(s.revenue * PARTNER_SHARE))),
      h(DayChart, { ym: ym, paid: s.paid, openDay: props.openDay }),
      h('div', { className: 'two-col' },
        h(Breakdown, { title: 'Pizzas', note: 'by size, all non-void orders', cols: anyMini ? ['Pizza', 'Mini', 'Small', 'Reg', 'Total', 'EGP'] : ['Pizza', 'Small', 'Reg', 'Total', 'EGP'],
          rows: pizzaRows.map(function (r) { return { cells: [r.name].concat(anyMini ? [r.Mini || '–'] : [], [r.Medium || '–', r.Regular || '–', r.qty, fmt(r.rev)]) }; }).concat(pizzaRows.length ? [{ total: true, cells: ['Total'].concat(anyMini ? [sum(pizzaRows, 'Mini')] : [], [sum(pizzaRows, 'Medium'), sum(pizzaRows, 'Regular'), sum(pizzaRows, 'qty'), fmt(sum(pizzaRows, 'rev'))]) }] : []) }),
        h('div', { className: 'ps-col', style: { gap: '24px' } },
          h(Breakdown, { title: 'Money in', note: 'paid orders', cols: ['Method', 'Orders', 'EGP'],
            rows: ['cash', 'card', 'instapay'].filter(function (m) { return pay[m]; }).map(function (m) { return { cells: [PAY_LABEL[m], pay[m].n, fmt(pay[m].v)] }; }).concat(s.paid.length ? [{ total: true, cells: ['Total', s.paid.length, fmt(s.revenue)] }] : []) }),
          h(Breakdown, { title: 'Channels', cols: ['Channel', 'Orders', 'EGP'],
            rows: CHANNELS.filter(function (c) { return chan[c[0]]; }).map(function (c) { return { cells: [c[1], chan[c[0]].n, fmt(chan[c[0]].v)] }; }) }),
          DOUGH_SIZES.some(function (k) { return wastedInMonth(ym, k); }) ? h(Breakdown, { title: 'Dough wasted', note: 'balls thrown away', cols: ['Size', 'Balls'],
            rows: DOUGH_SIZES.filter(function (k) { return wastedInMonth(ym, k); }).map(function (k) { return { cells: [sizeName(k), wastedInMonth(ym, k)] }; }).concat([{ total: true, cells: ['Total', DOUGH_SIZES.reduce(function (a, k) { return a + wastedInMonth(ym, k); }, 0)] }]) }) : null,
          WASTE_KINDS.some(function (k) { return wastedKindInMonth(ym, k[0]); }) ? h(Breakdown, { title: 'Wasted as', note: 'balls, all sizes', cols: ['What', 'Balls'],
            rows: WASTE_KINDS.filter(function (k) { return wastedKindInMonth(ym, k[0]); }).map(function (k) { return { cells: [k[1], wastedKindInMonth(ym, k[0])] }; }) }) : null,
          s.orders.some(function (o) { return o.loyaltyFree; }) ? (function () {
            var lf = s.orders.filter(function (o) { return o.loyaltyFree; });
            return h(Breakdown, { title: 'Free pizzas', note: 'loyalty, every 8th pizza', cols: ['', 'Pizzas', 'Value EGP'], rows: [{ cells: ['Given free', lf.reduce(function (a, o) { return a + (Number(o.loyaltyFree.count) || 1); }, 0), fmt(lf.reduce(function (a, o) { return a + loyaltyAmt(o); }, 0))] }] });
          })() : null,
          s.orders.some(function (o) { return o.charity; }) ? (function () {
            var ch = s.orders.filter(function (o) { return o.charity; }), pz = 0;
            ch.forEach(function (o) { (o.lines || []).forEach(function (l) { if (l.state !== 'void' && isPizza(l)) pz += l.qty; }); });
            return h(Breakdown, { title: 'Charity', note: 'given free', cols: ['', 'Orders', 'Pizzas', 'Value EGP'], rows: [{ cells: ['Charity', ch.length, pz, fmt(ch.reduce(function (a, o) { return a + grossTotal(o); }, 0))] }] });
          })() : null,
          drinkRows.length ? h(Breakdown, { title: 'Drinks', cols: ['Drink', 'Qty', 'EGP'], rows: drinkRows.map(function (r) { return { cells: [r.name, r.qty, fmt(r.rev)] }; }) }) : null)),
      unpaid.length || voided.length ? h('div', { className: 'ps-card flag-card' },
        unpaid.length ? h('div', null, h('span', { className: 'title ps-up' }, 'Not paid yet · ' + egp(unpaidV)), h('div', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Not counted in paid revenue. Take payment or void them before closing the month.'),
          h('div', { className: 'flag-ids' }, unpaid.map(function (o) { return h('button', { key: o.id, className: 'chip ps-press', onClick: function () { props.focus(o.id); } }, h('span', { className: 'ps-col', style: { gap: '0', alignItems: 'flex-start' } }, h('span', null, orderName(o)), orderName(o) !== o.id ? h('span', { className: 'meta', style: { fontSize: '11px' } }, o.id) : null), h('span', { className: 'chip-p' }, fmt(orderTotal(o)))); }))) : null,
        voided.length ? h('div', { className: 'meta', style: { color: 'var(--ink-muted)' } }, voided.length + ' voided order' + (voided.length > 1 ? 's' : '') + ' (' + egp(voided.reduce(function (a, o) { return a + orderTotal(o); }, 0)) + ') left out of every total above.') : null) : null,
      h('div', { className: 'export-row' },
        h(M.Button, { icon: 'receipt', onClick: function () { props.exportCsv(label); }, disabled: !all.length }, 'Export ' + MONTHS[ym[1]] + ' to spreadsheet'),
        h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'CSV, one row per item sold. Opens in Excel or Google Sheets.')));
  }
  function csvFor(list) {
    var esc = function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var rows = [['Date', 'Time', 'Order ID', 'Channel', 'Customer', 'Phone', 'Compound', 'Unit', 'Order status', 'Paid', 'Payment method', 'Item', 'Size / flavour', 'Extras', 'Note', 'Qty', 'Unit price (EGP)', 'Line total (EGP)', 'Line voided', 'Order total (EGP)', 'Order discount (EGP)']];
    list.slice().sort(function (a, b) { return a.createdAt - b.createdAt; }).forEach(function (o) {
      var d = new Date(o.createdAt), date = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      (o.lines || []).forEach(function (l) {
        rows.push([date, clock(o.createdAt), o.id, chanLabel(o.channel), o.customer, o.phone, o.compound, o.unit, o.status === 'void' ? (o.declined ? 'Declined' : 'Void') : o.status === 'done' ? 'Done' : o.status === 'ready' ? 'Ready' : o.status === 'kitchen' ? 'In kitchen' : 'Open',
          o.paid ? 'Yes' : 'No', o.paid ? PAY_LABEL[(o.payment && o.payment.method) || 'cash'] : o.payLater ? 'Pay later' : '', l.name, sizeName(l.size), l.extras.map(function (e) { return e[0] + ' +' + e[1]; }).join('; '), l.note, l.qty, l.unit, l.state === 'void' ? 0 : l.unit * l.qty, l.state === 'void' ? 'Yes' : 'No', orderTotal(o), (Number(o.discount) || 0) + loyaltyAmt(o)]);
      });
    });
    return '﻿' + rows.map(function (r) { return r.map(esc).join(','); }).join('\r\n');
  }
  function Orders(props) {
    var S = useStore(), filt = useState('all'), open = useState(null), confirm = useState(false), paying = useState(null), settle = useState(false), loyal = useState(false), moveDay = useState(false), voidAsk = useState(null);
    var range = useState(ROLE.cashier ? 'today' : lsGet('mg-pos-range', 'today'));
    var now = new Date(), ym = useState([now.getFullYear(), now.getMonth()]);
    // Day view (owner): any single day's sales. Defaults to yesterday.
    var day = useState(dayKey(Date.now() - 864e5)), dayD = new Date(dayStart(day[0])), isLastDay = day[0] >= dayKey();
    useEffect(function () { if (range[0] === 'month') ensureMonth(ym[0]); }, [range[0], ym[0][0], ym[0][1]]);
    useEffect(function () { if (range[0] === 'day') ensureMonth([dayD.getFullYear(), dayD.getMonth()]); }, [range[0], day[0]]);
    function shiftDay(n) { var d = new Date(dayStart(day[0])); d.setDate(d.getDate() + n); var k = dayKey(d.getTime()); if (k <= dayKey()) day[1](k); }
    function openDay(k) { day[1](k); setRange('day'); window.scrollTo(0, 0); }
    var list = Object.keys(S.orders).map(function (k) { return S.orders[k]; }).sort(function (a, b) { return b.createdAt - a.createdAt; });
    var scoped = range[0] === 'today' ? list.filter(function (o) { return isToday(o.createdAt); }) : range[0] === 'day' ? list.filter(function (o) { return dayKey(o.createdAt) === day[0]; }) : list.filter(function (o) { return inMonth(o.createdAt, ym[0]); });
    var shown = scoped.filter(function (o) { return filt[0] === 'all' || (filt[0] === 'unpaid' ? !o.paid && o.status !== 'void' : filt[0] === 'active' ? (o.status === 'kitchen' || o.status === 'ready' || o.status === 'open') : o.status === 'done'); });
    var t = summarize(scoped);
    // Today's money split by how it was paid (owner only), plus what is still waiting to be paid.
    function byMethod(m) { var l = t.paid.filter(function (o) { return paidBy(o, m) > 0; }); return [egp(l.reduce(function (a, o) { return a + paidBy(o, m); }, 0)), l.length + (l.length === 1 ? ' order' : ' orders')]; }
    var waiting = t.orders.filter(function (o) { return live(o) && !o.paid && !o.charity; });
    function setRange(r) { range[1](r); lsSet('mg-pos-range', r); }
    function shift(n) { var y = ym[0][0], m = ym[0][1] + n; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } ym[1]([y, m]); }
    var isCurrent = ym[0][0] === now.getFullYear() && ym[0][1] === now.getMonth();
    function exportCsv(label) {
      var monthList = list.filter(function (o) { return inMonth(o.createdAt, ym[0]); });
      var name = 'margreeta-orders-' + ym[0][0] + '-' + String(ym[0][1] + 1).padStart(2, '0') + '.csv';
      try {
        // Plain browser download. csvFor() starts with a UTF-8 BOM so Excel shows Arabic names correctly.
        var url = URL.createObjectURL(new Blob([csvFor(monthList)], { type: 'text/csv;charset=utf-8' }));
        var a = document.createElement('a'); a.href = url; a.download = name; a.style.display = 'none';
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
        toast(label + ' exported');
      } catch (e) { toast('Couldn\'t export the file here.'); }
    }
    function st(o) { return o.status === 'void' ? ['void', o.declined ? 'Declined' : 'Void'] : o.status === 'kitchen' ? ['firing', 'In kitchen'] : o.status === 'ready' ? ['ready', 'Ready'] : o.status === 'done' ? ['paid', 'Done'] : ['neutral', 'Open']; }
    return h('div', { className: 'orders' },
      ROLE.cashier ? h('div', { className: 'range-row' }, h('span', { className: 'title ps-up month-name' }, 'Today\u2019s orders \u00b7 ' + now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))) :
      h('div', { className: 'range-row' },
        h('div', { className: 'ps-sizes', role: 'radiogroup', 'aria-label': 'Period' }, [['today', 'Today'], ['day', 'Day'], ['month', 'Month']].map(function (r) {
          return h('button', { key: r[0], role: 'radio', 'aria-checked': range[0] === r[0] ? 'true' : 'false', className: 'ps-size ps-press range-btn', onClick: function () { setRange(r[0]); } }, h('span', { className: 'price' }, r[1]));
        })),
        range[0] === 'month' ? h('div', { className: 'month-nav' },
          h('button', { className: 'ps-key ps-press mini', onClick: function () { shift(-1); }, 'aria-label': 'Previous month' }, '‹'),
          h('span', { className: 'title ps-up month-name' }, MONTHS[ym[0][1]] + ' ' + ym[0][0]),
          h('button', { className: 'ps-key ps-press mini', onClick: function () { shift(1); }, disabled: isCurrent, 'aria-label': 'Next month' }, '›')) :
        range[0] === 'day' ? h('div', { className: 'month-nav day-nav' },
          h('button', { className: 'ps-key ps-press mini', onClick: function () { shiftDay(-1); }, 'aria-label': 'Previous day' }, '‹'),
          h('span', { className: 'title ps-up month-name' }, dayD.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })),
          h('button', { className: 'ps-key ps-press mini', onClick: function () { shiftDay(1); }, disabled: isLastDay, 'aria-label': 'Next day' }, '›'),
          h('input', { id: 'day-pick', type: 'date', className: 'field day-pick', value: day[0], max: dayKey(), onChange: function (e) { if (e.target.value && e.target.value <= dayKey()) day[1](e.target.value); }, 'aria-label': 'Pick a day' })) :
          h('span', { className: 'title ps-up month-name' }, now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))),
      ROLE.cashier ? null : range[0] !== 'month' ? h('div', { className: 'ps-col', style: { gap: 'var(--space-4)' } },
        h(StatTiles, { tiles: range[0] === 'today' ? [['Orders today', t.orders.length], ['Paid today', egp(t.revenue)], ['Pizzas today', t.pizzas], ['Average order', t.paid.length ? egp(t.avg) : '—']] : [['Orders', t.orders.length], ['Paid', egp(t.revenue)], ['Pizzas', t.pizzas], ['Average order', t.paid.length ? egp(t.avg) : '—']] }),
        h(StatTiles, { tiles: [[range[0] === 'today' ? 'Cash today' : 'Cash'].concat(byMethod('cash')), [range[0] === 'today' ? 'InstaPay today' : 'InstaPay'].concat(byMethod('instapay')), ['Not paid yet', egp(waiting.reduce(function (a, o) { return a + orderTotal(o); }, 0)), waiting.length + (waiting.length === 1 ? ' order' : ' orders')]] }), (function () {
          var cafe = t.paid.filter(function (o) { return o.servicePct; }); if (!cafe.length) return null;
          function sum(f) { return cafe.reduce(function (a, o) { return a + f(o); }, 0); }
          var n = cafe.length + (cafe.length === 1 ? ' cafe order' : ' cafe orders');
          return h(StatTiles, { tiles: [['Cafe \u00b7 no fees', egp(sum(baseTotal)), n], ['Cafe \u00b7 with 12%', egp(sum(orderTotal)), 'what customers paid'], ['Cafe \u00b7 your share 3%', egp(sum(shareTotal)), 'order + 3%']] });
        })(), h(TillHistory), h(CustomerPrices)) :
        h(MonthReport, { ym: ym[0], list: scoped, exportCsv: exportCsv, openDay: openDay, focus: function (id) { filt[1]('all'); open[1](id); setTimeout(function () { var el = document.getElementById('o-' + id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50); } }),
      h('div', { className: 'list-head' }, h('span', { className: 'title ps-up' }, range[0] === 'today' ? 'Today\'s orders' : range[0] === 'day' ? 'Orders on ' + dayText(dayD.getTime()) : 'All ' + MONTHS[ym[0][1]] + ' orders'),
        h('div', { className: 'filters', role: 'radiogroup', 'aria-label': 'Filter orders' }, [['all', 'All'], ['active', 'Active'], ['unpaid', 'Unpaid'], ['done', 'Done']].map(function (f) {
          return h('button', { key: f[0], role: 'radio', 'aria-checked': filt[0] === f[0] ? 'true' : 'false', className: 'chan ps-press', onClick: function () { filt[1](f[0]); } }, f[1]);
        }))),
      h('div', { className: 'olist ps-card' }, shown.length ? shown.map(function (o) {
        var s = st(o), isOpen = open[0] === o.id;
        return h('div', { key: o.id, id: 'o-' + o.id, className: 'orow' + (isOpen ? ' open' : '') },
          h('button', { className: 'orow-main', onClick: function () { open[1](isOpen ? null : o.id); }, 'aria-expanded': isOpen },
            h('span', { className: 'o-name' }, h('span', { className: 'item o-who' }, orderName(o)), orderName(o) !== o.id ? h('span', { className: 'order-no o-code' }, o.id) : null),
            h('span', { className: 'meta o-src' }, (range[0] === 'month' ? new Date(o.createdAt).getDate() + ' ' + MONTHS[new Date(o.createdAt).getMonth()].slice(0, 3) + ' ' : '') + clock(o.createdAt) + ' · ' + channelText(o)),
            h('span', { className: 'o-tags' }, h(M.StatusBadge, { status: s[0] }, s[1]), o.status !== 'void' ? h(M.StatusBadge, { status: o.paid ? 'paid' : 'held', noIcon: !o.paid }, o.paid ? PAY_LABEL[(o.payment && o.payment.method) || 'cash'] : o.payLater ? 'Pay later' : 'Unpaid') : null),
            h('span', { className: 'price o-tot' }, fmt(orderTotal(o)))),
          isOpen ? h('div', { className: 'orow-detail' },
            h('ul', { className: 'body o-lines' }, (o.lines || []).map(function (l) { return h('li', { key: l.key, style: l.state === 'void' ? { textDecoration: 'line-through', color: 'var(--ink-muted)' } : null }, l.qty + '× ' + l.name + ' · ' + sizeName(l.size) + (l.extras.length ? ' · ' + l.extras.map(function (e) { return e[0]; }).join(', ') : '') + (l.note ? ' — “' + l.note + '”' : '') + '  ' + fmt(l.unit * l.qty)); })),
            o.phone ? h('div', { className: 'meta' }, 'Phone: ' + o.phone) : null,
            o.paid && payMethod(o) === 'split' ? h('div', { className: 'meta' }, 'Paid split: ' + egp(paidBy(o, 'cash')) + ' cash (till) \u00b7 ' + egp(paidBy(o, 'instapay')) + ' InstaPay') : null,
            serviceAmt(o) > 0 ? h('div', { className: 'meta' }, 'Cafe: order ' + egp(baseTotal(o)) + ' \u00b7 with ' + o.servicePct + '% ' + egp(orderTotal(o)) + ' \u00b7 your share (' + (o.sharePct || SHARE_PCT) + '%) ' + egp(shareTotal(o))) : null,
            o.loyaltyFree ? h('div', { className: 'meta', style: { color: 'var(--basil)' } }, '🎁 ' + freeLabel(o.loyaltyFree) + ' −' + egp(o.loyaltyFree.amount)) : null,
            o.charity ? h('div', { className: 'meta', style: { color: 'var(--basil)' } }, 'Charity pizza · free · value ' + egp(grossTotal(o))) :
            o.discount ? h('div', { className: 'meta', style: { color: 'var(--basil)' } }, discountLabel(o) + ' · −' + egp(o.discount) + ' (items ' + egp(grossTotal(o)) + ')') : null,
            o.channel === 'website' && o.fulfillment ? h('div', { className: 'meta' }, 'Website order · ' + (o.fulfillment === 'delivery' ? 'Delivery to ' + [o.unit, o.compound].filter(Boolean).join(', ') : 'Pickup' + (o.pickupTime ? ' at ' + o.pickupTime : '')) + ' · Customer pays ' + (o.websitePayment === 'instapay' ? 'by InstaPay' : 'cash') + (o.notes ? ' · Note: ' + o.notes : '')) : null,
            h('div', { className: 'o-actions' },
              !o.paid && o.status !== 'void' ? h(M.Button, { onClick: function () { props.openInCounter(o); } }, 'Open in counter') : null,
              !o.paid && o.status !== 'void' ? h(M.Button, { variant: 'primary', onClick: function () { paying[1](o); } }, 'Take payment') : null,
              o.status !== 'void' && !o.paid && !ROLE.cashier ? h(M.Button, { variant: 'danger', icon: 'x', onClick: function () { var n = clone(o); n.status = 'void'; saveOrder(n); toast(orderName(o) + ' voided'); } }, 'Void order') : null,
              // Paid orders: void with a confirmation (the money must be given back). Dough is not put back.
              o.status !== 'void' && o.paid && voidAsk[0] !== o.id && !ROLE.cashier ? h(M.Button, { variant: 'danger', icon: 'x', onClick: function () { voidAsk[1](o.id); } }, 'Void paid order') : null),
            o.status !== 'void' && o.paid && voidAsk[0] === o.id ? h('div', { className: 'void-confirm', role: 'alert' },
              h('span', { className: 'body' }, 'Void ' + orderName(o) + '\u2019s order of ' + egp(orderTotal(o)) + '? ' + (o.charity ? 'It was a charity order.' : 'Give the ' + egp(orderTotal(o)) + ' back to the customer (' + (PAY_LABEL[(o.payment && o.payment.method) || 'cash'] || 'Paid') + ').') + ' It will be removed from sales and reports.'),
              h('div', { className: 'o-actions' },
                h(M.Button, { variant: 'danger', icon: 'x', onClick: function () { var n = clone(o); n.status = 'void'; n.voidedAt = Date.now(); n.refund = { amount: orderTotal(o), method: (o.payment && o.payment.method) || 'cash', cash: paidBy(o, 'cash'), instapay: paidBy(o, 'instapay') }; saveOrder(n); voidAsk[1](null); toast(orderName(o) + ' voided \u00b7 refund ' + egp(orderTotal(o))); } }, 'Yes, void it'),
                h(M.Button, { variant: 'quiet', onClick: function () { voidAsk[1](null); } }, 'Keep it'))) : null,
            o.status === 'void' && o.refund ? h('div', { className: 'meta', style: { color: 'var(--red-ink)' } }, 'Voided after payment \u00b7 refunded ' + egp(o.refund.amount) + ' (' + (PAY_LABEL[o.refund.method] || o.refund.method) + ')') : null) : null);
      }) : h('div', { className: 'empty' }, h('div', { className: 'note', style: { color: 'var(--brand-red)' } }, 'no orders here yet'), h('div', { className: 'meta', style: { color: 'var(--ink-muted)' } }, range[0] === 'today' ? 'Ring one up on the Counter and send it to the kitchen.' : 'Nothing was rung up in ' + MONTHS[ym[0][1]] + '.'))),
      ROLE.cashier ? null : h('div', { className: 'danger-zone' }, confirm[0] ?
        h(React.Fragment, null, h('span', { className: 'body' }, 'Delete all ' + list.length + ' orders, from every month and every screen? This can\'t be undone.'), h(M.Button, { variant: 'danger', onClick: function () { deleteAll(); confirm[1](false); toast('All test orders cleared'); } }, 'Delete all'), h(M.Button, { variant: 'quiet', onClick: function () { confirm[1](false); } }, 'Keep them')) :
        h('button', { className: 'link', onClick: function () { loyal[1](true); } }, '🎁 Free pizzas (loyalty)'),
        h('button', { className: 'link', onClick: function () { moveDay[1](true); } }, 'Move orders to another day…'),
        h('button', { className: 'link', onClick: function () { settle[1](true); } }, 'Mark unpaid orders as paid…'),
        list.length ? h('button', { className: 'link', onClick: function () { confirm[1](true); } }, 'Clear all test orders') : null),
      props.user ? h('div', { className: 'danger-zone' }, h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Signed in as ' + props.user), h('button', { className: 'link', onClick: props.onSignOut }, 'Sign out')) : null,
      moveDay[0] ? h(MoveDaySheet, { onClose: function () { moveDay[1](false); } }) : null,
      loyal[0] ? h(LoyaltySheet, { onClose: function () { loyal[1](false); } }) : null,
      settle[0] ? h(SettleSheet, { onClose: function () { settle[1](false); } }) : null,
      paying[0] ? h(PaySheet, { order: paying[0], orderId: paying[0].id, sourceText: source(paying[0]), sentNote: '', onPaid: function (res, d) { var n = takeDough(applyDiscount(clone(paying[0]), d), 'paid'); n.paid = true; n.paidAt = Date.now(); n.payment = res; if (res.method === 'charity') n.charity = true; if (n.status === 'open') n.status = 'done'; saveOrder(n); }, onClose: function () { paying[1](null); } }) : null);
  }

  /* ------------------------------------------------------------------ move orders to another day */
  // Moves every order placed between two days onto one day. Each order keeps its time of day, items, prices,
  // payment and customer; all its timestamps shift by the same amount. The original date is kept (movedFrom) so it can be undone.
  var TIME_KEYS = ['createdAt', 'firedAt', 'readyAt', 'doneAt', 'paidAt', 'payLaterAt', 'receivedAt'];
  function dayStart(key) { var a = String(key).split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]).getTime(); }
  // Shift all of an order's times by delta, keeping every one of them inside the target day
  // (e.g. paid just after midnight stays on that day, at 23:59). The exact original times are kept in movedOrig for Undo.
  function shiftOrder(o, delta, key) {
    var n = clone(o), end = dayStart(key) + 864e5 - 1, orig = { lines: {} };
    TIME_KEYS.forEach(function (k) { if (typeof n[k] === 'number') { orig[k] = n[k]; n[k] = Math.min(n[k] + delta, end); } });
    (n.lines || []).forEach(function (l) { if (typeof l.firedAt === 'number') { orig.lines[l.key] = l.firedAt; l.firedAt = Math.min(l.firedAt + delta, end); } });
    if (!n.movedOrig) n.movedOrig = orig;
    return n;
  }
  function unshiftOrder(o) {
    var n = clone(o), orig = n.movedOrig || {};
    TIME_KEYS.forEach(function (k) { if (typeof orig[k] === 'number') n[k] = orig[k]; });
    (n.lines || []).forEach(function (l) { if (orig.lines && typeof orig.lines[l.key] === 'number') l.firedAt = orig.lines[l.key]; });
    delete n.movedOrig; delete n.movedFrom; delete n.movedAt;
    return n;
  }
  function deltaToDay(o, key) {
    var c = new Date(o.createdAt), t = new Date(dayStart(key));
    return new Date(t.getFullYear(), t.getMonth(), t.getDate(), c.getHours(), c.getMinutes(), c.getSeconds(), c.getMilliseconds()).getTime() - o.createdAt;
  }
  function dayText(ts) { var d = new Date(ts); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3); }
  function MoveDaySheet(props) {
    var S = useStore(), now = Date.now();
    var from = useState(dayKey(now - 6 * 864e5)), until = useState(dayKey(now)), to = useState(dayKey(now));
    var loaded = useState(null), busy = useState(false), done = useState(null), ver = useState(0);
    useEffect(function () {
      loaded[1](null);
      var s0 = dayStart(from[0]), e0 = dayStart(until[0]) + 864e5;
      var local = Object.keys(Store.orders).map(function (k) { return Store.orders[k]; }).filter(function (o) { return o.createdAt >= s0 && o.createdAt < e0; });
      if (!Store.db) { loaded[1](local); return; }
      Store.db.collection('orders').where('createdAt', '>=', s0).where('createdAt', '<', e0).get().then(function (snap) {
        var m = {}; snap.docs.forEach(function (d) { m[d.id] = fromDb(d.data()); }); local.forEach(function (o) { m[o.id] = o; });
        loaded[1](Object.keys(m).map(function (k) { return m[k]; }));
      }).catch(function () { toast('Couldn’t load the orders. Check the connection.'); loaded[1](local); });
    }, [from[0], until[0], ver[0]]);
    var valid = from[0] && until[0] && to[0] && dayStart(from[0]) <= dayStart(until[0]);
    var all = (loaded[0] || []).slice().sort(function (a, b) { return a.createdAt - b.createdAt; });
    var rows = all.filter(function (o) { return dayKey(o.createdAt) !== to[0]; });
    var undoable = all.filter(function (o) { return o.movedOrig && dayKey(o.createdAt) === to[0]; });
    var sum = rows.filter(function (o) { return o.status !== 'void'; }).reduce(function (a, o) { return a + orderTotal(o); }, 0);
    function apply() {
      busy[1](true);
      Promise.all(rows.map(function (o) { var n = shiftOrder(o, deltaToDay(o, to[0]), to[0]); if (n.movedFrom == null) n.movedFrom = o.createdAt; n.movedAt = Date.now(); return saveOrder(n); }))
        .then(function () { done[1](rows.length + ' orders moved to ' + dayText(dayStart(to[0]))); toast(rows.length + ' orders moved'); busy[1](false); ver[1](ver[0] + 1); });
    }
    function undo() {
      busy[1](true);
      Promise.all(undoable.map(function (o) { return saveOrder(unshiftOrder(o)); }))
        .then(function () { done[1](undoable.length + ' orders put back on their original days'); toast('Move undone'); busy[1](false); ver[1](ver[0] + 1); });
    }
    function dateField(id, label, st) { return h('label', { className: 'ps-col', style: { gap: '4px', flex: '1 1 150px' } }, h('span', { className: 'sticker sec-label' }, label), h('input', { id: id, type: 'date', className: 'field', value: st[0], onChange: function (e) { st[1](e.target.value); done[1](null); } })); }
    return h('div', { className: 'scrim', onClick: function (e) { if (e.target === e.currentTarget && !busy[0]) props.onClose(); } },
      h('div', { className: 'sheet ps-card settle-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Move orders to another day' },
        h('div', { className: 'sheet-head' },
          h('div', { className: 'ps-col', style: { gap: '2px' } }, h('h2', { className: 'title ps-up', style: { margin: 0 } }, 'Move orders to another day'),
            h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Only the day changes. Each order keeps its time, items, prices, payment and customer, and can be moved back with Undo.')),
          h('button', { className: 'close ps-press', onClick: props.onClose, 'aria-label': 'Close' }, h(M.Icon, { name: 'x', large: true }))),
        h('div', { className: 'sheet-sec', style: { flexDirection: 'row', flexWrap: 'wrap', gap: '12px' } },
          dateField('move-from', 'Orders from', from), dateField('move-until', 'Until (including)', until), dateField('move-to', 'Move them to', to)),
        done[0] ? h('div', { className: 'paid-body' }, h('div', { className: 'title' }, done[0])) : null,
        h('div', { className: 'settle-list' }, !valid ? h('div', { className: 'empty meta' }, 'Pick the dates.') : loaded[0] == null ? h('div', { className: 'empty meta' }, 'Loading orders…') :
          !rows.length ? h('div', { className: 'empty meta' }, 'No orders to move in these dates' + (undoable.length ? ' (' + undoable.length + ' already moved to this day).' : '.')) :
          rows.map(function (o) {
            var nt = o.createdAt + deltaToDay(o, to[0]);
            return h('div', { key: o.id, className: 'settle-row' },
              h('span'),
              h('span', { className: 'o-name' }, h('span', { className: 'item o-who' }, orderName(o)), orderName(o) !== o.id ? h('span', { className: 'order-no o-code' }, o.id) : null),
              h('span', { className: 'meta settle-who' }, dayText(o.createdAt) + ' ' + clock(o.createdAt) + '  →  ' + dayText(nt) + ' ' + clock(nt)),
              h('span', { className: 'sticker' }, o.status === 'void' ? 'VOID' : o.paid ? 'PAID' : 'UNPAID'),
              h('span', { className: 'price' }, fmt(orderTotal(o))));
          })),
        h('div', { className: 'sheet-foot' },
          undoable.length ? h(M.Button, { size: 'lg', disabled: busy[0], onClick: undo }, 'Undo: put back ' + undoable.length) : null,
          h(M.Button, { variant: 'primary', size: 'lg', className: 'grow', disabled: !valid || !rows.length || busy[0], onClick: apply, amount: egp(sum) },
            busy[0] ? 'Saving…' : 'Move ' + rows.length + ' orders to ' + (to[0] ? dayText(dayStart(to[0])) : '…')))));
  }

  /* ------------------------------------------------------------------ loyalty list: who has a free pizza waiting */
  function LoyaltySheet(props) {
    var S = useStore(), all = useState(null);
    useEffect(function () {
      var local = Object.keys(Store.orders).map(function (k) { return Store.orders[k]; });
      if (!Store.db) { all[1](local); return; }
      Store.db.collection('orders').get().then(function (snap) {
        var m = {}; snap.docs.forEach(function (d) { m[d.id] = fromDb(d.data()); }); local.forEach(function (o) { m[o.id] = o; });
        all[1](Object.keys(m).map(function (k) { return m[k]; }));
      }).catch(function () { toast('Couldn’t load all orders. Check the connection.'); all[1](local); });
    }, []);
    var by = {}; (all[0] || []).forEach(function (o) { if (phoneOk(o.phone)) (by[o.phone] = by[o.phone] || []).push(o); });
    var people = Object.keys(by).map(function (ph) { var l = loyaltyFrom(by[ph]); l.phone = ph; return l; }).filter(function (l) { return l.counted > 0 || l.redeemed > 0; });
    var due = people.filter(function (l) { return l.available > 0; }).sort(function (a, b) { return b.available - a.available || b.counted - a.counted; });
    var rest = people.filter(function (l) { return !l.available; }).sort(function (a, b) { return b.progress - a.progress || b.counted - a.counted; });
    function row(l) {
      return h('div', { key: l.phone, className: 'settle-row' + (l.available ? ' settle-keep' : '') },
        h('span', null, l.available ? '🎁' : ''),
        h('span', { className: 'o-name' }, h('span', { className: 'item o-who' }, l.name || 'No name'), h('span', { className: 'order-no o-code' }, l.phone)),
        h('span', { className: 'meta settle-who' }, l.counted + ' pizzas bought · ' + l.redeemed + ' free used'),
        h('span', { className: 'sticker' }, l.available ? 'NEXT PIZZA FREE' + (l.available > 1 ? ' ×' + l.available : '') : l.progress + ' / ' + LOYALTY_EVERY),
        h('span'));
    }
    return h('div', { className: 'scrim', onClick: function (e) { if (e.target === e.currentTarget) props.onClose(); } },
      h('div', { className: 'sheet ps-card settle-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Free pizzas' },
        h('div', { className: 'sheet-head' },
          h('div', { className: 'ps-col', style: { gap: '2px' } }, h('h2', { className: 'title ps-up', style: { margin: 0 } }, 'Free pizzas (loyalty)'),
            h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Every 8th pizza is free, also inside the same order. Customers are matched by phone number.')),
          h('button', { className: 'close ps-press', onClick: props.onClose, 'aria-label': 'Close' }, h(M.Icon, { name: 'x', large: true }))),
        h('div', { className: 'settle-list', style: { maxHeight: '60vh' } }, all[0] == null ? h('div', { className: 'empty meta' }, 'Loading customers…') :
          !people.length ? h('div', { className: 'empty meta' }, 'No customers with a phone number yet.') :
          h(React.Fragment, null,
            h('div', { className: 'sheet-sec' }, h('span', { className: 'sticker sec-label' }, due.length ? due.length + ' customer' + (due.length > 1 ? 's have' : ' has') + ' their next pizza free' : 'Nobody is due a free pizza right now')),
            due.map(row),
            rest.length ? h('div', { className: 'sheet-sec' }, h('span', { className: 'sticker sec-label' }, 'On the way')) : null,
            rest.map(row)))));
  }

  /* ------------------------------------------------------------------ mark unpaid orders as paid (settle up) */
  // Lists every unpaid order (all months). Orders for the names in "Keep unpaid" start unticked.
  // Ticked orders are marked paid on their own order date, with the chosen method. Dough is not touched.
  function normName(t) { return String(t || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function keepMatch(customer, keep) {
    var c = normName(customer); if (!c) return false;
    return keep.split(/[,\n]/).map(normName).filter(Boolean).some(function (k) { return k.split(' ').every(function (w) { return c.indexOf(w) >= 0; }); });
  }
  function SettleSheet(props) {
    var S = useStore(), loaded = useState(null), keep = useState('Hisham Abbas'), only = useState(''), keepLast = useState(''), method = useState('cash'), skip = useState({}), busy = useState(false), done = useState(null);
    useEffect(function () {
      var local = Object.keys(Store.orders).map(function (k) { return Store.orders[k]; });
      if (!Store.db) { loaded[1](local.filter(function (o) { return !o.paid; })); return; }
      Store.db.collection('orders').where('paid', '==', false).get().then(function (snap) {
        var all = {}; snap.docs.forEach(function (d) { all[d.id] = fromDb(d.data()); });
        local.forEach(function (o) { if (!o.paid) all[o.id] = o; else delete all[o.id]; });
        loaded[1](Object.keys(all).map(function (k) { return all[k]; }));
      }).catch(function () { toast('Couldn’t load all unpaid orders. Check the connection.'); props.onClose(); });
    }, []);
    // "Only this customer": a name or a phone number. Only their orders are listed; nobody else's are touched.
    var onlyQ = only[0].trim(), onlyPhone = digitsOnly(onlyQ).length >= 7 ? phoneKey(digitsOnly(onlyQ)) : '';
    function forOnly(o) { if (!onlyQ) return true; if (onlyPhone) { var k = phoneKey(o.phone); return !!k && (k === onlyPhone || k.indexOf(digitsOnly(onlyQ)) >= 0); } return keepMatch(o.customer, onlyQ); }
    var rows = (loaded[0] || []).filter(function (o) { return o.status !== 'void' && !o.paid && forOnly(o); }).sort(function (a, b) { return a.createdAt - b.createdAt; });
    // "Keep the newest N unpaid": the latest N orders in the list start unticked.
    var nKeep = Math.min(rows.length, Number(digitsOnly(keepLast[0])) || 0), newest = {}; rows.slice(rows.length - nKeep).forEach(function (o) { newest[o.id] = true; });
    function ticked(o) { return skip[0][o.id] != null ? !skip[0][o.id] : !newest[o.id] && (onlyQ ? true : !keepMatch(o.customer, keep[0])); }
    var chosen = rows.filter(ticked), sum = chosen.reduce(function (a, o) { return a + orderTotal(o); }, 0);
    function apply() {
      busy[1](true);
      Promise.all(chosen.map(function (o) {
        var n = clone(o), t = orderTotal(o);
        n.paid = true; n.paidAt = o.createdAt; n.payment = { method: method[0], tendered: t, change: 0, settled: true }; n.settledAt = Date.now();
        if (n.status === 'open') n.status = 'done';
        return saveOrder(n);
      })).then(function () { done[1](chosen.length); toast(chosen.length + ' orders marked paid'); });
    }
    function d8(ts) { var d = new Date(ts); return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3); }
    return h('div', { className: 'scrim', onClick: function (e) { if (e.target === e.currentTarget && !busy[0]) props.onClose(); } },
      h('div', { className: 'sheet ps-card settle-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Mark unpaid orders as paid' },
        h('div', { className: 'sheet-head' },
          h('div', { className: 'ps-col', style: { gap: '2px' } }, h('h2', { className: 'title ps-up', style: { margin: 0 } }, 'Mark unpaid orders as paid'),
            h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Each ticked order is marked paid on its own order date. Dough stock is not changed.')),
          h('button', { className: 'close ps-press', onClick: props.onClose, 'aria-label': 'Close' }, h(M.Icon, { name: 'x', large: true }))),
        done[0] != null ? h('div', { className: 'paid-body' }, h('div', { className: 'title' }, done[0] + ' orders marked paid'),
            h('div', { className: 'body', style: { color: 'var(--ink-muted)' } }, (rows.length - done[0]) + ' left unpaid.')) :
        h(React.Fragment, null,
          h('div', { className: 'sheet-sec' },
            h('label', { className: 'sticker sec-label', htmlFor: 'settle-only' }, 'Only this customer (name or phone, optional)'),
            h('input', { id: 'settle-only', className: 'field', value: only[0], placeholder: 'e.g. Hamza Azzam or 01556552227', onChange: function (e) { only[1](e.target.value); skip[1]({}); } }),
            h('label', { className: 'sticker sec-label', htmlFor: 'settle-last' }, 'Keep the newest orders unpaid (how many)'),
            h('input', { id: 'settle-last', className: 'field', inputMode: 'numeric', value: keepLast[0], placeholder: '0', onChange: function (e) { keepLast[1](digitsOnly(e.target.value).slice(0, 3)); skip[1]({}); } }),
            onlyQ ? null : h('label', { className: 'sticker sec-label', htmlFor: 'settle-keep' }, 'Keep unpaid (customer names, separated by commas)'),
            onlyQ ? null : h('input', { id: 'settle-keep', className: 'field', value: keep[0], onChange: function (e) { keep[1](e.target.value); skip[1]({}); } }),
            h('span', { className: 'sticker sec-label' }, 'Record as'),
            h('div', { className: 'ps-sizes', role: 'radiogroup', 'aria-label': 'Record as' }, [['cash', 'Cash'], ['instapay', 'InstaPay']].map(function (m) {
              return h('button', { key: m[0], role: 'radio', 'aria-checked': method[0] === m[0] ? 'true' : 'false', className: 'ps-size ps-press', onClick: function () { method[1](m[0]); } }, h('span', { className: 'price' }, m[1]));
            }))),
          h('div', { className: 'settle-list' }, loaded[0] == null ? h('div', { className: 'empty meta' }, 'Loading unpaid orders…') :
            !rows.length ? h('div', { className: 'empty meta' }, 'There are no unpaid orders.') :
            rows.map(function (o) {
              var on = ticked(o);
              return h('label', { key: o.id, className: 'settle-row' + (on ? '' : ' settle-keep') },
                h('input', { type: 'checkbox', checked: on, onChange: function () { var x = Object.assign({}, skip[0]); x[o.id] = on; skip[1](x); } }),
                h('span', { className: 'o-name' }, h('span', { className: 'item o-who' }, orderName(o)), orderName(o) !== o.id ? h('span', { className: 'order-no o-code' }, o.id) : null),
                h('span', { className: 'meta settle-who' }, d8(o.createdAt) + ' · ' + chanLabel(o.channel)),
                h('span', { className: 'sticker' }, on ? 'MARK PAID' : 'KEEP UNPAID'),
                h('span', { className: 'price' }, fmt(orderTotal(o))));
            })),
          h('div', { className: 'sheet-foot' },
            h(M.Button, { variant: 'primary', size: 'lg', block: true, disabled: !chosen.length || busy[0], onClick: apply, amount: egp(sum) },
              busy[0] ? 'Saving…' : 'Mark ' + chosen.length + ' paid · ' + (rows.length - chosen.length) + ' stay unpaid')))));
  }

  /* ------------------------------------------------------------------ app shell */
  var VIEWS = [['counter', 'Counter'], ['kitchen', 'Kitchen'], ['orders', 'Orders'], ['cafe', 'Cafe']];
  function viewsFor() { return VIEWS; }
  function App(props) {
    var S = useStore();
    // Unpaid orders (POS or website) of a customer with a special price get it automatically.
    useEffect(function () {
      if (!Store.db || !S.custPrices || !(S.custPrices.list || []).length) return;
      Object.keys(S.orders || {}).forEach(function (id) {
        var o = S.orders[id]; if (!o || o.paid || o.status === 'void' || !o.phone) return;
        var nl = repriceLines(o.lines, o.phone), lines = nl || o.lines || [];
        // The special price is the customer's final price: it replaces a website promo code or discount on the order
        // (e.g. LOYAL20 saved as a fixed 52 off 260 would otherwise make it 200 − 52 = 148).
        var promo = lines.some(function (l) { return l.special != null && l.state !== 'void'; }) && (o.promoCode || (Number(o.discount) || 0) > 0 || Number(o.discountPct) > 0);
        if (!nl && !promo) return;
        var n = clone(o); n.lines = lines;
        if (promo) { n.promoReplaced = o.promoCode || ('EGP ' + (Number(o.discount) || 0)); n.promoCode = ''; n.discount = 0; n.discountPct = 0; }
        if (n.total != null) n.total = orderTotal(n); saveOrder(n);
      });
    }, [S.orders, S.custPrices]);
    // No #hash in the URL (e.g. opened from the home-screen icon): reopen the screen this device used last.
    var view = useState(function () { var v = (location.hash || '').slice(1) || lsGet('mg-pos-view', ''); return viewsFor().some(function (x) { return x[0] === v; }) ? v : 'counter'; });
    useEffect(function () { lsSet('mg-pos-view', view[0]); }, [view[0]]);
    // Keep the screen awake on the Kitchen view. Quietly does nothing where Wake Lock isn't supported.
    useEffect(function () {
      if (view[0] !== 'kitchen' || !navigator.wakeLock) return;
      var lock = null, stopped = false;
      function ask() {
        if (stopped || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
        try { navigator.wakeLock.request('screen').then(function (l) { if (stopped) l.release().catch(function () {}); else lock = l; }).catch(function () {}); } catch (e) {}
      }
      ask(); document.addEventListener('visibilitychange', ask);
      return function () { stopped = true; document.removeEventListener('visibilitychange', ask); if (lock) lock.release().catch(function () {}); };
    }, [view[0]]);
    var draft = useState(function () { return lsGet('mg-pos-draft', null) || emptyDraft(); });
    var now = useState(Date.now());
    useEffect(function () { lsSet('mg-pos-draft', draft[0]); }, [draft[0]]);
    useEffect(function () { var id = setInterval(function () { now[1](Date.now()); }, 30000); var f = function () { var v = location.hash.slice(1); if (viewsFor().some(function (x) { return x[0] === v; })) view[1](v); }; window.addEventListener('hashchange', f); return function () { clearInterval(id); window.removeEventListener('hashchange', f); }; }, []);
    function go(v) { view[1](v); try { history.replaceState(null, '', '#' + v); } catch (e) {} window.scrollTo(0, 0); }
    var firing = Object.keys(S.orders).filter(function (k) { return S.orders[k].status === 'kitchen'; }).length;
    var ready = Object.keys(S.orders).filter(function (k) { return S.orders[k].status === 'ready'; }).length;
    function openInCounter(o) { draft[1]({ id: o.id, channel: o.channel, customer: o.customer || '', phone: o.phone || '', compound: o.compound || '', unit: o.unit || '', discount: o.discount || 0, discountPct: o.discountPct, promoCode: o.promoCode || '', lines: clone(o.lines || []) }); go('counter'); }
    var tillOpen = useState(false), till = S.till;
    var mode = S.mode === 'live' ? ['Live · synced', 'ready'] : S.mode === 'offline' ? ['Offline · will sync', 'held'] : S.mode === 'local' ? ['This device only', 'held'] : ['Connecting…', 'neutral'];
    return h('div', { className: 'app', 'data-theme': view[0] === 'kitchen' ? 'dark' : 'light' },
      h('header', { className: 'bar' },
        h('div', { className: 'bar-in' },
          h('img', { className: 'logo', src: LOGO, alt: 'Margreeta' }),
          h('nav', { className: 'views', 'aria-label': 'Screens' }, viewsFor().map(function (v) {
            var n = v[0] === 'kitchen' ? firing + ready : 0;
            return h('button', { key: v[0], className: 'view-btn ps-press', 'aria-current': view[0] === v[0] ? 'page' : undefined, onClick: function () { go(v[0]); } }, v[1], n ? h('span', { className: 'count' }, n) : null);
          })),
          h('div', { className: 'bar-right' },
            till ? h('button', { className: 'view-btn ps-press till-btn' + (till.open ? ' is-open' : ' is-closed'), onClick: function () { tillOpen[1](true); }, 'aria-label': till.open ? 'Till open, tap to see or close it' : 'Till closed, tap to open it' }, till.open ? 'Till open' : 'Open till', !till.open && keptCash(till) && keptCash(till).amount ? h('span', { className: 'till-inside' }, ' \u00b7 ' + egp(keptCash(till).amount) + ' inside') : null) : null,
            h(M.StatusBadge, { status: mode[1] }, mode[0]), h('span', { className: 'time-chip price' }, clock(now[0]))))),
      h('main', { className: 'main' },
        view[0] === 'counter' ? h(Counter, { draft: draft[0], setDraft: draft[1] }) : view[0] === 'kitchen' ? h(Kitchen) : view[0] === 'cafe' ? h(CafeView) : h(Orders, { openInCounter: openInCounter, user: props.user, onSignOut: props.onSignOut })),
      tillOpen[0] ? h(TillSheet, { onClose: function () { tillOpen[1](false); } }) : null,
      h(WebOrderAlert, { onOpen: function () { go('kitchen'); } }),
      h(DoughAlarm),
      h(UpdateBanner),
      h(Toast));
  }

  /* ------------------------------------------------------------------ cash drawer: open / close the till (shift) */
  // One shared drawer for all devices. menu/till-current holds the open shift: opening cash, who opened it, and
  // cash in / cash out moves. Closing counts the cash, compares it with what should be there, saves the report as
  // menu/till-<id> and adds a line to menu/till-log-YYYY-MM (owner's history), then sends a short summary to Telegram.
  var NOTES = [200, 100, 50, 20, 10, 5]; // coins and 1-pound notes go in "Coins / other"
  // Cash that stays in the drawer while the till is closed. Saved at closing (carry); if a close was done before that
  // existed, it falls back to the last closing count, so the amount in the drawer is never lost.
  function keptCash(till) {
    if (!till || till.open) return null;
    if (till.carry && till.carry.amount != null) return { amount: Number(till.carry.amount) || 0, count: till.carry.count || null, id: till.last && till.last.id };
    var l = till.last; if (l && l.counted != null) return { amount: Math.max(0, (Number(l.counted) || 0) - (Number(l.taken) || 0)), count: null, id: l.taken ? null : l.id };
    return null;
  }
  function countTotal(c) { return NOTES.reduce(function (a, n) { return a + n * (Number(c && c[n]) || 0); }, 0) + (Number(c && c.other) || 0); }
  function nOrders(n) { return n + (n === 1 ? ' order' : ' orders'); }
  function payTime(o) { return o.payment && o.payment.settled ? (o.settledAt || o.paidAt) : o.paidAt; }
  function tillReport(t, end) {
    var from = t.openedAt, to = end || Date.now(), all = Object.keys(Store.orders).map(function (k) { return Store.orders[k]; });
    function inShift(ts) { return ts && ts >= from && ts <= to; }
    var paid = all.filter(function (o) { return o.paid && inShift(payTime(o)); });
    function sum(l, f) { return l.reduce(function (a, o) { return a + (f ? f(o) : orderTotal(o)); }, 0); }
    function by(m) { return paid.filter(function (o) { return !o.charity && paidBy(o, m) > 0; }); }
    var cash = by('cash'), insta = by('instapay'), card = by('card'), charity = paid.filter(function (o) { return o.charity; });
    var refunds = all.filter(function (o) { return o.status === 'void' && o.refund && inShift(o.voidedAt); });
    var cashRefunds = refunds.filter(function (o) { return refundBy(o, 'cash') > 0; });
    var moves = t.moves || [], cashIn = sum(moves.filter(function (m) { return m.type === 'in'; }), function (m) { return Number(m.amount) || 0; }),
      cashOut = sum(moves.filter(function (m) { return m.type === 'out'; }), function (m) { return Number(m.amount) || 0; });
    var delivered = paid.filter(function (o) { return !o.charity && o.status !== 'void' && feeIn(o) > 0; });
    var driverFees = sum(delivered, feeIn), driverPaid = sum(moves.filter(function (m) { return m.type === 'out' && m.driver; }), function (m) { return Number(m.amount) || 0; });
    var made = all.filter(function (o) { return inShift(o.createdAt); });
    var later = made.filter(function (o) { return live(o) && !o.paid && !o.charity; });
    var voided = made.filter(function (o) { return o.status === 'void'; });
    var opening = Number(t.opening) || 0, cashSales = sum(cash, function (o) { return paidBy(o, 'cash'); }), refundCash = sum(cashRefunds, function (o) { return refundBy(o, 'cash'); });
    var instaSales = sum(insta, function (o) { return paidBy(o, 'instapay'); }), cardSales = sum(card, function (o) { return paidBy(o, 'card'); });
    return { from: from, to: to, opening: opening, cashSales: cashSales, cashOrders: cash.length, instaSales: instaSales, instaOrders: insta.length,
      cardSales: cardSales, cardOrders: card.length, charityOrders: charity.length, refundCash: refundCash, refunds: cashRefunds.length,
      cashIn: cashIn, cashOut: cashOut, expected: opening + cashSales - refundCash + cashIn - cashOut,
      sales: cashSales + instaSales + cardSales, orders: paid.length - charity.length,
      discounts: sum(paid, function (o) { return o.charity ? 0 : (Number(o.discount) || 0) + loyaltyAmt(o); }),
      service: sum(paid, function (o) { return serviceAmt(o); }),
      laterOrders: later.length, laterAmount: sum(later), voided: voided.length,
      driverFees: driverFees, deliveries: delivered.length, driverPaid: driverPaid, driverDue: Math.max(0, driverFees - driverPaid) };
  }
  function tillDoc(id) { return Store.db ? Store.db.doc('menu/' + id) : null; }
  function tillSave(t) {
    Store.till = t; emit();
    var d = tillDoc('till-current'); if (d) return d.set(t).catch(function () { toast('Couldn\u2019t save the till. Check the connection.'); }); lsSet('mg-pos-till', t); return Promise.resolve();
  }
  function diffText(d) { return d === 0 ? 'Exact' : d > 0 ? 'Over ' + egp(d) : 'Short ' + egp(-d); }
  function diffColor(d) { return d === 0 ? 'var(--basil)' : d > 0 ? 'var(--ink)' : 'var(--red-ink)'; }

  // The cash drawer, drawn: one compartment per note. Type how many notes are in each; the drawer adds it up.
  var NOTE_COLOR = { 200: ['#7d7a3a', '#c9c47a'], 100: ['#2f6f9e', '#8fc0e3'], 50: ['#9a4f2c', '#e0a27f'], 20: ['#2f7d4c', '#8fd1a5'], 10: ['#b23c5a', '#f0a0b4'], 5: ['#22818c', '#8fd3da'] };
  function Banknote(props) {
    var c = NOTE_COLOR[props.n];
    return h('div', { className: 'bnote', style: { background: 'linear-gradient(135deg,' + c[1] + ' 0%,' + c[0] + ' 100%)', transform: props.tilt ? 'rotate(' + props.tilt + 'deg) translateY(' + (props.lift || 0) + 'px)' : null, animationDelay: props.delay ? props.delay + 'ms' : null } },
      h('span', { className: 'bnote-n' }, props.n), h('span', { className: 'bnote-seal' }), h('span', { className: 'bnote-n bnote-n2' }, props.n));
  }
  function CashCount(props) {
    var c = props.value || {};
    function set(k, v) { var n = Object.assign({}, c); n[k] = digitsOnly(v).slice(0, k === 'other' ? 5 : 4); props.onChange(n); }
    return h('div', { className: 'cash-count' },
      h('div', { className: 'drawer' },
        NOTES.map(function (n) {
          var q = Number(c[n]) || 0, shown = Math.min(q, 5), stack = [];
          for (var i = 0; i < shown; i++) stack.push(h(Banknote, { key: i + '-' + q, n: n, tilt: (i % 2 ? 2.5 : -2) * (i ? 1 : 0.4), lift: -i * 3, delay: i * 40 }));
          return h('div', { key: n, className: 'bin' + (q ? ' has' : '') },
            h('div', { className: 'bin-tray' }, q ? stack : h('div', { className: 'bnote bnote-empty' }, h('span', { className: 'bnote-n' }, n)),
              q ? h('span', { className: 'bin-badge price' }, '\u00d7' + q) : null),
            h('div', { className: 'bin-ctrl' },
              h('button', { type: 'button', className: 'ps-key ps-press mini', 'aria-label': 'One less ' + n, onClick: function () { set(n, Math.max(0, q - 1)); } }, '\u2212'),
              h('input', { className: 'field cash-qty', inputMode: 'numeric', 'aria-label': 'Number of ' + n + ' EGP', value: c[n] || '', placeholder: '0', onFocus: function (e) { e.target.select(); }, onChange: function (e) { set(n, e.target.value); } }),
              h('button', { type: 'button', className: 'ps-key ps-press mini', 'aria-label': 'One more ' + n, onClick: function () { set(n, q + 1); } }, '+')),
            h('div', { className: 'bin-sub price' }, q ? egp(q * n) : n + ' EGP notes'));
        })),
      h('div', { className: 'cash-row' }, h('span', { className: 'body' }, 'Coins / other cash'),
        h('input', { className: 'field cash-qty cash-other', inputMode: 'numeric', 'aria-label': 'Coins or other cash in EGP', value: c.other || '', placeholder: 'EGP 0', onFocus: function (e) { e.target.select(); }, onChange: function (e) { set('other', e.target.value); } })),
      h('div', { className: 'cash-total' }, h('span', { className: 'sticker' }, props.label || 'COUNTED'), h('span', { key: countTotal(c), className: 'amount cash-total-n' }, egp(countTotal(c)))));
  }

  function ReportRows(props) {
    var r = props.r, rows = [
      ['Opening cash', egp(r.opening)],
      ['Cash sales', '+ ' + egp(r.cashSales), nOrders(r.cashOrders)],
      r.refundCash ? ['Cash refunds (voids)', '\u2212 ' + egp(r.refundCash), nOrders(r.refunds)] : null,
      r.cashIn ? ['Cash in', '+ ' + egp(r.cashIn)] : null,
      r.cashOut ? ['Cash out', '\u2212 ' + egp(r.cashOut)] : null];
    return h('div', { className: 'till-rows' },
      rows.filter(Boolean).map(function (x) { return h('div', { key: x[0], className: 'ps-totals-row body' }, h('span', null, x[0], x[2] ? h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, ' \u00b7 ' + x[2]) : null), h('span', { className: 'price' }, x[1])); }),
      h('div', { className: 'ps-totals-row till-expected' }, h('span', { className: 'sticker' }, 'EXPECTED IN DRAWER'), h('span', { className: 'amount' }, egp(r.expected))));
  }
  function ShiftSummary(props) {
    var r = props.r;
    return h('div', { className: 'till-rows till-small' },
      [['Total sales', egp(r.sales), r.orders + (r.orders === 1 ? ' paid order' : ' paid orders')], ['InstaPay', egp(r.instaSales), nOrders(r.instaOrders)], r.cardSales ? ['Card', egp(r.cardSales), nOrders(r.cardOrders)] : null,
        r.deliveries ? ['Delivery fees \u00b7 for the driver', egp(r.driverFees), nOrders(r.deliveries).replace('order', 'delivery').replace('deliverys', 'deliveries') + (r.driverPaid ? ' \u00b7 paid ' + egp(r.driverPaid) : '')] : null,
        ['Discounts given', egp(r.discounts)], r.service ? ['Cafe service', egp(r.service)] : null, r.charityOrders ? ['Charity', nOrders(r.charityOrders)] : null,
        ['Not paid yet (made this shift)', egp(r.laterAmount), nOrders(r.laterOrders)], r.voided ? ['Voided / declined', nOrders(r.voided)] : null]
        .filter(Boolean).map(function (x) { return h('div', { key: x[0], className: 'ps-totals-row body' }, h('span', null, x[0], x[2] ? h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, ' \u00b7 ' + x[2]) : null), h('span', null, x[1])); }));
  }

  function TillSheet(props) {
    var S = useStore(), t = S.till && S.till.open ? S.till : null;
    // Cash kept in the till at the last close is filled in as the next opening cash (it stays in the drawer).
    var carry = !t ? keptCash(S.till) : null; if (carry && !carry.amount) carry = null;
    // What's typed is kept on this device until the till is opened or closed, so closing this screen, a reload or a
    // screen lock never loses a count. It's tied to this shift (or to "till closed"), and kept for 18 hours.
    var draftKey = t ? t.id : 'closed', draft0 = lsGet('mg-pos-till-draft', null);
    if (!draft0 || draft0.key !== draftKey || Date.now() - (draft0.at || 0) > 18 * 3600e3) draft0 = null;
    var step = useState(draft0 && draft0.step === 'count' && t ? 'count' : t ? 'open' : 'start'), count = useState(function () { return draft0 && draft0.count && Object.keys(draft0.count).length ? Object.assign({}, draft0.count) : carry ? Object.assign({}, carry.count || { other: String(carry.amount) }) : {}; }), touched = useState(!!draft0), found = useState(null), taken = useState(draft0 && draft0.taken || ''), note = useState(draft0 && draft0.note || ''), move = useState(null), amt = useState(''), why = useState(''), done = useState(null), busy = useState(false);
    function close() { props.onClose(); }
    useEffect(function () {
      if (done[0]) return;
      var keep = (t ? step[0] === 'count' : touched[0]) && (Object.keys(count[0]).some(function (k) { return count[0][k]; }) || taken[0] || note[0]);
      if (keep) lsSet('mg-pos-till-draft', { key: draftKey, step: step[0], count: count[0], taken: taken[0], note: note[0], at: Date.now() });
    }, [count[0], taken[0], note[0], step[0]]);
    function clearDraft() { try { localStorage.removeItem('mg-pos-till-draft'); } catch (e) {} }
    useEffect(function () {
      if (t || touched[0] || !Store.db) return;
      if (carry && !carry.count && carry.id) {
        Store.db.doc('menu/till-' + carry.id).get().then(function (d) { var c = d.exists && d.data().count; if (c && countTotal(c) === carry.amount && !touched[0]) count[1](Object.assign({}, c)); }).catch(function () {});
      } else if (!carry) {
        // No close saved on till-current: look up the latest close in this month's or last month's till log.
        var now = new Date(), ym = dayKey(Date.now()).slice(0, 7), prev = dayKey(new Date(now.getFullYear(), now.getMonth(), 0).getTime()).slice(0, 7);
        Promise.all([ym, prev].map(function (k) { return Store.db.doc('menu/till-log-' + k).get().then(function (d) { return d.exists ? (d.data().e || []) : []; }).catch(function () { return []; }); })).then(function (lists) {
          var all = lists[0].concat(lists[1]).sort(function (a, b) { return (b.closedAt || 0) - (a.closedAt || 0); }), l = all[0];
          if (!l || touched[0]) return; var amt = l.kept != null ? l.kept : Math.max(0, (Number(l.counted) || 0) - (Number(l.taken) || 0));
          if (amt) { found[1]({ amount: amt, closedAt: l.closedAt }); count[1]({ other: String(amt) }); }
        });
      }
    }, []);
    function openTill() {
      var opening = countTotal(count[0]), now = Date.now();
      if (opening <= 0) { toast('Count the change in the drawer first. The till always has cash inside.'); return; }
      tillSave({ open: true, id: 'T' + dayKey(now).replace(/-/g, '') + '-' + uid(4), openedAt: now, openedBy: Store.who || 'Owner', opening: opening, openCount: count[0], moves: [] });
      clearDraft(); toast('Till opened with ' + egp(opening)); close();
    }
    function addMove() {
      var a = Number(amt[0]) || 0; if (!a) return;
      var m = { t: Date.now(), type: move[0], amount: a, why: why[0].trim().slice(0, 120), by: Store.who || 'Owner' };
      var d = tillDoc('till-current');
      if (d) d.update({ moves: firebase.firestore.FieldValue.arrayUnion(m) }).catch(function () { toast('Couldn\u2019t save. Check the connection.'); });
      else tillSave(Object.assign({}, t, { moves: (t.moves || []).concat([m]) }));
      toast((move[0] === 'in' ? 'Cash in ' : 'Cash out ') + egp(a)); move[1](null); amt[1](''); why[1]('');
    }
    function payDriver(a) {
      var m = { t: Date.now(), type: 'out', amount: a, why: 'Delivery fees (driver)', driver: true, by: Store.who || 'Owner' };
      var d = tillDoc('till-current');
      if (d) d.update({ moves: firebase.firestore.FieldValue.arrayUnion(m) }).catch(function () { toast('Couldn\u2019t save. Check the connection.'); });
      else tillSave(Object.assign({}, t, { moves: (t.moves || []).concat([m]) }));
      toast('Driver paid ' + egp(a) + ' from the drawer');
    }
    function closeTill() {
      if (busy[0]) return; busy[1](true);
      var end = Date.now(), r = tillReport(t, end), counted = countTotal(count[0]), diff = counted - r.expected, out = Math.min(counted, Number(taken[0]) || 0), kept = counted - out;
      if (counted <= 0) { busy[1](false); toast('Count the cash in the drawer first. The till is never closed with EGP 0.'); return; }
      if (kept <= 0) { busy[1](false); toast('Leave change in the till. You can\u2019t take out everything.'); return; }
      var rep = Object.assign({}, r, { id: t.id, openedBy: t.openedBy, closedBy: Store.who || 'Owner', openedAt: t.openedAt, closedAt: end, counted: counted, diff: diff, note: note[0].trim().slice(0, 300), count: count[0], moves: t.moves || [], taken: out, kept: kept });
      var ym = dayKey(end).slice(0, 7), line = { id: t.id, openedAt: t.openedAt, closedAt: end, openedBy: t.openedBy, closedBy: rep.closedBy, opening: r.opening, expected: r.expected, counted: counted, diff: diff, sales: r.sales, cashSales: r.cashSales, instaSales: r.instaSales, note: rep.note, taken: out, kept: kept };
      var db = Store.db;
      var p = db ? Promise.all([db.doc('menu/till-' + t.id).set(rep), db.doc('menu/till-log-' + ym).set({ e: firebase.firestore.FieldValue.arrayUnion(line) }, { merge: true }), db.doc('menu/till-current').set({ open: false, last: line, carry: { amount: kept, count: out ? null : count[0] } })])
        : Promise.resolve(lsSet('mg-pos-till', { open: false, last: line, carry: { amount: kept, count: out ? null : count[0] } }));
      clearDraft();
      Store.till = { open: false, last: line, carry: { amount: kept, count: out ? null : count[0] } }; emit();
      tgSend('\ud83d\udcb5 Till closed by ' + rep.closedBy + ' (' + clock(t.openedAt) + '\u2013' + clock(end) + ')\nExpected EGP ' + r.expected + ' \u00b7 Counted EGP ' + counted + ' \u00b7 ' + diffText(diff).replace('EGP ', 'EGP ') +
        '\nCash EGP ' + r.cashSales + ' \u00b7 InstaPay EGP ' + r.instaSales + ' \u00b7 Total sales EGP ' + r.sales + (r.cashOut ? '\nCash out EGP ' + r.cashOut : '') + (r.deliveries ? '\nDelivery fees EGP ' + r.driverFees + ' (' + r.deliveries + ') \u00b7 driver paid EGP ' + r.driverPaid : '') + (out ? '\nTaken out EGP ' + out : '') + '\nKept in the till for next shift EGP ' + kept + (rep.note ? '\nNote: ' + rep.note : ''));
      p.catch(function () { toast('Saved on this device; it will sync when online.'); });
      done[1](rep); busy[1](false);
    }
    var r = t ? tillReport(t) : null, counted = countTotal(count[0]);
    var head = function (title, sub) {
      return h('div', { className: 'sheet-head' },
        h('div', { className: 'ps-col', style: { gap: '2px' } }, h('h2', { className: 'title ps-up', style: { margin: 0 } }, title), sub ? h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, sub) : null),
        h('button', { className: 'close ps-press', onClick: close, 'aria-label': 'Close' }, h(M.Icon, { name: 'x', large: true })));
    };
    var body;
    if (done[0]) {
      var d = done[0];
      body = h(React.Fragment, null, head('Till closed', clock(d.openedAt) + ' \u2013 ' + clock(d.closedAt) + ' \u00b7 opened by ' + d.openedBy + ' \u00b7 closed by ' + d.closedBy),
        h('div', { className: 'sheet-sec' }, h(ReportRows, { r: d }),
          h('div', { className: 'ps-totals-row' }, h('span', { className: 'sticker' }, 'COUNTED'), h('span', { className: 'amount' }, egp(d.counted))),
          h('div', { className: 'till-diff', style: { color: diffColor(d.diff), borderColor: diffColor(d.diff) } }, diffText(d.diff)),
          d.taken ? h('div', { className: 'ps-totals-row body' }, h('span', null, 'Taken out of the till'), h('span', { className: 'price' }, '\u2212 ' + egp(d.taken))) : null,
          h('div', { className: 'ps-totals-row till-expected' }, h('span', { className: 'sticker' }, 'KEPT IN THE TILL \u00b7 NEXT OPENING'), h('span', { className: 'amount' }, egp(d.kept)))),
        h('div', { className: 'sheet-sec' }, h('span', { className: 'sticker sec-label' }, 'Shift summary'), h(ShiftSummary, { r: d })),
        h('div', { className: 'sheet-foot' }, h(M.Button, { variant: 'primary', size: 'lg', block: true, onClick: close }, 'Done')));
    } else if (!t) {
      var last = S.till && S.till.last;
      body = h(React.Fragment, null, head('Open the till', 'Count the cash in the drawer before the first order.'),
        last ? h('div', { className: 'sheet-sec' }, h('span', { className: 'meta' }, 'Last closed ' + dayText(last.closedAt) + ' ' + clock(last.closedAt) + ' by ' + last.closedBy + ' with ' + egp(last.counted) + ' \u00b7 ', h('span', { style: { color: diffColor(last.diff) } }, diffText(last.diff)))) : null,
        !carry && found[0] ? h('div', { className: 'sheet-sec carry-note' }, h('span', { className: 'body' }, '\u2713 ' + egp(found[0].amount) + ' was in the till at the last close (' + dayText(found[0].closedAt) + ' ' + clock(found[0].closedAt) + '). It\u2019s filled in below.')) : null,
        carry ? h('div', { className: 'sheet-sec carry-note' }, h('span', { className: 'body' }, '\u2713 ' + egp(carry.amount) + ' was kept in the till at the last close. It\u2019s filled in below \u2014 change it only if the drawer is different.')) : null,
        h('div', { className: 'sheet-sec' }, h('span', { className: 'sticker sec-label' }, 'Opening cash'), h(CashCount, { value: count[0], onChange: function (c) { touched[1](true); count[1](c); }, label: 'OPENING CASH' })),
        h('div', { className: 'sheet-foot' }, h(M.Button, { variant: 'primary', size: 'lg', block: true, amount: egp(counted), disabled: counted <= 0, onClick: openTill }, 'Open till')),
        counted <= 0 ? h('span', { className: 'meta', style: { color: 'var(--red-ink)', padding: '0 var(--space-5) var(--space-4)', display: 'block' } }, 'Count the change in the drawer. The till can\u2019t open with EGP 0.') : null);
    } else if (step[0] === 'count') {
      var diff = counted - r.expected, any = Object.keys(count[0]).some(function (k) { return Number(count[0][k]); });
      body = h(React.Fragment, null, head('Close the till', 'Count all the cash in the drawer.'),
        h('div', { className: 'sheet-sec' }, h(CashCount, { value: count[0], onChange: count[1] })),
        r.driverDue ? h('div', { className: 'sheet-sec' }, h('div', { className: 'ps-totals-row body', style: { color: 'var(--red-ink)' } }, h('span', null, 'Driver not paid yet (delivery fees)'), h('span', { className: 'price' }, egp(r.driverDue))), h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Go Back and tap \u201cPay driver\u201d first if the driver takes it from this drawer.')) : null,
        h('div', { className: 'sheet-sec' }, h(ReportRows, { r: r }),
          any ? h('div', { className: 'till-diff', style: { color: diffColor(diff), borderColor: diffColor(diff) } }, diffText(diff)) : null,
          any && diff !== 0 ? h('input', { className: 'field', placeholder: 'Why is it different? (optional)', value: note[0], onChange: function (e) { note[1](e.target.value); }, 'aria-label': 'Reason for difference' }) : null),
        any ? h('div', { className: 'sheet-sec' },
          h('span', { className: 'sticker sec-label' }, 'Keep in the till for the next shift'),
          h('input', { className: 'field', inputMode: 'numeric', placeholder: 'Taking cash out now? Amount (EGP), or leave empty', value: taken[0], onChange: function (e) { taken[1](digitsOnly(e.target.value).slice(0, 6)); }, 'aria-label': 'Cash taken out at closing' }),
          h('div', { className: 'ps-totals-row till-expected' }, h('span', { className: 'sticker' }, 'STAYS IN THE TILL'), h('span', { className: 'amount' }, egp(Math.max(0, counted - (Number(taken[0]) || 0))))),
          counted - (Number(taken[0]) || 0) <= 0 ? h('span', { className: 'meta', style: { color: 'var(--red-ink)' } }, 'Leave change in the till \u2014 it can\u2019t be closed with EGP 0.') : null,
          h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'This amount is saved and filled in as the opening cash next time.')) : null,
        h('div', { className: 'sheet-foot' },
          h(M.Button, { variant: 'secondary', size: 'lg', onClick: function () { step[1]('open'); } }, 'Back'),
          h(M.Button, { variant: 'primary', size: 'lg', amount: egp(counted), disabled: busy[0] || counted <= 0 || counted - (Number(taken[0]) || 0) <= 0, onClick: closeTill }, 'Close till')));
    } else {
      body = h(React.Fragment, null, head('Till open', 'Since ' + clock(t.openedAt) + (isToday(t.openedAt) ? '' : ' ' + dayText(t.openedAt)) + ' \u00b7 opened by ' + t.openedBy),
        h('div', { className: 'sheet-sec' }, h(ReportRows, { r: r })),
        r.deliveries ? h('div', { className: 'sheet-sec driver-box' },
          h('span', { className: 'sticker sec-label' }, 'Delivery driver'),
          h('div', { className: 'ps-totals-row body' }, h('span', null, 'Delivery fees this shift \u00b7 ' + r.deliveries + (r.deliveries === 1 ? ' delivery' : ' deliveries')), h('span', { className: 'price' }, egp(r.driverFees))),
          r.driverPaid ? h('div', { className: 'ps-totals-row body' }, h('span', null, 'Already paid to the driver'), h('span', { className: 'price' }, '\u2212 ' + egp(r.driverPaid))) : null,
          h('div', { className: 'ps-totals-row till-expected' }, h('span', { className: 'sticker' }, 'DRIVER SHOULD TAKE'), h('span', { className: 'amount' }, egp(r.driverDue))),
          r.driverDue ? h(M.Button, { variant: 'primary', onClick: function () { payDriver(r.driverDue); } }, 'Pay driver ' + egp(r.driverDue) + ' from the drawer') : h('span', { className: 'meta', style: { color: 'var(--basil)' } }, '\u2713 Driver paid in full')) : null,
        (t.moves || []).length ? h('div', { className: 'sheet-sec' }, h('span', { className: 'sticker sec-label' }, 'Cash in / out'),
          t.moves.map(function (m, i) { return h('div', { key: i, className: 'ps-totals-row body' }, h('span', null, clock(m.t) + ' \u00b7 ' + (m.type === 'in' ? 'In' : 'Out') + (m.why ? ' \u00b7 ' + m.why : '') + ' \u00b7 ' + m.by), h('span', { className: 'price', style: { color: m.type === 'out' ? 'var(--red-ink)' : 'var(--basil)' } }, (m.type === 'in' ? '+ ' : '\u2212 ') + egp(m.amount))); })) : null,
        move[0] ? h('div', { className: 'sheet-sec' },
          h('span', { className: 'sticker sec-label' }, move[0] === 'in' ? 'Cash in (added to the drawer)' : 'Cash out (taken from the drawer)'),
          h('input', { className: 'field', inputMode: 'numeric', placeholder: 'Amount (EGP)', value: amt[0], onChange: function (e) { amt[1](digitsOnly(e.target.value).slice(0, 6)); }, 'aria-label': 'Amount', autoFocus: true }),
          h('input', { className: 'field', placeholder: move[0] === 'in' ? 'Reason, e.g. change from the bank' : 'Reason, e.g. bought ice, paid the driver', value: why[0], onChange: function (e) { why[1](e.target.value); }, 'aria-label': 'Reason' }),
          h('div', { style: { display: 'flex', gap: 'var(--space-2)' } },
            h(M.Button, { variant: 'secondary', onClick: function () { move[1](null); } }, 'Cancel'),
            h(M.Button, { variant: 'primary', disabled: !Number(amt[0]), onClick: addMove }, 'Save'))) : null,
        h('div', { className: 'sheet-foot' },
          h(M.Button, { variant: 'secondary', size: 'lg', onClick: function () { move[1]('in'); } }, 'Cash in'),
          h(M.Button, { variant: 'secondary', size: 'lg', onClick: function () { move[1]('out'); } }, 'Cash out'),
          h(M.Button, { variant: 'primary', size: 'lg', onClick: function () { var d = lsGet('mg-pos-till-draft', null); count[1](d && d.key === draftKey && d.count ? Object.assign({}, d.count) : {}); step[1]('count'); } }, 'Close till')));
    }
    return h('div', { className: 'scrim', onClick: function (e) { if (e.target === e.currentTarget) close(); } },
      h('div', { className: 'sheet ps-card till-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Till' }, body));
  }
  // Owner: this month's till closures (from menu/till-log-YYYY-MM).
  function CustomerPrices() {
    var S = useStore(), list = (S.custPrices && S.custPrices.list) || [];
    var ph = useState(''), nm = useState(''), it = useState('margherita'), pr = useState(''), adding = useState(false);
    var pizzas = MENU.filter(function (m) { return m.prices && !m.hidden; });
    function save(next) { if (!Store.db) return; Store.db.doc('menu/customer-prices').set({ list: next, updatedAt: Date.now() }).catch(function () { toast('Couldn\u2019t save. Check the connection.'); }); }
    function add() {
      var k = phoneKey(ph[0]), price = Number(pr[0]) || 0;
      if (k.length !== 11) { toast('Type the customer\u2019s 11-digit phone number.'); return; }
      if (!price) { toast('Type the special price.'); return; }
      var next = list.filter(function (r) { return !(phoneKey(r.phone) === k && r.item === it[0]); }).concat([{ phone: k, name: nm[0].trim().slice(0, 60), item: it[0], price: price, at: Date.now() }]);
      save(next); ph[1](''); nm[1](''); pr[1](''); adding[1](false);
      toast('Saved: ' + pizzas.filter(function (m) { return m.id === it[0]; })[0].name + ' EGP ' + price + ' for ' + k);
    }
    function itemName(id) { var m = MENU.filter(function (x) { return x.id === id; })[0]; return m ? m.name : id; }
    return h('div', { className: 'ps-card cust-prices' },
      h('div', { className: 'list-head' }, h('span', { className: 'title ps-up' }, 'Customer prices'), adding[0] ? null : h(M.Button, { size: 'sm', onClick: function () { adding[1](true); } }, '+ Add')),
      h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'A special price for a regular customer. It\u2019s used on their unpaid orders and every new order with that phone number.'),
      list.length ? list.map(function (r, i) {
        return h('div', { key: r.phone + r.item, className: 'ps-totals-row body' },
          h('span', null, (r.name ? r.name + ' \u00b7 ' : '') + r.phone + ' \u00b7 ' + itemName(r.item)),
          h('span', { className: 'price' }, 'EGP ' + r.price, ' ', h('button', { className: 'link', 'aria-label': 'Remove special price', onClick: function () { save(list.filter(function (x, j) { return j !== i; })); } }, 'Remove')));
      }) : h('span', { className: 'meta' }, 'No special prices yet.'),
      adding[0] ? h('div', { className: 'cust-price-form' },
        h('input', { className: 'field', id: 'cp-phone', inputMode: 'numeric', placeholder: 'Phone (11 digits)', value: ph[0], onChange: function (e) { ph[1](e.target.value.replace(/[^\d+ ]/g, '').slice(0, 16)); } }),
        h('input', { className: 'field', id: 'cp-name', placeholder: 'Name (optional)', value: nm[0], onChange: function (e) { nm[1](e.target.value); } }),
        h('select', { className: 'field', id: 'cp-item', value: it[0], onChange: function (e) { it[1](e.target.value); } }, pizzas.map(function (m) { return h('option', { key: m.id, value: m.id }, m.name); })),
        h('input', { className: 'field', id: 'cp-price', inputMode: 'numeric', placeholder: 'Price EGP', value: pr[0], onChange: function (e) { pr[1](digitsOnly(e.target.value).slice(0, 5)); } }),
        h(M.Button, { variant: 'primary', onClick: add }, 'Save'),
        h('button', { className: 'link', onClick: function () { adding[1](false); } }, 'Cancel')) : null);
  }

  function TillHistory() {
    var log = useState(null), now = new Date(), ym = dayKey().slice(0, 7);
    useEffect(function () {
      if (!Store.db) { log[1]([]); return; }
      return Store.db.doc('menu/till-log-' + ym).onSnapshot(function (s) { log[1]((s.exists && s.data().e) || []); }, function () { log[1]([]); });
    }, []);
    var l = (log[0] || []).slice().sort(function (a, b) { return b.closedAt - a.closedAt; });
    if (!l.length) return null;
    var net = l.reduce(function (a, x) { return a + (Number(x.diff) || 0); }, 0);
    return h('div', { className: 'ps-card till-history' },
      h('div', { className: 'list-head' }, h('span', { className: 'title ps-up' }, 'Till closures \u00b7 ' + MONTHS[now.getMonth()]), h('span', { className: 'meta', style: { color: diffColor(net) } }, 'Month: ' + diffText(net))),
      h('div', { className: 'till-hist-head meta' }, h('span', null, 'Shift'), h('span', null, 'Expected'), h('span', null, 'Counted'), h('span', null, 'Difference')),
      l.map(function (x) {
        return h('div', { key: x.id, className: 'till-hist-row body' },
          h('span', null, dayText(x.closedAt) + ' \u00b7 ' + clock(x.openedAt) + '\u2013' + clock(x.closedAt), h('span', { className: 'meta', style: { display: 'block', color: 'var(--ink-muted)' } }, x.closedBy + (x.note ? ' \u00b7 \u201c' + x.note + '\u201d' : ''))),
          h('span', { className: 'price' }, fmt(x.expected)), h('span', { className: 'price' }, fmt(x.counted)),
          h('span', { className: 'price', style: { color: diffColor(x.diff) } }, x.diff === 0 ? '0' : (x.diff > 0 ? '+' : '\u2212') + fmt(Math.abs(x.diff))));
      }));
  }

  /* ------------------------------------------------------------------ Cafe panel (owner: day or month; truck tablet: today only) */
  // All cafe orders for a day or a month: order without fees, with the 12% the customer pays, the cafe's 9%,
  // and Margreeta's 3% share. Voided orders are left out; unpaid ones are listed and counted separately.
  function CafeView() {
    var S = useStore(), now = new Date(), range = useState(ROLE.cashier ? 'today' : lsGet('mg-pos-cafe-range', 'today')), ym = useState([now.getFullYear(), now.getMonth()]);
    var day = useState(dayKey()), dayD = new Date(dayStart(day[0]));
    useEffect(function () { if (range[0] === 'month') ensureMonth(ym[0]); if (range[0] === 'day') ensureMonth([dayD.getFullYear(), dayD.getMonth()]); }, [range[0], ym[0][0], ym[0][1], day[0]]);
    function setRange(r) { range[1](r); lsSet('mg-pos-cafe-range', r); }
    function shiftMonth(n) { var y = ym[0][0], m = ym[0][1] + n; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } ym[1]([y, m]); }
    function shiftDay(n) { var d = new Date(dayStart(day[0])); d.setDate(d.getDate() + n); var k = dayKey(d.getTime()); if (k <= dayKey()) day[1](k); }
    var all = Object.keys(S.orders).map(function (k) { return S.orders[k]; }).filter(function (o) { return o.channel === 'cafe' && o.status !== 'void'; });
    var list = all.filter(function (o) { return range[0] === 'today' ? isToday(o.createdAt) : range[0] === 'day' ? dayKey(o.createdAt) === day[0] : inMonth(o.createdAt, ym[0]); })
      .sort(function (a, b) { return b.createdAt - a.createdAt; });
    var withFee = list.filter(function (o) { return o.servicePct; });
    function sum(l, f) { return l.reduce(function (a, o) { return a + f(o); }, 0); }
    var base = sum(list, baseTotal), cust = sum(list, orderTotal), share = sum(withFee, shareTotal) + sum(list.filter(function (o) { return !o.servicePct; }), baseTotal);
    var svc = cust - base, mine = share - base, cafePart = svc - mine;
    var unpaid = list.filter(function (o) { return !o.paid && !o.charity; });
    var pizzas = 0; list.forEach(function (o) { (o.lines || []).forEach(function (l) { if (l.state !== 'void' && isPizza(l)) pizzas += l.qty; }); });
    var byDay = {}; if (range[0] === 'month') list.forEach(function (o) { var k = dayKey(o.createdAt); var d = byDay[k] || (byDay[k] = { n: 0, base: 0, cust: 0, share: 0 }); d.n++; d.base += baseTotal(o); d.cust += orderTotal(o); d.share += o.servicePct ? shareTotal(o) : baseTotal(o); });
    var label = range[0] === 'today' ? 'Today' : range[0] === 'day' ? dayText(dayD.getTime()) : MONTHS[ym[0][1]] + ' ' + ym[0][0];
    function exportCsv() {
      var rows = [['Date', 'Time', 'Order', 'Items', 'Paid', 'Order (no fees)', 'With 12% (customer pays)', 'Cafe 9%', 'Your share (order + 3%)']];
      list.slice().reverse().forEach(function (o) { var b = baseTotal(o), c = orderTotal(o), sh = o.servicePct ? shareTotal(o) : b; rows.push([dayKey(o.createdAt), clock(o.createdAt), o.id, itemsShort(o), o.paid ? 'yes' : 'no', b, c, c - b - (sh - b), sh]); });
      rows.push(['Total', '', list.length + ' orders', '', '', base, cust, cafePart, share]);
      var csv = '\ufeff' + rows.map(function (r) { return r.map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\n');
      try { var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = url; a.download = 'margreeta-cafe-' + (range[0] === 'month' ? ym[0][0] + '-' + String(ym[0][1] + 1).padStart(2, '0') : range[0] === 'day' ? day[0] : dayKey()) + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000); toast('Cafe orders exported'); } catch (e) { toast('Couldn\u2019t export the file here.'); }
    }
    return h('div', { className: 'orders cafe-view' },
      ROLE.cashier ? h('div', { className: 'range-row' }, h('span', { className: 'title ps-up month-name' }, 'Cafe today \u00b7 ' + now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))) :
      h('div', { className: 'range-row' },
        h('div', { className: 'ps-sizes', role: 'radiogroup', 'aria-label': 'Period' }, [['today', 'Today'], ['day', 'Day'], ['month', 'Month']].map(function (r) {
          return h('button', { key: r[0], role: 'radio', 'aria-checked': range[0] === r[0] ? 'true' : 'false', className: 'ps-size ps-press range-btn', onClick: function () { setRange(r[0]); } }, h('span', { className: 'price' }, r[1]));
        })),
        range[0] === 'month' ? h('div', { className: 'month-nav' },
          h('button', { className: 'ps-key ps-press mini', onClick: function () { shiftMonth(-1); }, 'aria-label': 'Previous month' }, '\u2039'),
          h('span', { className: 'title ps-up month-name' }, label),
          h('button', { className: 'ps-key ps-press mini', onClick: function () { shiftMonth(1); }, disabled: ym[0][0] === now.getFullYear() && ym[0][1] === now.getMonth(), 'aria-label': 'Next month' }, '\u203a')) :
        range[0] === 'day' ? h('div', { className: 'month-nav' },
          h('button', { className: 'ps-key ps-press mini', onClick: function () { shiftDay(-1); }, 'aria-label': 'Previous day' }, '\u2039'),
          h('span', { className: 'title ps-up month-name' }, label),
          h('button', { className: 'ps-key ps-press mini', onClick: function () { shiftDay(1); }, disabled: day[0] >= dayKey(), 'aria-label': 'Next day' }, '\u203a')) :
        h('span', { className: 'title ps-up month-name' }, 'Cafe \u00b7 ' + now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))),
      h(StatTiles, { tiles: [['Cafe orders', list.length, pizzas + (pizzas === 1 ? ' pizza' : ' pizzas')], ['Order (no fees)', egp(base), 'the pizzas'], ['With 12% \u00b7 customers pay', egp(cust), '+' + egp(svc) + ' service'], ['Your share \u00b7 order + 3%', egp(share), '+' + egp(mine) + ' (3%)']] }),
      h('div', { className: 'cafe-sum ps-card' },
        h('div', { className: 'cafe-sum-row' }, h('span', null, 'Service collected (12%)'), h('span', { className: 'price' }, egp(svc))),
        h('div', { className: 'cafe-sum-row' }, h('span', null, 'Cafe keeps (9%)'), h('span', { className: 'price' }, egp(cafePart))),
        h('div', { className: 'cafe-sum-row is-share' }, h('span', null, 'Your cut (3%)'), h('span', { className: 'price' }, egp(mine))),
        unpaid.length ? h('div', { className: 'cafe-sum-row', style: { color: 'var(--red-ink)' } }, h('span', null, 'Not paid yet \u00b7 ' + unpaid.length + (unpaid.length === 1 ? ' order' : ' orders')), h('span', { className: 'price' }, egp(sum(unpaid, orderTotal)))) : null),
      range[0] === 'month' && Object.keys(byDay).length ? h('div', { className: 'ps-card cafe-table' },
        h('div', { className: 'list-head' }, h('span', { className: 'title ps-up' }, 'By day')),
        h('div', { className: 'cafe-tr cafe-th meta' }, h('span', null, 'Day'), h('span', null, 'Orders'), h('span', null, 'No fees'), h('span', null, 'With 12%'), h('span', null, 'Your share')),
        Object.keys(byDay).sort().reverse().map(function (k) { var d = byDay[k]; return h('button', { key: k, className: 'cafe-tr body ps-press', onClick: function () { day[1](k); setRange('day'); window.scrollTo(0, 0); } }, h('span', null, dayText(dayStart(k))), h('span', null, d.n), h('span', { className: 'price' }, fmt(d.base)), h('span', { className: 'price' }, fmt(d.cust)), h('span', { className: 'price is-share' }, fmt(d.share))); })) : null,
      h('div', { className: 'list-head' }, h('span', { className: 'title ps-up' }, 'Cafe orders \u00b7 ' + label),
        list.length ? h(M.Button, { variant: 'secondary', onClick: exportCsv }, 'Export CSV') : null),
      h('div', { className: 'ps-card cafe-table' }, list.length ? h(React.Fragment, null,
        h('div', { className: 'cafe-tr cafe-th meta' }, h('span', null, range[0] === 'month' ? 'Day \u00b7 time' : 'Time'), h('span', null, 'Order'), h('span', null, 'No fees'), h('span', null, 'With 12%'), h('span', null, 'Your share')),
        list.map(function (o) {
          var b = baseTotal(o), sh = o.servicePct ? shareTotal(o) : b;
          return h('div', { key: o.id, className: 'cafe-tr body' + (o.paid ? '' : ' is-unpaid') },
            h('span', null, (range[0] === 'month' ? dayText(o.createdAt) + ' \u00b7 ' : '') + clock(o.createdAt)),
            h('span', { className: 'cafe-ord' }, h('span', { className: 'order-no' }, o.id), h('span', { className: 'meta' }, itemsShort(o) + (o.paid ? '' : ' \u00b7 not paid'))),
            h('span', { className: 'price' }, fmt(b)), h('span', { className: 'price' }, fmt(orderTotal(o))), h('span', { className: 'price is-share' }, fmt(sh)));
        }),
        h('div', { className: 'cafe-tr cafe-total' }, h('span', { className: 'sticker' }, 'TOTAL'), h('span', { className: 'meta' }, list.length + (list.length === 1 ? ' order' : ' orders')), h('span', { className: 'price' }, fmt(base)), h('span', { className: 'price' }, fmt(cust)), h('span', { className: 'price is-share' }, fmt(share))))
        : h('div', { className: 'empty meta' }, 'No cafe orders ' + (range[0] === 'today' ? 'today yet.' : 'on ' + label + '.'))));
  }
  function itemsShort(o) { return (o.lines || []).filter(function (l) { return l.state !== 'void'; }).map(function (l) { return l.qty + '\u00d7 ' + (l.short || l.name) + (l.size && SIZE_SHORT[l.size] ? ' ' + SIZE_SHORT[l.size] : ''); }).join(', '); }
  var SIZE_SHORT = { Medium: 'S', Regular: 'L', NutellaSmall: 'S' };

  /* ------------------------------------------------------------------ staff login */
  function Shell(props) {
    return h('div', { className: 'app', 'data-theme': 'light' },
      h('header', { className: 'bar' }, h('div', { className: 'bar-in' }, h('img', { className: 'logo', src: LOGO, alt: 'Margreeta' }))),
      h('main', { className: 'main' }, props.children));
  }
  function authMessage(e) {
    var c = (e && e.code) || '';
    if (/invalid-credential|wrong-password|user-not-found|invalid-email|invalid-login/.test(c)) return 'That email or password is wrong.';
    if (/too-many-requests/.test(c)) return 'Too many tries. Wait a minute, then try again.';
    if (/network-request-failed/.test(c)) return 'No internet. Connect to the Wi-Fi to sign in.';
    if (/user-disabled/.test(c)) return 'This account is switched off in Firebase.';
    return 'Couldn\'t sign in' + (c ? ' (' + c + ')' : '') + '.';
  }
  function Login(props) {
    var email = useState(lsGet('mg-pos-email', '')), pw = useState(''), busy = useState(false), err = useState(props.message || '');
    function submit(e) {
      e.preventDefault();
      if (!email[0].trim() || !pw[0]) { err[1]('Enter the staff email and password.'); return; }
      busy[1](true); err[1]('');
      FB.auth.signInWithEmailAndPassword(email[0].trim(), pw[0]).then(function () { lsSet('mg-pos-email', email[0].trim()); })
        .catch(function (x) { err[1](authMessage(x)); busy[1](false); });
    }
    return h(Shell, null,
      h('form', { className: 'login ps-card', onSubmit: submit, noValidate: true },
        h(M.Ribbon, { words: ['Staff only', 'Margreeta POS'], repeat: 6 }),
        h('div', { className: 'login-body' },
          h('h1', { className: 'headline ps-pop' }, 'Sign in'),
          h('div', { className: 'note', style: { color: 'var(--ink-muted)' } }, 'ovens on? let’s go'),
          h('label', { className: 'sticker sec-label', htmlFor: 'login-email' }, 'Email'),
          h('input', { id: 'login-email', className: 'field', type: 'email', autoComplete: 'username', inputMode: 'email', autoCapitalize: 'none', value: email[0], onChange: function (e) { email[1](e.target.value); } }),
          h('label', { className: 'sticker sec-label', htmlFor: 'login-password' }, 'Password'),
          h('input', { id: 'login-password', className: 'field', type: 'password', autoComplete: 'current-password', value: pw[0], onChange: function (e) { pw[1](e.target.value); } }),
          err[0] ? h('div', { className: 'meta', role: 'alert', style: { color: 'var(--red-ink)' } }, err[0]) : null,
          h(M.Button, { type: 'submit', variant: 'primary', size: 'lg', block: true, disabled: busy[0] }, busy[0] ? 'Signing in…' : 'Sign in'))));
  }
  function SetupNeeded() {
    return h(Shell, null, h('div', { className: 'login ps-card' }, h('div', { className: 'login-body' },
      h('h1', { className: 'title ps-up', style: { margin: 0 } }, 'Firebase isn’t connected yet'),
      h('p', { className: 'body', style: { margin: 0 } }, 'Paste your Firebase web config into pos/firebase-config.js, then publish the site again.'))));
  }
  /* ------------------------------------------------------------------ partner Sales view (read only) */
  function PartnerView(props) {
    var now = new Date(), ym = useState([now.getFullYear(), now.getMonth()]), rows = useState(null), err = useState(''), open = useState(null);
    useEffect(function () {
      rows[1](null); err[1]('');
      var start = monthStart(ym[0][0], ym[0][1]), end = monthStart(ym[0][0], ym[0][1] + 1);
      return FB.db.collection('sales').where('createdAt', '>=', start).where('createdAt', '<', end).onSnapshot(function (snap) {
        rows[1](snap.docs.map(function (d) { return d.data(); }));
      }, function (e) { err[1](e && e.code === 'permission-denied' ? 'This login can’t see the sales. Ask Margreeta to check the Firebase rules.' : 'Couldn’t load the sales. Check the connection.'); rows[1]([]); });
    }, [ym[0][0], ym[0][1]]);
    function shift(n) { var y = ym[0][0], m = ym[0][1] + n; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } ym[1]([y, m]); }
    var isCurrent = ym[0][0] === now.getFullYear() && ym[0][1] === now.getMonth();
    var all = (rows[0] || []).filter(function (r) { return r.status !== 'void'; }).sort(function (a, b) { return b.createdAt - a.createdAt; });
    var paid = all.filter(function (r) { return r.paid && !r.charity; });
    var sales = paid.reduce(function (a, r) { return a + (Number(r.total) || 0); }, 0), share = Math.round(sales * PARTNER_SHARE);
    var unpaid = all.filter(function (r) { return !r.paid; }), charity = all.filter(function (r) { return r.charity; });
    var days = {}; paid.forEach(function (r) { var k = dayKey(r.createdAt); days[k] = days[k] || { n: 0, v: 0 }; days[k].n++; days[k].v += Number(r.total) || 0; });
    var label = MONTHS[ym[0][1]] + ' ' + ym[0][0], pct = Math.round(PARTNER_SHARE * 100) + '%';
    function items(r) { return (r.items || []).map(function (l) { return l.qty + '× ' + l.name + (l.size ? ' ' + sizeShort(l.size) : ''); }).join(', '); }
    function methodText(r) { return r.charity ? 'Charity (free)' : r.paid ? (PAY_LABEL[r.method] || 'Paid') : r.method === 'later' ? 'Pay later (not paid yet)' : 'Not paid yet'; }
    function exportCsv() {
      var esc = function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      var out = [['Date', 'Time', 'Order ID', 'Items', 'Payment', 'Counted in sales', 'Order total (EGP)', 'Share ' + pct + ' (EGP)']];
      all.slice().reverse().forEach(function (r) { var counted = r.paid && !r.charity; out.push([dayKey(r.createdAt), clock(r.createdAt), r.id, items(r), methodText(r), counted ? 'Yes' : 'No', r.total, counted ? Math.round((Number(r.total) || 0) * PARTNER_SHARE) : 0]); });
      out.push([], ['Total paid sales', '', '', '', '', '', sales, share]);
      try {
        var url = URL.createObjectURL(new Blob(['﻿' + out.map(function (r) { return r.map(esc).join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
        var a = document.createElement('a'); a.href = url; a.download = 'margreeta-sales-' + ym[0][0] + '-' + String(ym[0][1] + 1).padStart(2, '0') + '.csv'; a.style.display = 'none';
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
      } catch (e) {}
    }
    return h('div', { className: 'app', 'data-theme': 'light' },
      h('header', { className: 'bar' }, h('div', { className: 'bar-in' },
        h('img', { className: 'logo', src: LOGO, alt: 'Margreeta' }),
        h('span', { className: 'view-btn', 'aria-current': 'page', style: { cursor: 'default' } }, 'Sales'),
        h('div', { className: 'bar-right' }, h(M.StatusBadge, { status: 'neutral', noIcon: true }, 'Read only')))),
      h('main', { className: 'main' }, h('div', { className: 'orders' },
        h('div', { className: 'range-row' },
          h('div', { className: 'month-nav' },
            h('button', { className: 'ps-key ps-press mini', onClick: function () { shift(-1); }, 'aria-label': 'Previous month' }, '‹'),
            h('span', { className: 'title ps-up month-name' }, label),
            h('button', { className: 'ps-key ps-press mini', onClick: function () { shift(1); }, disabled: isCurrent, 'aria-label': 'Next month' }, '›')),
          h(M.Button, { icon: 'receipt', onClick: exportCsv, disabled: !all.length }, 'Download ' + MONTHS[ym[0][1]])),
        err[0] ? h('div', { className: 'meta', role: 'alert', style: { color: 'var(--red-ink)' } }, err[0]) : null,
        h(StatTiles, { tiles: [['Paid sales', egp(sales), paid.length + ' paid orders'], ['Your share ' + pct, egp(share), 'of paid sales'], ['Not paid yet', unpaid.length, unpaid.length ? egp(unpaid.reduce(function (a, r) { return a + (Number(r.total) || 0); }, 0)) + ' — counted once paid' : 'none'], ['Average order', paid.length ? egp(Math.round(sales / paid.length)) : '—', charity.length ? charity.length + ' charity orders not counted' : '']] }),
        h(Breakdown, { title: 'By day', note: 'paid sales and your ' + pct, cols: ['Day', 'Orders', 'Sales EGP', pct + ' EGP'],
          rows: Object.keys(days).sort().map(function (k) { var d = new Date(k + 'T12:00:00'); return { cells: [d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3), days[k].n, fmt(days[k].v), fmt(Math.round(days[k].v * PARTNER_SHARE))] }; })
            .concat(paid.length ? [{ total: true, cells: ['Total', paid.length, fmt(sales), fmt(share)] }] : []) }),
        h('div', { className: 'list-head' }, h('span', { className: 'title ps-up' }, 'All ' + MONTHS[ym[0][1]] + ' orders')),
        h('div', { className: 'olist ps-card' }, rows[0] == null ? h('div', { className: 'empty meta' }, 'Loading…') : all.length ? all.map(function (r) {
          var isOpen = open[0] === r.id, counted = r.paid && !r.charity;
          return h('div', { key: r.id, className: 'orow' + (isOpen ? ' open' : '') },
            h('button', { className: 'orow-main', onClick: function () { open[1](isOpen ? null : r.id); }, 'aria-expanded': isOpen },
              h('span', { className: 'order-no' }, r.id),
              h('span', { className: 'meta o-src' }, new Date(r.createdAt).getDate() + ' ' + MONTHS[new Date(r.createdAt).getMonth()].slice(0, 3) + ' ' + clock(r.createdAt) + ' · ' + chanLabel(r.channel)),
              h('span', { className: 'o-tags' }, h(M.StatusBadge, { status: counted ? 'paid' : 'held', noIcon: !counted }, methodText(r))),
              h('span', { className: 'price o-tot' }, fmt(r.total))),
            isOpen ? h('div', { className: 'orow-detail' }, h('div', { className: 'body' }, items(r)),
              r.discount ? h('div', { className: 'meta', style: { color: 'var(--basil)' } }, (r.charity ? 'Charity, value ' : 'Discount −') + egp(r.charity ? r.gross : r.discount)) : null,
              counted ? h('div', { className: 'meta' }, 'Your share: ' + egp(Math.round((Number(r.total) || 0) * PARTNER_SHARE))) : null) : null);
        }) : h('div', { className: 'empty meta' }, 'No orders in ' + label + '.')),
        h('div', { className: 'danger-zone' }, h('span', { className: 'meta', style: { color: 'var(--ink-muted)' } }, 'Signed in as ' + props.user + ' · view only, nothing here can be changed'), h('button', { className: 'link', onClick: props.onSignOut }, 'Sign out')))));
  }

  function Root() {
    var st = useState(FB ? 'checking' : 'local'), user = useState(null), msg = useState('');
    useEffect(function () {
      if (!FB) { initStore(); return; }
      onAccessDenied = function () { msg[1]('This account isn’t allowed to use the POS. Use the staff login.'); FB.auth.signOut(); };
      return FB.auth.onAuthStateChanged(function (u) {
        if (u && isPartnerEmail(u.email)) { user[1](u.email); stopStore(); st[1]('partner'); }
        else if (u) { user[1](u.email); initStore(); st[1]('in'); }
        else { stopStore(); Store.orders = {}; Store.live = {}; Store.older = {}; Store.soldOut = {}; Store.dough = null; Store.db = null; Store.mode = 'connecting'; st[1]('out'); }
      });
    }, []);
    if (st[0] === 'checking') return h(Shell);
    if (st[0] === 'out') return h(Login, { message: msg[0] });
    if (st[0] === 'partner') { window.__posStaff = false; return h(PartnerView, { user: user[0], onSignOut: function () { msg[1](''); FB.auth.signOut(); } }); }
    ROLE.cashier = isCashierEmail(user[0]); window.__posStaff = true; Store.who = ROLE.cashier ? 'Truck' : 'Owner';
    return h(App, { user: user[0], onSignOut: function () { msg[1](''); FB.auth.signOut(); } });
  }

  ReactDOM.createRoot(document.getElementById('pos-root')).render(NEEDS_SETUP ? h(SetupNeeded) : h(Root));

  /* Offline app shell: the service worker keeps the POS files cached so a reload works without Wi-Fi. */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
