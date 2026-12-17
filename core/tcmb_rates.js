/* TCMB gunluk kur bulteni (dovizli rezervasyon, Asama 2, kullanici 16.12.2026).
 * Saf modul: XML ayristirma, bulten adresi ve "tarihten onceki en yakin bulten" secimi.
 * Worker (scripts/fx_rates_worker.js) Node'da, istemci tarayicida kullanir. Ag islemi yapmaz.
 * Kur uydurulmaz: bulunamayan kur null'dur. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TcmbRates = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const CURRENCIES = Object.freeze(['EUR', 'USD', 'GBP']);
  // Hafta sonu ve tatil boyunca en fazla bu kadar gun geriye bakilir (bayram tatilleri 9 gune cikabilir).
  const MAX_LOOKBACK_DAYS = 10;

  const pad = n => String(n).padStart(2, '0');
  /** 2026-12-15 -> https://www.tcmb.gov.tr/kurlar/202612/15122026.xml */
  function bulletinUrl(isoDate) {
    const [y, m, d] = String(isoDate).split('-');
    return `https://www.tcmb.gov.tr/kurlar/${y}${m}/${d}${m}${y}.xml`;
  }

  function tag(block, name) {
    const m = new RegExp(`<${name}>\\s*([^<]*?)\\s*</${name}>`).exec(block);
    return m ? m[1] : '';
  }
  function positive(raw) {
    const n = Number(String(raw || '').trim());
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  /**
   * Bulten XML'i -> { bulletinDate: 'YYYY-MM-DD', rates: [{ currency, forexBuying, forexSelling }] }.
   * Yalniz EUR/USD/GBP; Unit 1 olmayan ya da alis kuru olmayan satir atlanir. Bicim tanınmazsa null.
   */
  function parseBulletin(xml) {
    const text = String(xml || '');
    const head = /<Tarih_Date\b[^>]*\bTarih="(\d{2})\.(\d{2})\.(\d{4})"/.exec(text);
    if (!head) return null;
    const bulletinDate = `${head[3]}-${head[2]}-${head[1]}`;
    const rates = [];
    const re = /<Currency\b[^>]*\bCurrencyCode="([A-Z]{3})"[^>]*>([\s\S]*?)<\/Currency>/g;
    let m;
    while ((m = re.exec(text))) {
      const currency = m[1];
      if (!CURRENCIES.includes(currency)) continue;
      if (Number(tag(m[2], 'Unit') || 1) !== 1) continue;
      const forexBuying = positive(tag(m[2], 'ForexBuying'));
      if (forexBuying === null) continue;
      rates.push({ currency, forexBuying, forexSelling: positive(tag(m[2], 'ForexSelling')) });
    }
    return { bulletinDate, rates };
  }

  function addDays(isoDate, days) {
    const t = Date.parse(isoDate + 'T00:00:00Z') + days * 86400000;
    return new Date(t).toISOString().slice(0, 10);
  }

  /**
   * Tarih icin kullanilacak kur: o tarihte ya da en fazla MAX_LOOKBACK_DAYS once yayimlanmis
   * en yeni bulten. rows: [{ bulletin_date, currency, forex_buying }]. Bulunamazsa null.
   */
  function pickRate(rows, currency, isoDate) {
    const cur = String(currency || '').toUpperCase();
    if (!CURRENCIES.includes(cur) || !/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ''))) return null;
    const from = addDays(isoDate, -MAX_LOOKBACK_DAYS);
    let best = null;
    (rows || []).forEach(r => {
      const d = String(r.bulletin_date || '');
      if (String(r.currency).toUpperCase() !== cur || d > isoDate || d < from) return;
      const rate = positive(r.forex_buying);
      if (rate !== null && (!best || d > best.bulletinDate)) best = { rate, bulletinDate: d };
    });
    return best;
  }

  return { CURRENCIES, MAX_LOOKBACK_DAYS, bulletinUrl, parseBulletin, pickRate, addDays };
});
