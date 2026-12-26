/**
 * Ayarlar → Finans → Ciro yontemi ekrani (phase139, kullanici 18.12.2026).
 * Acilista YUKLENMEZ (acilis JS butcesi, L-163): app.js bolum ilk cizildiginde ister.
 * Hesap kurali burada degil core/ledger_contract.js'tedir. Degisen degerler
 * (appData, activeTenant, supabaseClient) `app` uzerinden her seferinde okunur.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RevenueMethodUi = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  function create(app) {
    const {
      getLedgerContract, getTodayStr, getCurrentMonthKey, isPeriodClosed, revenueRecognitionSetting, escapeHtml, encodeActionArg, formatPeriodLabel,
      getActiveTenantId, requireCloudForWrite, uiAskConfirm, cloudSaveTenantSetting, closeMonthlyPeriod, loadMonthlyCloses, renderAll, showToast
    } = app;

    let revenueMethodDraft = null;
    let revenueMethodResults = [];

    function addMonthsToKey(monthKey, n) {
      const [y, m] = String(monthKey).split('-').map(Number);
      const d = new Date(Date.UTC(y, m - 1 + n, 1));
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    }

    function closedMonthKeys() {
      return (app.appData?.closedPeriods || [])
        .filter(cp => cp && cp.status === 'CLOSED')
        .map(cp => `${cp.year}-${String(cp.month).padStart(2, '0')}`)
        .sort();
    }

    /** Belli bir aydan baslatmada secilebilecek en erken ay: son kapali aydan sonraki ay. */
    function revenueMethodEarliestFrom() {
      const kapali = closedMonthKeys();
      if (kapali.length) return addMonthsToKey(kapali[kapali.length - 1], 1);
      const aylar = [...(app.financialMonths || [])].sort();
      return aylar[0] || getCurrentMonthKey();
    }

    /** Ayarin etkiledigi ilk ay (sunucudaki fn_revenue_recognition_effect_start ile ayni). */
    function revenueMethodEffectStart(rec) {
      const r = getLedgerContract().normalizeRecognition(rec);
      if (r.method !== 'CHECKOUT') return null; // hicbir ay degismez
      return r.from ? r.from.slice(0, 7) : '0000-00';
    }

    /** Yontem degisince rakami degisecek kapali aylar. */
    function revenueMethodAffectedClosedMonths(oldRec, newRec) {
      const a = getLedgerContract().normalizeRecognition(oldRec);
      const b = getLedgerContract().normalizeRecognition(newRec);
      if (a.method === b.method && a.from === b.from) return [];
      const baslar = [revenueMethodEffectStart(a), revenueMethodEffectStart(b)].filter(v => v !== null);
      if (!baslar.length) return [];
      const ilk = baslar.sort()[0];
      return closedMonthKeys().filter(ym => ym >= ilk);
    }

    function revenueMethodDraftValue() {
      const d = revenueMethodDraft || {};
      if (d.method !== 'CHECKOUT') return { method: 'NIGHTLY', from: null };
      return { method: 'CHECKOUT', from: d.startMode === 'FROM' && d.from ? `${d.from}-01` : null };
    }

    /** Bir ayin net konaklama cirosu, verilen yontemle (onizleme; deftere yazmaz). */
    function revenueMethodMonthRevenue(monthKey, rec) {
      const L = getLedgerContract();
      const r = L.monthRange(monthKey);
      if (!r) return 0;
      return L.computePeriodLedger({
        bookings: app.appData.bookings || [], expenses: [], cleaningTasks: [],
        bookingShare: b => L.recognizedShareInRange(b, r.start, r.end, rec)
      }).netRoomRevenue;
    }

    /** Onizleme: son 12 ay eski/yeni yontem ve tum zamanlarin toplami (degismez). */
    function revenueMethodPreviewRows(oldRec, newRec, today = getTodayStr()) {
      const L = getLedgerContract();
      const son = today.slice(0, 7);
      const rows = [];
      for (let i = 11; i >= 0; i--) {
        const ym = addMonthsToKey(son, -i);
        const eski = revenueMethodMonthRevenue(ym, oldRec);
        const yeni = revenueMethodMonthRevenue(ym, newRec);
        rows.push({ month: ym, old: eski, next: yeni, diff: yeni - eski, closed: isPeriodClosed(ym) });
      }
      const tum = rec => L.computePeriodLedger({
        bookings: app.appData.bookings || [], expenses: [], cleaningTasks: [],
        bookingShare: b => L.recognizedShareInRange(b, L.ALL_TIME.start, L.ALL_TIME.end, rec)
      }).netRoomRevenue;
      return { rows, allTimeOld: tum(oldRec), allTimeNew: tum(newRec) };
    }

    function setRevenueMethodDraft(field, value) {
      if (!revenueMethodDraft) revenueMethodDraft = initialRevenueMethodDraft();
      const izinli = ['method', 'startMode', 'from', 'reason'];
      if (!izinli.includes(field)) return false;
      revenueMethodDraft[field] = String(value ?? '');
      // Gerekce yazilirken ekran yeniden cizilmez (odak kaybolmasin).
      if (field !== 'reason') renderRevenueMethodSettings();
      return true;
    }

    function initialRevenueMethodDraft() {
      const r = revenueRecognitionSetting();
      return {
        method: r.method,
        startMode: r.from ? 'FROM' : 'ALL',
        from: r.from ? r.from.slice(0, 7) : revenueMethodEarliestFrom(),
        reason: ''
      };
    }

    function renderRevenueMethodSettings() {
      const box = typeof document !== 'undefined' ? document.getElementById('revenueMethodBody') : null;
      if (!box) return;
      const L = getLedgerContract();
      const mevcut = revenueRecognitionSetting();
      const sahip = app.activeTenant?.role === 'owner';
      if (!revenueMethodDraft) revenueMethodDraft = initialRevenueMethodDraft();
      const d = revenueMethodDraft;
      const tl = v => `${Math.round(Number(v) || 0).toLocaleString('tr-TR')} ₺`;
      const farkTl = v => {
        const n = Math.round(Number(v) || 0);
        return n === 0 ? '—' : `${n > 0 ? '+' : '−'}${Math.abs(n).toLocaleString('tr-TR')} ₺`;
      };
      const ornek = `<p class="sub-text revenue-method-example">Örnek: 31 Aralık giriş, 2 Ocak çıkış, 20.000 ₺.
        Gece bazında → Aralık 10.000 ₺, Ocak 10.000 ₺. Çıkış tarihine göre → Ocak 20.000 ₺.
        Doluluk ve RevPAR her iki yöntemde de gece bazında hesaplanır; gider, temizlik maliyeti ve tahsilat değişmez.</p>`;
      const sonuc = revenueMethodResults.length ? `<ul class="revenue-method-results">${revenueMethodResults.map(r =>
        `<li class="${r.ok ? 'is-ok' : 'is-error'}"><strong>${escapeHtml(formatPeriodLabel(r.month))}</strong> — ${escapeHtml(r.text)}</li>`).join('')}</ul>` : '';
      if (!sahip) {
        box.innerHTML = `<p>Şu anki yöntem: <strong>${escapeHtml(L.recognitionLabel(mevcut))}</strong></p>${ornek}
          <p class="sub-text">Ciro yöntemini yalnız işletme sahibi değiştirebilir.</p>${sonuc}`;
        return;
      }
      const yeni = revenueMethodDraftValue();
      const enErken = revenueMethodEarliestFrom();
      const buAy = getCurrentMonthKey();
      const ayListesi = [];
      for (let ym = enErken, i = 0; ym <= addMonthsToKey(buAy, 12) && i < 240; ym = addMonthsToKey(ym, 1), i++) ayListesi.push(ym);
      if (d.from < enErken) d.from = enErken;
      const etkilenen = revenueMethodAffectedClosedMonths(mevcut, yeni);
      const degisti = mevcut.method !== yeni.method || mevcut.from !== yeni.from;
      const radyo = (ad, deger, secili, etiket, aciklama) => `<label class="revenue-method-option${secili ? ' is-selected' : ''}">
          <input type="radio" name="${escapeHtml(ad)}" value="${escapeHtml(deger)}"${secili ? ' checked' : ''} data-onchange="setRevenueMethodDraft(decodeURIComponent('${encodeActionArg(ad === 'revenueMethod' ? 'method' : 'startMode')}'), this.value)">
          <span><strong>${escapeHtml(etiket)}</strong>${aciklama ? `<small class="sub-text">${escapeHtml(aciklama)}</small>` : ''}</span></label>`;
      const baslangic = d.method === 'CHECKOUT' ? `<fieldset class="revenue-method-group">
          <legend>Nereden başlasın?</legend>
          ${radyo('revenueStart', 'ALL', d.startMode !== 'FROM', 'Baştan itibaren', 'Bütün geçmiş çıkış tarihine göre yeniden dağılır.')}
          ${radyo('revenueStart', 'FROM', d.startMode === 'FROM', 'Belli bir aydan itibaren', 'O aydan önceki geceler gece bazında kalır. En erken: son kapalı aydan sonraki ay.')}
          ${d.startMode === 'FROM' ? `<div class="form-group"><label for="revenueMethodFrom">Başlangıç ayı</label>
            <select id="revenueMethodFrom" data-onchange="setRevenueMethodDraft('from', this.value)">${ayListesi.map(ym =>
              `<option value="${escapeHtml(ym)}"${ym === d.from ? ' selected' : ''}>${escapeHtml(formatPeriodLabel(ym))}</option>`).join('')}</select></div>` : ''}
        </fieldset>` : '';
      const kapaliBlok = degisti && etkilenen.length ? `<div class="revenue-method-closed">
          <p><strong>${etkilenen.length} kapalı ayın cirosu değişecek:</strong> ${etkilenen.map(ym => escapeHtml(formatPeriodLabel(ym))).join(', ')}.</p>
          <p class="sub-text">Kaydedince bu aylar yeniden açılır, yöntem değişir ve aylar yeni yöntemle yeniden kapatılır. Açma kaydı geçmişte durur. Kapatılamayan ay nedeniyle burada listelenir ve açık kalır.</p>
          <div class="form-group"><label for="revenueMethodReason">Gerekçe (en az 10 karakter, denetim kaydına yazılır)</label>
            <input id="revenueMethodReason" maxlength="300" value="${escapeHtml(d.reason || '')}" data-oninput="setRevenueMethodDraft('reason', this.value)" placeholder="Örn: Muhasebe çıkış tarihine göre fatura kesiyor"></div>
        </div>` : '';
      let ozetTablo = '';
      if (degisti) {
        const p = revenueMethodPreviewRows(mevcut, yeni);
        ozetTablo = `<h3 class="revenue-method-subtitle">Son 12 ay: ciro nasıl değişir?</h3>
          <div class="table-responsive"><table class="data-table mobile-cards revenue-method-preview">
            <thead><tr><th>Ay</th><th>${escapeHtml(L.recognitionLabel(mevcut))}</th><th>${escapeHtml(L.recognitionLabel(yeni))}</th><th>Fark</th></tr></thead>
            <tbody>${p.rows.map(r => `<tr><td data-label="Ay">${escapeHtml(formatPeriodLabel(r.month))}${r.closed ? ' <span class="badge badge-neutral">Kapalı</span>' : ''}</td>
              <td data-label="Şimdi">${tl(r.old)}</td><td data-label="Yeni">${tl(r.next)}</td><td data-label="Fark">${farkTl(r.diff)}</td></tr>`).join('')}</tbody>
          </table></div>
          <p class="sub-text">Tüm zamanların cirosu iki yöntemde de aynı: ${tl(p.allTimeOld)} → ${tl(p.allTimeNew)}. Yalnız ayların arasında yer değiştirir.</p>`;
      }
      box.innerHTML = `<p>Şu anki yöntem: <strong>${escapeHtml(L.recognitionLabel(mevcut))}</strong></p>
        ${ornek}
        <fieldset class="revenue-method-group">
          <legend>Ciro hangi aya yazılsın?</legend>
          ${radyo('revenueMethod', 'NIGHTLY', d.method !== 'CHECKOUT', 'Gece bazında (aylık)', 'Her ay yalnız kendi gecelerinin payını alır.')}
          ${radyo('revenueMethod', 'CHECKOUT', d.method === 'CHECKOUT', 'Çıkış tarihine göre (fatura)', 'Rezervasyonun bütün geliri çıkış gününün ayına yazılır.')}
        </fieldset>
        ${baslangic}
        ${ozetTablo}
        ${kapaliBlok}
        <div id="revenueMethodMessage" class="sub-text" role="status" aria-live="polite"></div>
        <button type="button" class="btn btn-primary" id="revenueMethodSaveBtn" data-onclick="saveRevenueMethod()"${degisti ? '' : ' disabled'}>Yöntemi kaydet</button>
        ${sonuc}`;
    }

    async function saveRevenueMethod() {
      const mesaj = typeof document !== 'undefined' ? document.getElementById('revenueMethodMessage') : null;
      const yaz = t => { if (mesaj) mesaj.textContent = t; };
      const btn = typeof document !== 'undefined' ? document.getElementById('revenueMethodSaveBtn') : null;
      if (app.activeTenant?.role !== 'owner') { yaz('Ciro yöntemini yalnız işletme sahibi değiştirebilir.'); return false; }
      const tenantId = getActiveTenantId();
      requireCloudForWrite('Ciro yöntemi', tenantId);
      const eski = revenueRecognitionSetting();
      const yeni = revenueMethodDraftValue();
      if (eski.method === yeni.method && eski.from === yeni.from) return false;
      if (yeni.from && yeni.from.slice(0, 7) < revenueMethodEarliestFrom()) {
        yaz('Başlangıç ayı son kapalı aydan sonra olmalı.');
        return false;
      }
      const etkilenen = revenueMethodAffectedClosedMonths(eski, yeni);
      const gerekce = String(revenueMethodDraft?.reason || '').trim();
      if (etkilenen.length && gerekce.length < 10) {
        yaz('Kapalı aylar yeniden açılacağı için en az 10 karakterlik bir gerekçe yazın.');
        return false;
      }
      // Goc yoksa sunucu kapanisi gece bazinda hesaplar ve dogrulama yoktur: kaydetme.
      const bugun = getTodayStr();
      const yoklama = await app.supabaseClient.rpc('fn_revenue_recognition_date', { p_tenant_id: tenantId, p_night: bugun, p_check_out: bugun });
      if (yoklama.error) {
        const kod = String(yoklama.error.code || '');
        yaz(kod === 'PGRST202' || /not find|does not exist/i.test(String(yoklama.error.message || ''))
          ? 'Bu özellik için veritabanı göçü (phase139) henüz uygulanmadı; yöntem kaydedilmedi.'
          : 'Ciro yöntemi kaydedilemedi: ' + (yoklama.error.message || 'veritabanı hatası'));
        return false;
      }
      const onay = await uiAskConfirm({
        title: 'Ciro yöntemini değiştir',
        message: `Yeni yöntem: ${getLedgerContract().recognitionLabel(yeni)}.` +
          (etkilenen.length ? `\n\n${etkilenen.length} kapalı ay yeniden açılıp yeni yöntemle kapatılacak.` : '') +
          '\n\nFinans, Bugün, Analiz, hedef kıyası ve ay kapanışı bu yöntemle hesaplanır.',
        okText: 'Değiştir'
      });
      if (!onay) return false;
      if (btn) btn.disabled = true;
      revenueMethodResults = [];
      const acilan = [];
      try {
        for (const ym of etkilenen) {
          yaz(`${formatPeriodLabel(ym)} yeniden açılıyor…`);
          const [y, m] = ym.split('-').map(Number);
          const { error } = await app.supabaseClient.rpc('reopen_monthly_period_atomic', {
            p_tenant_id: tenantId, p_year: y, p_month: m, p_reason: `Ciro yöntemi değişikliği: ${gerekce}`
          });
          if (error) throw new Error(`${formatPeriodLabel(ym)} açılamadı: ${error.message || 'veritabanı hatası'}`);
          acilan.push(ym);
        }
        try {
          await cloudSaveTenantSetting('revenue_recognition', yeni);
        } catch (e) {
          const m = String(e?.message || '');
          throw new Error(/REVENUE_RECOGNITION_CLOSED_PERIOD/.test(m)
            ? 'Kapalı ayların rakamı değişeceği için yöntem kaydedilmedi. Ayları yeniden açıp tekrar deneyin.'
            : /UNAUTHORIZED/.test(m) ? 'Ciro yöntemini yalnız işletme sahibi değiştirebilir.' : 'Ciro yöntemi kaydedilemedi: ' + m);
        }
        if (!app.appData.tenantSettings) app.appData.tenantSettings = {};
        app.appData.tenantSettings.revenue_recognition = yeni;
      } catch (e) {
        // Yontem kaydedilmediyse acilan aylar eski yontemle geri kapatilir.
        for (const ym of acilan) {
          const [y, m] = ym.split('-').map(Number);
          try { await closeMonthlyPeriod(y, m, { reload: false }); }
          catch (e2) { revenueMethodResults.push({ month: ym, ok: false, text: `Açık kaldı: ${e2.message || e2}` }); }
        }
        await loadMonthlyCloses();
        yaz(e.message || String(e));
        if (btn) btn.disabled = false;
        renderAll();
        renderRevenueMethodSettings();
        return false;
      }
      // Yeni yontemle yeniden kapat; reddedilen ay nedeniyle listede kalir.
      for (const ym of acilan) {
        yaz(`${formatPeriodLabel(ym)} yeni yöntemle kapatılıyor…`);
        const [y, m] = ym.split('-').map(Number);
        try {
          await closeMonthlyPeriod(y, m, { reload: false });
          revenueMethodResults.push({ month: ym, ok: true, text: 'Yeni yöntemle kapatıldı.' });
        } catch (e) {
          revenueMethodResults.push({ month: ym, ok: false, text: `Açık kaldı: ${e.message || e}` });
        }
      }
      await loadMonthlyCloses();
      revenueMethodDraft = null;
      renderAll();
      renderRevenueMethodSettings();
      const hatali = revenueMethodResults.filter(r => !r.ok).length;
      showToast(hatali ? `Ciro yöntemi değişti; ${hatali} ay açık kaldı.` : 'Ciro yöntemi değişti.', hatali ? 'warning' : 'success');
      return true;
    }

    return {
      render: renderRevenueMethodSettings,
      setDraft: setRevenueMethodDraft,
      save: saveRevenueMethod,
      previewRows: revenueMethodPreviewRows,
      affectedClosedMonths: revenueMethodAffectedClosedMonths,
      earliestFrom: revenueMethodEarliestFrom,
      draftValue: revenueMethodDraftValue
    };
  }

  return { create };
});
