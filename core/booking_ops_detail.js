'use strict';
/**
 * LEXBNB — REZERVASYON TAKIBI: ACILIR OPERASYON DETAYI (PR 2)
 *
 * Bir rezervasyonun ozel istekleri, misafir degerlendirmesi (Iyi/Orta/Kotu + not),
 * operasyon notlari ve islem gecmisi. Finans paneli (tahsilat, ucret, fatura,
 * duzenleme) burada acilmaz; ayri bir dugmeyle mevcut panel acilir.
 * Takip ayarlari (yalniz yonetim) da burada cizilir.
 *
 * DOM API ile kurulur (innerHTML yok, CSP); olaylar booking_ops_ui'deki tek
 * dinleyiciye data-rt-* ile gider. Bu modul hicbir sey yazmaz.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BookingOpsDetail = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const RATING = [['GOOD', 'İyi'], ['OK', 'Orta'], ['BAD', 'Kötü']];
  const RATING_LABEL = { GOOD: 'İyi', OK: 'Orta', BAD: 'Kötü' };

  function h(tag, attrs, children) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k === 'text') el.textContent = String(v);
      else el.setAttribute(k, v === true ? '' : String(v));
    });
    (Array.isArray(children) ? children : [children]).forEach(c => {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }
  function fmtDay(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${Number(m[3])} ${AYLAR[Number(m[2]) - 1]}` : '—';
  }
  const fmtParts = p => (p ? `${fmtDay(p.date)} ${p.time}` : '');

  // ---- islem gecmisi metni ------------------------------------------------------
  /** Gecmis satirini cumleye cevirir. cleanedTasks: personel imzasi olan gorevler. */
  function eventText(e, cleanedTasks) {
    const v = e.new_value;
    switch (e.kind) {
      case 'READY': return v === 'READY' ? 'Ev hazır olarak işaretlendi' : 'Ev hazır değil olarak işaretlendi';
      case 'REVIEW': return v === 'REQUESTED' ? 'Yorum istendi' : 'Yorum talebi geri alındı';
      case 'RATING':
        if (e.action === 'NOTE') return 'Değerlendirme notu değişti';
        return v ? `Misafir değerlendirmesi: ${RATING_LABEL[v] || v}` : 'Misafir değerlendirmesi kaldırıldı';
      case 'REQUEST':
        if (e.action === 'CREATED') return 'Özel istek eklendi';
        if (e.action === 'UPDATED') return 'Özel istek düzenlendi';
        return v === 'DONE' ? 'Özel istek tamamlandı' : v === 'CANCELLED' ? 'Özel istek iptal edildi' : 'Özel istek yeniden açıldı';
      case 'NOTE':
        if (e.action === 'CREATED') return 'Operasyon notu eklendi';
        return v === 'RESOLVED' ? 'Operasyon notu çözüldü' : 'Operasyon notu yeniden açıldı';
      case 'CLEANING':
        if (e.action === 'CREATED') return 'Çıkış temizliği görevi açıldı';
        if (v === 'DONE') {
          return cleanedTasks && cleanedTasks.has(String(e.cleaning_task_id))
            ? 'Çıkış temizliği yönetici kontrolüyle onaylandı (gider oluştu)'
            : 'Çıkış temizliği yönetici tarafından doğrudan "yapıldı" işaretlendi — temizlikçi imzası yok (gider oluştu)';
        }
        if (v === 'SKIPPED') return 'Çıkış temizliğine gerek kalmadı';
        return 'Çıkış temizliği yeniden planlandı';
      case 'CLEANING_EXECUTION':
        return v === 'CLEANED' ? 'Temizlikçi çıkış temizliğini bitirdi (imza); yönetici kontrolü bekleniyor' : 'Temizlik temizlikçiye yeniden açıldı';
      case 'INVOICE':
        if (e.action === 'UPDATED') return 'Fatura bilgisi düzenlendi';
        return v === 'ISSUED' ? 'Fatura kesildi' : 'Fatura "kesilmedi" olarak işaretlendi';
      default: return 'İşlem';
    }
  }

  function historyLines(rows, names, timeZone) {
    const cleaned = new Set((rows || []).filter(e => e.kind === 'CLEANING_EXECUTION' && e.new_value === 'CLEANED').map(e => String(e.cleaning_task_id)));
    const fmt = ts => {
      const d = new Date(ts);
      if (!isFinite(d.getTime())) return '';
      const p = new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(d).reduce((a, x) => { a[x.type] = x.value; return a; }, {});
      return `${fmtDay(`${p.year}-${p.month}-${p.day}`)} ${p.hour}:${p.minute}`;
    };
    return (rows || []).map(e => ({
      when: fmt(e.created_at),
      who: e.actor ? ((names && names[e.actor]) || 'Ekip üyesi') : 'Sistem',
      text: eventText(e, cleaned)
    }));
  }

  // ---- ayrinti --------------------------------------------------------------------
  /**
   * ctx: { can: { sales, ops, manage }, drafts: {}, history: { [bookingId]: { loading, rows, error } },
   *        names: { [userId]: ad }, busy: bool, opsReady: bool }
   */
  function renderDetail(r, ctx) {
    const c = ctx || {};
    const can = c.can || {};
    const id = String(r.id);
    const draft = (k) => (c.drafts && c.drafts[`${k}:${id}`]) || '';
    const canEdit = !!c.opsReady && r.tracked;
    const editReq = canEdit && (can.sales || can.ops);
    const nodes = [];

    nodes.push(h('div', { class: 'rt-detail__head' }, [
      h('p', { class: 'rt-detail__hint', text: 'Ev hazır, temizlik, fatura ve yorum talebi listede tek dokunuşla değişir. Tahsilat, ücret, fatura bilgisi ve düzenleme rezervasyon panelindedir.' }),
      h('button', { type: 'button', class: 'lex-btn lex-btn--inline', 'data-rt-open': id, text: 'Rezervasyon panelini aç' })
    ]));

    if (!c.opsReady) {
      nodes.push(h('p', { class: 'rt-notice', text: 'Özel istek, değerlendirme ve notlar için veritabanı güncellemesi (phase145) henüz uygulanmadı.' }));
      return h('div', { class: 'rt-detail', 'data-rt-detail': id }, nodes);
    }

    // Ozel istekler
    const req = r.requests || { items: [], total: 0, done: 0 };
    nodes.push(h('section', { class: 'rt-detail__sec', 'aria-label': 'Özel istekler' }, [
      h('h4', { class: 'rt-detail__title', text: req.total ? `Özel istekler · ${req.done}/${req.total} tamamlandı` : 'Özel istekler' }),
      req.items.length ? h('ul', { class: 'rt-list' }, req.items.map(x => h('li', { class: `rt-list__item${x.state === 'DONE' ? ' is-done' : ''}${x.overdue ? ' is-late' : ''}` }, [
        editReq
          ? h('button', { type: 'button', class: 'rt-check', 'data-rt-act': 'req-toggle', 'data-rt-id': id, 'data-rt-ref': x.id, 'aria-pressed': x.state === 'DONE' ? 'true' : 'false', disabled: c.busy ? true : null,
            'aria-label': `${x.description}: ${x.state === 'DONE' ? 'tamamlandı, geri al' : 'tamamlandı olarak işaretle'}` }, h('span', { 'aria-hidden': 'true', text: x.state === 'DONE' ? '✓' : '' }))
          : h('span', { class: 'rt-check rt-check--static', 'aria-hidden': 'true', text: x.state === 'DONE' ? '✓' : '' }),
        h('span', { class: 'rt-list__body' }, [
          h('span', { class: 'rt-list__text', text: x.description }),
          h('span', { class: 'rt-list__meta', text: [
            x.state === 'DONE' ? 'Tamamlandı' : (x.overdue ? `Gecikti · son ${fmtParts(x.due)}` : (x.due ? `Son ${fmtParts(x.due)}` : 'Son zaman yok')),
            x.note || ''
          ].filter(Boolean).join(' · ') })
        ]),
        editReq ? h('button', { type: 'button', class: 'lex-btn lex-btn--inline rt-list__x', 'data-rt-act': 'req-cancel', 'data-rt-id': id, 'data-rt-ref': x.id, disabled: c.busy ? true : null, text: 'İptal' }) : null
      ]))) : h('p', { class: 'rt-detail__empty', text: 'Özel istek yok.' }),
      editReq ? h('div', { class: 'rt-form' }, [
        h('label', { class: 'rt-field rt-field--grow' }, [h('span', { class: 'rt-field__label', text: 'Yeni istek' }),
          h('input', { type: 'text', class: 'lex-input rt-input', maxlength: '300', 'data-rt-draft': `req:${id}`, value: draft('req'), placeholder: 'Örn. bebek yatağı, erken giriş' })]),
        h('label', { class: 'rt-field' }, [h('span', { class: 'rt-field__label', text: 'Son zaman (isteğe bağlı)' }),
          h('input', { type: 'datetime-local', class: 'lex-input rt-input', 'data-rt-draft': `reqdue:${id}`, value: draft('reqdue') })]),
        h('button', { type: 'button', class: 'lex-btn', 'data-rt-act': 'req-add', 'data-rt-id': id, disabled: c.busy ? true : null, text: 'Ekle' })
      ]) : null,
      editReq ? h('p', { class: 'rt-detail__fine', text: 'Son zaman girilmezse girişten önce eklenen istek giriş saatinde beklenir; konaklama başladıktan sonra eklenen istek kendiliğinden gecikmiş sayılmaz.' }) : null
    ]));

    // Misafir degerlendirmesi
    nodes.push(h('section', { class: 'rt-detail__sec', 'aria-label': 'Misafir değerlendirmesi' }, [
      h('h4', { class: 'rt-detail__title', text: 'Misafir değerlendirmesi (işletme içi)' }),
      h('div', { class: 'rt-seg', role: 'group', 'aria-label': 'Misafir değerlendirmesi' }, RATING.map(([v, t]) => (canEdit && can.sales
        ? h('button', { type: 'button', class: `rt-seg__btn rt-seg__btn--${v.toLowerCase()}`, 'data-rt-act': 'rating', 'data-rt-id': id, 'data-rt-value': v, 'aria-pressed': r.guestRating === v ? 'true' : 'false', disabled: c.busy ? true : null, text: t })
        : h('span', { class: `rt-seg__btn rt-seg__btn--${v.toLowerCase()}`, 'aria-current': r.guestRating === v ? 'true' : null, text: t })))),
      canEdit && can.sales ? h('div', { class: 'rt-form' }, [
        h('label', { class: 'rt-field rt-field--grow' }, [h('span', { class: 'rt-field__label', text: 'Not (isteğe bağlı)' }),
          h('input', { type: 'text', class: 'lex-input rt-input', maxlength: '500', 'data-rt-draft': `rnote:${id}`, value: c.drafts && `rnote:${id}` in c.drafts ? c.drafts[`rnote:${id}`] : (r.guestRatingNote || '') })]),
        h('button', { type: 'button', class: 'lex-btn', 'data-rt-act': 'rating-note', 'data-rt-id': id, disabled: c.busy || !r.guestRating ? true : null, text: 'Notu kaydet' }),
        r.guestRating ? h('button', { type: 'button', class: 'lex-btn lex-btn--inline', 'data-rt-act': 'rating-clear', 'data-rt-id': id, disabled: c.busy ? true : null, text: 'Kaldır' }) : null
      ]) : (r.guestRatingNote ? h('p', { class: 'rt-detail__fine', text: r.guestRatingNote }) : null)
    ]));

    // Operasyon notlari
    const notes = r.notes || { items: [] };
    nodes.push(h('section', { class: 'rt-detail__sec', 'aria-label': 'Operasyon notları' }, [
      h('h4', { class: 'rt-detail__title', text: notes.open ? `Operasyon notları · ${notes.open} açık` : 'Operasyon notları' }),
      notes.items.length ? h('ul', { class: 'rt-list' }, notes.items.map(n => h('li', { class: `rt-list__item${n.state === 'RESOLVED' ? ' is-done' : ''}` }, [
        h('span', { class: `rt-pill rt-pill--${n.state === 'RESOLVED' ? 'done' : 'open'}`, text: n.state === 'RESOLVED' ? 'Çözüldü' : 'Açık' }),
        h('span', { class: 'rt-list__body' }, [h('span', { class: 'rt-list__text', text: n.body })]),
        editReq ? h('button', { type: 'button', class: 'lex-btn lex-btn--inline', 'data-rt-act': 'note-toggle', 'data-rt-id': id, 'data-rt-ref': n.id, disabled: c.busy ? true : null, text: n.state === 'RESOLVED' ? 'Yeniden aç' : 'Çözüldü' }) : null
      ]))) : h('p', { class: 'rt-detail__empty', text: 'Not yok.' }),
      editReq ? h('div', { class: 'rt-form' }, [
        h('label', { class: 'rt-field rt-field--grow' }, [h('span', { class: 'rt-field__label', text: 'Yeni not' }),
          h('textarea', { class: 'lex-input rt-input rt-textarea', rows: '2', maxlength: '1000', 'data-rt-draft': `note:${id}`, text: draft('note') })]),
        h('button', { type: 'button', class: 'lex-btn', 'data-rt-act': 'note-add', 'data-rt-id': id, disabled: c.busy ? true : null, text: 'Not ekle' })
      ]) : null
    ]));

    // Islem gecmisi: kapali; acilinca yuklenir (ana gorunumu kalabaliklastirmaz).
    const hist = (c.history && c.history[id]) || null;
    const open = !!(hist && hist.open);
    let body = null;
    if (open) {
      if (!hist.rows && !hist.error) body = h('p', { class: 'rt-detail__empty', text: 'Yükleniyor…' });
      else if (hist.error) body = h('p', { class: 'rt-notice', text: hist.error });
      else if (!hist.rows.length) body = h('p', { class: 'rt-detail__empty', text: 'Bu rezervasyon için kayıtlı işlem yok.' });
      else body = h('ol', { class: 'rt-history' }, historyLines(hist.rows, c.names, c.timeZone).map(x => h('li', {}, [
        h('span', { class: 'rt-history__when', text: x.when }), h('span', { class: 'rt-history__text', text: x.text }), h('span', { class: 'rt-history__who', text: x.who })
      ])));
    }
    nodes.push(h('section', { class: 'rt-detail__sec' }, [
      h('button', { type: 'button', class: 'rt-more__toggle rt-history__toggle', 'data-rt-act': 'history', 'data-rt-id': id, 'aria-expanded': open ? 'true' : 'false', text: 'İşlem geçmişi' }),
      body
    ]));
    return h('div', { class: 'rt-detail', 'data-rt-detail': id }, nodes);
  }

  // ---- takip ayarlari (yalniz yonetim) ---------------------------------------------
  /**
   * settings: get_booking_ops_settings cevabi; suspects: [{ id, name, checkIn, checkOut }]
   */
  function renderSettings(settings, suspects, ctx) {
    const c = ctx || {};
    const s = settings || {};
    const d = c.drafts || {};
    const val = (k, v) => (k in d ? d[k] : (v || ''));
    const list = suspects || [];
    return h('details', { class: 'rt-more rt-settings', open: c.open ? true : null }, [
      h('summary', { class: 'rt-more__toggle', 'data-rt-more-settings': '1', text: list.length ? `Takip ayarları · ${list.length} mülkte saat doğrulanmadı` : 'Takip ayarları' }),
      h('div', { class: 'rt-settings__body' }, [
        h('div', { class: 'rt-form' }, [
          h('label', { class: 'rt-field' }, [h('span', { class: 'rt-field__label', text: 'Takip başlangıcı' }),
            h('input', { type: 'date', class: 'lex-input rt-input', 'data-rt-draft': 'set:start', value: val('set:start', s.tracking_start) })]),
          h('label', { class: 'rt-field' }, [h('span', { class: 'rt-field__label', text: 'Varsayılan giriş' }),
            h('input', { type: 'time', class: 'lex-input rt-input', 'data-rt-draft': 'set:in', value: val('set:in', s.default_check_in) })]),
          h('label', { class: 'rt-field' }, [h('span', { class: 'rt-field__label', text: 'Varsayılan çıkış' }),
            h('input', { type: 'time', class: 'lex-input rt-input', 'data-rt-draft': 'set:out', value: val('set:out', s.default_check_out) })]),
          h('button', { type: 'button', class: 'lex-btn', 'data-rt-act': 'settings', disabled: c.busy ? true : null, text: 'Kaydet' })
        ]),
        h('p', { class: 'rt-detail__fine', text: 'Takip başlangıcından önce çıkış yapmış konaklamalar "Takip öncesi" görünür; ne tamamlandı ne bekliyor sayılır. Varsayılan saatler yalnız mülkte saat girilmemişse kullanılır.' }),
        list.length ? h('div', { class: 'rt-settings__suspects' }, [
          h('h4', { class: 'rt-detail__title', text: 'Doğrulanmamış giriş/çıkış saatleri' }),
          h('p', { class: 'rt-detail__fine', text: 'Bu mülklerde 15:00 / 11:00 kayıtlı; eski bir varsayılandan gelmiş olabilir. Saatler kendiliğinden değiştirilmez. Doğruysa onaylayın; farklıysa mülk ayarlarından düzeltin.' }),
          h('ul', { class: 'rt-list' }, list.map(p => h('li', { class: 'rt-list__item' }, [
            h('span', { class: 'rt-list__body' }, [h('span', { class: 'rt-list__text', text: p.name }), h('span', { class: 'rt-list__meta', text: `Giriş ${p.checkIn || '—'} · Çıkış ${p.checkOut || '—'}` })]),
            h('button', { type: 'button', class: 'lex-btn lex-btn--inline', 'data-rt-act': 'confirm-times', 'data-rt-ref': p.id, disabled: c.busy ? true : null, text: 'Doğru' })
          ])))
        ]) : null
      ])
    ]);
  }

  return { renderDetail, renderSettings, eventText, historyLines, RATING_LABEL };
}));
