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
  loadJSON,
  saveState,
  saveCollapsed,
  migrateItems
} from './storage.js';
import {
  escapeHtml,
  isItemDone,
  renderMeta,
  renderCategoryDropdowns,
  renderCategories,
  renderAll
} from './render.js';

const initialMembers = loadJSON(MEMBERS_KEY, DEFAULT_MEMBERS);

const state = {
  meta: loadJSON(META_KEY, DEFAULT_META),
  categories: loadJSON(CATEGORIES_KEY, DEFAULT_CATEGORIES),
  members: initialMembers,
  items: migrateItems(loadJSON(STORAGE_KEY, DEFAULT_ITEMS), initialMembers),
  collapsedCategories: loadJSON(COLLAPSE_KEY, {}),
  activeFilter: 'all',
  activeCategoryFilter: 'all',
  searchQuery: ''
};

let selectedOwnerTypeInModal = 'shared';
let selectedOwnerIdInModal = '';
let selectedMemberColor = 'pine';
let selectedIconInCatModal = 'backpack';

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove('show'), 2200);
}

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
    { type: 'shared', id: '', label: '共用（帶一份）' }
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
  document.getElementById('inputNote').value = item ? (item.note || '') : '';
  document.getElementById('inputBuyDay').checked = item ? Boolean(item.buyDay) : false;

  selectedOwnerTypeInModal = item ? item.ownerType : 'shared';
  selectedOwnerIdInModal = item ? (item.ownerId || '') : '';
  renderOwnerGrid();

  document.getElementById('btnSaveAndNext').style.display = item ? 'none' : 'inline-flex';
  document.getElementById('btnDeleteInModal').style.display = item ? 'inline-flex' : 'none';

  document.getElementById('itemModal').classList.add('open');
  setTimeout(() => document.getElementById('inputName').focus(), 50);
}

function closeItemModal() {
  document.getElementById('itemModal').classList.remove('open');
}

function saveItemFromModal(keepOpen = false) {
  const id = document.getElementById('editItemId').value;
  const name = document.getElementById('inputName').value.trim();
  if (!name) {
    document.getElementById('inputName').reportValidity();
    return;
  }
  const category = document.getElementById('inputCategory').value;
  const note = document.getElementById('inputNote').value.trim();
  const buyDay = document.getElementById('inputBuyDay').checked;

  if (id) {
    const item = state.items.find(i => i.id === id);
    if (item) {
      item.name = name;
      item.category = category;
      item.note = note;
      item.ownerType = selectedOwnerTypeInModal;
      item.ownerId = selectedOwnerTypeInModal === 'member' ? selectedOwnerIdInModal : '';
      item.buyDay = buyDay;
      if (!item.checks) item.checks = {};
    }
    showToast('已更新裝備');
  } else {
    state.items.push({
      id: 'i_' + Date.now(),
      category,
      name,
      note,
      ownerType: selectedOwnerTypeInModal,
      ownerId: selectedOwnerTypeInModal === 'member' ? selectedOwnerIdInModal : '',
      buyDay,
      checked: false,
      checks: {}
    });
    state.collapsedCategories[category] = false;
    saveCollapsed(state.collapsedCategories);
    showToast('已新增裝備');
  }

  saveState(state);
  renderAll(state);

  if (keepOpen && !id) {
    document.getElementById('inputName').value = '';
    document.getElementById('inputNote').value = '';
    document.getElementById('inputBuyDay').checked = false;
    document.getElementById('inputName').focus();
  } else {
    closeItemModal();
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
  document.getElementById('categoryModal').classList.add('open');
  setTimeout(() => document.getElementById('inputCatName').focus(), 50);
}

function closeCategoryModal() {
  document.getElementById('categoryModal').classList.remove('open');
}

// Title Modal
function openTitleModal() {
  document.getElementById('inputTitle').value = state.meta.title || '';
  document.getElementById('inputSubtitle').value = state.meta.subtitle || '';
  document.getElementById('titleModal').classList.add('open');
  setTimeout(() => document.getElementById('inputTitle').focus(), 50);
}

function closeTitleModal() {
  document.getElementById('titleModal').classList.remove('open');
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
  document.getElementById('membersModal').classList.add('open');
}

function closeMembersModal() {
  document.getElementById('membersModal').classList.remove('open');
}

// Settings Menu
function closeSettingsMenu() {
  const menu = document.getElementById('settingsMenu');
  const btn = document.getElementById('btnSettingsMenu');
  menu.classList.remove('open');
  btn.setAttribute('aria-expanded', 'false');
}

// WhatsApp Summary Copy
function formatPendingSummary() {
  const { items, categories, members, meta } = state;
  const pending = items.filter(i => !isItemDone(i, members));
  if (pending.length === 0) {
    return `${meta.title || 'Camping Checklist'}\n全部裝備已齊備！`;
  }

  const lines = [`${meta.title || 'Camping Checklist'}（未完成清單：${pending.length} 項）`];
  if (meta.subtitle) lines.push(meta.subtitle);

  const buyDayPending = pending.filter(i => i.buyDay);
  if (buyDayPending.length > 0) {
    lines.push('', '【當日買】');
    buyDayPending.forEach(i => {
      const noteStr = i.note ? ` (${i.note})` : '';
      lines.push(`- ${i.name}${noteStr}`);
    });
  }

  categories.forEach(cat => {
    const catPending = pending.filter(i => i.category === cat.id);
    if (catPending.length === 0) return;
    lines.push('', `【${cat.name}】`);
    catPending.forEach(i => {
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
        ownerTag = ' [共用]';
      }
      lines.push(`- ${i.name}${noteStr}${ownerTag}${buyTag}`);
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

// Event Listeners
document.getElementById('btnEditTitle').addEventListener('click', openTitleModal);
document.getElementById('btnCloseTitleModal').addEventListener('click', closeTitleModal);
document.getElementById('btnCancelTitleModal').addEventListener('click', closeTitleModal);
document.getElementById('titleModal').addEventListener('click', e => {
  if (e.target.id === 'titleModal') closeTitleModal();
});

document.getElementById('titleForm').addEventListener('submit', e => {
  e.preventDefault();
  const title = document.getElementById('inputTitle').value.trim();
  if (!title) return;
  state.meta.title = title;
  state.meta.subtitle = document.getElementById('inputSubtitle').value.trim();
  saveState(state);
  closeTitleModal();
  renderMeta(state.meta);
  showToast('已更新標題');
});

document.getElementById('categoryFilter').addEventListener('change', e => {
  state.activeCategoryFilter = e.target.value;
  renderAll(state);
});

document.getElementById('filterRow').addEventListener('click', e => {
  const chip = e.target.closest('.filter-chip');
  if (!chip) return;
  state.activeFilter = chip.dataset.filter;
  renderAll(state);
});

const searchInput = document.getElementById('searchInput');
const searchClear = document.getElementById('searchClear');
searchInput.addEventListener('input', e => {
  state.searchQuery = e.target.value.trim();
  searchClear.classList.toggle('visible', state.searchQuery.length > 0);
  renderCategories(state);
});

searchClear.addEventListener('click', () => {
  searchInput.value = '';
  state.searchQuery = '';
  searchClear.classList.remove('visible');
  renderCategories(state);
});

document.getElementById('btnToggleAll').addEventListener('click', () => {
  const anyExpanded = state.categories.some(c => !state.collapsedCategories[c.id]);
  state.categories.forEach(c => { state.collapsedCategories[c.id] = anyExpanded; });
  saveCollapsed(state.collapsedCategories);
  renderCategories(state);
});

document.getElementById('btnAddCategory').addEventListener('click', () => openCategoryModal(null));
document.getElementById('btnCloseCatModal').addEventListener('click', closeCategoryModal);
document.getElementById('btnCancelCatModal').addEventListener('click', closeCategoryModal);
document.getElementById('categoryModal').addEventListener('click', e => {
  if (e.target.id === 'categoryModal') closeCategoryModal();
});

document.getElementById('iconPickerGrid').addEventListener('click', e => {
  const btn = e.target.closest('.icon-pick-btn');
  if (!btn) return;
  selectedIconInCatModal = btn.dataset.icon;
  renderIconPicker();
});

document.getElementById('categoryForm').addEventListener('submit', e => {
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
    showToast('已更新分類');
  } else {
    const newId = 'cat_' + Date.now();
    state.categories.push({ id: newId, name, icon: selectedIconInCatModal });
    state.collapsedCategories[newId] = false;
    saveCollapsed(state.collapsedCategories);
    showToast('已新增分類');
  }

  saveState(state);
  closeCategoryModal();
  renderAll(state);
});

document.getElementById('categoriesList').addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;

  if (action === 'more-cat') {
    e.stopPropagation();
    const wrap = btn.closest('.cat-more-wrap');
    const menu = wrap && wrap.querySelector('.cat-more-menu');
    const wasOpen = menu && menu.classList.contains('open');
    document.querySelectorAll('.cat-more-menu.open').forEach(m => m.classList.remove('open'));
    if (menu && !wasOpen) menu.classList.add('open');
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
    const cat = state.categories.find(c => c.id === btn.dataset.cat);
    if (cat) openCategoryModal(cat);
    return;
  }

  if (action === 'delete-cat') {
    const cat = state.categories.find(c => c.id === btn.dataset.cat);
    if (!cat) return;
    const count = state.items.filter(i => i.category === cat.id).length;
    const msg = count > 0
      ? `確定要刪除「${cat.name}」分類及其下全部 ${count} 項裝備嗎？`
      : `確定要刪除「${cat.name}」分類嗎？`;
    if (confirm(msg)) {
      state.categories = state.categories.filter(c => c.id !== cat.id);
      state.items = state.items.filter(i => i.category !== cat.id);
      if (state.activeCategoryFilter === cat.id) state.activeCategoryFilter = 'all';
      saveState(state);
      renderAll(state);
      showToast('已刪除分類');
    }
    return;
  }

  const id = btn.dataset.id;
  const item = state.items.find(i => i.id === id);
  if (!item) return;

  if (action === 'toggle') {
    item.checked = !item.checked;
    saveState(state);
    renderAll(state);
  } else if (action === 'toggle-member') {
    const mId = btn.dataset.memberId;
    if (!item.checks || typeof item.checks !== 'object') item.checks = {};
    item.checks[mId] = !item.checks[mId];
    saveState(state);
    renderAll(state);
  } else if (action === 'edit') {
    openItemModal(item);
  }
});

document.getElementById('ownerGrid').addEventListener('click', e => {
  const btn = e.target.closest('.owner-option');
  if (!btn) return;
  selectedOwnerTypeInModal = btn.dataset.ownerType;
  selectedOwnerIdInModal = btn.dataset.ownerId || '';
  renderOwnerGrid();
});

document.getElementById('btnAdd').addEventListener('click', () => openItemModal(null));
document.getElementById('btnCloseItemModal').addEventListener('click', closeItemModal);
document.getElementById('btnCancelItemModal').addEventListener('click', closeItemModal);
document.getElementById('itemModal').addEventListener('click', e => {
  if (e.target.id === 'itemModal') closeItemModal();
});

document.getElementById('itemForm').addEventListener('submit', e => {
  e.preventDefault();
  saveItemFromModal(false);
});

document.getElementById('btnSaveAndNext').addEventListener('click', () => {
  saveItemFromModal(true);
});

document.getElementById('btnDeleteInModal').addEventListener('click', () => {
  const id = document.getElementById('editItemId').value;
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  if (confirm(`確定要刪除「${item.name}」嗎？`)) {
    state.items = state.items.filter(i => i.id !== id);
    saveState(state);
    closeItemModal();
    renderAll(state);
    showToast('已刪除裝備');
  }
});

document.getElementById('btnManageMembers').addEventListener('click', openMembersModal);
document.getElementById('btnCloseMembersModal').addEventListener('click', closeMembersModal);
document.getElementById('btnCancelMemberEdit').addEventListener('click', resetMemberForm);
document.getElementById('membersModal').addEventListener('click', e => {
  if (e.target.id === 'membersModal') closeMembersModal();
});

document.getElementById('memberColorPicker').addEventListener('click', e => {
  const btn = e.target.closest('.color-dot-btn');
  if (!btn) return;
  selectedMemberColor = btn.dataset.color;
  renderMemberColorPicker();
});

document.getElementById('membersList').addEventListener('click', e => {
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
    const msg = assignedCount > 0
      ? `確定要刪除成員「${m.name}」嗎？其單獨負責的 ${assignedCount} 項裝備將自動轉為「共用」。`
      : `確定要刪除成員「${m.name}」嗎？`;
    if (confirm(msg)) {
      state.members = state.members.filter(x => x.id !== m.id);
      state.items.forEach(i => {
        if (i.ownerType === 'member' && i.ownerId === m.id) {
          i.ownerType = 'shared';
          i.ownerId = '';
        }
      });
      if (state.activeFilter === `member:${m.id}`) state.activeFilter = 'all';
      saveState(state);
      renderMembersList();
      resetMemberForm();
      renderAll(state);
      showToast('已刪除成員');
    }
  }
});

document.getElementById('memberForm').addEventListener('submit', e => {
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
    showToast('已更新成員');
  } else {
    state.members.push({
      id: 'm_' + Date.now(),
      name,
      color: selectedMemberColor
    });
    showToast('已新增成員');
  }
  saveState(state);
  renderMembersList();
  resetMemberForm();
  renderAll(state);
});

document.getElementById('btnSettingsMenu').addEventListener('click', e => {
  e.stopPropagation();
  const menu = document.getElementById('settingsMenu');
  const isOpen = menu.classList.contains('open');
  document.querySelectorAll('.cat-more-menu.open').forEach(m => m.classList.remove('open'));
  if (isOpen) {
    closeSettingsMenu();
  } else {
    menu.classList.add('open');
    e.currentTarget.setAttribute('aria-expanded', 'true');
  }
});

document.getElementById('settingsMenu').addEventListener('click', () => {
  closeSettingsMenu();
});

document.getElementById('btnClearChecks').addEventListener('click', () => {
  if (confirm('確定要清空所有勾選狀態（保留自訂分類、成員及裝備）嗎？')) {
    state.items.forEach(i => {
      i.checked = false;
      i.checks = {};
    });
    saveState(state);
    renderAll(state);
    showToast('已清空所有勾選狀態');
  }
});

document.getElementById('btnCopySummary').addEventListener('click', async () => {
  const text = formatPendingSummary();
  const ok = await copyTextToClipboard(text);
  showToast(ok ? '已複製未完成清單到剪貼簿' : '複製失敗，請手動重試');
});

document.getElementById('btnExport').addEventListener('click', () => {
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
  a.download = `camping-checklist-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('已匯出 JSON 備份');
});

document.getElementById('btnImport').addEventListener('click', () => {
  document.getElementById('importFile').click();
});

document.getElementById('importFile').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (Array.isArray(parsed)) {
        state.items = migrateItems(parsed, state.members);
      } else if (parsed && Array.isArray(parsed.items)) {
        if (parsed.meta) state.meta = parsed.meta;
        if (Array.isArray(parsed.categories)) state.categories = parsed.categories;
        if (Array.isArray(parsed.members) && parsed.members.length > 0) state.members = parsed.members;
        state.items = migrateItems(parsed.items, state.members);
      } else {
        throw new Error('Invalid');
      }
      saveState(state);
      renderAll(state);
      showToast('已成功匯入清單');
    } catch {
      alert('匯入失敗：請選擇有效的 JSON 備份檔案。');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

document.getElementById('btnReset').addEventListener('click', () => {
  if (confirm('確定要重設為預設清單（並還原標題、分類、成員及清空所有勾選狀態）嗎？')) {
    state.meta = structuredClone(DEFAULT_META);
    state.categories = structuredClone(DEFAULT_CATEGORIES);
    state.members = structuredClone(DEFAULT_MEMBERS);
    state.items = migrateItems(structuredClone(DEFAULT_ITEMS), state.members);
    state.collapsedCategories = {};
    state.activeFilter = 'all';
    state.activeCategoryFilter = 'all';
    saveState(state);
    saveCollapsed(state.collapsedCategories);
    renderAll(state);
    showToast('已重設為預設清單');
  }
});

document.addEventListener('click', e => {
  if (!e.target.closest('.cat-more-wrap')) {
    document.querySelectorAll('.cat-more-menu.open').forEach(m => m.classList.remove('open'));
  }
  if (!e.target.closest('.settings-wrap')) {
    closeSettingsMenu();
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeItemModal();
    closeCategoryModal();
    closeTitleModal();
    closeMembersModal();
    closeSettingsMenu();
    document.querySelectorAll('.cat-more-menu.open').forEach(m => m.classList.remove('open'));
  }
});

renderAll(state);
