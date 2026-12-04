import { UI_ICONS, renderCategorySvg } from './icons.js';
import { DEFAULT_META } from './data.js';

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function isItemDone(item, members) {
  if (item.ownerType === 'all') {
    return members.length > 0 && members.every(m => Boolean(item.checks && item.checks[m.id]));
  }
  return Boolean(item.checked);
}

export function sortCompletedToBottom(state) {
  const { items, members } = state;
  items.sort((a, b) => Number(isItemDone(a, members)) - Number(isItemDone(b, members)));
}

export function renderMeta(meta) {
  document.getElementById('appTitle').textContent = meta.title || DEFAULT_META.title;
  document.getElementById('appSubtitle').textContent = meta.subtitle || '';
  document.title = `${meta.title || DEFAULT_META.title}`;
}

export function renderCategoryDropdowns(state) {
  const { categories } = state;
  const filterSel = document.getElementById('categoryFilter');
  filterSel.innerHTML = `<option value="all">全部分類 (${categories.length})</option>` +
    categories.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');

  if (state.activeCategoryFilter !== 'all' && !categories.some(c => c.id === state.activeCategoryFilter)) {
    state.activeCategoryFilter = 'all';
  }
  filterSel.value = state.activeCategoryFilter;

  const modalSel = document.getElementById('inputCategory');
  modalSel.innerHTML = categories
    .map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
    .join('');
}

export function renderProgress(state) {
  const { items, members, categories, activeMemberId, activeFilter } = state;
  const validCatIds = new Set(categories.map(c => c.id));
  const visibleItems = items.filter(i => validCatIds.has(i.category));

  const total = visibleItems.length;
  const done = visibleItems.filter(i => isItemDone(i, members)).length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  document.getElementById('progressText').textContent = `${done} / ${total} 已準備`;
  document.getElementById('progressPct').textContent = `${pct}%`;
  document.getElementById('progressFill').style.width = `${pct}%`;
  const track = document.getElementById('progressTrack');
  if (track) track.setAttribute('aria-valuenow', String(pct));

  const miniFill = document.getElementById('miniProgressFill');
  const miniText = document.getElementById('miniProgressText');
  if (miniFill) miniFill.style.width = `${pct}%`;
  if (miniText) miniText.textContent = `${done} / ${total} · ${pct}%`;

  const memberStatsHtml = members.map(m => {
    const mAssigned = visibleItems.filter(i => i.ownerType === 'member' && i.ownerId === m.id);
    const mDone = mAssigned.filter(i => Boolean(i.checked)).length;
    const isSel = activeMemberId === m.id;
    const label = mAssigned.length === 0 ? `${escapeHtml(m.name)} · 未分配` : `${escapeHtml(m.name)} 負責 ${mDone}/${mAssigned.length}`;
    return `<button type="button" class="stat-pill-btn mono-num ${isSel ? 'active' : ''}" data-action="toggle-member-view" data-member-id="${escapeHtml(m.id)}" aria-pressed="${isSel}" title="點擊切換「${escapeHtml(m.name)}」視角" style="background:var(--m-${m.color}-bg);color:var(--m-${m.color}-text);border-color:var(--m-${m.color}-border);">${label}</button>`;
  }).join('');

  const allItems = visibleItems.filter(i => i.ownerType === 'all');
  const allDone = allItems.filter(i => isItemDone(i, members)).length;
  const sharedItems = visibleItems.filter(i => i.ownerType === 'shared');
  const sharedDone = sharedItems.filter(i => isItemDone(i, members)).length;

  const allActive = activeFilter === 'allMembers';
  const sharedActive = activeFilter === 'shared';

  document.getElementById('camperStats').innerHTML = `
    ${memberStatsHtml}
    <button type="button" class="stat-pill-btn pill-both mono-num ${allActive ? 'active' : ''}" data-action="toggle-stat-filter" data-filter="allMembers" aria-pressed="${allActive}">每人必帶 ${allDone}/${allItems.length}</button>
    ${sharedItems.length > 0 ? `<button type="button" class="stat-pill-btn mono-num ${sharedActive ? 'active' : ''}" data-action="toggle-stat-filter" data-filter="shared" aria-pressed="${sharedActive}" style="background:var(--shared-bg);color:var(--shared-text);border-color:var(--shared-border);">待填 ${sharedDone}/${sharedItems.length}</button>` : ''}
    ${total > 0 && done === total
      ? `<span class="stat-pill stat-po">${UI_ICONS.check} 全部裝備已齊備</span>`
      : ''}
    <button type="button" class="manage-members-link" id="btnManageMembersInline">管理成員</button>
  `;

  const banner = document.getElementById('memberViewBanner');
  if (banner) {
    const activeM = activeMemberId ? members.find(m => m.id === activeMemberId) : null;
    if (activeM) {
      banner.style.display = 'flex';
      banner.innerHTML = `
        <span class="member-banner-text">目前檢視：<strong>${escapeHtml(activeM.name)} 視角</strong>（顯示個人負責及每人必帶）</span>
        <button type="button" class="member-banner-reset" data-action="clear-member-view">返回全員</button>
      `;
    } else {
      banner.style.display = 'none';
      banner.innerHTML = '';
    }
  }
}

export function renderFilters(state) {
  const { items, members, categories, activeCategoryFilter, activeMemberId, activeFilter, hideCompleted, searchQuery } = state;
  const q = (searchQuery || '').toLowerCase();
  const basePool = items.filter(i => {
    if (hideCompleted && isItemDone(i, members)) return false;
    if (activeCategoryFilter !== 'all' && i.category !== activeCategoryFilter) return false;
    if (activeMemberId && !(i.ownerType === 'all' || (i.ownerType === 'member' && i.ownerId === activeMemberId))) return false;
    if (q) {
      const catObj = categories.find(c => c.id === i.category);
      const catName = catObj ? catObj.name : i.category;
      const hay = `${i.name} ${i.note || ''} ${catName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // 4-chip 2-axis filter row (#08)
  const defs = [
    { key: 'all', label: '全部', count: basePool.length },
    { key: 'pending', label: '未完成', count: basePool.filter(i => !isItemDone(i, members)).length },
    { key: 'buyDay', label: '當日買', count: basePool.filter(i => i.buyDay).length },
    { key: 'shared', label: '待填', count: basePool.filter(i => i.ownerType === 'shared').length }
  ];

  const filterRow = document.getElementById('filterRow');
  filterRow.innerHTML = defs.map(f => `
    <button class="filter-chip ${activeFilter === f.key ? 'active' : ''}" data-filter="${escapeHtml(f.key)}" aria-pressed="${activeFilter === f.key}">
      ${f.key === 'buyDay' ? UI_ICONS.cart : ''}
      <span>${escapeHtml(f.label)}</span>
      <span class="filter-count mono-num">${f.count}</span>
    </button>
  `).join('');
  const atEnd = filterRow.scrollWidth <= filterRow.clientWidth + 2 || (filterRow.scrollLeft + filterRow.clientWidth >= filterRow.scrollWidth - 2);
  filterRow.classList.toggle('is-at-end', atEnd);
}

export function matchesFilter(item, state) {
  const { activeCategoryFilter, activeMemberId, searchQuery, categories, activeFilter, hideCompleted, members } = state;
  if (hideCompleted && isItemDone(item, members)) {
    return false;
  }
  if (activeCategoryFilter !== 'all' && item.category !== activeCategoryFilter) {
    return false;
  }
  if (activeMemberId && !(item.ownerType === 'all' || (item.ownerType === 'member' && item.ownerId === activeMemberId))) {
    return false;
  }
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    const catObj = categories.find(c => c.id === item.category);
    const catName = catObj ? catObj.name : item.category;
    const hay = `${item.name} ${item.note || ''} ${catName}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  switch (activeFilter) {
    case 'allMembers': return item.ownerType === 'all';
    case 'shared': return item.ownerType === 'shared';
    case 'buyDay': return item.buyDay;
    case 'pending': return !isItemDone(item, members);
    default: return true;
  }
}

function ownerBadgeHtml(item, members) {
  if (item.ownerType === 'all') {
    const count = members.filter(m => Boolean(item.checks && item.checks[m.id])).length;
    return `<span class="pill pill-both mono-num">每人必帶 ${count}/${members.length} 人</span>`;
  }
  if (item.ownerType === 'member') {
    const m = members.find(x => x.id === item.ownerId);
    if (m) {
      return `<span class="pill" style="background:var(--m-${m.color}-bg);color:var(--m-${m.color}-text);border-color:var(--m-${m.color}-border);">${escapeHtml(m.name)}</span>`;
    }
  }
  return `<span class="pill pill-shared">待填</span>`;
}

function renderItemInnerHtml(item, members) {
  const done = isItemDone(item, members);
  const qtyBadge = item.qty && Number(item.qty) > 1 ? `<span class="qty-badge mono-num">×${Number(item.qty)}</span>` : '';
  const buyBadge = item.buyDay ? `<span class="pill pill-buy">${UI_ICONS.cart} 當日買</span>` : '';

  if (item.ownerType === 'all') {
    const memberBtnsHtml = members.map(m => {
      const isChecked = Boolean(item.checks && item.checks[m.id]);
      const activeStyle = isChecked
        ? `style="--m-bg:var(--m-${m.color}-bg);--m-text:var(--m-${m.color}-text);--m-dot:var(--m-${m.color}-dot);"`
        : '';
      return `
        <button class="member-toggle ${isChecked ? 'checked-member' : ''}" ${activeStyle} data-action="toggle-member" data-id="${item.id}" data-member-id="${escapeHtml(m.id)}" aria-pressed="${isChecked}" aria-label="${escapeHtml(m.name)}：${isChecked ? '已準備' : '未備'}">
          ${isChecked ? UI_ICONS.check : UI_ICONS.circle} <span>${escapeHtml(m.name)}</span>
        </button>
      `;
    }).join('');

    return `
      <div class="both-icon-slot" title="每人必帶">${UI_ICONS.users}</div>
      <div class="item-content">
        <div class="item-name">${escapeHtml(item.name)}${qtyBadge}</div>
        ${item.note ? `<div class="item-note">${escapeHtml(item.note)}</div>` : ''}
        <div class="badges-row">
          ${ownerBadgeHtml(item, members)}
          ${buyBadge}
        </div>
        <div class="dual-checks">${memberBtnsHtml}</div>
      </div>
      <div class="row-actions">
        <button class="row-action-btn" data-action="edit" data-id="${item.id}" aria-label="編輯">${UI_ICONS.edit}</button>
      </div>
    `;
  }

  return `
    <button class="check-hit" data-action="toggle" data-id="${item.id}" aria-label="標記完成" aria-pressed="${done}">
      <span class="checkbox-box">${done ? UI_ICONS.check : ''}</span>
    </button>
    <div class="item-content">
      <div class="item-name">${escapeHtml(item.name)}${qtyBadge}</div>
      ${item.note ? `<div class="item-note">${escapeHtml(item.note)}</div>` : ''}
      <div class="badges-row">
        ${ownerBadgeHtml(item, members)}
        ${buyBadge}
      </div>
    </div>
    <div class="row-actions">
      <button class="row-action-btn" data-action="edit" data-id="${item.id}" aria-label="編輯">${UI_ICONS.edit}</button>
    </div>
  `;
}

export function updateItemRowInPlace(item, state, focusedMemberId = null) {
  const { items, members } = state;
  const row = document.querySelector(`.item-row[data-id="${CSS.escape(item.id)}"]`);
  if (!row) return;

  const done = isItemDone(item, members);
  row.classList.toggle('done', done);

  if (item.ownerType === 'all') {
    const badgeEl = row.querySelector('.pill-both');
    if (badgeEl) {
      const count = members.filter(m => Boolean(item.checks && item.checks[m.id])).length;
      badgeEl.textContent = `每人必帶 ${count}/${members.length} 人`;
    }
    if (focusedMemberId) {
      const m = members.find(x => x.id === focusedMemberId);
      const btn = row.querySelector(`.member-toggle[data-member-id="${CSS.escape(focusedMemberId)}"]`);
      if (btn && m) {
        const isChecked = Boolean(item.checks && item.checks[m.id]);
        btn.classList.toggle('checked-member', isChecked);
        btn.setAttribute('aria-pressed', String(isChecked));
        if (isChecked) {
          btn.style.setProperty('--m-bg', `var(--m-${m.color}-bg)`);
          btn.style.setProperty('--m-text', `var(--m-${m.color}-text)`);
          btn.style.setProperty('--m-dot', `var(--m-${m.color}-dot)`);
        } else {
          btn.style.removeProperty('--m-bg');
          btn.style.removeProperty('--m-text');
          btn.style.removeProperty('--m-dot');
        }
        btn.setAttribute('aria-label', `${m.name}：${isChecked ? '已準備' : '未備'}`);
        btn.innerHTML = `${isChecked ? UI_ICONS.check : UI_ICONS.circle} <span>${escapeHtml(m.name)}</span>`;
      }
    }
  } else {
    const checkBtn = row.querySelector('.check-hit');
    if (checkBtn) {
      checkBtn.setAttribute('aria-pressed', String(done));
      const box = checkBtn.querySelector('.checkbox-box');
      if (box) box.innerHTML = done ? UI_ICONS.check : '';
    }
  }

  const catCard = row.closest('.category-card');
  if (catCard) {
    const allCatItems = items.filter(i => i.category === item.category);
    const catDone = allCatItems.filter(i => isItemDone(i, members)).length;
    const badge = catCard.querySelector('.category-badge');
    if (badge) {
      badge.textContent = `${catDone}/${allCatItems.length}`;
      badge.classList.toggle('complete', allCatItems.length > 0 && catDone === allCatItems.length);
    }
    const tocLink = document.querySelector(`.desktop-toc-link[data-cat="${CSS.escape(item.category)}"] .desktop-toc-count`);
    if (tocLink) {
      tocLink.textContent = `${catDone}/${allCatItems.length}`;
    }
    const tocAll = document.querySelector('.desktop-toc-link[data-cat="all"] .desktop-toc-count');
    if (tocAll) {
      const validCatIds = new Set(state.categories.map(c => c.id));
      const visibleItems = items.filter(i => validCatIds.has(i.category));
      const totalDone = visibleItems.filter(i => isItemDone(i, members)).length;
      tocAll.textContent = `${totalDone}/${visibleItems.length}`;
    }
  }
}

export function updateToggleAllLabel(state) {
  const anyExpanded = state.categories.some(c => !state.collapsedCategories[c.id]);
  document.getElementById('btnToggleAll').textContent = anyExpanded ? '全部收合' : '全部展開';
}

export function renderDesktopToc(visibleCategoriesData, activeCategoryFilter = 'all') {
  const toc = document.getElementById('desktopToc');
  if (!toc) return;
  if (visibleCategoriesData.length === 0) {
    toc.innerHTML = `<p class="desktop-toc-title">分類篩選</p><p style="font-size:12px;color:var(--text-muted);margin:8px;">無符合分類</p>`;
    return;
  }
  const totalDone = visibleCategoriesData.reduce((sum, c) => sum + c.done, 0);
  const totalAll = visibleCategoriesData.reduce((sum, c) => sum + c.total, 0);
  toc.innerHTML = `
    <p class="desktop-toc-title">分類篩選</p>
    <ul class="desktop-toc-list">
      <li>
        <button type="button" class="desktop-toc-link ${activeCategoryFilter === 'all' ? 'active' : ''}" data-action="toc-filter" data-cat="all" aria-pressed="${activeCategoryFilter === 'all'}">
          <span class="toc-left">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">全部分類</span>
          </span>
          <span class="desktop-toc-count mono-num">${totalDone}/${totalAll}</span>
        </button>
      </li>
      ${visibleCategoriesData.map(c => `
        <li>
          <button type="button" class="desktop-toc-link ${activeCategoryFilter === c.id ? 'active' : ''}" data-action="toc-filter" data-cat="${escapeHtml(c.id)}" aria-pressed="${activeCategoryFilter === c.id}">
            <span class="toc-left">
              <span class="toc-icon">${renderCategorySvg(c.icon, 15)}</span>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(c.name)}</span>
            </span>
            <span class="desktop-toc-count mono-num">${c.done}/${c.total}</span>
          </button>
        </li>
      `).join('')}
    </ul>
  `;
}

export function renderCategories(state) {
  const { categories, items, members, activeCategoryFilter, activeMemberId, searchQuery, activeFilter, hideCompleted, collapsedCategories } = state;
  const container = document.getElementById('categoriesList');

  if (categories.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">${UI_ICONS.inbox}</div>
        <div>尚未建立任何分類</div>
        <div class="empty-sub">建立第一個分類後即可開始整理裝備</div>
        <button type="button" class="empty-cta" data-action="empty-add-cat">${UI_ICONS.plus} 建立第一個分類</button>
      </div>
    `;
    renderDesktopToc([]);
    updateToggleAllLabel(state);
    return;
  }

  if (items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">${UI_ICONS.inbox}</div>
        <div>清單暫時未有裝備</div>
        <div class="empty-sub">按下方按鈕新增第一項裝備</div>
        <button type="button" class="empty-cta" data-action="empty-add-item">${UI_ICONS.plus} 新增第一項裝備</button>
      </div>
    `;
    renderDesktopToc([]);
    updateToggleAllLabel(state);
    return;
  }

  const visibleCats = activeCategoryFilter === 'all'
    ? categories
    : categories.filter(c => c.id === activeCategoryFilter);

  const isFiltering = Boolean(searchQuery) || activeFilter !== 'all' || Boolean(activeMemberId) || hideCompleted;
  const tocData = categories.map(cat => {
    const allCatItems = items.filter(i => i.category === cat.id);
    const catDone = allCatItems.filter(i => isItemDone(i, members)).length;
    return { id: cat.id, name: cat.name, icon: cat.icon, done: catDone, total: allCatItems.length };
  });

  const cardsHtml = visibleCats.map(cat => {
    const allCatItems = items.filter(i => i.category === cat.id);
    const catItems = allCatItems.filter(i => matchesFilter(i, state));

    if (isFiltering && catItems.length === 0) return '';

    const catDone = allCatItems.filter(i => isItemDone(i, members)).length;
    const isCollapsed = Boolean(collapsedCategories[cat.id]) && !searchQuery;

    const rowsHtml = catItems.length === 0
      ? `<div class="cat-empty-row">
          <span>此分類暫時未有裝備</span>
          <button class="text-btn" data-action="add-in-cat" data-cat="${escapeHtml(cat.id)}">${UI_ICONS.plus} 新增項目</button>
        </div>`
      : catItems.map(item => {
          const done = isItemDone(item, members);
          return `<div class="item-row ${done ? 'done' : ''}" data-id="${item.id}">${renderItemInnerHtml(item, members)}</div>`;
        }).join('');

    return `
      <section class="category-card ${isCollapsed ? 'collapsed' : ''}" id="cat-${escapeHtml(cat.id)}" data-category="${escapeHtml(cat.id)}">
        <div class="category-header">
          <button class="category-toggle-area" data-action="accordion" data-cat="${escapeHtml(cat.id)}" aria-expanded="${!isCollapsed}">
            <span class="cat-icon-box">${renderCategorySvg(cat.icon, 18)}</span>
            <span class="category-title">${escapeHtml(cat.name)}</span>
            <span class="category-badge mono-num ${allCatItems.length > 0 && catDone === allCatItems.length ? 'complete' : ''}">${catDone}/${allCatItems.length}</span>
            <svg class="chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <div class="category-actions">
            <button class="cat-action-btn add-item" data-action="add-in-cat" data-cat="${escapeHtml(cat.id)}" title="新增到此分類" aria-label="新增到此分類">${UI_ICONS.plus}</button>
            <div class="cat-more-wrap">
              <button class="cat-action-btn" data-action="more-cat" data-cat="${escapeHtml(cat.id)}" title="分類選項" aria-label="分類選項" aria-expanded="false">${UI_ICONS.more}</button>
              <div class="cat-more-menu">
                <button type="button" class="cat-more-item" data-action="edit-cat" data-cat="${escapeHtml(cat.id)}">${UI_ICONS.edit} 編輯分類</button>
                <button type="button" class="cat-more-item danger" data-action="delete-cat" data-cat="${escapeHtml(cat.id)}">${UI_ICONS.trash} 刪除分類</button>
              </div>
            </div>
          </div>
        </div>
        <div class="category-items">${rowsHtml}</div>
      </section>
    `;
  }).join('');

  renderDesktopToc(tocData, activeCategoryFilter);

  if (!cardsHtml.trim()) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">${UI_ICONS.inbox}</div>
        <div>找不到符合條件的裝備</div>
        <div class="empty-sub">請嘗試調整搜尋或篩選條件</div>
        <button type="button" class="empty-cta" data-action="clear-filters">清除篩選條件</button>
      </div>
    `;
  } else {
    container.innerHTML = cardsHtml;
  }

  updateToggleAllLabel(state);
}

export function renderAll(state) {
  renderMeta(state.meta);
  renderCategoryDropdowns(state);
  renderProgress(state);
  renderFilters(state);
  renderCategories(state);
}
