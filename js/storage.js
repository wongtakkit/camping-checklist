export const STORAGE_KEY = 'camping_checklist_v1';
export const CATEGORIES_KEY = 'camping_checklist_categories_v1';
export const MEMBERS_KEY = 'camping_checklist_members_v1';
export const META_KEY = 'camping_checklist_meta_v1';
export const COLLAPSE_KEY = 'camping_checklist_collapsed_v1';
export const HIDE_DONE_KEY = 'camping_checklist_hide_done_v1';

export function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {}
  return structuredClone(fallback);
}

export function saveState({ meta, categories, members, items }) {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
    localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories));
    localStorage.setItem(MEMBERS_KEY, JSON.stringify(members));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
}

export function saveCollapsed(collapsedCategories) {
  try {
    localStorage.setItem(COLLAPSE_KEY, JSON.stringify(collapsedCategories));
  } catch (e) {}
}

export function migrateItems(rawList, members) {
  if (!Array.isArray(rawList)) return [];
  return rawList.map(item => {
    const qty = item.qty && Number(item.qty) >= 1 ? Math.floor(Number(item.qty)) : 1;
    if (item.ownerType) {
      return {
        ...item,
        qty,
        checks: item.checks && typeof item.checks === 'object' ? item.checks : {}
      };
    }
    const legacyOwner = item.owner || '待填';
    if (legacyOwner === 'Both') {
      return {
        id: item.id,
        category: item.category,
        name: item.name,
        qty,
        note: item.note || '',
        ownerType: 'all',
        ownerId: '',
        buyDay: Boolean(item.buyDay),
        checked: false,
        checks: {
          m_u1: Boolean(item.poChecked),
          m_u2: Boolean(item.kitChecked)
        }
      };
    }
    if (legacyOwner !== '待填' && legacyOwner !== '共用') {
      const matched = members.find(m => m.name === legacyOwner);
      return {
        id: item.id,
        category: item.category,
        name: item.name,
        qty,
        note: item.note || '',
        ownerType: matched ? 'member' : 'shared',
        ownerId: matched ? matched.id : '',
        buyDay: Boolean(item.buyDay),
        checked: Boolean(item.checked),
        checks: {}
      };
    }
    return {
      id: item.id,
      category: item.category,
      name: item.name,
      qty,
      note: item.note || '',
      ownerType: 'shared',
      ownerId: '',
      buyDay: Boolean(item.buyDay),
      checked: Boolean(item.checked),
      checks: {}
    };
  });
}

export function ensureValidCategories(categories, items) {
  const catIds = new Set(categories.map(c => c.id));
  const orphans = items.filter(i => !catIds.has(i.category));
  if (orphans.length === 0) return 0;

  if (!catIds.has('cat_uncategorized')) {
    categories.push({ id: 'cat_uncategorized', name: '未分類', icon: 'backpack' });
  }
  orphans.forEach(i => {
    i.category = 'cat_uncategorized';
  });
  return orphans.length;
}

export function ensureValidOwners(members, items) {
  const memberIds = new Set(members.map(m => m.id));
  let fixed = 0;
  items.forEach(i => {
    if (i.ownerType === 'member' && !memberIds.has(i.ownerId)) {
      i.ownerType = 'shared';
      i.ownerId = '';
      fixed++;
    }
  });
  return fixed;
}
