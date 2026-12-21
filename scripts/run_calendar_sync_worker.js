// Takvim esitleme worker'i (phase143): etkin takvimleri Google'dan okur.
// GitHub Actions (.github/workflows/calendar-sync.yml) her 15 dakikada calistirir.
const { createClient } = require('@supabase/supabase-js');
const { syncCalendarFeeds } = require('../core/calendar_feed_worker.js');

function required(name) {
  const value = String(process.env[name] || '').trim();
  if (!value) throw new Error(`${name}_REQUIRED`);
  return value;
}

async function main() {
  const client = createClient(required('SUPABASE_URL'), required('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const summary = await syncCalendarFeeds(client);
  console.log(JSON.stringify(summary));
}

main().catch(err => {
  // Takvim adresleri gizlidir: hata metninde adres yazdirilmaz.
  console.error('calendar sync failed:', err && (err.code || err.message) ? `${err.code || ''} ${err.message || ''}`.trim() : err);
  process.exit(1);
});
