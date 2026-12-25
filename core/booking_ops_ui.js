'use strict';
/**
 * LEXBNB — REZERVASYON TAKIBI ARAYUZU
 *
 * core/booking_ops_tracking.js satirlarini cizer: hizli filtreler, arama,
 * ayrintili filtreler, siralama, masaustunde kompakt tablo, telefonda kart.
 *
 * PR 2 (phase145): dort temel durum (ev hazir, temizlik, fatura, yorum talebi)
 * yetkisi olana tek dokunusluk dugmedir (simge + kisa etiket). Misafir adina
 * dokunmak operasyon detayini acar (istekler, degerlendirme, notlar, gecmis;
 * core/booking_ops_detail.js). Mevcut finans paneli ayri dugmeyle acilir.
 * Yazma mountApp'te, core/booking_ops_service.js uzerinden yapilir.
 *
 * Guvenlik ve CSP (CLAUDE.md 7): innerHTML yok; dugumler DOM API ile kurulur,
 * metin textContent ile yazilir. Satir ici style= ve on* yok; olaylar kapta
 * tek dinleyiciden (data-rt-* oznitelikleri) gelir.
 *
 * Kullanim:
 *   const ui = BookingOpsUI.mount(el, {
 *     getData: () => ({ rows, today, properties, channels, notice, flash, busy, can, opsReady, ... }),
 *     onOpen: bookingId => {},              // rezervasyon finans paneli (mevcut)
 *     onAction: (act, id, ref, value) => {},// tek dokunus ve detay islemleri
 *     storage: { load, save }, isPhone: () => bool, detail: BookingOpsDetail
 *   });
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./booking_ops_tracking.js'), root);
  else root.BookingOpsUI = factory(root.BookingOpsTracking, root);
}(typeof self !== 'undefined' ? self : this, function (T, ROOT) {
  const BOS = '—';
  const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  // view: masaustu tercihi, viewPhone: telefon tercihi (telefonda varsayilan kart).
  const SAKLANAN = ['quick', 'view', 'viewPhone', 'sort', 'propertyId', 'channel', 'cleaning', 'invoice', 'ready', 'review', 'requests'];
  const FILTER_FIELDS = ['propertyId', 'channel', 'from', 'to', 'cleaning', 'invoice', 'ready', 'review', 'requests'];
  const MORE_FIELDS = ['from', 'to', 'cleaning', 'invoice', 'ready', 'review', 'requests'];

  // Durum -> [ton, kisa etiket]. Renk tek basina anlam tasimaz: simge + etiket.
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
  const READY = {
    DONE: ['done', 'Hazır'],
    PENDING: ['pending', 'Bekliyor'],
    NOT_READY: ['late', 'Hazır değil'],
    NOT_YET: ['muted', 'Zamanı gelmedi'],
    NONE: ['muted', BOS],
    UNKNOWN: ['muted', BOS],
    UNTRACKED: ['muted', BOS]
  };
  const REVIEW = {
    DONE: ['done', 'İstendi'],
    PENDING: ['pending', 'Bekliyor'],
    NOT_YET: ['muted', 'Çıkışta'],
    UNKNOWN: ['muted', BOS],
    UNTRACKED: ['muted', BOS]
  };
  const RATING_LABEL = { GOOD: 'İyi', OK: 'Orta', BAD: 'Kötü' };
  const RATING_TONE = { GOOD: 'done', OK: 'pending', BAD: 'late' };
  const UNKNOWN_TITLE = 'Bu bilgi okunamadı (veritabanı güncellemesi bekleniyor); bekliyor anlamına gelmez.';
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
  function statusParts(map, key) {
    const [tone, label] = map[key] || ['muted', BOS];
    // Gri durum renk tasimaz: simge yalniz kalabalik yapar, metin yeter.
    if (label === BOS || tone === 'muted') return { cls: 'rt-st rt-st--muted rt-st--none', nodes: [h('span', { class: 'rt-st__label', text: label })], label };
    return {
      cls: `rt-st rt-st--${tone}`, label,
      nodes: [h('span', { class: 'rt-st__icon', 'aria-hidden': 'true', text: TON[tone] }), h('span', { class: 'rt-st__label', text: label })]
    };
  }
  function status(map, key, title) {
    const p = statusParts(map, key);
    const t = key === 'UNTRACKED' ? UNTRACKED_TITLE : (key === 'UNKNOWN' && !title ? UNKNOWN_TITLE : title);
    return h('span', { class: p.cls, title: t || null }, p.nodes);
  }
  const INVOICE_TITLE = { NOT_YET: 'Fatura takibi çıkıştan sonra başlar.', UNKNOWN: 'Fatura durumu okunamadı; kesilmedi anlamına gelmez.' };

  /** Tek dokunus dugmesi; yetki/veri yoksa duz durum etiketi. */
  function actCell(map, key, title, act, r, opts) {
    const o = opts || {};
    if (!o.enabled) return status(map, key, title);
    const p = statusParts(map, key);
    return h('button', {
      type: 'button', class: `${p.cls} rt-act`, 'data-rt-act': act, 'data-rt-id': String(r.id),
      'aria-pressed': o.pressed == null ? null : (o.pressed ? 'true' : 'false'),
      'aria-label': `${o.name}: ${p.label}. ${o.hint}`, title: o.hint, disabled: o.busy ? true : null
    }, p.nodes);
  }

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
    if (source === 'default') return `${time} · varsayılan`;
    if (source === 'tenant') return `${time} · işletme varsayılanı`;
    if (source === 'unconfirmed') return `${time} · doğrulanmamış`;
    return time;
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

  function ratingTag(r) {
    if (!r.guestRating) return h('span', { class: 'rt-st rt-st--muted rt-st--none' }, [h('span', { class: 'rt-st__label', text: BOS })]);
    const tone = RATING_TONE[r.guestRating] || 'muted';
    return h('span', { class: `rt-st rt-st--${tone}`, title: r.guestRatingNote || null }, [
      h('span', { class: 'rt-st__icon', 'aria-hidden': 'true', text: TON[tone] }), h('span', { class: 'rt-st__label', text: RATING_LABEL[r.guestRating] })]);
  }
  /** "2/3 tamamlandı" + gecikme; istek yoksa "—". */
  function requestsTag(r) {
    const q = r.requests;
    if (!q || !q.total) return h('span', { class: 'rt-st rt-st--muted rt-st--none' }, [h('span', { class: 'rt-st__label', text: BOS })]);
    const tone = q.overdue ? 'late' : (q.done === q.total ? 'done' : 'pending');
    return h('span', { class: `rt-st rt-st--${tone}` }, [
      h('span', { class: 'rt-st__icon', 'aria-hidden': 'true', text: TON[tone] }),
      h('span', { class: 'rt-st__label', text: q.overdue ? `${q.done}/${q.total} · ${q.overdue} gecikti` : `${q.done}/${q.total} tamamlandı` })]);
  }

  function mount(rootEl, opts) {
    const o = opts || {};
    const saved = (o.storage && typeof o.storage.load === 'function' && o.storage.load()) || {};
    const state = {
      quick: 'all', view: null, viewPhone: null, sort: 'priority', search: '', propertyId: '', channel: '',
      from: '', to: '', cleaning: '', invoice: '', ready: '', review: '', requests: '', more: false,
      expanded: null, drafts: {}, settingsOpen: false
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
        ready: [['', 'Hepsi'], ['pending', 'Bekliyor'], ['done', 'Hazır']],
        review: [['', 'Hepsi'], ['pending', 'Bekliyor'], ['done', 'İstendi']],
        requests: [['', 'Hepsi'], ['open', 'Açık istek var'], ['overdue', 'Geciken istek var']],
        sorts: T.SORTS.map(x => [x.key, x.label])
      };
    }
    // Phase145 yoksa yeni filtreler bos sonuc verirdi: gosterilmez.
    function moreSelects(op, data) {
      const list = [select('cleaning', 'Temizlik', op.cleaning, state.cleaning), select('invoice', 'Fatura', op.invoice, state.invoice)];
      if (data.opsReady) list.push(select('ready', 'Ev hazır', op.ready, state.ready), select('review', 'Yorum talebi', op.review, state.review), select('requests', 'Özel istek', op.requests, state.requests));
      return list;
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
      if (state.ready) out.push(['ready', `Ev hazır: ${name(op.ready, state.ready)}`]);
      if (state.review) out.push(['review', `Yorum: ${name(op.review, state.review)}`]);
      if (state.requests) out.push(['requests', name(op.requests, state.requests)]);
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
              h('input', { type: 'date', class: 'lex-input rt-input', 'data-rt-field': 'to', value: state.to })])
          ].concat(moreSelects(op, data), [select('sort', 'Sıralama', op.sorts, state.sort)])),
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
      const extraCount = MORE_FIELDS.map(k => state[k]).filter(Boolean).length;
      const row = h('div', { class: 'rt-controls' }, [
        searchField(),
        select('propertyId', 'Villa', op.villas, state.propertyId),
        select('channel', 'Kanal', op.channels, state.channel),
        select('sort', 'Sıralama', op.sorts, state.sort),
        viewToggle()
      ]);
      const more = h('details', { class: 'rt-more', open: state.more ? true : null }, [
        h('summary', { class: 'rt-more__toggle', 'data-rt-more': '1', text: extraCount ? `Diğer filtreler (${extraCount})` : 'Diğer filtreler' }),
        h('div', { class: 'rt-controls rt-controls--more' }, [
          h('label', { class: 'rt-field' }, [h('span', { class: 'rt-field__label', text: 'Başlangıç' }),
            h('input', { type: 'date', class: 'lex-input rt-input', 'data-rt-field': 'from', value: state.from })]),
          h('label', { class: 'rt-field' }, [h('span', { class: 'rt-field__label', text: 'Bitiş' }),
            h('input', { type: 'date', class: 'lex-input rt-input', 'data-rt-field': 'to', value: state.to })])
        ].concat(moreSelects(op, data), [
          extraCount ? h('button', { type: 'button', class: 'lex-btn lex-btn--inline', 'data-rt-clear': '1', text: 'Temizle' }) : null
        ]))
      ]);
      return [row, more];
    }

    // Misafir adi operasyon detayini acar; finans paneli detaydaki ayri dugmeyle.
    function guestButton(r, cls) {
      const open = state.expanded === String(r.id);
      return h('button', {
        type: 'button', class: cls || 'lex-link', 'data-rt-expand': String(r.id), 'aria-expanded': open ? 'true' : 'false',
        'aria-controls': `rtDetail-${r.id}`, text: r.guest || 'Misafir adı yok'
      });
    }

    /** Dort temel durum: [etiket, dugum]. */
    function coreCells(r, data) {
      const can = data.can || {};
      const busy = !!data.busy;
      const tracked = r.tracked;
      const ops = !!data.opsReady && tracked;
      const ct = r.cleaningTask;
      const cleanAct = !!can.ops && tracked && !!ct && (
        (r.cleaning === 'AWAITING_APPROVAL' && !!(ct.execution && ct.execution.id)) || r.cleaning === 'PLANNED');
      return [
        ['Ev hazır', actCell(READY, r.ready, null, 'ready', r, {
          enabled: ops && !!can.ready && r.ready !== 'UNKNOWN', pressed: r.ready === 'DONE', busy, name: 'Ev hazır',
          hint: r.ready === 'DONE' ? 'Dokun: hazır değil olarak işaretle' : 'Dokun: hazır olarak işaretle'
        })],
        ['Temizlik', actCell(CLEANING, r.cleaning, CLEANING_TITLE[r.cleaning], 'cleaning', r, {
          enabled: cleanAct, busy, name: 'Temizlik',
          hint: r.cleaning === 'AWAITING_APPROVAL' ? 'Dokun: yönetici kontrolünü onayla (gider bu onayla oluşur)' : 'Dokun: temizlikçi imzası olmadan yönetici olarak "yapıldı" işaretle'
        })],
        ['Fatura', actCell(INVOICE, r.invoice, INVOICE_TITLE[r.invoice] || null, 'invoice', r, {
          enabled: ops && !!can.invoice && r.invoice !== 'UNKNOWN', pressed: r.invoice === 'DONE', busy, name: 'Fatura',
          hint: r.invoice === 'DONE' ? 'Dokun: kesilmedi olarak işaretle (onay istenir)' : 'Dokun: kesildi olarak işaretle'
        })],
        ['Yorum', actCell(REVIEW, r.reviewRequest, null, 'review', r, {
          enabled: ops && !!can.sales && r.reviewRequest !== 'UNKNOWN', pressed: r.reviewRequest === 'DONE', busy, name: 'Yorum talebi',
          hint: r.reviewRequest === 'DONE' ? 'Dokun: yorum talebini geri al' : 'Dokun: yorum istendi olarak işaretle'
        })]
      ];
    }

    function detailNode(r, data) {
      const D = o.detail || (ROOT && ROOT.BookingOpsDetail) || null;
      const node = D ? D.renderDetail(r, {
        can: data.can || {}, drafts: state.drafts, history: data.history || {}, names: data.names || {},
        busy: !!data.busy, opsReady: !!data.opsReady, timeZone: data.timeZone
      }) : h('div', { class: 'rt-detail' }, [h('button', { type: 'button', class: 'lex-btn lex-btn--inline', 'data-rt-open': String(r.id), text: 'Rezervasyon panelini aç' })]);
      node.setAttribute('id', `rtDetail-${r.id}`);
      return node;
    }

    function tableView(rows, today, data) {
      const head = ['Villa', 'Misafir', 'Giriş', 'Çıkış', 'Ev hazır', 'Temizlik', 'Fatura', 'Yorum talebi', 'Misafir durumu', 'Özel istek'];
      const body = [];
      rows.forEach(r => {
        const core = coreCells(r, data);
        body.push(h('tr', { 'data-rt-row': String(r.id), class: state.expanded === String(r.id) ? 'is-open' : null }, [
          h('td', {}, [h('span', { class: 'lex-cell__main', text: r.villaName }), stageTag(r, today)]),
          h('td', {}, [guestButton(r), h('span', { class: 'lex-cell__sub', text: [r.code, r.channelName].filter(Boolean).join(' · ') })]),
          h('td', {}, [h('span', { class: 'lex-cell__main', text: fmtDate(r.checkIn) }), h('span', { class: 'lex-cell__sub', text: timeSub(r.checkInTime, r.timeSource.checkIn) })]),
          h('td', {}, [h('span', { class: 'lex-cell__main', text: fmtDate(r.checkOut) }), h('span', { class: 'lex-cell__sub', text: `${timeSub(r.checkOutTime, r.timeSource.checkOut)} · ${r.nights} gece` })]),
          h('td', {}, core[0][1]),
          h('td', {}, core[1][1]),
          h('td', {}, core[2][1]),
          h('td', {}, core[3][1]),
          h('td', {}, ratingTag(r)),
          h('td', {}, requestsTag(r))
        ]));
        if (state.expanded === String(r.id)) body.push(h('tr', { class: 'rt-detail-row' }, h('td', { colspan: String(head.length) }, detailNode(r, data))));
      });
      return h('div', { class: 'rt-table-wrap' }, h('table', { class: 'lex-table rt-table' }, [
        h('caption', { class: 'sr-only', text: 'Rezervasyon takibi' }),
        h('thead', {}, h('tr', {}, head.map(x => h('th', { scope: 'col', text: x })))),
        h('tbody', {}, body)
      ]));
    }

    /** Kartin alt satiri: istek / degerlendirme / not ozeti (yalniz varsa). */
    function cardExtras(r) {
      const parts = [];
      if (r.requests && r.requests.total) parts.push(r.requests.overdue ? `İstek ${r.requests.done}/${r.requests.total} · ${r.requests.overdue} gecikti` : `İstek ${r.requests.done}/${r.requests.total}`);
      if (r.guestRating) parts.push(`Misafir: ${RATING_LABEL[r.guestRating]}`);
      if (r.notes && r.notes.open) parts.push(`${r.notes.open} açık not`);
      return parts.length ? h('p', { class: `rt-card__extra${r.requests && r.requests.overdue ? ' is-late' : ''}`, text: parts.join(' · ') }) : null;
    }

    // Kart: villa birincil baslik, misafir ikincil; tarih/gece/kisi/kanal tek satir;
    // dort durum iki sutunda (etiket + durum ayni satirda).
    function cardView(rows, today, data) {
      return h('ul', { class: 'rt-cards' }, rows.map(r => {
        const tone = situation(r, today)[0];
        const open = state.expanded === String(r.id);
        return h('li', { class: `rt-card rt-card--${tone}${open ? ' is-open' : ''}`, 'data-rt-row': String(r.id) }, [
          h('div', { class: 'rt-card__top' }, [h('h3', { class: 'rt-card__villa', text: r.villaName }), stageTag(r, today)]),
          guestButton(r, 'lex-link rt-card__guest'),
          h('p', { class: 'rt-card__stay', text: stayLine(r) }),
          h('dl', { class: 'rt-card__grid' }, coreCells(r, data).map(([k, v]) => h('div', { class: 'rt-card__item' }, [h('dt', { text: k }), h('dd', {}, v)]))),
          cardExtras(r),
          open ? detailNode(r, data) : null
        ]);
      }));
    }

    function flashBar(f) {
      if (!f || !f.text) return null;
      return h('div', { class: `rt-flash rt-flash--${f.tone || 'info'}`, role: f.tone === 'error' || f.tone === 'conflict' ? 'alert' : 'status' }, [
        h('span', { class: 'rt-flash__text', text: f.text }),
        f.undo ? h('button', { type: 'button', class: 'lex-btn lex-btn--inline', 'data-rt-undo': '1', disabled: f.busy ? true : null, text: 'Geri al' }) : null,
        f.retry ? h('button', { type: 'button', class: 'lex-btn lex-btn--inline', 'data-rt-retry': '1', disabled: f.busy ? true : null, text: 'Yeniden uygula' }) : null,
        h('button', { type: 'button', class: 'lex-btn lex-btn--inline rt-flash__close', 'data-rt-dismiss': '1', 'aria-label': 'Bildirimi kapat', text: '×' })
      ]);
    }

    function focusKey(el) {
      if (!el || !el.getAttribute) return null;
      const a = ['data-rt-field', 'data-rt-panel', 'data-rt-act', 'data-rt-expand', 'data-rt-draft', 'data-rt-undo', 'data-rt-retry'];
      const k = a.find(x => el.hasAttribute && el.hasAttribute(x));
      if (!k) return null;
      return { k, v: el.getAttribute(k), id: el.getAttribute('data-rt-id'), ref: el.getAttribute('data-rt-ref'), value: el.getAttribute('data-rt-value'), pos: el.selectionStart };
    }
    function restoreFocus(f) {
      if (!f) return;
      const same = n => n.getAttribute(f.k) === f.v && n.getAttribute('data-rt-id') === f.id && n.getAttribute('data-rt-ref') === f.ref && n.getAttribute('data-rt-value') === f.value;
      const el = rootEl.querySelectorAll(`[${f.k}]`).find ? rootEl.querySelectorAll(`[${f.k}]`).find(same) : Array.prototype.find.call(rootEl.querySelectorAll(`[${f.k}]`), same);
      const target = el || (f.k === 'data-rt-act' && f.id ? rootEl.querySelector(`[data-rt-expand="${f.id}"]`) : null);
      if (!target) return;
      target.focus();
      if ((f.k === 'data-rt-field' || f.k === 'data-rt-draft') && typeof target.setSelectionRange === 'function' && f.pos != null) {
        try { target.setSelectionRange(f.pos, f.pos); } catch (_) { /* tarih alani */ }
      }
    }

    function render() {
      if (!rootEl) return;
      const data = (typeof o.getData === 'function' ? o.getData() : null) || {};
      const all = data.rows || [];
      const today = data.today;
      const counts = T.quickCounts(all, today);
      const shown = T.sortRows(T.filterRows(all, state, today), state.sort, today);
      const focus = document.activeElement && rootEl.contains(document.activeElement) ? focusKey(document.activeElement) : null;

      const nodes = [quickBar(counts)].concat(controls(data));
      if (data.notice) nodes.push(h('p', { class: 'rt-notice', text: data.notice }));
      const flash = flashBar(data.flash);
      if (flash) nodes.push(flash);
      nodes.push(h('p', { class: 'rt-count', 'aria-live': 'polite', text: `${shown.length} rezervasyon` }));
      if (!all.length) nodes.push(h('p', { class: 'rt-empty', text: 'Takip edilecek rezervasyon yok. İptal edilenler bu ekranda gösterilmez.' }));
      else if (!shown.length) nodes.push(h('p', { class: 'rt-empty', text: 'Bu filtreye uyan rezervasyon yok.' }));
      else nodes.push(viewMode() === 'cards' ? cardView(shown, today, data) : tableView(shown, today, data));
      const D = o.detail || (ROOT && ROOT.BookingOpsDetail) || null;
      if (D && data.settingsVisible) {
        nodes.push(D.renderSettings(data.settings, data.suspects, { drafts: state.drafts, busy: !!data.busy, open: state.settingsOpen }));
      }

      while (rootEl.firstChild) rootEl.removeChild(rootEl.firstChild);
      nodes.forEach(n => rootEl.appendChild(n));
      restoreFocus(focus);
    }

    function act(name, id, ref, value) {
      if (typeof o.onAction === 'function') o.onAction(name, id, ref, value);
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
        const fields = clear.getAttribute('data-rt-clear') === 'all' ? FILTER_FIELDS : MORE_FIELDS;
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
      const exp = t.closest('[data-rt-expand]');
      if (exp) {
        const id = exp.getAttribute('data-rt-expand');
        state.expanded = state.expanded === id ? null : id;
        render(); return;
      }
      const a = t.closest('[data-rt-act]');
      if (a) {
        if (a.hasAttribute('disabled')) return;
        act(a.getAttribute('data-rt-act'), a.getAttribute('data-rt-id'), a.getAttribute('data-rt-ref'), a.getAttribute('data-rt-value'));
        return;
      }
      if (t.closest('[data-rt-undo]')) { act('undo'); return; }
      if (t.closest('[data-rt-retry]')) { act('retry'); return; }
      if (t.closest('[data-rt-dismiss]')) { act('dismiss'); return; }
      const open = t.closest('[data-rt-open]');
      if (open && typeof o.onOpen === 'function') o.onOpen(open.getAttribute('data-rt-open'));
    }
    function onToggle(ev) {
      const el = ev.target;
      if (!el || !el.classList) return;
      if (el.classList.contains('rt-settings')) state.settingsOpen = !!el.open;
      else if (el.classList.contains('rt-more')) state.more = !!el.open;
    }
    function onField(ev) {
      const el = ev.target;
      const draft = el && el.getAttribute && el.getAttribute('data-rt-draft');
      if (draft) { state.drafts[draft] = String(el.value || ''); return; }
      const name = el && el.getAttribute && el.getAttribute('data-rt-field');
      if (!name) return;
      if (name === 'search' && ev.type !== 'input') return;
      state[name] = String(el.value || '');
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
      drafts: () => state.drafts,
      clearDrafts(keys) { (keys || []).forEach(k => { delete state.drafts[k]; }); },
      destroy() {
        rootEl.removeEventListener('click', onClick);
        rootEl.removeEventListener('change', onField);
        rootEl.removeEventListener('input', onField);
        rootEl.removeEventListener('toggle', onToggle, true);
      }
    };
  }

  // datetime-local ('2026-12-26T15:00') -> Europe/Istanbul (2016'dan beri sabit +03:00).
  function localToIso(v) {
    const m = String(v || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
    return m ? `${m[1]}T${m[2]}:${m[3]}:00+03:00` : null;
  }

  /**
   * Uygulamaya baglanti (app.js'te yalniz ince yukleyici kalir; acilis butcesi L-163).
   * deps: appData(), tenantId(), userId(), db() (Supabase istemcisi | null),
   *       ops() (OperationsEngine), isBulkSummary, channelName, open(id), isActive(),
   *       can() -> { ready, sales, invoice, ops, manage }   (istemci rol kapisi; hakem sunucu)
   *       inspect(executionId, true), markDone(taskId)      (mevcut temizlik akislari)
   *       confirm({ message, okText }) -> Promise<bool>,   service, detail (testte)
   * Servis yoksa (eski kurulum / test) yalniz iki saat sutunu okunur, hicbir sey yazilmaz.
   */
  function mountApp(rootEl, deps) {
    const d = deps || {};
    const S = d.service || (ROOT && ROOT.BookingOpsService) || null;
    // loadingFor: verisi okunan isletme. Baska isletmeye gecilince onceki sorgu yenisini
    // engellemez; gec gelen eski cevap yeni isletmenin verisinin yerine yazilmaz.
    let access = { tenantId: null, byProperty: undefined, loadingFor: null, ops: null, settings: null, schemaReady: null, loadedAt: 0, errors: [] };
    let flash = null, busy = false, lastIntent = null, undoIntent = null;
    const history = {};
    const storageKey = () => 'LEXBNB_BOOKING_OPS_FILTERS_' + String((d.userId && d.userId()) || 'anon');
    const ls = () => (typeof localStorage !== 'undefined' ? localStorage : null);
    const currentTenant = () => (d.tenantId && d.tenantId()) || null;
    const rerender = () => { if (!d.isActive || d.isActive()) ui.render(); };

    async function load(tenantId) {
      access = Object.assign({}, access, { loadingFor: tenantId });
      let next;
      try {
        const db = d.db && d.db();
        if (S && db) {
          const r = await S.loadAll(db, tenantId);
          next = { byProperty: r.times, ops: r.schemaReady ? { status: r.status, requests: r.requests, notes: r.notes } : null,
            settings: r.schemaReady ? r.settings : null, schemaReady: r.schemaReady, errors: r.errors || [] };
          if (r.schemaReady && r.partial) next.ops = null;
        } else if (db) {
          const { data, error } = await db.from('property_guest_settings')
            .select('property_id, check_in_time, check_out_time').eq('tenant_id', tenantId);
          if (error) throw error;
          const byProperty = {};
          (data || []).forEach(r => { byProperty[r.property_id] = { checkIn: r.check_in_time, checkOut: r.check_out_time }; });
          next = { byProperty, ops: null, settings: null, schemaReady: null, errors: [] };
        } else next = { byProperty: null, ops: null, settings: null, schemaReady: null, errors: [] };
      } catch (_) {
        next = { byProperty: null, ops: null, settings: null, schemaReady: null, errors: [] };
      }
      if (currentTenant() !== tenantId) {
        if (access.loadingFor === tenantId) access = Object.assign({}, access, { loadingFor: null });
        rerender();
        return;
      }
      access = Object.assign({ tenantId, loadingFor: null, loadedAt: Date.now() }, next);
      rerender();
    }

    function rowFor(id) {
      return lastRows.find(r => String(r.id) === String(id)) || null;
    }
    let lastRows = [];

    function getData() {
      const app = (d.appData && d.appData()) || {};
      const tenantId = currentTenant();
      // Sekmeye her donuste en fazla dakikada bir tazelenir (baskasinin isaretledigi gorulur).
      const stale = access.tenantId === tenantId && S && access.loadedAt && Date.now() - access.loadedAt > 60000 && !busy;
      if (tenantId && ((access.tenantId !== tenantId && access.loadingFor !== tenantId) || (stale && access.loadingFor !== tenantId))) load(tenantId);
      const ops = d.ops && d.ops();
      const tasks = ops && typeof ops.attachExecutions === 'function'
        ? ops.attachExecutions(app.cleaningTasks || [], app.cleaningExecutions || []) : (app.cleaningTasks || []);
      const properties = Object.entries(app.villas || {}).map(([key, v]) => ({ key, id: (v && v.id) || key, name: (v && v.name) || key }));
      const now = T.nowParts(new Date(), T.DEFAULT_TIMEZONE);
      const mine = access.tenantId === tenantId;
      const byProperty = mine ? access.byProperty : undefined;
      const settings = mine ? access.settings : null;
      const opsData = mine ? access.ops : null;
      const rows = T.buildRows({
        bookings: app.bookings || [], cleaningTasks: tasks, invoiceRows: app.bookingInvoiceStatus || [],
        properties, accessTimes: byProperty || {}, now, trackingStart: (settings && settings.tracking_start) || null,
        defaultTimes: settings ? { checkIn: settings.default_check_in, checkOut: settings.default_check_out } : null,
        ops: opsData, invoiceKnown: app.bookingInvoiceSchemaReady !== false,
        isBulkSummary: d.isBulkSummary, channelName: d.channelName
      });
      lastRows = rows;
      const channels = new Map();
      rows.forEach(r => { const k = String(r.channel || '').toUpperCase(); if (k && !channels.has(k)) channels.set(k, { code: r.channel, name: r.channelName }); });
      const notices = [];
      if (byProperty === null) notices.push('Giriş/çıkış saatleri okunamadı; varsayılan 14:00 / 12:00 gösteriliyor.');
      if (app.bookingInvoiceSchemaReady === false) notices.push('Fatura durumu okunamadı; fatura sütunu "—" gösteriyor (kesilmedi anlamına gelmez).');
      if (mine && access.schemaReady === false) notices.push('Ev hazır, yorum talebi, özel istek ve notlar için veritabanı güncellemesi (phase145) bekleniyor; bu alanlar "—" gösteriyor ve değiştirilemiyor.');
      if (mine && access.schemaReady && !opsData) notices.push('Takip bilgileri okunamadı; ev hazır ve yorum talebi "—" gösteriyor (bekliyor anlamına gelmez).');
      const can = Object.assign({ ready: false, sales: false, invoice: false, ops: false, manage: false }, (d.can && d.can()) || {});
      if (!opsData) { can.ready = false; can.sales = false; can.invoice = false; }
      const names = {};
      (app.salesMembers || []).forEach(m => { if (m && m.user_id) names[m.user_id] = m.full_name || m.email || 'Ekip üyesi'; });
      const suspects = [];
      if (byProperty) properties.forEach(p => {
        const t = byProperty[p.id];
        if (t && t.confirmKnown && !t.confirmedAt && (T.normalizeTime(t.checkIn) === T.LEGACY_TIMES.checkIn || T.normalizeTime(t.checkOut) === T.LEGACY_TIMES.checkOut)) {
          suspects.push({ id: p.id, name: p.name, checkIn: T.normalizeTime(t.checkIn), checkOut: T.normalizeTime(t.checkOut) });
        }
      });
      return {
        rows, today: now.date, properties,
        channels: Array.from(channels.values()).sort((a, b) => String(a.name).localeCompare(String(b.name), 'tr')),
        notice: notices.join(' '), flash: flash ? Object.assign({ busy }, flash) : null, busy, can, opsReady: !!opsData,
        history, names, timeZone: T.DEFAULT_TIMEZONE,
        settings, suspects, settingsVisible: !!can.manage && mine && access.schemaReady === true
      };
    }

    // ---- yazma ------------------------------------------------------------------
    function putStatus(row) { if (access.ops && row && row.booking_id) access.ops.status[String(row.booking_id)] = row; }
    function putListRow(kind, row) {
      if (!access.ops || !row || !row.booking_id) return;
      const k = String(row.booking_id);
      const list = (access.ops[kind][k] = (access.ops[kind][k] || []).filter(x => x.id !== row.id));
      list.push(row);
    }
    function putInvoice(row) {
      const app = (d.appData && d.appData()) || {};
      if (!row || !row.booking_id || !Array.isArray(app.bookingInvoiceStatus)) return;
      const i = app.bookingInvoiceStatus.findIndex(x => String(x.booking_id) === String(row.booking_id));
      if (i >= 0) app.bookingInvoiceStatus[i] = row; else app.bookingInvoiceStatus.push(row);
    }
    const findIn = (kind, bookingId, id) => ((access.ops && access.ops[kind][String(bookingId)]) || []).find(x => x.id === id) || null;
    function invoiceRowOf(bookingId) {
      const app = (d.appData && d.appData()) || {};
      return (app.bookingInvoiceStatus || []).find(x => String(x.booking_id) === String(bookingId)) || null;
    }

    /** Niyet: yazilacak SON hali (patch). Surum yazma aninda guncel satirdan alinir. */
    async function exec(intent) {
      const db = d.db && d.db();
      const t = currentTenant();
      const b = intent.bookingId;
      let res;
      if (intent.type === 'status') {
        const cur = access.ops && access.ops.status[String(b)];
        const note = intent.field === 'rating' ? ('note' in intent ? intent.note : ((cur && cur.guest_rating_note) || null)) : null;
        res = await S.setStatus(db, t, b, intent.field, intent.value, cur ? cur.version : 0, note);
        if (res.ok) putStatus(res.row); else if (res.conflict) putStatus(res.current);
      } else if (intent.type === 'request') {
        const cur = intent.id ? findIn('requests', b, intent.id) : null;
        if (intent.id && !cur) return { error: 'NOT_FOUND', message: S.MESSAGES.NOT_FOUND };
        res = await S.saveRequest(db, t, b, Object.assign({}, cur || {}, intent.patch, { id: intent.id || null, version: cur ? cur.version : 0 }));
        if (res.ok) putListRow('requests', res.row); else if (res.conflict) putListRow('requests', res.current);
      } else if (intent.type === 'note') {
        const cur = intent.id ? findIn('notes', b, intent.id) : null;
        if (intent.id && !cur) return { error: 'NOT_FOUND', message: S.MESSAGES.NOT_FOUND };
        res = await S.saveNote(db, t, b, intent.id ? { id: intent.id, state: intent.patch.state, version: cur.version } : { body: intent.patch.body });
        if (res.ok) putListRow('notes', res.row); else if (res.conflict) putListRow('notes', res.current);
      } else if (intent.type === 'invoice') {
        const cur = invoiceRowOf(b);
        const next = Object.assign({ invoice_date: null, invoice_number: null, note: null }, cur || {}, intent.patch, { version: cur ? (cur.version || 1) : 0 });
        if (next.status === 'ISSUED' && !next.invoice_date) next.invoice_date = T.nowParts(new Date(), T.DEFAULT_TIMEZONE).date;
        res = await S.setInvoice(db, t, b, next);
        if (res.ok) putInvoice(res.row); else if (res.conflict && res.current) putInvoice(res.current);
      } else if (intent.type === 'settings') {
        const cur = access.settings || {};
        res = await S.setSettings(db, t, Object.assign({}, intent.patch, { version: cur.version || 0 }));
        const toSettings = row => (row ? { tracking_start: row.tracking_start, default_check_in: row.default_check_in, default_check_out: row.default_check_out, version: row.version, source: 'saved' } : null);
        if (res.ok) access.settings = toSettings(res.row); else if (res.conflict && res.current) access.settings = toSettings(res.current);
      }
      return res || { error: 'ERROR', message: S.MESSAGES.ERROR };
    }

    async function run(intent, okText, undo) {
      if (busy) return;
      if (!S || currentTenant() !== access.tenantId) return;
      busy = true;
      rerender();
      let res;
      try { res = await exec(intent); } catch (_) { res = { error: 'ERROR', message: S.MESSAGES.ERROR }; }
      busy = false;
      if (res.ok) {
        lastIntent = null;
        undoIntent = undo || null;
        flash = { tone: 'ok', text: okText, undo: !!undo };
        if (history[String(intent.bookingId)]) history[String(intent.bookingId)].rows = null;
        if (history[String(intent.bookingId)] && history[String(intent.bookingId)].open) loadHistory(intent.bookingId);
      } else if (res.conflict) {
        lastIntent = intent;
        undoIntent = null;
        flash = { tone: 'conflict', text: 'Bu kayıt siz işlem yaparken başka biri tarafından değiştirildi. Güncel hâli gösteriliyor; değişikliğiniz kaydedilmedi.', retry: true };
        if (!res.current) load(currentTenant());
      } else {
        lastIntent = null;
        flash = { tone: 'error', text: res.message || S.MESSAGES.ERROR };
        if (res.error === 'NOT_FOUND') load(currentTenant());
      }
      rerender();
      return res;
    }

    async function loadHistory(bookingId) {
      const k = String(bookingId);
      history[k] = Object.assign(history[k] || {}, { open: true, rows: null, error: null });
      rerender();
      const res = await S.loadHistory(d.db && d.db(), currentTenant(), bookingId);
      if (!history[k]) return;
      if (res.ok) history[k].rows = res.rows; else history[k].error = res.message;
      rerender();
    }

    const ask = async (message, okText) => (typeof d.confirm === 'function' ? !!(await d.confirm({ message, okText })) : false);

    async function onAction(name, id, ref, value) {
      const drafts = ui.drafts();
      if (name === 'dismiss') { flash = null; undoIntent = null; lastIntent = null; rerender(); return; }
      if (name === 'undo') { const u = undoIntent; undoIntent = null; if (u) await run(u, 'Geri alındı.'); return; }
      if (name === 'retry') { const i = lastIntent; if (i) await run(i, 'Değişikliğiniz güncel kayıt üzerine yeniden uygulandı.'); return; }
      if (name === 'history') {
        const h0 = history[String(id)];
        if (h0 && h0.open) { h0.open = false; rerender(); } else if (S) await loadHistory(id);
        return;
      }
      if (name === 'confirm-times') {
        if (busy || !S) return;
        busy = true; rerender();
        const res = await S.confirmTimes(d.db && d.db(), currentTenant(), ref);
        busy = false;
        if (res.ok && access.byProperty && access.byProperty[ref]) access.byProperty[ref] = Object.assign({}, access.byProperty[ref], { confirmedAt: res.row.times_confirmed_at || new Date().toISOString() });
        flash = res.ok ? { tone: 'ok', text: 'Saatler doğru olarak onaylandı (değiştirilmedi).' } : { tone: 'error', text: res.message };
        rerender();
        return;
      }
      if (name === 'settings') {
        const cur = access.settings || {};
        const pick = (k, v) => (k in drafts ? drafts[k] : v);
        const patch = { tracking_start: pick('set:start', cur.tracking_start), default_check_in: pick('set:in', cur.default_check_in), default_check_out: pick('set:out', cur.default_check_out) };
        const res = await run({ type: 'settings', bookingId: null, patch }, 'Takip ayarları kaydedildi.');
        if (res && res.ok) ui.clearDrafts(['set:start', 'set:in', 'set:out']);
        return;
      }
      const r = rowFor(id);
      if (!r) return;
      const st = r.opsRow || {};
      if (name === 'ready') {
        const next = r.ready === 'DONE' ? 'NOT_READY' : 'READY';
        await run({ type: 'status', bookingId: r.id, field: 'ready', value: next },
          next === 'READY' ? `${r.villaName}: ev hazır olarak işaretlendi.` : `${r.villaName}: ev hazır değil olarak işaretlendi.`,
          { type: 'status', bookingId: r.id, field: 'ready', value: st.ready_state || null });
      } else if (name === 'review') {
        const next = r.reviewRequest === 'DONE' ? 'NOT_REQUESTED' : 'REQUESTED';
        await run({ type: 'status', bookingId: r.id, field: 'review', value: next },
          next === 'REQUESTED' ? `${r.guest || 'Misafir'}: yorum istendi.` : `${r.guest || 'Misafir'}: yorum talebi geri alındı.`,
          { type: 'status', bookingId: r.id, field: 'review', value: st.review_state || null });
      } else if (name === 'rating' || name === 'rating-clear' || name === 'rating-note') {
        const v = name === 'rating' ? value : (name === 'rating-clear' ? null : st.guest_rating || null);
        const noteKey = `rnote:${r.id}`;
        const note = name === 'rating-clear' ? null : (noteKey in drafts ? (drafts[noteKey].trim() || null) : (st.guest_rating_note || null));
        if (name === 'rating-note' && !v) return;
        const res = await run({ type: 'status', bookingId: r.id, field: 'rating', value: v, note },
          v ? `Misafir değerlendirmesi: ${RATING_LABEL[v]}${note ? ' (notla)' : ''}.` : 'Misafir değerlendirmesi kaldırıldı.',
          { type: 'status', bookingId: r.id, field: 'rating', value: st.guest_rating || null, note: st.guest_rating_note || null });
        if (res && res.ok) ui.clearDrafts([noteKey]);
      } else if (name === 'req-add') {
        const desc = String(drafts[`req:${r.id}`] || '').trim();
        if (!desc) { flash = { tone: 'error', text: 'İstek metnini yazın.' }; rerender(); return; }
        const due = localToIso(drafts[`reqdue:${r.id}`]);
        const res = await run({ type: 'request', bookingId: r.id, id: null, patch: { description: desc, due_at: due, note: null, state: 'OPEN' } }, 'Özel istek eklendi.');
        if (res && res.ok) {
          undoIntent = { type: 'request', bookingId: r.id, id: res.row.id, patch: { state: 'CANCELLED' } };
          flash.undo = true;
          ui.clearDrafts([`req:${r.id}`, `reqdue:${r.id}`]);
          rerender();
        }
      } else if (name === 'req-toggle' || name === 'req-cancel') {
        const cur = findIn('requests', r.id, ref);
        if (!cur) return;
        const next = name === 'req-cancel' ? 'CANCELLED' : (cur.state === 'DONE' ? 'OPEN' : 'DONE');
        await run({ type: 'request', bookingId: r.id, id: ref, patch: { state: next } },
          next === 'DONE' ? 'Özel istek tamamlandı.' : next === 'CANCELLED' ? 'Özel istek iptal edildi.' : 'Özel istek yeniden açıldı.',
          { type: 'request', bookingId: r.id, id: ref, patch: { state: cur.state } });
      } else if (name === 'note-add') {
        const body = String(drafts[`note:${r.id}`] || '').trim();
        if (!body) { flash = { tone: 'error', text: 'Not metnini yazın.' }; rerender(); return; }
        const res = await run({ type: 'note', bookingId: r.id, id: null, patch: { body } }, 'Operasyon notu eklendi.');
        if (res && res.ok) ui.clearDrafts([`note:${r.id}`]);
      } else if (name === 'note-toggle') {
        const cur = findIn('notes', r.id, ref);
        if (!cur) return;
        const next = cur.state === 'RESOLVED' ? 'OPEN' : 'RESOLVED';
        await run({ type: 'note', bookingId: r.id, id: ref, patch: { state: next } },
          next === 'RESOLVED' ? 'Not çözüldü olarak işaretlendi.' : 'Not yeniden açıldı.',
          { type: 'note', bookingId: r.id, id: ref, patch: { state: cur.state } });
      } else if (name === 'invoice') {
        // Fatura belgesi: genel geri alma yok; geri donus ayri onayla.
        if (r.invoice === 'DONE') {
          if (!(await ask('Fatura "kesilmedi" olarak işaretlensin mi? Kayıtlı fatura numarası ve tarihi silinir.', 'Kesilmedi yap'))) return;
          await run({ type: 'invoice', bookingId: r.id, patch: { status: 'NOT_ISSUED' } }, 'Fatura kesilmedi olarak işaretlendi.');
        } else {
          await run({ type: 'invoice', bookingId: r.id, patch: { status: 'ISSUED' } }, 'Fatura kesildi olarak işaretlendi. Numara ve tarih rezervasyon panelinden düzenlenir.');
        }
      } else if (name === 'cleaning') {
        // Mevcut iki imzali akis: gider ve borc yalniz bu yollardan dogar; geri alma yok.
        const task = r.cleaningTask;
        if (!task || busy) return;
        let ok = false;
        if (r.cleaning === 'AWAITING_APPROVAL' && task.execution && task.execution.id && typeof d.inspect === 'function') {
          ok = await d.inspect(task.execution.id, true);
        } else if (r.cleaning === 'PLANNED' && typeof d.markDone === 'function') {
          if (!(await ask('Temizlikçi bu temizliği imzalamadı. Yönetici olarak doğrudan "yapıldı" işaretlerseniz temizlikçi imzası KAYDEDİLMEZ; gider ve personel borcu bu işaretle oluşur. Devam edilsin mi?', 'Devam et'))) return;
          ok = await d.markDone(task.id);
        }
        undoIntent = null;
        flash = ok ? { tone: 'ok', text: 'Temizlik kaydedildi. Geri almak için Operasyon ekranını kullanın (gider etkisi olduğu için burada geri alınmaz).' } : null;
        rerender();
      }
    }

    const ui = mount(rootEl, {
      getData,
      onOpen: id => { if (typeof d.open === 'function') d.open(id); },
      onAction: (n, id, ref, value) => { onAction(n, id, ref, value); },
      detail: d.detail,
      isPhone: () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches,
      // Filtre secimi gorunum tercihidir, is verisi degil: cihazda, kullanici bazinda.
      storage: {
        load: () => { try { return JSON.parse((ls() && ls().getItem(storageKey())) || 'null'); } catch (_) { return null; } },
        save: obj => { try { if (ls()) ls().setItem(storageKey(), JSON.stringify(obj)); } catch (_) { /* gizli pencere */ } }
      }
    });
    return {
      el: rootEl, render: ui.render, destroy: ui.destroy, state: ui.state, action: onAction,
      _access: () => Object.assign({}, access), _flash: () => flash
    };
  }

  return { mount, mountApp, fmtDate, localToIso, CLEANING, INVOICE, READY, REVIEW };
}));
