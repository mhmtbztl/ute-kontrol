'use strict';
/**
 * LEXBNB — REZERVASYON TAKIBI VERI KATMANI (PR 2, phase145)
 *
 * Okuma: takip durumu, ozel istekler, operasyon notlari, takip ayari ve mulk
 * giris/cikis saatleri (kapi kodu/wifi okunmaz). Sekme acilinca bir kez; yazmadan
 * sonra yalniz degisen satir guncellenir. loadTenantAppData'ya EKLENMEZ (her
 * sayfa yuklemesinde ve her yazmadan sonra calisir; acilis butcesi L-163).
 *
 * Yazma: yalniz phase145 RPC'leri (surum denetimli). Sonuc tek bicimdedir:
 *   { ok: true, row }                         yazildi
 *   { conflict: true, current }               baskasi once degistirdi; YAZILMADI
 *   { error: 'FORBIDDEN'|'SCHEMA'|..., message }
 * Supabase JS hata firlatmaz, { error } doner (CLAUDE.md 5.1): her cagri okunur.
 *
 * Gocten once (phase145 uygulanmamis): okuma schemaReady=false doner ve ekran
 * PR 1 gibi salt okunur kalir; hicbir dugme "kaydedildi" demez.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BookingOpsService = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  const MISSING = /PGRST20[25]|42P01|42883|42703|Could not find the (table|function)|does not exist/i;
  function kind(error) {
    if (!error) return null;
    const text = `${error.code || ''} ${error.message || ''}`;
    if (MISSING.test(text)) return 'SCHEMA';
    if (String(error.code) === '42501' || /FORBIDDEN|permission denied/i.test(text)) return 'FORBIDDEN';
    if (/BOOKING_CANCELLED/.test(text)) return 'CANCELLED';
    if (/BOOKING_NOT_FOUND|REQUEST_NOT_FOUND|NOTE_NOT_FOUND|SETTINGS_NOT_FOUND/.test(text)) return 'NOT_FOUND';
    if (/INVALID_VALUE|INVALID_FIELD|22023|23514/.test(text)) return 'INVALID';
    if (/Failed to fetch|NetworkError|network|timeout/i.test(text)) return 'NETWORK';
    return 'ERROR';
  }
  const MESSAGES = {
    SCHEMA: 'Bu işlem için veritabanı güncellemesi (phase145) henüz uygulanmadı.',
    FORBIDDEN: 'Bu işlem için yetkiniz yok.',
    CANCELLED: 'İptal edilen rezervasyon takip edilmez.',
    NOT_FOUND: 'Kayıt bulunamadı; ekran yenilendi.',
    INVALID: 'Girilen değer geçersiz.',
    NETWORK: 'Bağlantı kurulamadı; işlem kaydedilmedi.',
    ERROR: 'İşlem kaydedilemedi.'
  };
  function fail(error) {
    const k = kind(error);
    const detail = k === 'INVALID' && error && error.message ? String(error.message).replace(/^[A-Z_]+:\s*/, '') : '';
    return { error: k, message: detail || MESSAGES[k] };
  }
  function result(res) {
    if (!res) return { error: 'ERROR', message: MESSAGES.ERROR };
    if (res.error) return fail(res.error);
    const d = res.data || {};
    if (d.success === true) return { ok: true, row: d.row || d };
    if (d.error === 'VERSION_CONFLICT') return { conflict: true, current: d.current || null };
    return { error: 'ERROR', message: MESSAGES.ERROR };
  }

  function groupBy(rows, key) {
    const out = {};
    (rows || []).forEach(r => { const k = String(r[key]); (out[k] = out[k] || []).push(r); });
    return out;
  }

  /**
   * @returns {Promise<{schemaReady, status, requests, notes, settings, times, errors}>}
   *   status   { [bookingId]: booking_ops_status satiri }
   *   requests { [bookingId]: [istek] }  (iptal edilenler dahil; ekran ayiklar)
   *   notes    { [bookingId]: [not] }
   *   times    { [propertyId]: { checkIn, checkOut, confirmedAt } } | null (okunamadi)
   */
  async function loadAll(db, tenantId) {
    const out = { schemaReady: true, status: {}, requests: {}, notes: {}, settings: null, times: null, errors: [] };
    if (!db || !tenantId) { out.schemaReady = false; return out; }
    const q = (t, cols) => db.from(t).select(cols).eq('tenant_id', tenantId);
    const [st, rq, nt, se, tm] = await Promise.all([
      q('booking_ops_status', '*'),
      q('booking_special_requests', '*'),
      q('booking_ops_notes', '*'),
      db.rpc('get_booking_ops_settings', { p_tenant_id: tenantId }),
      q('property_guest_settings', 'property_id, check_in_time, check_out_time, times_confirmed_at')
    ].map(p => Promise.resolve(p).catch(e => ({ error: e }))));
    const schema = [st, rq, nt, se].some(r => r && r.error && kind(r.error) === 'SCHEMA');
    if (schema) out.schemaReady = false;
    if (!schema) {
      [st, rq, nt, se].forEach(r => { if (r && r.error) out.errors.push(fail(r.error).message); });
      if (!st.error) (st.data || []).forEach(r => { out.status[String(r.booking_id)] = r; });
      if (!rq.error) out.requests = groupBy(rq.data, 'booking_id');
      if (!nt.error) out.notes = groupBy(nt.data, 'booking_id');
      if (!se.error) out.settings = se.data || null;
      if (st.error || rq.error || nt.error) out.partial = true;
    }
    // Saatler: phase145 yoksa onay sutunu da yoktur; saatleri onaysiz oku.
    let times = tm;
    if (times && times.error && kind(times.error) === 'SCHEMA') {
      times = await Promise.resolve(q('property_guest_settings', 'property_id, check_in_time, check_out_time')).catch(e => ({ error: e }));
    }
    if (times && !times.error) {
      out.times = {};
      (times.data || []).forEach(r => {
        out.times[r.property_id] = { checkIn: r.check_in_time, checkOut: r.check_out_time, confirmedAt: r.times_confirmed_at || null, confirmKnown: 'times_confirmed_at' in r };
      });
    }
    return out;
  }

  const rpc = async (db, name, args) => {
    if (!db) return { error: 'NETWORK', message: MESSAGES.NETWORK };
    try { return result(await db.rpc(name, args)); } catch (e) { return fail(e); }
  };

  /** field: 'ready' | 'review' | 'rating' */
  function setStatus(db, tenantId, bookingId, field, value, version, note) {
    return rpc(db, 'set_booking_ops_status', {
      p_tenant_id: tenantId, p_booking_id: bookingId, p_field: field, p_value: value,
      p_note: note == null || note === '' ? null : String(note), p_expected_version: Number(version) || 0
    });
  }
  function saveRequest(db, tenantId, bookingId, req) {
    const r = req || {};
    return rpc(db, 'save_booking_special_request', {
      p_tenant_id: tenantId, p_booking_id: bookingId, p_request_id: r.id || null,
      p_description: r.description, p_due_at: r.due_at || null, p_note: r.note || null,
      p_state: r.state || 'OPEN', p_expected_version: Number(r.version) || 0
    });
  }
  function saveNote(db, tenantId, bookingId, note) {
    const n = note || {};
    return rpc(db, 'save_booking_ops_note', {
      p_tenant_id: tenantId, p_booking_id: bookingId, p_note_id: n.id || null,
      p_body: n.id ? null : n.body, p_state: n.id ? n.state : null, p_expected_version: Number(n.version) || 0
    });
  }
  function setInvoice(db, tenantId, bookingId, inv) {
    const i = inv || {};
    return rpc(db, 'set_booking_invoice_status', {
      p_tenant_id: tenantId, p_booking_id: bookingId, p_status: i.status,
      p_invoice_date: i.invoice_date || null, p_invoice_number: i.invoice_number || null,
      p_note: i.note || null, p_expected_version: Number(i.version) || 0
    });
  }
  function setSettings(db, tenantId, s) {
    const x = s || {};
    return rpc(db, 'set_booking_ops_settings', {
      p_tenant_id: tenantId, p_tracking_start: x.tracking_start, p_default_check_in: x.default_check_in || null,
      p_default_check_out: x.default_check_out || null, p_expected_version: Number(x.version) || 0
    });
  }
  async function confirmTimes(db, tenantId, propertyId) {
    if (!db) return { error: 'NETWORK', message: MESSAGES.NETWORK };
    try {
      const res = await db.rpc('confirm_property_guest_times', { p_tenant_id: tenantId, p_property_id: propertyId });
      if (res.error) return fail(res.error);
      return { ok: true, row: res.data || {} };
    } catch (e) { return fail(e); }
  }
  /** Islem gecmisi: detay acilinca, yalniz o rezervasyon. */
  async function loadHistory(db, tenantId, bookingId) {
    if (!db) return { error: 'NETWORK', message: MESSAGES.NETWORK };
    try {
      const res = await db.from('booking_ops_events').select('id, kind, action, old_value, new_value, actor, created_at, cleaning_task_id')
        .eq('tenant_id', tenantId).eq('booking_id', bookingId).order('created_at', { ascending: false }).limit(100);
      if (res.error) return fail(res.error);
      return { ok: true, rows: res.data || [] };
    } catch (e) { return fail(e); }
  }

  return { loadAll, setStatus, saveRequest, saveNote, setInvoice, setSettings, confirmTimes, loadHistory, kind, MESSAGES };
}));
