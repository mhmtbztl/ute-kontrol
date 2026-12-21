/**
 * Takvim esitleme worker'i (phase143). Her etkin takvimin Google gizli iCal
 * adresini indirir ve metni calendar_feeds.ics_text'e yazar. REZERVASYON
 * YAZMAZ: yeni etkinlikler istemcide bugunku ice aktarma yolundan gecer.
 *
 * Yalniz Google Takvim adresine istek atilir (adres deseni hem burada hem
 * veritabani CHECK'inde; yonlendirme sonrasi adres de denetlenir). Hata
 * takvimin satirina yazilir, diger takvimler etkilenmez.
 */
'use strict';

const crypto = require('crypto');
const CalendarSync = require('./calendar_sync.js');
const IcalBookingImport = require('./ical_booking_import.js');

const MAX_BYTES = 5 * 1024 * 1024;

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function friendlyHttpError(status) {
  if (status === 404 || status === 410) return 'Google bu adresi tanımıyor (404). Gizli adres sıfırlanmış olabilir; yenisini Ayarlar\'a yapıştırın.';
  if (status === 401 || status === 403) return `Google erişimi reddetti (${status}). Gizli adresi yeniden kopyalayın.`;
  if (status === 429) return 'Google çok sık istek dedi (429); bir sonraki turda yeniden denenecek.';
  return `Google yanıtı ${status}; bir sonraki turda yeniden denenecek.`;
}

/** Tek takvimi indirir. Donus: { ok, text } ya da { ok:false, error }. */
async function fetchFeed(url, { fetchImpl, timeoutMs = 20000 } = {}) {
  const target = CalendarSync.normalizeFeedUrl(url);
  if (!CalendarSync.isFeedUrl(target)) return { ok: false, error: 'Adres Google Takvim iCal adresi değil.' };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(target, { redirect: 'follow', signal: ctrl ? ctrl.signal : undefined, headers: { Accept: 'text/calendar' } });
    if (res.url) {
      let host = '';
      try { host = new URL(res.url).hostname; } catch (e) { host = ''; }
      if (host && host !== 'calendar.google.com') return { ok: false, error: 'Google başka bir adrese yönlendirdi; okunmadı.' };
    }
    if (!res.ok) return { ok: false, error: friendlyHttpError(res.status) };
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) return { ok: false, error: 'Takvim 5 MB\'tan büyük; okunmadı.' };
    if (!IcalBookingImport.isIcs(text)) return { ok: false, error: 'Adres takvim dosyası döndürmedi.' };
    return { ok: true, text };
  } catch (e) {
    const aborted = e && (e.name === 'AbortError' || /abort/i.test(String(e.message)));
    return { ok: false, error: aborted ? 'Google zamanında yanıt vermedi; yeniden denenecek.' : 'Bağlantı kurulamadı; yeniden denenecek.' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Etkin takvimlerin hepsini bir kez okur. client: service_role Supabase istemcisi.
 * Donus: { checked, changed, unchanged, failed }.
 */
async function syncCalendarFeeds(client, { fetchImpl = globalThis.fetch, now = () => new Date(), limit = 500, timeoutMs } = {}) {
  const { data: feeds, error } = await client.from('calendar_feeds')
    .select('id, feed_url, ics_hash')
    .eq('is_active', true)
    .order('last_fetched_at', { ascending: true, nullsFirst: true })
    .limit(limit);
  if (error) throw error;
  const summary = { checked: 0, changed: 0, unchanged: 0, failed: 0 };
  for (const feed of feeds || []) {
    summary.checked++;
    const at = now().toISOString();
    const r = await fetchFeed(feed.feed_url, { fetchImpl, timeoutMs });
    let patch;
    if (!r.ok) {
      summary.failed++;
      patch = { last_fetched_at: at, last_status: 'ERROR', last_error: String(r.error).slice(0, 500) };
    } else {
      const hash = sha256(r.text);
      patch = { last_fetched_at: at, last_status: 'OK', last_error: null };
      if (hash !== feed.ics_hash) {
        summary.changed++;
        Object.assign(patch, { ics_text: r.text, ics_hash: hash, last_changed_at: at });
      } else summary.unchanged++;
    }
    const upd = await client.from('calendar_feeds').update(patch).eq('id', feed.id);
    if (upd.error) throw upd.error;
  }
  return summary;
}

module.exports = { syncCalendarFeeds, fetchFeed, friendlyHttpError, sha256, MAX_BYTES };
