/*
 * TripSplit KR — core logic (pure functions, no DOM, no network).
 *
 * - Internal money unit: KRW integer won (1엔 미만·소수점 환산은 반올림).
 * - Rates: "KRW per quote unit" — JPY는 100엔 기준(819.32), 나머지는 1단위 기준.
 * - Sharing: 각 지출을 원화로 환산(Math.round)한 뒤 참여자 수로 나눠 내림하고,
 *   나머지 원은 결제자가 더 부담한다. (결제자가 분담 대상이 아니면 앞 참여자부터 1원씩)
 * - Settlement: 순액(결제 − 부담)을 그리디 매칭 → 최대 n−1건 송금.
 * - Share link: 상태를 JSON → UTF‑8 → base64url 로 URL 해시에 담는다. (서버 0)
 *   v1.1에서도 wire 형식(v:1)은 v1.0과 동일 — 구버전 링크 그대로 열린다.
 * - Partial split helper: 제외자 1명 빠른 선택(토글)은 순수 함수로 분리해 테스트한다.
 *
 * Browser: window.TripSplitCore / Node: module.exports
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.TripSplitCore = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var APP_VERSION = '1.1';
  var WIRE_VERSION = 1; // URL 해시 wire 형식 버전 (v1.1에서도 1 유지 — 하위 호환)
  var RATE_AS_OF = '2026-12-30';
  var RATE_SOURCE = { ko: '서울외국환중개·하나은행 매매기준율', en: 'SMBS / Hana Bank mid-market rate' };

  // quote: 이 통화 몇 단위당 원화 환율로 표시하는지 (엔화는 100엔 기준이 한국 관행)
  var CURRENCIES = [
    { code: 'KRW', symbol: '₩', quote: 1, decimals: 0, name: { ko: '대한민국 원', en: 'Korean won' }, unit: { ko: '원', en: 'KRW' } },
    { code: 'JPY', symbol: '¥', quote: 100, decimals: 0, name: { ko: '일본 엔', en: 'Japanese yen' }, unit: { ko: '엔', en: 'JPY' } },
    { code: 'USD', symbol: '$', quote: 1, decimals: 2, name: { ko: '미국 달러', en: 'US dollar' }, unit: { ko: '달러', en: 'USD' } },
    { code: 'EUR', symbol: '€', quote: 1, decimals: 2, name: { ko: '유로', en: 'Euro' }, unit: { ko: '유로', en: 'EUR' } },
    { code: 'TWD', symbol: 'NT$', quote: 1, decimals: 0, name: { ko: '대만 달러', en: 'Taiwan dollar' }, unit: { ko: '대만 달러', en: 'TWD' } },
    { code: 'THB', symbol: '฿', quote: 1, decimals: 0, name: { ko: '태국 바트', en: 'Thai baht' }, unit: { ko: '바트', en: 'THB' } }
  ];
  var CURRENCY_MAP = {};
  CURRENCIES.forEach(function (c) { CURRENCY_MAP[c.code] = c; });

  // 기본 참고 환율 (2026-12-30 매매기준율). 앱에서 언제든 수정 가능.
  var DEFAULT_RATES = {
    KRW: 1,
    JPY: 819.32,   // 100엔 = 819.32원
    USD: 1332.80,  // 1달러
    EUR: 1416.99,  // 1유로
    TWD: 40.37,    // 1대만달러
    THB: 39.19     // 1바트
  };

  var MAX_PEOPLE = 12;
  var MAX_EXPENSES = 200;
  var MAX_AMOUNT = 100000000; // 통화 단위 1억
  var MAX_LABEL = 40;
  var MAX_NAME = 12;
  var MAX_HASH_LEN = 8000;
  var DEFAULT_PEOPLE = ['가', '나', '다'];

  // ---------------------------------------------------------------------------
  // 숫자·포맷 도우미
  // ---------------------------------------------------------------------------

  function roundTo(value, decimals) {
    var d = decimals || 0;
    var f = Math.pow(10, d);
    return Math.round((Number(value) + Number.EPSILON) * f) / f;
  }

  function roundRate(v) {
    return Math.round(v * 10000) / 10000;
  }

  /** "12,000" / "12000.5" → number, 잘못된 값은 NaN */
  function parseAmount(value) {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : NaN;
    }
    if (value == null) return NaN;
    var t = String(value).trim().replace(/[,\s]/g, '');
    if (!/^\d+(\.\d+)?$/.test(t)) return NaN;
    var n = Number(t);
    return Number.isFinite(n) ? n : NaN;
  }

  /** 숫자에 3자리 콤마. formatAmount(177017) → "177,017" */
  function formatAmount(n, decimals) {
    var d = decimals || 0;
    var v = roundTo(Number(n) || 0, d);
    var neg = v < 0;
    var fixed = Math.abs(v).toFixed(d);
    var parts = fixed.split('.');
    var int = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var out = int + (parts[1] ? '.' + parts[1] : '');
    return (neg && Math.abs(v) >= Math.pow(10, -d) / 2 ? '-' : '') + out;
  }

  /** 원화 표기: ko "177,017원" / en "₩177,017" */
  function wonText(n, lang) {
    return lang === 'en' ? '₩' + formatAmount(n, 0) : formatAmount(n, 0) + '원';
  }

  /** 통화 금액 표기: formatMoney(12000, 'JPY') → "¥12,000" */
  function formatMoney(amount, code) {
    var c = CURRENCY_MAP[code] || CURRENCY_MAP.KRW;
    return c.symbol + formatAmount(amount, c.decimals);
  }

  // ---------------------------------------------------------------------------
  // 환율·환산
  // ---------------------------------------------------------------------------

  function quoteUnit(code) {
    var c = CURRENCY_MAP[code];
    return c ? c.quote : 1;
  }

  function effectiveRate(code, rates) {
    if (code === 'KRW') return 1;
    var v = rates && Number(rates[code]);
    if (!Number.isFinite(v) || v <= 0) v = DEFAULT_RATES[code];
    return v;
  }

  /** 1단위당 원화: krwPerUnit('JPY', {JPY:819.32}) → 8.1932 */
  function krwPerUnit(code, rates) {
    var c = CURRENCY_MAP[code];
    if (!c) return NaN;
    if (code === 'KRW') return 1;
    // 8.1932 / 100 같은 부동소수점 꼬리 제거 (1e-8 단위)
    return Math.round((effectiveRate(code, rates) / c.quote) * 1e8) / 1e8;
  }

  /** 금액 → 원화 정수(반올림): toKrw(12000, 'JPY') → 98318 */
  function toKrw(amount, code, rates) {
    var v = Number(amount);
    if (!Number.isFinite(v)) return NaN;
    var per = krwPerUnit(code, rates);
    if (!Number.isFinite(per)) return NaN;
    return Math.round(v * per);
  }

  // ---------------------------------------------------------------------------
  // 정산
  // ---------------------------------------------------------------------------

  /**
   * 그리디 최소 송금: 채권자(받을 돈)·채무자(낼 돈) 큰 순으로 작은 쪽을 0으로 소거.
   * @param {Object|Array} net  {이름: 순액} 또는 [[이름, 순액], ...]  (양수=받을 돈, 음수=낼 돈, 원 단위 정수)
   * @returns {Array<{from:string,to:string,amount:number}>} 최대 n−1건, amount > 0
   */
  function minimalTransfers(net) {
    var entries;
    if (Array.isArray(net)) {
      entries = net.map(function (p) { return [p[0], Math.round(Number(p[1]) || 0)]; });
    } else {
      entries = Object.keys(net || {}).map(function (k) { return [k, Math.round(Number(net[k]) || 0)]; });
    }
    var creditors = [];
    var debtors = [];
    entries.forEach(function (pair, idx) {
      var name = pair[0];
      var v = pair[1];
      if (v > 0) creditors.push({ name: name, amt: v, idx: idx });
      else if (v < 0) debtors.push({ name: name, amt: -v, idx: idx });
    });
    // 금액 내림차순, 동점이면 입력(명단) 순서 — 결정적(deterministic) 결과
    creditors.sort(function (a, b) { return b.amt - a.amt || a.idx - b.idx; });
    debtors.sort(function (a, b) { return b.amt - a.amt || a.idx - b.idx; });

    var out = [];
    var i = 0;
    var j = 0;
    while (i < creditors.length && j < debtors.length) {
      var c = creditors[i];
      var d = debtors[j];
      var pay = Math.min(c.amt, d.amt);
      if (pay > 0) out.push({ from: d.name, to: c.name, amount: pay });
      c.amt -= pay;
      d.amt -= pay;
      if (c.amt === 0) i++;
      if (d.amt === 0) j++;
    }
    return out;
  }

  /**
   * 전체 정산 계산.
   * @param {{people:string[], rates:Object, expenses:Array}} state
   * @returns {{ok:boolean,totalKrw:number,expenseCount:number,byCurrency:Array,members:Array,transfers:Array,avgShareKrw:number}}
   */
  function computeSettlement(state) {
    var people = (state && Array.isArray(state.people)) ? state.people : [];
    var expenses = (state && Array.isArray(state.expenses)) ? state.expenses : [];
    var rates = (state && state.rates) || DEFAULT_RATES;
    var n = people.length;
    var paid = new Array(n).fill(0);
    var share = new Array(n).fill(0);
    var byCurMap = {};
    var byCurOrder = [];
    var totalKrw = 0;
    var count = 0;

    for (var x = 0; x < expenses.length; x++) {
      var e = expenses[x];
      if (!e || !CURRENCY_MAP[e.cur]) continue;
      var amount = Number(e.amount);
      if (!Number.isFinite(amount) || amount <= 0) continue;
      var krw = toKrw(amount, e.cur, rates);
      if (!Number.isFinite(krw) || krw <= 0) continue;

      var split = [];
      var seen = {};
      var rawSplit = Array.isArray(e.split) ? e.split : [];
      for (var s = 0; s < rawSplit.length; s++) {
        var si = rawSplit[s];
        if (Number.isInteger(si) && si >= 0 && si < n && !seen[si]) {
          seen[si] = true;
          split.push(si);
        }
      }
      if (!split.length) continue;

      var payer = (Number.isInteger(e.payer) && e.payer >= 0 && e.payer < n) ? e.payer : split[0];
      paid[payer] += krw;

      var k = split.length;
      var base = Math.floor(krw / k);
      var rem = krw - base * k;
      for (var p = 0; p < k; p++) share[split[p]] += base;
      if (rem > 0) {
        if (split.indexOf(payer) !== -1) {
          // 나머지는 결제자가 더 부담 (설계문서 반올림 규칙)
          share[payer] += rem;
        } else {
          // 결제자가 분담 대상이 아닐 때: 분담 순서대로 1원씩
          for (var r = 0; r < rem; r++) share[split[r]] += 1;
        }
      }

      totalKrw += krw;
      count++;
      if (!byCurMap[e.cur]) {
        byCurMap[e.cur] = { cur: e.cur, amount: 0, krw: 0 };
        byCurOrder.push(e.cur);
      }
      byCurMap[e.cur].amount += amount;
      byCurMap[e.cur].krw += krw;
    }

    var members = people.map(function (name, i) {
      return {
        index: i,
        name: name,
        paidKrw: paid[i],
        shareKrw: share[i],
        netKrw: paid[i] - share[i]
      };
    });

    var nameToIndex = {};
    members.forEach(function (m) { nameToIndex[m.name] = m.index; });

    var transfers = minimalTransfers(members.map(function (m) { return [m.name, m.netKrw]; }))
      .map(function (t) {
        return {
          from: nameToIndex[t.from],
          to: nameToIndex[t.to],
          fromName: t.from,
          toName: t.to,
          amount: t.amount
        };
      });

    return {
      ok: count > 0,
      totalKrw: totalKrw,
      expenseCount: count,
      byCurrency: byCurOrder.map(function (c) { return byCurMap[c]; }),
      members: members,
      transfers: transfers,
      avgShareKrw: n ? totalKrw / n : 0
    };
  }

  // ---------------------------------------------------------------------------
  // 상태 정규화·조작
  // ---------------------------------------------------------------------------

  function defaultRatesObject() {
    var r = {};
    CURRENCIES.forEach(function (c) {
      if (c.code !== 'KRW') r[c.code] = DEFAULT_RATES[c.code];
    });
    return r;
  }

  function createDefaultState() {
    return {
      v: 1,
      people: DEFAULT_PEOPLE.slice(),
      rates: defaultRatesObject(),
      expenses: []
    };
  }

  /** 예시: 나고야 3인 여행 (설계문서 #6-A 예시 — 숙소 12,000엔 / 식사 3,400엔 / 교통 5,000엔 / 카페 1,000엔) */
  function createNagoyaPreset(lang) {
    var en = lang === 'en';
    var people = en ? ['A', 'B', 'C'] : ['가', '나', '다'];
    var labels = en ? ['Hotel', 'Meals', 'Transport', 'Cafe'] : ['숙소', '식사', '교통', '카페'];
    var amounts = [12000, 3400, 5000, 1000];
    var payers = [0, 1, 2, 0];
    return {
      v: 1,
      people: people,
      rates: defaultRatesObject(),
      expenses: amounts.map(function (amt, i) {
        return {
          id: 'e' + (i + 1),
          label: labels[i],
          cur: 'JPY',
          amount: amt,
          payer: payers[i],
          split: [0, 1, 2]
        };
      })
    };
  }

  function uniqueName(base, taken) {
    var trimmed = base.slice(0, MAX_NAME);
    if (!taken[trimmed]) return trimmed;
    for (var k = 2; k < 1000; k++) {
      var suffix = String(k);
      var cand = trimmed.slice(0, Math.max(1, MAX_NAME - suffix.length)) + suffix;
      if (!taken[cand]) return cand;
    }
    return trimmed;
  }

  /** 어떤 입력이든 안전한 상태로. 형식이 아예 아니면 null */
  function normalizeState(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return null;

    // 참여자
    var rawPeople = Array.isArray(input.people) ? input.people : [];
    var people = [];
    var taken = {};
    for (var i = 0; i < rawPeople.length && people.length < MAX_PEOPLE; i++) {
      var p = rawPeople[i];
      if (typeof p !== 'string' && typeof p !== 'number') continue;
      var nm = String(p).trim().replace(/\s+/g, ' ').slice(0, MAX_NAME);
      if (!nm) continue;
      nm = uniqueName(nm, taken);
      taken[nm] = true;
      people.push(nm);
    }
    if (!people.length) return null;

    // 환율
    var rates = defaultRatesObject();
    if (input.rates && typeof input.rates === 'object') {
      CURRENCIES.forEach(function (c) {
        if (c.code === 'KRW') return;
        var v = Number(input.rates[c.code]);
        if (Number.isFinite(v) && v > 0) {
          rates[c.code] = Math.min(Math.max(roundRate(v), 0.0001), 10000000);
        }
      });
    }

    // 지출
    var rawExpenses = Array.isArray(input.expenses) ? input.expenses.slice(0, MAX_EXPENSES) : [];
    var expenses = [];
    var usedIds = {};
    var autoId = 1;
    function nextAutoId() {
      while (usedIds['e' + autoId]) autoId++;
      var id = 'e' + autoId;
      autoId++;
      return id;
    }
    for (var x = 0; x < rawExpenses.length; x++) {
      var e = rawExpenses[x];
      if (!e || typeof e !== 'object' || Array.isArray(e)) continue;
      var cur = CURRENCY_MAP[e.cur] ? e.cur : null;
      if (!cur) continue;
      var amount = roundTo(Number(e.amount), CURRENCY_MAP[cur].decimals);
      if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) continue;
      var payer = (Number.isInteger(e.payer) && e.payer >= 0 && e.payer < people.length) ? e.payer : 0;
      var split = [];
      var seen = {};
      var rawSplit = Array.isArray(e.split) ? e.split : [];
      for (var s = 0; s < rawSplit.length; s++) {
        var si = rawSplit[s];
        if (Number.isInteger(si) && si >= 0 && si < people.length && !seen[si]) {
          seen[si] = true;
          split.push(si);
        }
      }
      if (!split.length) split = people.map(function (_, idx) { return idx; });
      var label = typeof e.label === 'string' ? e.label.trim().slice(0, MAX_LABEL) : '';
      var id = (typeof e.id === 'string' && e.id && !usedIds[e.id]) ? e.id.slice(0, 32) : nextAutoId();
      usedIds[id] = true;
      expenses.push({ id: id, label: label, cur: cur, amount: amount, payer: payer, split: split });
    }

    return { v: 1, people: people, rates: rates, expenses: expenses };
  }

  /** 이름 추가 → {ok:true, state} | {ok:false, error:'empty'|'duplicate'|'limit'} */
  function addPerson(state, rawName) {
    var name = String(rawName == null ? '' : rawName).trim().replace(/\s+/g, ' ').slice(0, MAX_NAME);
    if (!name) return { ok: false, error: 'empty' };
    if (state.people.length >= MAX_PEOPLE) return { ok: false, error: 'limit' };
    if (state.people.indexOf(name) !== -1) return { ok: false, error: 'duplicate' };
    var next = {
      v: 1,
      people: state.people.concat([name]),
      rates: Object.assign({}, state.rates),
      expenses: state.expenses.map(function (e) {
        return { id: e.id, label: e.label, cur: e.cur, amount: e.amount, payer: e.payer, split: e.split.slice() };
      })
    };
    return { ok: true, state: next };
  }

  /**
   * 이름 삭제 → {ok:true, state, droppedExpenses} | {ok:false, error:'invalid'|'last'|'hasPaid', paidCount}
   * - 그 사람이 결제한 지출이 있으면 삭제를 막는다(데이터 유실 방지).
   * - 그 사람이 결제하지 않은 지출의 분담 목록에서는 빼고 인덱스를 당긴다.
   */
  function removePerson(state, index) {
    if (!Number.isInteger(index) || index < 0 || index >= state.people.length) {
      return { ok: false, error: 'invalid' };
    }
    if (state.people.length <= 1) return { ok: false, error: 'last' };
    var paidCount = state.expenses.filter(function (e) { return e.payer === index; }).length;
    if (paidCount > 0) return { ok: false, error: 'hasPaid', paidCount: paidCount };

    var people = state.people.filter(function (_, i) { return i !== index; });
    var expenses = [];
    var dropped = 0;
    state.expenses.forEach(function (e) {
      var split = [];
      e.split.forEach(function (i) {
        if (i === index) return;
        split.push(i > index ? i - 1 : i);
      });
      if (!split.length) { dropped++; return; }
      expenses.push({
        id: e.id,
        label: e.label,
        cur: e.cur,
        amount: e.amount,
        payer: e.payer > index ? e.payer - 1 : e.payer,
        split: split
      });
    });
    return { ok: true, state: { v: 1, people: people, rates: Object.assign({}, state.rates), expenses: expenses }, droppedExpenses: dropped };
  }

  // ---------------------------------------------------------------------------
  // 부분 참여 빠른 선택 (v1.1)
  // ---------------------------------------------------------------------------

  /**
   * 전체 인원 중 한 명만 빼고 나누는 분담 인덱스 배열.
   * splitExcluding(3, 1) → [0, 2] · 제외 인덱스가 범위 밖이면 전원.
   */
  function splitExcluding(peopleCount, excludeIndex) {
    var n = Number.isInteger(peopleCount) && peopleCount > 0 ? peopleCount : 0;
    var out = [];
    for (var i = 0; i < n; i++) {
      if (i !== excludeIndex) out.push(i);
    }
    return out;
  }

  /**
   * UI의 '제외할 사람' 토글 칩 1탭 동작 (불리언 분담 배열 → 새 배열, 입력 불변).
   * - 이미 '그 한 명만 빠진 상태'면 → 전원으로 되돌린다 (토글).
   * - 그 외에는 → 그 한 명만 빼고 나머지 전원으로 맞춘다.
   * - 잘못된 인덱스면 현재 상태를 복사해 그대로 돌려준다.
   */
  function toggleExcludeOne(flags, excludeIndex) {
    var cur = Array.isArray(flags) ? flags.map(function (v) { return !!v; }) : [];
    var n = cur.length;
    if (!Number.isInteger(excludeIndex) || excludeIndex < 0 || excludeIndex >= n) return cur;
    var onlyThisExcluded = !cur[excludeIndex];
    if (onlyThisExcluded) {
      for (var i = 0; i < n; i++) {
        if (i !== excludeIndex && !cur[i]) { onlyThisExcluded = false; break; }
      }
    }
    if (onlyThisExcluded) return cur.map(function () { return true; });
    return cur.map(function (_, i) { return i !== excludeIndex; });
  }

  /**
   * 지출 추가/수정. input.id 가 기존 지출과 같으면 수정, 아니면 새 id로 추가.
   * @returns {{ok:boolean, state?:Object, expense?:Object, error?:string}}
   * error: 'currency' | 'amount-empty' | 'amount-invalid' | 'amount-zero' | 'amount-large' | 'payer' | 'split-empty' | 'limit'
   */
  function upsertExpense(state, input) {
    var data = input || {};
    var cur = CURRENCY_MAP[data.cur] ? data.cur : null;
    if (!cur) return { ok: false, error: 'currency' };

    var rawAmt = data.amount;
    if (rawAmt === '' || rawAmt == null) return { ok: false, error: 'amount-empty' };
    var amt = parseAmount(rawAmt);
    if (!Number.isFinite(amt)) return { ok: false, error: 'amount-invalid' };
    if (amt <= 0) return { ok: false, error: 'amount-zero' };
    if (amt > MAX_AMOUNT) return { ok: false, error: 'amount-large' };
    amt = roundTo(amt, CURRENCY_MAP[cur].decimals);
    if (amt <= 0) return { ok: false, error: 'amount-zero' };

    var payer = data.payer;
    if (!Number.isInteger(payer) || payer < 0 || payer >= state.people.length) {
      return { ok: false, error: 'payer' };
    }
    var split = [];
    var seen = {};
    var rawSplit = Array.isArray(data.split) ? data.split : [];
    for (var i = 0; i < rawSplit.length; i++) {
      var si = rawSplit[i];
      if (Number.isInteger(si) && si >= 0 && si < state.people.length && !seen[si]) {
        seen[si] = true;
        split.push(si);
      }
    }
    if (!split.length) return { ok: false, error: 'split-empty' };
    split.sort(function (a, b) { return a - b; });

    var label = typeof data.label === 'string' ? data.label.trim().replace(/\s+/g, ' ').slice(0, MAX_LABEL) : '';
    var expenses = state.expenses.map(function (e) {
      return { id: e.id, label: e.label, cur: e.cur, amount: e.amount, payer: e.payer, split: e.split.slice() };
    });

    var editIdx = -1;
    if (typeof data.id === 'string' && data.id) {
      for (var k = 0; k < expenses.length; k++) {
        if (expenses[k].id === data.id) { editIdx = k; break; }
      }
    }
    var expense;
    if (editIdx >= 0) {
      expense = { id: data.id, label: label, cur: cur, amount: amt, payer: payer, split: split };
      expenses[editIdx] = expense;
    } else {
      if (expenses.length >= MAX_EXPENSES) return { ok: false, error: 'limit' };
      var maxNum = 0;
      expenses.forEach(function (e) {
        var m = /^e(\d+)$/.exec(e.id || '');
        if (m) maxNum = Math.max(maxNum, Number(m[1]));
      });
      expense = { id: 'e' + (maxNum + 1), label: label, cur: cur, amount: amt, payer: payer, split: split };
      expenses.push(expense);
    }
    return {
      ok: true,
      expense: expense,
      state: { v: 1, people: state.people.slice(), rates: Object.assign({}, state.rates), expenses: expenses }
    };
  }

  function deleteExpense(state, id) {
    var expenses = state.expenses.filter(function (e) { return e.id !== id; });
    if (expenses.length === state.expenses.length) return { ok: false, state: state };
    return {
      ok: true,
      state: { v: 1, people: state.people.slice(), rates: Object.assign({}, state.rates), expenses: expenses }
    };
  }

  // ---------------------------------------------------------------------------
  // URL 해시 공유 (JSON → UTF‑8 → base64url, 서버 0)
  // ---------------------------------------------------------------------------

  var B64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  function utf8Encode(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    // 아주 오래된 환경용 폴백
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length) {
        var c2 = str.charCodeAt(++i);
        var cp = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
        out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }

  function utf8Decode(bytes) {
    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    }
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(s));
  }

  function bytesToBase64Url(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i += 3) {
      var b0 = bytes[i];
      var b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
      var b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
      var triple = (b0 << 16) | (b1 << 8) | b2;
      out += B64URL.charAt((triple >> 18) & 63);
      out += B64URL.charAt((triple >> 12) & 63);
      if (i + 1 < bytes.length) out += B64URL.charAt((triple >> 6) & 63);
      if (i + 2 < bytes.length) out += B64URL.charAt(triple & 63);
    }
    return out;
  }

  function base64UrlToBytes(str) {
    if (typeof str !== 'string') return null;
    var clean = str.replace(/=+$/, '');
    if (!/^[A-Za-z0-9_-]*$/.test(clean)) return null;
    if (clean.length % 4 === 1) return null;
    var out = [];
    for (var i = 0; i < clean.length; i += 4) {
      var c0 = B64URL.indexOf(clean.charAt(i));
      var c1 = B64URL.indexOf(clean.charAt(i + 1));
      var has2 = i + 2 < clean.length;
      var has3 = i + 3 < clean.length;
      var c2 = has2 ? B64URL.indexOf(clean.charAt(i + 2)) : 0;
      var c3 = has3 ? B64URL.indexOf(clean.charAt(i + 3)) : 0;
      if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) return null;
      out.push(((c0 << 2) | (c1 >> 4)) & 255);
      if (has2) out.push((((c1 & 15) << 4) | (c2 >> 2)) & 255);
      if (has3) out.push((((c2 & 3) << 6) | c3) & 255);
    }
    return new Uint8Array(out);
  }

  /** 상태 → 짧은 wire JSON 문자열 */
  function serializeState(state) {
    var s = normalizeState(state);
    if (!s) s = createDefaultState();
    var wire = {
      v: 1,
      p: s.people,
      e: s.expenses.map(function (e) { return [e.label, e.cur, e.amount, e.payer, e.split]; })
    };
    var custom = {};
    var hasCustom = false;
    CURRENCIES.forEach(function (c) {
      if (c.code === 'KRW') return;
      var v = s.rates[c.code];
      if (Number.isFinite(v) && Math.abs(v - DEFAULT_RATES[c.code]) > 1e-9) {
        custom[c.code] = roundRate(v);
        hasCustom = true;
      }
    });
    if (hasCustom) wire.r = custom;
    return JSON.stringify(wire);
  }

  /** 상태 → base64url 문자열 */
  function encodeState(state) {
    return bytesToBase64Url(utf8Encode(serializeState(state)));
  }

  /** base64url 문자열 → 상태 (잘못된 값이면 null) */
  function decodeState(payload) {
    if (typeof payload !== 'string' || !payload || payload.length > MAX_HASH_LEN) return null;
    var bytes = base64UrlToBytes(payload);
    if (!bytes || !bytes.length) return null;
    var json;
    try {
      json = utf8Decode(bytes);
    } catch (err) {
      return null;
    }
    var wire;
    try {
      wire = JSON.parse(json);
    } catch (err) {
      return null;
    }
    if (!wire || typeof wire !== 'object' || wire.v !== 1) return null;
    if (!Array.isArray(wire.p) || !Array.isArray(wire.e)) return null;
    var raw = {
      people: wire.p,
      rates: wire.r && typeof wire.r === 'object' ? wire.r : {},
      expenses: wire.e.map(function (e) {
        if (Array.isArray(e)) {
          return { label: e[0], cur: e[1], amount: e[2], payer: e[3], split: e[4] };
        }
        return e;
      })
    };
    return normalizeState(raw);
  }

  /** 상태 → "#s=...." */
  function stateToHash(state) {
    return '#s=' + encodeState(state);
  }

  /** "#s=..." (또는 "s=...") → 상태 (읽을 수 없으면 null) */
  function hashToState(hash) {
    if (typeof hash !== 'string') return null;
    var h = hash.replace(/^#/, '').trim();
    if (!h) return null;
    var payload;
    if (h.indexOf('s=') === 0) payload = h.slice(2);
    else return null;
    if (payload.indexOf('%') !== -1) {
      try { payload = decodeURIComponent(payload); } catch (err) { return null; }
    }
    return decodeState(payload);
  }

  // ---------------------------------------------------------------------------
  // 카카오톡 공유용 텍스트 요약
  // ---------------------------------------------------------------------------

  function rateQuoteText(code, value, lang) {
    var c = CURRENCY_MAP[code];
    var en = lang === 'en';
    var q = c.quote > 1 ? c.quote + (en ? ' ' + c.code : c.unit.ko) : '1' + (en ? ' ' + c.code : c.unit.ko);
    var krw = en ? formatAmount(value, 2) + ' KRW' : formatAmount(value, 2) + '원';
    return q + ' = ' + krw;
  }

  /**
   * 카카오톡 단톡방에 붙여넣기 좋은 정산 요약 텍스트.
   */
  function buildSummaryText(state, result, lang) {
    var en = lang === 'en';
    var s = normalizeState(state) || createDefaultState();
    var r = result || computeSettlement(s);
    var lines = [];

    if (!r.ok) {
      return en
        ? '[TripSplit] No expenses to settle yet.'
        : '[트립스플릿] 아직 정산할 지출이 없어요.';
    }

    lines.push(en ? '[TripSplit] Travel expense settlement' : '[트립스플릿] 여행 경비 정산');
    var totalLine = (en ? 'Total ' : '총 ') + wonText(r.totalKrw, lang) + ' · ' + s.people.length + (en ? ' people' : '명') +
      ' · ' + (en ? 'avg ' : '1인 평균 ') + wonText(Math.round(r.avgShareKrw), lang);
    lines.push(totalLine);

    var currencyLine = r.byCurrency.map(function (b) {
      return formatMoney(b.amount, b.cur) + ' (' + rateQuoteText(b.cur, effectiveRate(b.cur, s.rates), lang) + ')';
    }).join(' / ');
    lines.push((en ? 'Spending ' : '지출 ') + currencyLine);
    lines.push('');

    lines.push(en ? '[Paid / share]' : '[낸 돈 / 부담]');
    r.members.forEach(function (m) {
      var net = m.netKrw > 0
        ? (en ? 'receives ' + wonText(m.netKrw, lang) : wonText(m.netKrw, lang) + ' 받을 돈')
        : m.netKrw < 0
          ? (en ? 'owes ' + wonText(-m.netKrw, lang) : wonText(-m.netKrw, lang) + ' 낼 돈')
          : (en ? 'settled' : '정산 완료');
      if (en) {
        lines.push('· ' + m.name + ': paid ' + wonText(m.paidKrw, lang) + ' · share ' + wonText(m.shareKrw, lang) + ' → ' + net);
      } else {
        lines.push('· ' + m.name + ': ' + wonText(m.paidKrw, lang) + ' 냄 · ' + wonText(m.shareKrw, lang) + ' 부담 → ' + net);
      }
    });
    lines.push('');

    if (r.transfers.length) {
      lines.push(en
        ? '[Transfers · ' + r.transfers.length + ']'
        : '[송금할 내역 · ' + r.transfers.length + '건]');
      r.transfers.forEach(function (t, i) {
        lines.push((i + 1) + '. ' + t.fromName + ' → ' + t.toName + ' ' + wonText(t.amount, lang));
      });
    } else {
      lines.push(en ? '[Transfers] None — all settled.' : '[송금할 내역] 없음 — 모두 정산됐어요.');
    }
    lines.push('');
    lines.push(en
      ? '※ Reference only — rounding may differ slightly.'
      : '※ 참고용 계산 · 반올림 차이로 실제와 조금 다를 수 있어요.');
    return lines.join('\n');
  }

  return {
    APP_VERSION: APP_VERSION,
    WIRE_VERSION: WIRE_VERSION,
    RATE_AS_OF: RATE_AS_OF,
    RATE_SOURCE: RATE_SOURCE,
    CURRENCIES: CURRENCIES,
    CURRENCY_MAP: CURRENCY_MAP,
    DEFAULT_RATES: DEFAULT_RATES,
    DEFAULT_PEOPLE: DEFAULT_PEOPLE,
    MAX_PEOPLE: MAX_PEOPLE,
    MAX_EXPENSES: MAX_EXPENSES,
    MAX_AMOUNT: MAX_AMOUNT,
    MAX_LABEL: MAX_LABEL,
    MAX_NAME: MAX_NAME,
    MAX_HASH_LEN: MAX_HASH_LEN,
    roundTo: roundTo,
    roundRate: roundRate,
    parseAmount: parseAmount,
    formatAmount: formatAmount,
    wonText: wonText,
    formatMoney: formatMoney,
    quoteUnit: quoteUnit,
    effectiveRate: effectiveRate,
    krwPerUnit: krwPerUnit,
    toKrw: toKrw,
    minimalTransfers: minimalTransfers,
    computeSettlement: computeSettlement,
    defaultRatesObject: defaultRatesObject,
    createDefaultState: createDefaultState,
    createNagoyaPreset: createNagoyaPreset,
    normalizeState: normalizeState,
    addPerson: addPerson,
    removePerson: removePerson,
    upsertExpense: upsertExpense,
    deleteExpense: deleteExpense,
    splitExcluding: splitExcluding,
    toggleExcludeOne: toggleExcludeOne,
    serializeState: serializeState,
    encodeState: encodeState,
    decodeState: decodeState,
    stateToHash: stateToHash,
    hashToState: hashToState,
    rateQuoteText: rateQuoteText,
    buildSummaryText: buildSummaryText
  };
});
