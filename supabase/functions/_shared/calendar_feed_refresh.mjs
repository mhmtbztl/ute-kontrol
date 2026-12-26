/**
 * Takvimleri simdi okur (kullanici 26.12.2026: LexBnB acilinca guncel olsun).
 * core/calendar_feed_worker.js ile ayni kurallar; zamanli worker yedek olarak kalir.
 * REZERVASYON YAZMAZ. Yalniz Google Takvim adresine istek atilir, yonlendirme izlenmez.
 */
export const FEED_URL_RE = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[A-Za-z0-9%._@+-]+\/(private-[A-Za-z0-9]+|public)\/basic\.ics$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BYTES = 5 * 1024 * 1024;
const MIN_INTERVAL_MS = 60 * 1000;

async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function readFeed(url, fetchImpl, timeoutMs = 15000) {
  if (!FEED_URL_RE.test(String(url || ''))) return { error: 'Adres Google Takvim iCal adresi değil.' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { redirect: 'manual', signal: ctrl.signal, headers: { Accept: 'text/calendar' } });
    if (res.status === 404 || res.status === 410) return { error: 'Google bu adresi tanımıyor (404). Gizli adres sıfırlanmış olabilir; yenisini Ayarlar\'a yapıştırın.' };
    if (!res.ok) return { error: `Google yanıtı ${res.status}; yeniden denenecek.` };
    const text = await res.text();
    if (new TextEncoder().encode(text).length > MAX_BYTES) return { error: 'Takvim 5 MB\'tan büyük; okunmadı.' };
    if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text)) return { error: 'Adres takvim dosyası döndürmedi.' };
    return { text };
  } catch (_e) {
    return { error: 'Google\'a ulaşılamadı; yeniden denenecek.' };
  } finally {
    clearTimeout(timer);
  }
}

/** deps: listFeeds(tenantId) KULLANICI oturumuyla (RLS: yalniz yonetim); updateFeed(id, patch) yonetici istemciyle. */
export async function refreshFeeds(input, { listFeeds, updateFeed, fetchImpl, now = () => new Date() }) {
  const tenantId = input && input.tenantId;
  if (!UUID_RE.test(String(tenantId || ''))) throw new Error('INVALID_REQUEST');
  const feeds = await listFeeds(tenantId);
  const summary = { checked: 0, changed: 0, failed: 0, skipped: 0 };
  await Promise.all((feeds || []).slice(0, 50).map(async feed => {
    // Pes pese acilan sekmeler Google'i yormasin.
    if (feed.last_status === 'OK' && feed.last_fetched_at && now().getTime() - Date.parse(feed.last_fetched_at) < MIN_INTERVAL_MS) { summary.skipped++; return; }
    summary.checked++;
    const at = now().toISOString();
    const r = await readFeed(feed.feed_url, fetchImpl);
    let patch;
    if (r.error) {
      summary.failed++;
      patch = { last_fetched_at: at, last_status: 'ERROR', last_error: r.error };
    } else {
      patch = { last_fetched_at: at, last_status: 'OK', last_error: null };
      const hash = await sha256(r.text);
      if (hash !== feed.ics_hash) {
        summary.changed++;
        Object.assign(patch, { ics_text: r.text, ics_hash: hash, last_changed_at: at });
      }
    }
    // Adres bu arada degistiyse eski takvim yeni adrese yazilmaz.
    await updateFeed(feed.id, feed.feed_url, patch);
  }));
  return summary;
}
