/* TCMB kur worker'i (dovizli rezervasyon, Asama 2). GitHub Actions'ta service_role ile
 * calisir; bugunun ve son --days gunun bultenlerini public.fx_rates'e yazar (eksik olanlari).
 * Hafta sonu/tatilde TCMB 404 dondurur: o gun atlanir. phase137 uygulanmadiysa
 * soyler ve 0 ile cikar (dagitim sirasi: once kod, sonra goc da kirilmaz).
 *   node scripts/fx_rates_worker.js            -> son 14 gun
 *   node scripts/fx_rates_worker.js --days 400 -> ilk doldurma */
'use strict';
const { createClient } = require('@supabase/supabase-js');
const Tcmb = require('../core/tcmb_rates.js');

function required(name) {
  const value = String(process.env[name] || '').trim();
  if (!value) throw new Error(`${name}_REQUIRED`);
  return value;
}
function argDays() {
  const i = process.argv.indexOf('--days');
  // Elle tetiklemede gun sayisi FX_DAYS ortam degiskeninden gelir (girdi komuta gomulmez).
  const raw = i > -1 ? process.argv[i + 1] : (process.env.FX_DAYS || '14');
  const n = /^\d+$/.test(String(raw).trim()) ? Number(raw) : NaN;
  if (!Number.isInteger(n) || n < 1 || n > 800) throw new Error('--days 1..800 olmali');
  return n;
}
function istanbulToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchBulletin(isoDate) {
  for (let deneme = 1; deneme <= 3; deneme++) {
    try {
      const res = await fetch(Tcmb.bulletinUrl(isoDate), { headers: { 'User-Agent': 'lexbnb-fx-worker' } });
      if (res.status === 404) return null; // hafta sonu / tatil: bulten yok
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return Tcmb.parseBulletin(await res.text());
    } catch (err) {
      if (deneme === 3) throw err;
      await sleep(1000 * deneme);
    }
  }
  return null;
}

async function main() {
  const client = createClient(required('SUPABASE_URL'), required('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const days = argDays();
  const today = istanbulToday();
  const from = Tcmb.addDays(today, -days);
  const existing = await client.from('fx_rates').select('bulletin_date').gte('bulletin_date', from);
  if (existing.error) {
    if (existing.error.code === 'PGRST205' || existing.error.code === '42P01') {
      console.log(JSON.stringify({ skipped: 'phase137 uygulanmadi (fx_rates yok)' }));
      return;
    }
    throw new Error(`fx_rates okunamadi: ${existing.error.code || ''} ${existing.error.message}`);
  }
  const have = new Set((existing.data || []).map(r => r.bulletin_date));
  let fetched = 0, written = 0, missing = 0;
  for (let i = 0; i <= days; i++) {
    const d = Tcmb.addDays(today, -i);
    const dow = new Date(d + 'T00:00:00Z').getUTCDay();
    if (have.has(d) || dow === 0 || dow === 6) continue; // var ya da hafta sonu
    const bulletin = await fetchBulletin(d);
    fetched++;
    if (!bulletin || !bulletin.rates.length) { missing++; continue; }
    // Arsiv adresi istenen gunun bultenini verir; baslik tarihi esas alinir.
    const rows = bulletin.rates.map(r => ({ bulletin_date: bulletin.bulletinDate, currency: r.currency, forex_buying: r.forexBuying, forex_selling: r.forexSelling, fetched_at: new Date().toISOString() }));
    const up = await client.from('fx_rates').upsert(rows, { onConflict: 'bulletin_date,currency' });
    if (up.error) throw new Error(`fx_rates yazilamadi (${d}): ${up.error.code || ''} ${up.error.message}`);
    written += rows.length;
    have.add(bulletin.bulletinDate);
    await sleep(250); // TCMB'ye nazik
  }
  console.log(JSON.stringify({ today, days, fetched, written, missing }));
}

main().catch(error => {
  console.error(error && error.message ? error.message : error);
  process.exit(1);
});
