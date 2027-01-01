const WHATSAPP_NUMBER = '201055788000';
const INSTAPAY_NUMBER = '01005770677';
const PICKUP_LOCATION = 'Grand Heights Clubhouse Truck';
const PROMO_CODES = [
  { code: 'LOYAL20', pct: 0.2 },
  { code: 'LOYAL10', pct: 0.1 },
];
const COMPOUNDS = ['Mountain View Chillout Park', 'Grand Heights', 'Nyoum', 'Mountain View iCity', 'Green 5', 'SODIC October Plaza', 'Kayan'];
const DELIVERY_FEES = {
  'Grand Heights': 20,
};
const DEFAULT_DELIVERY_FEE = 30; // any compound other than the ones listed above
// TODO: replace with your Google Apps Script Web App URL (Deploy > New deployment > Web app), see google-apps-script/order-logger.gs
const ORDER_LOG_ENDPOINT = 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec';

// ---- Margreeta POS: website orders go straight to the kitchen screen (see firebase/SETUP.md).
// Uses the same Firebase details as the POS (pos/firebase-config.js). Does nothing until those are filled in.
// Website dish slot -> POS menu item [itemId, name, short name for kitchen tickets]
const POS_ITEMS = {
  'italy-1': ['margherita', 'Margherita'], 'italy-2': ['diavola', 'Diavola'], 'italy-3': ['veggi', 'Veggi'],
  'italy-4': ['funghi-red', 'Red Funghi'], 'italy-6': ['funghi-white', 'White Funghi'], 'italy-5': ['marinara', 'Marinara'],
  'america-1': ['hot-honey-pepperoni', 'Hot Honey Pepperoni', 'Hot Honey Pep'], 'america-2': ['cheese-lovers', 'Cheese Lovers'],
  'egypt-1': ['pastrami', 'Pastrami'], 'nutella-1': ['nutella-star', 'Nutella Star'],
};
// Website size -> POS size (the POS calls its small dough 'Medium')
const POS_SIZES = { small: 'Medium', large: 'Regular' };
const newOrderRef = () => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789'; let s = 'MG-'; for (let i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)]; return s; };
const toFirestoreValue = (v) => {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFirestoreValue) } };
  const fields = {}; Object.keys(v).forEach(k => { if (v[k] !== undefined) fields[k] = toFirestoreValue(v[k]); });
  return { mapValue: { fields } };
};
const sendOrderToPos = (order) => {
  const cfg = window.MARGREETA_FIREBASE;
  if (!cfg || !cfg.apiKey || /PASTE/i.test(cfg.apiKey)) return Promise.resolve(false);
  const base = cfg.emulator ? `http://${cfg.emulator.firestore}/v1` : 'https://firestore.googleapis.com/v1';
  const db = `projects/${cfg.projectId}/databases/(default)/documents`;
  const body = JSON.stringify({ writes: [{
    update: { name: `${db}/orders/${order.id}`, fields: toFirestoreValue(order).mapValue.fields },
    updateTransforms: [{ fieldPath: 'receivedAt', setToServerValue: 'REQUEST_TIME' }], // Firebase's own clock, in case the phone's clock is off
    currentDocument: { exists: false },
  }] });
  const send = () => fetch(`${base}/${db}:commit?key=${encodeURIComponent(cfg.apiKey)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true })
    .then(r => { if (r.status >= 500) throw new Error('retry'); return r.ok; });
  return send().catch(() => new Promise(res => setTimeout(res, 2000)).then(send)).catch(() => false);
};

// ---- Phone/tablet alarm for each website order: a message from the Margreeta bot into the staff Telegram group.
// Telegram rings even with the screen off or the POS closed. The partner is not in the group.
// Only the order number, item count, total and area are sent: never the customer's name, phone or address.
const TG_BOT_TOKEN = '9150235582:AAEnSfWv1M02K7KcaOCTYBSZcV8jWLbRcFM';
const TG_CHAT_IDS = ['-5482437290', '-5180421177']; // iPhone group, tablet group
const alertPhones = (order) => {
  try {
    if (/PASTE/.test(TG_BOT_TOKEN)) return;
    const n = order.lines.reduce((a, l) => a + (l.qty || 1), 0);
    const where = order.fulfillment === 'delivery' ? 'Delivery ' + (order.compound || '') : 'Pickup ' + (order.pickupTime || '');
    const text = '\ud83c\udf55 New website order ' + order.id + '\n' + n + (n === 1 ? ' item' : ' items') + ' \u00b7 EGP ' + order.total + ' \u00b7 ' + where.trim() + '\nhttps://margreeta.com/pos/#kitchen';
    // Each group's message is saved on the customer's phone first (tablet group first), then sent. It stays saved
    // until Telegram has received it, so if the phone puts the page to sleep (e.g. WhatsApp opens) or the
    // connection drops, it is sent again as soon as the customer is back on the site. Nothing is ever lost silently.
    const q = tgRead().filter(x => x.id.indexOf(order.id + ':') !== 0);
    TG_CHAT_IDS.slice().reverse().forEach(chat_id => q.push({ id: order.id + ':' + chat_id, chat_id, text, at: Date.now() }));
    tgWrite(q);
    return tgFlush();
  } catch (e) { return Promise.resolve(); }
};
// ---- Telegram queue (kept in the customer's browser until each message is delivered)
const TG_QUEUE = 'margreeta_tg_queue_v1';
const tgRead = () => { try { return JSON.parse(localStorage.getItem(TG_QUEUE)) || []; } catch (e) { return []; } };
const tgWrite = (q) => { try { localStorage.setItem(TG_QUEUE, JSON.stringify(q)); } catch (e) {} };
const tgBusy = {};
// Sends every saved message that isn't on its way yet; resolves when all current sends have finished (or failed).
const tgFlush = () => {
  const q = tgRead().filter(x => Date.now() - (x.at || 0) < 12 * 3600e3); // older than 12 hours: too late to be useful
  tgWrite(q);
  return Promise.all(q.filter(x => !tgBusy[x.id]).map(x => {
    tgBusy[x.id] = true;
    // Form body + no-cors: the browser sends it straight away, no CORS check needed (we don't read the reply).
    return fetch('https://api.telegram.org/bot' + TG_BOT_TOKEN + '/sendMessage', { method: 'POST', mode: 'no-cors', keepalive: true,
      body: new URLSearchParams({ chat_id: x.chat_id, text: x.text, disable_web_page_preview: 'true' }) })
      .then(() => { tgWrite(tgRead().filter(y => y.id !== x.id)); })
      .catch(() => { setTimeout(tgFlush, 4000); })
      .finally(() => { delete tgBusy[x.id]; });
  }));
};
// Send anything still waiting when the page opens, comes back to the front, or the connection returns.
try {
  setTimeout(tgFlush, 1500);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tgFlush(); });
  window.addEventListener('pageshow', () => tgFlush());
  window.addEventListener('online', () => tgFlush());
} catch (e) {}
// Opens the connection to Telegram early (while the customer fills in the form), so the alert goes out fast.
const tgWarm = () => { try { fetch('https://api.telegram.org/', { mode: 'no-cors', cache: 'no-store' }).catch(() => {}); } catch (e) {} };

function GenZCart(){
  if (window.isMargreetaOrderingClosed()) return null; // ordering closed, manually or outside working hours (site-status.js)
  const Store = window.GenZCartStore;
  const { t, lang, dir } = window.useGenZLang();
  const [items, setItems] = React.useState(Store.getItems());
  const [open, setOpen] = React.useState(false);
  const [step, setStep] = React.useState('cart');
  const [fulfillment, setFulfillment] = React.useState('delivery');
  const [paymentMethod, setPaymentMethod] = React.useState('cash');
  const [form, setForm] = React.useState({ firstName: '', lastName: '', phone: '', address: '', compound: '', pickupLocation: PICKUP_LOCATION, pickupTime: '', notes: '' });
  const [orderRef, setOrderRef] = React.useState(null);
  const [whatsappUrl, setWhatsappUrl] = React.useState(null);
  const fabRef = React.useRef(null);
  const audioCtxRef = React.useRef(null);
  const prevCountRef = React.useRef(Store.getItems().reduce((s, i) => s + i.qty, 0));
  const playAddSound = () => {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      [[880, 0, 0.1], [1318.5, 0.07, 0.14]].forEach(([freq, delay, dur]) => {
        const start = now + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.28, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    } catch (e) {}
  };
  const bumpFab = () => {
    const el = fabRef.current;
    if (!el) return;
    el.classList.remove('gz-cart-fab-bump');
    void el.offsetWidth;
    el.classList.add('gz-cart-fab-bump');
  };
  React.useEffect(() => Store.subscribe((newItems) => {
    setItems(newItems);
    const newCount = newItems.reduce((s, i) => s + i.qty, 0);
    if (newCount > prevCountRef.current) { bumpFab(); playAddSound(); }
    prevCountRef.current = newCount;
  }), []);
  const total = items.reduce((s,i) => s + i.price * i.qty, 0);
  const matchedPromo = PROMO_CODES.find(p => new RegExp('\\b' + p.code + '\\b', 'i').test(form.notes));
  const promoApplied = !!matchedPromo;
  const discount = promoApplied ? Math.round(total * matchedPromo.pct) : 0;
  const deliveryFee = fulfillment === 'delivery' && form.compound ? (DELIVERY_FEES[form.compound] ?? DEFAULT_DELIVERY_FEE) : 0;
  const finalTotal = total - discount + deliveryFee;
  const count = items.reduce((s,i) => s + i.qty, 0);
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  const inputStyle = { width: '100%', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border-hairline-soft)', fontFamily: 'var(--font-body)', fontSize: 15, background: '#fff', color: 'var(--ink-black)', marginTop: 6 };
  const labelStyle = { fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 13, color: 'var(--text-muted-on-light)', display: 'block' };
  const isFirstNameValid = form.firstName.trim().length >= 2;
  const isLastNameValid = form.lastName.trim().length >= 2;
  const isPhoneValid = /^[0-9]{11}$/.test(form.phone.trim());
  const isAddressValid = form.address.trim().length >= 5;
  const isCompoundValid = form.compound.trim().length > 0;
  const isPickupTimeValid = form.pickupTime.trim().length >= 2;
  const isFulfillmentValid = fulfillment === 'delivery' ? (isAddressValid && isCompoundValid) : isPickupTimeValid;
  const canContinue = isFirstNameValid && isLastNameValid && isPhoneValid && isFulfillmentValid;
  const invalidStyle = (touched, valid) => ({ ...inputStyle, ...(touched && !valid ? { border: '1px solid var(--brand-red)', outlineColor: 'var(--brand-red)' } : {}) });
  const firstNameInputStyle = invalidStyle(form.firstName, isFirstNameValid);
  const lastNameInputStyle = invalidStyle(form.lastName, isLastNameValid);
  const phoneInputStyle = invalidStyle(form.phone, isPhoneValid);
  const addressInputStyle = invalidStyle(form.address, isAddressValid);
  const compoundInputStyle = invalidStyle(true, isCompoundValid);
  const pickupTimeInputStyle = invalidStyle(form.pickupTime, isPickupTimeValid);
  const errorText = (msg) => <div style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: 'var(--brand-red)', marginTop: 4 }}>{msg}</div>;
  const cashLabel = fulfillment === 'delivery' ? t('cart.cashOnDelivery') : t('cart.cashOnPickup');
  const paymentMethodLabel = paymentMethod === 'instapay' ? `InstaPay (${INSTAPAY_NUMBER})` : (fulfillment === 'delivery' ? 'Cash on delivery' : 'Cash on pickup');
  const buildOrderMessage = (ref) => {
    const lines = [`New order ${ref}`, ''];
    items.forEach(i => {
      lines.push(`${i.qty}x ${i.name} — ${i.price * i.qty} EGP`);
      if (i.extras && i.extras.length > 0) lines.push(`   + ${i.extras.map(e => e.name).join(', ')}`);
    });
    if (promoApplied || deliveryFee > 0) {
      lines.push('', `Subtotal: ${total} EGP`);
      if (promoApplied) lines.push(`Promo ${matchedPromo.code} (-${Math.round(matchedPromo.pct * 100)}%): -${discount} EGP`);
      if (deliveryFee > 0) lines.push(`Delivery fee (${form.compound}): +${deliveryFee} EGP`);
      lines.push(`Total: ${finalTotal} EGP`, '');
    } else {
      lines.push('', `Total: ${total} EGP`, '');
    }
    lines.push(`Name: ${form.firstName} ${form.lastName}`);
    lines.push(`Phone: ${form.phone}`);
    if (fulfillment === 'delivery') { lines.push(`Delivery to: ${form.address}`); lines.push(`Compound: ${form.compound}`); }
    else { lines.push(`Pickup at: ${form.pickupLocation}`); lines.push(`Pickup time: ${form.pickupTime}`); }
    lines.push(`Payment: ${paymentMethodLabel}`);
    if (form.notes) lines.push(`Notes: ${form.notes}`);
    if (lang === 'ar') lines.push('', '(Ordered via Arabic site)');
    return lines.join('\n');
  };
  const pendingRef = orderRef || 'MG-PENDING';
  const orderUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(buildOrderMessage(pendingRef))}`;
  const goToPayment = () => {
    setOrderRef(newOrderRef());
    setStep('payment');
  };
  const logOrderToServer = (ref) => {
    try {
      const payload = {
        orderId: ref,
        dateTime: new Date().toISOString(),
        customerName: `${form.firstName} ${form.lastName}`.trim(),
        phone: form.phone,
        items: items.map(i => ({ name: i.name, qty: i.qty, price: i.price, extras: (i.extras || []).map(e => e.name) })),
        subtotal: total,
        promoCode: promoApplied ? matchedPromo.code : '',
        discount,
        deliveryFee,
        total: finalTotal,
        fulfillment,
        address: form.address,
        compound: form.compound,
        pickupLocation: form.pickupLocation,
        pickupTime: form.pickupTime,
        paymentMethod: paymentMethodLabel,
        notes: form.notes,
        lang,
      };
      fetch(ORDER_LOG_ENDPOINT, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {});
    } catch (e) {}
  };
  const sendToPos = (ref) => {
    try {
      const now = Date.now();
      const isDelivery = fulfillment === 'delivery';
      const lines = items.map((i, n) => {
        const m = POS_ITEMS[i.slot] || [i.slot || 'item', i.name];
        const hm = i.half ? (POS_ITEMS[i.half.slot] || [i.half.slot, i.half.name]) : null; // half & half: ½ first + ½ second
        const nm = hm ? '\u00bd ' + m[1] + ' + \u00bd ' + hm[1] : m[1], sh = hm ? '\u00bd ' + (m[2] || m[1]) + ' + \u00bd ' + (hm[2] || hm[1]) : (m[2] || m[1]);
        return { key: ref + '-' + n, itemId: m[0], name: nm, short: sh, ...(hm ? { half: { itemId: hm[0], name: hm[1] } } : {}), size: (i.size && POS_SIZES[i.size.key]) || 'Regular',
          extras: (i.extras || []).map(e => ({ name: e.name, price: e.price })), note: '', qty: i.qty, unit: i.price, state: 'sent', firedAt: now };
      });
      if (form.notes.trim() && lines.length) lines[0].note = 'Order note: ' + form.notes.trim().slice(0, 280);
      const order = {
        id: ref, createdAt: now, firedAt: now, updatedAt: now, channel: 'website', status: 'kitchen', paid: false,
        customer: `${form.firstName} ${form.lastName}`.trim().slice(0, 80), phone: form.phone.trim().slice(0, 20),
        compound: isDelivery ? form.compound.slice(0, 80) : '', unit: isDelivery ? form.address.trim().slice(0, 200) : '',
        fulfillment, pickupTime: isDelivery ? '' : form.pickupTime.trim().slice(0, 40), notes: form.notes.trim().slice(0, 300),
        websitePayment: paymentMethod, promoCode: promoApplied ? matchedPromo.code : '', discount, deliveryFee, total: finalTotal, lang, lines,
      };
      return Promise.all([sendOrderToPos(order), alertPhones(order)]);
    } catch (e) { return Promise.resolve(); }
  };
  const sendOrder = () => { logOrderToServer(orderRef); return sendToPos(orderRef); };
  const showConfirmed = () => { setWhatsappUrl(orderUrl); setStep('confirmed'); Store.clear(); };
  const confirmOrder = () => { const sent = sendOrder(); showConfirmed(); return sent; };
  // On a phone, opening WhatsApp pauses this page at once, and anything still sending waits until the customer
  // comes back (the alert then arrives late). So first send the order to the kitchen and the Telegram alert and wait
  // until Telegram has them (the button says "Sending your order…", at most 6 s), then open WhatsApp.
  // On a computer the link opens a new tab as before.
  const [sending, setSending] = React.useState(false);
  const placeOrder = (e) => {
    const phone = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (!phone) { confirmOrder(); return; }
    e.preventDefault();
    if (sending) return; setSending(true);
    const url = orderUrl;
    Promise.race([sendOrder(), new Promise(r => setTimeout(r, 6000))]).then(() => { setSending(false); showConfirmed(); setTimeout(() => { window.location.href = url; }, 150); });
  };
  React.useEffect(() => { if (step === 'payment') tgWarm(); }, [step]);
  const resetAndClose = () => { setOpen(false); setStep('cart'); setOrderRef(null); setWhatsappUrl(null); setPaymentMethod('cash'); setForm({ firstName: '', lastName: '', phone: '', address: '', compound: '', pickupLocation: PICKUP_LOCATION, pickupTime: '', notes: '' }); };
  return (
    <div>
      <button ref={fabRef} onClick={() => setOpen(true)} onAnimationEnd={() => fabRef.current && fabRef.current.classList.remove('gz-cart-fab-bump')} aria-label={t('cart.openCart')} className="gz-cart-fab" style={{ position: 'fixed', bottom: 24, insetInlineEnd: 24, zIndex: 40, width: 62, height: 62, borderRadius: '50%', background: 'var(--gold-foil)', border: 'none', boxShadow: 'var(--shadow-card)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--ink-bordeaux-900)" strokeWidth="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
        {count > 0 && <span style={{ position: 'absolute', top: -4, insetInlineEnd: -4, background: 'var(--brand-red)', color: '#fff', fontSize: 12, fontWeight: 700, borderRadius: '50%', width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{count}</span>}
      </button>
      {open && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', justifyContent: 'flex-end' }}>
          <div onClick={resetAndClose} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.5)' }}></div>
          <div className="gz-cart-panel" style={{ position: 'relative', width: 420, maxWidth: '100vw', height: '100%', background: '#fff', overflowY: 'auto', padding: 28, boxShadow: dir === 'rtl' ? '8px 0 30px rgba(0,0,0,.25)' : '-8px 0 30px rgba(0,0,0,.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div className="gz-cart-title" style={{ fontFamily: 'var(--font-display)', fontSize: 26, color: 'var(--ink-black)' }}>{step === 'confirmed' ? t('cart.orderPlaced') : t('cart.yourOrder')}</div>
              <button onClick={resetAndClose} className="gz-cart-close" style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: 'var(--ink-black)' }}>&times;</button>
            </div>
            {step === 'cart' && (
              <div>
                {items.length === 0 && <div style={{ fontFamily: 'var(--font-body)', color: 'var(--text-muted-on-light)', padding: '40px 0', textAlign: 'center' }}>{t('cart.empty')}</div>}
                {items.map(item => (
                  <div key={item.cartKey || item.slot} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '14px 0', borderBottom: '1px solid var(--border-hairline-soft)' }}>
                    <div>
                      <div className="gz-cart-item-name" style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 15, color: 'var(--ink-black)', textTransform: 'capitalize' }}>{item.name}</div>
                      {item.extras && item.extras.length > 0 && (
                        <div style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: 'var(--text-muted-on-light)', marginTop: 2 }}>
                          + {item.extras.map(e => (lang === 'ar' ? (e.nameAr || e.name) : e.name)).join(', ')}
                        </div>
                      )}
                      <div className="gz-cart-item-price" style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: 'var(--text-muted-on-light)' }}>{item.price} {t('dish.priceUnit')}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button onClick={() => Store.setQty(item.cartKey || item.slot, item.qty - 1)} style={{ width: 26, height: 26, borderRadius: '50%', border: '1px solid var(--border-hairline-soft)', background: '#fff', color: 'var(--ink-black)', cursor: 'pointer' }}>−</button>
                      <span style={{ minWidth: 18, textAlign: 'center', fontFamily: 'var(--font-body)', fontWeight: 600 }}>{item.qty}</span>
                      <button onClick={() => Store.setQty(item.cartKey || item.slot, item.qty + 1)} style={{ width: 26, height: 26, borderRadius: '50%', border: '1px solid var(--border-hairline-soft)', background: '#fff', color: 'var(--ink-black)', cursor: 'pointer' }}>+</button>
                    </div>
                  </div>
                ))}
                {items.length > 0 && (
                  <div>
                    <div className="gz-cart-total" style={{ display: 'flex', justifyContent: 'space-between', padding: '18px 0', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 17, color: 'var(--ink-black)' }}>
                      <span>{t('cart.total')}</span><span>{total} {t('dish.priceUnit')}</span>
                    </div>
                    <button onClick={() => setStep('details')} style={{ width: '100%', padding: '14px', borderRadius: 10, border: 'none', background: 'var(--gold-foil)', color: 'var(--ink-bordeaux-900)', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>{t('cart.continue')}</button>
                  </div>
                )}
              </div>
            )}
            {step === 'details' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  {['delivery','pickup'].map(f => (
                    <button key={f} onClick={() => setFulfillment(f)} style={{ flex: 1, padding: '10px', borderRadius: 10, border: fulfillment === f ? '2px solid var(--gold-foil)' : '1px solid var(--border-hairline-soft)', background: fulfillment === f ? 'var(--gold-highlight)' : '#fff', color: 'var(--ink-black)', fontFamily: 'var(--font-body)', fontWeight: 700, textTransform: 'capitalize', cursor: 'pointer' }}>{t('cart.' + f)}</button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <label style={{ ...labelStyle, flex: 1 }}>{t('cart.firstName')}<input style={firstNameInputStyle} value={form.firstName} onChange={set('firstName')} placeholder={t('cart.firstName')} />
                    {form.firstName && !isFirstNameValid && errorText(t('cart.minTwoChars'))}
                  </label>
                  <label style={{ ...labelStyle, flex: 1 }}>{t('cart.familyName')}<input style={lastNameInputStyle} value={form.lastName} onChange={set('lastName')} placeholder={t('cart.familyName')} />
                    {form.lastName && !isLastNameValid && errorText(t('cart.minTwoChars'))}
                  </label>
                </div>
                <label style={labelStyle}>{t('cart.phone')}<input style={phoneInputStyle} value={form.phone} onChange={set('phone')} placeholder={t('cart.phonePlaceholder')} inputMode="numeric" maxLength={11} />
                  {form.phone && !isPhoneValid && errorText(t('cart.phoneInvalid'))}
                </label>
                {fulfillment === 'delivery' ? (
                  <React.Fragment>
                    <label style={labelStyle}>{t('cart.deliveryAddress')}<input style={addressInputStyle} value={form.address} onChange={set('address')} placeholder={t('cart.addressPlaceholder')} />
                      {form.address && !isAddressValid && errorText(t('cart.addressInvalid'))}
                    </label>
                    <label style={labelStyle}>{t('cart.compound')}
                      <select style={compoundInputStyle} value={form.compound} onChange={set('compound')}>
                        <option value="" disabled>{t('cart.selectCompound')}</option>
                        {COMPOUNDS.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                      {!isCompoundValid && errorText(t('cart.compoundInvalid'))}
                    </label>
                  </React.Fragment>
                ) : (
                  <React.Fragment>
                    <div>
                      <div style={labelStyle}>{t('cart.pickupLocation')}</div>
                      <div style={{ ...inputStyle, background: 'var(--gold-highlight)', color: 'var(--ink-black)', fontWeight: 700 }}>{PICKUP_LOCATION}</div>
                    </div>
                    <label style={labelStyle}>{t('cart.pickupTime')}<input style={pickupTimeInputStyle} value={form.pickupTime} onChange={set('pickupTime')} placeholder={t('cart.pickupTimePlaceholder')} />
                      {form.pickupTime && !isPickupTimeValid && errorText(t('cart.pickupTimeInvalid'))}
                    </label>
                  </React.Fragment>
                )}
                <label style={labelStyle}>{t('cart.notes')}<input style={inputStyle} value={form.notes} onChange={set('notes')} placeholder={t('cart.notesPlaceholder')} /></label>
                <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                  <button onClick={() => setStep('cart')} style={{ flex: 1, padding: '12px', borderRadius: 10, border: '1px solid var(--border-hairline-soft)', background: '#fff', color: 'var(--ink-black)', fontFamily: 'var(--font-body)', fontWeight: 700, cursor: 'pointer' }}>{t('cart.back')}</button>
                  <button disabled={!canContinue} onClick={goToPayment} style={{ flex: 2, padding: '12px', borderRadius: 10, border: 'none', background: !canContinue ? '#ddd' : 'var(--gold-foil)', color: 'var(--ink-bordeaux-900)', fontFamily: 'var(--font-body)', fontWeight: 700, cursor: !canContinue ? 'not-allowed' : 'pointer' }}>{t('cart.continueToPayment')}</button>
                </div>
              </div>
            )}
            {step === 'payment' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label style={labelStyle}>{t('cart.paymentMethod')}
                    <select style={inputStyle} value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}>
                      <option value="cash">{cashLabel}</option>
                      <option value="instapay">{t('cart.instapay')}</option>
                    </select>
                  </label>
                  {paymentMethod === 'instapay' && (
                    <div style={{ ...inputStyle, background: 'var(--gold-highlight)', color: 'var(--ink-black)', fontWeight: 700, textAlign: 'center', letterSpacing: '0.02em' }}>{INSTAPAY_NUMBER}</div>
                  )}
                </div>
                {promoApplied && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-body)', fontSize: 13, color: 'var(--brand-red)', fontWeight: 600 }}>
                    <span>{t('cart.promoApplied', { code: matchedPromo.code, pct: Math.round(matchedPromo.pct * 100) })}</span>
                    <span>−{discount} {t('dish.priceUnit')}</span>
                  </div>
                )}
                {deliveryFee > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-body)', fontSize: 13, color: 'var(--text-muted-on-light)' }}>
                    <span>{t('cart.deliveryFee')}</span>
                    <span>+{deliveryFee} {t('dish.priceUnit')}</span>
                  </div>
                )}
                <div className="gz-cart-total" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '10px 0', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 16, color: 'var(--ink-black)' }}>
                  <span>{t('cart.total')}</span>
                  <span>
                    {promoApplied && <span style={{ textDecoration: 'line-through', opacity: 0.5, fontWeight: 400, fontSize: 13, marginInlineEnd: 6 }}>{total} {t('dish.priceUnit')}</span>}
                    {finalTotal} {t('dish.priceUnit')}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button onClick={() => setStep('details')} style={{ flex: 1, padding: '12px', borderRadius: 10, border: '1px solid var(--border-hairline-soft)', background: '#fff', color: 'var(--ink-black)', fontFamily: 'var(--font-body)', fontWeight: 700, cursor: 'pointer' }}>{t('cart.back')}</button>
                  <a href={orderUrl} target="_blank" rel="noopener noreferrer" onClick={placeOrder} aria-busy={sending} style={{ flex: 2, padding: '12px', borderRadius: 10, border: 'none', opacity: sending ? 0.75 : 1, background: 'var(--gold-foil)', color: 'var(--ink-bordeaux-900)', fontFamily: 'var(--font-body)', fontWeight: 700, cursor: 'pointer', textAlign: 'center', textDecoration: 'none', display: 'inline-block' }}>{sending ? t('cart.sendingOrder') : t('cart.placeOrder')}</a>
                </div>
              </div>
            )}
            {step === 'confirmed' && (
              <div style={{ textAlign: 'center', padding: '30px 0' }}>
                <div style={{ position: 'relative', display: 'inline-block' }}>
                  <span className="gz-confirm-glow"></span>
                  <div className="gz-cart-emoji" style={{ fontSize: 44, position: 'relative', animation: 'gzChipIn .5s var(--ease-bounce) both' }}>📲</div>
                </div>
                <div className="gz-cart-confirm-main" style={{ fontFamily: 'var(--font-body)', fontSize: 16, color: 'var(--ink-black)', marginTop: 12 }}>
                  {t('cart.confirmMain', { namePart: form.firstName ? (lang === 'ar' ? ' يا ' + form.firstName : ', ' + form.firstName) : '', ref: orderRef })}
                </div>
                <div className="gz-cart-confirm-sub" style={{ fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--text-muted-on-light)', marginTop: 8 }}>
                  {fulfillment === 'delivery'
                    ? t('cart.confirmSubDelivery', { target: form.address || t('cart.confirmSubDeliveryFallback') })
                    : t('cart.confirmSubPickup', { target: form.pickupLocation || t('cart.confirmSubPickupFallback') })}
                </div>
                {whatsappUrl && (
                  <div className="gz-cart-confirm-sub" style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: 'var(--text-muted-on-light)', marginTop: 14 }}>
                    {t('cart.notOpened')} <a href={whatsappUrl} target="_blank" rel="noopener" style={{ color: 'var(--brand-red)', fontWeight: 700 }}>{t('cart.openWhatsapp')}</a>
                  </div>
                )}
                <button onClick={resetAndClose} style={{ marginTop: 24, padding: '12px 28px', borderRadius: 10, border: 'none', background: 'var(--gold-foil)', color: 'var(--ink-bordeaux-900)', fontFamily: 'var(--font-body)', fontWeight: 700, cursor: 'pointer' }}>{t('cart.done')}</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
window.GenZCart = GenZCart;
