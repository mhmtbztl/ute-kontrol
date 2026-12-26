/**
 * Takvimden aktarim (kullanici 18.12.2026): bir mulkun takvim dosyasini (.ics,
 * Google Takvim "gizli iCal adresi" ya da disa aktarimi) rezervasyon defteri
 * satirlarina cevirir. Cikti, rezervasyon sablonunun sutun adlariyla
 * (FinanceImportEngine.SABLON_SUTUNLARI.BOOKINGS) uretilir; boylece dogrulama,
 * mukerrer/cakisma denetimi, onizleme, yazma ve GERI ALMA mevcut ice aktarma
 * yolundan gecer. Ikinci bir yazma yolu yoktur.
 *
 * Saf modul (Node + tarayici). Kurallar:
 *  - Tum gun etkinliginde takvimde GORUNEN bitis gunu cikis gunudur. iCal'da
 *    DTEND dislayicidir (gorunen son gunun ertesi), bu yuzden cikis = DTEND - 1.
 *    Saatli etkinlikte cikis, bitis aninin Europe/Istanbul tarihidir.
 *  - Gelir aya burada BOLUNMEZ: rezervasyon giris/cikis tarihleriyle tek kayittir,
 *    gecelere tahakkuk defterin isidir (CLAUDE.md 3.4).
 *  - Uydurma yok (3.6): notta tutar yoksa tutar bos kalir ve satir dogrulamada
 *    durur; kanal bulunamazsa bos kalir; kisi sayisi yazilmaz (bos = belirtilmedi).
 *  - "Brut: X Net: Y" varsa brut X, OTA komisyonu X - Y. Yalniz tek tutar varsa
 *    komisyon uydurulmaz.
 *  - Iptal edilmis etkinlik (STATUS:CANCELLED) ve tekrarlayan etkinlik (RRULE)
 *    rezervasyon sayilmaz; atlanir ve nedeni soylenir.
 */
(function (root) {
  'use strict';

  const ISTANBUL_OFFSET_MIN = 180; // 2016'dan beri sabit UTC+3, yaz saati yok.
  const HEADERS = ['Villa', 'Misafir Adı', 'Giriş Tarihi', 'Çıkış Tarihi',
    'Brüt Tutar (TL)', 'Kanal', 'OTA Komisyonu (TL)', 'Durum', 'Kod', 'Not'];

  function isIcs(text) {
    return /^\s*BEGIN:VCALENDAR/i.test(String(text || '').replace(/^﻿/, ''));
  }

  /** Katlanmis satirlari acar (RFC 5545 3.1): bosluk/sekmeyle baslayan satir oncekinin devamidir. */
  function unfold(text) {
    const out = [];
    String(text || '').replace(/^﻿/, '').split(/\r\n|\n|\r/).forEach(line => {
      if ((line.startsWith(' ') || line.startsWith('\t')) && out.length) out[out.length - 1] += line.slice(1);
      else out.push(line);
    });
    return out;
  }

  function unescapeText(v) {
    let s = '';
    for (let i = 0; i < v.length; i++) {
      const c = v[i];
      if (c === String.fromCharCode(92) && i + 1 < v.length) {
        const n = v[++i];
        s += (n === 'n' || n === 'N') ? '\n' : n;
      } else s += c;
    }
    return s;
  }

  /** "DTSTART;VALUE=DATE:20260301" -> { name, params, value } */
  function parseLine(line) {
    let inQuote = false, colon = -1;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '"') inQuote = !inQuote;
      else if (line[i] === ':' && !inQuote) { colon = i; break; }
    }
    if (colon < 0) return null;
    const head = line.slice(0, colon).split(';');
    const params = {};
    head.slice(1).forEach(p => {
      const eq = p.indexOf('=');
      if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
    });
    return { name: head[0].toUpperCase(), params, value: line.slice(colon + 1) };
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  function addDays(iso, days) {
    const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + days));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }

  /**
   * Tarih degeri -> { date: 'YYYY-MM-DD', allDay }.
   * Z ile biten (UTC) zaman Istanbul tarihine cevrilir; TZID'li ya da bolgesiz
   * zaman yerel kabul edilir (Google mulk takvimleri Europe/Istanbul yazar).
   */
  function parseDateValue(prop) {
    if (!prop) return null;
    const v = String(prop.value || '').trim();
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v);
    if (!m) return null;
    const allDay = prop.params.VALUE === 'DATE' || m[4] === undefined;
    if (allDay) return { date: `${m[1]}-${m[2]}-${m[3]}`, allDay: true };
    if (m[7]) {
      const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) + ISTANBUL_OFFSET_MIN * 60000;
      const d = new Date(t);
      return { date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, allDay: false };
    }
    return { date: `${m[1]}-${m[2]}-${m[3]}`, allDay: false };
  }

  /** Takvim metnini etkinliklere ayirir. */
  function parseIcs(text) {
    const lines = unfold(text);
    let calendarName = '';
    const events = [];
    let cur = null, depth = 0;
    lines.forEach(raw => {
      const p = parseLine(raw);
      if (!p) return;
      if (p.name === 'BEGIN') {
        if (String(p.value).toUpperCase() === 'VEVENT' && !cur) { cur = { props: {} }; depth = 0; }
        else if (cur) depth++;
        return;
      }
      if (p.name === 'END') {
        if (cur && depth > 0) { depth--; return; }
        if (cur && String(p.value).toUpperCase() === 'VEVENT') { events.push(cur); cur = null; }
        return;
      }
      if (cur) { if (depth === 0 && !cur.props[p.name]) cur.props[p.name] = p; }
      else if (p.name === 'X-WR-CALNAME' && !calendarName) calendarName = unescapeText(p.value).trim();
    });
    return {
      calendarName,
      events: events.map(e => {
        const txt = k => (e.props[k] ? unescapeText(e.props[k].value).trim() : '');
        return {
          uid: txt('UID'),
          summary: txt('SUMMARY'),
          description: txt('DESCRIPTION'),
          location: txt('LOCATION'),
          status: txt('STATUS').toUpperCase(),
          recurring: !!e.props.RRULE,
          start: parseDateValue(e.props.DTSTART),
          end: parseDateValue(e.props.DTEND)
        };
      })
    };
  }

  /** Giris/cikis: tum gun etkinliginde gorunen bitis gunu = cikis (DTEND - 1). */
  function stayDates(ev) {
    if (!ev.start) return { checkIn: null, checkOut: null };
    if (!ev.end) return { checkIn: ev.start.date, checkOut: null };
    const checkOut = ev.end.allDay ? addDays(ev.end.date, -1) : ev.end.date;
    return { checkIn: ev.start.date, checkOut };
  }

  /** "45.000", "45.000,50 TL", "₺45000" -> sayi; anlasilmazsa null. Turk bicimi: nokta binlik, virgul ondalik. */
  function parseMoney(s) {
    let t = String(s || '').replace(/[₺\s]|TL|tl/g, '');
    if (!t) return null;
    if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
    else if (/\.\d{1,2}$/.test(t) && !/\.\d{3}/.test(t)) t = t.replace(/,/g, '');
    else t = t.replace(/[.,]/g, '');
    const n = Number(t);
    return isFinite(n) ? Math.round(n * 100) / 100 : null;
  }

  function findAmount(text, labels) {
    const re = new RegExp(`(?:${labels})\\s*[:=]?\\s*(₺?\\s*[\\d][\\d.,]*\\s*(?:TL|₺)?)`, 'i');
    const m = re.exec(text);
    return m ? parseMoney(m[1]) : null;
  }

  function foldKey(s) {
    return String(s || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, ' ').trim();
  }

  /** Metinde gecen kanal (katalogdaki ad ya da kod, kelime olarak). En uzun eslesme kazanir. */
  function findChannel(text, channels) {
    const hay = ' ' + foldKey(text) + ' ';
    let best = null, bestLen = 0;
    (channels || []).forEach(c => {
      [c.displayName, c.display_name, c.code].filter(Boolean).forEach(name => {
        const k = foldKey(name);
        if (k && k.length > bestLen && hay.includes(' ' + k + ' ')) { best = c; bestLen = k.length; }
      });
    });
    return best ? (best.displayName || best.display_name || best.code) : '';
  }

  // ---------------------------------------------------------------------------
  // Serbest not okuyucu. Isletmeler tutari, odemeyi ve telefonu etkinlik
  // basligina kendi diliyle yazar ("5k alındı 5k alınacak", "39 BİN TL KART
  // GEÇİLDİ", "bize gelen 13722,8 Fatura:16240"). Okuyucu yalniz emin oldugu
  // kalibi alir; emin olmadigini nedeniyle "belirsiz" der, tahmin etmez.
  // ---------------------------------------------------------------------------

  /** Telefon numaralarini cikarir: +90 5xx xxx xx xx, 05xx..., 5xx xxx xx xx, +966 ..., +49 ... */
  function stripPhones(s) {
    return String(s || '')
      .replace(/\+\d{1,3}(?:[\s.-]?\d){7,12}/g, ' ')
      .replace(/(?<![\d.,])0?5\d{2}(?:[\s.-]?\d){7}(?![\d])/g, ' ');
  }

  // Iki yazim da taninir: "28.495,40" ve OTA'nin "28,495.40" bicimi (kurus dusmez).
  const NUM = '(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)';
  // "24 Aralık'ta" bir tarihtir, tutar degil.
  const DAY_MONTH_RE = /(?<![\d.,])(?:[12]?\d|3[01])\s+(?:ocak|şubat|mart|nisan|may[ıi]s|haziran|temmuz|a[ğg]ustos|eyl[üu]l|ekim|kas[ıi]m|aral[ıi]k)(?:['’]?[a-zçğıöşü]*)/giu;
  const AMOUNT_RE = new RegExp(`(₺|€|\\$|£)?\\s*${NUM}\\s*(bin|k(?![a-zçğıöşü]))?\\s*(tl|try|₺|€|eur|euro|usd|\\$)?(?![\\d])`, 'giu');

  function currencyOf(sym, unit) {
    const u = String(unit || sym || '').toLocaleLowerCase('tr-TR');
    if (u === '€' || u === 'eur' || u === 'euro') return 'EUR';
    if (u === '$' || u === 'usd') return 'USD';
    if (u === '£') return 'GBP';
    return u ? 'TRY' : null;
  }

  /** Metindeki tutarlar, konumlariyla. "12 bin" -> 12000, "18k" -> 18000. Carpansiz 1000 alti sayi "kucuk" isaretlenir. */
  function amountsIn(text) {
    const out = [];
    let m;
    AMOUNT_RE.lastIndex = 0;
    while ((m = AMOUNT_RE.exec(text))) {
      let v = parseMoney(m[2]);
      if (v === null) continue;
      const mult = m[3] ? m[3].toLocaleLowerCase('tr-TR') : '';
      if (mult) v = Math.round(v * 1000 * 100) / 100;
      out.push({ value: v, small: !mult && v < 1000, currency: currencyOf(m[1], m[4]), index: m.index, end: m.index + m[0].length });
    }
    return out;
  }

  function lower(s) { return String(s || '').toLocaleLowerCase('tr-TR'); }

  function methodOf(ctx) {
    const c = lower(ctx);
    if (/nakit|elden/.test(c)) return 'CASH';
    if (/kart|\bkk\b|kredi/.test(c)) return 'CARD';
    if (/havale|eft|iban/.test(c)) return 'BANK_TRANSFER';
    return null;
  }

  const CHANNEL_WORDS = [
    { re: /\bairbnb\b/i, name: 'Airbnb' },
    { re: /\bbooking\b/i, name: 'Booking.com' },
    { re: /\bets\b/i, name: 'ETS' },
    { re: /\bjolly\b/i, name: 'Jolly' },
    { re: /\bexpedia\b/i, name: 'Expedia' }
  ];

  /**
   * Bir etkinligin notunu okur. Donen:
   *   gross, net, currency, channelHint, payments[{amount, method}], due, issues[]
   * issues bos degilse satir "belirsiz"dir; bos ise tutar notla birebir uyusur.
   */
  function parseNote(ev, channels) {
    const raw = [ev.summary, ev.description].filter(Boolean).join(' \n ');
    const text = stripPhones(raw).replace(DAY_MONTH_RE, ' ');
    const low = lower(text);
    const issues = [];
    const amounts = amountsIn(text);
    const after = a => low.slice(a.end, a.end + 40);
    const before = a => low.slice(Math.max(0, a.index - 30), a.index);

    let gross = null, net = null;
    const payments = [];
    let due = 0, dueSeen = false;
    const used = new Set();

    amounts.forEach((a, i) => {
      const b = before(a), n = after(a);
      if (/(br[üu]t|fatura|ets [öo]deme)\s*[:=]?\s*$/.test(b)) { gross = a.value; used.add(i); return; }
      if (/(net|bize gelen|bize gelecek)\s*[:=]?\s*$/.test(b)) { net = a.value; used.add(i); return; }
      if (/^\s*(try\s*)?bize gelecek/.test(n)) { net = a.value; used.add(i); return; }
      // "X alındı", "X kapora alındı", "X peşin alındı", "X kart geçildi", "X'ye alındı", "X ön ödeme"
      const recv = /^[^0-9]{0,25}?(al[ıi]nd[ıi]|ge[çc]ildi|[öo]n [öo]deme|kapora)/.exec(n);
      const todo = /^[^0-9]{0,30}?(al[ıi]nacak|ge[çc]ilecek|giri[şs]te|kap[ıi]da)/.exec(n);
      if (recv && (!todo || recv.index <= todo.index)) {
        payments.push({ amount: a.value, method: methodOf(low.slice(a.index, a.end + recv[0].length + 12)), small: a.small, currency: a.currency });
        used.add(i);
      } else if (todo) {
        due += a.value; dueSeen = true; used.add(i);
        if (a.small) issues.push(`"${a.value}" kısaltma olabilir (bin mi?)`);
      }
    });
    payments.forEach(p => { if (p.small) issues.push(`"${p.amount}" kısaltma olabilir (bin mi?)`); });

    const currencies = new Set(amounts.map(a => a.currency).filter(c => c && c !== 'TRY'));
    const currency = currencies.size ? [...currencies][0] : 'TRY';
    const mixed = currencies.size > 0 && amounts.some(a => !a.currency || a.currency === 'TRY');
    if (currency !== 'TRY') issues.push(mixed ? 'TL ve döviz karışık yazılmış.' : `Tutar ${currency}; kur gerekir.`);
    if (/\biptal\b/.test(low)) issues.push('Notta "iptal" yazıyor.');

    let channelHint = '';
    CHANNEL_WORDS.forEach(c => { if (!channelHint && c.re.test(text)) channelHint = c.name; });
    // Notta "ETS", katalogda "etstur" yazar: ayni kanal.
    const catalogChannel = findChannel(text, channels) || (channelHint === 'ETS' ? findChannel('etstur', channels) : '');

    const paid = payments.reduce((s, p) => s + p.amount, 0);
    if (gross === null && net === null) {
      if ((payments.length || dueSeen) && !mixed) gross = Math.round((paid + due) * 100) / 100;
      else if (payments.length || dueSeen) gross = null;
      else {
        const loose = amounts.filter((a, i) => !used.has(i));
        if (loose.length === 1) {
          gross = loose[0].value;
          if (loose[0].small) issues.push(`"${loose[0].value}" kısaltma olabilir (bin mi?)`);
          // Kanal komisyonlu ise yazilan tutarin brut mu net mi oldugu bilinmez.
          if (channelHint) issues.push('Tutar brüt mü net mi yazmıyor.');
        } else if (loose.length > 1) issues.push('Birden çok tutar var; hangisi rezervasyon tutarı anlaşılmadı.');
        else issues.push('Notta tutar yok.');
      }
    } else if (gross === null && net !== null) {
      issues.push('Yalnız net tutar yazıyor; brüt ve komisyon bilinmiyor.');
    }
    if (gross !== null && net !== null && net > gross) issues.push('Net tutar brütten büyük.');
    // Odeme sekli yazmiyorsa "Yöntem belirtilmedi" (kullanici karari 18.12.2026); belirsiz sayilmaz.
    if (/bor[çc] yok/.test(low) && due > 0) issues.push('"Borç yok" yazıyor ama alınacak tutar var.');

    return { gross, net, currency, channelHint, channel: catalogChannel, payments, due: dueSeen ? due : null, issues };
  }

  /** Misafir adi: ilk tutar/anahtar kelimeden onceki kisim; " - " ile bolunmus basliklarda kanal olmayan parca. */
  function guestFromSummary(summary, channelName) {
    let s = stripPhones(String(summary || ''));
    const parts = s.split(/\s+[-–]\s+/).filter(p => p.trim());
    const nonChannel = p => !CHANNEL_WORDS.some(c => c.re.test(p)) && !/(br[üu]t|net)\s*:/i.test(p) && !/müşteri|rezervasyon/i.test(p);
    if (parts.length >= 2) {
      const name = parts.find(nonChannel);
      if (name) s = name;
    }
    const cut = s.search(/(₺|€|\d|br[üu]t(?![a-zçğıöşü])|net\s*:|fatura|bize gel)/i);
    if (cut >= 0) s = s.slice(0, cut);
    CHANNEL_WORDS.forEach(c => { s = s.replace(c.re, ' '); });
    if (channelName) s = s.replace(new RegExp(channelName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), ' ');
    s = s.replace(/\b(sm|dm|tur)\b\.?/ig, ' ').replace(/\bhotels\.com\b/ig, ' ').replace(/^\s*misafir\s+/i, '');
    return s.replace(/\s{2,}/g, ' ').replace(/^[\s\-–|,:.]+|[\s\-–|,:.]+$/g, '').trim();
  }

  /**
   * Takvim -> ice aktarma kaynagi. property: mulkun ice aktarmada taninan adi
   * (bos ise takvim adi denenir; dogrulama eslesmeyeni "Mülk bulunamadı" diye durdurur).
   */
  function toImportSource(text, options = {}) {
    const cal = parseIcs(text);
    const resolved = options.properties ? resolveProperty(cal.calendarName, options.properties) : null;
    const villa = String(options.property || (resolved && resolved.name) || cal.calendarName || '').trim();
    const rows = [], skipped = [];
    cal.events.forEach(ev => {
      const label = ev.summary || ev.uid || 'etkinlik';
      if (ev.status === 'CANCELLED') { skipped.push({ label, reason: 'Takvimde iptal edilmiş.' }); return; }
      if (ev.recurring) { skipped.push({ label, reason: 'Tekrarlayan etkinlik; rezervasyon sayılmadı.' }); return; }
      const { checkIn, checkOut } = stayDates(ev);
      const note = parseNote(ev, options.channels);
      const commission = note.gross !== null && note.net !== null ? Math.round((note.gross - note.net) * 100) / 100 : null;
      const issues = note.issues.slice();
      if (checkIn && checkOut && checkOut <= checkIn) issues.push('Takvimde tek gün; çıkış günü girişle aynı.');
      const guest = guestFromSummary(ev.summary, note.channel);
      if (!guest) issues.push('Misafir adı anlaşılmadı.');
      rows.push({
        Villa: villa,
        'Misafir Adı': guest,
        'Giriş Tarihi': checkIn || '',
        'Çıkış Tarihi': checkOut || '',
        'Brüt Tutar (TL)': note.gross === null ? '' : String(note.gross),
        Kanal: note.channel || note.channelHint,
        'OTA Komisyonu (TL)': commission === null ? '' : String(commission),
        Durum: '',
        Kod: ev.uid ? bookingCodeFor(ev.uid) : '',
        Not: [ev.summary, ev.description].filter(Boolean).join('\n'),
        __ical: { uid: ev.uid, net: note.net, currency: note.currency, payments: note.payments, due: note.due, issues }
      });
    });
    return { kind: 'ICS', calendarName: cal.calendarName, headers: HEADERS.slice(), rows, skipped };
  }

  /** Birden cok takvim dosyasi (her villa ayri takvim) tek onizlemede. */
  function mergeSources(list, fileName) {
    const rows = [], skipped = [], names = [];
    (list || []).forEach(s => { rows.push(...s.rows); skipped.push(...s.skipped); names.push(s.calendarName || s.fileName || ''); });
    return { kind: 'ICS', fileName: fileName || names.filter(Boolean).join(', '), sheetNames: ['ICS'],
      calendarName: names.join(', '), calendars: names, headers: HEADERS.slice(), rows, skipped };
  }

  // ---------------------------------------------------------------------------
  // Mukerrer engeli (kullanici 18.12.2026: "2 kere girerse ciro artar").
  // Takvim daha once LexBnB'ye aktarildi; saticilar takvime yazmaya devam ediyor.
  // Bir takvim etkinligi YALNIZ asagidakilerin hicbiri tutmuyorsa "yeni"dir:
  //   1. Ayni etkinlik (UID) daha once bu aktarimla yazildi -> rezervasyon kodu.
  //   2. Ayni mulkte tarihleri ortusen aktif rezervasyon var (onceki elle/dosyayla
  //      girilmis kayit dahil). Tarihler birebir ayniysa "var", degilse "degismis";
  //      degismis kayit ASLA kendiliginden yazilmaz, kullanici LexBnB'de duzeltir.
  //   3. Ayni mulkte ayni tarihli IPTAL rezervasyon var -> kullanici iptal etmis.
  //   4. Konaklamanin degdigi ay, o mulkun TOPLU AKTARIM ozetinin ayindaysa ->
  //      ayin cirosu ozette zaten duruyor (CLAUDE.md L-103); tarihleri ortusmese de.
  // ---------------------------------------------------------------------------

  /** Takvim etkinliginin kalici rezervasyon kodu: ayni etkinlik ikinci kez yazilmaz. */
  function bookingCodeFor(uid) {
    let h1 = 5381, h2 = 52711;
    const s = String(uid || '');
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = ((h1 << 5) + h1 + c) | 0;
      h2 = ((h2 << 5) + h2 ^ c) | 0;
    }
    return 'TAKVIM-' + (h1 >>> 0).toString(36).toUpperCase() + (h2 >>> 0).toString(36).toUpperCase();
  }

  function isBulk(b) {
    return /^TOPLU\s+AKTARIM(?:\s*[—–-]|\s|$)/i.test(String((b && (b.guest || b.guest_name)) || '').trim());
  }

  function monthsOfStay(checkIn, checkOut) {
    const out = new Set();
    if (!checkIn) return out;
    const last = checkOut && checkOut > checkIn ? addDays(checkOut, -1) : checkIn;
    let ym = checkIn.slice(0, 7);
    while (ym <= last.slice(0, 7)) {
      out.add(ym);
      const y = +ym.slice(0, 4), m = +ym.slice(5, 7);
      ym = m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
    }
    return out;
  }

  /**
   * Gruplar: EXISTING (var), CHANGED (degismis), CANCELLED_IN_LEDGER (LexBnB'de iptal),
   * BULK_COVERED (toplu ozette), UNCLEAR (belirsiz), NEW (yeni). Yalniz NEW yazilir.
   * item: { propertyId, checkIn, checkOut, gross, uid, issues }
   * existing: rezervasyonlar ({ propertyId|property_id, checkIn|check_in, checkOut|check_out, status, guest, gross, code|booking_code })
   */
  function classify(item, existing) {
    const list = (existing || []).map(b => ({
      propertyId: b.propertyId || b.property_id,
      checkIn: String(b.checkIn || b.check_in || '').slice(0, 10),
      checkOut: String(b.checkOut || b.check_out || '').slice(0, 10),
      cancelled: String(b.status || '').toUpperCase() === 'CANCELLED',
      bulk: isBulk(b),
      gross: Number(b.gross !== undefined ? b.gross : b.gross_amount),
      code: b.code || b.booking_code || '',
      guest: b.guest || b.guest_name || '',
      raw: b
    }));
    const code = item.uid ? bookingCodeFor(item.uid) : '';
    const same = b => b.checkIn === item.checkIn && b.checkOut === item.checkOut;
    const describe = b => `${b.guest || 'kayıt'} (${b.checkIn} → ${b.checkOut})`;

    const byCode = code && list.find(b => b.code === code);
    if (byCode) {
      const amountDiffers = item.gross !== null && item.gross !== undefined && Math.abs(byCode.gross - item.gross) >= 1; // kurus farki degisiklik sayilmaz
      if (byCode.propertyId === item.propertyId && same(byCode) && !amountDiffers) return { group: 'EXISTING', match: byCode.raw, reason: 'Bu takvim etkinliği daha önce aktarıldı.' };
      return { group: 'CHANGED', match: byCode.raw, reason: `Takvimde değişmiş; LexBnB'deki kayıt: ${describe(byCode)}.` };
    }
    const mine = list.filter(b => b.propertyId === item.propertyId && item.propertyId);
    if (item.checkIn && item.checkOut && item.checkOut > item.checkIn) {
      const overlap = mine.find(b => !b.cancelled && !b.bulk && b.checkIn < item.checkOut && item.checkIn < b.checkOut);
      if (overlap) {
        if (same(overlap)) return { group: 'EXISTING', match: overlap.raw, reason: `LexBnB'de var: ${describe(overlap)}.` };
        return { group: 'CHANGED', match: overlap.raw, reason: `Aynı tarihlerde başka kayıt var: ${describe(overlap)}. Tarihler farklı.` };
      }
    }
    const cancelled = mine.find(b => b.cancelled && same(b));
    if (cancelled) return { group: 'CANCELLED_IN_LEDGER', match: cancelled.raw, reason: `LexBnB'de iptal edilmiş: ${describe(cancelled)}.` };
    const months = monthsOfStay(item.checkIn, item.checkOut);
    const bulk = mine.find(b => b.bulk && !b.cancelled && [...monthsOfStay(b.checkIn, b.checkOut)].some(m => months.has(m)));
    if (bulk) return { group: 'BULK_COVERED', match: bulk.raw, reason: `Bu ayın cirosu toplu özette: ${bulk.guest}.` };
    if (item.issues && item.issues.length) return { group: 'UNCLEAR', match: null, reason: item.issues.join(' ') };
    return { group: 'NEW', match: null, reason: '' };
  }

  /** Takvim adini isletmenin mulkune baglar: "Villa Seyir" -> SEYİR. Iki mulke uyarsa baglamaz. */
  function resolveProperty(calendarName, properties) {
    const want = [foldKey(calendarName), foldKey(String(calendarName || '').replace(/^\s*villa\s+/i, ''))].filter(Boolean);
    const hits = (properties || []).filter(p => [p.name, p.slug, p.key].filter(Boolean).some(n => {
      const k = foldKey(n);
      return want.includes(k) || want.includes(foldKey(String(n).replace(/^\s*villa\s+/i, '')));
    }));
    return hits.length === 1 ? hits[0] : null;
  }

  const GROUP_ORDER = ['NEW', 'UNCLEAR', 'CHANGED', 'EXISTING', 'CANCELLED_IN_LEDGER', 'BULK_COVERED', 'DISMISSED'];
  const GROUP_LABEL = {
    NEW: 'Yeni — eklenecek',
    UNCLEAR: 'Belirsiz — eklenmeyecek',
    CHANGED: 'Değişmiş — LexBnB\'de düzeltin',
    EXISTING: 'LexBnB\'de zaten var',
    CANCELLED_IN_LEDGER: 'LexBnB\'de iptal edilmiş',
    BULK_COVERED: 'Toplu aylık özette var',
    DISMISSED: 'Yoksaydığınız — eklenmeyecek'
  };

  /**
   * Ice aktarma dogrulamasinin sonucunu takvim gruplarina ayirir. Yalniz NEW
   * gruptaki dogrulanmis satir yazilir; digerleri `icalSkip` ile isaretlenir.
   * Siniflandirma dogrulamadan ONCE gelir: tutari yazilmamis ama LexBnB'de
   * zaten duran etkinlik "belirsiz" degil "var"dir.
   */
  function groupImport(result, source, options = {}) {
    const properties = options.properties || [];
    const existing = options.existingBookings || [];
    const valid = new Map((result.validatedRows || []).map(v => [v.rowNum, v]));
    const errs = new Map();
    (result.errors || []).concat(result.overlaps || []).forEach(e => {
      errs.set(e.rowNum, (errs.get(e.rowNum) || []).concat(e.errors || []));
    });
    const groups = {};
    GROUP_ORDER.forEach(g => { groups[g] = []; });
    (source.rows || []).forEach((raw, i) => {
      const rowNum = i + 2;
      const meta = raw.__ical || {};
      const v = valid.get(rowNum);
      const prop = v ? { id: v.propertyId } : resolveProperty(raw.Villa, properties);
      const gross = raw['Brüt Tutar (TL)'] === '' ? null : Number(raw['Brüt Tutar (TL)']);
      const checkIn = raw['Giriş Tarihi'] || null, checkOut = raw['Çıkış Tarihi'] || null;
      const issues = (meta.issues || []).slice();
      if (!prop) issues.unshift(`Takvim "${raw.Villa}" bir mülkle eşleşmedi.`);
      const c = prop
        ? classify({ propertyId: prop.id, checkIn, checkOut, gross, uid: meta.uid, issues }, existing)
        : { group: 'UNCLEAR', reason: issues.join(' ') };
      let group = c.group, reason = c.reason;
      if (group === 'NEW' && (!v || errs.has(rowNum))) {
        group = 'UNCLEAR';
        reason = (errs.get(rowNum) || ['Doğrulanamadı.']).join(' ');
      }
      if (v) {
        v.icalGroup = group;
        v.icalSkip = group !== 'NEW';
        v.icalPayments = meta.payments || [];
        v.icalDue = meta.due;
      }
      groups[group].push({
        rowNum, villa: raw.Villa, guest: raw['Misafir Adı'], checkIn, checkOut, gross,
        channel: raw.Kanal, note: raw.Not, reason, payments: meta.payments || [], due: meta.due,
        matchId: c.match ? (c.match.id || null) : null
      });
    });
    result.icalGroups = groups;
    result.icalSkipped = source.skipped || [];
    return result;
  }

  /**
   * Yazilan rezervasyonlarin tahsilat satirlari (kullanici karari 21.12.2026):
   * notta "alindi" yazan TL tutar odemedir; tarih giris gunu (giris gelecekteyse
   * bugun: alinmis para gelecekte alinmis olamaz); yontem nottan ya da NULL
   * ("Yontem belirtilmedi"). "Alinacak" tutar yazilmaz, kalan borc olarak gorunur.
   * written: [{rowNum, id}] — sunucunun dondurdugu rezervasyon kimlikleri.
   */
  function paymentRowsFor(validatedRows, written, today) {
    const byRow = new Map((validatedRows || []).map(v => [v.rowNum, v]));
    const out = [];
    (written || []).forEach(w => {
      const v = byRow.get(w.rowNum);
      if (!v || v.icalSkip || !w.id) return;
      const paidOn = today && v.checkIn > today ? today : v.checkIn;
      (v.icalPayments || [])
        .filter(p => p && Number(p.amount) > 0 && (!p.currency || p.currency === 'TRY'))
        .forEach((p, i) => out.push({
          rowNum: w.rowNum,
          booking_id: w.id,
          paid_on: paidOn,
          amount: Math.round(Number(p.amount) * 100) / 100,
          kind: i === 0 ? 'DEPOSIT' : 'INTERIM',
          method: p.method || null,
          note: 'Takvimden aktarıldı'
        }));
    });
    return out;
  }

  const api = { paymentRowsFor, mergeSources, groupImport, resolveProperty, GROUP_ORDER, GROUP_LABEL, classify, bookingCodeFor, monthsOfStay, isIcs, parseIcs, stayDates, parseMoney, parseNote, guestFromSummary, findChannel, toImportSource, HEADERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.IcalBookingImport = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
