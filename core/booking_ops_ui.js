'use strict';
/**
 * LEXBNB — REZERVASYON TAKIBI ARAYUZU (PR 1: salt okunur)
 *
 * core/booking_ops_tracking.js satirlarini cizer: hizli filtreler, arama,
 * ayrintili filtreler, siralama, masaustunde kompakt tablo, telefonda kart.
 *
 * Guvenlik ve CSP (CLAUDE.md 7): innerHTML yok; dugumler DOM API ile kurulur,
 * metin textContent ile yazilir. Satir ici style= ve on* yok; olaylar kapta
 * tek dinleyiciden (data-rt-* oznitelikleri) gelir.
 *
 * Bu asamada hicbir kayit yazilmaz. Ev hazir, degerlendirme talebi, misafir
 * degerlendirmesi ve ozel istek PR 2'de gelir; o zamana kadar "—".
 *
 * Kullanim:
 *   const ui = BookingOpsUI.mount(el, {
 *     getData: () => ({ rows, today, properties: [{id,key,name}], channels: [{code,name}], notice }),
 *     onOpen: bookingId => {},              // rezervasyon ayrintisi (mevcut panel)
 *     storage: { load: () => obj|null, save: obj => {} },  // filtre tercihi (cihazda)
 *     isPhone: () => bool
 *   });
 *   ui.render();
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./booking_ops_tracking.js'));
  else root.BookingOpsUI = factory(root.BookingOpsTracking);
}(typeof self !== 'undefined' ? self : this, function (T) {
  const BOS = '—';
  const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  // view: masaustu tercihi, viewPhone: telefon tercihi (telefonda varsayilan kart).
  const SAKLANAN = ['quick', 'view', 'viewPhone', 'sort', 'propertyId', 'channel', 'cleaning', 'invoice'];
  const FILTER_FIELDS = ['propertyId', 'channel', 'from', 'to', 'cleaning', 'invoice'];

  // Durum -> [ton, simge, kisa etiket]. Renk tek basina anlam tasimaz: simge + etiket.
  const TON = { done: '✓', pending: '◷', late: '!', muted: '–' };
  const CLEANING = {
    DONE: ['done', 'Tamamlandı'],
    AWAITING_APPROVAL: ['pending', 'Onay bekliyor'],
    PLANNED: ['pending', 'Bekliyor'],
    MISSING: ['pending', 'Görev yok'],
    NONE: ['muted', BOS],
    NOT_YET: ['muted', 'Zamanı gelmedi'],
    UNTRACKED: ['muted', BOS]
  };
  const INVOICE = {
    DONE: ['done', 'Kesildi'],
    PENDING: ['pending', 'Bekliyor'],
    NOT_YET: ['muted', 'Çıkışta'],
    UNKNOWN: ['muted', BOS],
    UNTRACKED: ['muted', BOS]
  };
  const LATER = { UNKNOWN: ['muted', BOS], UNTRACKED: ['muted', BOS] };
  const LATER_TITLE = 'Bu alan bir sonraki aşamada açılacak.';
  const CLEANING_TITLE = {
    AWAITING_APPROVAL: 'Temizlikçi bitirdi; yönetici kontrolü bekleniyor. Gider ve personel borcu kontrolden sonra oluşur.',
    MISSING: 'Bu girişten önce kayıtlı temizlik görevi yok.',
    NONE: 'Bu girişten önce kayıtlı temizlik görevi yok.',
    NOT_YET: 'Önceki misafir henüz çıkmadı ya da giriş birkaç gün sonra.',
    UNTRACKED: 'Takip başlangıcından önce tamamlanmış konaklama.'
  };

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

  function fmtDate(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${Number(m[3])} ${AYLAR[Number(m[2]) - 1]}` : BOS;
  }

  const name2 = (list, v) => ((list.find(x => x[0] === v) || [])[1]) || v;
  const UNTRACKED_TITLE = 'Takip başlangıcından önce tamamlanmış konaklama: ne bekliyor ne tamamlandı sayılır.';
  function status(map, key, title) {
    const [tone, label] = map[key] || ['muted', BOS];
    const t = key === 'UNTRACKED' ? UNTRACKED_TITLE : title;
    // Bilinmeyen deger tek tire: simge eklenmez ("– —" kalabaligi).
    // Gri durum renk tasimaz: simge yalniz kalabalik yapar, metin yeter.
    if (label === BOS || tone === 'muted') return h('span', { class: 'rt-st rt-st--muted rt-st--none', title: t || null }, [h('span', { class: 'rt-st__label', text: label })]);
    return h('span', { class: `rt-st rt-st--${tone}`, title: t || null }, [
      h('span', { class: 'rt-st__icon', 'aria-hidden': 'true', text: TON[tone] }),
      h('span', { class: 'rt-st__label', text: label })
    ]);
  }
  const cleaningStatus = r => status(CLEANING, r.cleaning, CLEANING_TITLE[r.cleaning]);
  const INVOICE_TITLE = { NOT_YET: 'Fatura takibi çıkıştan sonra başlar.', UNKNOWN: 'Fatura durumu okunamadı; kesilmedi anlamına gelmez.' };
  const invoiceStatus = r => status(INVOICE, r.invoice, INVOICE_TITLE[r.invoice] || null);
  const laterStatus = key => status(LATER, key, key === 'UNKNOWN' ? LATER_TITLE : null);

  function dayDiff(a, b) {
    const x = Date.parse(String(a || '').slice(0, 10) + 'T00:00:00Z');
    const y = Date.parse(String(b || '').slice(0, 10) + 'T00:00:00Z');
    return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / 86400000) : null;
  }

  /** Konaklamanin bugunku hali: renk + metin (renk tek basina anlam tasimaz). */
  function situation(r, today) {
    if (!r.tracked) return ['muted', 'Takip öncesi'];
    if (r.arrivalToday) return ['arrive', 'Bugün giriş'];
    if (r.departureToday) return ['depart', 'Bugün çıkış'];
    if (r.stage === 'STAY') return ['stay', 'Konaklıyor'];
    if (r.stage === 'PRE') {
      const d = dayDiff(today, r.checkIn);
      return ['soon', d === 1 ? 'Yarın giriş' : (d != null && d > 1 ? `Yaklaşan · ${d} gün` : 'Yaklaşan')];
    }
    return ['muted', 'Çıkış yaptı'];
  }

  function stageTag(r, today) {
    const [tone, label] = situation(r, today);
    return h('span', { class: `rt-stage rt-stage--${tone}`, text: label });
  }

  function timeSub(time, source) {
    return source === 'default' ? `${time} · varsayılan` : time;
  }

  /** "28–30 Ara" (ayni ay) ya da "30 Ara – 2 Oca". */
  function fmtRange(a, b) {
    const x = String(a || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    const y = String(b || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (x && y && x[1] === y[1] && x[2] === y[2]) return `${Number(x[3])}–${Number(y[3])} ${AYLAR[Number(x[2]) - 1]}`;
    return `${fmtDate(a)} – ${fmtDate(b)}`;
  }

  function stayLine(r) {
    const parts = [fmtRange(r.checkIn, r.checkOut), `${r.nights} gece`];
    if (r.pax) parts.push(`${r.pax} kişi`);
    parts.push(r.channelName);
    return parts.join(' · ');
  }

  function mount(rootEl, opts) {
    const o = opts || {};
    const saved = (o.storage && typeof o.storage.load === 'function' && o.storage.load()) || {};
    const state = {
      quick: 'all', view: null, viewPhone: null, sort: 'priority', search: '', propertyId: '', channel: '',
      from: '', to: '', cleaning: '', invoice: '', more: false
    };
    SAKLANAN.forEach(k => { if (typeof saved[k] === 'string') state[k] = saved[k]; });
    if (!T.QUICK_FILTERS.some(x => x.key === state.quick)) state.quick = 'all';
    if (!T.SORTS.some(x => x.key === state.sort)) state.sort = 'priority';

    const phone = () => typeof o.isPhone === 'function' && !!o.isPhone();
    const viewKey = () => (phone() ? 'viewPhone' : 'view');
    function viewMode() {
      const v = state[viewKey()];
      if (v === 'list' || v === 'cards') return v;
      return phone() ? 'cards' : 'list';
    }
    function persist() {
      if (!o.storage || typeof o.storage.save !== 'function') return;
      const out = {};
      SAKLANAN.forEach(k => { out[k] = state[k] || ''; });
      try { o.storage.save(out); } catch (_) { /* tercih saklanamazsa ekran calismaya devam eder */ }
    }

    function quickBar(counts) {
      return h('div', { class: 'lex-tabs rt-quick', role: 'group', 'aria-label': 'Hızlı filtreler' },
        T.QUICK_FILTERS.map(x => h('button', {
          type: 'button', class: 'lex-tab', 'data-rt-quick': x.key, 'aria-pressed': state.quick === x.key ? 'true' : 'false'
        }, [x.label, h('span', { class: 'lex-tabs__count', text: String(counts[x.key] || 0) })])));
    }

    function select(name, label, options, value) {
      return h('label', { class: 'rt-field' }, [
        h('span', { class: 'rt-field__label', text: label }),
        h('select', { class: 'lex-input rt-input', 'data-rt-field': name },
          options.map(([v, t]) => h('option', { value: v, selected: v === value ? true : null, text: t })))
      ]);
    }

    function options(data) {
      return {
        villas: [['', 'Tüm villalar']].concat((data.properties || []).map(p => [String(p.id || p.key), p.name])),
        channels: [['', 'Tüm kanallar']].concat((data.channels || []).map(c => [String(c.code), c.name])),
        cleaning: [['', 'Hepsi'], ['pending', 'Bekliyor'], ['done', 'Tamamlandı']],
        invoice: [['', 'Hepsi'], ['pending', 'Bekliyor'], ['done', 'Kesildi']],
        sorts: T.SORTS.map(x => [x.key, x.label])
      };
    }

    function searchField() {
      return h('label', { class: 'rt-field rt-field--search' }, [
        h('span', { class: 'sr-only', text: 'Ara' }),
        h('input', { type: 'search', class: 'lex-input rt-input', placeholder: 'Misafir, villa veya rezervasyon no', 'data-rt-field': 'search', value: state.search, autocomplete: 'off' })
      ]);
    }

    function viewToggle() {
      const view = viewMode();
      return h('div', { class: 'rt-view', role: 'group', 'aria-label': 'Görünüm' }, [
        h('button', { type: 'button', class: 'lex-tab', 'data-rt-view': 'list', 'aria-pressed': view === 'list' ? 'true' : 'false', text: 'Liste' }),
        h('button', { type: 'button', class: 'lex-tab', 'data-rt-view': 'cards', 'aria-pressed': view === 'cards' ? 'true' : 'false', text: 'Kart' })
      ]);
    }

    /** Etkin filtreler: [alan, gorunen metin]. Siralama filtre sayilmaz ama varsayilan degilse gosterilir. */
    function activeFilters(op) {
      const name = (list, v) => ((list.find(x => x[0] === v) || [])[1]) || v;
      const out = [];
      if (state.propertyId) out.push(['propertyId', name(op.villas, state.propertyId)]);
      if (state.channel) out.push(['channel', name(op.channels, state.channel)]);
      if (state.from) out.push(['from', `${fmtDate(state.from)} sonrası`]);
      if (state.to) out.push(['to', `${fmtDate(state.to)} öncesi`]);
      if (state.cleaning) out.push(['cleaning', `Temizlik: ${name(op.cleaning, state.cleaning)}`]);
      if (state.invoice) out.push(['invoice', `Fatura: ${name(op.invoice, state.invoice)}`]);
      return out;
    }

    function phoneControls(data) {
      const op = options(data);
      const active = activeFilters(op);
      const sortLabel = state.sort !== 'priority' ? name2(op.sorts, state.sort) : '';
      const row = h('div', { class: 'rt-controls rt-controls--phone' }, [
        searchField(),
        h('button', {
          type: 'button', class: 'lex-btn rt-filter-btn', 'data-rt-panel': '1', 'aria-expanded': state.more ? 'true' : 'false', 'aria-controls': 'rtFilterPanel'
        }, ['Filtre', active.length ? h('span', { class: 'rt-filter-btn__count', text: String(active.length) }) : null])
      ]);
      const nodes = [row];
      if (active.length || sortLabel) {
        nodes.push(h('div', { class: 'rt-active', role: 'group', 'aria-label': 'Etkin filtreler' },
          active.map(([k, t]) => h('button', { type: 'button', class: 'rt-chip', 'data-rt-unset': k, 'aria-label': `${t} filtresini kaldır` }, [t, h('span', { 'aria-hidden': 'true', class: 'rt-chip__x', text: '×' })]))
            .concat(sortLabel ? [h('span', { class: 'rt-chip rt-chip--info', text: `Sıra: ${sortLabel}` })] : [])));
      }
      if (state.more) {
        nodes.push(h('div', { class: 'rt-panel', id: 'rtFilterPanel' }, [
          h('div', { class: 'rt-panel__grid' }, [
            select('propertyId', 'Villa', op.villas, state.propertyId),
            select('channel', 'Kanal', op.channels, state.channel),
            h('label', { class: 'rt-field' }, [h('span', { class: 'rt-field__label', text: 'Başlangıç' }),
              h('input', { type: 'date', class: 'lex-input rt-input', 'data-rt-field': 'from', value: state.from })]),
            h('label', { class: 'rt-field' }, [h('span', { class: 'rt-field__label', text: 'Bitiş' }),
              h('input', { type: 'date', class: 'lex-input rt-input', 'data-rt-field': 'to', value: state.to })]),
            select('cleaning', 'Temizlik', op.cleaning, state.cleaning),
            select('invoice', 'Fatura', op.invoice, state.invoice),
            select('sort', 'Sıralama', op.sorts, state.sort)
          ]),
          h('div', { class: 'rt-panel__foot' }, [
            h('span', { class: 'rt-field__label', text: 'Görünüm' }),
            viewToggle(),
            active.length ? h('button', { type: 'button', class: 'lex-btn lex-btn--inline', 'data-rt-clear': 'all', text: 'Filtreleri temizle' }) : null,
            h('button', { type: 'button', class: 'lex-btn lex-btn--inline', 'data-rt-panel': '1', text: 'Kapat' })
          ])
        ]));
      }
      return nodes;
    }

    function controls(data) {
      if (phone()) return phoneControls(data);
      const op = options(data);
      const villas = op.villas;
      const channels = op.channels;
      const extraCount = [state.from, state.to, state.cleaning, state.invoice].filter(Boolean).length;
      const row = h('div', { class: 'rt-controls' }, [
        searchField(),
        select('propertyId', 'Villa', villas, state.propertyId),
        select('channel', 'Kanal', channels, state.channel),
        select('sort', 'Sıralama', op.sorts, state.sort),
        viewToggle()
      ]);
      const more = h('details', { class: 'rt-more', open: state.more ? true : null }, [
        h('summary', { class: 'rt-more__toggle', 'data-rt-more': '1', text: extraCount ? `Diğer filtreler (${extraCount})` : 'Diğer filtreler' }),
        h('div', { class: 'rt-controls rt-controls--more' }, [
          h('label', { class: 'rt-field' }, [h('span', { class: 'rt-field__label', text: 'Başlangıç' }),
            h('input', { type: 'date', class: 'lex-input rt-input', 'data-rt-field': 'from', value: state.from })]),
          h('label', { class: 'rt-field' }, [h('span', { class: 'rt-field__label', text: 'Bitiş' }),
            h('input', { type: 'date', class: 'lex-input rt-input', 'data-rt-field': 'to', value: state.to })]),
          select('cleaning', 'Temizlik', op.cleaning, state.cleaning),
          select('invoice', 'Fatura', op.invoice, state.invoice),
          extraCount ? h('button', { type: 'button', class: 'lex-btn lex-btn--inline', 'data-rt-clear': '1', text: 'Temizle' }) : null
        ])
      ]);
      return [row, more];
    }

    function openButton(r, text, cls) {
      return h('button', { type: 'button', class: cls || 'lex-link', 'data-rt-open': String(r.id), text: text || BOS });
    }

    function tableView(rows, today) {
      const head = ['Villa', 'Misafir', 'Giriş', 'Çıkış', 'Ev hazır', 'Temizlik', 'Fatura', 'Yorum talebi', 'Misafir durumu', 'Özel istek'];
      const body = rows.map(r => h('tr', { 'data-rt-row': String(r.id) }, [
        h('td', {}, [h('span', { class: 'lex-cell__main', text: r.villaName }), stageTag(r, today)]),
        h('td', {}, [openButton(r, r.guest || 'Misafir adı yok'), h('span', { class: 'lex-cell__sub', text: [r.code, r.channelName].filter(Boolean).join(' · ') })]),
        h('td', {}, [h('span', { class: 'lex-cell__main', text: fmtDate(r.checkIn) }), h('span', { class: 'lex-cell__sub', text: timeSub(r.checkInTime, r.timeSource.checkIn) })]),
        h('td', {}, [h('span', { class: 'lex-cell__main', text: fmtDate(r.checkOut) }), h('span', { class: 'lex-cell__sub', text: `${timeSub(r.checkOutTime, r.timeSource.checkOut)} · ${r.nights} gece` })]),
        h('td', {}, laterStatus(r.ready)),
        h('td', {}, cleaningStatus(r)),
        h('td', {}, invoiceStatus(r)),
        h('td', {}, laterStatus(r.reviewRequest)),
        h('td', {}, laterStatus(r.tracked ? 'UNKNOWN' : 'UNTRACKED')),
        h('td', {}, laterStatus(r.tracked ? 'UNKNOWN' : 'UNTRACKED'))
      ]));
      return h('div', { class: 'rt-table-wrap' }, h('table', { class: 'lex-table rt-table' }, [
        h('caption', { class: 'sr-only', text: 'Rezervasyon takibi' }),
        h('thead', {}, h('tr', {}, head.map(x => h('th', { scope: 'col', text: x })))),
        h('tbody', {}, body)
      ]));
    }

    // Kart: villa birincil baslik, misafir ikincil; tarih/gece/kisi/kanal tek satir;
    // dort durum iki sutunda (etiket + durum ayni satirda).
    function cardView(rows, today) {
      return h('ul', { class: 'rt-cards' }, rows.map(r => {
        const tone = situation(r, today)[0];
        return h('li', { class: `rt-card rt-card--${tone}`, 'data-rt-row': String(r.id) }, [
          h('div', { class: 'rt-card__top' }, [h('h3', { class: 'rt-card__villa', text: r.villaName }), stageTag(r, today)]),
          openButton(r, r.guest || 'Misafir adı yok', 'lex-link rt-card__guest'),
          h('p', { class: 'rt-card__stay', text: stayLine(r) }),
          h('dl', { class: 'rt-card__grid' }, [
            ['Ev hazır', laterStatus(r.ready)],
            ['Temizlik', cleaningStatus(r)],
            ['Fatura', invoiceStatus(r)],
            ['Yorum', laterStatus(r.reviewRequest)]
          ].map(([k, v]) => h('div', { class: 'rt-card__item' }, [h('dt', { text: k }), h('dd', {}, v)])))
        ]);
      }));
    }

    function render() {
      if (!rootEl) return;
      const data = (typeof o.getData === 'function' ? o.getData() : null) || {};
      const all = data.rows || [];
      const today = data.today;
      const counts = T.quickCounts(all, today);
      const shown = T.sortRows(T.filterRows(all, state, today), state.sort, today);
      const focus = document.activeElement && rootEl.contains(document.activeElement)
        ? { field: document.activeElement.getAttribute('data-rt-field'), panel: document.activeElement.hasAttribute && document.activeElement.hasAttribute('data-rt-panel'), pos: document.activeElement.selectionStart } : null;

      const nodes = [quickBar(counts)].concat(controls(data));
      if (data.notice) nodes.push(h('p', { class: 'rt-notice', text: data.notice }));
      nodes.push(h('p', { class: 'rt-count', 'aria-live': 'polite', text: `${shown.length} rezervasyon` }));
      if (!all.length) nodes.push(h('p', { class: 'rt-empty', text: 'Takip edilecek rezervasyon yok. İptal edilenler bu ekranda gösterilmez.' }));
      else if (!shown.length) nodes.push(h('p', { class: 'rt-empty', text: 'Bu filtreye uyan rezervasyon yok.' }));
      else nodes.push(viewMode() === 'cards' ? cardView(shown, today) : tableView(shown, today));

      while (rootEl.firstChild) rootEl.removeChild(rootEl.firstChild);
      nodes.forEach(n => rootEl.appendChild(n));
      if (focus && focus.panel) {
        const btn = rootEl.querySelector('[data-rt-panel]');
        if (btn) btn.focus();
      } else if (focus && focus.field) {
        const el = rootEl.querySelector(`[data-rt-field="${focus.field}"]`);
        if (el) {
          el.focus();
          if (focus.field === 'search' && typeof el.setSelectionRange === 'function' && focus.pos != null) el.setSelectionRange(focus.pos, focus.pos);
        }
      }
    }

    function onClick(ev) {
      const t = ev.target && ev.target.closest ? ev.target : null;
      if (!t) return;
      const quick = t.closest('[data-rt-quick]');
      if (quick) { state.quick = quick.getAttribute('data-rt-quick'); persist(); render(); return; }
      const view = t.closest('[data-rt-view]');
      if (view) { state[viewKey()] = view.getAttribute('data-rt-view'); persist(); render(); return; }
      const clear = t.closest('[data-rt-clear]');
      if (clear) {
        const fields = clear.getAttribute('data-rt-clear') === 'all' ? FILTER_FIELDS : ['from', 'to', 'cleaning', 'invoice'];
        fields.forEach(k => { state[k] = ''; });
        persist(); render(); return;
      }
      const unset = t.closest('[data-rt-unset]');
      if (unset) {
        const k = unset.getAttribute('data-rt-unset');
        if (FILTER_FIELDS.includes(k)) { state[k] = ''; persist(); render(); }
        return;
      }
      if (t.closest('[data-rt-panel]')) {
        state.more = !state.more;
        render(); return;
      }
      const open = t.closest('[data-rt-open]');
      if (open && typeof o.onOpen === 'function') o.onOpen(open.getAttribute('data-rt-open'));
    }
    function onToggle(ev) {
      if (ev.target && ev.target.classList && ev.target.classList.contains('rt-more')) state.more = !!ev.target.open;
    }
    function onField(ev) {
      const name = ev.target && ev.target.getAttribute && ev.target.getAttribute('data-rt-field');
      if (!name) return;
      if (name === 'search' && ev.type !== 'input') return;
      state[name] = String(ev.target.value || '');
      if (name !== 'search') persist();
      render();
    }

    rootEl.addEventListener('click', onClick);
    rootEl.addEventListener('change', onField);
    rootEl.addEventListener('input', onField);
    rootEl.addEventListener('toggle', onToggle, true);

    return {
      render,
      state: () => Object.assign({}, state),
      destroy() {
        rootEl.removeEventListener('click', onClick);
        rootEl.removeEventListener('change', onField);
        rootEl.removeEventListener('input', onField);
        rootEl.removeEventListener('toggle', onToggle, true);
      }
    };
  }

  /**
   * Uygulamaya baglanti (app.js'te yalniz ince yukleyici kalir; acilis butcesi L-163).
   * deps: appData(), tenantId(), userId(), db() (Supabase istemcisi | null),
   *       ops() (OperationsEngine), isBulkSummary, channelName, open(id), isActive()
   * Bu asamada tek sorgu: property_guest_settings'ten iki saat sutunu (kapi kodu,
   * wifi okunmaz). Hicbir kayit yazilmaz.
   */
  function mountApp(rootEl, deps) {
    const d = deps || {};
    // loadingFor: saati okunan isletme. Baska isletmeye gecilince onceki sorgu yenisini
    // engellemez; gec gelen eski cevap yeni isletmenin saatlerinin yerine yazilmaz.
    let access = { tenantId: null, byProperty: undefined, loadingFor: null };
    const storageKey = () => 'LEXBNB_BOOKING_OPS_FILTERS_' + String((d.userId && d.userId()) || 'anon');
    const ls = () => (typeof localStorage !== 'undefined' ? localStorage : null);

    async function loadTimes(tenantId) {
      access = { tenantId: access.tenantId, byProperty: access.byProperty, loadingFor: tenantId };
      let byProperty = null;
      try {
        const db = d.db && d.db();
        if (db) {
          const { data, error } = await db.from('property_guest_settings')
            .select('property_id, check_in_time, check_out_time').eq('tenant_id', tenantId);
          if (error) throw error;
          byProperty = {};
          (data || []).forEach(r => { byProperty[r.property_id] = { checkIn: r.check_in_time, checkOut: r.check_out_time }; });
        }
      } catch (_) {
        byProperty = null;
      }
      if ((d.tenantId && d.tenantId()) !== tenantId) {
        if (access.loadingFor === tenantId) access = Object.assign({}, access, { loadingFor: null });
        if (!d.isActive || d.isActive()) ui.render();
        return;
      }
      access = { tenantId, byProperty, loadingFor: null };
      if (!d.isActive || d.isActive()) ui.render();
    }

    function getData() {
      const app = (d.appData && d.appData()) || {};
      const tenantId = d.tenantId && d.tenantId();
      if (tenantId && access.tenantId !== tenantId && access.loadingFor !== tenantId) loadTimes(tenantId);
      const ops = d.ops && d.ops();
      const tasks = ops && typeof ops.attachExecutions === 'function'
        ? ops.attachExecutions(app.cleaningTasks || [], app.cleaningExecutions || []) : (app.cleaningTasks || []);
      const properties = Object.entries(app.villas || {}).map(([key, v]) => ({ key, id: (v && v.id) || key, name: (v && v.name) || key }));
      const now = T.nowParts(new Date(), T.DEFAULT_TIMEZONE);
      const byProperty = access.tenantId === tenantId ? access.byProperty : undefined;
      const rows = T.buildRows({
        bookings: app.bookings || [], cleaningTasks: tasks, invoiceRows: app.bookingInvoiceStatus || [],
        properties, accessTimes: byProperty || {}, now, trackingStart: null,
        invoiceKnown: app.bookingInvoiceSchemaReady !== false,
        isBulkSummary: d.isBulkSummary, channelName: d.channelName
      });
      const channels = new Map();
      rows.forEach(r => { const k = String(r.channel || '').toUpperCase(); if (k && !channels.has(k)) channels.set(k, { code: r.channel, name: r.channelName }); });
      const notices = [];
      if (byProperty === null) notices.push('Giriş/çıkış saatleri okunamadı; varsayılan 14:00 / 12:00 gösteriliyor.');
      if (app.bookingInvoiceSchemaReady === false) notices.push('Fatura durumu okunamadı; fatura sütunu "—" gösteriyor (kesilmedi anlamına gelmez).');
      return {
        rows, today: now.date, properties,
        channels: Array.from(channels.values()).sort((a, b) => String(a.name).localeCompare(String(b.name), 'tr')),
        notice: notices.join(' ')
      };
    }

    const ui = mount(rootEl, {
      getData,
      onOpen: id => { if (typeof d.open === 'function') d.open(id); },
      isPhone: () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches,
      // Filtre secimi gorunum tercihidir, is verisi degil: cihazda, kullanici bazinda.
      storage: {
        load: () => { try { return JSON.parse((ls() && ls().getItem(storageKey())) || 'null'); } catch (_) { return null; } },
        save: obj => { try { if (ls()) ls().setItem(storageKey(), JSON.stringify(obj)); } catch (_) { /* gizli pencere */ } }
      }
    });
    return { el: rootEl, render: ui.render, destroy: ui.destroy, state: ui.state, _access: () => Object.assign({}, access) };
  }

  return { mount, mountApp, fmtDate, CLEANING, INVOICE };
}));
