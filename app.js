/*
 * TripSplit KR — UI layer (vanilla JS, no dependencies, no network).
 * State lives in memory + localStorage; shared links carry state in the URL hash.
 */
(function () {
  'use strict';

  var Core = window.TripSplitCore;
  if (!Core) return;

  var STORAGE_STATE = 'tripsplit:v1:state';
  var STORAGE_THEME = 'tripsplit:theme';
  var STORAGE_LANG = 'tripsplit:lang';

  // -------------------------------------------------------------------------
  // i18n
  // -------------------------------------------------------------------------
  var I18N = {
    ko: {
      title: '트립스플릿 — 일본 여행 환전 정산 계산기 · 해외여행 더치페이 최소송금',
      metaDesc: '일본 여행 환전 정산 계산기 트립스플릿. 엔화·달러 등 통화별 여행 경비를 원화로 환산해 해외여행 더치페이와 최소송금 횟수 정산안을 만들어 주는 무료 계산기. 환율 수정, 일부 분담, 결과 링크 공유를 지원합니다.',
      brand: '트립스플릿',
      themeAria: '다크/라이트 테마 바꾸기',
      themeToLight: '라이트 테마로 바꾸기',
      themeToDark: '다크 테마로 바꾸기',
      langAria: '영어로 보기',
      h1: '해외여행 경비 정산 계산기',
      lead: '일본 여행 환전 정산 계산기 — 엔화·달러 등 여러 통화로 섞어 낸 여행 경비를 원화로 환산하고, 해외여행 더치페이를 가장 적은 송금 횟수(최소송금)로 끝내는 정산안을 만들어 드려요. 가입도 서버 저장도 없어요.',
      point1: '6개 통화 · 환율 수정',
      point2: '일부만 나누기',
      point3: '최소 송금 정산',
      point4: '링크로 공유',
      peopleTitle: '여행 인원',
      peopleDesc: '같이 여행한 사람 이름을 넣어 주세요. 이름 옆 × 를 누르면 뺄 수 있어요. (최대 12명)',
      personInputLabel: '새 사람 이름',
      personPlaceholder: '이름 (예: 지민)',
      addPerson: '추가',
      presetBtn: '나고야 3인 여행 예시',
      resetBtn: '새로 시작',
      rateTitle: '통화·환율',
      rateDesc: '기본 참고 환율({date} {source})이 들어 있어요. 실제 결제에 적용된 환율로 자유롭게 고치세요.',
      resetRatesBtn: '기본 환율로 되돌리기',
      expenseTitle: '지출 추가',
      expLabel: '항목',
      expLabelPh: '예: 숙소, 식사, 교통',
      expCur: '통화',
      expAmount: '금액',
      expAmountPh: '0',
      expPayer: '결제한 사람',
      splitLegend: '나눌 사람',
      splitCount: '{on}/{total}명',
      splitAll: '전원',
      splitNone: '없음',
      excludeLegend: '제외할 사람',
      excludeHint: '1명만 빠질 때 이름 한 번 탭',
      splitDetailLabel: '직접 선택',
      excludeAria: '{name} 제외하기',
      excludeAriaOn: '{name} 제외됨 — 다시 누르면 전원',
      expAdd: '지출 추가',
      expEditSave: '수정 저장',
      cancel: '취소',
      expListTitle: '지출 내역',
      expEmpty: '아직 지출이 없어요. 위에서 첫 지출을 추가해 보세요.',
      resultTitle: '정산 결과',
      resultEmpty: '지출을 추가하면 여기에 정산 결과가 나타나요.',
      totalLabel: '총 지출',
      peopleCountLabel: '인원',
      peopleUnit: '명',
      avgLabel: '1인 평균',
      membersTitle: '사람별 정산',
      transfersTitle: '송금할 내역',
      resultNote: '참고용 계산이에요. 환율·반올림 방식에 따라 실제와 조금 다를 수 있어요.',
      copyLink: '결과 링크 복사',
      copyText: '정산 텍스트 복사',
      linkNote: '링크에는 이 정산 내역이 담겨 있어요. 서버에는 저장되지 않아요.',
      faqTitle: '자주 묻는 질문',
      q1: '여러 통화로 낸 여행 경비도 정산할 수 있나요?',
      a1: '네. JPY(엔), USD(달러), EUR(유로), TWD(대만 달러), THB(바트), KRW(원) 6개 통화로 낸 지출을 입력하면 내장된 참고 환율로 원화로 환산해 계산합니다. 기본 환율은 2026년 12월 30일 매매기준율 기준이며, 실제 결제에 적용된 환율로 직접 고칠 수 있습니다.',
      q2: '최소 송금 계산은 어떻게 하나요?',
      a2: '각자 낸 돈에서 각자 부담할 돈을 뺀 순액을 구한 뒤, 받을 사람(양수)과 낼 사람(음수)을 큰 금액부터 짝지어 서로 상계합니다. 이렇게 하면 인원이 n명일 때 송금이 최대 n−1건을 넘지 않습니다. 예를 들어 3명이면 보통 2건 이하의 송금으로 정산이 끝납니다.',
      q3: '반올림 차이는 어떻게 처리하나요?',
      a3: '지출 금액을 원화로 바꿀 때 1원 단위로 반올림하고, 그 지출을 나눌 때 1인 부담은 내림합니다. 나누어떨어지지 않고 남는 1원 미만의 나머지는 결제자가 더 부담합니다. 결제자가 분담 대상에 없는 지출은 분담 순서대로 1원씩 더합니다. 그래서 부담 합계는 항상 총지출과 정확히 같습니다.',
      q4: '정산 결과를 친구에게 공유하려면 어떻게 하나요?',
      a4: '정산 결과의 \'결과 링크 복사\' 버튼을 누르면 정산 내역 전체가 담긴 주소가 복사됩니다. 링크를 받은 사람이 열면 서버 없이도 같은 인원과 지출 내역이 그대로 열립니다. 카카오톡 단톡방에 바로 붙여넣을 수 있는 정산 요약 문구는 \'정산 텍스트 복사\'로 복사할 수 있습니다.',
      q5: '입력한 정보가 서버로 전송되나요?',
      a5: '아니요. 모든 계산과 링크 생성은 지금 보고 있는 브라우저 안에서만 처리되며, 외부 API나 서버로 보내는 데이터가 없습니다. 자동 저장은 이 브라우저의 localStorage에만 남고, 공유 링크에 담긴 정산 내역도 주소(URL 해시)에 들어 있을 뿐 서버에 저장되지 않습니다.',
      q6: '일부 사람만 나누는 지출도 정산되나요?',
      a6: '네. 각 지출마다 결제한 사람 1명과 나눌 사람을 자유롭게 지정할 수 있습니다. 예를 들어 숙소는 3명이 나누고, 술·디저트·면세품처럼 한 명만 빠지는 항목은 \'제외할 사람\' 칩에서 그 이름을 한 번 탭하면 끝납니다. \'전원\' 버튼으로 모두 나누게 되돌리고, 직접 선택 칩으로 세부 조정도 할 수 있습니다.',
      q7: '일본 여행 환전 정산 계산기는 어떻게 쓰나요?',
      a7: '일본 여행에서 엔화(JPY)로 낸 식비·교통비·숙소비를 원화로 환산해 정산할 때 쓰면 됩니다. 100엔 기준 환율이 기본으로 들어 있어 엔화 지출을 그대로 입력하면 되고, 실제 환전한 환율(예: 100엔 = 830원)로 고치면 더 정확합니다. 남은 엔화를 나눠 갖거나 여행 경비를 더치페이할 때도 원화 기준으로 정산금을 계산합니다.',
      q8: '해외여행 더치페이를 최소송금으로 정리하려면 어떻게 하나요?',
      a8: '통화별 여행 경비와 결제한 사람을 입력하면, 받을 사람과 낼 사람을 큰 금액부터 상계해 최소송금(최대 n−1건)으로 끝나는 송금 목록을 만들어 줍니다. 4명이면 최대 3건, 3명이면 보통 2건 이하로 해외여행 더치페이 정산이 끝나고, 결과는 링크나 카카오톡용 텍스트로 바로 공유할 수 있습니다.',
      footerNote: '광고·제휴 없음 · 입력값은 서버로 전송되지 않습니다.',
      moreTools: '다른 무료 도구:',
      moreToolsAria: '다른 무료 도구',
      toolSleeptime: '슬립타임',
      toolHub: '크롬 확장 허브',
      toolStore: '생활 도구함 스토어',
      removePersonAria: '{name} 삭제',
      editBtn: '수정',
      deleteBtn: '삭제',
      editAria: '{label} 수정',
      deleteAria: '{label} 삭제',
      labelFallback: '지출',
      expMetaPaid: '{name} 결제',
      expMetaSplitAll: '{n}명이 나눔',
      expMetaSplitPart: '{n}명만 나눔',
      approxKrw: '≈ {v}',
      foreignPrefix: '외화 지출 ',
      memberSub: '냄 {paid} · 부담 {share}',
      netReceive: '{v} 받을 돈',
      netPay: '{v} 낼 돈',
      netZero: '정산 완료',
      transfersCount: ' · {n}건',
      transfersSubYes: '{n}건의 송금으로 정산이 끝나요.',
      transfersSubNone: '송금할 내역이 없어요 — 각자 낸 만큼만 부담했어요.',
      transferAria: '{from}님이 {to}님에게 {amount} 송금',
      jumpResult: '정산 결과 보기 · {v}',
      jumpResultEmpty: '정산 결과 보기',
      errNameEmpty: '이름을 입력해 주세요.',
      errNameDup: '"{name}" 이름은 이미 있어요.',
      errNameLimit: '최대 {n}명까지 넣을 수 있어요.',
      errHasPaid: '{name}님이 결제한 지출이 {n}건 있어요. 그 지출을 먼저 수정하거나 삭제해 주세요.',
      errLastPerson: '여행 인원은 최소 1명은 있어야 해요.',
      errAmountEmpty: '금액을 입력해 주세요.',
      errAmountInvalid: '금액은 숫자로 입력해 주세요. (예: 12,000)',
      errAmountZero: '금액은 0보다 커야 해요.',
      errAmountLarge: '금액이 너무 커요. 1억 이하로 입력해 주세요.',
      errPayer: '결제한 사람을 골라 주세요.',
      errSplitEmpty: '나눌 사람을 한 명 이상 골라 주세요.',
      errCurrency: '통화를 골라 주세요.',
      errLimit: '지출은 최대 {n}건까지 넣을 수 있어요.',
      errGeneric: '입력값을 확인해 주세요.',
      errRateInvalid: '환율은 0보다 큰 숫자로 입력해 주세요.',
      toastLinkCopied: '결과 링크를 복사했어요. 붙여넣기만 하면 공유 끝!',
      toastTextCopied: '정산 요약 텍스트를 복사했어요. 단톡방에 붙여넣어 보세요.',
      toastCopyFail: '복사가 안 됐어요. 주소창의 링크를 길게 눌러 복사해 주세요.',
      toastPreset: '나고야 3인 여행 예시를 불러왔어요.',
      toastReset: '처음 상태로 되돌렸어요.',
      toastRateReset: '기본 환율로 되돌렸어요.',
      toastPersonAdded: '{name}님을 추가했어요.',
      toastPersonRemoved: '{name}님을 뺐어요.',
      toastPersonRemovedDropped: '{name}님을 빼고, 관련 지출 1건도 정리했어요.',
      toastExpAdded: '지출을 추가했어요.',
      toastExpUpdated: '지출을 수정했어요.',
      toastExpDeleted: '지출을 삭제했어요.',
      toastSharedLoaded: '공유된 정산 내역을 불러왔어요.',
      toastBadHash: '공유 링크를 읽을 수 없어요. 저장된 내역으로 열었어요.',
      confirmPreset: '지금 내역을 나고야 3인 예시로 바꿀까요?',
      confirmReset: '모든 인원·지출을 지우고 처음 상태로 되돌릴까요?'
    },
    en: {
      title: 'TripSplit — Japan Travel Currency & Expense Splitter (Fewest Transfers)',
      metaDesc: 'Split travel expenses in JPY, USD, EUR, TWD, THB or KRW with TripSplit, a Japan travel currency and expense splitter. Converts to KRW, supports partial splits, and settles overseas trip splits in the fewest transfers (at most n−1). Free, no sign-up, share by link.',
      brand: 'TripSplit',
      themeAria: 'Toggle dark/light theme',
      themeToLight: 'Switch to light theme',
      themeToDark: 'Switch to dark theme',
      langAria: 'Switch to Korean',
      h1: 'Travel expense splitter with currency conversion',
      lead: 'A Japan travel currency and expense splitter: enter trip expenses in several currencies, convert them to KRW, and get a settlement that finishes in the fewest possible transfers. No sign-up, no server.',
      point1: '6 currencies · editable rates',
      point2: 'Partial splits',
      point3: 'Fewest transfers',
      point4: 'Share by link',
      peopleTitle: 'Travelers',
      peopleDesc: 'Add everyone on the trip. Tap × to remove someone. (Up to 12)',
      personInputLabel: 'New traveler name',
      personPlaceholder: 'Name (e.g. Jimin)',
      addPerson: 'Add',
      presetBtn: 'Load Nagoya 3-person example',
      resetBtn: 'Start over',
      rateTitle: 'Currencies & rates',
      rateDesc: 'Reference rates ({date}, {source}) are pre-filled. Edit them to the rate you actually paid.',
      resetRatesBtn: 'Reset rates to defaults',
      expenseTitle: 'Add an expense',
      expLabel: 'Item',
      expLabelPh: 'e.g. Hotel, Meals, Train',
      expCur: 'Currency',
      expAmount: 'Amount',
      expAmountPh: '0',
      expPayer: 'Paid by',
      splitLegend: 'Split between',
      splitCount: '{on}/{total}',
      splitAll: 'Everyone',
      splitNone: 'None',
      excludeLegend: 'Leave out',
      excludeHint: 'Tap a name once to leave just that person out',
      splitDetailLabel: 'Pick manually',
      excludeAria: 'Leave out {name}',
      excludeAriaOn: '{name} left out — tap again for everyone',
      expAdd: 'Add expense',
      expEditSave: 'Save changes',
      cancel: 'Cancel',
      expListTitle: 'Expenses',
      expEmpty: 'No expenses yet. Add your first one above.',
      resultTitle: 'Settlement',
      resultEmpty: 'Add an expense and the settlement will appear here.',
      totalLabel: 'Total spent',
      peopleCountLabel: 'People',
      peopleUnit: '',
      avgLabel: 'Average per person',
      membersTitle: 'By person',
      transfersTitle: 'Transfers to make',
      resultNote: 'For reference only. Actual amounts may differ slightly by rate and rounding.',
      copyLink: 'Copy result link',
      copyText: 'Copy summary text',
      linkNote: 'The link carries this settlement inside it. Nothing is stored on a server.',
      faqTitle: 'Frequently asked questions',
      q1: 'Can I split expenses paid in different currencies?',
      a1: 'Yes. Enter expenses in JPY, USD, EUR, TWD, THB or KRW and they are converted to KRW with the built-in reference rates (as of Dec 30, 2026). You can edit every rate to the one you actually paid.',
      q2: 'How does the fewest-transfers settlement work?',
      a2: 'Take what each person paid minus what each person owes to get their net balance, then match the largest receivers with the largest payers and cancel them out. With n people this never produces more than n−1 transfers — for 3 people, usually two or fewer.',
      q3: 'How are rounding differences handled?',
      a3: 'Each expense is converted to whole KRW (rounded), and each person\'s share is rounded down. The leftover won is borne by the person who paid. If the payer is not in the split, the leftover is added one won at a time in split order. That keeps the sum of shares exactly equal to the total.',
      q4: 'How do I share the result with friends?',
      a4: 'Press "Copy result link" and the whole settlement is packed into the URL. Anyone who opens it sees the same people and expenses — no server involved. "Copy summary text" copies a ready-to-paste summary for group chats.',
      q5: 'Is my data sent to a server?',
      a5: 'No. Everything runs inside your browser with no external API or server. Your state is auto-saved only in this browser\'s localStorage, and shared links carry the data in the URL hash — nothing is stored remotely.',
      q6: 'Can I split an expense between only some people?',
      a6: 'Yes. For each expense you choose who paid and exactly who shares it. For example, split the hotel three ways but leave one person out of the drinks, dessert or duty-free item with a single tap on the "Leave out" chip. "Everyone" puts everyone back, and the manual chips fine-tune the split.',
      q7: 'How do I use it as a Japan travel currency and expense splitter?',
      a7: 'Enter the food, transport and hotel costs you paid in Japanese yen (JPY) and it converts them to KRW for settlement. A 100-yen reference rate is built in, so you can type yen amounts as-is, and edit the rate to the one you actually exchanged (e.g. 100 JPY = 830 KRW) for more accuracy. It also splits leftover yen or trip costs between friends in KRW.',
      q8: 'How do I settle an overseas trip split with the fewest transfers?',
      a8: 'Enter each expense by currency and who paid. The app nets what each person paid against what they owe, then pairs the largest amounts to produce a fewest-transfer settlement (at most n−1 transfers). For 4 people that is at most 3 transfers, and for 3 people usually 2 or fewer. Share the result as a link or as ready-to-paste text.',
      footerNote: 'No ads or affiliates · Your inputs never leave this device.',
      moreTools: 'More free tools:',
      moreToolsAria: 'More free tools',
      toolSleeptime: 'SleepTime',
      toolHub: 'Chrome Extension Hub',
      toolStore: 'Daily Kit Lab store',
      removePersonAria: 'Remove {name}',
      editBtn: 'Edit',
      deleteBtn: 'Delete',
      editAria: 'Edit {label}',
      deleteAria: 'Delete {label}',
      labelFallback: 'Expense',
      expMetaPaid: 'paid by {name}',
      expMetaSplitAll: 'split by {n}',
      expMetaSplitPart: 'split by {n} (partial)',
      approxKrw: '≈ {v}',
      foreignPrefix: 'Foreign currency ',
      memberSub: 'paid {paid} · share {share}',
      netReceive: 'receives {v}',
      netPay: 'owes {v}',
      netZero: 'settled',
      transfersCount: ' · {n}',
      transfersSubYes: '{n} transfer(s) and everyone is settled.',
      transfersSubNone: 'No transfers needed — everyone already paid their share.',
      transferAria: '{from} pays {to} {amount}',
      jumpResult: 'See settlement · {v}',
      jumpResultEmpty: 'See settlement',
      errNameEmpty: 'Please enter a name.',
      errNameDup: '"{name}" is already on the list.',
      errNameLimit: 'You can add up to {n} people.',
      errHasPaid: '{name} paid for {n} expense(s). Edit or delete those first.',
      errLastPerson: 'You need at least one traveler.',
      errAmountEmpty: 'Please enter an amount.',
      errAmountInvalid: 'Enter the amount as a number (e.g. 12,000).',
      errAmountZero: 'The amount must be greater than 0.',
      errAmountLarge: 'That amount is too large. Max 100,000,000.',
      errPayer: 'Choose who paid.',
      errSplitEmpty: 'Pick at least one person to split with.',
      errCurrency: 'Choose a currency.',
      errLimit: 'You can add up to {n} expenses.',
      errGeneric: 'Please check your input.',
      errRateInvalid: 'Enter a rate greater than 0.',
      toastLinkCopied: 'Result link copied — just paste it to share.',
      toastTextCopied: 'Summary text copied — paste it into your group chat.',
      toastCopyFail: 'Copy failed. Long-press the address bar to copy the link.',
      toastPreset: 'Loaded the Nagoya 3-person example.',
      toastReset: 'Back to a clean start.',
      toastRateReset: 'Rates reset to defaults.',
      toastPersonAdded: 'Added {name}.',
      toastPersonRemoved: 'Removed {name}.',
      toastPersonRemovedDropped: 'Removed {name} and cleaned up 1 related expense.',
      toastExpAdded: 'Expense added.',
      toastExpUpdated: 'Expense updated.',
      toastExpDeleted: 'Expense deleted.',
      toastSharedLoaded: 'Loaded the shared settlement.',
      toastBadHash: 'Could not read that shared link. Opened your saved data instead.',
      confirmPreset: 'Replace the current list with the Nagoya 3-person example?',
      confirmReset: 'Clear all travelers and expenses and start over?'
    }
  };

  // -------------------------------------------------------------------------
  // Runtime state
  // -------------------------------------------------------------------------
  var state = Core.createDefaultState();
  var lang = 'ko';
  var theme = 'dark';
  var editingId = null;
  var formSplit = [true, true, true];
  var toastTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function t(key, vars) {
    var dict = I18N[lang] || I18N.ko;
    var str = dict[key];
    if (str == null) str = I18N.ko[key];
    if (str == null) str = key;
    if (vars) {
      str = str.replace(/\{(\w+)\}/g, function (m, name) {
        return Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : m;
      });
    }
    return str;
  }

  function store(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (err) {
      /* 저장소를 못 쓰는 브라우저(사파리 프라이빗 등)에서도 계산은 그대로 동작 */
    }
  }

  function loadStored(key) {
    try {
      return localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  // -------------------------------------------------------------------------
  // Toast
  // -------------------------------------------------------------------------
  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('show');
    }, 2400);
  }

  // -------------------------------------------------------------------------
  // Clipboard (async clipboard → fallback execCommand)
  // -------------------------------------------------------------------------
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (err) {
      return false;
    }
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return legacyCopy(text); }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  // -------------------------------------------------------------------------
  // Theme & language
  // -------------------------------------------------------------------------
  function updateThemeUi() {
    document.documentElement.setAttribute('data-theme', theme);
    var icon = $('themeIcon');
    if (icon) icon.textContent = theme === 'dark' ? '🌙' : '☀️';
    var btn = $('themeToggle');
    if (btn) {
      var label = t(theme === 'dark' ? 'themeToLight' : 'themeToDark');
      btn.setAttribute('aria-label', label);
      btn.title = label;
    }
  }

  function applyI18n() {
    document.documentElement.lang = lang;
    document.title = t('title');
    var meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', t('metaDesc'));
    var vars = { date: Core.RATE_AS_OF, source: Core.RATE_SOURCE[lang] || Core.RATE_SOURCE.ko };
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
      el.textContent = t(el.getAttribute('data-i18n'), vars);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-placeholder]'), function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-aria]'), function (el) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'), vars));
    });
    var langBtn = $('langToggle');
    if (langBtn) langBtn.textContent = lang === 'ko' ? 'EN' : '한국어';
    updateThemeUi();
  }

  // -------------------------------------------------------------------------
  // Render: people / rates / form selects / splits
  // -------------------------------------------------------------------------
  function renderPeople() {
    var list = $('peopleList');
    list.innerHTML = '';
    state.people.forEach(function (name, i) {
      var li = document.createElement('li');
      li.className = 'person-chip';
      var sp = document.createElement('span');
      sp.className = 'person-name';
      sp.textContent = name;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-x';
      btn.setAttribute('data-remove', String(i));
      btn.setAttribute('aria-label', t('removePersonAria', { name: name }));
      btn.textContent = '×';
      li.appendChild(sp);
      li.appendChild(btn);
      list.appendChild(li);
    });
  }

  function rateQuoteLabel(c) {
    if (lang === 'en') return (c.quote > 1 ? c.quote + ' ' : '1 ') + c.code + ' =';
    return (c.quote > 1 ? c.quote + c.unit.ko : '1' + c.unit.ko) + ' =';
  }

  function renderRates() {
    var box = $('rateList');
    box.innerHTML = '';
    Core.CURRENCIES.forEach(function (c) {
      if (c.code === 'KRW') return;
      var row = document.createElement('div');
      row.className = 'rate-row';

      var badge = document.createElement('span');
      badge.className = 'cur-badge';
      badge.textContent = c.code;

      var lab = document.createElement('label');
      lab.className = 'rate-quote';
      lab.setAttribute('for', 'rate-' + c.code);
      lab.textContent = rateQuoteLabel(c);

      var input = document.createElement('input');
      input.type = 'text';
      input.id = 'rate-' + c.code;
      input.className = 'rate-input';
      input.setAttribute('inputmode', 'decimal');
      input.setAttribute('autocomplete', 'off');
      input.setAttribute('data-rate', c.code);
      input.value = String(Core.roundRate(state.rates[c.code]));
      input.setAttribute('aria-label', (lang === 'en' ? c.name.en + ' rate' : c.name.ko + ' 환율'));

      var unit = document.createElement('span');
      unit.className = 'rate-unit';
      unit.textContent = lang === 'en' ? 'KRW' : '원';

      row.appendChild(badge);
      row.appendChild(lab);
      row.appendChild(input);
      row.appendChild(unit);
      box.appendChild(row);
    });
  }

  function renderCurrencyOptions() {
    var sel = $('expCur');
    var prev = sel.value || 'JPY';
    sel.innerHTML = '';
    Core.CURRENCIES.forEach(function (c) {
      var o = document.createElement('option');
      o.value = c.code;
      o.textContent = lang === 'en' ? c.name.en + ' (' + c.code + ')' : c.name.ko + ' (' + c.code + ')';
      sel.appendChild(o);
    });
    sel.value = prev;
    if (sel.value !== prev) sel.value = 'JPY';
  }

  function renderPayerOptions() {
    var sel = $('expPayer');
    var prev = sel.value;
    sel.innerHTML = '';
    state.people.forEach(function (name, i) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = name;
      sel.appendChild(o);
    });
    if (prev !== '' && prev != null && Number(prev) < state.people.length) sel.value = prev;
    else sel.value = '0';
  }

  function renderSplitChecks() {
    var box = $('splitChecks');
    box.innerHTML = '';
    state.people.forEach(function (name, i) {
      var label = document.createElement('label');
      label.className = 'check-chip' + (formSplit[i] ? ' is-on' : '');
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!formSplit[i];
      cb.setAttribute('data-split', String(i));
      var span = document.createElement('span');
      span.className = 'check-name';
      span.textContent = name;
      label.appendChild(cb);
      label.appendChild(span);
      box.appendChild(label);
    });

    // v1.1 — 제외자 1명 빠른 선택: 멤버별 토글 칩 (한 번 탭으로 그 사람만 빼기)
    var exBox = $('excludeChips');
    if (exBox) {
      exBox.innerHTML = '';
      state.people.forEach(function (name, i) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'exclude-chip';
        btn.setAttribute('data-exclude', String(i));
        var mark = document.createElement('span');
        mark.className = 'exclude-mark';
        mark.setAttribute('aria-hidden', 'true');
        var nm = document.createElement('span');
        nm.className = 'exclude-name';
        nm.textContent = name;
        btn.appendChild(mark);
        btn.appendChild(nm);
        exBox.appendChild(btn);
      });
    }
    syncSplitUi();
  }

  // 체크박스·제외 칩·분담 인원 표시를 formSplit에 맞춰 제자리에서 갱신 (포커스 유지)
  function syncSplitUi() {
    var people = state.people;
    Array.prototype.forEach.call(document.querySelectorAll('#splitChecks input[data-split]'), function (cb) {
      var i = Number(cb.getAttribute('data-split'));
      var checked = !!formSplit[i];
      cb.checked = checked;
      if (cb.parentElement) cb.parentElement.classList.toggle('is-on', checked);
    });
    var on = people.filter(function (_, i) { return !!formSplit[i]; }).length;
    Array.prototype.forEach.call(document.querySelectorAll('#excludeChips button[data-exclude]'), function (btn) {
      var i = Number(btn.getAttribute('data-exclude'));
      var excluded = !formSplit[i];
      btn.classList.toggle('is-excluded', excluded);
      btn.setAttribute('aria-pressed', excluded ? 'true' : 'false');
      btn.setAttribute('aria-label', t(excluded ? 'excludeAriaOn' : 'excludeAria', { name: people[i] || '' }));
      var mark = btn.querySelector('.exclude-mark');
      if (mark) mark.textContent = excluded ? '✕' : '−';
    });
    var cnt = $('splitCount');
    if (cnt) cnt.textContent = t('splitCount', { on: on, total: people.length });
  }

  function updateAmountSymbol() {
    var cur = $('expCur').value;
    var c = Core.CURRENCY_MAP[cur] || Core.CURRENCY_MAP.KRW;
    $('amountSymbol').textContent = c.symbol;
  }

  // -------------------------------------------------------------------------
  // Render: expense list
  // -------------------------------------------------------------------------
  function renderExpenses() {
    var list = $('expenseList');
    list.innerHTML = '';
    var exps = state.expenses;
    $('expCount').textContent = String(exps.length);
    $('expEmpty').hidden = exps.length > 0;

    exps.forEach(function (e) {
      var labelText = e.label || t('labelFallback');
      var li = document.createElement('li');
      li.className = 'expense-item';
      li.setAttribute('data-id', e.id);

      var main = document.createElement('div');
      main.className = 'exp-main';
      var lab = document.createElement('span');
      lab.className = 'exp-label';
      lab.textContent = labelText;
      var meta = document.createElement('span');
      meta.className = 'exp-meta';
      var k = e.split.length;
      meta.textContent = [
        Core.formatMoney(e.amount, e.cur),
        t('expMetaPaid', { name: state.people[e.payer] }),
        k === state.people.length ? t('expMetaSplitAll', { n: k }) : t('expMetaSplitPart', { n: k })
      ].join(' · ');
      main.appendChild(lab);
      main.appendChild(meta);

      var right = document.createElement('div');
      right.className = 'exp-right';
      var krw = document.createElement('span');
      krw.className = 'exp-krw';
      krw.textContent = t('approxKrw', { v: Core.wonText(Core.toKrw(e.amount, e.cur, state.rates), lang) });
      var btns = document.createElement('div');
      btns.className = 'exp-btns';
      var edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'btn-icon';
      edit.setAttribute('data-edit', e.id);
      edit.setAttribute('aria-label', t('editAria', { label: labelText }));
      edit.textContent = t('editBtn');
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn-icon btn-icon--del';
      del.setAttribute('data-del', e.id);
      del.setAttribute('aria-label', t('deleteAria', { label: labelText }));
      del.textContent = t('deleteBtn');
      btns.appendChild(edit);
      btns.appendChild(del);
      right.appendChild(krw);
      right.appendChild(btns);

      li.appendChild(main);
      li.appendChild(right);
      list.appendChild(li);
    });
  }

  // -------------------------------------------------------------------------
  // Render: result
  // -------------------------------------------------------------------------
  function updateJump(r) {
    var txt = $('jumpText');
    if (!txt) return;
    txt.textContent = (r && r.ok) ? t('jumpResult', { v: Core.wonText(r.totalKrw, lang) }) : t('jumpResultEmpty');
  }

  function renderResult() {
    var r = Core.computeSettlement(state);
    var has = r.ok && state.expenses.length > 0;
    $('resultEmpty').hidden = has;
    $('resultBody').hidden = !has;
    document.body.classList.toggle('has-expenses', state.expenses.length > 0);
    updateJump(r);
    if (!has) return;

    $('totalKrw').textContent = Core.wonText(r.totalKrw, lang);
    var foreign = r.byCurrency
      .filter(function (b) { return b.cur !== 'KRW'; })
      .map(function (b) { return Core.formatMoney(b.amount, b.cur); })
      .join(' · ');
    $('totalForeign').textContent = foreign ? t('foreignPrefix') + foreign : '';
    $('resultPeople').textContent = String(state.people.length);
    $('avgKrw').textContent = Core.wonText(Math.round(r.avgShareKrw), lang);

    // 사람별
    var ml = $('memberList');
    ml.innerHTML = '';
    r.members.forEach(function (m) {
      var li = document.createElement('li');
      li.className = 'member';
      var main = document.createElement('div');
      main.className = 'member-main';
      var nm = document.createElement('span');
      nm.className = 'member-name';
      nm.textContent = m.name;
      var sub = document.createElement('span');
      sub.className = 'member-sub';
      sub.textContent = t('memberSub', { paid: Core.wonText(m.paidKrw, lang), share: Core.wonText(m.shareKrw, lang) });
      main.appendChild(nm);
      main.appendChild(sub);

      var badge = document.createElement('span');
      if (m.netKrw > 0) {
        badge.className = 'net-badge net-badge--receive';
        badge.textContent = t('netReceive', { v: Core.wonText(m.netKrw, lang) });
      } else if (m.netKrw < 0) {
        badge.className = 'net-badge net-badge--pay';
        badge.textContent = t('netPay', { v: Core.wonText(-m.netKrw, lang) });
      } else {
        badge.className = 'net-badge net-badge--zero';
        badge.textContent = t('netZero');
      }
      li.appendChild(main);
      li.appendChild(badge);
      ml.appendChild(li);
    });

    // 송금할 내역
    var n = r.transfers.length;
    $('transfersTitle').textContent = t('transfersTitle') + (n ? t('transfersCount', { n: n }) : '');
    $('transfersSub').textContent = n ? t('transfersSubYes', { n: n }) : t('transfersSubNone');

    var tl = $('transferList');
    tl.innerHTML = '';
    r.transfers.forEach(function (tr) {
      var li = document.createElement('li');
      li.className = 'transfer-item';
      var amtText = Core.wonText(tr.amount, lang);
      li.setAttribute('aria-label', t('transferAria', { from: tr.fromName, to: tr.toName, amount: amtText }));

      var who = document.createElement('span');
      who.className = 'transfer-who';
      var from = document.createElement('span');
      from.className = 'who-name';
      from.textContent = tr.fromName;
      var arrow = document.createElement('span');
      arrow.className = 'transfer-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '→';
      var to = document.createElement('span');
      to.className = 'who-name';
      to.textContent = tr.toName;
      who.appendChild(from);
      who.appendChild(arrow);
      who.appendChild(to);

      var amt = document.createElement('strong');
      amt.className = 'transfer-amt';
      amt.textContent = amtText;
      li.appendChild(who);
      li.appendChild(amt);
      tl.appendChild(li);
    });
  }

  function renderAll() {
    renderPeople();
    renderRates();
    renderCurrencyOptions();
    renderPayerOptions();
    renderSplitChecks();
    updateAmountSymbol();
    renderExpenses();
    renderResult();
  }

  // -------------------------------------------------------------------------
  // State persistence helpers
  // -------------------------------------------------------------------------
  function saveLocal() {
    store(STORAGE_STATE, JSON.stringify(state));
  }

  function clearHash() {
    if (location.hash && location.hash.length > 1) {
      try {
        history.replaceState(null, '', location.pathname + location.search);
      } catch (err) {
        try { location.hash = ''; } catch (err2) { /* noop */ }
      }
    }
  }

  function afterStateChange(opts) {
    opts = opts || {};
    clearHash();
    saveLocal();
    if (opts.peopleChanged) {
      renderPeople();
      renderPayerOptions();
      renderSplitChecks();
    }
    renderExpenses();
    renderResult();
  }

  // -------------------------------------------------------------------------
  // Expense form helpers
  // -------------------------------------------------------------------------
  function resetExpenseForm() {
    editingId = null;
    $('expLabel').value = '';
    $('expAmount').value = '';
    $('expMsg').textContent = '';
    $('expSubmit').textContent = t('expAdd');
    $('expCancel').hidden = true;
  }

  function cancelEdit() {
    resetExpenseForm();
    formSplit = state.people.map(function () { return true; });
    renderSplitChecks();
    updateAmountSymbol();
  }

  function startEdit(id) {
    var e = null;
    for (var i = 0; i < state.expenses.length; i++) {
      if (state.expenses[i].id === id) { e = state.expenses[i]; break; }
    }
    if (!e) return;
    editingId = id;
    $('expLabel').value = e.label;
    $('expCur').value = e.cur;
    $('expAmount').value = String(e.amount);
    $('expPayer').value = String(e.payer);
    formSplit = state.people.map(function (_, idx) { return e.split.indexOf(idx) !== -1; });
    updateAmountSymbol();
    renderSplitChecks();
    $('expMsg').textContent = '';
    $('expSubmit').textContent = t('expEditSave');
    $('expCancel').hidden = false;
    var form = $('expenseForm');
    if (form.scrollIntoView) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    try {
      $('expAmount').focus({ preventScroll: true });
    } catch (err) {
      $('expAmount').focus();
    }
  }

  function expenseErrorText(code) {
    switch (code) {
      case 'currency': return t('errCurrency');
      case 'amount-empty': return t('errAmountEmpty');
      case 'amount-invalid': return t('errAmountInvalid');
      case 'amount-zero': return t('errAmountZero');
      case 'amount-large': return t('errAmountLarge');
      case 'payer': return t('errPayer');
      case 'split-empty': return t('errSplitEmpty');
      case 'limit': return t('errLimit', { n: Core.MAX_EXPENSES });
      default: return t('errGeneric');
    }
  }

  // -------------------------------------------------------------------------
  // Event handlers
  // -------------------------------------------------------------------------
  function handleAddPerson() {
    var input = $('personInput');
    var msg = $('personMsg');
    var res = Core.addPerson(state, input.value);
    if (!res.ok) {
      if (res.error === 'empty') msg.textContent = t('errNameEmpty');
      else if (res.error === 'duplicate') msg.textContent = t('errNameDup', { name: input.value.trim() });
      else if (res.error === 'limit') msg.textContent = t('errNameLimit', { n: Core.MAX_PEOPLE });
      else msg.textContent = t('errGeneric');
      return;
    }
    msg.textContent = '';
    state = res.state;
    formSplit.push(true);
    input.value = '';
    afterStateChange({ peopleChanged: true });
    toast(t('toastPersonAdded', { name: state.people[state.people.length - 1] }));
  }

  function handleRemovePerson(idx) {
    var msg = $('personMsg');
    var name = state.people[idx];
    var res = Core.removePerson(state, idx);
    if (!res.ok) {
      if (res.error === 'hasPaid') msg.textContent = t('errHasPaid', { name: name, n: res.paidCount });
      else if (res.error === 'last') msg.textContent = t('errLastPerson');
      else msg.textContent = t('errGeneric');
      return;
    }
    msg.textContent = '';
    state = res.state;
    formSplit.splice(idx, 1);
    if (editingId) {
      resetExpenseForm();
      formSplit = state.people.map(function () { return true; });
    }
    afterStateChange({ peopleChanged: true });
    toast(res.droppedExpenses
      ? t('toastPersonRemovedDropped', { name: name })
      : t('toastPersonRemoved', { name: name }));
  }

  function handlePreset() {
    if (state.expenses.length > 0 && !window.confirm(t('confirmPreset'))) return;
    state = Core.createNagoyaPreset(lang);
    formSplit = state.people.map(function () { return true; });
    resetExpenseForm();
    $('personMsg').textContent = '';
    $('expMsg').textContent = '';
    renderCurrencyOptions();
    $('expCur').value = 'JPY';
    renderPayerOptions();
    $('expPayer').value = '0';
    renderRates();
    updateAmountSymbol();
    afterStateChange({ peopleChanged: true });
    toast(t('toastPreset'));
  }

  function handleReset() {
    var peopleChangedFromDefault = state.people.join('\u0001') !== Core.DEFAULT_PEOPLE.join('\u0001');
    if ((state.expenses.length > 0 || peopleChangedFromDefault) && !window.confirm(t('confirmReset'))) return;
    state = Core.createDefaultState();
    formSplit = state.people.map(function () { return true; });
    resetExpenseForm();
    $('personMsg').textContent = '';
    $('expMsg').textContent = '';
    renderRates();
    renderPayerOptions();
    updateAmountSymbol();
    afterStateChange({ peopleChanged: true });
    toast(t('toastReset'));
  }

  function handleRateChange(input) {
    var code = input.getAttribute('data-rate');
    var v = Core.parseAmount(input.value);
    if (!Number.isFinite(v) || v <= 0 || v > 10000000) {
      input.value = String(Core.roundRate(state.rates[code]));
      toast(t('errRateInvalid'));
      return;
    }
    state = {
      v: 1,
      people: state.people.slice(),
      rates: Object.assign({}, state.rates),
      expenses: state.expenses.slice()
    };
    state.rates[code] = Core.roundRate(v);
    input.value = String(Core.roundRate(v));
    afterStateChange();
  }

  function handleResetRates() {
    state = {
      v: 1,
      people: state.people.slice(),
      rates: Core.defaultRatesObject(),
      expenses: state.expenses.slice()
    };
    renderRates();
    afterStateChange();
    toast(t('toastRateReset'));
  }

  function handleSubmitExpense(ev) {
    ev.preventDefault();
    var msg = $('expMsg');
    var split = [];
    formSplit.forEach(function (on, i) {
      if (on) split.push(i);
    });
    var input = {
      id: editingId || undefined,
      label: $('expLabel').value,
      cur: $('expCur').value,
      amount: $('expAmount').value,
      payer: Number($('expPayer').value),
      split: split
    };
    var res = Core.upsertExpense(state, input);
    if (!res.ok) {
      msg.textContent = expenseErrorText(res.error);
      return;
    }
    var wasEdit = !!editingId;
    msg.textContent = '';
    state = res.state;
    editingId = null;
    $('expLabel').value = '';
    $('expAmount').value = '';
    $('expSubmit').textContent = t('expAdd');
    $('expCancel').hidden = true;
    afterStateChange();
    toast(wasEdit ? t('toastExpUpdated') : t('toastExpAdded'));
  }

  function handleExpenseListClick(ev) {
    var target = ev.target;
    var editBtn = target.closest ? target.closest('button[data-edit]') : null;
    if (editBtn) {
      startEdit(editBtn.getAttribute('data-edit'));
      return;
    }
    var delBtn = target.closest ? target.closest('button[data-del]') : null;
    if (delBtn) {
      var id = delBtn.getAttribute('data-del');
      var res = Core.deleteExpense(state, id);
      if (!res.ok) return;
      state = res.state;
      if (editingId === id) resetExpenseForm();
      afterStateChange();
      toast(t('toastExpDeleted'));
    }
  }

  function shareUrl() {
    return location.href.split('#')[0] + Core.stateToHash(state);
  }

  function handleCopyLink() {
    var url = shareUrl();
    try {
      history.replaceState(null, '', url);
    } catch (err) { /* file:// 등에서 막히면 주소창만 그대로 */ }
    copyText(url).then(function (ok) {
      toast(ok ? t('toastLinkCopied') : t('toastCopyFail'));
    });
  }

  function handleCopyText() {
    var r = Core.computeSettlement(state);
    var text = Core.buildSummaryText(state, r, lang);
    copyText(text).then(function (ok) {
      toast(ok ? t('toastTextCopied') : t('toastCopyFail'));
    });
  }

  function loadSharedFromHash() {
    var shared = Core.hashToState(location.hash);
    if (!shared) return false;
    state = shared;
    formSplit = state.people.map(function () { return true; });
    resetExpenseForm();
    saveLocal();
    renderAll();
    toast(t('toastSharedLoaded'));
    return true;
  }

  // -------------------------------------------------------------------------
  // Wiring
  // -------------------------------------------------------------------------
  function wire() {
    $('addPersonBtn').addEventListener('click', handleAddPerson);
    $('personInput').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        handleAddPerson();
      }
    });
    $('peopleList').addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('button[data-remove]') : null;
      if (!btn) return;
      handleRemovePerson(Number(btn.getAttribute('data-remove')));
    });
    $('presetBtn').addEventListener('click', handlePreset);
    $('resetBtn').addEventListener('click', handleReset);
    $('resetRatesBtn').addEventListener('click', handleResetRates);

    $('rateList').addEventListener('change', function (ev) {
      var el = ev.target;
      if (el && el.getAttribute && el.getAttribute('data-rate')) handleRateChange(el);
    });

    $('expCur').addEventListener('change', updateAmountSymbol);
    $('splitAll').addEventListener('click', function () {
      formSplit = state.people.map(function () { return true; });
      syncSplitUi();
    });
    $('splitNone').addEventListener('click', function () {
      formSplit = state.people.map(function () { return false; });
      syncSplitUi();
    });
    $('splitChecks').addEventListener('change', function (ev) {
      var cb = ev.target;
      if (!cb || cb.type !== 'checkbox') return;
      var i = Number(cb.getAttribute('data-split'));
      formSplit[i] = cb.checked;
      syncSplitUi();
    });
    $('excludeChips').addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('button[data-exclude]') : null;
      if (!btn) return;
      var i = Number(btn.getAttribute('data-exclude'));
      var flags = state.people.map(function (_, idx) { return !!formSplit[idx]; });
      formSplit = Core.toggleExcludeOne(flags, i);
      $('expMsg').textContent = '';
      syncSplitUi();
    });
    $('expenseForm').addEventListener('submit', handleSubmitExpense);
    $('expCancel').addEventListener('click', cancelEdit);
    $('expenseList').addEventListener('click', handleExpenseListClick);

    $('copyLinkBtn').addEventListener('click', handleCopyLink);
    $('copyTextBtn').addEventListener('click', handleCopyText);
    $('jumpBtn').addEventListener('click', function () {
      var sec = $('resultSection');
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('themeToggle').addEventListener('click', function () {
      theme = theme === 'dark' ? 'light' : 'dark';
      store(STORAGE_THEME, theme);
      updateThemeUi();
    });
    $('langToggle').addEventListener('click', function () {
      lang = lang === 'ko' ? 'en' : 'ko';
      store(STORAGE_LANG, lang);
      applyI18n();
      $('personMsg').textContent = '';
      $('expMsg').textContent = '';
      $('expSubmit').textContent = editingId ? t('expEditSave') : t('expAdd');
      renderAll();
    });

    window.addEventListener('hashchange', function () {
      var shared = Core.hashToState(location.hash);
      if (!shared) return;
      state = shared;
      formSplit = state.people.map(function () { return true; });
      resetExpenseForm();
      saveLocal();
      renderAll();
      toast(t('toastSharedLoaded'));
    });
  }

  // -------------------------------------------------------------------------
  // Init
  // -------------------------------------------------------------------------
  function init() {
    // 언어: ?lang= → localStorage → 브라우저 언어
    var q = null;
    try { q = new URLSearchParams(location.search).get('lang'); } catch (err) { q = null; }
    var storedLang = loadStored(STORAGE_LANG);
    if (q === 'ko' || q === 'en') lang = q;
    else if (storedLang === 'ko' || storedLang === 'en') lang = storedLang;
    else {
      var nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'ko';
      lang = /^ko\b/i.test(nav) ? 'ko' : 'en';
    }

    // 테마: localStorage → OS 설정
    var storedTheme = loadStored(STORAGE_THEME);
    if (storedTheme === 'dark' || storedTheme === 'light') theme = storedTheme;
    else theme = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';

    // 상태: 공유 해시 → localStorage → 기본값
    var badHash = false;
    var shared = Core.hashToState(location.hash);
    if (shared) {
      state = shared;
      saveLocal();
    } else {
      if (location.hash && location.hash.length > 1) badHash = true;
      var saved = loadStored(STORAGE_STATE);
      var parsed = null;
      if (saved) {
        try { parsed = Core.normalizeState(JSON.parse(saved)); } catch (err) { parsed = null; }
      }
      state = parsed || Core.createDefaultState();
    }
    formSplit = state.people.map(function () { return true; });

    document.documentElement.setAttribute('data-app-version', Core.APP_VERSION || '1.1');
    var verEl = $('appVersion');
    if (verEl) verEl.textContent = 'v' + (Core.APP_VERSION || '1.1');

    wire();
    applyI18n();
    renderAll();

    if (shared) toast(t('toastSharedLoaded'));
    else if (badHash) toast(t('toastBadHash'));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
