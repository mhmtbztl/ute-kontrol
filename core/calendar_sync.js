/**
 * Takvim esitleme (kullanici 21.12.2026, phase143). Saf modul (Node + tarayici).
 *
 * Worker her mulkun Google Takvim gizli adresini okur ve metni
 * calendar_feeds.ics_text'e yazar. Istemci bu modulle:
 *   - takvim metinlerini ice aktarma kaynagina cevirir ve baslangic tarihinden
 *     (import_from) ONCE girisi olan etkinlikleri hic almaz,
 *   - "Kontrol et" listesini kurar: takvimde degismis, eklenemeyen (belirsiz)
 *     ve takvimden silinmis/iptal edilmis rezervasyonlar. Hicbiri
 *     kendiliginden uygulanmaz (kullanici karari).
 * Yazma bu modulde yoktur: yeni etkinlikler bugunku ice aktarma yolundan
 * (applyImportedData) gecer.
 */
(function (root) {
  'use strict';

  // phase143 CHECK ile ayni desen: worker baska sunucuya istek atmaz.
  const FEED_URL_RE = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[A-Za-z0-9%._@+-]+\/(private-[A-Za-z0-9]+|public)\/basic\.ics$/;
  const STALE_MINUTES = 90;

  function normalizeFeedUrl(url) {
    let s = String(url || '').trim();
    // Google bazen "webcal://" ya da "http://" gosterir; ayni adrestir.
    s = s.replace(/^webcal:\/\//i, 'https://').replace(/^http:\/\//i, 'https://');
    return s;
  }

  function isFeedUrl(url) {
    const s = normalizeFeedUrl(url);
    return s.length <= 1000 && FEED_URL_RE.test(s);
  }

  /** Adresi ekranda gizler: anahtar kismi gosterilmez. */
  function maskFeedUrl(url) {
    const s = String(url || '');
    const m = /\/calendar\/ical\/([^/]+)\/(private-[A-Za-z0-9]+|public)\//.exec(s);
    if (!m) return s ? 'kayıtlı adres' : '';
    const id = decodeURIComponent(m[1]);
    const shortId = id.length > 18 ? id.slice(0, 8) + '…' + id.slice(-8) : id;
    return m[2] === 'public' ? `${shortId} · herkese açık adres` : `${shortId} · gizli adres`;
  }

  function isIsoDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }

  /**
   * Bir takvimin ice aktarma kaynagi. Baslangic tarihinden once girisi olan
   * (ve tarihi okunamayan) etkinlik kaynaga hic girmez. codes: takvimdeki
   * TUM etkinliklerin rezervasyon kodlari (silinmis etkinlik denetimi icin).
   */
  function feedSource(feed, property, ical, options = {}) {
    const src = ical.toImportSource(feed.ics_text || '', {
      property: property ? property.name : '',
      channels: options.channels,
      properties: options.properties
    });
    // Baslangic tarihi yoksa hicbir etkinlik alinmaz (tarih uydurulmaz).
    const from = isIsoDate(feed.import_from) ? feed.import_from : null;
    const codes = new Set(src.rows.map(r => r.Kod).filter(Boolean));
    const rows = src.rows
      .filter(r => from && isIsoDate(r['Giriş Tarihi']) && r['Giriş Tarihi'] >= from)
      .map(r => Object.assign({}, r, { __ical: Object.assign({}, r.__ical, { feedId: feed.id }) }));
    return Object.assign({}, src, { rows, fileName: property ? property.name : 'takvim', codes, importFrom: from });
  }

  /** Okunabilir takvimler: etkin, metni var, son okuma basarili. */
  function readableFeeds(feeds) {
    return (feeds || []).filter(f => f && f.is_active !== false && f.ics_text && f.last_status !== 'ERROR');
  }

  function reviewKey(item) {
    if (item.kind === 'REMOVED') return `R:${item.code}:${item.checkIn}:${item.checkOut}`;
    return `${item.kind === 'CHANGED' ? 'C' : 'U'}:${item.code || ''}:${item.checkIn || ''}:${item.checkOut || ''}:${item.gross === null || item.gross === undefined ? '' : item.gross}`;
  }

  /**
   * "Kontrol et" listesi.
   * groups: groupImport'un icalGroups'u (yalniz takvim satirlari).
   * rowsByNum: rowNum -> kaynak satiri (feedId ve kod icin).
   * feedSources: [{ feed, property, codes, importFrom }]
   * bookings: appData.bookings ({ id, propertyId, checkIn, checkOut, status, guest, gross, bookingCode|code })
   */
  function reviewItems({ groups, rowsByNum, feedSources, bookings }) {
    const out = [];
    const dismissed = new Map();
    (feedSources || []).forEach(fs => dismissed.set(fs.feed.id, new Set(Array.isArray(fs.feed.dismissed_reviews) ? fs.feed.dismissed_reviews : [])));
    const feedOf = rowNum => {
      const raw = rowsByNum && rowsByNum.get(rowNum);
      return raw && raw.__ical ? raw.__ical.feedId : null;
    };
    const push = item => {
      item.key = reviewKey(item);
      const d = dismissed.get(item.feedId);
      if (d && d.has(item.key)) return;
      out.push(item);
    };
    ['CHANGED', 'UNCLEAR'].forEach(kind => {
      ((groups && groups[kind]) || []).forEach(x => {
        const raw = rowsByNum && rowsByNum.get(x.rowNum);
        push({
          kind, feedId: feedOf(x.rowNum), villa: x.villa, guest: x.guest, checkIn: x.checkIn, checkOut: x.checkOut,
          gross: x.gross, reason: x.reason, bookingId: x.matchId || null, code: raw ? raw.Kod : ''
        });
      });
    });
    (feedSources || []).forEach(fs => {
      const propId = fs.property && fs.property.id;
      if (!propId || !fs.codes || fs.codes.size === 0) return; // bos takvim: "hepsi silindi" denmez
      (bookings || []).forEach(b => {
        const code = String(b.bookingCode || b.code || b.booking_code || '');
        if (!code.startsWith('TAKVIM-')) return;
        if ((b.propertyId || b.property_id) !== propId) return;
        if (String(b.status || '').toUpperCase() === 'CANCELLED') return;
        const checkIn = String(b.checkIn || b.check_in || '').slice(0, 10);
        if (!fs.importFrom || !(checkIn >= fs.importFrom)) return;
        if (fs.codes.has(code)) return;
        push({
          kind: 'REMOVED', feedId: fs.feed.id, villa: fs.property.name, guest: b.guest || b.guest_name || '',
          checkIn, checkOut: String(b.checkOut || b.check_out || '').slice(0, 10), gross: Number(b.gross),
          reason: 'Takvimde artık yok (silinmiş ya da iptal edilmiş). LexBnB\'de hâlâ duruyor.',
          bookingId: b.id, code
        });
      });
    });
    return out.sort((a, b) => String(a.checkIn).localeCompare(String(b.checkIn)));
  }

  /** Takvimin okunma durumu, kullanicinin dilinde. */
  function feedStatus(feed, nowMs) {
    if (!feed) return { level: 'none', text: '' };
    if (feed.is_active === false) return { level: 'off', text: 'Kapalı' };
    if (!feed.last_fetched_at) return { level: 'wait', text: 'Henüz okunmadı (birkaç dakika içinde okunur)' };
    const ago = Math.max(0, Math.round(((nowMs || Date.now()) - Date.parse(feed.last_fetched_at)) / 60000));
    const when = ago < 1 ? 'az önce' : ago < 60 ? `${ago} dk önce` : ago < 1440 ? `${Math.round(ago / 60)} saat önce` : `${Math.round(ago / 1440)} gün önce`;
    if (feed.last_status === 'ERROR') return { level: 'error', text: `Okunamadı (${when}): ${feed.last_error || 'bilinmeyen hata'}` };
    if (ago > STALE_MINUTES) return { level: 'stale', text: `Son okuma ${when}; eşitleme gecikiyor` };
    return { level: 'ok', text: `Son okuma ${when}` };
  }

  const api = { FEED_URL_RE, normalizeFeedUrl, isFeedUrl, maskFeedUrl, feedSource, readableFeeds, reviewItems, reviewKey, feedStatus };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.CalendarSync = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
