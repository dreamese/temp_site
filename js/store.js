(() => {
  const DB_NAME = 'dreamese-site-v04';
  const DB_VERSION = 1;
  const STORE_NAME = 'settings';
  const CONFIG_KEY = 'site-config-v05';
  const LEGACY_CONFIG_KEY = 'site-config';

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function mergeDeep(target, source) {
    if (Array.isArray(source)) return clone(source);
    if (!source || typeof source !== 'object') return source;
    const output = { ...(target && typeof target === 'object' ? target : {}) };
    Object.keys(source).forEach((key) => {
      const value = source[key];
      if (Array.isArray(value)) output[key] = clone(value);
      else if (value && typeof value === 'object') output[key] = mergeDeep(output[key], value);
      else output[key] = value;
    });
    return output;
  }

  function copyMobileFields(item, fields) {
    if (!item || typeof item !== 'object') return;
    if (!item.mobile || typeof item.mobile !== 'object') item.mobile = {};
    fields.forEach((field) => {
      if (item.mobile[field] === undefined && item[field] !== undefined) {
        item.mobile[field] = clone(item[field]);
      }
    });
  }

  function forceMobileFields(item, fields) {
    if (!item || typeof item !== 'object') return;
    if (!item.mobile || typeof item.mobile !== 'object') item.mobile = {};
    fields.forEach((field) => {
      if (item[field] !== undefined) item.mobile[field] = clone(item[field]);
      else delete item.mobile[field];
    });
  }

  function syncSharedContent(config) {
    forceMobileFields(config.brand, ['name', 'tagline', 'logo', 'logoLink', 'email', 'phone', 'location', 'socialLabel', 'socialUrl']);
    (config.navigation || []).forEach((item) => forceMobileFields(item, ['label']));

    forceMobileFields(config.projectsSection, ['eyebrow', 'title']);
    (config.projects || []).forEach((item) => {
      forceMobileFields(item, ['title', 'subtitle', 'category', 'image', 'description', 'href']);
    });

    forceMobileFields(config.service, ['eyebrow', 'title']);
    (config.service?.items || []).forEach((item) => {
      forceMobileFields(item, ['name', 'summary', 'image', 'href', 'linkLabel']);
    });

    forceMobileFields(config.media, ['eyebrow', 'title']);
    (config.media?.items || []).forEach((item) => {
      forceMobileFields(item, ['title', 'label', 'image', 'description', 'url']);
    });

    forceMobileFields(config.news, ['eyebrow', 'title']);
    (config.news?.items || []).forEach((item) => {
      forceMobileFields(item, ['date', 'category', 'title', 'subtitle', 'description', 'image', 'href']);
    });

    forceMobileFields(config.contact, ['eyebrow', 'title']);
    (config.contact?.cards || []).forEach((item) => {
      forceMobileFields(item, ['title', 'lines', 'image', 'link', 'linkLabel']);
      (item.socialLinks || []).forEach((social) => forceMobileFields(social, ['label', 'url']));
    });

    return config;
  }

  function syncStaleMobileField(item, defaultItem, field) {
    if (!item || typeof item !== 'object') return;
    if (!item.mobile || typeof item.mobile !== 'object') item.mobile = {};
    const desktopValue = item[field];
    const mobileValue = item.mobile[field];
    const defaultDesktop = defaultItem?.[field];
    const defaultMobile = defaultItem?.mobile?.[field] ?? defaultDesktop;
    const mobileUnset = mobileValue === undefined || mobileValue === null || mobileValue === '';
    const desktopWasCustomized = desktopValue !== undefined && desktopValue !== defaultDesktop;
    const mobileStillDefault = mobileValue === defaultMobile;
    if (mobileUnset || (desktopWasCustomized && mobileStillDefault)) {
      item.mobile[field] = clone(desktopValue);
    }
  }

  function ensureNavigationEntry(navigation, defaults, target, afterTarget = '') {
    if (!Array.isArray(navigation)) return;
    if (navigation.some((item) => item?.target === target)) return;
    const defaultItem = (defaults || []).find((item) => item?.target === target) || { label: target, target };
    const entry = clone(defaultItem);
    const afterIndex = navigation.findIndex((item) => item?.target === afterTarget);
    navigation.splice(afterIndex >= 0 ? afterIndex + 1 : navigation.length, 0, entry);
  }

  function normalizeMediaUrl(value) {
    let href = String(value || '')
      .trim()
      .replace(/^['"]+|['"]+$/g, '')
      .replace(/&amp;/gi, '&');
    if (!href || href === '#') return '';
    if (/^\/\//.test(href)) href = `https:${href}`;
    if (/^(?:www\.)?tiktok\.com\//i.test(href)) href = `https://${href}`;
    if (/^(?:vm|vt)\.tiktok\.com\//i.test(href)) href = `https://${href}`;
    return href;
  }

  function hasTikTokVideoId(value) {
    return /(?:\/video\/|\/player\/v1\/|\/embed\/v2\/)\d+/i.test(String(value || ''));
  }

  function normalizeV06(config, defaults) {
    const normalized = mergeDeep(clone(defaults), config || {});
    normalized.version = '0.8.0';
    // Migrate the retired studio email in older saved previews and contact drafts.
    const legacyEmail=/vtv\.arc@gmail\.com/gi;
    function updateContactEmail(value){
      if(typeof value==='string')return value.replace(legacyEmail,'dreamese.studio@gmail.com');
      if(Array.isArray(value))return value.map(updateContactEmail);
      if(value&&typeof value==='object')for(const key of Object.keys(value))value[key]=updateContactEmail(value[key]);
      return value;
    }
    updateContactEmail(normalized.brand);
    updateContactEmail(normalized.contact);


    const previousBrandDefaults = {
      name: 'DREAMESE STUDIO',
      browserTitle: 'Dreamese Studio — Architecture & Interior Design',
      metaDescription: 'Dreamese Studio — Kiến trúc & Nội thất',
      logo: 'assets/logo/dreamese-mark.png',
      favicon: 'assets/logo/dreamese-mark.png',
      tagline: 'Dịch giả ngôn ngữ giấc mơ',
      socialLabel: 'Website Dreamese',
      socialUrl: 'https://dreamese.github.io/dreamesestudio/'
    };
    Object.entries(previousBrandDefaults).forEach(([field, previousValue]) => {
      if (normalized.brand[field] === previousValue) normalized.brand[field] = defaults.brand[field];
      if (normalized.brand.mobile?.[field] === previousValue) {
        normalized.brand.mobile[field] = defaults.brand.mobile?.[field] ?? defaults.brand[field];
      }
    });

    if (['assets/logo/temp-mark-dark.png','assets/logo/temp-mark.png'].includes(normalized.brand.logo)) normalized.brand.logo = defaults.brand.logo;
    if (['assets/logo/temp-mark-dark.png','assets/logo/temp-mark.png'].includes(normalized.brand.favicon)) normalized.brand.favicon = defaults.brand.favicon;
    normalized.brand.browserTitle = normalized.brand.browserTitle || normalized.brand.name || defaults.brand.browserTitle;
    normalized.brand.favicon = normalized.brand.favicon || normalized.brand.logo || defaults.brand.favicon;
    normalized.brand.metaDescription = normalized.brand.metaDescription || defaults.brand.metaDescription || '';
    normalized.brand.themeColor = normalized.brand.themeColor || defaults.brand.themeColor || '#050505';
    copyMobileFields(normalized.brand, ['name', 'tagline', 'logo', 'logoLink', 'email', 'phone', 'location', 'socialLabel', 'socialUrl']);
    // Nhận diện Header dùng chung giữa Desktop và Mobile. Điều này cũng sửa
    // các cấu hình cũ từng lưu riêng tên/logo Mobile trong IndexedDB.
    normalized.brand.mobile.name = normalized.brand.name;
    normalized.brand.mobile.tagline = normalized.brand.tagline;
    normalized.brand.mobile.logo = normalized.brand.logo;
    normalized.brand.mobile.logoLink = normalized.brand.logoLink;
    if (!Array.isArray(normalized.navigation)) normalized.navigation = [];
    ensureNavigationEntry(normalized.navigation, defaults.navigation, 'projects', 'about');
    normalized.navigation.forEach((item) => {
      copyMobileFields(item, ['label']);
      if (item.target === 'media') {
        if (!item.label || /^media$/i.test(item.label)) item.label = 'Blog';
        if (!item.mobile.label || /^media$/i.test(item.mobile.label)) item.mobile.label = item.label;
      }
      if (item.target === 'projects') {
        if (!item.label) item.label = 'Projects';
        if (!item.mobile.label) item.mobile.label = item.label;
      }
    });

    copyMobileFields(normalized.about, ['eyebrow', 'title', 'intro']);
    (normalized.about?.slides || []).forEach((item, index) => {
      copyMobileFields(item, ['label', 'title', 'body', 'image', 'link']);
    });

    if (!normalized.projectsSection || typeof normalized.projectsSection !== 'object') {
      normalized.projectsSection = clone(defaults.projectsSection || { eyebrow: 'Projects', title: '' });
    }
    copyMobileFields(normalized.projectsSection, ['eyebrow', 'title']);
    (normalized.projects || []).forEach((item, index) => {
      copyMobileFields(item, ['title', 'subtitle', 'category', 'image', 'description', 'href']);
      syncStaleMobileField(item, defaults.projects?.[index], 'image');
    });

    copyMobileFields(normalized.service, ['eyebrow', 'title']);
    (normalized.service?.items || []).forEach((item, index) => {
      copyMobileFields(item, ['name', 'summary', 'image', 'href', 'linkLabel']);
      syncStaleMobileField(item, defaults.service?.items?.[index], 'image');
    });

    copyMobileFields(normalized.media, ['eyebrow', 'title']);
    if (!normalized.media.eyebrow || /^media$/i.test(normalized.media.eyebrow)) normalized.media.eyebrow = 'Blog';
    if (!normalized.media.mobile.eyebrow || /^media$/i.test(normalized.media.mobile.eyebrow)) normalized.media.mobile.eyebrow = normalized.media.eyebrow;
    (normalized.media?.items || []).forEach((item, index) => {
      copyMobileFields(item, ['title', 'label', 'image', 'description', 'url']);
      syncStaleMobileField(item, defaults.media?.items?.[index], 'image');
      item.url = normalizeMediaUrl(item.url);
      item.mobile.url = normalizeMediaUrl(item.mobile?.url);
      // Tránh trường hợp người dùng đã gắn video Desktop nhưng Mobile vẫn giữ link kênh cũ.
      if (hasTikTokVideoId(item.url) && !hasTikTokVideoId(item.mobile.url)) {
        item.mobile.url = item.url;
      }
    });

    copyMobileFields(normalized.news, ['eyebrow', 'title']);
    (normalized.news?.items || []).forEach((item, index) => {
      copyMobileFields(item, ['date', 'category', 'title', 'subtitle', 'description', 'image', 'href']);
      syncStaleMobileField(item, defaults.news?.items?.[index], 'image');
      if (/^media$/i.test(item.category || '')) item.category = 'Blog';
      if (/^media$/i.test(item.mobile.category || '')) item.mobile.category = 'Blog';
    });

    copyMobileFields(normalized.contact, ['eyebrow', 'title']);
    // Migrate previously saved Website card on both devices without resetting other settings.
    const businessCardDefault = defaults.contact?.cards?.find(item => item.type === 'business-card');
    if (businessCardDefault && Array.isArray(normalized.contact?.cards)) {
      const oldIndex = normalized.contact.cards.findIndex(item => item.type === 'business-card' || (item.type === 'social' && (item.title === 'Website' || item.mobile?.title === 'Website')));
      if (oldIndex >= 0) normalized.contact.cards[oldIndex] = clone(businessCardDefault);
      else normalized.contact.cards.push(clone(businessCardDefault));
    }
    (normalized.contact?.cards || []).forEach((item, index) => {
      copyMobileFields(item, ['title', 'lines', 'image', 'link', 'linkLabel']);
      syncStaleMobileField(item, defaults.contact?.cards?.[index], 'image');
      if (item.type !== 'social') return;

      if (!Array.isArray(item.socialLinks) || !item.socialLinks.length) {
        const legacyLines = Array.isArray(item.lines) && item.lines.length
          ? item.lines
          : ['Instagram', 'TikTok', 'Facebook'];
        const platformFromLabel = (label) => {
          const value = String(label || '').toLowerCase();
          if (value.includes('facebook')) return 'facebook';
          if (value.includes('tik')) return 'tiktok';
          if (value.includes('youtube')) return 'youtube';
          if (value.includes('linkedin')) return 'linkedin';
          if (value.includes('zalo')) return 'zalo';
          return 'instagram';
        };
        item.socialLinks = legacyLines.map((label) => {
          const platform = platformFromLabel(label);
          const legacyUrl = platform === 'tiktok' ? (item.link || '') : '';
          return { platform, label, url: legacyUrl, mobile: { label, url: legacyUrl } };
        });
      }

      item.socialLinks.forEach((social) => {
        social.platform = social.platform || 'website';
        copyMobileFields(social, ['label', 'url']);
      });
    });

    syncSharedContent(normalized);
    return normalized;
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB không khả dụng.'));
        return;
      }
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Không thể mở IndexedDB.'));
    });
  }

  async function idbGetByKey(key) {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readonly');
        const request = transaction.objectStore(STORE_NAME).get(key);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
        transaction.oncomplete = () => db.close();
      });
    } catch (error) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    }
  }

  async function idbSet(config) {
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        transaction.objectStore(STORE_NAME).put(clone(config), CONFIG_KEY);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
      });
      db.close();
    } catch (error) {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    }
  }

  async function idbClear() {
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        store.delete(CONFIG_KEY);
        store.delete(LEGACY_CONFIG_KEY);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
      });
      db.close();
    } catch {
      localStorage.removeItem(CONFIG_KEY);
      localStorage.removeItem(LEGACY_CONFIG_KEY);
    }
  }

  async function loadFileConfig() {
    try {
      // 'no-cache' = luôn hỏi lại máy chủ nhưng dùng ETag (trả 304, không tải lại cả file).
      // Trước đây dùng ?ts=Date.now() + 'no-store' nên mỗi lần mở trang đều tải lại toàn bộ site-config.json.
      const response = await fetch('site-config.json', { cache: 'no-cache' });
      if (!response.ok) return null;
      return await response.json();
    } catch {
      return null;
    }
  }

  async function loadConfig(options = {}) {
    const defaults = clone(window.DREAMESE_DEFAULT_CONFIG || {});
    const fileConfig = options.skipFile ? null : await loadFileConfig();
    let storedConfig = options.skipStored ? null : await idbGetByKey(CONFIG_KEY);
    let migratedLegacy = false;

    if (!storedConfig && !options.skipStored) {
      storedConfig = await idbGetByKey(LEGACY_CONFIG_KEY);
      migratedLegacy = Boolean(storedConfig);
    }

    const combined = mergeDeep(mergeDeep(defaults, fileConfig || {}), storedConfig || {});
    // Projects and service routes moved into Chapter_Web in this release.
    const release = fileConfig || defaults;
    if (storedConfig && storedConfig.contentRevision !== release.contentRevision) {
      combined.projects = clone(release.projects);
      (combined.service?.items || []).forEach((item, index) => {
        const current = release.service?.items?.[index];
        if (!current) return;
        item.href = current.href;
        if (item.mobile) item.mobile.href = current.href;
      });
      combined.contentRevision = release.contentRevision;
      migratedLegacy = true;
    }
    const normalized = normalizeV06(combined, defaults);

    if (migratedLegacy) {
      try { await idbSet(normalized); } catch (error) { console.warn(error); }
    }

    return normalized;
  }

  function downloadJson(config, filename = 'site-config.json') {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  window.DreameseStore = {
    clone,
    mergeDeep,
    normalizeV06,
    loadConfig,
    saveConfig: idbSet,
    clearConfig: idbClear,
    downloadJson
  };
})();
