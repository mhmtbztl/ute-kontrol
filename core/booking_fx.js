/* Dovizli rezervasyon (kullanici 16.12.2026, Asama 1). Defter TL kalir: rezervasyonun
 * TL tutarlari bugunku alanlarda durur, doviz girdisi financial_details.input.fx icinde.
 * Bu modul yalniz hesaplar; ekrana dokunmaz. Kur uydurulmaz: gecersiz kur null'dur. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BookingFx = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const CURRENCIES = Object.freeze(['TRY', 'EUR', 'USD', 'GBP']);
  const FOREIGN = Object.freeze(['EUR', 'USD', 'GBP']);
  const SYMBOLS = Object.freeze({ TRY: '₺', EUR: '€', USD: '$', GBP: '£' });

  const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

  function isForeign(currency) { return FOREIGN.includes(String(currency || '').toUpperCase()); }

  /** "36,85" ya da 36.85 -> 36.85; bos, sifir, negatif ya da 1000 ustu -> null. */
  function parseRate(value) {
    const raw = String(value ?? '').trim().replace(',', '.');
    if (raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 && n <= 1000 ? Math.round(n * 1e6) / 1e6 : null;
  }

  function toTl(amount, rate) { return round2(Number(amount) * Number(rate)); }

  // Form para birimindeki tutar alanlari TL'ye cevrilir. Temizlik maliyeti (personel)
  // TL'dir ve cevrilmez. Oranlar (komisyon %) ve 'all'/'none' secimleri degismez.
  const MONEY_FIELDS = ['amount', 'cleanFee', 'discount', 'commission', 'paymentCommission', 'netAmount'];
  function scaleValue(value, rate) {
    if (value === '' || value === null || value === undefined) return value;
    const n = Number(value);
    return Number.isFinite(n) ? toTl(n, rate) : value;
  }
  function scaleFinanceInput(input, rate) {
    const out = JSON.parse(JSON.stringify(input || {}));
    MONEY_FIELDS.forEach(key => { if (key in out) out[key] = scaleValue(out[key], rate); });
    if (Array.isArray(out.extras)) out.extras = out.extras.map(e => ({ ...e, amount: scaleValue(e.amount, rate) }));
    const tax = out.tax;
    if (tax && typeof tax === 'object') {
      ['vat', 'accommodation'].forEach(key => {
        const t = tax[key];
        if (!t || typeof t !== 'object') return;
        ['amount', 'cleaningAmount'].forEach(f => { if (f in t) t[f] = scaleValue(t[f], rate); });
        ['platformCollected', 'businessLiability'].forEach(f => {
          if (f in t && !['all', 'none', ''].includes(t[f])) t[f] = scaleValue(t[f], rate);
        });
      });
    }
    delete out.fx;
    return out;
  }

  /** Rezervasyonun doviz bilgisi (financial_details.input.fx); TL rezervasyonda null. */
  function bookingFxOf(booking) {
    const fd = booking && (booking.financialDetails || booking.financial_details);
    const fx = fd && fd.input && fd.input.fx;
    if (!fx || !isForeign(fx.currency) || !(Number(fx.rate) > 0)) return null;
    return fx;
  }

  /**
   * Dovizli tahsilat: kalan DOVIZ uzerinden (kur oynadi diye misafir sahte borclu
   * gorunmez). TL odeme (currency yok) rezervasyon kuruyla dovize cevrilir.
   * Kur farki = odemelerin TL'si − ayni dovizin rezervasyon kurundaki TL'si.
   */
  function collection(fx, payments, cancelled) {
    const rate = Number(fx.rate);
    const cur = String(fx.currency).toUpperCase();
    let collected = 0, collectedTl = 0;
    (payments || []).forEach(p => {
      const tl = Number(p.amount) || 0;
      collectedTl += tl;
      collected += String(p.currency || '').toUpperCase() === cur && Number(p.original_amount) > 0
        ? Number(p.original_amount) : tl / rate;
    });
    collected = round2(collected);
    collectedTl = round2(collectedTl);
    const due = cancelled ? null : round2(Number(fx.due) || 0);
    const remaining = due === null ? null : round2(Math.max(0, due - collected));
    return {
      currency: cur, rate, due, collected, remaining,
      overpaid: due === null ? 0 : round2(Math.max(0, collected - due)),
      collectedTl,
      remainingTl: remaining === null ? null : toTl(remaining, rate),
      // Odeme odeme toplanir (paymentFxDiff): Finans'taki donem toplamiyla kurusu kurusuna ayni.
      fxDiff: round2((payments || []).reduce((t, p) => t + paymentFxDiff(p, fx), 0))
    };
  }

  /**
   * Tek odemenin kur farki (Asama 3, kullanici 17.12.2026). Fark odeme gununde
   * gerceklesir: odemenin TL'si − ayni dovizin rezervasyon kurundaki TL'si.
   * TL odeme ya da rezervasyondan farkli dovizle odeme fark uretmez (collection ile ayni kural).
   */
  function paymentFxDiff(payment, fx) {
    if (!payment || !fx || !(Number(fx.rate) > 0)) return 0;
    const cur = String(fx.currency).toUpperCase();
    const orig = Number(payment.original_amount);
    if (String(payment.currency || '').toUpperCase() !== cur || !(orig > 0)) return 0;
    return round2((Number(payment.amount) || 0) - toTl(orig, Number(fx.rate)));
  }

  /**
   * Donemin kur farki: odeme tarihine (paid_on) gore secilen dovizli odemelerin
   * farklari. Kazanc ve kayip ayri toplanir; ciroya ve kara girmez.
   * Rezervasyonu ya da rezervasyon kuru bulunamayan dovizli odemede fark uydurulmaz, ayri sayilir.
   */
  function periodFxDiff(payments, bookings, from, to) {
    const byId = new Map();
    (bookings || []).forEach(b => { if (b && b.id != null) byId.set(String(b.id), b); });
    let gain = 0, loss = 0, unknown = 0;
    const items = [];
    (payments || []).forEach(p => {
      const date = String((p && p.paid_on) || '');
      if (!date || (from && date < from) || (to && date > to)) return;
      if (!isForeign(p.currency) || !(Number(p.original_amount) > 0)) return;
      const booking = byId.get(String(p.booking_id)) || null;
      const fx = booking ? bookingFxOf(booking) : null;
      if (!fx) { unknown += 1; return; }
      const diff = paymentFxDiff(p, fx);
      if (diff > 0) gain += diff; else loss += diff;
      items.push({ payment: p, booking, currency: String(p.currency).toUpperCase(), original: Number(p.original_amount),
        paymentRate: Number(p.fx_rate) || null, bookingRate: Number(fx.rate), amount: Number(p.amount) || 0, diff });
    });
    items.sort((a, b) => String(a.payment.paid_on).localeCompare(String(b.payment.paid_on)));
    gain = round2(gain); loss = round2(loss);
    return { total: round2(gain + loss), gain, loss, count: items.length, unknown, items };
  }

  function format(amount, currency) {
    if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) return '—';
    const cur = String(currency || 'TRY').toUpperCase();
    const n = Number(amount).toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return cur === 'TRY' ? `${n} TL` : `${n} ${SYMBOLS[cur] || cur}`;
  }

  function formatRate(rate) {
    return Number(rate).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }

  return { CURRENCIES, FOREIGN, SYMBOLS, isForeign, parseRate, toTl, round2, scaleFinanceInput, bookingFxOf, collection, paymentFxDiff, periodFxDiff, format, formatRate };
});
