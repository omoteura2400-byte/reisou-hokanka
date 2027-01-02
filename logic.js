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
  const MIGRATION_NO_MLB_KEY = 'reisou_hokanka_mig_nomlb_v1';
  const VALID_RARITIES = [5, 4, 3];
  const VALID_CATEGORIES = ['permanent', 'limited', 'distributed', 'bond', 'valentine', 'unavailable'];
  const NO_MLB_CATEGORIES = ['bond', 'valentine'];
  const CATEGORIES_BY_RARITY = {
    5: ['permanent', 'limited', 'distributed'],
    4: ['permanent', 'limited', 'distributed', 'bond', 'valentine', 'unavailable'],
    3: ['permanent', 'limited', 'distributed']
  };

  function getCategoriesForRarity(rarity) {
    const list = CATEGORIES_BY_RARITY[Number(rarity)] || CATEGORIES_BY_RARITY[5];
    return list.slice();
  }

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

  function isNoMlbCategory(itemOrCategory) {
    const cat = typeof itemOrCategory === 'string'
      ? itemOrCategory
      : (itemOrCategory && itemOrCategory.category);
    return NO_MLB_CATEGORIES.includes(cat);
  }

  function isMlb(item) {
    if (isNoMlbCategory(item)) {
      return false;
    }
    return getTotalCount(item) >= 5;
  }

  function getArchiveStatus(item) {
    if (!item) return 'none';
    const owned = toNonNegInt(item.ownedMlb, 0) + toNonNegInt(item.ownedUnmlb, 0);
    const archived = toNonNegInt(item.archiveMlb, 0) + toNonNegInt(item.archiveUnmlb, 0);
    if (archived === 0) return 'none';
    if (owned === 0) return 'full';
    return 'partial';
  }

  function normalizeNoMlbToSingle(item) {
    if (!item || !isNoMlbCategory(item)) {
      return item;
    }
    const wasFullArchive = getArchiveStatus(item) === 'full';
    return Object.assign({}, item, {
      ownedMlb: 0,
      archiveMlb: 0,
      ownedUnmlb: wasFullArchive ? 0 : 1,
      archiveUnmlb: wasFullArchive ? 1 : 0
    });
  }

  function migrateNoMlbItemsToSingle(items) {
    const list = Array.isArray(items) ? items : [];
    let changed = false;
    const nextItems = list.map(function (it) {
      if (!isNoMlbCategory(it)) {
        return it;
      }
      const normalized = normalizeNoMlbToSingle(it);
      if (
        normalized.ownedMlb !== toNonNegInt(it.ownedMlb, 0) ||
        normalized.archiveMlb !== toNonNegInt(it.archiveMlb, 0) ||
        normalized.ownedUnmlb !== toNonNegInt(it.ownedUnmlb, 0) ||
        normalized.archiveUnmlb !== toNonNegInt(it.archiveUnmlb, 0)
      ) {
        changed = true;
      }
      return normalized;
    });
    return { items: nextItems, changed: changed };
  }

  function validateCeNo(raw) {
    if (raw === '' || raw == null) {
      return { ok: true, ceNo: null };
    }
    const str = String(raw).trim();
    if (!str) {
      return { ok: true, ceNo: null };
    }
    if (!/^\d+$/.test(str)) {
      return { ok: false, error: '礼装No.は1以上の整数で入力してください。' };
    }
    const n = Number(str);
    if (!Number.isInteger(n) || n < 1) {
      return { ok: false, error: '礼装No.は1以上の整数で入力してください。' };
    }
    return { ok: true, ceNo: n };
  }

  function formatCeNo(item) {
    if (!item || !Number.isInteger(item.ceNo) || item.ceNo < 1) {
      return '';
    }
    return `No.${item.ceNo}`;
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
      return { ok: false, error: '区分を正しく選択してください。' };
    }
    if (!getCategoriesForRarity(rarity).includes(category)) {
      return { ok: false, error: '選択したレアリティでは使用できない区分です。' };
    }

    const ceNoCheck = validateCeNo(data.ceNo);
    if (!ceNoCheck.ok) {
      return ceNoCheck;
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
        ceNo: ceNoCheck.ceNo,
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
      return { ok: false, error: '区分を正しく選択してください。' };
    }
    if (!getCategoriesForRarity(rarity).includes(category)) {
      return { ok: false, error: '選択したレアリティでは使用できない区分です。' };
    }
    const ceNoCheck = validateCeNo(data.ceNo);
    if (!ceNoCheck.ok) {
      return ceNoCheck;
    }
    let nextItem = Object.assign({}, item, {
      name: name,
      yomigana: typeof data.yomigana === 'string' ? data.yomigana.trim() : '',
      rarity: rarity,
      category: category,
      ceNo: ceNoCheck.ceNo,
      memo: typeof data.memo === 'string' ? data.memo.trim() : item.memo
    });
    if (
      isNoMlbCategory(nextItem) &&
      (!isNoMlbCategory(item) || toNonNegInt(nextItem.ownedMlb, 0) > 0 || toNonNegInt(nextItem.archiveMlb, 0) > 0)
    ) {
      nextItem = normalizeNoMlbToSingle(nextItem);
    }
    return {
      ok: true,
      item: nextItem
    };
  }

  function applyCountChange(item, field, rawNextValue) {
    if (isNoMlbCategory(item) && (field === 'ownedMlb' || field === 'archiveMlb')) {
      return Object.assign({}, item);
    }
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
      if (key === 'ceNo') {
        const na = Number.isInteger(a.ceNo) && a.ceNo >= 1 ? a.ceNo : null;
        const nb = Number.isInteger(b.ceNo) && b.ceNo >= 1 ? b.ceNo : null;
        if (na === null && nb === null) return compareKana(a, b);
        if (na === null) return 1;
        if (nb === null) return -1;
        if (na !== nb) return (na - nb) * dir;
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
    const category = VALID_CATEGORIES.includes(raw.category) ? raw.category : 'permanent';

    const ceNoCheck = validateCeNo(raw.ceNo);
    const ceNo = ceNoCheck.ok ? ceNoCheck.ceNo : null;

    let ownedMlb = toNonNegInt(raw.ownedMlb, 0);
    let ownedUnmlb = toNonNegInt(raw.ownedUnmlb, 0);
    let archiveMlb = toNonNegInt(raw.archiveMlb, 0);
    let archiveUnmlb = toNonNegInt(raw.archiveUnmlb, 0);
    if (isNoMlbCategory(category)) {
      if (ownedMlb > 0) {
        ownedUnmlb += ownedMlb * 5;
        ownedMlb = 0;
      }
      if (archiveMlb > 0) {
        archiveUnmlb += archiveMlb * 5;
        archiveMlb = 0;
      }
    }

    return {
      ok: true,
      item: {
        id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId(),
        name: name,
        yomigana: typeof raw.yomigana === 'string' ? raw.yomigana.trim() : '',
        rarity: rarity,
        category: category,
        ceNo: ceNo,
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
    MIGRATION_NO_MLB_KEY: MIGRATION_NO_MLB_KEY,
    VALID_RARITIES: VALID_RARITIES,
    VALID_CATEGORIES: VALID_CATEGORIES,
    NO_MLB_CATEGORIES: NO_MLB_CATEGORIES,
    CATEGORIES_BY_RARITY: CATEGORIES_BY_RARITY,
    getCategoriesForRarity: getCategoriesForRarity,
    isNoMlbCategory: isNoMlbCategory,
    getTotalCount: getTotalCount,
    isMlb: isMlb,
    getArchiveStatus: getArchiveStatus,
    normalizeNoMlbToSingle: normalizeNoMlbToSingle,
    migrateNoMlbItemsToSingle: migrateNoMlbItemsToSingle,
    validateCeNo: validateCeNo,
    formatCeNo: formatCeNo,
    normalizeKana: normalizeKana,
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
