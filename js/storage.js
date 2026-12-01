export const STORAGE_KEY = 'camping_checklist_v1';
export const CATEGORIES_KEY = 'camping_checklist_categories_v1';
export const MEMBERS_KEY = 'camping_checklist_members_v1';
export const META_KEY = 'camping_checklist_meta_v1';
export const COLLAPSE_KEY = 'camping_checklist_collapsed_v1';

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
  localStorage.setItem(META_KEY, JSON.stringify(meta));
  localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories));
  localStorage.setItem(MEMBERS_KEY, JSON.stringify(members));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export function saveCollapsed(collapsedCategories) {
  localStorage.setItem(COLLAPSE_KEY, JSON.stringify(collapsedCategories));
}

export function migrateItems(rawList, members) {
  if (!Array.isArray(rawList)) return [];
  return rawList.map(item => {
    if (item.ownerType) {
      return {
        ...item,
        checks: item.checks && typeof item.checks === 'object' ? item.checks : {}
      };
    }
    const legacyOwner = item.owner || '共用';
    if (legacyOwner === 'Both') {
      return {
        id: item.id,
        category: item.category,
        name: item.name,
        note: item.note || '',
        ownerType: 'all',
        ownerId: '',
        buyDay: Boolean(item.buyDay),
        checked: false,
        checks: {
          m_po: Boolean(item.poChecked),
          m_kit: Boolean(item.kitChecked)
        }
      };
    }
    if (legacyOwner === 'Po' || legacyOwner === 'Kit') {
      const matched = members.find(m => m.name === legacyOwner);
      return {
        id: item.id,
        category: item.category,
        name: item.name,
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
      note: item.note || '',
      ownerType: 'shared',
      ownerId: '',
      buyDay: Boolean(item.buyDay),
      checked: Boolean(item.checked),
      checks: {}
    };
  });
}
