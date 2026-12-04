import { ICON_PATHS, UI_ICONS, renderCategorySvg } from './icons.js';
import {
  MEMBER_COLORS,
  DEFAULT_META,
  DEFAULT_MEMBERS,
  DEFAULT_CATEGORIES,
  DEFAULT_ITEMS
} from './data.js';
import {
  STORAGE_KEY,
  CATEGORIES_KEY,
  MEMBERS_KEY,
  META_KEY,
  COLLAPSE_KEY,
  HIDE_DONE_KEY,
  loadJSON,
  saveState,
  saveCollapsed,
  migrateItems,
  ensureValidCategories,
  ensureValidOwners
} from './storage.js';
import {
  escapeHtml,
  isItemDone,
  matchesFilter,
  sortCompletedToBottom,
  updateItemRowInPlace,
  renderMeta,
  renderCategoryDropdowns,
  renderProgress,
  renderFilters,
  renderCategories,
  renderAll
} from './render.js';

const initialMembers = loadJSON(MEMBERS_KEY, DEFAULT_MEMBERS);
const initialCategories = loadJSON(CATEGORIES_KEY, DEFAULT_CATEGORIES);
const initialItems = migrateItems(loadJSON(STORAGE_KEY, DEFAULT_ITEMS), initialMembers);

ensureValidCategories(initialCategories, initialItems);
ensureValidOwners(initialMembers, initialItems);

const state = {
  meta: loadJSON(META_KEY, DEFAULT_META),
  categories: initialCategories,
  members: initialMembers,
  items: initialItems,
  collapsedCategories: loadJSON(COLLAPSE_KEY, {}),
  activeFilter: 'all',
  activeCategoryFilter: 'all',
  activeMemberId: null,
  hideCompleted: Boolean(loadJSON(HIDE_DONE_KEY, false)),
  searchQuery: ''
};

sortCompletedToBottom(state);

let selectedOwnerTypeInModal = 'shared';
let selectedOwnerIdInModal = '';
let selectedMemberColor = 'pine';
let selectedIconInCatModal = 'backpack';

// Null-safe event listener helper (#R3)
function on(id, ev, fn) {
  const el = document.getElementById(id);
  if (el) el.addEventListener(ev, fn);
}

// Register Service Worker for offline support (#03)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Toast with optional action & error state (#15, #17)
let toastActionCallback = null;
function showToast(msg, { isError = false, actionLabel = '', onAction = null, duration = 2400 } = {}) {
  const el = document.getElementById('toast');
  const msgEl = document.getElementById('toastMsg');
  const actionBtn = document.getElementById('toastAction');

  msgEl.textContent = msg;
  el.setAttribute('role', isError ? 'alert' : 'status');
  el.classList.toggle('error', isError);

  if (actionLabel && typeof onAction === 'function') {
    toastActionCallback = onAction;
    actionBtn.textContent = actionLabel;
    actionBtn.style.display = 'inline-block';
  } else {
    toastActionCallback = null;
    actionBtn.style.display = 'none';
  }

  el.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    el.classList.remove('show');
    toastActionCallback = null;
  }, actionLabel ? Math.max(duration, 8000) : duration);
}

on('toastAction', 'click', () => {
  if (typeof toastActionCallback === 'function') {
    const fn = toastActionCallback;
    toastActionCallback = null;
    document.getElementById('toast').classList.remove('show');
    fn();
  }
});

function saveAndNotify({ checkItem = null, checkMemberId = null } = {}) {
  const res = saveState(state);
  if (!res.ok) {
    showToast('儲存失敗（瀏覽器空間受限），請立即匯出備份！', { isError: true, duration: 5000 });
    return false;
  }
  const noteEl = document.getElementById('settingsStorageNote');
  if (noteEl) {
    const t = new Date().toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit' });
    noteEl.textContent = currentRoomId
      ? `雲端同步中 (${currentRoomId}) · 已儲存 (${t})`
      : `資料僅儲存於此裝置 · 已儲存 (${t})`;
  }
  if (currentRoomId && !needsJoinConfirm) {
    if (checkItem) {
      void runCloudSync(fb => fb.pushItemCheck(currentRoomId, checkItem, checkMemberId));
    } else {
      void syncRoomToCloud();
    }
  }
  return true;
}

// Firebase Room Sync (lazy-loaded so offline startup never blocks on cross-origin modules)
const ROOM_JOINED_KEY = 'camping_checklist_joined_room_v1';
const MIN_ROOM_ID_LENGTH = 10;

function generateRandomRoomId() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(8);
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let code = '';
  for (let i = 0; i < bytes.length; i++) {
    code += alphabet[bytes[i] % alphabet.length];
    if (i === 3) code += '-';
  }
  return `camp-${code}`;
}
let firebaseModulePromise = null;

function getRoomIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get('room') || '').trim();
  if (!raw) return null;
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  return clean || null;
}

function setRoomIdInUrl(roomId) {
  const url = new URL(window.location.href);
  if (roomId) {
    url.searchParams.set('room', roomId);
  } else {
    url.searchParams.delete('room');
  }
  window.history.replaceState({}, '', url.toString());
}

async function loadFirebase() {
  if (!firebaseModulePromise) {
    firebaseModulePromise = import('./firebase.js').catch(err => {
      firebaseModulePromise = null;
      throw err;
    });
  }
  return firebaseModulePromise;
}

let currentRoomId = getRoomIdFromUrl();
let unsubscribeRoom = null;
let roomConnectSeq = 0;
let needsJoinConfirm = false;
let joinConfirmInFlight = false;

function updateSyncBadge(status) {
  const badge = document.getElementById('syncBadge');
  const headerBtn = document.getElementById('btnSyncHeader');
  if (headerBtn) {
    headerBtn.classList.toggle('is-online', Boolean(currentRoomId) && status !== 'offline' && status !== 'error');
    headerBtn.classList.toggle('is-offline', Boolean(currentRoomId) && (status === 'offline' || status === 'error'));
  }
  if (!badge) return;
  if (!currentRoomId) {
    badge.style.display = 'none';
    return;
  }
  badge.style.display = 'inline-flex';
  badge.classList.remove('local');
  badge.classList.toggle('offline', status === 'offline' || status === 'error');
  if (status === 'connecting') {
    badge.textContent = `連線中 · ${currentRoomId}`;
  } else if (status === 'error') {
    badge.textContent = `同步失敗 · ${currentRoomId}`;
  } else if (status === 'offline') {
    badge.textContent = `離線快取中 · ${currentRoomId}`;
  } else {
    badge.textContent = `即時同步中 · ${currentRoomId}`;
  }
}

async function runCloudSync(taskFn) {
  if (!currentRoomId || needsJoinConfirm) return true;
  try {
    const fb = await loadFirebase();
    const ok = await taskFn(fb);
    if (!ok) throw new Error('cloud sync returned false');
    updateSyncBadge('connected');
    return true;
  } catch (e) {
    updateSyncBadge('error');
    const noteEl = document.getElementById('settingsStorageNote');
    if (noteEl && currentRoomId) {
      noteEl.textContent = `雲端同步失敗 (${currentRoomId}) · 僅已儲存於本機`;
    }
    showToast('雲端同步失敗，改動暫存於本機', {
      isError: true,
      duration: 5000,
      actionLabel: '重試',
      onAction: () => { void runCloudSync(taskFn); }
    });
    return false;
  }
}

function syncRoomToCloud() {
  return runCloudSync(fb => fb.pushRoomState(currentRoomId, state));
}

function applyRemoteRoomData(data) {
  if (data.meta) state.meta = data.meta;
  if (Array.isArray(data.categories)) state.categories = data.categories;
  if (Array.isArray(data.members) && data.members.length > 0) state.members = data.members;
  if (Array.isArray(data.items)) {
    state.items = migrateItems(data.items, state.members);
    ensureValidCategories(state.categories, state.items);
    ensureValidOwners(state.members, state.items);
  }
  if (data.checks && typeof data.checks === 'object') {
    state.items.forEach(item => {
      const entry = data.checks[item.id];
      if (entry === undefined) return;
      if (item.ownerType === 'all' && entry && typeof entry === 'object') {
        if (!item.checks || typeof item.checks !== 'object') item.checks = {};
        Object.keys(entry).forEach(mId => {
          item.checks[mId] = Boolean(entry[mId]);
        });
      } else if (typeof entry === 'boolean') {
        item.checked = entry;
      }
    });
  }
  if (state.activeMemberId && !state.members.some(m => m.id === state.activeMemberId)) {
    state.activeMemberId = null;
  }
  saveState(state);
  renderAll(state);
}

async function connectToRoom(roomId, { requireConfirmIfNonEmpty = false, allowCreateIfMissing = false } = {}) {
  const seq = ++roomConnectSeq;
  if (unsubscribeRoom) {
    unsubscribeRoom();
    unsubscribeRoom = null;
  }
  currentRoomId = roomId || null;
  needsJoinConfirm = Boolean(currentRoomId && requireConfirmIfNonEmpty);
  joinConfirmInFlight = false;
  setRoomIdInUrl(currentRoomId);
  if (!currentRoomId) {
    localStorage.removeItem(ROOM_JOINED_KEY);
    updateSyncBadge('offline');
    return;
  }
  updateSyncBadge('connecting');

  let fb;
  try {
    fb = await loadFirebase();
  } catch (e) {
    if (seq === roomConnectSeq) updateSyncBadge('offline');
    return;
  }
  if (seq !== roomConnectSeq || currentRoomId !== roomId) return;

  let hasReceivedSnapshot = false;
  const wasAlreadyJoined = localStorage.getItem(ROOM_JOINED_KEY) === currentRoomId;

  unsubscribeRoom = fb.subscribeRoom(currentRoomId, {
    onStatus: status => {
      if (seq === roomConnectSeq) updateSyncBadge(status);
    },
    onMissingRoom: async () => {
      if (seq !== roomConnectSeq || joinConfirmInFlight) return;
      if (hasReceivedSnapshot || wasAlreadyJoined) {
        void connectToRoom(null);
        showToast('此同步房間已被刪除，已切換為本機模式保留副本', { duration: 4500 });
        return;
      }
      if (!allowCreateIfMissing) {
        joinConfirmInFlight = true;
        const createOk = await showConfirmDialog({
          title: '找不到同步房間',
          message: `雲端找不到房間「${roomId}」（可能代碼有誤或已被刪除）。\n\n是否要以此代碼建立全新同步房間？`,
          confirmLabel: '建立新房間',
          isDanger: false
        });
        joinConfirmInFlight = false;
        if (seq !== roomConnectSeq) return;
        if (!createOk) {
          await connectToRoom(null);
          showToast('已取消連線，保留本機清單');
          return;
        }
      }
      hasReceivedSnapshot = true;
      needsJoinConfirm = false;
      localStorage.setItem(ROOM_JOINED_KEY, currentRoomId);
      void syncRoomToCloud();
    },
    onRemoteUpdate: async data => {
      hasReceivedSnapshot = true;
      if (seq !== roomConnectSeq || joinConfirmInFlight) return;
      if (needsJoinConfirm) {
        const remoteCount = Array.isArray(data.items) ? data.items.length : 0;
        if (remoteCount > 0 || state.items.length > 0) {
          joinConfirmInFlight = true;
          const msg = remoteCount > 0
            ? `房間「${roomId}」已有 ${remoteCount} 項裝備，加入後會取代你目前的本機清單。\n\n確認加入前會先自動下載一份本機備份檔。`
            : `房間「${roomId}」目前是空的（0 項裝備），而你本機有 ${state.items.length} 項裝備。\n\n加入並套用空房間前會先自動下載一份本機備份檔。`;
          const ok = await showConfirmDialog({
            title: '加入同步房間',
            message: msg,
            confirmLabel: '備份並加入',
            isDanger: false
          });
          joinConfirmInFlight = false;
          if (seq !== roomConnectSeq) return;
          if (!ok) {
            await connectToRoom(null);
            showToast('已取消加入房間，保留本機清單');
            return;
          }
          downloadBackupJson('camping-backup-before-join');
          needsJoinConfirm = false;
          localStorage.setItem(ROOM_JOINED_KEY, roomId);
          applyRemoteRoomData(data);
          showToast(`已備份本機清單並同步房間：${roomId}`);
          return;
        }
        needsJoinConfirm = false;
        localStorage.setItem(ROOM_JOINED_KEY, roomId);
      }
      applyRemoteRoomData(data);
    }
  });
}

// Accessible Modal Stack + inert + Focus Trap (#07)
const modalStack = [];

function getFocusableElements(container) {
  return Array.from(
    container.querySelectorAll('button:not([disabled]):not([style*="display: none"]):not([style*="display:none"]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
  ).filter(el => el.offsetParent !== null);
}

function openModalEl(modalId, focusSelector = null) {
  const el = document.getElementById(modalId);
  if (!el) return;
  if (modalStack.length > 0) {
    const prevTop = document.getElementById(modalStack[modalStack.length - 1].id);
    if (prevTop && prevTop !== el) prevTop.setAttribute('inert', '');
  }
  if (!modalStack.some(entry => entry.id === modalId)) {
    modalStack.push({ id: modalId, opener: document.activeElement });
  }
  document.body.classList.add('modal-open');
  el.removeAttribute('inert');
  el.classList.add('open');
  setTimeout(() => {
    const target = focusSelector ? el.querySelector(focusSelector) : getFocusableElements(el)[0];
    if (target) target.focus();
  }, 40);
}

function closeModalEl(modalId) {
  const el = document.getElementById(modalId);
  if (!el || !el.classList.contains('open')) return;
  el.classList.remove('open');
  el.setAttribute('inert', '');

  const idx = modalStack.findIndex(entry => entry.id === modalId);
  let opener = null;
  if (idx !== -1) {
    opener = modalStack[idx].opener;
    modalStack.splice(idx, 1);
  }
  if (modalStack.length === 0) {
    document.body.classList.remove('modal-open');
  }
  if (modalStack.length > 0) {
    const topEl = document.getElementById(modalStack[modalStack.length - 1].id);
    if (topEl) {
      topEl.removeAttribute('inert');
      if (opener && topEl.contains(opener) && typeof opener.focus === 'function') {
        opener.focus();
      } else {
        const first = getFocusableElements(topEl)[0];
        if (first) first.focus();
      }
    }
  } else if (opener && typeof opener.focus === 'function' && document.contains(opener)) {
    opener.focus();
  }
}

document.addEventListener('keydown', e => {
  if (e.key === 'Tab' && modalStack.length > 0) {
    const topId = modalStack[modalStack.length - 1].id;
    const topEl = document.getElementById(topId);
    const focusables = topEl ? getFocusableElements(topEl) : [];
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
    return;
  }

  if (e.key === 'Escape') {
    if (modalStack.length > 0) {
      const topId = modalStack[modalStack.length - 1].id;
      if (topId === 'confirmModal' && typeof confirmResolver === 'function') {
        resolveConfirm(false);
        return;
      }
      closeModalEl(topId);
      return;
    }
    closeSettingsMenu();
    closeAllCatMenus();
  }
});

function closeAllCatMenus() {
  document.querySelectorAll('.cat-more-menu.open').forEach(m => m.classList.remove('open'));
  document.querySelectorAll('[data-action="more-cat"], #btnToolbarMore').forEach(b => b.setAttribute('aria-expanded', 'false'));
}

// Custom Confirm / Alert Sheet (#13)
let confirmResolver = null;
function resolveConfirm(result) {
  closeModalEl('confirmModal');
  if (typeof confirmResolver === 'function') {
    const fn = confirmResolver;
    confirmResolver = null;
    fn(result);
  }
}

function showConfirmDialog({ title = '確認操作', message = '', confirmLabel = '確定', isDanger = false, showCancel = true } = {}) {
  return new Promise(resolve => {
    confirmResolver = resolve;
    document.getElementById('confirmModalTitle').textContent = title;
    document.getElementById('confirmModalMsg').textContent = message;
    const okBtn = document.getElementById('btnConfirmOk');
    const cancelBtn = document.getElementById('btnConfirmCancel');
    okBtn.textContent = confirmLabel;
    okBtn.style.background = isDanger ? 'var(--danger-fill)' : 'var(--pine-deep)';
    cancelBtn.style.display = showCancel ? 'inline-flex' : 'none';
    openModalEl('confirmModal', showCancel ? '#btnConfirmCancel' : '#btnConfirmOk');
  });
}

on('btnConfirmOk', 'click', () => resolveConfirm(true));
on('btnConfirmCancel', 'click', () => resolveConfirm(false));
on('confirmModal', 'click', e => {
  if (e.target.id === 'confirmModal') resolveConfirm(false);
});

// Item Modal
function renderOwnerGrid() {
  const grid = document.getElementById('ownerGrid');
  const btns = [
    ...state.members.map(m => ({
      type: 'member',
      id: m.id,
      label: `${m.name} 負責`
    })),
    { type: 'all', id: '', label: '每人必帶 (All)' },
    { type: 'shared', id: '', label: '待填' }
  ];
  grid.innerHTML = btns.map(b => {
    const isSel = selectedOwnerTypeInModal === b.type && (b.type !== 'member' || selectedOwnerIdInModal === b.id);
    return `<button type="button" class="owner-option ${isSel ? 'selected' : ''}" data-owner-type="${b.type}" data-owner-id="${escapeHtml(b.id)}">${escapeHtml(b.label)}</button>`;
  }).join('');
}

function openItemModal(item = null, presetCategoryId = null) {
  if (state.categories.length === 0) {
    showToast('請先建立至少一個分類');
    openCategoryModal(null);
    return;
  }
  renderCategoryDropdowns(state);
  document.getElementById('itemModalTitle').textContent = item ? '編輯裝備' : '新增裝備';
  document.getElementById('editItemId').value = item ? item.id : '';
  document.getElementById('inputName').value = item ? item.name : '';
  document.getElementById('inputCategory').value = item
    ? item.category
    : (presetCategoryId || (state.activeCategoryFilter !== 'all' ? state.activeCategoryFilter : state.categories[0].id));
  document.getElementById('inputQty').value = item && item.qty ? item.qty : 1;
  document.getElementById('inputNote').value = item ? (item.note || '') : '';
  document.getElementById('inputBuyDay').checked = item ? Boolean(item.buyDay) : false;

  if (item) {
    selectedOwnerTypeInModal = item.ownerType;
    selectedOwnerIdInModal = item.ownerId || '';
  } else if (state.activeMemberId && state.members.some(m => m.id === state.activeMemberId)) {
    selectedOwnerTypeInModal = 'member';
    selectedOwnerIdInModal = state.activeMemberId;
  } else {
    selectedOwnerTypeInModal = 'shared';
    selectedOwnerIdInModal = '';
  }
  renderOwnerGrid();

  document.getElementById('btnSaveAndNext').style.display = item ? 'none' : 'inline-flex';
  document.getElementById('btnDeleteInModal').style.display = item ? 'inline-flex' : 'none';

  openModalEl('itemModal', '#inputName');
}

function resetAllFilters() {
  state.activeFilter = 'all';
  state.activeCategoryFilter = 'all';
  state.activeMemberId = null;
  state.hideCompleted = false;
  localStorage.setItem(HIDE_DONE_KEY, 'false');
  syncHideDoneButton();
  state.searchQuery = '';
  const searchInput = document.getElementById('searchInput');
  searchInput.value = '';
  document.getElementById('searchClear').classList.remove('visible');
  renderAll(state);
}

function syncHideDoneButton() {
  const btn = document.getElementById('btnToggleHideDone');
  if (!btn) return;
  btn.classList.toggle('active-toggle', state.hideCompleted);
  btn.setAttribute('aria-pressed', String(state.hideCompleted));
}

function saveItemFromModal(keepOpen = false) {
  const id = document.getElementById('editItemId').value;
  const name = document.getElementById('inputName').value.trim();
  if (!name) {
    document.getElementById('inputName').reportValidity();
    return;
  }
  const category = document.getElementById('inputCategory').value;
  const qtyRaw = parseInt(document.getElementById('inputQty').value, 10);
  const qty = Number.isFinite(qtyRaw) && qtyRaw >= 1 ? qtyRaw : 1;
  const note = document.getElementById('inputNote').value.trim();
  const buyDay = document.getElementById('inputBuyDay').checked;

  let targetItem = null;

  if (id) {
    const item = state.items.find(i => i.id === id);
    if (item) {
      item.name = name;
      item.category = category;
      item.qty = qty;
      item.note = note;
      item.ownerType = selectedOwnerTypeInModal;
      item.ownerId = selectedOwnerTypeInModal === 'member' ? selectedOwnerIdInModal : '';
      item.buyDay = buyDay;
      if (!item.checks) item.checks = {};
      targetItem = item;
    }
  } else {
    targetItem = {
      id: 'i_' + Date.now(),
      category,
      name,
      qty,
      note,
      ownerType: selectedOwnerTypeInModal,
      ownerId: selectedOwnerTypeInModal === 'member' ? selectedOwnerIdInModal : '',
      buyDay,
      checked: false,
      checks: {}
    };
    const firstDoneIdx = state.items.findIndex(i => i.category === category && isItemDone(i, state.members));
    if (firstDoneIdx !== -1) {
      state.items.splice(firstDoneIdx, 0, targetItem);
    } else {
      state.items.push(targetItem);
    }
    state.collapsedCategories[category] = false;
    saveCollapsed(state.collapsedCategories);
  }

  const savedOk = saveAndNotify();
  renderAll(state);

  if (savedOk && targetItem && !matchesFilter(targetItem, state)) {
    showToast(`已${id ? '更新' : '新增'}「${targetItem.name}」，但被目前篩選隱藏`, {
      actionLabel: '顯示',
      onAction: () => {
        resetAllFilters();
        state.collapsedCategories[category] = false;
        saveCollapsed(state.collapsedCategories);
        renderAll(state);
      }
    });
  } else if (savedOk) {
    showToast(id ? '已更新裝備' : '已新增裝備');
  }

  if (keepOpen && !id) {
    document.getElementById('inputName').value = '';
    document.getElementById('inputQty').value = '1';
    document.getElementById('inputNote').value = '';
    document.getElementById('inputBuyDay').checked = false;
    document.getElementById('inputName').focus();
  } else {
    closeModalEl('itemModal');
    if (targetItem) {
      const editBtn = document.querySelector(`.item-row[data-id="${CSS.escape(targetItem.id)}"] [data-action="edit"]`);
      if (editBtn) {
        editBtn.focus();
      } else {
        const catBtn = document.querySelector(`#cat-${CSS.escape(category)} [data-action="accordion"]`);
        if (catBtn) catBtn.focus();
      }
    }
  }
}

// Category Modal
function renderIconPicker() {
  document.getElementById('iconPickerGrid').innerHTML = Object.keys(ICON_PATHS).map(key => `
    <button type="button" class="icon-pick-btn ${selectedIconInCatModal === key ? 'selected' : ''}" data-icon="${key}" aria-label="${key}">
      ${renderCategorySvg(key, 18)}
    </button>
  `).join('');
}

function openCategoryModal(cat = null) {
  document.getElementById('catModalTitle').textContent = cat ? '編輯分類' : '新增分類';
  document.getElementById('editCatId').value = cat ? cat.id : '';
  document.getElementById('inputCatName').value = cat ? cat.name : '';
  selectedIconInCatModal = cat ? cat.icon : 'backpack';
  renderIconPicker();
  openModalEl('categoryModal', '#inputCatName');
}

// Title Modal
function openTitleModal() {
  document.getElementById('inputTitle').value = state.meta.title || '';
  document.getElementById('inputSubtitle').value = state.meta.subtitle || '';
  openModalEl('titleModal', '#inputTitle');
}

// Members Modal
function renderMemberColorPicker() {
  document.getElementById('memberColorPicker').innerHTML = MEMBER_COLORS.map(c => `
    <button type="button" class="color-dot-btn ${selectedMemberColor === c ? 'selected' : ''}" data-color="${c}" style="background:var(--m-${c}-dot);" aria-label="${c}">
      ${selectedMemberColor === c ? `<span style="color:#fff;">${UI_ICONS.check}</span>` : ''}
    </button>
  `).join('');
}

function renderMembersList() {
  document.getElementById('membersList').innerHTML = state.members.map(m => `
    <div class="member-list-item">
      <span class="member-badge-preview" style="background:var(--m-${m.color}-bg);color:var(--m-${m.color}-text);border-color:var(--m-${m.color}-border);">
        ${escapeHtml(m.name)}
      </span>
      <div style="display:flex; gap:4px;">
        <button type="button" class="row-action-btn" data-member-action="edit" data-id="${escapeHtml(m.id)}" aria-label="編輯成員">${UI_ICONS.edit}</button>
        <button type="button" class="row-action-btn delete" data-member-action="delete" data-id="${escapeHtml(m.id)}" aria-label="刪除成員">${UI_ICONS.trash}</button>
      </div>
    </div>
  `).join('');
}

function resetMemberForm() {
  document.getElementById('editMemberId').value = '';
  document.getElementById('inputMemberName').value = '';
  document.getElementById('memberFormLabel').textContent = '新增成員';
  document.getElementById('btnSaveMember').textContent = '新增成員';
  document.getElementById('btnCancelMemberEdit').style.display = 'none';
  selectedMemberColor = MEMBER_COLORS[state.members.length % MEMBER_COLORS.length];
  renderMemberColorPicker();
}

function openMembersModal() {
  renderMembersList();
  resetMemberForm();
  openModalEl('membersModal', '#inputMemberName');
}

// Settings Menu
function closeSettingsMenu() {
  const menu = document.getElementById('settingsMenu');
  const btn = document.getElementById('btnSettingsMenu');
  menu.classList.remove('open');
  btn.setAttribute('aria-expanded', 'false');
}

// Filter-aware WhatsApp Summary Copy (#05)
function formatPendingSummary() {
  const { items, categories, members, meta } = state;
  const visiblePending = items.filter(i => matchesFilter(i, state) && !isItemDone(i, members));

  if (visiblePending.length === 0) {
    return `${meta.title || 'Camping Checklist'}\n目前篩選範圍內全部裝備已齊備！`;
  }

  const lines = [`${meta.title || 'Camping Checklist'}（未完成清單：${visiblePending.length} 項）`];
  if (meta.subtitle) lines.push(meta.subtitle);

  const buyDayPending = visiblePending.filter(i => i.buyDay);
  if (buyDayPending.length > 0) {
    lines.push('', '【當日買】');
    buyDayPending.forEach(i => {
      const qtyStr = i.qty && i.qty > 1 ? ` ×${i.qty}` : '';
      const noteStr = i.note ? ` (${i.note})` : '';
      lines.push(`- ${i.name}${qtyStr}${noteStr}`);
    });
  }

  categories.forEach(cat => {
    const catPending = visiblePending.filter(i => i.category === cat.id);
    if (catPending.length === 0) return;
    lines.push('', `【${cat.name}】`);
    catPending.forEach(i => {
      const qtyStr = i.qty && i.qty > 1 ? ` ×${i.qty}` : '';
      const noteStr = i.note ? ` (${i.note})` : '';
      const buyTag = i.buyDay ? ' [當日買]' : '';
      let ownerTag = '';
      if (i.ownerType === 'all') {
        const missing = members.filter(m => !(i.checks && i.checks[m.id])).map(m => m.name);
        ownerTag = ` [欠: ${missing.join(', ')}]`;
      } else if (i.ownerType === 'member') {
        const m = members.find(x => x.id === i.ownerId);
        if (m) ownerTag = ` [${m.name}]`;
      } else {
        ownerTag = ' [待填]';
      }
      lines.push(`- ${i.name}${qtyStr}${noteStr}${ownerTag}${buyTag}`);
    });
  });

  return lines.join('\n');
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {}
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (e) {}
  document.body.removeChild(ta);
  return ok;
}

function downloadBackupJson(prefix = 'camping-checklist') {
  const payload = {
    meta: state.meta,
    categories: state.categories,
    members: state.members,
    items: state.items
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${prefix}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// Event Listeners
on('btnEditTitleIcon', 'click', openTitleModal);
on('btnEditTitleMenu', 'click', openTitleModal);
on('btnCloseTitleModal', 'click', () => closeModalEl('titleModal'));
on('btnCancelTitleModal', 'click', () => closeModalEl('titleModal'));
on('titleModal', 'click', e => {
  if (e.target.id === 'titleModal') closeModalEl('titleModal');
});

on('titleForm', 'submit', e => {
  e.preventDefault();
  const title = document.getElementById('inputTitle').value.trim();
  if (!title) return;
  state.meta.title = title;
  state.meta.subtitle = document.getElementById('inputSubtitle').value.trim();
  if (saveAndNotify()) showToast('已更新標題');
  closeModalEl('titleModal');
  renderMeta(state.meta);
});

function updateFilterRowMask() {
  const el = document.getElementById('filterRow');
  if (!el) return;
  const atEnd = el.scrollWidth <= el.clientWidth + 2 || (el.scrollLeft + el.clientWidth >= el.scrollWidth - 2);
  el.classList.toggle('is-at-end', atEnd);
}

function setFilter(filterKey, { toggle = false } = {}) {
  state.activeFilter = (toggle && state.activeFilter === filterKey) ? 'all' : filterKey;
  if (state.activeFilter === 'shared') {
    state.activeMemberId = null;
  }
  renderAll(state);
  updateFilterRowMask();
}

on('categoryFilter', 'change', e => {
  state.activeCategoryFilter = e.target.value;
  renderAll(state);
  updateFilterRowMask();
});

on('desktopToc', 'click', e => {
  const btn = e.target.closest('[data-action="toc-filter"]');
  if (!btn) return;
  state.activeCategoryFilter = btn.dataset.cat;
  const sel = document.getElementById('categoryFilter');
  if (sel) sel.value = state.activeCategoryFilter;
  renderAll(state);
  updateFilterRowMask();
});

on('filterRow', 'click', e => {
  const chip = e.target.closest('.filter-chip');
  if (!chip) return;
  setFilter(chip.dataset.filter);
});

on('filterRow', 'scroll', updateFilterRowMask);
window.addEventListener('resize', updateFilterRowMask);

const searchInput = document.getElementById('searchInput');
const searchClear = document.getElementById('searchClear');
searchInput.addEventListener('input', e => {
  state.searchQuery = e.target.value.trim();
  searchClear.classList.toggle('visible', state.searchQuery.length > 0);
  renderFilters(state);
  renderCategories(state);
});

searchClear.addEventListener('click', () => {
  searchInput.value = '';
  state.searchQuery = '';
  searchClear.classList.remove('visible');
  renderFilters(state);
  renderCategories(state);
});

function handleSortDone() {
  sortCompletedToBottom(state);
  saveAndNotify();
  renderCategories(state);
  showToast('已完成項目已整理到底部');
}

on('btnSortDone', 'click', handleSortDone);
on('btnSortDoneMobile', 'click', () => {
  closeAllCatMenus();
  handleSortDone();
});

on('btnToolbarMore', 'click', e => {
  e.stopPropagation();
  const menu = document.getElementById('toolbarMoreMenu');
  const isOpen = menu.classList.contains('open');
  closeAllCatMenus();
  closeSettingsMenu();
  if (!isOpen) {
    menu.classList.add('open');
    e.currentTarget.setAttribute('aria-expanded', 'true');
  }
});

on('btnAddCategoryInline', 'click', () => openCategoryModal(null));

on('btnToggleHideDone', 'click', () => {
  state.hideCompleted = !state.hideCompleted;
  try {
    localStorage.setItem(HIDE_DONE_KEY, JSON.stringify(state.hideCompleted));
  } catch (e) {}
  syncHideDoneButton();
  renderFilters(state);
  renderCategories(state);
});

on('memberViewBanner', 'click', e => {
  if (e.target.closest('[data-action="clear-member-view"]')) {
    state.activeMemberId = null;
    renderAll(state);
  }
});

on('camperStats', 'click', e => {
  const inlineManage = e.target.closest('#btnManageMembersInline');
  if (inlineManage) {
    openMembersModal();
    return;
  }
  const memberBtn = e.target.closest('[data-action="toggle-member-view"]');
  if (memberBtn) {
    const mId = memberBtn.dataset.memberId;
    state.activeMemberId = state.activeMemberId === mId ? null : mId;
    if (state.activeMemberId && state.activeFilter === 'shared') {
      state.activeFilter = 'all';
    }
    renderAll(state);
    return;
  }
  const statBtn = e.target.closest('[data-action="toggle-stat-filter"]');
  if (statBtn) {
    setFilter(statBtn.dataset.filter, { toggle: true });
  }
});

on('btnToggleAll', 'click', () => {
  const anyExpanded = state.categories.some(c => !state.collapsedCategories[c.id]);
  state.categories.forEach(c => { state.collapsedCategories[c.id] = anyExpanded; });
  saveCollapsed(state.collapsedCategories);
  renderCategories(state);
});

on('btnAddCategory', 'click', () => openCategoryModal(null));
on('btnCloseCatModal', 'click', () => closeModalEl('categoryModal'));
on('btnCancelCatModal', 'click', () => closeModalEl('categoryModal'));
on('categoryModal', 'click', e => {
  if (e.target.id === 'categoryModal') closeModalEl('categoryModal');
});

on('iconPickerGrid', 'click', e => {
  const btn = e.target.closest('.icon-pick-btn');
  if (!btn) return;
  selectedIconInCatModal = btn.dataset.icon;
  renderIconPicker();
});

on('categoryForm', 'submit', e => {
  e.preventDefault();
  const catId = document.getElementById('editCatId').value;
  const name = document.getElementById('inputCatName').value.trim();
  if (!name) return;

  if (catId) {
    const cat = state.categories.find(c => c.id === catId);
    if (cat) {
      cat.name = name;
      cat.icon = selectedIconInCatModal;
    }
    if (saveAndNotify()) showToast('已更新分類');
  } else {
    const newId = 'cat_' + Date.now();
    state.categories.push({ id: newId, name, icon: selectedIconInCatModal });
    state.collapsedCategories[newId] = false;
    saveCollapsed(state.collapsedCategories);
    if (saveAndNotify()) showToast('已新增分類');
  }

  closeModalEl('categoryModal');
  renderAll(state);
});

on('categoriesList', 'click', async e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;

  if (action === 'empty-add-cat') {
    openCategoryModal(null);
    return;
  }
  if (action === 'empty-add-item') {
    openItemModal(null);
    return;
  }
  if (action === 'clear-filters') {
    resetAllFilters();
    return;
  }

  if (action === 'more-cat') {
    e.stopPropagation();
    const wrap = btn.closest('.cat-more-wrap');
    const menu = wrap && wrap.querySelector('.cat-more-menu');
    const wasOpen = menu && menu.classList.contains('open');
    closeAllCatMenus();
    if (menu && !wasOpen) {
      menu.classList.add('open');
      btn.setAttribute('aria-expanded', 'true');
    }
    return;
  }

  if (action === 'accordion') {
    const catId = btn.dataset.cat;
    state.collapsedCategories[catId] = !state.collapsedCategories[catId];
    saveCollapsed(state.collapsedCategories);
    renderCategories(state);
    return;
  }

  if (action === 'add-in-cat') {
    openItemModal(null, btn.dataset.cat);
    return;
  }

  if (action === 'edit-cat') {
    closeAllCatMenus();
    const cat = state.categories.find(c => c.id === btn.dataset.cat);
    if (cat) openCategoryModal(cat);
    return;
  }

  if (action === 'delete-cat') {
    closeAllCatMenus();
    const catIdx = state.categories.findIndex(c => c.id === btn.dataset.cat);
    const cat = state.categories[catIdx];
    if (!cat) return;
    const count = state.items.filter(i => i.category === cat.id).length;
    const msg = count > 0
      ? `確定要刪除「${cat.name}」分類及其下全部 ${count} 項裝備嗎？此操作無法復原。`
      : `確定要刪除「${cat.name}」分類嗎？`;
    if (await showConfirmDialog({ title: '刪除分類', message: msg, confirmLabel: '刪除分類', isDanger: true })) {
      state.categories = state.categories.filter(c => c.id !== cat.id);
      state.items = state.items.filter(i => i.category !== cat.id);
      if (state.activeCategoryFilter === cat.id) state.activeCategoryFilter = 'all';
      if (saveAndNotify()) showToast('已刪除分類');
      renderAll(state);
      const nextCat = state.categories[catIdx] || state.categories[catIdx - 1];
      const nextFocusEl = nextCat
        ? document.querySelector(`#cat-${CSS.escape(nextCat.id)} .category-toggle-area`)
        : document.querySelector('[data-action="empty-add-cat"]');
      if (nextFocusEl) nextFocusEl.focus();
    }
    return;
  }

  const id = btn.dataset.id;
  const item = state.items.find(i => i.id === id);
  if (!item) return;

  if (action === 'toggle') {
    item.checked = !item.checked;
    saveAndNotify({ checkItem: item });
    updateItemRowInPlace(item, state);
    renderProgress(state);
    renderFilters(state);
    if ((state.hideCompleted || state.activeFilter === 'pending') && isItemDone(item, state.members)) {
      const row = document.querySelector(`.item-row[data-id="${CSS.escape(item.id)}"]`);
      if (row) {
        row.classList.add('fading-out');
        setTimeout(() => renderCategories(state), 260);
      }
    }
  } else if (action === 'toggle-member') {
    const mId = btn.dataset.memberId;
    if (!item.checks || typeof item.checks !== 'object') item.checks = {};
    item.checks[mId] = !item.checks[mId];
    saveAndNotify({ checkItem: item, checkMemberId: mId });
    updateItemRowInPlace(item, state, mId);
    renderProgress(state);
    renderFilters(state);
    if ((state.hideCompleted || state.activeFilter === 'pending') && isItemDone(item, state.members)) {
      const row = document.querySelector(`.item-row[data-id="${CSS.escape(item.id)}"]`);
      if (row) {
        row.classList.add('fading-out');
        setTimeout(() => renderCategories(state), 260);
      }
    }
  } else if (action === 'edit') {
    openItemModal(item);
  }
});

on('ownerGrid', 'click', e => {
  const btn = e.target.closest('.owner-option');
  if (!btn) return;
  selectedOwnerTypeInModal = btn.dataset.ownerType;
  selectedOwnerIdInModal = btn.dataset.ownerId || '';
  renderOwnerGrid();
});

on('btnAdd', 'click', () => openItemModal(null));
on('btnCloseItemModal', 'click', () => closeModalEl('itemModal'));
on('btnCancelItemModal', 'click', () => closeModalEl('itemModal'));
on('itemModal', 'click', e => {
  if (e.target.id === 'itemModal') closeModalEl('itemModal');
});

on('itemForm', 'submit', e => {
  e.preventDefault();
  saveItemFromModal(false);
});

on('btnSaveAndNext', 'click', () => {
  saveItemFromModal(true);
});

on('btnDeleteInModal', 'click', async () => {
  const id = document.getElementById('editItemId').value;
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  if (await showConfirmDialog({ title: '刪除裝備', message: `確定要刪除「${item.name}」嗎？`, confirmLabel: '刪除', isDanger: true })) {
    const catId = item.category;
    const catItemsBefore = state.items.filter(i => i.category === catId);
    const idxInCat = catItemsBefore.findIndex(i => i.id === id);
    state.items = state.items.filter(i => i.id !== id);
    if (saveAndNotify()) showToast('已刪除裝備');
    closeModalEl('itemModal');
    renderAll(state);

    const catItemsAfter = state.items.filter(i => i.category === catId);
    const nextItem = catItemsAfter[idxInCat] || catItemsAfter[idxInCat - 1];
    const nextFocusEl = nextItem
      ? document.querySelector(`.item-row[data-id="${CSS.escape(nextItem.id)}"] [data-action="edit"]`)
      : document.querySelector(`#cat-${CSS.escape(catId)} .category-toggle-area`);
    if (nextFocusEl) nextFocusEl.focus();
  }
});

on('btnManageMembers', 'click', openMembersModal);
on('btnCloseMembersModal', 'click', () => closeModalEl('membersModal'));
on('btnCancelMemberEdit', 'click', resetMemberForm);
on('membersModal', 'click', e => {
  if (e.target.id === 'membersModal') closeModalEl('membersModal');
});

on('memberColorPicker', 'click', e => {
  const btn = e.target.closest('.color-dot-btn');
  if (!btn) return;
  selectedMemberColor = btn.dataset.color;
  renderMemberColorPicker();
});

on('membersList', 'click', async e => {
  const btn = e.target.closest('[data-member-action]');
  if (!btn) return;
  const mId = btn.dataset.id;
  const m = state.members.find(x => x.id === mId);
  if (!m) return;

  if (btn.dataset.memberAction === 'edit') {
    document.getElementById('editMemberId').value = m.id;
    document.getElementById('inputMemberName').value = m.name;
    document.getElementById('memberFormLabel').textContent = `編輯「${m.name}」`;
    document.getElementById('btnSaveMember').textContent = '儲存變更';
    document.getElementById('btnCancelMemberEdit').style.display = 'inline-flex';
    selectedMemberColor = m.color || 'pine';
    renderMemberColorPicker();
  } else if (btn.dataset.memberAction === 'delete') {
    if (state.members.length <= 1) {
      showToast('至少需要保留 1 位成員');
      return;
    }
    const assignedCount = state.items.filter(i => i.ownerType === 'member' && i.ownerId === m.id).length;
    if (assignedCount > 0) {
      const box = document.getElementById('memberTransferBox');
      document.getElementById('deleteMemberId').value = m.id;
      document.getElementById('deleteMemberMsg').textContent = `「${m.name}」目前單獨負責 ${assignedCount} 項裝備，請選擇刪除後的處理方式：`;
      const others = state.members.filter(x => x.id !== m.id);
      document.getElementById('transferTargetSelect').innerHTML = [
        `<option value="shared">全部轉為「待填」</option>`,
        ...others.map(o => `<option value="${escapeHtml(o.id)}">轉移給：${escapeHtml(o.name)}</option>`)
      ].join('');
      box.style.display = 'block';
      return;
    }
    if (await showConfirmDialog({ title: '刪除成員', message: `確定要刪除成員「${m.name}」嗎？`, confirmLabel: '刪除成員', isDanger: true })) {
      state.members = state.members.filter(x => x.id !== m.id);
      if (state.activeMemberId === m.id) state.activeMemberId = null;
      if (saveAndNotify()) showToast('已刪除成員');
      renderMembersList();
      resetMemberForm();
      renderAll(state);
    }
  }
});

on('btnCancelTransfer', 'click', () => {
  document.getElementById('memberTransferBox').style.display = 'none';
});

on('btnConfirmTransfer', 'click', () => {
  const mId = document.getElementById('deleteMemberId').value;
  const target = document.getElementById('transferTargetSelect').value;
  if (!mId) return;

  state.members = state.members.filter(x => x.id !== mId);
  state.items.forEach(i => {
    if (i.ownerType === 'member' && i.ownerId === mId) {
      if (target === 'shared') {
        i.ownerType = 'shared';
        i.ownerId = '';
      } else {
        i.ownerType = 'member';
        i.ownerId = target;
      }
    }
  });
  if (state.activeMemberId === mId) state.activeMemberId = null;
  document.getElementById('memberTransferBox').style.display = 'none';
  if (saveAndNotify()) showToast('已刪除成員並完成裝備轉移');
  renderMembersList();
  resetMemberForm();
  renderAll(state);
});

on('memberForm', 'submit', e => {
  e.preventDefault();
  const mId = document.getElementById('editMemberId').value;
  const name = document.getElementById('inputMemberName').value.trim();
  if (!name) return;

  if (mId) {
    const m = state.members.find(x => x.id === mId);
    if (m) {
      m.name = name;
      m.color = selectedMemberColor;
    }
    if (saveAndNotify()) showToast('已更新成員');
  } else {
    state.members.push({
      id: 'm_' + Date.now(),
      name,
      color: selectedMemberColor
    });
    if (saveAndNotify()) showToast('已新增成員');
  }
  renderMembersList();
  resetMemberForm();
  renderAll(state);
});

on('btnSettingsMenu', 'click', e => {
  e.stopPropagation();
  const menu = document.getElementById('settingsMenu');
  const isOpen = menu.classList.contains('open');
  closeAllCatMenus();
  if (isOpen) {
    closeSettingsMenu();
  } else {
    menu.classList.add('open');
    e.currentTarget.setAttribute('aria-expanded', 'true');
  }
});

on('settingsMenu', 'click', () => {
  closeSettingsMenu();
});

on('btnClearChecks', 'click', async () => {
  if (await showConfirmDialog({ title: '清空勾選狀態', message: '確定要清空所有勾選狀態嗎？\n（你的自訂分類、成員及裝備均會保留）', confirmLabel: '清空勾選', isDanger: false })) {
    state.items.forEach(i => {
      i.checked = false;
      i.checks = {};
    });
    if (saveAndNotify()) showToast('已清空所有勾選狀態');
    renderAll(state);
  }
});

// Copy Preview Modal (#05)
on('btnCopySummary', 'click', () => {
  document.getElementById('copyPreviewText').value = formatPendingSummary();
  openModalEl('copyPreviewModal', '#btnConfirmCopy');
});
on('btnCloseCopyModal', 'click', () => closeModalEl('copyPreviewModal'));
on('btnCancelCopyModal', 'click', () => closeModalEl('copyPreviewModal'));
on('copyPreviewModal', 'click', e => {
  if (e.target.id === 'copyPreviewModal') closeModalEl('copyPreviewModal');
});
on('btnConfirmCopy', 'click', async () => {
  const text = document.getElementById('copyPreviewText').value;
  const ok = await copyTextToClipboard(text);
  closeModalEl('copyPreviewModal');
  showToast(ok ? '已複製清單到剪貼簿' : '複製失敗，請手動全選複製', { isError: !ok });
});

on('btnExport', 'click', () => {
  downloadBackupJson('camping-checklist');
  showToast('已匯出 JSON 備份');
});

on('btnImport', 'click', () => {
  document.getElementById('importFile').click();
});

// Safe Import with confirm + auto-backup + orphan check (#04)
on('importFile', 'change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      let nextMeta = state.meta;
      let nextCats = state.categories;
      let nextMembers = state.members;
      let rawItems = null;

      if (Array.isArray(parsed)) {
        rawItems = parsed;
      } else if (parsed && Array.isArray(parsed.items)) {
        if (parsed.meta) nextMeta = parsed.meta;
        if (Array.isArray(parsed.categories)) nextCats = parsed.categories;
        if (Array.isArray(parsed.members) && parsed.members.length > 0) nextMembers = parsed.members;
        rawItems = parsed.items;
      } else {
        throw new Error('Invalid');
      }

      const catCount = nextCats.length;
      const itemCount = rawItems.length;
      const ok = await showConfirmDialog({
        title: '匯入備份確認',
        message: `即將匯入 ${catCount} 個分類、${itemCount} 項裝備，並覆蓋目前清單。\n確認後會先自動為你下載一份目前資料的備份。`,
        confirmLabel: '確認匯入',
        isDanger: false
      });
      if (!ok) return;

      downloadBackupJson('camping-checklist-auto-backup');

      state.meta = nextMeta;
      state.categories = nextCats;
      state.members = nextMembers;
      state.items = migrateItems(rawItems, state.members);
      const orphanCatCount = ensureValidCategories(state.categories, state.items);
      const orphanOwnerCount = ensureValidOwners(state.members, state.items);
      if (state.activeMemberId && !state.members.some(m => m.id === state.activeMemberId)) {
        state.activeMemberId = null;
      }

      saveAndNotify();
      renderAll(state);
      const notes = [];
      if (orphanCatCount > 0) notes.push(`${orphanCatCount} 項歸入「未分類」`);
      if (orphanOwnerCount > 0) notes.push(`${orphanOwnerCount} 項轉為「待填」`);
      showToast(notes.length > 0 ? `已匯入（${notes.join('、')}）` : '已成功匯入清單');
    } catch {
      await showConfirmDialog({
        title: '匯入失敗',
        message: '無法讀取此檔案，請選擇有效的 JSON 備份檔案。',
        confirmLabel: '知道了',
        showCancel: false
      });
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

on('btnReset', 'click', async () => {
  const ok = await showConfirmDialog({
    title: '重設為預設清單',
    message: '確定要重設嗎？將會還原預設標題、分類、成員並清空所有自訂裝備與勾選狀態。\n確認後會先自動為你下載一份目前資料的備份。',
    confirmLabel: '重設清單',
    isDanger: true
  });
  if (ok) {
    downloadBackupJson('camping-checklist-auto-backup');
    state.meta = structuredClone(DEFAULT_META);
    state.categories = structuredClone(DEFAULT_CATEGORIES);
    state.members = structuredClone(DEFAULT_MEMBERS);
    state.items = migrateItems(structuredClone(DEFAULT_ITEMS), state.members);
    state.collapsedCategories = {};
    state.activeFilter = 'all';
    state.activeCategoryFilter = 'all';
    state.activeMemberId = null;
    state.hideCompleted = false;
    try { localStorage.setItem(HIDE_DONE_KEY, 'false'); } catch (e) {}
    syncHideDoneButton();
    if (saveAndNotify()) showToast('已重設為預設清單');
    saveCollapsed(state.collapsedCategories);
    renderAll(state);
  }
});

document.addEventListener('click', e => {
  if (!e.target.closest('.cat-more-wrap')) {
    closeAllCatMenus();
  }
  if (!e.target.closest('.settings-wrap')) {
    closeSettingsMenu();
  }
});

// Sticky Mini Progress Bar via IntersectionObserver (#12)
const progressCardEl = document.querySelector('.progress-card');
const miniProgressEl = document.getElementById('miniProgress');
if ('IntersectionObserver' in window && progressCardEl && miniProgressEl) {
  const observer = new IntersectionObserver(entries => {
    const isVisible = entries[0].isIntersecting;
    miniProgressEl.classList.toggle('visible', !isVisible);
    miniProgressEl.setAttribute('aria-hidden', String(isVisible));
  }, { threshold: 0 });
  observer.observe(progressCardEl);
}

// Room Sync Modal
function openRoomModal() {
  document.getElementById('inputRoomId').value = currentRoomId || '';
  document.getElementById('btnLeaveRoom').style.display = currentRoomId ? 'inline-flex' : 'none';
  document.getElementById('btnCopyRoomLink').style.display = currentRoomId ? 'inline-flex' : 'none';
  const dangerZone = document.getElementById('roomDangerZone');
  if (dangerZone) dangerZone.style.display = currentRoomId ? 'block' : 'none';
  openModalEl('roomModal', '#inputRoomId');
}

on('btnSyncHeader', 'click', openRoomModal);
on('syncBadge', 'click', openRoomModal);
on('btnRoomSync', 'click', openRoomModal);
on('btnCloseRoomModal', 'click', () => closeModalEl('roomModal'));
on('roomModal', 'click', e => {
  if (e.target.id === 'roomModal') closeModalEl('roomModal');
});

on('btnRandomRoom', 'click', () => {
  const newId = generateRandomRoomId();
  localStorage.removeItem(ROOM_JOINED_KEY);
  document.getElementById('inputRoomId').value = newId;
  void connectToRoom(newId, { requireConfirmIfNonEmpty: false, allowCreateIfMissing: true });
  document.getElementById('btnLeaveRoom').style.display = 'inline-flex';
  document.getElementById('btnCopyRoomLink').style.display = 'inline-flex';
  const dangerZone = document.getElementById('roomDangerZone');
  if (dangerZone) dangerZone.style.display = 'block';
  showToast(`已建立隨機房間：${newId}`, { duration: 4000 });
});

on('roomForm', 'submit', e => {
  e.preventDefault();
  const raw = document.getElementById('inputRoomId').value.trim();
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  if (!clean) {
    connectToRoom(null);
    closeModalEl('roomModal');
    showToast('已切換為僅本機儲存');
    return;
  }
  const isNewRoom = clean !== currentRoomId;
  if (isNewRoom && clean.length < MIN_ROOM_ID_LENGTH) {
    showToast(`房碼至少需 ${MIN_ROOM_ID_LENGTH} 個字元以防撞房，建議按「隨機建立新房」`, { isError: true, duration: 4000 });
    document.getElementById('inputRoomId').focus();
    return;
  }
  void connectToRoom(clean, { requireConfirmIfNonEmpty: isNewRoom });
  closeModalEl('roomModal');
  showToast(isNewRoom ? `正在連線同步房間：${clean}` : `已維持連線：${clean}`);
});

on('btnLeaveRoom', 'click', () => {
  void connectToRoom(null);
  closeModalEl('roomModal');
  showToast('已離開同步房間');
});

on('btnDeleteRoom', 'click', async () => {
  if (!currentRoomId) return;
  const targetRoom = currentRoomId;
  const ok = await showConfirmDialog({
    title: '刪除雲端房間',
    message: `確定要永久刪除雲端房間「${targetRoom}」嗎？\n\n所有成員的即時同步將會中斷，但各自裝置仍會保留一份本機清單副本。`,
    confirmLabel: '永久刪除',
    isDanger: true
  });
  if (!ok) return;

  if (unsubscribeRoom) {
    unsubscribeRoom();
    unsubscribeRoom = null;
  }
  try {
    const fb = await loadFirebase();
    const deleted = await fb.deleteRoom(targetRoom);
    if (!deleted) throw new Error('deleteRoom failed');
    await connectToRoom(null);
    closeModalEl('roomModal');
    showToast('已刪除雲端房間，本機已保留清單副本');
  } catch (e) {
    void connectToRoom(targetRoom);
    showToast('刪除雲端房間失敗，請檢查網路連線', { isError: true });
  }
});

on('btnCopyRoomLink', 'click', async () => {
  const ok = await copyTextToClipboard(window.location.href);
  showToast(ok ? '已複製房間邀請連結' : '複製失敗，請手動複製網址', { isError: !ok });
});

syncHideDoneButton();
renderAll(state);
if (currentRoomId) {
  const alreadyJoined = localStorage.getItem(ROOM_JOINED_KEY) === currentRoomId;
  void connectToRoom(currentRoomId, { requireConfirmIfNonEmpty: !alreadyJoined });
}
