/* Reservation finance UI; persisted state lives in bookings.financial_details.
 * No fiscal defaults: profiles and collection/liability choices are explicit. */
let bookingFinanceDraft = null;
let bookingFinanceCommissionMode = 'rate';
let bookingCleaningIsManual = false;
// K-05 tutar girisi: 'NET' (kanal kesintisinden sonra kalan, varsayilan), 'GROSS'
// (misafirin odedigi) ya da null (eski kayit, belirsiz: tutar donusturulmez).
let bookingEntryMode = 'NET';
// Dovizli rezervasyon (phase133): formdaki tutarlar secilen para birimindedir; kayitta
// kurla TL'ye cevrilir, doviz girdisi input.fx icinde saklanir. Kur tarihi rezervasyonun
// girildigi gundur; duzenlemede kur degismedikce korunur.
let bookingFxRateDate = null;
let bookingFxSavedRate = null;
let bookingFxSavedCurrency = null;
const financeEl = id => document.getElementById(id);
const financeValue = id => financeEl(id)?.value ?? '';
const financeSet = (id, value) => { if (financeEl(id)) financeEl(id).value = value ?? ''; };
const financeText = (id, value) => { if (financeEl(id)) financeEl(id).textContent = value; };

function bookingTaxRowsHtml() {
  return [['vat','KDV'],['accommodation','Konaklama vergisi']].map(([key,label]) => `<fieldset class="booking-tax-card"><legend>${escapeHtml(label)}</legend>
    <p id="financeTaxResult_${key}" class="field-note">—</p>
    <div class="finance-manual-tax"><label for="financeTaxAmount_${key}">Manuel vergi tutarı (₺)</label><input id="financeTaxAmount_${key}" type="number" min="0" step="0.01" data-oninput="calculateLivePreview()">
    <label for="financeCleaningTax_${key}">Bu verginin temizlik gelirine ait payı (₺)</label><input id="financeCleaningTax_${key}" type="number" min="0" step="0.01" data-oninput="calculateLivePreview()"></div>
    <label for="financeCollector_${key}">Vergiyi kim tahsil ediyor?</label><select id="financeCollector_${key}" data-onchange="toggleBookingFinanceSections()"><option value="">Seçin</option><option value="none">İşletmem</option><option value="all">Rezervasyon platformu</option><option value="split">Bir kısmını platform, bir kısmını işletmem</option></select>
    <label class="finance-collector-split" for="financeCollected_${key}">Platformun tahsil ettiği tutar (₺)</label><input class="finance-collector-split" id="financeCollected_${key}" type="number" min="0" step="0.01" data-oninput="calculateLivePreview()">
    <label for="financeLiability_${key}">Vergiyi ödeme yükümlülüğü</label><select id="financeLiability_${key}" data-onchange="toggleBookingFinanceSections()"><option value="">Seçin</option><option value="all">Tamamı işletmemde</option><option value="none">Tamamı platformda</option><option value="split">Paylaşımlı</option></select>
    <label class="finance-liability-split" for="financeLiabilityAmount_${key}">İşletmeme ait yükümlülük (₺)</label><input class="finance-liability-split" id="financeLiabilityAmount_${key}" type="number" min="0" step="0.01" data-oninput="calculateLivePreview()">
  </fieldset>`).join('');
}

function initBookingFinanceForm(booking) {
  if (!financeEl('resTaxEnabled')) return;
  const kayitliFx = booking && typeof BookingFx !== 'undefined' ? BookingFx.bookingFxOf(booking) : null;
  // Dovizli kayit kendi doviz girdisiyle acilir; TL karsiliklari kayitta yeniden hesaplanir.
  bookingFinanceDraft = kayitliFx && kayitliFx.input ? JSON.parse(JSON.stringify(kayitliFx.input))
    : booking?.financialDetails ? JSON.parse(JSON.stringify(booking.financialDetails.input)) : null;
  financeSet('resCurrency', kayitliFx ? kayitliFx.currency : 'TRY');
  financeSet('resFxRate', kayitliFx ? kayitliFx.rate : '');
  bookingFxRateDate = kayitliFx ? (kayitliFx.rateDate || null) : null;
  bookingFxSavedRate = kayitliFx ? Number(kayitliFx.rate) : null;
  bookingFxSavedCurrency = kayitliFx ? kayitliFx.currency : null;
  // Kayitli kur elle girilmis sayilir (TCMB uzerine yazmaz); yeni kayitta kur bos ve otomatik.
  if (financeEl('resFxRate')) {
    financeEl('resFxRate').dataset.auto = kayitliFx ? '' : '1';
    financeEl('resFxRate').dataset.cur = kayitliFx ? kayitliFx.currency : '';
  }
  financeText('resFxRateSource', kayitliFx ? `Kayıtlı kur${kayitliFx.rateDate ? ' · ' + bookingFxTrDate(kayitliFx.rateDate) : ''}` : '');
  applyBookingCurrencyUi();
  bookingFinanceCommissionMode = bookingFinanceDraft?.commissionMode || (booking ? 'amount' : 'rate');
  bookingCleaningIsManual = !!booking;
  financeEl('resTaxRows').innerHTML = bookingTaxRowsHtml();
  fillBookingTaxProfileOptions();
  closeBookingTaxProfileCreator();
  const tax = bookingFinanceDraft?.tax || { enabled: false };
  financeEl('resTaxEnabled').checked = tax.enabled === true;
  financeSet('resTaxMode', tax.mode || 'inclusive');
  financeSet('resTaxProfile', tax.profile ? 'saved' : '');
  financeSet('resInvoiceDate', bookingFinanceDraft?.invoiceDate);
  financeSet('resDiscount', kayitliFx && bookingFinanceDraft ? (bookingFinanceDraft.discount || 0) : (booking?.discount || 0));
  if (bookingFinanceDraft) {
    financeSet('resGross', bookingFinanceDraft.amount);
    financeSet('resCleanFee', bookingFinanceDraft.cleanFee);
    financeSet('resCleanCost', booking?.cleanCost ?? bookingFinanceDraft.cleanCost);
    financeSet('resCommissionRate', bookingFinanceDraft.commissionRate);
    if (kayitliFx) {
      // Formun geri kalani TL kayittan dolar; dovizli kayitta tutarlar doviz girdisinden gelir.
      financeSet('resCommission', bookingFinanceDraft.commission);
      financeSet('resPaymentCommission', Number(bookingFinanceDraft.paymentCommission) > 0 ? bookingFinanceDraft.paymentCommission : '');
    }
  }
  for (const key of ['vat','accommodation']) {
    const t = tax[key] || {};
    financeSet('financeTaxAmount_'+key, t.amount);
    financeSet('financeCleaningTax_'+key, t.cleaningAmount);
    for (const [source,select,input] of [['platformCollected','financeCollector_','financeCollected_'],['businessLiability','financeLiability_','financeLiabilityAmount_']]) {
      const v = t[source];
      financeSet(select+key, v === undefined ? '' : ['all','none'].includes(v) ? v : 'split');
      financeSet(input+key, typeof v === 'number' || (v !== undefined && !['all','none'].includes(v)) ? v : '');
    }
  }
  const extras = bookingFinanceDraft?.extras || [];
  // A posted expense may subsequently have been edited in the expense ledger.
  extras.forEach(e => {
    const posted = (appData.expenses || []).find(x => (x.legacyId || x.legacy_id) === `BF:${booking.id}:${e.id}`);
    // Defterdeki gider TL'dir; dovizli formda kayit kuruyla dovize cevrilip gosterilir.
    if (posted) { e.amount = kayitliFx ? BookingFx.round2(Number(posted.amount) / Number(kayitliFx.rate)) : posted.amount; e.name = posted.description || e.name; e.posted = true; }
  });
  financeEl('resExtrasEnabled').checked = extras.length > 0;
  financeEl('resExtraRows').innerHTML = extras.map(bookingExtraRowHtml).join('');
  financeEl('resPostExpenses').hidden = !(booking && extras.length && canManageTenantRole(activeTenant?.role));
  financeSet('resExpensePostDate','');
  // Kayitli rezervasyon kendi giris yontemiyle acilir; bilinmiyorsa (eski kayit)
  // belirsiz kalir ve tutar donusturulmez. Net alani mevcut rakamdan doldurulur.
  financeSet('resNetAmount','');
  if (booking) {
    bookingEntryMode = 'GROSS';
    try { readExtendedBookingEconomics(); } catch (_) { /* onizleme hatayi gosterir */ }
    const kayitli = String(bookingFinanceDraft?.entryMode || booking.amountEntryMode || '').toUpperCase();
    bookingEntryMode = ['NET','GROSS'].includes(kayitli) ? kayitli : null;
  } else {
    bookingEntryMode = bookingChannelEntryMode(financeValue('resChannel'));
  }
  applyBookingEntryModeUi();
  if (!booking) handleBookingPropertyFinanceChange();
  toggleBookingFinanceSections();
}

/** Kanalin varsayilan giris yontemi (Ayarlar → Kanallar); ayar yoksa Net. */
function bookingChannelEntryMode(channel) {
  const ayar = (typeof appData !== 'undefined' && appData.tenantSettings?.booking_entry_modes) || {};
  return ayar[String(channel || '').toUpperCase()] === 'GROSS' ? 'GROSS' : 'NET';
}
function applyBookingEntryModeUi() {
  const net = bookingEntryMode === 'NET';
  document.querySelectorAll('[data-entry-mode]').forEach(btn => { const on = btn.dataset.entryMode === bookingEntryMode; btn.setAttribute('aria-pressed', String(on)); btn.classList.toggle('is-selected', on); });
  const netEl = financeEl('resNetAmount'), grossEl = financeEl('resGross');
  if (netEl) { netEl.readOnly = !net; netEl.required = net; }
  if (grossEl) { grossEl.readOnly = net; grossEl.required = !net; }
  financeText('resEntryModeNote', bookingEntryMode === null
    ? 'Bu kaydın tutarının net mi brüt mü girildiği bilinmiyor. Tutar değiştirilmedi; doğru olanı seçin.'
    : net ? 'Kanal komisyonu düştükten sonra size kalan tutarı yazın. Brüt tutar kanal oranından hesaplanır.'
      : 'Misafirin ödediği, kanalın komisyonu kestiği tutarı yazın. Net tutar kanal oranından hesaplanır.');
}
/** Kullanici secimi: rakamlar korunur, yalniz hangi tutarin sabit kalacagi degisir. */
function setBookingEntryMode(mode) {
  if (mode !== 'NET' && mode !== 'GROSS') return;
  bookingEntryMode = mode;
  applyBookingEntryModeUi();
  calculateLivePreview();
}
/** Disaridan gelen tutar (hizli rezervasyon) secili yontemin alanina yazilir. */
function setBookingEntryAmount(value) {
  financeSet(bookingEntryMode === 'NET' ? 'resNetAmount' : 'resGross', value);
}
function handleBookingNetAmountInput() { calculateLivePreview(); }

// Doviz secilince sembolu degisen tutar alanlari; temizlik maliyeti (personel) TL kalir.
const BOOKING_FX_LABELS = ['resNetAmount', 'resGross', 'resDeposit', 'resCommission', 'resPaymentCommission', 'resCleanFee', 'resDiscount'];
function bookingFormCurrency() {
  const cur = String(financeValue('resCurrency') || 'TRY').toUpperCase();
  return typeof BookingFx !== 'undefined' && BookingFx.isForeign(cur) ? cur : 'TRY';
}
/** Para birimi secimi: tutar etiketleri ve kur alani. Temizlik maliyeti (personel) TL kalir. */
function applyBookingCurrencyUi() {
  const cur = bookingFormCurrency();
  const yabanci = cur !== 'TRY';
  const sembol = typeof BookingFx !== 'undefined' ? BookingFx.SYMBOLS[cur] : '₺';
  // Etiketler index.html'de "(₺)" ile durur (hizli formla ayni ad); secili sembol yazilir.
  BOOKING_FX_LABELS.forEach(id => {
    const label = document.querySelector ? document.querySelector(`#bookingModal label[for="${id}"]`) : null;
    if (label) label.textContent = label.textContent.replace(/\((₺|€|\$|£)\)/, `(${sembol})`);
  });
  document.querySelectorAll('#bookingModal .res-cur-code').forEach(el => { el.textContent = cur; });
  if (financeEl('resFxRateGroup')) financeEl('resFxRateGroup').hidden = !yabanci;
  if (financeEl('resFxRate')) financeEl('resFxRate').required = yabanci;
  if (!yabanci && financeEl('resFxNote')) { financeEl('resFxNote').hidden = true; financeText('resFxNote', ''); }
}
function bookingFxTrDate(iso) { return String(iso || '').split('-').reverse().join('.'); }
function handleBookingCurrencyChange() {
  applyBookingCurrencyUi();
  const el = financeEl('resFxRate'), cur = bookingFormCurrency();
  // Baska para biriminin kuru tasinmaz: kayitli rezervasyonun kendi dovizine donulurse kayitli kur geri gelir.
  if (el && cur !== 'TRY' && el.dataset.cur !== cur) {
    const kayitli = bookingFxSavedRate !== null && cur === bookingFxSavedCurrency;
    el.value = kayitli ? bookingFxSavedRate : '';
    el.dataset.auto = kayitli ? '' : '1';
    el.dataset.cur = cur;
    financeText('resFxRateSource', '');
  }
  calculateLivePreview();
  autoFillBookingFxRate();
}
/** Asama 2: secilen doviz icin TCMB doviz alis kuru (rezervasyonun girildigi gun). Elle yazilan kur
 *  ezilmez; TCMB kuru yoksa alan bos kalir ve elle yazilir (kur uydurulmaz). */
let bookingFxLookupSeq = 0;
function autoFillBookingFxRate() {
  const el = financeEl('resFxRate'), cur = bookingFormCurrency();
  if (!el || cur === 'TRY' || el.dataset.auto !== '1' || typeof lookupTcmbRate !== 'function') return Promise.resolve(false);
  const seq = ++bookingFxLookupSeq;
  const tarih = bookingFxRateDate || getTodayStr();
  financeText('resFxRateSource', 'TCMB kuru aranıyor…');
  return lookupTcmbRate(cur, tarih).then(r => {
    if (seq !== bookingFxLookupSeq || bookingFormCurrency() !== cur || el.dataset.auto !== '1') return false;
    if (!r) { financeText('resFxRateSource', 'TCMB kuru bulunamadı; kuru elle yazın.'); return false; }
    el.value = String(r.rate).replace('.', ',');
    financeText('resFxRateSource', `TCMB döviz alış kuru · ${bookingFxTrDate(r.bulletinDate)} bülteni. Değiştirebilirsiniz.`);
    calculateLivePreview();
    return true;
  }, () => false);
}
function handleBookingFxRateInput() {
  const el = financeEl('resFxRate');
  if (el) el.dataset.auto = '';
  financeText('resFxRateSource', 'Elle girildi.');
  calculateLivePreview();
}

function fillBookingTaxProfileOptions() {
  const profiles = appData.tenantSettings?.booking_tax_profiles || [];
  financeEl('resTaxProfile').innerHTML = '<option value="">Profil seçin</option>'
    + (bookingFinanceDraft?.tax?.profile ? '<option value="saved">Rezervasyona kaydedilen profil</option>' : '')
    + profiles.map((p,i) => `<option value="${i}">${escapeHtml(p.name)} · ${escapeHtml(p.validFrom)} – ${escapeHtml(p.validTo)}</option>`).join('');
}

// Vergi profili rezervasyon formundan ayrilmadan eklenir (M55, Gorev 9.4.1):
// eskiden profil yalniz Ayarlar'da aciliyordu ve formdan cikinca girilen her
// alan kayboluyordu. Ic ice <form> olamayacagi icin alanlar "required"
// tasimaz (gizli zorunlu alan rezervasyon kaydini kilitlerdi); dogrulama
// Ayarlar'daki formla ayni okuyucudan (readBookingTaxProfileForm) gecer.
function openBookingTaxProfileCreator() {
  const host = financeEl('resTaxProfileCreator'); if (!host) return false;
  host.hidden = false;
  if (!canManageTenantRole(activeTenant?.role)) {
    host.innerHTML = '<p class="field-note">Vergi profilini yalnız işletme yöneticileri tanımlayabilir. Yöneticinizden Ayarlar → Kanallar bölümünde profil eklemesini isteyin.</p>';
    return false;
  }
  host.innerHTML = `<fieldset class="booking-tax-profile-creator" data-onkeydown="handleBookingTaxProfileCreatorKey(event)"><legend>Yeni vergi profili</legend>${bookingTaxProfileFieldsHtml('resNewProfile', false)}
    <p id="resNewProfileError" role="alert" class="text-negative"></p>
    <div class="booking-tax-profile-actions"><button type="button" class="btn btn-primary" data-onclick="saveBookingTaxProfileInline()">Profili kaydet ve seç</button>
    <button type="button" class="btn btn-secondary" data-onclick="closeBookingTaxProfileCreator()">Vazgeç</button></div>
    <p class="field-note">Profil işletme ayarlarına kaydedilir (Ayarlar → Kanallar); rezervasyon formuna girdiğiniz bilgiler korunur.</p></fieldset>`;
  financeEl('resNewProfileName')?.focus?.();
  return true;
}
// Profil alaninda Enter rezervasyon formunu gondermesin; profili kaydeder.
function handleBookingTaxProfileCreatorKey(event) {
  if (event?.key !== 'Enter' || event.target?.tagName === 'BUTTON') return;
  event.preventDefault();
  saveBookingTaxProfileInline();
}
function closeBookingTaxProfileCreator() {
  const host = financeEl('resTaxProfileCreator'); if (!host) return;
  host.hidden = true; host.innerHTML = '';
}
async function saveBookingTaxProfileInline() {
  try {
    const profiles = await appendBookingTaxProfile(readBookingTaxProfileForm('resNewProfile'));
    fillBookingTaxProfileOptions();
    financeSet('resTaxProfile', String(profiles.length - 1));
    closeBookingTaxProfileCreator();
    renderBookingFinanceSettings();
    calculateLivePreview();
    return true;
  } catch (e) {
    financeText('resNewProfileError', 'Vergi profili kaydedilemedi: ' + e.message);
    return false;
  }
}

function bookingExtraRowHtml(e) {
  return `<div class="booking-extra-row" data-extra-id="${escapeHtml(e.id)}"><label>Gider adı<input class="finance-extra-name" maxlength="100" value="${escapeHtml(e.name || '')}" data-oninput="calculateLivePreview()" ${e.posted ? 'readonly' : ''}></label><label>Tutar (₺)<input class="finance-extra-amount" type="number" min="0" step="0.01" value="${escapeHtml(e.amount ?? '')}" data-oninput="calculateLivePreview()" ${e.posted ? 'readonly' : ''}></label>${e.posted ? '<span>Deftere aktarıldı</span>' : `<button type="button" class="btn btn-secondary" data-onclick="removeBookingExtraExpense('${encodeActionArg(e.id)}')">Sil</button>`}</div>`;
}
function addBookingExtraExpense() {
  const host = financeEl('resExtraRows');
  const holder = document.createElement('div');
  holder.innerHTML = bookingExtraRowHtml({ id: crypto.randomUUID(), name: '', amount: '' });
  host.appendChild(holder.firstElementChild);
  host.lastElementChild.querySelector('input').focus();
  calculateLivePreview();
}
function removeBookingExtraExpense(id) {
  Array.from(financeEl('resExtraRows').children).find(row => row.dataset.extraId === id)?.remove();
  calculateLivePreview();
}
function markBookingCleaningManual() { bookingCleaningIsManual = true; calculateLivePreview(); }
function handleBookingGrossFinanceInput() { calculateLivePreview(); }
function handleBookingPropertyFinanceChange() {
  if (!financeValue('resEditId') && !bookingCleaningIsManual) {
    const key = financeValue('resVilla');
    const p = appData.villas?.[key] || Object.values(appData.villas || {}).find(x => x.id === key);
    financeSet('resCleanCost', p?.cleanCost ?? '');
  }
  // U-03: dolu geceler secili villaya gore cizilir.
  if (typeof renderResCalendar === 'function') renderResCalendar();
  calculateLivePreview();
}
function toggleBookingFinanceSections() {
  financeEl('resTaxFields').hidden = !financeEl('resTaxEnabled').checked;
  financeEl('resExtrasFields').hidden = !financeEl('resExtrasEnabled').checked;
  const mode = financeValue('resTaxMode');
  financeText('resGrossExplanation', financeEl('resTaxEnabled').checked && mode === 'exclusive'
    ? 'Vergisiz rezervasyon bedeli; temizlik geliri bu tutara dahildir. İndirim düşüldükten sonra vergiler eklenir.'
    : 'Misafirin ödeyeceği vergi dahil tutar; temizlik geliri içindedir. İndirim ayrıca düşülür.');
  financeEl('resTaxProfileFields').hidden = mode === 'manual';
  document.querySelectorAll('.finance-manual-tax').forEach(el => { el.hidden = mode !== 'manual'; });
  for (const key of ['vat','accommodation']) {
    const card = financeEl('financeCollector_'+key)?.closest('fieldset');
    card?.querySelectorAll('.finance-collector-split').forEach(el => { el.hidden = financeValue('financeCollector_'+key) !== 'split'; });
    card?.querySelectorAll('.finance-liability-split').forEach(el => { el.hidden = financeValue('financeLiability_'+key) !== 'split'; });
  }
  financeText('resTaxExplanation', { inclusive: 'Misafirin ödediği toplam tutara vergiler dahildir. Vergiler bu tutarın içinden hesaplanır, toplam rezervasyon bedeli değişmez.', exclusive: 'Girilen tutar vergisiz rezervasyon bedelidir; temizlik geliri bu tutarın içindedir. Uygulanabilir vergiler üzerine eklenir.', manual: 'Fatura veya platform dökümündeki vergileri ve bunların temizlik gelirine ait payını girin. Vergiler girilen toplam tutarın içindedir.' }[mode]);
  calculateLivePreview();
}

function readExtendedBookingEconomics() {
  const profileKey = financeValue('resTaxProfile');
  const profile = profileKey === 'saved' ? bookingFinanceDraft?.tax?.profile : (appData.tenantSettings?.booking_tax_profiles || [])[Number(profileKey)];
  const tax = { enabled: financeEl('resTaxEnabled').checked, mode: financeValue('resTaxMode'), profile: profileKey === '' ? undefined : profile };
  for (const key of ['vat','accommodation']) {
    const collector = financeValue('financeCollector_'+key), liability = financeValue('financeLiability_'+key);
    tax[key] = { amount: financeValue('financeTaxAmount_'+key), cleaningAmount: financeValue('financeCleaningTax_'+key),
      platformCollected: collector === 'split' ? financeValue('financeCollected_'+key) : collector,
      businessLiability: liability === 'split' ? financeValue('financeLiabilityAmount_'+key) : liability };
  }
  const extras = financeEl('resExtrasEnabled').checked ? Array.from(financeEl('resExtraRows').children).map(row => ({
    id: row.dataset.extraId, name: row.querySelector('.finance-extra-name').value.trim(), amount: row.querySelector('.finance-extra-amount').value
  })) : [];
  let input = { amount: financeValue('resGross') || 0, cleanFee: financeValue('resCleanFee') || 0, discount: financeValue('resDiscount') || 0,
    commission: financeValue('resCommission') || 0, paymentCommission: financeValue('resPaymentCommission') || 0,
    cleanCost: financeValue('resCleanCost') || null, checkIn: financeValue('resCheckIn'), checkOut: financeValue('resCheckOut'), invoiceDate: financeValue('resInvoiceDate'),
    nights: calculateNightsBetween(financeValue('resCheckIn'),financeValue('resCheckOut')), tax, extras,
    commissionMode: bookingFinanceCommissionMode, commissionRate: financeValue('resCommissionRate'),
    commissionBasis: bookingFinanceDraft?.commissionBasis || appData.tenantSettings?.booking_commission_bases?.[financeValue('resChannel')] || 'gross' };
  const money = BookingFinance.money;
  const formRate = () => {
    const rate = input.commissionRate === '' ? getChannelCommissionRate(financeValue('resChannel')) : Number(input.commissionRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) throw new Error('Komisyon oranı 0–100 arasında olmalı.');
    return rate;
  };
  if (bookingEntryMode) input.entryMode = bookingEntryMode;
  let result;
  if (bookingEntryMode === 'NET') {
    // Net sabittir; komisyon bir kez, brutu bulmak icin kullanilir (ikinci kez dusulmez).
    const net = BookingFinance.amount(financeValue('resNetAmount') || 0, 'Net tutar');
    input.netAmount = net;
    if (bookingFinanceCommissionMode === 'rate') {
      const rate = formRate();
      input.amount = BookingFinance.amountFromNet(input, net, rate);
      input.commission = money(BookingFinance.calculate({ ...input, commission: 0 }).gross - net);
      input.commissionRate = rate;
    } else {
      // Gercek kanal kesintisi elle duzeltildi: net ayni kalir, brut ve oran yeniden bulunur.
      const kesinti = BookingFinance.amount(input.commission, 'OTA komisyonu');
      input.amount = BookingFinance.amountFromNet(input, money(net + kesinti), 0);
      input.commission = kesinti;
      const base = BookingFinance.commissionBase(BookingFinance.calculate({ ...input, commission: 0 }), input.commissionBasis);
      input.commissionRate = base > 0 ? Number((kesinti / base * 100).toFixed(2)) : '';
      financeSet('resCommissionRate', input.commissionRate);
    }
    result = BookingFinance.calculate(input);
    financeSet('resGross', input.amount);
    financeSet('resCommission', input.commission);
  } else {
    result = BookingFinance.calculate(input);
    if (bookingFinanceCommissionMode === 'rate') {
      const rate = formRate();
      input.commission = money(BookingFinance.commissionBase(result, input.commissionBasis)*rate/100); input.commissionRate = rate;
      result = BookingFinance.calculate(input);
      financeSet('resCommission',input.commission);
    }
    financeSet('resNetAmount', money(result.gross - result.commission));
  }
  const cur = bookingFormCurrency();
  if (cur !== 'TRY') {
    // Doviz girdisi TL'ye cevrilir; defter, onizleme ve sunucu hesabi TL girdiden yapilir.
    const rate = BookingFx.parseRate(financeValue('resFxRate'));
    if (rate === null) throw new Error(`Kuru yazın: 1 ${cur} kaç TL? (0'dan büyük bir sayı)`);
    const dovizGirdi = JSON.parse(JSON.stringify(input));
    delete dovizGirdi.fx;
    const tahsilEdilecek = money(result.gross - result.commission);
    const kurDegisti = bookingFxSavedRate === null || Math.abs(bookingFxSavedRate - rate) > 1e-9;
    input = BookingFx.scaleFinanceInput(input, rate);
    input.fx = { currency: cur, rate, rateDate: (!kurDegisti && bookingFxRateDate) || getTodayStr(), due: tahsilEdilecek, input: dovizGirdi };
    result = BookingFinance.calculate(input);
  }
  return { ...result, gross: result.gross+Number(input.discount), cleanFee: result.cleaningRevenue+result.cleaningTax,
    cleanCost: result.cleanCost, paymentComm: result.paymentCommission, otaComm: result.commission, nights: input.nights,
    netAfterCommission: result.afterCommission, netToUs: result.remaining, roomRevenue: result.netRoomRevenue,
    nightlyNet: result.adr, commissionRate: input.commissionRate, financeInput: input, financeResult: result };
}

function renderBookingFinancePreview() {
  const ids = ['prevNights','prevRoomRevenue','prevCleanRevenue','prevGrossTotal','prevCommissionRate','prevCommission','prevPaymentCommission','prevNetAfterCommission','prevCleanCost','prevNetToUs','prevNetRevenue','prevNightlyNet','prevPlatformTax','prevBusinessTax','prevTaxTotal','prevAfterTax','prevAfterCleaning','prevOtherExpenses','prevAfterExtras','prevNetBooking'];
  // U-07: bos formda temizlik maliyeti hazir dolu oldugu icin onizleme
  // kirmizi "−₺2.500 kalan" gosteriyordu; tutar yokken kalan hesaplanmaz.
  const tutarAlani = bookingEntryMode === 'NET' ? 'resNetAmount' : 'resGross';
  if (String(financeValue(tutarAlani)).trim() === '') {
    if (bookingEntryMode === 'NET') financeSet('resGross', ''); else financeSet('resNetAmount', '');
    ids.forEach(id => financeText(id, '—'));
    const geceler = calculateNightsBetween(financeValue('resCheckIn'), financeValue('resCheckOut'));
    if (geceler > 0) financeText('prevNights', geceler + ' gece');
    financeText('resFinanceError', '');
    if (financeEl('prevNetToUs')) financeEl('prevNetToUs').className = '';
    financeText('resFinanceCompleteness', 'Rezervasyon tutarını girince kalan tutar hesaplanır.');
    return;
  }
  try {
    const e = readExtendedBookingEconomics(), r = e.financeResult;
    const fx = e.financeInput.fx;
    if (financeEl('resFxNote')) {
      financeEl('resFxNote').hidden = !fx;
      financeText('resFxNote', fx ? `Kayda TL olarak geçer: brüt ${BookingFx.format(BookingFx.toTl(fx.input.amount, fx.rate), 'TRY')} (${BookingFx.format(fx.input.amount, fx.currency)} × ${BookingFx.formatRate(fx.rate)}). Ciro ve raporlar TL'dir; aşağıdaki özet TL karşılığıdır.` : '');
    }
    // K-05: ADR tabani OTA komisyonu dusulmus net oda geliridir (defterle ayni).
    const netOda = BookingFinance.money(r.netRoomRevenue - r.commission);
    const cash = n => n === null ? '—' : Number(n).toLocaleString('tr-TR',{style:'currency',currency:'TRY'});
    financeText('resFinanceError','');
    const values = { prevNights: e.nights > 0 ? e.nights+' gece' : '—', prevRoomRevenue: cash(r.netRoomRevenue), prevCleanRevenue: cash(r.cleaningRevenue), prevGrossTotal: cash(r.gross),
      prevCommissionRate: e.financeInput.commissionMode === 'rate' ? '%'+e.commissionRate : '(manuel tutar)', prevCommission: '− '+cash(r.commission), prevPaymentCommission: '− '+cash(r.paymentCommission),
      prevNetAfterCommission: cash(r.afterCommission), prevCleanCost: r.cleanCost === null ? 'Bilinmiyor' : '− '+cash(r.cleanCost), prevNetToUs: cash(r.remaining), prevNetRevenue: cash(netOda), prevNightlyNet: e.nights > 0 ? cash(BookingFinance.money(netOda / e.nights)) : '—', prevNetBooking: cash(BookingFinance.money(r.gross - r.commission)),
      prevPlatformTax: '− '+cash(r.platformTax), prevBusinessTax: '− '+cash(r.businessTaxCash), prevTaxTotal: e.financeInput.tax.enabled ? cash(r.taxTotal) : 'Vergi hesaplanmadı', prevAfterTax: cash(r.afterTax),
      prevAfterCleaning: cash(r.afterCleaning), prevOtherExpenses: '− '+cash(r.otherExpenses), prevAfterExtras: cash(r.remaining) };
    Object.entries(values).forEach(([id,text]) => financeText(id,text));
    financeEl('prevNetToUs').className = r.remaining < 0 ? 'text-negative' : 'text-positive';
    financeText('resFinanceCompleteness', (r.remaining < 0 ? 'Negatif kalan: tanımlı kesintiler geliri aşıyor. ' : '') + (r.cleanCost === null ? 'Temizlik maliyeti bilinmiyor; gösterilen tahmine dahil edilmedi. ' : '') + 'Yükümlülük bilgisi verginin ödendiğini göstermez.');
    for (const [key,amount] of [['vat',r.vat],['accommodation',r.accommodation]]) {
      const rate = e.financeInput.tax.mode === 'manual' ? 'Manuel tutar; oran türetilmedi' : '%'+(e.financeInput.tax.profile?.[key]?.rate ?? '—');
      financeText('financeTaxResult_'+key,rate+' · '+cash(amount));
    }
  } catch (error) {
    ids.forEach(id => financeText(id,'—')); financeText('resFinanceError',error.message);
    financeText('resFinanceCompleteness','Eksik veya geçersiz alanları tamamlayın.');
  }
}

function financeProfileTaxHtml(key,label,prefix='profile',req=' required') {
  return `<fieldset class="booking-tax-card"><legend>${escapeHtml(label)}</legend><label for="${prefix}Rate_${key}">Oran (%)</label><input id="${prefix}Rate_${key}" type="number" min="0" max="100" step="0.01"${req}>
    <label for="${prefix}Base_${key}">Matrah</label><select id="${prefix}Base_${key}"${req}><option value="">Açıkça seçin</option><option value="room">Yalnız oda bedeli</option><option value="cleaning">Yalnız temizlik bedeli</option><option value="both">Oda ve temizlik bedeli</option><option value="none">Hiçbiri / uygulanmaz</option></select>
    <label for="${prefix}Other_${key}">Diğer vergi matraha eklenir mi?</label><select id="${prefix}Other_${key}"${req}><option value="">Açıkça seçin</option><option value="no">Hayır</option><option value="yes">Evet</option></select></fieldset>`;
}
function bookingTaxProfileFieldsHtml(prefix, required) {
  const req = required ? ' required' : '';
  return `<div class="booking-optional-grid">
      <div class="form-group"><label for="${prefix}Name">Profil adı</label><input id="${prefix}Name" maxlength="100"${req}></div>
      <div class="form-group"><label for="${prefix}DateBasis">Oran tarihinin kaynağı</label><select id="${prefix}DateBasis"${req}><option value="">Seçin</option><option value="checkIn">Giriş tarihi</option><option value="checkOut">Çıkış tarihi</option><option value="invoiceDate">Fatura / vergi işlem tarihi</option></select></div>
      <div class="form-group"><label for="${prefix}From">Geçerlilik başlangıcı</label><input id="${prefix}From" type="date"${req}></div><div class="form-group"><label for="${prefix}To">Geçerlilik sonu</label><input id="${prefix}To" type="date"${req}></div>
    </div><div class="booking-tax-grid">${financeProfileTaxHtml('vat','KDV',prefix,req)}${financeProfileTaxHtml('accommodation','Konaklama vergisi',prefix,req)}</div>`;
}
function renderBookingFinanceSettings() {
  const host = financeEl('bookingFinanceSettings'); if (!host) return;
  const profiles = appData.tenantSettings?.booking_tax_profiles || [];
  const canEdit = canManageTenantRole(activeTenant?.role);
  host.innerHTML = `<h3>İsteğe bağlı vergi profilleri</h3><p class="field-note">Doğruladığınız oranları, matrahı ve geçerlilik tarihini tanımlayın. Vergi hesabı rezervasyonda ayrıca açılır. Kaydedilen rezervasyon kendi profil kopyasını korur.</p>
    <ul class="booking-tax-profile-list">${profiles.map((p,i) => `<li><span>${escapeHtml(p.name)} · ${escapeHtml(p.validFrom)} – ${escapeHtml(p.validTo)} · KDV %${escapeHtml(p.vat?.rate ?? '—')} · Konaklama %${escapeHtml(p.accommodation?.rate ?? '—')}</span>${canEdit ? `<span class="booking-tax-profile-actions"><button type="button" class="btn btn-secondary btn-sm" data-onclick="editBookingTaxProfile(${i})">Düzenle</button><button type="button" class="btn btn-danger btn-sm" data-onclick="deleteBookingTaxProfile(${i})">Sil</button></span>` : ''}</li>`).join('')}</ul>
    <p class="field-note">Düzenleme ve silme yalnız bundan sonra seçilen rezervasyonları etkiler; kaydedilmiş rezervasyonlar kendi profil kopyasını ve vergisini korur.</p>
    <form data-onsubmit="saveBookingTaxProfile(event)"><fieldset ${canEdit ? '' : 'disabled'}><legend id="profileFormLegend">Yeni profil / yeni geçerlilik dönemi</legend>${bookingTaxProfileFieldsHtml('profile', true)}<button type="submit" id="profileSubmitBtn" class="btn btn-primary">Profili kaydet</button> <button type="button" id="profileCancelEditBtn" class="btn btn-secondary" hidden data-onclick="cancelBookingTaxProfileEdit()">Vazgeç</button></fieldset></form>
    <h3>Komisyon matrahı</h3><form data-onsubmit="saveBookingCommissionBases(event)"><fieldset ${canEdit ? '' : 'disabled'}><legend>Kanal bazında hesaplama</legend>${getBookingChannelCatalog().map((c,i) => `<div class="form-group"><label for="financeChannelBase_${i}">${escapeHtml(c.displayName)}</label><select id="financeChannelBase_${i}" data-finance-channel="${escapeHtml(c.code)}">${[['gross','Misafirin toplam ödemesi (mevcut davranış)'],['excluding_tax','Vergi hariç oda ve temizlik geliri'],['room','Vergi ve temizlik geliri hariç oda geliri']].map(([v,label]) => `<option value="${v}" ${escapeHtml(((appData.tenantSettings?.booking_commission_bases || {})[c.code] || 'gross') === v ? 'selected' : '')}>${escapeHtml(label)}</option>`).join('')}</select></div>`).join('')}<button type="submit" class="btn btn-primary">Matrahları kaydet</button></fieldset></form>
    <h3>Tutarı nasıl girersiniz?</h3><p class="field-note">Kanal başına varsayılan. <strong>Net</strong>: kanal komisyonu düştükten sonra size kalan tutar; <strong>Brüt</strong>: misafirin ödediği, kanalın komisyonu kestiği tutar. Formda her rezervasyonda değiştirebilirsiniz.</p>
    <p class="field-note">Dikkat: fiyata komisyonu ekleyip gönderiyorsanız (ör. %15,5 ekledim) kanal brütün %15,5'ini keser, eklediğinizi değil: 10.000 + %15,5 = 11.550 brüt, kesinti 1.790, size 9.760 kalır. Gerçek kesintiyi formda komisyon tutarına yazın. Airbnb'nin misafirden aldığı hizmet bedeli size ait değildir; brüte katmayın.</p>
    <form data-onsubmit="saveBookingEntryModes(event)"><fieldset ${canEdit ? '' : 'disabled'}><legend>Kanal bazında giriş yöntemi</legend>${getBookingChannelCatalog().map((c,i) => `<div class="form-group"><label for="financeEntryMode_${i}">${escapeHtml(c.displayName)}</label><select id="financeEntryMode_${i}" data-entry-mode-channel="${escapeHtml(c.code)}">${[['NET','Net (komisyon sonrası size kalan)'],['GROSS','Brüt (misafirin ödediği)']].map(([v,label]) => `<option value="${v}" ${bookingChannelEntryMode(c.code) === v ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select></div>`).join('')}<button type="submit" class="btn btn-primary">Giriş yöntemlerini kaydet</button></fieldset></form>
    <h3>Kapora</h3><p class="field-note">Kapora alınan kanallarda yeni rezervasyon formu ve ödeme takibi "Kapora" seçeneğini gösterir. İşaretsiz kanallarda (çoğu OTA) ödemeyi platform tahsil eder; kapora alanı gizlenir.</p>
    <form data-onsubmit="saveBookingDepositChannels(event)"><fieldset ${canEdit ? '' : 'disabled'}><legend>Kapora alınan kanallar</legend>${getBookingChannelCatalog().map((c,i) => `<label class="finance-toggle" for="financeDepositChannel_${i}"><input type="checkbox" id="financeDepositChannel_${i}" data-deposit-channel="${escapeHtml(c.code)}" ${channelTakesDeposit(c.code) ? 'checked' : ''}> ${escapeHtml(c.displayName)}</label>`).join('')}<button type="submit" class="btn btn-primary">Kapora ayarını kaydet</button></fieldset></form>
    <h3>Tahsilat günü</h3><p class="field-note">Para ne zaman gelmeli? Doğrudan kanalda çıkış günü; Booking.com, Etstur gibi parayı ay başında aktaran kanalda "çıkış ayını izleyen ayın … günü". Bu gün geçip ödeme kaydı tutarı karşılamazsa bildirim merkezine "Tahsilat bekliyor" düşer. Platformun kestiği komisyon açık sayılmaz.</p>
    <form data-onsubmit="saveBookingCollectionSchedule(event)"><fieldset ${canEdit ? '' : 'disabled'}><legend>Kanal bazında tahsilat günü</legend>${getBookingChannelCatalog().map((c,i) => { const k = channelCollectionRule(c.code); return `<div class="form-group finance-collection-row"><label for="financeCollectionMode_${i}">${escapeHtml(c.displayName)}</label><div class="finance-collection-inputs"><select id="financeCollectionMode_${i}" data-collection-channel="${escapeHtml(c.code)}" data-collection-index="${i}">${[['CHECKOUT','Çıkış günü'],['NEXT_MONTH','Çıkış ayını izleyen ayın … günü'],['NONE','Takip etme']].map(([v,label]) => `<option value="${v}" ${k.mode === v ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select><input id="financeCollectionDay_${i}" type="number" min="1" max="31" step="1" aria-label="${escapeHtml(c.displayName)} ödeme günü" placeholder="Gün" value="${k.day || ''}"></div></div>`; }).join('')}<button type="submit" class="btn btn-primary">Tahsilat günlerini kaydet</button></fieldset></form>`;
}
// Tahsilat gunu (L-245): kanal bazinda isletme ayari; rezervasyona sutun
// eklenmedi (3.4 dagitim sirasi). "Izleyen ayin gunu" secilip gun bos
// birakilirsa kayit yapilmaz: gun uydurulmaz.
async function saveBookingCollectionSchedule(event) {
  event.preventDefault();
  try {
    if (!canManageTenantRole(activeTenant?.role)) throw new Error('Yalnız işletme yöneticileri değiştirebilir.');
    const kurallar = {};
    document.querySelectorAll('[data-collection-channel]').forEach(el => {
      const kod = String(el.dataset.collectionChannel).toUpperCase();
      const mode = ['CHECKOUT', 'NEXT_MONTH', 'NONE'].includes(el.value) ? el.value : 'NONE';
      if (mode !== 'NEXT_MONTH') { kurallar[kod] = { mode }; return; }
      const gun = Number(financeValue('financeCollectionDay_' + el.dataset.collectionIndex));
      if (!Number.isInteger(gun) || gun < 1 || gun > 31) throw new Error(`${kod} için 1–31 arası ödeme günü girin.`);
      kurallar[kod] = { mode, day: gun };
    });
    await cloudSaveTenantSetting('booking_collection_schedule', kurallar);
    appData.tenantSettings = { ...appData.tenantSettings, booking_collection_schedule: kurallar };
    if (typeof syncNotificationFeed === 'function') syncNotificationFeed().catch(() => {});
    uiNotify('Tahsilat günleri kaydedildi. Bildirimler yeni kurala göre güncellenir.');
  } catch (e) { uiNotify('Tahsilat günleri kaydedilemedi: ' + e.message); }
}
function readBookingTaxProfileForm(prefix) {
  const p = { id: crypto.randomUUID(), name: financeValue(prefix+'Name').trim(), dateBasis: financeValue(prefix+'DateBasis'), validFrom: financeValue(prefix+'From'), validTo: financeValue(prefix+'To') };
  if (!p.name || !p.dateBasis || !p.validFrom || !p.validTo) throw new Error('Profil alanlarını tamamlayın.');
  for (const key of ['vat','accommodation']) {
    const base = financeValue(prefix+'Base_'+key), other = financeValue(prefix+'Other_'+key);
    if (!base || !other || financeValue(prefix+'Rate_'+key) === '') throw new Error('Profil alanlarını tamamlayın.');
    p[key] = { rate: financeValue(prefix+'Rate_'+key), room: ['room','both'].includes(base), cleaning: ['cleaning','both'].includes(base), includesOther: other === 'yes' };
  }
  BookingFinance.validateProfile(p);
  return p;
}
async function appendBookingTaxProfile(p) {
  if (!canManageTenantRole(activeTenant?.role)) throw new Error('Vergi profilini yalnız işletme yöneticileri tanımlayabilir.');
  const profiles = [...(appData.tenantSettings?.booking_tax_profiles || []),p];
  await cloudSaveTenantSetting('booking_tax_profiles',profiles);
  appData.tenantSettings = { ...appData.tenantSettings, booking_tax_profiles: profiles };
  return profiles;
}
// Profil duzenleme / silme (kullanici 19.10, L-232). Kayitli rezervasyon
// profilin kendi kopyasini financial_details icinde tasir (tax.profile), bu
// yuzden degisiklik yalniz bundan sonra secilen rezervasyonlari etkiler.
let bookingTaxProfileEditIndex = null;
function editBookingTaxProfile(index) {
  const p = (appData.tenantSettings?.booking_tax_profiles || [])[Number(index)];
  if (!p || !canManageTenantRole(activeTenant?.role)) return false;
  bookingTaxProfileEditIndex = Number(index);
  financeSet('profileName', p.name); financeSet('profileDateBasis', p.dateBasis);
  financeSet('profileFrom', p.validFrom); financeSet('profileTo', p.validTo);
  for (const key of ['vat','accommodation']) {
    const t = p[key] || {};
    financeSet('profileRate_'+key, t.rate);
    financeSet('profileBase_'+key, t.room && t.cleaning ? 'both' : t.room ? 'room' : t.cleaning ? 'cleaning' : 'none');
    financeSet('profileOther_'+key, t.includesOther ? 'yes' : 'no');
  }
  financeText('profileFormLegend', 'Profili düzenle: ' + p.name);
  financeText('profileSubmitBtn', 'Değişiklikleri kaydet');
  if (financeEl('profileCancelEditBtn')) financeEl('profileCancelEditBtn').hidden = false;
  financeEl('profileName')?.focus?.();
  return true;
}
function cancelBookingTaxProfileEdit() {
  bookingTaxProfileEditIndex = null;
  renderBookingFinanceSettings();
}
async function writeBookingTaxProfiles(profiles) {
  if (!canManageTenantRole(activeTenant?.role)) throw new Error('Vergi profilini yalnız işletme yöneticileri değiştirebilir.');
  await cloudSaveTenantSetting('booking_tax_profiles',profiles);
  appData.tenantSettings = { ...appData.tenantSettings, booking_tax_profiles: profiles };
  bookingTaxProfileEditIndex = null;
  renderBookingFinanceSettings();
  if (financeEl('resTaxProfile')) fillBookingTaxProfileOptions();
}
async function deleteBookingTaxProfile(index) {
  const profiles = [...(appData.tenantSettings?.booking_tax_profiles || [])];
  const p = profiles[Number(index)];
  if (!p) return false;
  if (!(await uiAskConfirm(`"${p.name}" profili silinsin mi? Bu profille kaydedilmiş rezervasyonların vergisi değişmez.`))) return false;
  profiles.splice(Number(index), 1);
  try { await writeBookingTaxProfiles(profiles); return true; }
  catch (e) { uiNotify('Vergi profili silinemedi: '+e.message); return false; }
}
async function saveBookingTaxProfile(event) {
  event.preventDefault();
  try {
    const p = readBookingTaxProfileForm('profile');
    const profiles = [...(appData.tenantSettings?.booking_tax_profiles || [])];
    if (bookingTaxProfileEditIndex !== null && profiles[bookingTaxProfileEditIndex]) {
      profiles[bookingTaxProfileEditIndex] = { ...p, id: profiles[bookingTaxProfileEditIndex].id || p.id };
      await writeBookingTaxProfiles(profiles);
      return;
    }
    await appendBookingTaxProfile(p);
    renderBookingFinanceSettings();
    if (financeEl('resTaxProfile')) fillBookingTaxProfileOptions();
  } catch (e) { uiNotify('Vergi profili kaydedilemedi: '+e.message); }
}
async function saveBookingCommissionBases(event) {
  event.preventDefault();
  try {
    const bases = {};
    document.querySelectorAll('[data-finance-channel]').forEach(el => { bases[el.dataset.financeChannel] = el.value; });
    await cloudSaveTenantSetting('booking_commission_bases',bases);
    appData.tenantSettings = { ...appData.tenantSettings, booking_commission_bases: bases };
    uiNotify('Komisyon matrahları kaydedildi. Geçmiş rezervasyonlar değişmedi.');
  } catch (e) { uiNotify('Komisyon matrahları kaydedilemedi: '+e.message); }
}
async function saveBookingEntryModes(event) {
  event.preventDefault();
  try {
    if (!canManageTenantRole(activeTenant?.role)) throw new Error('Yalnız işletme yöneticileri değiştirebilir.');
    const modlar = {};
    document.querySelectorAll('[data-entry-mode-channel]').forEach(el => { modlar[String(el.dataset.entryModeChannel).toUpperCase()] = el.value === 'GROSS' ? 'GROSS' : 'NET'; });
    await cloudSaveTenantSetting('booking_entry_modes', modlar);
    appData.tenantSettings = { ...appData.tenantSettings, booking_entry_modes: modlar };
    uiNotify('Giriş yöntemleri kaydedildi. Kayıtlı rezervasyonların tutarı değişmedi.');
  } catch (e) { uiNotify('Giriş yöntemleri kaydedilemedi: ' + e.message); }
}
async function saveBookingDepositChannels(event) {
  event.preventDefault();
  try {
    if (!canManageTenantRole(activeTenant?.role)) throw new Error('Yalnız işletme yöneticileri değiştirebilir.');
    const kanallar = {};
    document.querySelectorAll('[data-deposit-channel]').forEach(el => { kanallar[String(el.dataset.depositChannel).toUpperCase()] = el.checked === true; });
    await cloudSaveTenantSetting('booking_deposit_channels', kanallar);
    appData.tenantSettings = { ...appData.tenantSettings, booking_deposit_channels: kanallar };
    uiNotify('Kapora ayarı kaydedildi. Mevcut ödeme kayıtları değişmedi.');
  } catch (e) { uiNotify('Kapora ayarı kaydedilemedi: ' + e.message); }
}
async function postBookingExtraExpenses() {
  const id = financeValue('resEditId');
  try {
    const date = financeValue('resExpensePostDate');
    if (!id || !date) throw new Error('Kaydedilmiş rezervasyon ve gerçekleşen gider tarihi gerekli.');
    const saved = (appData.bookings || []).find(b => b.id === id || b.dbId === id)?.financialDetails?.input?.extras || [];
    const current = readExtendedBookingEconomics().financeInput.extras;
    const normalize = rows => rows.map(e => ({id:e.id,name:e.name,amount:Number(e.amount)}));
    if (JSON.stringify(normalize(saved)) !== JSON.stringify(normalize(current))) throw new Error('Gider değişikliklerini önce rezervasyona kaydedin, sonra deftere aktarın.');
    const { data,error } = await supabaseClient.rpc('post_booking_extra_expenses',{ p_booking_id:id,p_tenant_id:getActiveTenantId(),p_date:date });
    if (error) throw error;
    await loadTenantAppData();
    uiNotify(`${data} gider deftere aktarıldı. Mevcut satırlar tekrar oluşturulmadı.`);
    closeBookingModal();
  } catch (e) { uiNotify('Gider aktarımı tamamlanamadı: '+e.message); }
}
