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

  /** Dovizli kayit doviz tutariyla anahtarlanir: gunluk kur degisince "Yoksay" bozulmaz. */
  function isDismissed(set, item) {
    if (!set) return false;
    if (set.has(reviewKey(item))) return true;
    // Doviz destegi oncesi yoksayilan kayit (U:…:957.14) yeniden sorulmaz.
    return !!(item.fx && set.has(`U:${item.code || ''}:${item.checkIn || ''}:${item.checkOut || ''}:${item.fx.gross === null ? '' : item.fx.gross}`));
  }

  function reviewKey(item) {
    if (item.fx) item = Object.assign({}, item, { gross: item.fx.gross === null ? null : item.fx.gross + item.fx.currency });
    if (item.kind === 'REMOVED') return `R:${item.code}:${item.checkIn}:${item.checkOut}`;
    if (item.kind === 'CONFLICT') return `X:${item.pair}`;
    return `${item.kind === 'CHANGED' ? 'C' : item.kind === 'NEW' ? 'N' : 'U'}:${item.code || ''}:${item.checkIn || ''}:${item.checkOut || ''}:${item.gross === null || item.gross === undefined ? '' : item.gross}`;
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
      if (isDismissed(d, item)) return;
      out.push(item);
    };
    ['NEW', 'CHANGED', 'UNCLEAR'].forEach(kind => {
      ((groups && groups[kind]) || []).forEach(x => {
        const raw = rowsByNum && rowsByNum.get(x.rowNum);
        push({
          kind, feedId: feedOf(x.rowNum), villa: x.villa, guest: x.guest, checkIn: x.checkIn, checkOut: x.checkOut,
          gross: x.gross, fx: x.fx, grossText: x.grossText, reason: x.reason, bookingId: x.matchId || null, code: raw ? raw.Kod : ''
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

  /**
   * Kullanicinin "Yoksay" dedigi yeni etkinlik eklenmez: NEW grubundan DISMISSED'e
   * tasinir ve satiri icalSkip olur (onizleme ve otomatik ekleme ayni kurali gorur).
   */
  function applyDismissed(result, rowsByNum, feeds) {
    const g = result && result.icalGroups;
    if (!g || !g.NEW) return;
    const dismissed = new Map((feeds || []).map(f => [f.id, new Set(Array.isArray(f.dismissed_reviews) ? f.dismissed_reviews : [])]));
    const out = [];
    g.NEW = g.NEW.filter(x => {
      const raw = rowsByNum.get(x.rowNum);
      const d = raw && raw.__ical && dismissed.get(raw.__ical.feedId);
      if (!d || !isDismissed(d, { kind: 'NEW', code: raw.Kod, checkIn: x.checkIn, checkOut: x.checkOut, gross: x.gross, fx: x.fx })) return true;
      out.push(x);
      return false;
    });
    g.DISMISSED = (g.DISMISSED || []).concat(out);
    const skip = new Set(out.map(x => x.rowNum));
    (result.validatedRows || []).forEach(v => { if (skip.has(v.rowNum)) { v.icalSkip = true; v.icalGroup = 'DISMISSED'; } });
  }

  /**
   * Rezervasyon cakismalari (kullanici 26.12.2026): ayni mulkte geceleri ortusen iki
   * kayit. LexBnB'deki aktif rezervasyonlar kendi aralarinda, takvim etkinlikleri kendi
   * aralarinda karsilastirilir; ikisi de LexBnB'deyse yalniz bir kez yazilir. Cikis gunu
   * baska girisle ayni olabilir. Bitmis konaklama listelenmez.
   */
  function conflictItems({ bookings, feedSources, properties, today, isBulk }) {
    const out = [], seen = new Set();
    const nameOf = new Map((properties || []).map(p => [p.id, p.name]));
    const feedOf = new Map((feedSources || []).map(fs => [fs.property.id, fs.feed]));
    const pairs = list => {
      const s = list.slice().sort((a, b) => a.checkIn.localeCompare(b.checkIn));
      const r = [];
      for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length && s[j].checkIn < s[i].checkOut; j++) r.push([s[i], s[j]]);
      return r;
    };
    const live = x => isIsoDate(x.checkIn) && isIsoDate(x.checkOut) && x.checkOut > x.checkIn && x.checkOut > today;
    const add = (propId, a, b) => {
      const feed = feedOf.get(propId);
      const pair = [a, b].map(x => `${x.ref}:${x.checkIn}:${x.checkOut}`).sort().join('|');
      const key = `X:${pair}`;
      if (seen.has(key)) return;
      seen.add(key);
      if (feed && Array.isArray(feed.dismissed_reviews) && feed.dismissed_reviews.includes(key)) return;
      out.push({
        kind: 'CONFLICT', key, pair, feedId: feed ? feed.id : '', villa: nameOf.get(propId) || '', guest: `${a.guest || '—'} / ${b.guest || '—'}`,
        checkIn: b.checkIn, checkOut: a.checkOut < b.checkOut ? a.checkOut : b.checkOut, gross: null, bookingId: a.bookingId || b.bookingId || null,
        reason: `Aynı geceler iki kayıtta: ${a.guest || '—'} (${a.checkIn} → ${a.checkOut}) ve ${b.guest || '—'} (${b.checkIn} → ${b.checkOut}).`
      });
    };
    const byProp = new Map();
    (bookings || []).forEach(b => {
      if (String(b.status || '').toUpperCase() === 'CANCELLED' || (typeof isBulk === 'function' && isBulk(b))) return;
      const x = {
        checkIn: String(b.checkIn || b.check_in || '').slice(0, 10), checkOut: String(b.checkOut || b.check_out || '').slice(0, 10),
        guest: b.guest || b.guest_name || '', bookingId: b.id, code: String(b.bookingCode || b.code || b.booking_code || '')
      };
      x.ref = x.code || String(b.id);
      const propId = b.propertyId || b.property_id;
      if (!propId || !live(x)) return;
      if (!byProp.has(propId)) byProp.set(propId, []);
      byProp.get(propId).push(x);
    });
    byProp.forEach((list, propId) => pairs(list).forEach(([a, b]) => add(propId, a, b)));
    (feedSources || []).forEach(fs => {
      const ledger = byProp.get(fs.property.id) || [];
      const list = (fs.rows || []).map(r => {
        const x = { checkIn: r['Giriş Tarihi'], checkOut: r['Çıkış Tarihi'], guest: r['Misafir Adı'], ref: r.Kod };
        const m = ledger.find(b => b.code === r.Kod) || ledger.find(b => b.checkIn === x.checkIn && b.checkOut === x.checkOut);
        x.bookingId = m ? m.bookingId : null;
        return x;
      }).filter(live);
      pairs(list).forEach(([a, b]) => {
        if (a.bookingId && b.bookingId && a.bookingId !== b.bookingId) return; // LexBnB ciftinde zaten var
        add(fs.property.id, a, b);
      });
    });
    return out.sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  }

  function escapeHtml(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  function shortDate(iso) { return isIsoDate(iso) ? `${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]}` : '—'; }

  /** Bugun ekraninin takvim bildirimi. Bos metin = soylenecek bir sey yok. */
  function noticeHtml({ pending, conflicts, review }) {
    const LIMIT = 5;
    const more = n => (n > LIMIT ? `<li>ve ${n - LIMIT} kayıt daha</li>` : '');
    const parts = [];
    if (pending.length) {
      parts.push(`<p class="calendar-notice__title">Takvimde olup LexBnB'de olmayan ${pending.length} rezervasyon var. Ekleyelim mi?</p>
        <ul>${pending.slice(0, LIMIT).map(x => `<li>${escapeHtml(x.villa)} · ${escapeHtml(x.guest || '—')} · ${escapeHtml(shortDate(x.checkIn))} – ${escapeHtml(shortDate(x.checkOut))}${x.grossText ? ' · ' + escapeHtml(x.grossText) : Number(x.gross) > 0 ? ' · ' + escapeHtml(Number(x.gross).toLocaleString('tr-TR', { maximumFractionDigits: 2 })) + ' TL' : ''}</li>`).join('')}${more(pending.length)}</ul>
        <button type="button" class="btn btn-primary btn-sm" data-onclick="previewCalendarFeeds()">Listeyi gör ve ekle</button>`);
    }
    if (conflicts.length) {
      parts.push(`<p class="calendar-notice__title calendar-notice__title--conflict">${conflicts.length} rezervasyon çakışması var</p>
        <ul>${conflicts.slice(0, LIMIT).map(x => `<li>${escapeHtml(x.villa)} · ${escapeHtml(x.guest)} · ortak geceler ${escapeHtml(shortDate(x.checkIn))} – ${escapeHtml(shortDate(x.checkOut))}</li>`).join('')}${more(conflicts.length)}</ul>`);
    }
    if (review.length) parts.push(`<p>${review.length} takvim kaydı size soruyor: tutarı ya da tarihi anlaşılmadı, değişti veya takvimden silindi.</p>`);
    if (!parts.length) return '';
    if (conflicts.length || review.length) parts.push(`<button type="button" class="btn btn-secondary btn-sm" data-onclick="goTo('settings:calendars')">Kontrol et</button>`);
    return parts.join('');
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

  const api = { FEED_URL_RE, normalizeFeedUrl, isFeedUrl, maskFeedUrl, feedSource, readableFeeds, reviewItems, reviewKey, applyDismissed, conflictItems, noticeHtml, feedStatus };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.CalendarSync = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
