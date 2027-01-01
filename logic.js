(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.HokankaLogic = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const STORAGE_KEY = 'reisou_hokanka_v1';
  const MIN_YEAR = 2015;
  const MAX_YEAR = 2027;
  const VALID_RARITIES = [5, 4, 3];
  const VALID_CATEGORIES = ['permanent', 'limited'];

  function toNonNegInt(val, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) {
      return fallback;
    }
    return Math.max(0, Math.floor(num));
  }

  function getTotalCount(item) {
    if (!item) return 0;
    const ownedMlb = toNonNegInt(item.ownedMlb, 0);
    const ownedUnmlb = toNonNegInt(item.ownedUnmlb, 0);
    const archiveMlb = toNonNegInt(item.archiveMlb, 0);
    const archiveUnmlb = toNonNegInt(item.archiveUnmlb, 0);
    return (ownedMlb + archiveMlb) * 5 + ownedUnmlb + archiveUnmlb;
  }

  function isMlb(item) {
    return getTotalCount(item) >= 5;
  }

  function getDaysInMonth(year, month) {
    const y = Number(year);
    const m = Number(month);
    if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) {
      return 31;
    }
    return new Date(y, m, 0).getDate();
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function hasFullReleaseDate(item) {
    if (!item) return false;
    const y = item.releaseYear;
    const m = item.releaseMonth;
    const d = item.releaseDay;
    if (y == null || m == null || d == null || y === '' || m === '' || d === '') {
      return false;
    }
    const yn = Number(y);
    const mn = Number(m);
    const dn = Number(d);
    if (!Number.isInteger(yn) || !Number.isInteger(mn) || !Number.isInteger(dn)) {
      return false;
    }
    if (yn < MIN_YEAR || yn > MAX_YEAR || mn < 1 || mn > 12) {
      return false;
    }
    return dn >= 1 && dn <= getDaysInMonth(yn, mn);
  }

  function formatReleaseDate(item) {
    if (!hasFullReleaseDate(item)) {
      return '';
    }
    return `${Number(item.releaseYear)}/${pad2(Number(item.releaseMonth))}/${pad2(Number(item.releaseDay))}`;
  }

  function getReleaseDateSortValue(item) {
    if (!hasFullReleaseDate(item)) {
      return null;
    }
    return Number(item.releaseYear) * 10000 + Number(item.releaseMonth) * 100 + Number(item.releaseDay);
  }

  function normalizeKana(str) {
    if (typeof str !== 'string') return '';
    return str
      .trim()
      .toLowerCase()
      .replace(/[\u30A1-\u30F6]/g, function (ch) {
        return String.fromCharCode(ch.charCodeAt(0) - 0x60);
      });
  }

  function generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'ce_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  }

  function validateReleaseDateFields(releaseYear, releaseMonth, releaseDay) {
    const emptyY = releaseYear === '' || releaseYear == null;
    const emptyM = releaseMonth === '' || releaseMonth == null;
    const emptyD = releaseDay === '' || releaseDay == null;

    if (emptyY && emptyM && emptyD) {
      return { ok: true, releaseYear: null, releaseMonth: null, releaseDay: null };
    }
    if (emptyY || emptyM || emptyD) {
      return { ok: false, error: '実装日を入力する場合は、年・月・日をすべて選択してください。' };
    }

    const y = Number(releaseYear);
    const m = Number(releaseMonth);
    const d = Number(releaseDay);

    if (!Number.isInteger(y) || y < MIN_YEAR || y > MAX_YEAR) {
      return { ok: false, error: `実装年は${MIN_YEAR}年〜${MAX_YEAR}年の範囲で選択してください。` };
    }
    if (!Number.isInteger(m) || m < 1 || m > 12) {
      return { ok: false, error: '実装月は1月〜12月の範囲で選択してください。' };
    }
    const maxDay = getDaysInMonth(y, m);
    if (!Number.isInteger(d) || d < 1 || d > maxDay) {
      return { ok: false, error: `${y}年${m}月の日付は1日〜${maxDay}日の範囲で選択してください。` };
    }
    return { ok: true, releaseYear: y, releaseMonth: m, releaseDay: d };
  }

  function createItem(input) {
    const data = input || {};
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    if (!name) {
      return { ok: false, error: '礼装名を入力してください。' };
    }

    const rarity = Number(data.rarity);
    if (!VALID_RARITIES.includes(rarity)) {
      return { ok: false, error: 'レアリティ（星5・星4・星3）を選択してください。' };
    }

    const category = data.category;
    if (!VALID_CATEGORIES.includes(category)) {
      return { ok: false, error: '区分（恒常・限定）を選択してください。' };
    }

    const dateCheck = validateReleaseDateFields(data.releaseYear, data.releaseMonth, data.releaseDay);
    if (!dateCheck.ok) {
      return dateCheck;
    }

    const rawCount = data.initialCount === '' || data.initialCount == null ? 0 : Number(data.initialCount);
    if (!Number.isFinite(rawCount) || rawCount < 0) {
      return { ok: false, error: '所持枚数は0以上の整数で入力してください。' };
    }
    const initialCount = Math.floor(rawCount);

    const yomigana = typeof data.yomigana === 'string' ? data.yomigana.trim() : '';
    const memo = typeof data.memo === 'string' ? data.memo.trim() : '';

    return {
      ok: true,
      item: {
        id: data.id || generateId(),
        name: name,
        yomigana: yomigana,
        rarity: rarity,
        category: category,
        releaseYear: dateCheck.releaseYear,
        releaseMonth: dateCheck.releaseMonth,
        releaseDay: dateCheck.releaseDay,
        ownedMlb: 0,
        ownedUnmlb: initialCount,
        archiveMlb: 0,
        archiveUnmlb: 0,
        memo: memo,
        createdAt: typeof data.createdAt === 'number' ? data.createdAt : Date.now()
      }
    };
  }

  function updateMetadata(item, input) {
    const data = input || {};
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    if (!name) {
      return { ok: false, error: '礼装名を入力してください。' };
    }
    const rarity = Number(data.rarity);
    if (!VALID_RARITIES.includes(rarity)) {
      return { ok: false, error: 'レアリティ（星5・星4・星3）を選択してください。' };
    }
    const category = data.category;
    if (!VALID_CATEGORIES.includes(category)) {
      return { ok: false, error: '区分（恒常・限定）を選択してください。' };
    }
    const dateCheck = validateReleaseDateFields(data.releaseYear, data.releaseMonth, data.releaseDay);
    if (!dateCheck.ok) {
      return dateCheck;
    }
    return {
      ok: true,
      item: Object.assign({}, item, {
        name: name,
        yomigana: typeof data.yomigana === 'string' ? data.yomigana.trim() : '',
        rarity: rarity,
        category: category,
        releaseYear: dateCheck.releaseYear,
        releaseMonth: dateCheck.releaseMonth,
        releaseDay: dateCheck.releaseDay,
        memo: typeof data.memo === 'string' ? data.memo.trim() : item.memo
      })
    };
  }

  function applyCountChange(item, field, rawNextValue) {
    const nextItem = Object.assign({}, item);
    let ownedMlb = toNonNegInt(nextItem.ownedMlb, 0);
    let ownedUnmlb = toNonNegInt(nextItem.ownedUnmlb, 0);
    let archiveMlb = toNonNegInt(nextItem.archiveMlb, 0);
    let archiveUnmlb = toNonNegInt(nextItem.archiveUnmlb, 0);

    const parsed = Number(rawNextValue);
    if (!Number.isFinite(parsed)) {
      return Object.assign(nextItem, { ownedMlb, ownedUnmlb, archiveMlb, archiveUnmlb });
    }
    const target = Math.floor(parsed);

    if (field === 'total') {
      const minTotal = (ownedMlb + archiveMlb) * 5 + archiveUnmlb;
      const clampedTotal = Math.max(minTotal, target);
      const currentTotal = (ownedMlb + archiveMlb) * 5 + ownedUnmlb + archiveUnmlb;
      ownedUnmlb = ownedUnmlb + (clampedTotal - currentTotal);
    } else if (field === 'ownedUnmlb') {
      ownedUnmlb = Math.max(0, target);
    } else if (field === 'ownedMlb') {
      const delta = target - ownedMlb;
      if (delta > 0) {
        const maxInc = Math.floor(ownedUnmlb / 5);
        const actual = Math.min(delta, maxInc);
        ownedMlb += actual;
        ownedUnmlb -= 5 * actual;
      } else if (delta < 0) {
        const actual = Math.max(delta, -ownedMlb);
        ownedMlb += actual;
        ownedUnmlb -= 5 * actual;
      }
    } else if (field === 'archiveMlb') {
      const delta = target - archiveMlb;
      if (delta > 0) {
        const actual = Math.min(delta, ownedMlb);
        archiveMlb += actual;
        ownedMlb -= actual;
      } else if (delta < 0) {
        const actual = Math.max(delta, -archiveMlb);
        archiveMlb += actual;
        ownedMlb -= actual;
      }
    } else if (field === 'archiveUnmlb') {
      const delta = target - archiveUnmlb;
      if (delta > 0) {
        const actual = Math.min(delta, ownedUnmlb);
        archiveUnmlb += actual;
        ownedUnmlb -= actual;
      } else if (delta < 0) {
        const actual = Math.max(delta, -archiveUnmlb);
        archiveUnmlb += actual;
        ownedUnmlb -= actual;
      }
    }

    return Object.assign(nextItem, {
      ownedMlb: ownedMlb,
      ownedUnmlb: ownedUnmlb,
      archiveMlb: archiveMlb,
      archiveUnmlb: archiveUnmlb
    });
  }

  function stepCount(item, field, delta) {
    const step = Number(delta);
    if (!Number.isFinite(step) || step === 0) {
      return Object.assign({}, item);
    }
    const current = field === 'total' ? getTotalCount(item) : toNonNegInt(item[field], 0);
    return applyCountChange(item, field, current + step);
  }

  function getStepperStates(item) {
    const ownedMlb = toNonNegInt(item && item.ownedMlb, 0);
    const ownedUnmlb = toNonNegInt(item && item.ownedUnmlb, 0);
    const archiveMlb = toNonNegInt(item && item.archiveMlb, 0);
    const archiveUnmlb = toNonNegInt(item && item.archiveUnmlb, 0);
    return {
      total: { inc: true, dec: ownedUnmlb >= 1 },
      ownedMlb: { inc: ownedUnmlb >= 5, dec: ownedMlb >= 1 },
      ownedUnmlb: { inc: true, dec: ownedUnmlb >= 1 },
      archiveMlb: { inc: ownedMlb >= 1, dec: archiveMlb >= 1 },
      archiveUnmlb: { inc: ownedUnmlb >= 1, dec: archiveUnmlb >= 1 }
    };
  }

  function filterItems(items, rarity, categoryFilter) {
    const list = Array.isArray(items) ? items : [];
    const targetRarity = Number(rarity);
    const cat = categoryFilter || 'all';
    return list.filter(function (item) {
      if (Number(item.rarity) !== targetRarity) return false;
      if (cat !== 'all' && item.category !== cat) return false;
      return true;
    });
  }

  function sortItems(items, sortKey, sortDir) {
    const list = Array.isArray(items) ? items.slice() : [];
    const dir = sortDir === 'desc' ? -1 : 1;
    const key = sortKey || 'kana';

    function compareKana(a, b) {
      const ka = normalizeKana(a.yomigana || a.name);
      const kb = normalizeKana(b.yomigana || b.name);
      const cmp = ka.localeCompare(kb, 'ja');
      if (cmp !== 0) return cmp;
      return (a.createdAt || 0) - (b.createdAt || 0);
    }

    list.sort(function (a, b) {
      if (key === 'total') {
        const diff = getTotalCount(a) - getTotalCount(b);
        if (diff !== 0) return diff * dir;
        return compareKana(a, b);
      }
      if (key === 'releaseDate') {
        const da = getReleaseDateSortValue(a);
        const db = getReleaseDateSortValue(b);
        if (da === null && db === null) return compareKana(a, b);
        if (da === null) return 1;
        if (db === null) return -1;
        if (da !== db) return (da - db) * dir;
        return compareKana(a, b);
      }
      return compareKana(a, b) * dir;
    });

    return list;
  }

  function sanitizeImportedItem(raw) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: '不正なデータ項目が含まれています。' };
    }
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name) {
      return { ok: false, error: '名前が空の礼装データが含まれています。' };
    }
    const rarity = Number(raw.rarity);
    if (!VALID_RARITIES.includes(rarity)) {
      return { ok: false, error: `「${name}」のレアリティが不正です（3・4・5のいずれか）。` };
    }
    const category = raw.category === 'limited' ? 'limited' : 'permanent';

    let releaseYear = null;
    let releaseMonth = null;
    let releaseDay = null;
    if (hasFullReleaseDate(raw)) {
      releaseYear = Number(raw.releaseYear);
      releaseMonth = Number(raw.releaseMonth);
      releaseDay = Number(raw.releaseDay);
    }

    const ownedMlb = toNonNegInt(raw.ownedMlb, 0);
    const ownedUnmlb = toNonNegInt(raw.ownedUnmlb, 0);
    const archiveMlb = toNonNegInt(raw.archiveMlb, 0);
    const archiveUnmlb = toNonNegInt(raw.archiveUnmlb, 0);

    return {
      ok: true,
      item: {
        id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId(),
        name: name,
        yomigana: typeof raw.yomigana === 'string' ? raw.yomigana.trim() : '',
        rarity: rarity,
        category: category,
        releaseYear: releaseYear,
        releaseMonth: releaseMonth,
        releaseDay: releaseDay,
        ownedMlb: ownedMlb,
        ownedUnmlb: ownedUnmlb,
        archiveMlb: archiveMlb,
        archiveUnmlb: archiveUnmlb,
        memo: typeof raw.memo === 'string' ? raw.memo.trim() : '',
        createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now()
      }
    };
  }

  function serializeBackup(items) {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      items: Array.isArray(items) ? items : []
    };
    return JSON.stringify(payload, null, 2);
  }

  function parseAndValidateBackup(jsonString) {
    if (typeof jsonString !== 'string' || !jsonString.trim()) {
      return { ok: false, error: 'ファイルが空です。' };
    }
    let parsed;
    try {
      parsed = JSON.parse(jsonString);
    } catch (e) {
      return { ok: false, error: 'JSONファイルの形式が正しくありません。' };
    }

    let rawItems;
    if (Array.isArray(parsed)) {
      rawItems = parsed;
    } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.items)) {
      rawItems = parsed.items;
    } else {
      return { ok: false, error: 'バックアップデータの形式が正しくありません。' };
    }

    const sanitized = [];
    const seenIds = new Set();
    for (let i = 0; i < rawItems.length; i += 1) {
      const result = sanitizeImportedItem(rawItems[i]);
      if (!result.ok) {
        return { ok: false, error: `${i + 1}件目: ${result.error}` };
      }
      if (seenIds.has(result.item.id)) {
        result.item.id = generateId();
      }
      seenIds.add(result.item.id);
      sanitized.push(result.item);
    }

    return { ok: true, items: sanitized };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    MIN_YEAR: MIN_YEAR,
    MAX_YEAR: MAX_YEAR,
    VALID_RARITIES: VALID_RARITIES,
    VALID_CATEGORIES: VALID_CATEGORIES,
    getTotalCount: getTotalCount,
    isMlb: isMlb,
    getDaysInMonth: getDaysInMonth,
    hasFullReleaseDate: hasFullReleaseDate,
    formatReleaseDate: formatReleaseDate,
    normalizeKana: normalizeKana,
    validateReleaseDateFields: validateReleaseDateFields,
    createItem: createItem,
    updateMetadata: updateMetadata,
    applyCountChange: applyCountChange,
    stepCount: stepCount,
    getStepperStates: getStepperStates,
    filterItems: filterItems,
    sortItems: sortItems,
    serializeBackup: serializeBackup,
    parseAndValidateBackup: parseAndValidateBackup
  };
});
