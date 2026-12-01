export const MEMBER_COLORS = ['pine', 'terracotta', 'ocean', 'amber', 'slate', 'teal', 'plum', 'rose'];

export const DEFAULT_META = {
  title: 'Camping Checklist',
  subtitle: '2日1夜冬季露營'
};

export const DEFAULT_MEMBERS = [
  { id: 'm_u1', name: 'User 1', color: 'pine' },
  { id: 'm_u2', name: 'User 2', color: 'terracotta' }
];

export const DEFAULT_CATEGORIES = [
  { id: '營帳與睡眠', name: '營帳與睡眠', icon: 'tent' },
  { id: '煮食與餐具', name: '煮食與餐具', icon: 'flame' },
  { id: '食物與飲品', name: '食物與飲品', icon: 'utensils' },
  { id: '照明與電源', name: '照明與電源', icon: 'flashlight' },
  { id: '工具與清潔', name: '工具與清潔', icon: 'wrench' },
  { id: '個人護理與藥物', name: '個人護理與藥物', icon: 'heart' },
  { id: '衣物', name: '衣物', icon: 'shirt' },
  { id: '娛樂與其他', name: '娛樂與其他', icon: 'headphones' }
];

export const DEFAULT_ITEMS = [
  { id: 'i1', category: '營帳與睡眠', name: '營', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i2', category: '營帳與睡眠', name: '睡袋', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i3', category: '營帳與睡眠', name: '睡墊', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i4', category: '營帳與睡眠', name: '枕頭', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i5', category: '營帳與睡眠', name: '野餐墊', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i6', category: '營帳與睡眠', name: '營釘、營錘', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },

  { id: 'i7', category: '煮食與餐具', name: 'Gas', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i8', category: '煮食與餐具', name: '爐', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i9', category: '煮食與餐具', name: '煲', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i10', category: '煮食與餐具', name: '煎pan', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i11', category: '煮食與餐具', name: '火機', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i12', category: '煮食與餐具', name: '火槍頭', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i13', category: '煮食與餐具', name: '砧板', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i14', category: '煮食與餐具', name: '餐具(筷子, 叉, spoon, 杯, 碗, 碟)', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i15', category: '煮食與餐具', name: '洗潔精', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i16', category: '煮食與餐具', name: '百潔布', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i17', category: '煮食與餐具', name: '擋風板', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i18', category: '煮食與餐具', name: '摺疊水袋', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },

  { id: 'i19', category: '食物與飲品', name: '烏冬', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i20', category: '食物與飲品', name: '菜類', note: '菇、娃娃菜', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i21', category: '食物與飲品', name: '肥牛', note: '', owner: '待填', buyDay: true, checked: false, poChecked: false, kitChecked: false },
  { id: 'i22', category: '食物與飲品', name: '雞蛋', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i23', category: '食物與飲品', name: '零食', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i24', category: '食物與飲品', name: '調味', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i25', category: '食物與飲品', name: '飲品', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i26', category: '食物與飲品', name: '水', note: '', owner: '待填', buyDay: true, checked: false, poChecked: false, kitChecked: false },

  { id: 'i27', category: '照明與電源', name: '燈', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i28', category: '照明與電源', name: '頭燈', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i29', category: '照明與電源', name: '電筒', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i30', category: '照明與電源', name: '尿袋', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i31', category: '照明與電源', name: '充電線', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },

  { id: 'i32', category: '工具與清潔', name: '萬用刀', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i33', category: '工具與清潔', name: '鎖', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i34', category: '工具與清潔', name: '垃圾袋', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i35', category: '工具與清潔', name: '濕紙巾', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i36', category: '工具與清潔', name: '紙巾', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i37', category: '工具與清潔', name: 'Umbrella', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },

  { id: 'i38', category: '個人護理與藥物', name: '牙刷', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i39', category: '個人護理與藥物', name: '牙膏', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i40', category: '個人護理與藥物', name: '毛巾', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i41', category: '個人護理與藥物', name: '潔面紙巾', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i42', category: '個人護理與藥物', name: '潔身紙巾', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i43', category: '個人護理與藥物', name: '藥物', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i44', category: '個人護理與藥物', name: '眼鏡', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i45', category: '個人護理與藥物', name: 'con', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i46', category: '個人護理與藥物', name: 'con 夾', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },

  { id: 'i47', category: '衣物', name: '衫褲', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i48', category: '衣物', name: '拖鞋', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false },

  { id: 'i49', category: '娛樂與其他', name: 'iPad', note: '', owner: '待填', buyDay: false, checked: false, poChecked: false, kitChecked: false },
  { id: 'i50', category: '娛樂與其他', name: '耳機', note: '', owner: 'Both', buyDay: false, checked: false, poChecked: false, kitChecked: false }
];
