(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BookingPaymentEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const KIND_LABELS = Object.freeze({ DEPOSIT: 'Kapora', INTERIM: 'Ara ödeme', BALANCE: 'Kalan' });
  const METHOD_LABELS = Object.freeze({ CASH: 'Nakit', BANK_TRANSFER: 'Havale/EFT', CARD: 'Kart', OTA: 'OTA', OTHER: 'Diğer' });

  function kindLabel(kind) { return KIND_LABELS[kind] || '—'; }
  function methodLabel(method) { return METHOD_LABELS[method] || '—'; }
  function totalCollections(payments, from, to) {
    return (payments || []).reduce((sum, item) => {
      const date = String(item.paid_on || '');
      return date >= from && date <= to ? sum + (Number(item.amount) || 0) : sum;
    }, 0);
  }

  // Tahsilatin yonteme gore dagilimi (kullanici 16.12.2026): rezervasyon listesi,
  // rezervasyon ozeti ve Finans → Gelirler ayni dagilimi buradan okur. Yontemi
  // girilmemis odeme "Yöntem belirtilmedi" olarak ayri satirdir; tahmin edilmez.
  // from/to verilirse odeme tarihine (paid_on) gore suzulur. Siralama: tutar azalan.
  function collectionsByMethod(payments, from, to) {
    const groups = new Map();
    let total = 0, count = 0;
    (payments || []).forEach(item => {
      const date = String(item.paid_on || '');
      if (from && date < from) return;
      if (to && date > to) return;
      const amount = Number(item.amount) || 0;
      const key = METHOD_LABELS[item.method] ? item.method : null;
      const g = groups.get(key) || { method: key, label: key ? METHOD_LABELS[key] : 'Yöntem belirtilmedi', amount: 0, count: 0 };
      g.amount += amount; g.count += 1;
      groups.set(key, g);
      total += amount; count += 1;
    });
    const rows = [...groups.values()].map(g => ({ ...g, amount: Math.round(g.amount * 100) / 100 }))
      .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label, 'tr'));
    return { total: Math.round(total * 100) / 100, count, rows };
  }

  // Donemde alinan tahsilatin konaklamaya gore dagilimi (kullanici 17.12.2026: "ne zamana
  // kadar oldugu belli olmali, ay ay ayrilmali"). Odeme yine TARIHINE (paid_on) gore secilir;
  // her odeme ait oldugu rezervasyonun konaklamasina gore etiketlenir:
  //   current = konaklamanin gecelerinden biri aralikta (giris <= bitis ve cikis > baslangic)
  //   future  = giris araliktan sonra (ileri tarihli rezervasyonun kaporasi)
  //   past    = cikis aralik baslangicindan once ya da ayni gun (gecmis konaklamanin bakiyesi)
  //   unknown = rezervasyon listede yok (silinmis ya da yuklenmemis); tahmin edilmez.
  // Toplam totalCollections ile birebir aynidir; yeni bir para hesabi yoktur.
  const RELATION_LABELS = Object.freeze({
    current: 'Bu dönemin konaklamaları', future: 'İleri tarihli konaklamalar (kapora)',
    past: 'Geçmiş konaklamalar', unknown: 'Rezervasyonu bulunamayan'
  });
  const RELATION_ORDER = ['current', 'future', 'past', 'unknown'];
  const round2 = n => Math.round(n * 100) / 100;

  function stayRelation(booking, from, to) {
    if (!booking) return 'unknown';
    const checkIn = String(booking.checkIn || booking.check_in || '');
    const checkOut = String(booking.checkOut || booking.check_out || '') || checkIn;
    if (!checkIn) return 'unknown';
    if (to && checkIn > to) return 'future';
    if (from && checkOut <= from && checkIn < from) return 'past';
    return 'current';
  }

  function collectionsByStay(payments, bookings, from, to) {
    const byId = new Map();
    (bookings || []).forEach(b => { if (b && b.id != null) byId.set(String(b.id), b); });
    const buckets = {};
    RELATION_ORDER.forEach(k => { buckets[k] = { relation: k, label: RELATION_LABELS[k], amount: 0, count: 0 }; });
    const months = new Map();
    const items = [];
    let total = 0;
    (payments || []).forEach(p => {
      const date = String(p.paid_on || '');
      if (!date || (from && date < from) || (to && date > to)) return;
      const amount = Number(p.amount) || 0;
      const booking = byId.get(String(p.booking_id)) || null;
      const relation = stayRelation(booking, from, to);
      const stayMonth = booking ? String(booking.checkIn || booking.check_in || '').slice(0, 7) || null : null;
      const payMonth = date.slice(0, 7);
      total += amount;
      buckets[relation].amount += amount; buckets[relation].count += 1;
      const m = months.get(payMonth) || { month: payMonth, amount: 0, count: 0, stays: new Map() };
      m.amount += amount; m.count += 1;
      const sKey = stayMonth || '—';
      const s = m.stays.get(sKey) || { stayMonth, relation, amount: 0, count: 0, payments: [] };
      s.amount += amount; s.count += 1; s.payments.push(p);
      m.stays.set(sKey, s);
      months.set(payMonth, m);
      items.push({ payment: p, booking, relation, stayMonth, amount });
    });
    const byPaymentMonth = [...months.values()].sort((a, b) => a.month.localeCompare(b.month)).map(m => ({
      month: m.month, amount: round2(m.amount), count: m.count,
      stays: [...m.stays.values()].map(s => ({ stayMonth: s.stayMonth, relation: s.relation, amount: round2(s.amount), count: s.count,
        methods: collectionsByMethod(s.payments).rows }))
        // Bilinmeyen konaklama ayi en sona; digerleri takvim sirasiyla.
        .sort((a, b) => (a.stayMonth ? 0 : 1) - (b.stayMonth ? 0 : 1) || String(a.stayMonth).localeCompare(String(b.stayMonth)))
    }));
    items.sort((a, b) => String(a.payment.paid_on).localeCompare(String(b.payment.paid_on))
      || String(a.payment.created_at || '').localeCompare(String(b.payment.created_at || '')));
    return {
      total: round2(total), count: items.length, from: from || null, to: to || null,
      buckets: RELATION_ORDER.map(k => ({ ...buckets[k], amount: round2(buckets[k].amount) })),
      byPaymentMonth, items
    };
  }

  return { KIND_LABELS, METHOD_LABELS, RELATION_LABELS, kindLabel, methodLabel, totalCollections, collectionsByMethod, stayRelation, collectionsByStay };
});
