/**
 * LEXBNB — SATIR ICI ISLEYICI YERINE OLAY YETKILENDIRICISI (L-15 adim 3)
 *
 * Arayuz eskiden satir ici `on<olay>` isleyicisi kullaniyordu. Satir ici isleyici, sayfanin
 * guvenlik politikasinda (CSP) `script-src 'unsafe-inline'` ister ve o izin
 * acik oldukca enjekte edilen her `on*` ozniteligi KOD olarak calisir.
 *
 * Yeni model: ozniteligin adi `data-on<olay>` olur, govdesi ayni kalir:
 *
 *   <button data-onclick="editExpense(decodeURIComponent('${encodeActionArg(id)}'))">
 *
 * Govde CALISTIRILMAZ, AYRISTIRILIR. Kabul edilen dil bilerek kucuktur:
 *   ifade   := adim (';' adim)* ';'?
 *   adim    := AD '(' [arg (',' arg)*] ')'  |  'return false'
 *            | 'event.stopPropagation()'    |  'event.preventDefault()'
 *   arg     := 'dize' | sayi | true | false | null
 *            | event | this | this.value | this.checked
 *            | decodeURIComponent('dize')
 * AD, asagidaki EYLEMLER listesinde olmak zorundadir. Ozellik erisimi
 * (window.x, document.cookie), atama, birlestirme (+), ic ice cagri — hicbiri
 * ayristirilamaz; ayristirilamayan govde hic calismaz.
 *
 * Satir ici isleyicinin anlami korunur: `this` isleyicinin ogesi, `event`
 * gercek olay; isleyici calisirken `event.currentTarget` o ogedir;
 * stopPropagation ust ogelerin (ve sonra kaydedilmis belge dinleyicilerinin)
 * isleyicisini durdurur; `return false` varsayilan davranisi engeller.
 *
 * Bu dosya app.js'ten ONCE yuklenmelidir: belge dinleyicisi app.js'in kendi
 * belge dinleyicilerinden once kaydolmali ki stopPropagation onlari da
 * durdurabilsin (satir ici isleyici belge dinleyicilerinden once calisirdi).
 */
(function (kok) {
  'use strict';

  const OLAYLAR = ['click', 'change', 'input', 'submit', 'keydown'];

  // Arayuzden cagrilabilen fonksiyonlarin TAMAMI. Yeni bir dugme eklerken
  // fonksiyonu buraya ekleyin; html_injection_tests listede olmayan, tanimsiz
  // ya da artik kullanilmayan adi yakalar.
  const EYLEMLER = new Set([
    'goTo', 'bookingCleaningAction', 'toggleBookingPaymentForm', 'fillBookingPaymentRemaining', 'saveBookingInvoiceStatus', 'editBookingFromPanel', 'toggleBookingPaymentReceived', 'fillBookingDepositFull', 'setPricingCalendarMode', 'printPricingListPdf', 'downloadPricingListExcel', 'closePropertyPage', 'createSettingsIncomeCategory', 'deleteCustomIncomeCategory', 'setRevenueMethodDraft', 'saveRevenueMethod', 'openSettingsTemplatePage', 'closeSettingsTemplatePage', 'openSettingsChecklistPage', 'archiveOpenSettingsChecklist', 'openCleaningPage', 'closeCleaningPage', 'openReservationCollectionsPage', 'closeReservationCollectionsPage', 'markBookingDepositDateChosen', 'renderCleaningChecklistPreview', 'setFinanceView', 'openExpenseForFinanceCategory', 'applyImportedData', 'askPricingChatGpt', 'assignCleaningTaskFromSelect', 'assignMaintenanceFromSelect', 'autoCalculateGoalAdr', 'autoCalculateGoalNights',
    'autoCalculateGoalSubmetrics', 'calculateLivePreview', 'changeImportMode', 'cleanResetAll',
    'buildChatGptQuestionPrompt', 'clearResDateRange', 'closeAiActionConfirmModal', 'closeAllHeaderDropdowns',
    'closeBookingModal', 'closeChatGptQuestionModal', 'closeCleaningTaskModal', 'closeDeleteAccountModal', 'closeExpenseModal', 'closePageReportModal', 'closeQuickBookingModal',
    'closeGoalsModal', 'closeGuestProfileModal', 'closeHelpModal', 'closeImportModal',
    'closeInviteMemberModal', 'closeLeadModal',
    'closeMaintModal', 'closeMobileMoreSheet', 'closeMonthCloseModal', 'closeMonthReopenModal',
    'closeOnboardingModal', 'closeOperationalTaskModal', 'closePropertyModal', 'closeResetModal', 'closeWhatsAppModal', 'deleteOperationalTaskFromModal', 'createTaskFromTemplate',
    'confirmCopyPreviousExpenses', 'copyImportValidValues', 'confirmUserNotification', 'convertLeadAction',
    'copyChatGptQuestionPrompt', 'createBookingChannelFromSettings', 'createSettingsChecklistTemplate', 'createSettingsLeadSource',
    'addChecklistBuilderSection', 'addChecklistBuilderItem', 'addChecklistBuilderSubCheck', 'addChecklistBuilderSupply', 'removeChecklistBuilderNode', 'moveChecklistBuilderNode', 'checklistBuilderKeydown', 'importChecklistFromText', 'refreshCleaningExecutionChecklist', 'toggleSettingsChecklistSupplyVisibility', 'renderSettingsChecklistMergePreview', 'cancelSettingsChecklistEdit',
    'createSettingsMessageTemplate', 'createSettingsTaskTemplate', 'cycleHkStatus', 'deleteBookingPayment', 'toggleBookingPaymentEdit', 'updateBookingPayment', 'deleteBookingUI',
    'deleteCleaningTask', 'deleteCleaningTaskFromModal', 'deleteExpenseUI',
    'toggleIncomeAddMenu', 'startIncomeEntry', 'openIncomeModal', 'closeIncomeModal', 'saveIncomeEntry', 'deleteIncomeEntry', 'updateIncomeTypeHint',
    'deleteLeadUI',
    'downloadSampleTemplate', 'downloadCurrentReportCsv', 'downloadCurrentReportXlsx', 'editExpense', 'editLead', 'editSettingsTemplate', 'archiveSettingsTemplate',
    'editMaint', 'exportIncomeStatement', 'exportLedger', 'filterByVilla',
    'filterHelpGlossary',
    'handleBookingChannelChange', 'handleBookingDeleteFromModal', 'cancelBookingFromModal', 'handleBookingPropertyFinanceChange',
    'markBookingCleaningManual', 'handleBookingGrossFinanceInput', 'toggleBookingFinanceSections', 'addBookingExtraExpense', 'removeBookingExtraExpense',
    'saveBookingTaxProfile', 'saveBookingCommissionBases', 'saveBookingEntryModes', 'setBookingEntryMode', 'handleBookingNetAmountInput', 'handleBookingCurrencyChange', 'handleBookingFxRateInput', 'refreshBookingPaymentFxRate', 'markBookingPaymentFxManual', 'postBookingExtraExpenses',
    'openBookingTaxProfileCreator', 'closeBookingTaxProfileCreator', 'saveBookingTaxProfileInline', 'handleBookingTaxProfileCreatorKey', 'editBookingTaxProfile', 'cancelBookingTaxProfileEdit', 'deleteBookingTaxProfile', 'saveBookingDepositChannels', 'saveBookingCollectionSchedule',
    'syncQuickBookingDepositVisibility',
    'handleCommandPaletteKeydown', 'handleCommandPaletteSearch', 'handleFileImport',
    'handleFilterChange', 'handleOnboardingSubmit', 'handlePropertyDeleteFromModal',
     'handleSaaSForgotPassword', 'handleSaaSLogin',
    'handleSaaSNewPassword', 'handleSaaSRegister', 'loadPricingRuleDraft', 'loadSampleWhatsAppMsg', 'loadStaffFieldWork',
    'loadSelectedPeriodGoal', 'logoutSaaSUser', 'markAllNotificationsAsRead', 'markCleaningDone',
    'markCleaningSkipped',
    'openBookingDetailsPanel', 'saveCalendarFeed', 'toggleCalendarFeedAuto', 'editCalendarFeedUrl', 'removeCalendarFeed', 'saveCalendarImportFrom', 'previewCalendarFeeds', 'syncCalendarsNow', 'dismissCalendarReview', 'openBookingForDate', 'openBookingFromGuestProfile',
    'openBookingModal', 'openBulkSummaryModal', 'closeBulkSummaryModal', 'saveBulkSummary', 'openCommandPalette', 'openMobileMoreSheet', 'openDeleteAccountModal',
    'openEditCleaningTaskModal', 'openExcelFilePicker', 'openExpenseModal', 'openGoalsModal',
    'openGuestProfileModal', 'eraseGuestPersonalData', 'sendGuestMarketingMessage', 'openGuestRebookingWhatsApp', 'toggleGuestUnlinkedPanel', 'openGuestUnlinkedPanel', 'linkUnlinkedBookingGuest', 'linkAllUnlinkedBookingsWithPhone', 'openHelpModal', 'openImportModal', 'openOnboardingStep',
    'openInviteMemberModal', 'openQuickLeadCapture', 'syncGoalProfitFromMargin', 'syncGoalMarginFromProfit', 'refreshPropertyReport', 'saveOperationalPerson', 'editOperationalPerson', 'cancelOperationalPersonEdit', 'toggleOperationalPersonActive', 'openMaintModal', 'openChatGptQuestionModal', 'openQuickBookingModal',
    'openMonthCloseModal', 'openMonthCloseBulkModal', 'closeMonthCloseBulkModal', 'submitMonthCloseBulk', 'openMonthReopenModal', 'openLeadWhatsApp', 'inspectCleaningExecution',
    'openNewCleaningTaskModal', 'openCopyPreviousExpensesPanel', 'openPropertyModal', 'openPropertyOtaManager', 'openPropertyChannelForm', 'closePropertyChannelForm', 'updateChannelListingHelp', 'savePropertyChannelListing', 'archivePropertyChannelListing', 'copyPropertyChannelLinks', 'openResetModal', 'downloadTenantBackup', 'saveMemberPermissionsFromModal', 'closeMemberPermissionsModal', 'resetMemberPermissionsToRole', 'onMemberPermissionToggle',
    'openSettingsSection', 'openPropertyColorPicker', 'selectSettingsSection', 'openImportConvertPrompt',  'openUserNotification', 'openWhatsAppModal', 'parseWhatsAppMessage', 'payCleanerDebt', 'printCurrentReport', 'askChatGptFromCurrentReport',
    'promptEditTaskAmount',  'renderExpensesTable', 'renderManageBookingsTable', 'onReservationSortChange',
    'renderManageLeadsTable', 'recalculatePricingTarget', 'resetGuestDirectoryDateRange',
    'resetImportPreview', 'resolveMaintenanceFromOperations', 'runPageAction', 'togglePageActionMenu',
    'saveBooking', 'saveBookingChannelRow', 'saveBookingPayment', 'saveBusinessSettings', 'savePropertyPricingLadder', 'saveCleaningTask', 'saveCompetitorResearch', 'saveExpense', 'saveGuestProfile', 'saveQuickBooking',
    'saveLead', 'saveMaint', 'saveMonthlyGoals', 'savePricingRuleSettings', 'savePricingPriceTable', 'savePricingSpecialEvent', 'removePricingSpecialEvent', 'togglePricingHoliday', 'resetPricingRuleSetting', 'setPricingMonth', 'setPricingTargetScope', 'savePricingMinStayRule', 'savePricingSeason', 'savePricingLongStayTier', 'removePricingLongStayTier', 'removePricingSeason', 'removePricingMinStayRule', 'editCompetitorResearch', 'deleteCompetitorResearch', 'cancelCompetitorResearchEdit', 'togglePricingDay', 'focusPricingDay', 'selectPricingDays', 'pricingGridKey', 'setPricingView', 'pricingSubnavKey', 'setPricingPlanValue', 'setPricingPlanMonth', 'resetPricingPlan', 'handleRivalScanFiles', 'importRivalScan', 'editPricingRule', 'togglePricingHolidayGroup', 'togglePricingHolidayList', 'exportPricingDays', 'copyPricingDays', 'setPricingResultsWindow', 'openPricingGuideStep', 'clearPricingDaySelection', 'applyPricingDayPrices', 'saveStaffCleaningProgress', 'saveMyOperationalTaskChecklist', 'signStaffCleaningDone', 'bumpLeadInterestFromQuick',
    'saveProperty', 'saveWaAsBooking', 'saveWaAsLead',
    'setBookingChannelActive', 'setLeadFollowUpScope', 'setLeadViewMode',
    'setGuestDirectoryPage', 'setGuestDirectoryProperty',
    'setGuestDirectoryQuery', 'setGuestDirectorySegment', 'setGuestDirectorySort',
    'setGuestDirectorySortDirection', 'setLargeTablePage',
    'setOperationsView', 'openOperationalTaskModal', 'createOperationalTaskPage', 'openOperationalTaskPage', 'closeOperationalTaskPage', 'setOperationalTaskPageField', 'completeOperationalTaskPage', 'saveOperationalTask', 'setOperationalTaskStatus', 'setMyOperationalTaskStatus', 'setManagerChecklistMark', 'setPricingProperty', 'setPropertyProfile', 'setPropertyProfileTab', 'setPropertySalesReadiness', 'setStaffChecklistMark', 'setStaffTaskChecklistMark', 'setStaffSupplyStatus', 'setTapeChartView',
    'shiftResCalendar', 'showForgotPasswordForm',
    'stepReservationPeriod', 'onReservationScopeChange', 'submitAccountDeletion', 'submitMemberInvite',
    'submitMonthClose', 'submitMonthReopen', 'submitQuickLead', 'switchActiveTenant', 'switchAuthTab',
    'switchHelpTab', 'switchTab', 'switchWaModalTab', 'syncCommissionFromRate',
    'toggleTheme', 'openTabFromDeepLink', 'setTodayVilla', 'toggleTodayTeam', 'openTeamTask', 'applyOpportunityPrice', 'openOpportunityCampaign', 'downloadTodayExcel', 'printTodayPdf', 'setTeamTaskRouting', 'resetTeamTaskRouting',
    'removeBusinessLogo', 'syncRateFromCommission', 'toggleSettingsLeadSource', 'uploadBusinessLogo',
    'toggleBookingChannelRowRate', 'toggleHeaderDropdown', 'toggleMobileFilters', 'toggleReservationRangePicker',
    'toggleNewBookingChannelRate', 'toggleNotificationDrawer', 'toggleResDatePicker',
    'toggleTaskPaid', 'undoImportBatch', 'updateDeleteAccountButton', 'updateInviteRoleHint', 'updateLeadStatusFromKanban',
    'onExpenseCategoryChange', 'updateMonthReopenButton', 'updateResetButton', 'shiftReservationRangeCalendar', 'resetReservationRange',
    'updateExpenseTypeHint', 'toggleExpenseCategoryCreate', 'createExpenseCategoryFromForm', 'updateExpenseRecurrencePreview',
    'createSettingsExpenseCategory', 'setCustomExpenseCategoryType', 'deleteCustomExpenseCategory'
  ]);

  // encodeURIComponent tek tirnagi ve parantezleri KODLAMAZ: "O'Brien" ile
  // `decodeURIComponent('O'Brien')` dizeyi kirar. Isleyici argumani bu
  // yardimciyla kodlanir; cikti yalniz [A-Za-z0-9_.~%-] icerir.
  function encodeActionArg(deger) {
    return encodeURIComponent(String(deger == null ? '' : deger))
      .replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  }

  const KIMLIK = /^[A-Za-z_$][\w$]*/;
  const SAYI = /^-?\d+(?:\.\d+)?/;
  const SABIT_ADIMLAR = [
    ['return false', { tur: 'engelle' }],
    ['event.preventDefault()', { tur: 'engelle' }],
    ['event.stopPropagation()', { tur: 'durdur' }]
  ];
  const SABIT_ARGLAR = [
    ['this.checked', { tur: 'checked' }],
    ['this.value', { tur: 'value' }],
    ['this', { tur: 'oge' }],
    ['event', { tur: 'olay' }],
    ['true', { tur: 'sabit', deger: true }],
    ['false', { tur: 'sabit', deger: false }],
    ['null', { tur: 'sabit', deger: null }]
  ];

  /**
   * Govdeyi adimlara ayirir. Gecersizse { hata } doner; asla fonksiyon cagirmaz.
   * @returns {{adimlar: Array<object>} | {hata: string}}
   */
  function parseAction(kaynak) {
    const s = String(kaynak == null ? '' : kaynak);
    let i = 0;
    const bosluk = () => { while (i < s.length && /\s/.test(s[i])) i++; };
    const bak = (metin) => s.startsWith(metin, i);
    const sonrakiKimlikDegil = (uzunluk) => !/[\w$.]/.test(s[i + uzunluk] || '');

    function dize() {
      if (s[i] !== "'") return null;
      const son = s.indexOf("'", i + 1);
      if (son < 0) throw new Error('kapanmamis dize');
      const deger = s.slice(i + 1, son);
      if (deger.includes('\\')) throw new Error('dizede kacis karakteri');
      i = son + 1;
      return deger;
    }

    function arg() {
      bosluk();
      const d = dize();
      if (d !== null) return { tur: 'sabit', deger: d };
      if (bak('decodeURIComponent(')) {
        i += 'decodeURIComponent('.length;
        bosluk();
        const ham = dize();
        if (ham === null) throw new Error('decodeURIComponent yalniz dize alir');
        bosluk();
        if (s[i] !== ')') throw new Error('decodeURIComponent kapanmadi');
        i++;
        return { tur: 'sabit', deger: decodeURIComponent(ham) };
      }
      const sayi = s.slice(i).match(SAYI);
      if (sayi && sonrakiKimlikDegil(sayi[0].length)) {
        i += sayi[0].length;
        return { tur: 'sabit', deger: Number(sayi[0]) };
      }
      for (const [metin, dugum] of SABIT_ARGLAR) {
        if (bak(metin) && sonrakiKimlikDegil(metin.length)) { i += metin.length; return dugum; }
      }
      throw new Error(`gecersiz arguman: ${s.slice(i, i + 20)}`);
    }

    function adim() {
      bosluk();
      for (const [metin, dugum] of SABIT_ADIMLAR) {
        if (bak(metin) && sonrakiKimlikDegil(metin.length)) { i += metin.length; return dugum; }
      }
      const ad = s.slice(i).match(KIMLIK);
      if (!ad) throw new Error(`gecersiz adim: ${s.slice(i, i + 20)}`);
      i += ad[0].length;
      if (!EYLEMLER.has(ad[0])) throw new Error(`izinli olmayan eylem: ${ad[0]}`);
      bosluk();
      if (s[i] !== '(') throw new Error(`${ad[0]} cagrilmiyor`);
      i++;
      const argumanlar = [];
      bosluk();
      if (s[i] === ')') { i++; return { tur: 'cagri', ad: ad[0], argumanlar }; }
      for (;;) {
        argumanlar.push(arg());
        bosluk();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ')') { i++; return { tur: 'cagri', ad: ad[0], argumanlar }; }
        throw new Error(`${ad[0]} argumanlari kapanmadi`);
      }
    }

    try {
      const adimlar = [];
      bosluk();
      while (i < s.length) {
        adimlar.push(adim());
        bosluk();
        if (i < s.length) {
          if (s[i] !== ';') throw new Error(`beklenmeyen karakter: ${s[i]}`);
          i++;
          bosluk();
        }
      }
      if (!adimlar.length) return { hata: 'bos govde' };
      return { adimlar };
    } catch (e) {
      return { hata: e.message };
    }
  }

  const onbellek = new Map();
  function ayristirOnbellekli(kaynak) {
    let sonuc = onbellek.get(kaynak);
    if (!sonuc) {
      sonuc = parseAction(kaynak);
      if (onbellek.size > 2000) onbellek.clear();
      onbellek.set(kaynak, sonuc);
    }
    return sonuc;
  }

  function argumanDegeri(a, oge, olay) {
    switch (a.tur) {
      case 'sabit': return a.deger;
      case 'oge': return oge;
      case 'olay': return olay;
      case 'value': return oge.value;
      case 'checked': return oge.checked;
      default: return undefined;
    }
  }

  function hataBildir(hata) {
    if (typeof kok.reportError === 'function') kok.reportError(hata);
    else setTimeout(() => { throw hata; }, 0);
  }

  /** Ogenin govdesini calistirir. Satir ici isleyici gibi ilk hatada zincir durur. */
  function runAction(oge, olay, kaynak, fonksiyonBul) {
    const sonuc = ayristirOnbellekli(kaynak);
    if (sonuc.hata) {
      if (kok.console) kok.console.warn(`[LexbnbActions] ${sonuc.hata} — "${String(kaynak).slice(0, 80)}"`);
      // Cozumlenemeyen gonderim formu sayfayi (sifre alanlariyla birlikte)
      // URL'ye gondermesin.
      if (olay && olay.type === 'submit' && olay.preventDefault) olay.preventDefault();
      return false;
    }
    const bul = fonksiyonBul || (ad => kok[ad]);
    for (const a of sonuc.adimlar) {
      if (a.tur === 'engelle') { if (olay && olay.preventDefault) olay.preventDefault(); continue; }
      if (a.tur === 'durdur') { if (olay && olay.stopPropagation) olay.stopPropagation(); continue; }
      const fn = bul(a.ad);
      if (typeof fn !== 'function') {
        if (kok.console) kok.console.warn(`[LexbnbActions] tanimsiz eylem: ${a.ad}`);
        if (olay && olay.type === 'submit' && olay.preventDefault) olay.preventDefault();
        return false;
      }
      // Veri degistirebilecek her eylem turetilmis hesap onbellegini bosaltir
      // (app.js withRenderPass); yalniz sekme gecisi veriyi degistirmez.
      if (a.ad !== 'switchTab' && typeof kok.bumpDerivedDataEpoch === 'function') kok.bumpDerivedDataEpoch();
      try {
        fn.apply(undefined, a.argumanlar.map(x => argumanDegeri(x, oge, olay)));
      } catch (hata) {
        hataBildir(hata);
        return false;
      }
    }
    return true;
  }

  function currentTargetSabitle(olay, oge) {
    try {
      Object.defineProperty(olay, 'currentTarget', { configurable: true, get: () => oge });
      return true;
    } catch (_) {
      return false;
    }
  }

  /** Belge duzeyindeki tek dinleyici: hedeften yukari dogru data-on<olay> ogelerini calistirir. */
  function dispatch(olay, belge) {
    const oznitelik = 'data-on' + olay.type;
    let oge = olay.target;
    if (oge && oge.nodeType !== 1) oge = oge.parentElement;
    while (oge && oge !== belge && oge.nodeType === 1) {
      if (oge.hasAttribute(oznitelik)) {
        const sabitlendi = currentTargetSabitle(olay, oge);
        try {
          runAction(oge, olay, oge.getAttribute(oznitelik));
        } finally {
          if (sabitlendi) delete olay.currentTarget;
        }
        if (olay.cancelBubble) {
          // Satir ici isleyicide stopPropagation belge dinleyicilerini de
          // durdururdu; bu dinleyici ilk kaydolan oldugu icin ayni etki.
          if (olay.stopImmediatePropagation) olay.stopImmediatePropagation();
          return;
        }
      }
      oge = oge.parentElement;
    }
  }

  function install(belge) {
    if (!belge || typeof belge.addEventListener !== 'function' || belge.__lexbnbActions) return false;
    OLAYLAR.forEach(tur => belge.addEventListener(tur, olay => dispatch(olay, belge)));
    belge.__lexbnbActions = true;
    return true;
  }

  const api = { EYLEMLER, OLAYLAR, encodeActionArg, parseAction, runAction, dispatch, install };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  kok.LexbnbActions = api;
  if (typeof document !== 'undefined') install(document);
})(typeof window !== 'undefined' ? window : globalThis);
