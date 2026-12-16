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

  return { KIND_LABELS, METHOD_LABELS, kindLabel, methodLabel, totalCollections, collectionsByMethod };
});
