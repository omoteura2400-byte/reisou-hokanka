(function () {
  'use strict';

  const Logic = window.HokankaLogic;

  const SORT_OPTIONS = [
    { value: 'kana:asc', label: '五十音順（昇順）' },
    { value: 'kana:desc', label: '五十音順（降順）' },
    { value: 'total:desc', label: '合計枚数（降順）' },
    { value: 'total:asc', label: '合計枚数（昇順）' },
    { value: 'ceNo:asc', label: '礼装No.（昇順）' },
    { value: 'ceNo:desc', label: '礼装No.（降順）' }
  ];

  const RARITY_OPTIONS = [
    { value: '5', label: '星5' },
    { value: '4', label: '星4' },
    { value: '3', label: '星3' }
  ];

  const CATEGORY_OPTIONS = [
    { value: 'permanent', label: '恒常' },
    { value: 'limited', label: '限定' },
    { value: 'distributed', label: '配布' },
    { value: 'bond', label: '絆' },
    { value: 'valentine', label: 'バレンタイン' },
    { value: 'unavailable', label: '入手不可' }
  ];

  function getCategoryOptionsForRarity(rarity) {
    const allowed = Logic.getCategoriesForRarity(rarity);
    return CATEGORY_OPTIONS.filter(function (opt) {
      return allowed.includes(opt.value);
    });
  }

  function getCategoryLabel(category) {
    const match = CATEGORY_OPTIONS.find(function (opt) {
      return opt.value === category;
    });
    return match ? match.label : '恒常';
  }

  // ===== 状態 =====
  const state = {
    items: [],
    activeRarity: 5,
    activeCategory: 'all',
    sortKey: 'kana',
    sortDir: 'asc',
    selectedItemId: null,
    modalMode: 'create', // 'create' | 'edit'
    editingItemId: null,
    form: {
      rarity: '5',
      category: 'permanent'
    },
    confirmCallback: null
  };

  let toastTimer = null;
  const openDropdowns = new Set();

  // ===== 永続化 =====
  function loadItems() {
    try {
      const raw = localStorage.getItem(Logic.STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map(function (it) {
        return Object.assign({}, it, {
          ceNo: Number.isInteger(it.ceNo) && it.ceNo >= 1 ? it.ceNo : null
        });
      });
    } catch (e) {
      return [];
    }
  }

  function saveItems() {
    try {
      localStorage.setItem(Logic.STORAGE_KEY, JSON.stringify(state.items));
    } catch (e) {
      showToast('ブラウザへの保存に失敗しました。容量を確認してください。');
    }
  }

  function findSelectedItem() {
    return state.items.find(function (it) {
      return it.id === state.selectedItemId;
    }) || null;
  }

  function replaceItem(updated) {
    const idx = state.items.findIndex(function (it) {
      return it.id === updated.id;
    });
    if (idx >= 0) {
      state.items[idx] = updated;
      saveItems();
    }
  }

  // ===== トースト =====
  function showToast(message) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.add('hidden');
    }, 2600);
  }

  // ===== 選択タブ UI（再利用可能カスタムドロップダウン） =====
  function closeAllDropdowns(except) {
    openDropdowns.forEach(function (dd) {
      if (dd !== except) {
        dd.close();
      }
    });
  }

  function createDropdown(container, config) {
    const root = document.createElement('div');
    root.className = 'custom-dd';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'custom-dd-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const labelSpan = document.createElement('span');
    labelSpan.className = 'custom-dd-label';

    const arrowSpan = document.createElement('span');
    arrowSpan.className = 'custom-dd-arrow';
    arrowSpan.textContent = '▽';
    arrowSpan.setAttribute('aria-hidden', 'true');

    trigger.appendChild(labelSpan);
    trigger.appendChild(arrowSpan);

    const menu = document.createElement('div');
    menu.className = 'custom-dd-menu hidden';
    menu.setAttribute('role', 'listbox');

    root.appendChild(trigger);
    root.appendChild(menu);
    container.innerHTML = '';
    container.appendChild(root);

    let options = config.options || [];
    let currentValue = config.value != null ? String(config.value) : '';
    let placeholder = config.placeholder || '選択';
    let disabled = Boolean(config.disabled);

    function renderLabel() {
      const match = options.find(function (opt) {
        return opt.value === currentValue;
      });
      if (match && (match.value !== '' || !config.showPlaceholderWhenEmpty)) {
        labelSpan.textContent = match.label;
        labelSpan.classList.remove('placeholder');
      } else {
        labelSpan.textContent = placeholder;
        labelSpan.classList.add('placeholder');
      }
      trigger.disabled = disabled;
    }

    function renderMenu() {
      menu.innerHTML = '';
      options.forEach(function (opt) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'custom-dd-option';
        btn.setAttribute('role', 'option');
        btn.textContent = opt.label;
        const isSelected = opt.value === currentValue;
        btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
        if (isSelected) {
          btn.classList.add('selected');
        }
        btn.addEventListener('click', function () {
          currentValue = opt.value;
          renderLabel();
          ddApi.close();
          if (typeof config.onChange === 'function') {
            config.onChange(opt.value);
          }
        });
        menu.appendChild(btn);
      });
    }

    const ddApi = {
      root: root,
      open: function () {
        if (disabled) return;
        closeAllDropdowns(ddApi);
        renderMenu();
        menu.classList.remove('hidden');
        trigger.classList.add('open');
        trigger.setAttribute('aria-expanded', 'true');
      },
      close: function () {
        menu.classList.add('hidden');
        trigger.classList.remove('open');
        trigger.setAttribute('aria-expanded', 'false');
      },
      setValue: function (val) {
        currentValue = val != null ? String(val) : '';
        renderLabel();
      },
      setOptions: function (nextOptions) {
        options = nextOptions || [];
        renderLabel();
        if (!menu.classList.contains('hidden')) {
          renderMenu();
        }
      },
      setDisabled: function (nextDisabled) {
        disabled = Boolean(nextDisabled);
        if (disabled) {
          ddApi.close();
        }
        renderLabel();
      },
      getValue: function () {
        return currentValue;
      }
    };

    trigger.addEventListener('click', function (e) {
      e.stopPropagation();
      if (menu.classList.contains('hidden')) {
        ddApi.open();
      } else {
        ddApi.close();
      }
    });

    openDropdowns.add(ddApi);
    renderLabel();
    return ddApi;
  }

  document.addEventListener('click', function (e) {
    openDropdowns.forEach(function (dd) {
      if (!dd.root.contains(e.target)) {
        dd.close();
      }
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeAllDropdowns();
      if (!document.getElementById('confirm-modal').classList.contains('hidden')) {
        closeConfirmModal();
      } else if (!document.getElementById('register-modal').classList.contains('hidden')) {
        closeRegisterModal();
      }
    }
  });

  // ===== SVG星描画 =====
  function renderStars(container, rarity) {
    container.innerHTML = '';
    const count = Number(rarity) || 0;
    container.setAttribute('aria-label', `星${count}`);
    for (let i = 0; i < count; i += 1) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M12 2.2l2.92 6.03 6.65.95-4.82 4.68 1.15 6.62L12 17.34l-5.9 3.14 1.15-6.62-4.82-4.68 6.65-.95L12 2.2z');
      svg.appendChild(path);
      container.appendChild(svg);
    }
  }

  // ===== ホーム画面描画 =====
  function renderHome() {
    document.querySelectorAll('.rarity-tab').forEach(function (btn) {
      const isActive = Number(btn.dataset.rarity) === state.activeRarity;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    const allowedCats = Logic.getCategoriesForRarity(state.activeRarity);
    if (state.activeCategory !== 'all' && !allowedCats.includes(state.activeCategory)) {
      state.activeCategory = 'all';
    }

    document.querySelectorAll('.category-btn').forEach(function (btn) {
      const cat = btn.dataset.category;
      const visible = cat === 'all' || allowedCats.includes(cat);
      btn.classList.toggle('hidden', !visible);
      btn.classList.toggle('active', cat === state.activeCategory);
    });

    const filtered = Logic.filterItems(state.items, state.activeRarity, state.activeCategory);
    const sorted = Logic.sortItems(filtered, state.sortKey, state.sortDir);

    const tbody = document.getElementById('ce-list-body');
    const emptyState = document.getElementById('empty-state');
    tbody.innerHTML = '';

    if (sorted.length === 0) {
      emptyState.classList.remove('hidden');
      return;
    }

    emptyState.classList.add('hidden');
    sorted.forEach(function (item) {
      const tr = document.createElement('tr');

      // 礼装名
      const tdName = document.createElement('td');
      tdName.className = 'col-name';
      const nameBtn = document.createElement('button');
      nameBtn.type = 'button';
      nameBtn.className = 'ce-name-btn';

      const nameText = document.createElement('span');
      nameText.textContent = item.name;
      nameBtn.appendChild(nameText);

      if (state.activeCategory === 'all') {
        const catTag = document.createElement('span');
        catTag.className = 'row-cat-tag ' + item.category;
        catTag.textContent = getCategoryLabel(item.category);
        nameBtn.appendChild(catTag);
      }

      const archiveStatus = Logic.getArchiveStatus(item);
      if (archiveStatus !== 'none') {
        const archiveTag = document.createElement('span');
        archiveTag.className = 'row-archive-tag ' + archiveStatus;
        archiveTag.textContent = archiveStatus === 'full' ? '完全保管' : '保管';
        nameBtn.appendChild(archiveTag);
      }

      nameBtn.addEventListener('click', function () {
        openDetailView(item.id);
      });
      tdName.appendChild(nameBtn);
      tr.appendChild(tdName);

      // 凸表示
      const tdStatus = document.createElement('td');
      tdStatus.className = 'col-status';
      if (!Logic.isNoMlbCategory(item)) {
        const mlb = Logic.isMlb(item);
        const badge = document.createElement('span');
        badge.className = 'status-badge ' + (mlb ? 'mlb' : 'unmlb');
        badge.textContent = mlb ? '完凸' : '未凸';
        tdStatus.appendChild(badge);
      }
      tr.appendChild(tdStatus);

      // 合計枚数
      const tdCount = document.createElement('td');
      tdCount.className = 'col-count count-text';
      tdCount.textContent = `計${Logic.getTotalCount(item)}枚`;
      tr.appendChild(tdCount);

      // 礼装No.
      const tdCeNo = document.createElement('td');
      tdCeNo.className = 'col-ceno';
      tdCeNo.textContent = Logic.formatCeNo(item) || '—';
      tr.appendChild(tdCeNo);

      // 備考
      const tdMemo = document.createElement('td');
      tdMemo.className = 'col-memo';
      if (item.memo) {
        const memoDiv = document.createElement('div');
        memoDiv.className = 'memo-cell-text';
        memoDiv.textContent = item.memo;
        memoDiv.title = item.memo;
        tdMemo.appendChild(memoDiv);
      } else {
        const emptySpan = document.createElement('span');
        emptySpan.className = 'memo-cell-empty';
        emptySpan.textContent = '—';
        tdMemo.appendChild(emptySpan);
      }
      tr.appendChild(tdMemo);

      tbody.appendChild(tr);
    });
  }

  // ===== 礼装詳細画面 =====
  function openDetailView(itemId) {
    state.selectedItemId = itemId;
    if (!findSelectedItem()) return;
    closeAllDropdowns();
    document.getElementById('home-view').classList.remove('active');
    document.getElementById('detail-view').classList.add('active');
    renderDetail();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function backToHome() {
    closeAllDropdowns();
    state.selectedItemId = null;
    document.getElementById('detail-view').classList.remove('active');
    document.getElementById('home-view').classList.add('active');
    renderHome();
  }

  function renderDetail() {
    const item = findSelectedItem();
    if (!item) {
      backToHome();
      return;
    }

    document.getElementById('detail-name').textContent = item.name;
    renderStars(document.getElementById('detail-stars'), item.rarity);

    const mlb = Logic.isMlb(item);
    const badge = document.getElementById('detail-mlb-badge');
    badge.className = 'status-badge ' + (mlb ? 'mlb' : 'unmlb');
    badge.textContent = mlb ? '完凸' : '未凸';

    const yomiganaEl = document.getElementById('detail-yomigana');
    yomiganaEl.textContent = item.yomigana || '';
    yomiganaEl.classList.toggle('hidden', !item.yomigana);

    const catPill = document.getElementById('detail-category-pill');
    catPill.textContent = getCategoryLabel(item.category);
    catPill.className = 'meta-pill ' + item.category;

    const ceNoEl = document.getElementById('detail-ce-no');
    const ceNoStr = Logic.formatCeNo(item);
    ceNoEl.textContent = ceNoStr ? `礼装No.：${ceNoStr}` : '礼装No.：未登録';

    const memoEl = document.getElementById('detail-memo');
    if (document.activeElement !== memoEl) {
      memoEl.value = item.memo || '';
    }

    syncDetailCounts(item);
  }

  function syncDetailCounts(item) {
    const total = Logic.getTotalCount(item);
    const values = {
      total: total,
      ownedMlb: item.ownedMlb,
      ownedUnmlb: item.ownedUnmlb,
      archiveMlb: item.archiveMlb,
      archiveUnmlb: item.archiveUnmlb
    };

    Object.keys(values).forEach(function (field) {
      const input = document.getElementById(`detail-input-${field}`);
      if (input) {
        input.value = String(values[field]);
      }
    });

    const states = Logic.getStepperStates(item);
    document.querySelectorAll('#detail-view .stepper-btn').forEach(function (btn) {
      const field = btn.dataset.field;
      const isUp = btn.classList.contains('up');
      if (states[field]) {
        btn.disabled = isUp ? !states[field].inc : !states[field].dec;
      }
    });

    const noMlb = Logic.isNoMlbCategory(item);
    document.querySelectorAll('#detail-view .slot-field-mlb').forEach(function (el) {
      el.classList.toggle('hidden', noMlb);
    });
    document.querySelectorAll('#detail-view .slot-label-unmlb').forEach(function (el) {
      el.textContent = noMlb ? '枚数' : '未凸';
    });
    const hintEl = document.getElementById('detail-linkage-hint');
    if (hintEl) {
      hintEl.textContent = noMlb
        ? '※ 保管庫の増減で所持枠と1:1交換されます。'
        : '※ 完凸の増減で未凸が5枚自動で増減／保管庫の増減で所持枠と1:1交換されます。';
    }

    const badge = document.getElementById('detail-mlb-badge');
    badge.classList.toggle('hidden', noMlb);
    if (!noMlb) {
      const mlb = Logic.isMlb(item);
      badge.className = 'status-badge ' + (mlb ? 'mlb' : 'unmlb');
      badge.textContent = mlb ? '完凸' : '未凸';
    }
  }

  // ===== 登録／編集モーダル =====
  let sortDropdown;
  let regRarityDropdown;
  let regCategoryDropdown;

  function clearFormError() {
    const err = document.getElementById('reg-error');
    err.textContent = '';
    err.classList.add('hidden');
  }

  function showFormError(msg) {
    const err = document.getElementById('reg-error');
    err.textContent = msg;
    err.classList.remove('hidden');
  }

  function syncCategoryDropdownForRarity(rarity) {
    const allowed = Logic.getCategoriesForRarity(rarity);
    regCategoryDropdown.setOptions(getCategoryOptionsForRarity(rarity));
    if (!allowed.includes(state.form.category)) {
      state.form.category = 'permanent';
    }
    regCategoryDropdown.setValue(state.form.category);
  }

  function openRegisterModal() {
    closeAllDropdowns();
    state.modalMode = 'create';
    state.editingItemId = null;

    document.getElementById('register-modal-title').textContent = '礼装登録';
    document.getElementById('reg-submit-btn').textContent = '登録';
    document.getElementById('reg-count-group').classList.remove('hidden');

    document.getElementById('reg-name').value = '';
    document.getElementById('reg-yomigana').value = '';
    document.getElementById('reg-ce-no').value = '';
    document.getElementById('reg-count').value = '1';
    document.getElementById('reg-memo').value = '';

    state.form.rarity = String(state.activeRarity);
    state.form.category = state.activeCategory !== 'all' ? state.activeCategory : 'permanent';

    regRarityDropdown.setValue(state.form.rarity);
    syncCategoryDropdownForRarity(Number(state.form.rarity));
    clearFormError();

    document.getElementById('register-modal').classList.remove('hidden');
    document.getElementById('reg-name').focus();
  }

  function openEditMetaModal(item) {
    closeAllDropdowns();
    state.modalMode = 'edit';
    state.editingItemId = item.id;

    document.getElementById('register-modal-title').textContent = '基本情報を編集';
    document.getElementById('reg-submit-btn').textContent = '保存';
    document.getElementById('reg-count-group').classList.add('hidden');

    document.getElementById('reg-name').value = item.name;
    document.getElementById('reg-yomigana').value = item.yomigana || '';
    document.getElementById('reg-ce-no').value = item.ceNo != null ? String(item.ceNo) : '';
    document.getElementById('reg-memo').value = item.memo || '';

    state.form.rarity = String(item.rarity);
    state.form.category = item.category;

    regRarityDropdown.setValue(state.form.rarity);
    syncCategoryDropdownForRarity(Number(state.form.rarity));
    clearFormError();

    document.getElementById('register-modal').classList.remove('hidden');
    document.getElementById('reg-name').focus();
  }

  function closeRegisterModal() {
    closeAllDropdowns();
    document.getElementById('register-modal').classList.add('hidden');
  }

  function handleRegisterSubmit(e) {
    e.preventDefault();
    clearFormError();

    const payload = {
      name: document.getElementById('reg-name').value,
      yomigana: document.getElementById('reg-yomigana').value,
      rarity: Number(state.form.rarity),
      category: state.form.category,
      ceNo: document.getElementById('reg-ce-no').value.trim(),
      memo: document.getElementById('reg-memo').value
    };

    if (state.modalMode === 'edit') {
      const target = state.items.find(function (it) {
        return it.id === state.editingItemId;
      });
      if (!target) {
        closeRegisterModal();
        return;
      }
      const res = Logic.updateMetadata(target, payload);
      if (!res.ok) {
        showFormError(res.error);
        return;
      }
      replaceItem(res.item);
      state.activeRarity = res.item.rarity;
      closeRegisterModal();
      renderDetail();
      showToast('基本情報を更新しました。');
      return;
    }

    const rawCountStr = document.getElementById('reg-count').value.trim();
    const parsedCount = rawCountStr === '' ? 0 : parseInt(rawCountStr, 10);
    if (!Number.isFinite(parsedCount) || parsedCount < 0) {
      showFormError('所持枚数は0以上の整数で入力してください。');
      return;
    }
    payload.initialCount = parsedCount;

    const res = Logic.createItem(payload);
    if (!res.ok) {
      showFormError(res.error);
      return;
    }

    state.items.push(res.item);
    saveItems();

    state.activeRarity = res.item.rarity;
    if (state.activeCategory !== 'all' && state.activeCategory !== res.item.category) {
      state.activeCategory = 'all';
    }

    closeRegisterModal();
    renderHome();
    showToast(`「${res.item.name}」を登録しました。`);
  }

  // ===== 確認モーダル =====
  function openConfirmModal(title, message, okLabel, onConfirm) {
    document.getElementById('confirm-modal-title').textContent = title;
    document.getElementById('confirm-modal-message').textContent = message;
    document.getElementById('confirm-ok-btn').textContent = okLabel || 'OK';
    state.confirmCallback = onConfirm;
    document.getElementById('confirm-modal').classList.remove('hidden');
  }

  function closeConfirmModal() {
    state.confirmCallback = null;
    document.getElementById('confirm-modal').classList.add('hidden');
  }

  // ===== バックアップ =====
  function exportBackup() {
    const json = Logic.serializeBackup(state.items);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reisou-hokanka-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('バックアップを書き出しました。');
  }

  function handleImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      const res = Logic.parseAndValidateBackup(String(reader.result || ''));
      if (!res.ok) {
        showToast(res.error);
        return;
      }

      const applyImport = function () {
        state.items = res.items;
        saveItems();
        renderHome();
        showToast(`${res.items.length}件のデータを読み込みました。`);
      };

      if (state.items.length > 0) {
        openConfirmModal(
          'バックアップ読み込み',
          `現在のデータ（${state.items.length}件）を、ファイルの${res.items.length}件で上書きしますか？`,
          '上書きする',
          applyImport
        );
      } else {
        applyImport();
      }
    };
    reader.onerror = function () {
      showToast('ファイルの読み込みに失敗しました。');
    };
    reader.readAsText(file, 'utf-8');
  }

  // ===== 数値入力ユーティリティ =====
  function sanitizeDigits(str) {
    return String(str).replace(/[^\d]/g, '');
  }

  // ===== 初期化 =====
  function init() {
    state.items = loadItems();

    // 初回のみ：絆・バレンタインの既存登録枚数を一律1枚へ変換
    try {
      if (localStorage.getItem(Logic.MIGRATION_NO_MLB_KEY) !== 'done') {
        const mig = Logic.migrateNoMlbItemsToSingle(state.items);
        state.items = mig.items;
        if (mig.changed) {
          saveItems();
        }
        localStorage.setItem(Logic.MIGRATION_NO_MLB_KEY, 'done');
      }
    } catch (e) {
      // localStorage無効時は無視
    }

    // ホーム画面の並び順ドロップダウン
    sortDropdown = createDropdown(document.getElementById('sort-dropdown-root'), {
      options: SORT_OPTIONS,
      value: `${state.sortKey}:${state.sortDir}`,
      placeholder: '並び順',
      onChange: function (val) {
        const parts = val.split(':');
        state.sortKey = parts[0];
        state.sortDir = parts[1];
        renderHome();
      }
    });

    // 登録モーダル内の選択タブ
    regRarityDropdown = createDropdown(document.getElementById('reg-rarity-dropdown'), {
      options: RARITY_OPTIONS,
      value: state.form.rarity,
      placeholder: 'レアリティ',
      onChange: function (val) {
        state.form.rarity = val;
        syncCategoryDropdownForRarity(Number(val));
      }
    });

    regCategoryDropdown = createDropdown(document.getElementById('reg-category-dropdown'), {
      options: getCategoryOptionsForRarity(Number(state.form.rarity)),
      value: state.form.category,
      placeholder: '区分',
      onChange: function (val) {
        state.form.category = val;
      }
    });

    // 登録モーダル内 礼装No.入力（数字のみ許可）
    const regCeNoInput = document.getElementById('reg-ce-no');
    regCeNoInput.addEventListener('input', function () {
      const cleaned = sanitizeDigits(regCeNoInput.value);
      if (regCeNoInput.value !== cleaned) {
        regCeNoInput.value = cleaned;
      }
    });

    // レアリティタブ
    document.querySelectorAll('.rarity-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.activeRarity = Number(btn.dataset.rarity);
        renderHome();
      });
    });

    // 区分フィルター
    document.querySelectorAll('.category-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.activeCategory = btn.dataset.category;
        renderHome();
      });
    });

    // 登録モーダル開閉・送信
    document.getElementById('open-register-btn').addEventListener('click', openRegisterModal);
    document.getElementById('close-register-modal-btn').addEventListener('click', closeRegisterModal);
    document.getElementById('register-modal').addEventListener('click', function (e) {
      if (e.target.id === 'register-modal') {
        closeRegisterModal();
      }
    });
    document.getElementById('register-form').addEventListener('submit', handleRegisterSubmit);

    // 登録モーダル内 所持枚数ステッパー
    const regCountInput = document.getElementById('reg-count');
    regCountInput.addEventListener('input', function () {
      const cleaned = sanitizeDigits(regCountInput.value);
      if (regCountInput.value !== cleaned) {
        regCountInput.value = cleaned;
      }
    });
    regCountInput.addEventListener('blur', function () {
      const val = parseInt(regCountInput.value, 10);
      regCountInput.value = String(Number.isFinite(val) && val >= 0 ? val : 0);
    });
    document.getElementById('reg-count-up').addEventListener('click', function () {
      const current = parseInt(regCountInput.value, 10);
      regCountInput.value = String((Number.isFinite(current) && current >= 0 ? current : 0) + 1);
    });
    document.getElementById('reg-count-down').addEventListener('click', function () {
      const current = parseInt(regCountInput.value, 10);
      const next = Math.max(0, (Number.isFinite(current) ? current : 0) - 1);
      regCountInput.value = String(next);
    });

    // 詳細画面ナビゲーション・編集・削除
    document.getElementById('back-to-home-btn').addEventListener('click', backToHome);
    document.getElementById('edit-meta-btn').addEventListener('click', function () {
      const item = findSelectedItem();
      if (item) openEditMetaModal(item);
    });
    document.getElementById('delete-item-btn').addEventListener('click', function () {
      const item = findSelectedItem();
      if (!item) return;
      openConfirmModal(
        '礼装の削除',
        `「${item.name}」を削除しますか？\nこの操作は取り消せません。`,
        '削除する',
        function () {
          state.items = state.items.filter(function (it) {
            return it.id !== item.id;
          });
          saveItems();
          backToHome();
          showToast(`「${item.name}」を削除しました。`);
        }
      );
    });

    // 詳細画面 備考自動保存
    document.getElementById('detail-memo').addEventListener('input', function (e) {
      const item = findSelectedItem();
      if (!item) return;
      const updated = Object.assign({}, item, { memo: e.target.value });
      replaceItem(updated);
    });

    // 詳細画面 枚数ステッパー（ボタン）
    document.querySelectorAll('#detail-view .stepper-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const item = findSelectedItem();
        if (!item) return;
        const field = btn.dataset.field;
        const delta = Number(btn.dataset.delta);
        const updated = Logic.stepCount(item, field, delta);
        replaceItem(updated);
        syncDetailCounts(updated);
      });
    });

    // 詳細画面 枚数ステッパー（直接入力）
    ['total', 'ownedMlb', 'ownedUnmlb', 'archiveMlb', 'archiveUnmlb'].forEach(function (field) {
      const input = document.getElementById(`detail-input-${field}`);
      if (!input) return;

      input.addEventListener('input', function () {
        const cleaned = sanitizeDigits(input.value);
        if (input.value !== cleaned) {
          input.value = cleaned;
        }
      });

      const commitInput = function () {
        const item = findSelectedItem();
        if (!item) return;
        const raw = input.value.trim();
        if (raw === '') {
          syncDetailCounts(item);
          return;
        }
        const parsed = parseInt(raw, 10);
        if (!Number.isFinite(parsed)) {
          syncDetailCounts(item);
          return;
        }
        const updated = Logic.applyCountChange(item, field, parsed);
        replaceItem(updated);
        syncDetailCounts(updated);
      };

      input.addEventListener('change', commitInput);
      input.addEventListener('blur', commitInput);
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          input.blur();
        }
      });
    });

    // 確認モーダル
    document.getElementById('confirm-cancel-btn').addEventListener('click', closeConfirmModal);
    document.getElementById('confirm-modal').addEventListener('click', function (e) {
      if (e.target.id === 'confirm-modal') {
        closeConfirmModal();
      }
    });
    document.getElementById('confirm-ok-btn').addEventListener('click', function () {
      const cb = state.confirmCallback;
      closeConfirmModal();
      if (typeof cb === 'function') cb();
    });

    // バックアップ
    document.getElementById('export-btn').addEventListener('click', exportBackup);
    const importInput = document.getElementById('import-file-input');
    document.getElementById('import-btn').addEventListener('click', function () {
      importInput.value = '';
      importInput.click();
    });
    importInput.addEventListener('change', function () {
      if (importInput.files && importInput.files[0]) {
        handleImportFile(importInput.files[0]);
      }
    });

    // 初期描画
    renderHome();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
