(() => {
  const q = (selector, scope = document) => scope.querySelector(selector);
  const qa = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const editor = q('#managerEditor');
  const preview = q('#sitePreview');
  const status = q('#saveStatus');
  const tabs = q('#managerTabs');
  const previewStage = q('#previewStage');

  const GITHUB_SETTINGS_KEY = 'dreamese-chapter-github-settings-v1';
  const GITHUB_TOKEN_SESSION_KEY = 'dreamese-chapter-github-token-v1';
  const GITHUB_API_VERSION = '2022-11-28';
  const GITHUB_CONFIG_PATH = 'site-config.json';
  const GITHUB_UPLOAD_DIRECTORY = 'assets/uploads';
  const DEFAULT_GITHUB_REPOSITORY = inferDefaultGitHubRepository();

  let config = null;
  let activePanel = 'brand';
  let editingDevice = 'desktop';
  let previewTimer = 0;
  let toastTimer = 0;
  let dirty = false;
  let draggedProjectIndex = null;
  let draggedProjectArrayPath = '';
  let draggedProjectElement = null;
  let dragProjectStartY = 0;
  let dragProjectMoved = false;
  let dragProjectTargetIndex = null;
  let dragProjectPlaceAfter = false;
  let preservedOpenItemsAfterReorder = null;
  let suppressProjectToggleUntil = 0;
  let dragPressTimer = 0;
  let dragProjectArmed = false;
  let dragProjectPointerId = null;
  let dragProjectPointerType = '';
  let dragProjectStartX = 0;
  let dragProjectStartScrollTop = 0;
  let dragProjectGestureScrolling = false;
  let githubPublishInProgress = false;
  let backupExportInProgress = false;
  let backupSourceDirectoryHandle = null;

  const templates = {
    navigation: { label: 'Mục mới', target: 'about' },
    aboutSlide: { label: '00 / Nội dung', title: 'Tiêu đề mới', body: 'Nội dung mới', image: 'assets/projects/01-tt-villa.svg', link: '#' },
    project: { chapter: '00', title: 'Dự án mới', subtitle: 'Mô tả ngắn', category: 'Loại dự án', image: 'assets/projects/01-tt-villa.svg', description: 'Nội dung giới thiệu dự án.', href: '#' },
    service: { number: '00', name: 'Dịch vụ mới', summary: 'Mô tả dịch vụ.', image: 'assets/projects/01-tt-villa.svg', href: '#', linkLabel: 'Xem thêm →' },
    media: { title: 'Bài Blog mới', label: 'TikTok / Blog', image: 'assets/projects/01-tt-villa.svg', description: 'Mô tả video.', url: 'https://www.tiktok.com/' },
    news: { number: '00', date: '31.07.2026', category: 'News', title: 'Tiêu đề tin tức mới', subtitle: 'Tiêu đề phụ', description: 'Nội dung chi tiết của bài viết.', image: 'assets/projects/01-tt-villa.svg', href: '#contact' },
    contact: { type: 'info', title: 'Thẻ liên hệ', lines: ['Dòng nội dung 1'], image: '', link: '#', linkLabel: 'Xem thêm →' },
    socialLink: { platform: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/', mobile: { label: 'Instagram', url: 'https://www.instagram.com/' } }
  };

  function escapeHtml(value = '') {
    return String(value).replace(/[&<>'"]/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    })[char]);
  }

  function normalizeMediaUrlInput(value) {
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

  function getPath(object, path) {
    return path.split('.').reduce((value, key) => value?.[key], object);
  }

  function setPath(object, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    const parent = keys.reduce((current, key) => {
      if (current[key] === undefined) current[key] = /^\d+$/.test(key) ? [] : {};
      return current[key];
    }, object);
    parent[last] = value;
  }

  function field(label, path, options = {}) {
    const value = getPath(config, path) ?? '';
    const full = options.full ? ' full' : '';
    const type = options.type || 'text';
    const help = ''; // Giao diện quản trị chỉ hiển thị nhãn và trường nhập.

    if (type === 'textarea') {
      const text = options.lines && Array.isArray(value) ? value.join('\n') : value;
      return `<div class="field${full}"><label>${escapeHtml(label)}</label><textarea data-path="${escapeHtml(path)}" ${options.lines ? 'data-lines="true"' : ''}>${escapeHtml(text)}</textarea>${help}</div>`;
    }

    if (type === 'select') {
      return `<div class="field${full}"><label>${escapeHtml(label)}</label><select data-path="${escapeHtml(path)}">${options.options.map((option) => `<option value="${escapeHtml(option.value)}" ${String(option.value) === String(value) ? 'selected' : ''}>${escapeHtml(option.label)}</option>`).join('')}</select>${help}</div>`;
    }

    if (type === 'range') {
      return `<div class="field${full}"><label>${escapeHtml(label)}</label><div class="range-field"><input type="range" data-path="${escapeHtml(path)}" data-number="true" min="${options.min}" max="${options.max}" step="${options.step || 1}" value="${escapeHtml(value)}"><input class="range-value" type="number" data-path="${escapeHtml(path)}" data-number="true" min="${options.min}" max="${options.max}" step="${options.step || 1}" value="${escapeHtml(value)}"></div>${help}</div>`;
    }

    return `<div class="field${full}"><label>${escapeHtml(label)}</label><input type="${type}" data-path="${escapeHtml(path)}" ${type === 'number' ? 'data-number="true"' : ''} value="${escapeHtml(value)}" ${options.min !== undefined ? `min="${options.min}"` : ''} ${options.max !== undefined ? `max="${options.max}"` : ''} ${options.step !== undefined ? `step="${options.step}"` : ''}>${help}</div>`;
  }

  function imageField(label, path, options = {}) {
    const value = getPath(config, path) || '';
    const previewHtml = value ? `<img src="${escapeHtml(value)}" alt="Xem trước">` : '<span>Kéo thả hình vào đây</span>';
    return `
      <div class="field full">
        <label>${escapeHtml(label)}</label>
        <div class="image-editor">
          <div class="image-preview" data-drop-image-path="${escapeHtml(path)}">${previewHtml}</div>
          <div class="image-inputs">
            <input type="text" data-path="${escapeHtml(path)}" value="${escapeHtml(value)}" placeholder="URL hình hoặc đường dẫn assets/...">
            <input type="file" data-image-path="${escapeHtml(path)}" accept="image/*">
          </div>
        </div>
      </div>`;
  }

  function panelHeading(title) {
    return `<header class="panel-heading"><h1>${escapeHtml(title)}</h1></header>`;
  }

  function devicePath(basePath, key) {
    const allowDeviceOverride = activePanel === 'about';
    return allowDeviceOverride && editingDevice === 'mobile'
      ? `${basePath}.mobile.${key}`
      : `${basePath}.${key}`;
  }

  function matchingMobilePath(path) {
    if (!path || path.includes('.mobile.') || /^about(?:\.|$)/.test(path)) return '';
    const supported = [
      /^navigation\.\d+\.label$/,
      /^brand\.(?:name|tagline|logo|logoLink|email|phone|location|socialLabel|socialUrl)$/,
      /^about\.(?:eyebrow|title|intro)$/,
      /^about\.slides\.\d+\.(?:label|title|body|image|link)$/,
      /^projectsSection\.(?:eyebrow|title)$/,
      /^projects\.\d+\.(?:title|subtitle|category|image|description|href)$/,
      /^service\.(?:eyebrow|title)$/,
      /^service\.items\.\d+\.(?:name|summary|image|href|linkLabel)$/,
      /^media\.(?:eyebrow|title)$/,
      /^media\.items\.\d+\.(?:title|label|image|description|url)$/,
      /^news\.(?:eyebrow|title)$/,
      /^news\.items\.\d+\.(?:date|category|title|subtitle|description|image|href)$/,
      /^contact\.(?:eyebrow|title)$/,
      /^contact\.cards\.\d+\.(?:title|lines|image|link|linkLabel)$/,
      /^contact\.cards\.\d+\.socialLinks\.\d+\.(?:label|url)$/
    ];
    if (!supported.some((pattern) => pattern.test(path))) return '';
    const keys = path.split('.');
    const fieldName = keys.pop();
    const parentPath = keys.join('.');
    return `${parentPath}.mobile.${fieldName}`;
  }

  function syncDesktopValueToMobile(path, previousValue, nextValue) {
    const mobilePath = matchingMobilePath(path);
    if (!mobilePath) return;
    setPath(config, mobilePath, DreameseStore.clone(nextValue));
  }

  function modeValue(item, key, fallback = '') {
    if (!item) return fallback;
    if (activePanel === 'about' && editingDevice === 'mobile') {
      const mobileValue = item.mobile?.[key];
      if (mobileValue !== undefined && mobileValue !== null && mobileValue !== '') return mobileValue;
    }
    return item[key] ?? fallback;
  }

  function deviceField(label, basePath, key, options = {}) {
    const path = devicePath(basePath, key);
    const mobileHelp = activePanel === 'about' && editingDevice === 'mobile'
      ? 'Đây là nội dung riêng cho mobile. Để trống, website sẽ tự dùng nội dung Desktop.'
      : '';
    const help = [options.help, mobileHelp].filter(Boolean).join(' ');
    return field(label, path, { ...options, help });
  }

  function deviceImageField(label, basePath, key = 'image', options = {}) {
    const mobileHelp = activePanel === 'about' && editingDevice === 'mobile'
      ? 'Có thể dùng hình khác riêng cho mobile. Để trống sẽ dùng hình Desktop.'
      : '';
    const help = [options.help, mobileHelp].filter(Boolean).join(' ');
    return imageField(label, devicePath(basePath, key), { ...options, help });
  }

  function deviceModeBanner() {
    return '';
  }

  function mobileBlock(title, body) {
    return `<details class="editor-section device-override-section"><summary><strong>${escapeHtml(title)}</strong></summary><div class="editor-section-body">${body}</div></details>`;
  }

  function itemDetails(title, subtitle, body, index, arrayPath, options = {}) {
    const isDraggable = options.draggable !== false;
    const reorderAttributes = isDraggable
      ? ` data-project-reorder-item data-array-path="${escapeHtml(arrayPath)}" data-index="${index}"`
      : '';
    const dragIndicator = isDraggable
      ? `<span class="project-drag-indicator" aria-hidden="true">⠿</span>`
      : '';
    const shouldOpen = preservedOpenItemsAfterReorder
      ? preservedOpenItemsAfterReorder.has(options.itemRef)
      : false;
    const countActions = options.allowCountChange === false
      ? ''
      : `<button type="button" data-duplicate-item data-array-path="${arrayPath}" data-index="${index}">Nhân bản</button>
         <button type="button" class="danger" data-delete-item data-array-path="${arrayPath}" data-index="${index}">Xóa</button>`;

    return `
      <details class="editor-section${isDraggable ? ' is-reorderable' : ''}"${reorderAttributes}${shouldOpen ? ' open' : ''}>
        <summary>
          <span class="editor-section-title">${dragIndicator}<strong>${escapeHtml(title || `Mục ${index + 1}`)}</strong></span>
          <span class="editor-section-controls">
            <span class="editor-section-meta">${escapeHtml(subtitle || `#${index + 1}`)}</span>
          </span>
        </summary>
        <div class="editor-section-body">
          ${body}
          <div class="item-actions">
            <button type="button" data-move-item="up" data-array-path="${arrayPath}" data-index="${index}">↑ Lên</button>
            <button type="button" data-move-item="down" data-array-path="${arrayPath}" data-index="${index}">↓ Xuống</button>
            ${countActions}
          </div>
        </div>
      </details>`;
  }

  function repeaterToolbar(arrayPath, label, templateKey) {
    const count = getPath(config, arrayPath)?.length || 0;
    return `<div class="repeater-toolbar"><p>${count} mục</p><button type="button" data-add-item data-array-path="${arrayPath}" data-template="${templateKey}">+ ${escapeHtml(label)}</button></div>`;
  }

  function renderBrand() {
    const navItems = config.navigation.map((item, index) => itemDetails(
      modeValue(item, 'label', item.label),
      item.target,
      `<div class="field-grid">
        ${deviceField('Tên hiển thị', `navigation.${index}`, 'label')}
        ${field('ID section đích (dùng chung)', `navigation.${index}.target`)}
      </div>`,
      index,
      'navigation',
      { draggable: true, itemRef: item }
    )).join('');

    return `<div class="editor-panel">
      ${panelHeading('Thương hiệu & Header', 'Logo, tên thương hiệu và tagline dùng chung cho Desktop lẫn Mobile. Nội dung section vẫn có thể chỉnh riêng theo thiết bị.')}
      ${deviceModeBanner()}
      <section class="editor-section browser-brand-section" open>
        <summary><strong>Tab trình duyệt & nhận diện website</strong></summary>
        <div class="editor-section-body">
          <div class="field-grid">
            ${field('Tên trên tab trình duyệt', 'brand.browserTitle', { full: true, help: 'Ví dụ: TITAN CONSTRUCTION — Architecture & Interior Design.' })}
            ${imageField('Biểu tượng tab trình duyệt (Favicon)', 'brand.favicon', { help: 'Nên dùng PNG vuông hoặc ICO. Có thể chọn trực tiếp logo thương hiệu.' })}
            ${field('Mô tả website', 'brand.metaDescription', { type: 'textarea', full: true, help: 'Dùng cho mô tả khi chia sẻ link và tối ưu tìm kiếm.' })}
            ${field('Màu thanh trình duyệt', 'brand.themeColor', { type: 'color' })}
          </div>
        </div>
      </section>
      <section class="editor-section" open>
        <summary><strong>Nhận diện Header dùng chung</strong></summary>
        <div class="editor-section-body">
          <div class="field-grid">
            ${imageField('Logo trong Header', 'brand.logo', { help: 'Logo này được dùng chung cho Desktop và Mobile.' })}
            ${field('Tên thương hiệu trong Header', 'brand.name')}
            ${field('Tagline', 'brand.tagline')}
            ${field('Link khi bấm logo', 'brand.logoLink', { help: 'Ví dụ: #projects hoặc URL trang khác.' })}
          </div>
        </div>
      </section>
      <div class="field-grid">
        ${deviceField('Email footer', 'brand', 'email', { type: 'email' })}
        ${deviceField('Điện thoại footer', 'brand', 'phone')}
        ${deviceField('Địa điểm ngắn', 'brand', 'location')}
        ${deviceField('Tên Social', 'brand', 'socialLabel')}
        ${deviceField('Link Social', 'brand', 'socialUrl', { full: true })}
        ${field('Link Fanpage Facebook', 'brand.facebookUrl', {full:true})}
        ${field('Link Messenger', 'brand.messengerUrl', {full:true})}
        ${field('Nút Messenger nổi', 'brand.messengerEnabled', {type:'select',options:[{value:'on',label:'Hiện'},{value:'off',label:'Ẩn'}]})}
        ${field('Nút chia sẻ dự án', 'brand.facebookShareEnabled', {type:'select',options:[{value:'on',label:'Hiện'},{value:'off',label:'Ẩn'}]})}
        ${imageField('Ảnh xem trước Facebook – Trang chủ (JPG/PNG)', 'brand.ogImage')}
      </div>
      ${repeaterToolbar('navigation', 'Thêm menu', 'navigation')}
      <div class="repeater-list project-reorder-list">${navItems}</div>
    </div>`;
  }

  function renderAbout() {
    const items = config.about.slides.map((item, index) => itemDetails(
      modeValue(item, 'title', item.title),
      modeValue(item, 'label', item.label),
      `<div class="field-grid">
        ${deviceField('Nhãn', `about.slides.${index}`, 'label')}
        ${deviceField('Link khi bấm', `about.slides.${index}`, 'link')}
        ${deviceField('Tiêu đề', `about.slides.${index}`, 'title', { full: true })}
        ${deviceField('Nội dung', `about.slides.${index}`, 'body', { type: 'textarea', full: true })}
        ${deviceImageField('Hình nền chuyển cảnh', `about.slides.${index}`)}
      </div>`,
      index,
      'about.slides',
      { draggable: true, itemRef: item }
    )).join('');

    return `<div class="editor-panel">
      ${panelHeading('About Us', 'Chỉnh phần text editorial và hình nền chuyển cảnh riêng cho từng thiết bị.')}
      ${deviceModeBanner()}
      <div class="field-grid">
        ${deviceField('Nhãn section', 'about', 'eyebrow')}
        ${deviceField('Tiêu đề lớn', 'about', 'title', { full: true })}
        ${deviceField('Đoạn giới thiệu', 'about', 'intro', { type: 'textarea', full: true })}
      </div>
      ${repeaterToolbar('about.slides', 'Thêm nội dung', 'aboutSlide')}
      <div class="repeater-list project-reorder-list">${items}</div>
    </div>`;
  }

  function renderProjects() {
    const items = config.projects.map((item, index) => itemDetails(
      modeValue(item, 'title', item.title),
      `Chapter ${item.chapter}`,
      `<div class="field-grid">
        ${field('Chapter (dùng chung)', `projects.${index}.chapter`)}
        ${deviceField('Loại dự án', `projects.${index}`, 'category')}
        ${deviceField('Tên dự án', `projects.${index}`, 'title', { full: true })}
        ${deviceField('Câu mô tả ngắn', `projects.${index}`, 'subtitle', { full: true })}
        ${deviceField('Link chuyển trang', `projects.${index}`, 'href', { full: true })}
        ${deviceImageField('Hình dự án', `projects.${index}`)}
        ${imageField('Ảnh xem trước Facebook (JPG/PNG)', `projects.${index}.ogImage`)}
        <div class="field full"><button type="button" class="primary-button" data-sub="projects.${index}">${pages[item.href]?'Sửa bản nháp':!item.href||item.href==='#'?'Tạo trang con':'Sửa trang con'}</button></div>
      </div>`,
      index,
      'projects',
      { draggable: true, itemRef: item }
    )).join('');

    return `<div class="editor-panel">
      ${panelHeading('Projects')}
      ${deviceModeBanner()}
      <div class="field-grid">
        ${deviceField('Nhãn section', 'projectsSection', 'eyebrow')}
        ${deviceField('Tiêu đề section', 'projectsSection', 'title', { full: true })}
      </div>
      <button class="primary-button" id="createPage">＋ Tạo dự án và trang con</button>
      ${repeaterToolbar('projects', 'Thêm thẻ liên kết', 'project')}
      <div class="repeater-list project-reorder-list">${items}</div>
    </div>`;
  }

  function renderService() {
    const items = config.service.items.map((item, index) => itemDetails(
      modeValue(item, 'name', item.name),
      item.number,
      `<div class="field-grid">
        ${field('Số thứ tự (dùng chung)', `service.items.${index}.number`)}
        ${deviceField('Tên dịch vụ', `service.items.${index}`, 'name', { full: true })}
        ${deviceField('Mô tả', `service.items.${index}`, 'summary', { type: 'textarea', full: true })}
        ${deviceField('Link chuyển trang', `service.items.${index}`, 'href', { full: true })}
        ${deviceImageField('Hình vuông / nền chuyển cảnh', `service.items.${index}`)}
        <div class="field full"><button type="button" class="primary-button" data-sub="service.items.${index}">Sửa trang Process</button></div>
      </div>`,
      index,
      'service.items',
      { draggable: true, itemRef: item, allowCountChange: false }
    )).join('');

    return `<div class="editor-panel">
      ${panelHeading('Service', 'Bốn dịch vụ dùng chung thứ tự; tên, mô tả, hình và link có thể khác giữa Desktop và Mobile.')}
      ${deviceModeBanner()}
      <div class="field-grid">${deviceField('Nhãn section', 'service', 'eyebrow')}${deviceField('Tiêu đề section', 'service', 'title', { full: true })}</div>
      <div class="repeater-list project-reorder-list">${items}</div>
    </div>`;
  }

  function renderMedia() {
    const items = config.media.items.map((item, index) => itemDetails(
      modeValue(item, 'title', item.title),
      modeValue(item, 'label', item.label),
      `<div class="field-grid">
        ${deviceField('Tiêu đề bài Blog / video', `media.items.${index}`, 'title', { full: true })}
        ${deviceField('Nhãn Blog / Kênh', `media.items.${index}`, 'label')}
        ${deviceField('Link TikTok / trang liên kết', `media.items.${index}`, 'url', { help: 'Nên dùng link đầy đủ có dạng tiktok.com/@tenkenh/video/123… Link Desktop sẽ tự đồng bộ sang Mobile nếu Mobile chưa có link riêng.' })}
        <div class="field full media-link-tools">
          <label>Kiểm tra liên kết</label>
          <button type="button" class="ghost-button" data-test-media-link data-path="${escapeHtml(devicePath(`media.items.${index}`, 'url'))}">Mở thử link video ↗</button>
        </div>
        ${deviceField('Mô tả nội dung popup', `media.items.${index}`, 'description', { type: 'textarea', full: true })}
        ${deviceImageField('Ảnh bìa Blog / video', `media.items.${index}`)}
      </div>`,
      index,
      'media.items',
      { draggable: true, itemRef: item }
    )).join('');

    return `<div class="editor-panel">
      ${panelHeading('Blog')}
      ${deviceModeBanner()}
      <div class="field-grid">${deviceField('Nhãn section', 'media', 'eyebrow')}${deviceField('Tiêu đề section', 'media', 'title', { full: true })}</div>
      ${repeaterToolbar('media.items', 'Thêm bài Blog / video', 'media')}
      <div class="repeater-list project-reorder-list">${items}</div>
    </div>`;
  }

  function renderNews() {
    const items = config.news.items.map((item, index) => itemDetails(
      modeValue(item, 'title', item.title),
      `${item.number} · ${modeValue(item, 'date', item.date)}`,
      `<div class="field-grid">
        ${field('Số thứ tự (dùng chung)', `news.items.${index}.number`)}
        ${deviceField('Ngày đăng', `news.items.${index}`, 'date')}
        ${deviceField('Danh mục', `news.items.${index}`, 'category')}
        ${deviceField('Link cuối bài', `news.items.${index}`, 'href')}
        ${deviceField('Tiêu đề thẻ', `news.items.${index}`, 'title', { full: true })}
        ${deviceField('Tiêu đề phụ trong khung chi tiết', `news.items.${index}`, 'subtitle', { full: true })}
        ${deviceField('Nội dung tin tức', `news.items.${index}`, 'description', { type: 'textarea', full: true })}
        ${deviceImageField('Hình đi kèm trong khung chi tiết', `news.items.${index}`)}
      </div>`,
      index,
      'news.items',
      { draggable: true, itemRef: item }
    )).join('');

    return `<div class="editor-panel">
      ${panelHeading('News', 'Giao diện theo Góc giải đáp: bình thường chỉ có số và tiêu đề; bấm thẻ để mở hình và nội dung chi tiết.')}
      ${deviceModeBanner()}
      <div class="field-grid">${deviceField('Nhãn section', 'news', 'eyebrow')}${deviceField('Tiêu đề section', 'news', 'title', { full: true })}</div>
      ${repeaterToolbar('news.items', 'Thêm tin tức', 'news')}
      <div class="repeater-list project-reorder-list">${items}</div>
    </div>`;
  }

  const socialPlatformOptions = [
    { value: 'facebook', label: 'Facebook' },
    { value: 'instagram', label: 'Instagram' },
    { value: 'tiktok', label: 'TikTok' },
    { value: 'youtube', label: 'YouTube' },
    { value: 'linkedin', label: 'LinkedIn' },
    { value: 'zalo', label: 'Zalo' },
    { value: 'website', label: 'Website khác' }
  ];

  function socialLinksEditor(card, cardIndex) {
    const links = Array.isArray(card.socialLinks) ? card.socialLinks : [];
    const rows = links.map((social, socialIndex) => {
      const base = `contact.cards.${cardIndex}.socialLinks.${socialIndex}`;
      return `<div class="social-link-editor">
        <div class="social-link-editor-head">
          <strong>${escapeHtml(modeValue(social, 'label', social.label) || `Mạng xã hội ${socialIndex + 1}`)}</strong>
          <button type="button" class="danger" data-delete-social-link data-card-index="${cardIndex}" data-social-index="${socialIndex}">Xóa</button>
        </div>
        <div class="field-grid">
          ${field('Nền tảng / Logo', `${base}.platform`, { type: 'select', options: socialPlatformOptions })}
          ${deviceField('Tên hiển thị', base, 'label')}
          ${deviceField('Link riêng', base, 'url', { full: true, help: 'Mỗi nền tảng có một link độc lập. Logo được tạo tự động theo nền tảng đã chọn.' })}
        </div>
      </div>`;
    }).join('');

    return `<div class="social-links-manager full">
      <div class="social-links-manager-heading">
        <div><strong>Các nền tảng Social</strong></div>
        <button type="button" class="ghost-button" data-add-social-link data-card-index="${cardIndex}">+ Thêm nền tảng</button>
      </div>
      ${rows || '<p class="empty-repeater-note">Chưa có nền tảng Social.</p>'}
    </div>`;
  }

  function renderContact() {
    const items = config.contact.cards.map((item, index) => {
      const socialFields = item.type === 'social' ? socialLinksEditor(item, index) : '';
      return itemDetails(
        modeValue(item, 'title', item.title),
        item.type,
        `<div class="field-grid">
          ${field('Loại thẻ (dùng chung)', `contact.cards.${index}.type`, { type: 'select', options: [
            { value: 'info', label: 'Thông tin liên hệ' },
            { value: 'address', label: 'Địa chỉ' },
            { value: 'maps', label: 'Maps' },
            { value: 'social', label: 'Social' }
          ] })}
          ${deviceField('Tên thẻ', `contact.cards.${index}`, 'title')}
          ${item.type === 'social' ? '' : deviceField('Các dòng nội dung', `contact.cards.${index}`, 'lines', { type: 'textarea', lines: true, full: true, help: 'Mỗi dòng trong ô tương ứng một dòng nội dung.' })}
          ${item.type === 'social' ? '' : deviceField('Link toàn thẻ', `contact.cards.${index}`, 'link')}
          ${deviceImageField('Hình thẻ (có thể để trống)', `contact.cards.${index}`)}
          ${socialFields}
        </div>`,
        index,
        'contact.cards',
        { draggable: true, itemRef: item, allowCountChange: false }
      );
    }).join('');

    return `<div class="editor-panel">
      ${panelHeading('Contact', 'Bốn thẻ: Thông tin liên hệ — Địa chỉ — Maps — Social. Trong thẻ Social, mỗi nền tảng có logo và link riêng.')}
      ${deviceModeBanner()}
      <div class="field-grid">${deviceField('Nhãn section', 'contact', 'eyebrow')}${deviceField('Tiêu đề section', 'contact', 'title', { full: true })}</div>
      <div class="repeater-list project-reorder-list">${items}</div>
    </div>`;
  }

  function renderLayout() {
    return `<div class="editor-panel">
      ${panelHeading('Kích thước & Font', 'v0.7.3 khóa mỗi section trong đúng một khung nhìn; bạn có thể chỉnh thẻ, khoảng cách và kích thước chữ.')}
      <div class="field-grid">
        ${field('Font tiêu đề','layout.titleFont',{type:'select',options:fontOptions})}
        ${field('Font nội dung','layout.bodyFont',{type:'select',options:fontOptions})}
        ${field('Ảnh thẻ dự án','layout.projectFit',{type:'select',options:[{value:'cover',label:'Phủ kín'},{value:'contain',label:'Hiện toàn ảnh'}]})}
      </div>
      <details class="editor-section" open><summary><strong>Chiều cao Header / Footer</strong><span>px</span></summary><div class="editor-section-body"><div class="field-grid">
        ${field('Header desktop', 'layout.headerHeightDesktop', { type: 'range', min: 56, max: 140 })}
        ${field('Footer desktop', 'layout.footerHeightDesktop', { type: 'range', min: 40, max: 140 })}
        ${field('Header mobile', 'layout.headerHeightMobile', { type: 'range', min: 80, max: 160 })}
        ${field('Footer mobile', 'layout.footerHeightMobile', { type: 'range', min: 40, max: 120 })}
      </div></div></details>
      <div class="device-mode-banner"><strong>SECTION</strong><span>Mỗi section được khóa đúng một khung nhìn để không lộ nội dung kế bên. Phần dài sẽ cuộn bên trong section.</span></div>
      <details class="editor-section" open><summary><strong>Chiều rộng thẻ & Bo góc</strong><span>px</span></summary><div class="editor-section-body"><div class="field-grid">
        ${field('Thẻ dự án', 'layout.projectCardWidth', { type: 'range', min: 200, max: 620 })}
        ${field('Thẻ dịch vụ', 'layout.serviceCardWidth', { type: 'range', min: 240, max: 600 })}
        ${field('Thẻ Blog', 'layout.mediaCardWidth', { type: 'range', min: 180, max: 500 })}
        ${field('Thẻ Contact', 'layout.contactCardWidth', { type: 'range', min: 240, max: 600 })}
        ${field('Độ bo góc', 'layout.cardRadius', { type: 'range', min: 0, max: 60 })}
        ${field('Chiều cao thẻ Project mobile', 'layout.mobileProjectCardHeight', { type: 'range', min: 150, max: 420 })}
        ${field('Khoảng cách Project mobile', 'layout.mobileProjectGap', { type: 'range', min: 4, max: 40 })}
        ${field('Lề section mobile', 'layout.mobileSectionPadding', { type: 'range', min: 4, max: 36 })}
      </div></div></details>
      <details class="editor-section" open><summary><strong>Kích thước chữ</strong><span>px</span></summary><div class="editor-section-body"><div class="field-grid">
        ${field('Tiêu đề desktop', 'layout.headingSizeDesktop', { type: 'range', min: 34, max: 130 })}
        ${field('Tiêu đề mobile', 'layout.headingSizeMobile', { type: 'range', min: 28, max: 90 })}
        ${field('Nội dung', 'layout.bodySize', { type: 'range', min: 11, max: 24 })}
        ${field('Tên dự án', 'layout.projectTitleSize', { type: 'range', min: 30, max: 100 })}
        ${field('Menu header', 'layout.navSize', { type: 'range', min: 7, max: 20 })}
        ${field('Tên thương hiệu', 'layout.brandSize', { type: 'range', min: 10, max: 32 })}
      </div></div></details>
    </div>`;
  }

  function renderBackup() {
    return `<div class="editor-panel">
      ${panelHeading('Sao lưu', '')}
      <div class="backup-card"><h3>Sao lưu toàn bộ website</h3><div class="backup-actions"><button type="button" data-backup-action="export-site">Xuất bộ HTML, CSS & JS</button></div></div>
      <div class="backup-card"><h3>Xuất cấu hình website</h3><div class="backup-actions"><button type="button" data-backup-action="export">Xuất site-config.json</button></div></div>
      <div class="backup-card"><h3>Nhập cấu hình</h3><div class="backup-actions"><label class="ghost-button file-button">Chọn file JSON<input type="file" data-backup-import accept="application/json"></label></div></div>
      <div class="backup-card"><h3>Khôi phục mặc định</h3><div class="backup-actions"><button type="button" class="danger-button" data-backup-action="reset">Khôi phục mặc định</button></div></div>
    </div>`;
  }


  function renderCRM() {
    return `<div class="editor-panel">${panelHeading('CRM / Leads','Biểu mẫu trên trang dự án đang tạm tắt')}
      <div class="backup-card"><h3>Trạng thái hệ thống</h3><p id="crmConnectionStatus">Đang kiểm tra kết nối…</p><p>Email nhận thông báo: <strong>Tài khoản Google đã chạy setupCRM</strong></p></div>
      <div class="backup-card"><h3>Danh sách khách hàng</h3><p>Dữ liệu lưu riêng trong Google Sheets; quyền truy cập do Google kiểm soát.</p><div class="backup-actions"><a id="crmSheetLink" href="https://sheets.google.com/" target="_blank" rel="noopener" hidden>Mở Dreamese – CRM</a></div></div>
      <div class="backup-card"><h3>Kích hoạt một lần</h3><p>Đăng nhập tài khoản Google quản trị CRM, chạy setupCRM trong Apps Script, triển khai Web app và cung cấp URL /exec để kết nối.</p><div class="backup-actions"><a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">Mở Google Apps Script</a><a href="https://github.com/dreamese/temp_site/blob/main/scripts/CRM_SETUP.md" target="_blank" rel="noopener">Hướng dẫn cài đặt</a></div></div>
    </div>`;
  }
  function loadCRMPanel() {
    fetch('lead-config.json',{cache:'no-store'}).then(r=>r.json()).then(c=>{
      const status=document.getElementById('crmConnectionStatus'), link=document.getElementById('crmSheetLink');
      if(!status||!link)return;
      const ready=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(c.endpoint||'');
      status.textContent=ready?'Biểu mẫu dự án đang tạm tắt; URL tiếp nhận vẫn được lưu.':'Biểu mẫu dự án đang tạm tắt — CRM chưa kích hoạt.';
      if(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]+(?:\/edit)?\/?$/.test(c.crmUrl||'')){link.href=c.crmUrl;link.hidden=false;}
    }).catch(()=>{const el=document.getElementById('crmConnectionStatus');if(el)el.textContent='Không đọc được cấu hình CRM.';});
  }

  const renderers = {
    brand: renderBrand,
    about: renderAbout,
    projects: renderProjects,
    service: renderService,
    media: renderMedia,
    news: renderNews,
    contact: renderContact,
    layout: renderLayout,
    crm: renderCRM,
    backup: renderBackup
  };

  function renderPanel() {
    for (const box of qa('[data-visible]', tabs)) {
      box.checked = config.sectionVisibility?.[box.dataset.visible] !== false;
    }
    editor.innerHTML = renderers[activePanel]?.() || renderBrand();
    if (activePanel === 'crm') loadCRMPanel();
    bindImageDropZones();
  }

  function setDirty(value = true) {
    dirty = value;
    status.textContent = value ? 'Có thay đổi chưa lưu' : 'Đã lưu';
    status.style.color = value ? '#efbf83' : '';
  }

  function normalizeWorkingConfig() {
    config = DreameseStore.normalizeV06(config, window.DREAMESE_DEFAULT_CONFIG);
    return config;
  }

  function updateManagerBrandChrome() {
    if (!config?.brand) return;
    const brandName = String(config.brand.name || 'Website').trim() || 'Website';
    const browserTitle = String(config.brand.browserTitle || brandName).trim() || brandName;
    const favicon = String(config.brand.favicon || config.brand.logo || '').trim();

    document.title = `${browserTitle} — Site Manager`;
    const productName = q('#managerProductName');
    if (productName) productName.textContent = `${brandName} Site Manager`;
    const sidebarLogo = q('#managerSidebarLogo');
    if (sidebarLogo && favicon) sidebarLogo.src = config.brand.logo || favicon;
    const managerFavicon = q('#managerFavicon');
    if (managerFavicon && favicon) managerFavicon.href = favicon;
  }

  function syncPreview() {
    window.clearTimeout(previewTimer);
    previewTimer = window.setTimeout(() => {
      preview.contentWindow?.postMessage({ type: 'DREAMESE_PREVIEW_CONFIG', config }, location.origin);
    }, 90);
  }

  function showToast(message) {
    let toast = q('.toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 1800);
  }

  async function handleImageFile(file, path) {
    if (!file || !file.type.startsWith('image/')) {
      showToast('Vui lòng chọn đúng file hình ảnh.');
      return;
    }
    const openItems = captureOpenItems();
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const previousValue = getPath(config, path);
    setPath(config, path, dataUrl);
    syncDesktopValueToMobile(path, previousValue, dataUrl);
    if (path === 'brand.logo') setPath(config, 'brand.mobile.logo', dataUrl);
    setDirty();
    renderPanelPreservingOpen(openItems);
    syncPreview();
  }

  function bindImageDropZones() {
    qa('[data-drop-image-path]', editor).forEach((zone) => {
      const path = zone.dataset.dropImagePath;
      zone.addEventListener('click', () => q(`[data-image-path="${CSS.escape(path)}"]`, editor)?.click());
      zone.addEventListener('dragover', (event) => {
        event.preventDefault();
        zone.classList.add('is-dragging');
      });
      zone.addEventListener('dragleave', () => zone.classList.remove('is-dragging'));
      zone.addEventListener('drop', (event) => {
        event.preventDefault();
        zone.classList.remove('is-dragging');
        handleImageFile(event.dataTransfer.files?.[0], path);
      });
    });
  }

  function captureOpenItems() {
    const openItems = new Set();
    qa('[data-project-reorder-item]', editor).forEach((details) => {
      if (!details.open) return;
      const array = getPath(config, details.dataset.arrayPath || '');
      const item = Array.isArray(array) ? array[Number(details.dataset.index)] : null;
      if (item && typeof item === 'object') openItems.add(item);
    });
    return openItems;
  }

  function renderPanelPreservingOpen(openItems = captureOpenItems()) {
    preservedOpenItemsAfterReorder = openItems;
    renderPanel();
    preservedOpenItemsAfterReorder = null;
  }

  function clearProjectDragState() {
    window.clearTimeout(dragPressTimer);
    dragPressTimer = 0;
    qa('[data-project-reorder-item]', editor).forEach((item) => {
      item.classList.remove('is-dragging', 'is-drag-ready', 'drag-before', 'drag-after');
    });
    draggedProjectIndex = null;
    draggedProjectArrayPath = '';
    draggedProjectElement = null;
    dragProjectMoved = false;
    dragProjectTargetIndex = null;
    dragProjectPlaceAfter = false;
    dragProjectArmed = false;
    dragProjectPointerId = null;
    dragProjectPointerType = '';
    dragProjectGestureScrolling = false;
  }

  function reorderProject(arrayPath, sourceIndex, targetIndex, placeAfter) {
    const array = getPath(config, arrayPath);
    if (!Array.isArray(array)) return;
    if (sourceIndex < 0 || sourceIndex >= array.length || targetIndex < 0 || targetIndex >= array.length) return;

    // Ghi nhớ chính xác các thẻ đang mở trước khi kéo. Sau khi đổi thứ tự,
    // trạng thái mở/đóng được phục hồi theo chính đối tượng dữ liệu, không theo vị trí.
    // Vì vậy thao tác sắp xếp không thể tự mở thẻ đầu tiên hoặc đóng thẻ đang chỉnh.
    const openItems = captureOpenItems();

    let insertionIndex = targetIndex + (placeAfter ? 1 : 0);
    const [movedItem] = array.splice(sourceIndex, 1);
    if (sourceIndex < insertionIndex) insertionIndex -= 1;
    insertionIndex = clampNumber(insertionIndex, 0, array.length);
    array.splice(insertionIndex, 0, movedItem);

    if (insertionIndex === sourceIndex) {
      clearProjectDragState();
      return;
    }

    clearProjectDragState();
    setDirty();
    renderPanelPreservingOpen(openItems);
    syncPreview();
    showToast(`Đã chuyển mục sang vị trí ${insertionIndex + 1}.`);
  }

  function clampNumber(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function moveItem(arrayPath, index, direction) {
    const array = getPath(config, arrayPath);
    const nextIndex = direction === 'up' ? index - 1 : index + 1;
    if (!Array.isArray(array) || nextIndex < 0 || nextIndex >= array.length) return;
    const openItems = captureOpenItems();
    [array[index], array[nextIndex]] = [array[nextIndex], array[index]];
    setDirty();
    renderPanelPreservingOpen(openItems);
    syncPreview();
  }

  function inferDefaultGitHubRepository() {
    const hostname = String(window.location.hostname || '').toLowerCase();
    const pathParts = String(window.location.pathname || '').split('/').filter(Boolean);
    if (hostname.endsWith('.github.io') && pathParts[0]) {
      return `${hostname.replace(/\.github\.io$/, '')}/${pathParts[0]}`;
    }
    return 'dreamese/temp_site';
  }

  function readGitHubSettings() {
    try {
      const value = JSON.parse(localStorage.getItem(GITHUB_SETTINGS_KEY) || 'null');
      return value && typeof value === 'object' ? value : {};
    } catch {
      return {};
    }
  }

  function parseRepositoryName(value) {
    const cleanValue = String(value || '')
      .trim()
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '');
    const parts = cleanValue.split('/').filter(Boolean);
    if (parts.length !== 2) throw new Error('Repository phải có dạng tài-khoản/tên-repository.');
    return { owner: parts[0], repo: parts[1] };
  }

  async function getGitHubConnection() {
    const saved = readGitHubSettings();
    const repositoryInput = window.prompt(
      'Repository đang chứa website (dạng tài-khoản/repository):',
      saved.repository || DEFAULT_GITHUB_REPOSITORY
    );
    if (repositoryInput === null) throw new DOMException('Đã hủy xuất bản.', 'AbortError');

    const repository = parseRepositoryName(repositoryInput);
    localStorage.setItem(GITHUB_SETTINGS_KEY, JSON.stringify({
      repository: `${repository.owner}/${repository.repo}`
    }));

    const token = await new Promise(resolve=>{
      const box=document.createElement('dialog');
      box.className='authStudio';
      box.innerHTML='<form method="dialog"><h3>Xuất bản lên GitHub</h3><strong></strong><p>Nhập token giới hạn cho kho này với quyền Contents đọc và ghi. Chỉ dùng trong lần xuất bản này.</p><input type="password" autocomplete="off" aria-label="GitHub token" required autofocus><button value="send" class="primary-button">Xuất bản</button><button formnovalidate value="cancel" class="ghost-button">Hủy</button></form>';
      box.querySelector('strong').textContent=repository.owner+'/'+repository.repo;
      document.body.append(box);
      box.onclose=()=>{
        resolve(box.returnValue==='send'?box.querySelector('input').value.trim():'');
        box.remove();
      };
      box.showModal();
    });
    if (!token) throw new DOMException('Chưa nhập GitHub token.', 'AbortError');
    sessionStorage.removeItem(GITHUB_TOKEN_SESSION_KEY);

    status.textContent = 'Đang kiểm tra kết nối GitHub…';
    const repositoryInfo = await githubRequest(
      `https://api.github.com/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.repo)}`,
      { token }
    );

    return {
      ...repository,
      token,
      branch: repositoryInfo.default_branch || 'main'
    };
  }

  async function githubRequest(url, {
    token,
    method = 'GET',
    body = null,
    allowNotFound = false
  } = {}) {
    const response = await fetch(url, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': GITHUB_API_VERSION,
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });

    if (allowNotFound && response.status === 404) return null;

    const responseText = await response.text();
    let responseData = null;
    if (responseText) {
      try { responseData = JSON.parse(responseText); }
      catch { responseData = responseText; }
    }

    if (!response.ok) {
      const detail = responseData?.message || responseData || response.statusText;
      const error = new Error(`GitHub ${response.status}: ${detail}`);
      error.status = response.status;
      throw error;
    }
    return responseData;
  }

  function bytesToBase64(bytes) {
    const chunkSize = 0x8000;
    let binary = '';
    for (let index = 0; index < bytes.length; index += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
    }
    return btoa(binary);
  }

  function textToBase64(text) {
    return bytesToBase64(new TextEncoder().encode(String(text || '')));
  }

  function dataUrlToBase64(dataUrl) {
    const match = String(dataUrl || '').match(/^data:([^;,]+)(;base64)?,([\s\S]*)$/i);
    if (!match) throw new Error('Không thể đọc dữ liệu hình ảnh.');
    if (match[2]) return match[3].replace(/\s/g, '');
    return textToBase64(decodeURIComponent(match[3]));
  }

  function imageExtensionFromDataUrl(dataUrl) {
    const mime = String(dataUrl || '').match(/^data:([^;,]+)/i)?.[1]?.toLowerCase() || '';
    const extensions = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/svg+xml': 'svg',
      'image/avif': 'avif',
      'image/bmp': 'bmp'
    };
    return extensions[mime] || 'png';
  }

  async function shortHash(value) {
    if (window.crypto?.subtle) {
      const digest = await window.crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(String(value || ''))
      );
      return [...new Uint8Array(digest)]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 24);
    }

    let hash = 2166136261;
    const text = String(value || '');
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return Math.abs(hash >>> 0).toString(16).padStart(8, '0');
  }

  async function preparePublishedConfig(sourceConfig) {
    const publishedConfig = DreameseStore.clone(sourceConfig);
    const uploadMap = new Map();

    async function visit(value, parent, key) {
      if (typeof value === 'string' && /^data:image\//i.test(value)) {
        let upload = uploadMap.get(value);
        if (!upload) {
          const fileName = `${await shortHash(value)}.${imageExtensionFromDataUrl(value)}`;
          upload = {
            path: `${GITHUB_UPLOAD_DIRECTORY}/${fileName}`,
            contentBase64: dataUrlToBase64(value),
            skipIfExists: true
          };
          uploadMap.set(value, upload);
        }
        parent[key] = upload.path;
        return;
      }

      if (Array.isArray(value)) {
        for (let index = 0; index < value.length; index += 1) {
          await visit(value[index], value, index);
        }
        return;
      }

      if (value && typeof value === 'object') {
        for (const childKey of Object.keys(value)) {
          await visit(value[childKey], value, childKey);
        }
      }
    }

    await visit(publishedConfig, { root: publishedConfig }, 'root');
    return { publishedConfig, uploads: [...uploadMap.values()] };
  }

  function base64ToBytes(base64) {
    const binary = atob(String(base64 || '').replace(/\s/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  }

  function normalizeBackupPath(path) {
    return String(path || '')
      .replace(/\\/g, '/')
      .replace(/^\.\//, '')
      .replace(/^\/+/, '')
      .split('/')
      .filter((part) => part && part !== '.' && part !== '..')
      .join('/');
  }

  function localAssetPath(value) {
    const raw = String(value || '').trim();
    if (!raw || /^(?:data:|blob:|mailto:|tel:|javascript:|#)/i.test(raw)) return '';

    const isBackupAsset = (path) => /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp|woff2?|ttf|otf|mp4|webm|mov)$/i.test(path);

    try {
      const resolved = new URL(raw, window.location.href);
      const rootUrl = new URL('./', window.location.href);
      if (resolved.origin !== rootUrl.origin || !resolved.pathname.startsWith(rootUrl.pathname)) return '';
      const relative = decodeURIComponent(resolved.pathname.slice(rootUrl.pathname.length));
      const normalized = normalizeBackupPath(relative);
      return isBackupAsset(normalized) ? normalized : '';
    } catch {
      const normalized = normalizeBackupPath(raw.split(/[?#]/)[0]);
      return isBackupAsset(normalized) ? normalized : '';
    }
  }

  function collectLocalAssetPaths(value, results = new Set()) {
    if (typeof value === 'string') {
      const path = localAssetPath(value);
      if (path) results.add(path);
      return results;
    }
    if (Array.isArray(value)) {
      value.forEach((item) => collectLocalAssetPaths(item, results));
      return results;
    }
    if (value && typeof value === 'object') {
      Object.values(value).forEach((item) => collectLocalAssetPaths(item, results));
    }
    return results;
  }

  async function readDirectoryHandleBytes(rootHandle, path) {
    const parts = normalizeBackupPath(path).split('/').filter(Boolean);
    if (!parts.length) throw new Error('Đường dẫn file không hợp lệ.');
    let directory = rootHandle;
    for (let index = 0; index < parts.length - 1; index += 1) {
      directory = await directory.getDirectoryHandle(parts[index]);
    }
    const fileHandle = await directory.getFileHandle(parts.at(-1));
    const file = await fileHandle.getFile();
    return new Uint8Array(await file.arrayBuffer());
  }

  function chooseBackupFolderFiles() {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.multiple = true;
      input.setAttribute('webkitdirectory', '');
      input.style.display = 'none';
      document.body.appendChild(input);

      const cleanup = () => input.remove();
      input.addEventListener('cancel', () => {
        cleanup();
        reject(new DOMException('Đã hủy chọn thư mục.', 'AbortError'));
      }, { once: true });
      input.addEventListener('change', () => {
        const selectedFiles = [...(input.files || [])];
        cleanup();
        if (!selectedFiles.length) {
          reject(new DOMException('Đã hủy chọn thư mục.', 'AbortError'));
          return;
        }
        const rootName = String(selectedFiles[0].webkitRelativePath || '').split('/')[0];
        const files = new Map();
        selectedFiles.forEach((file) => {
          const relative = String(file.webkitRelativePath || file.name).replace(`${rootName}/`, '');
          files.set(normalizeBackupPath(relative), file);
        });
        resolve({ kind: 'file-map', files });
      }, { once: true });
      input.click();
    });
  }

  async function chooseLocalBackupSource() {
    if (backupSourceDirectoryHandle) return { kind: 'directory-handle', handle: backupSourceDirectoryHandle };

    if (typeof window.showDirectoryPicker === 'function') {
      try {
        const handle = await window.showDirectoryPicker({ id: 'chapter-site-backup', mode: 'read' });
        await readDirectoryHandleBytes(handle, 'index.html');
        await readDirectoryHandleBytes(handle, 'manager.html');
        backupSourceDirectoryHandle = handle;
        return { kind: 'directory-handle', handle };
      } catch (error) {
        if (error?.name === 'AbortError') throw error;
        console.warn('Không thể dùng trình chọn thư mục trực tiếp, chuyển sang chế độ chọn thư mục dự phòng.', error);
      }
    }

    const source = await chooseBackupFolderFiles();
    if (!source.files.has('index.html') || !source.files.has('manager.html')) {
      throw new Error('Vui lòng chọn đúng thư mục website đang chứa index.html và manager.html.');
    }
    return source;
  }

  async function fetchBackupBytes(path, required = true, source = null) {
    const cleanPath = normalizeBackupPath(path);
    try {
      if (source?.kind === 'directory-handle') {
        return await readDirectoryHandleBytes(source.handle, cleanPath);
      }
      if (source?.kind === 'file-map') {
        const file = source.files.get(cleanPath);
        if (!file) throw new Error('Không tìm thấy trong thư mục đã chọn');
        return new Uint8Array(await file.arrayBuffer());
      }
      const separator = cleanPath.includes('?') ? '&' : '?';
      const response = await fetch(`${cleanPath}${separator}backup=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      if (required) throw new Error(`Không thể đọc ${cleanPath}: ${error?.message || error}`);
      console.warn(`Bỏ qua file không tồn tại trong bản sao lưu: ${cleanPath}`, error);
      return null;
    }
  }

  function concatBytes(parts) {
    const length = parts.reduce((total, part) => total + part.length, 0);
    const output = new Uint8Array(length);
    let offset = 0;
    parts.forEach((part) => {
      output.set(part, offset);
      offset += part.length;
    });
    return output;
  }

  const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let number = 0; number < 256; number += 1) {
      let value = number;
      for (let bit = 0; bit < 8; bit += 1) {
        value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
      }
      table[number] = value >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let index = 0; index < bytes.length; index += 1) {
      crc = CRC32_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function dosDateTime(date = new Date()) {
    const year = Math.max(1980, date.getFullYear());
    const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
    const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
    return { dosTime, dosDate };
  }

  function createZipArchive(fileEntries) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    const createdAt = dosDateTime();
    let offset = 0;

    fileEntries.forEach(({ path, bytes }) => {
      const cleanPath = normalizeBackupPath(path);
      if (!cleanPath) return;
      const nameBytes = encoder.encode(cleanPath);
      const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
      const checksum = crc32(data);

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const localView = new DataView(localHeader.buffer);
      localView.setUint32(0, 0x04034b50, true);
      localView.setUint16(4, 20, true);
      localView.setUint16(6, 0x0800, true);
      localView.setUint16(8, 0, true);
      localView.setUint16(10, createdAt.dosTime, true);
      localView.setUint16(12, createdAt.dosDate, true);
      localView.setUint32(14, checksum, true);
      localView.setUint32(18, data.length, true);
      localView.setUint32(22, data.length, true);
      localView.setUint16(26, nameBytes.length, true);
      localView.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);
      localParts.push(localHeader, data);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const centralView = new DataView(centralHeader.buffer);
      centralView.setUint32(0, 0x02014b50, true);
      centralView.setUint16(4, 20, true);
      centralView.setUint16(6, 20, true);
      centralView.setUint16(8, 0x0800, true);
      centralView.setUint16(10, 0, true);
      centralView.setUint16(12, createdAt.dosTime, true);
      centralView.setUint16(14, createdAt.dosDate, true);
      centralView.setUint32(16, checksum, true);
      centralView.setUint32(20, data.length, true);
      centralView.setUint32(24, data.length, true);
      centralView.setUint16(28, nameBytes.length, true);
      centralView.setUint16(30, 0, true);
      centralView.setUint16(32, 0, true);
      centralView.setUint16(34, 0, true);
      centralView.setUint16(36, 0, true);
      centralView.setUint32(38, 0, true);
      centralView.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);
      centralParts.push(centralHeader);

      offset += localHeader.length + data.length;
    });

    const centralDirectory = concatBytes(centralParts);
    const endRecord = new Uint8Array(22);
    const endView = new DataView(endRecord.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(4, 0, true);
    endView.setUint16(6, 0, true);
    endView.setUint16(8, centralParts.length, true);
    endView.setUint16(10, centralParts.length, true);
    endView.setUint32(12, centralDirectory.length, true);
    endView.setUint32(16, offset, true);
    endView.setUint16(20, 0, true);

    return concatBytes([...localParts, centralDirectory, endRecord]);
  }

  function downloadBytes(bytes, filename, type = 'application/octet-stream') {
    const blob = new Blob([bytes], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function backupFileName() {
    const date = new Date();
    const stamp = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
      '-',
      String(date.getHours()).padStart(2, '0'),
      String(date.getMinutes()).padStart(2, '0')
    ].join('');
    return `chapter_site-v0.7.3-backup-${stamp}.zip`;
  }

  async function exportWebsiteBackup() {
    if (backupExportInProgress) return;
    backupExportInProgress = true;
    const buttons = [q('#exportConfig'), ...qa('[data-backup-action="export-site"]')].filter(Boolean);
    const labels = buttons.map((button) => button.textContent);
    buttons.forEach((button) => {
      button.disabled = true;
      button.textContent = 'Đang tạo…';
    });

    try {
      let backupSource = null;
      if (window.location.protocol === 'file:') {
        status.textContent = 'Chọn thư mục website đang mở…';
        backupSource = await chooseLocalBackupSource();
      }

      status.textContent = 'Đang chuẩn bị bộ website…';
      normalizeWorkingConfig();
      const prepared = await preparePublishedConfig(config);
      const files = new Map();
      const requiredSourceFiles = [
        'index.html',
        'manager.html',
        'css/site.css',
        'css/manager.css','css/studio-fonts.css',
        'js/site.js','js/social-links.js',
        'js/store.js',
        'js/manager.js','js/blog-previews.js','CSS/Project-Site.css','JS/Project-Site.js','css/service-journey.css','js/service-journey.js'
      ];

      for(const item of [...config.projects,...config.service.items]){
        if (safePage(item.href)&&!pages[item.href]&&!requiredSourceFiles.includes(item.href))requiredSourceFiles.push(item.href);
      }
      for (let index = 0; index < requiredSourceFiles.length; index += 1) {
        const path = requiredSourceFiles[index];
        status.textContent = `Đang sao lưu ${index + 1}/${requiredSourceFiles.length}: ${path}`;
        files.set(path, await fetchBackupBytes(path, true, backupSource));
      }

      for (const [path,page] of Object.entries(pages)){
        if(linked(path)&&safePage(path))files.set(path,new TextEncoder().encode(page.html));
      }
      const configJson = JSON.stringify(prepared.publishedConfig, null, 2);
      files.set('site-config.json', new TextEncoder().encode(configJson));
      files.set('js/default-data.js', new TextEncoder().encode(`window.DREAMESE_DEFAULT_CONFIG = ${configJson};\n`));

      prepared.uploads.forEach((upload) => {
        files.set(normalizeBackupPath(upload.path), base64ToBytes(upload.contentBase64));
      });

      const assetPaths = collectLocalAssetPaths(prepared.publishedConfig);
      [
        'assets/logo/temp-mark.png',
        'assets/logo/temp-mark-dark.png',
        'css/Fonts/UTM_Caviar.ttf',
        'css/fonts/UTM_Charlotte.ttf',
        'css/fonts/UTM_Avo.ttf',
        'css/fonts/UTM_God_WordR.ttf'
      ].forEach((path) => assetPaths.add(path));

      let assetIndex = 0;
      for (const path of assetPaths) {
        assetIndex += 1;
        if (files.has(path)) continue;
        status.textContent = `Đang sao lưu hình ảnh ${assetIndex}/${assetPaths.size}: ${path}`;
        const bytes = await fetchBackupBytes(path, false, backupSource);
        if (bytes) files.set(path, bytes);
      }

      const zipBytes = createZipArchive([...files.entries()].map(([path, bytes]) => ({ path, bytes })));
      downloadBytes(zipBytes, backupFileName(), 'application/zip');
      status.textContent = `Đã xuất bộ website gồm ${files.size} file.`;
      showToast('Đã xuất bộ HTML, CSS, JS và hình ảnh.');
    } catch (error) {
      if (error?.name === 'AbortError') {
        status.textContent = 'Đã hủy sao lưu.';
        showToast('Đã hủy sao lưu.');
      } else {
        console.error(error);
        status.textContent = `Không thể tạo bản sao lưu: ${error?.message || error}`;
        showToast('Xuất bộ website thất bại.');
      }
    } finally {
      backupExportInProgress = false;
      buttons.forEach((button, index) => {
        button.disabled = false;
        button.textContent = labels[index];
      });
    }
  }

  const fonts = ['Arial','Georgia','Tahoma','Verdana','Times New Roman','UTM Charlotte','UTM Avo','UTM Caviar','UTM God Word'];
  const fontOptions = ['',...fonts].map(value=>({value,label:value||'Theo thiết kế'}));
  let pages = {}, baseline;
  const linked = path => [...config.projects,...config.service.items].some(item=>item.href===path);
  const safePage = name => /^[a-z0-9_-]+\.html$/i.test(name) && !/^(manager|index|404)\./i.test(name);
  async function source(path) {
    const response = await fetch(path,{cache:'no-store'});
    if(!response.ok) throw Error('Không tải được '+path);
    return response.text();
  }
  function draftDB(value) {
    return new Promise((resolve,reject)=>{
      const db = indexedDB.open('dreamese-studio-v1',1);
      db.onupgradeneeded=()=>db.result.createObjectStore('draft');
      db.onerror=()=>reject(db.error);
      db.onsuccess=()=>{
        const tx=db.result.transaction('draft',value===undefined?'readonly':'readwrite');
        const table=tx.objectStore('draft');
        const op=value===undefined?table.get(location.pathname):table.put(value,location.pathname);
        tx.oncomplete=()=>resolve(op.result);
        tx.onabort=()=>reject(tx.error);
        db.result.close();
      };
    });
  }
  async function saveDraft(){
    await draftDB({config,pages,baseline});
    setDirty(false);
    status.textContent='Đã lưu nháp trên máy này';
  }
  q('#draft').onclick=()=>saveDraft().catch(e=>alert(e.message));
  editor.addEventListener('click',async e=>{
    const btn=e.target.closest('[data-sub],#createPage');
    if (!btn) return;
    btn.disabled=true;
    try {
      const fresh=btn.id==='createPage';
      const item=fresh?{...templates.project,title:'',image:'',subtitle:'',category:'',description:'',chapter:String(config.projects.length+1).padStart(2,'0')}:getPath(config,btn.dataset.sub);
      const creating=!item.href||item.href==='#';
      if(creating&&!fresh&&!btn.dataset.sub.startsWith('projects.')) throw Error('Chưa có đường dẫn Process.');
      const name=creating?prompt('Tên dự án mới',item.title)?.trim():item.title;
      if(creating&&!name) return;
      let path=item.href;
      if(creating){
        let slug=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'');
        slug=prompt('Tên tệp trang con, dùng chữ không dấu, số, - hoặc _',slug)?.trim();
        if(!slug) return;
        path=slug.replace(/\.html$/i,'')+'.html';
        if(linked(path)||pages[path]) throw Error('Tên trang đã dùng.');
      }
      if(!safePage(path)) throw Error('Chỉ hỗ trợ tệp HTML trong thư mục gốc của website.');
      const original=pages[path]?.original ?? (creating?'':await source(path));
      const doc=new DOMParser().parseFromString(pages[path]?.html||original||await source('SimplePC.html'),'text/html');
      const one=s=>doc.querySelector(s);
      if(!one('.story-content,.journey-intro')) throw Error('Trang này chưa dùng mẫu dự án hoặc Process.');
      if(creating){
        one('a[href^="bim/"]')?.closest('li').remove();
        one('h1').textContent=name;
        doc.title=name+' – Dreamese Studio';
        one('.project-slogan').textContent=item.subtitle||'';
        one('.story-text').replaceChildren(doc.createElement('p'));
        one('.story-text p').textContent=item.description||'';
        one('.project-content > p')?.remove();
        one('.project-meta').innerHTML='<span>Loại hình</span><span>Quy mô</span><span>Diện tích</span>';
        one('.project-meta span').textContent=item.category||'Loại hình';
        one('.story-bg').removeAttribute('style');
        one('#galleryTrack').innerHTML='<div class="gallery-page"></div>';
        one('.project-contact')?.remove();
        doc.querySelectorAll('nav a[href="#contact"]').forEach(link=>link.setAttribute('href','index.html#contact'));
      }
      editSub(doc,path,original,creating,item,fresh);
    } catch(err){alert(err.message)} finally{btn.disabled=false}
  });

  function editSub(doc,path,original,creating,item,fresh){
    const one=s=>doc.querySelector(s), all=s=>Array.from(doc.querySelectorAll(s));
    const modal=document.createElement('dialog');
    modal.className='studio';
    modal.innerHTML='<header><strong></strong><button id="phone">Mobile</button><button id="cancelSub">Hủy</button><button class="primary-button" id="applySub">Áp dụng</button></header><div class="desk"><aside></aside><div class="canvas"><iframe sandbox="allow-scripts" title="Xem thử trang con"></iframe></div></div>';
    document.body.append(modal);
    const ui=s=>modal.querySelector(s), frame=ui('iframe'), panel=ui('aside');
    ui('strong').textContent=path;
    modal.onclose=()=>modal.remove();
    ui('#cancelSub').onclick=()=>modal.close();
    ui('#phone').onclick=e=>{
      const mobile=frame.classList.toggle('phone');
      e.target.textContent=mobile?'Desktop':'Mobile';
    };
    const html=()=>'<!DOCTYPE html>\n'+doc.documentElement.outerHTML;
    let timer;
    function update(){
      clearTimeout(timer);
      timer=setTimeout(()=>{
        const selected=panel.querySelector('.render-caption:focus')?.closest('.asset')?.galleryImage;
        if(selected)selected.dataset.previewCaption='true';
        frame.srcdoc=html();
        if(selected)delete selected.dataset.previewCaption;
      },350);
    }
    function el(tag,parent,label){
      const node=document.createElement(tag);
      parent.append(node);
      if(label) node.textContent=label;
      return node;
    }
    function group(label,open=false){
      const d=el('details',panel);
      el('summary',d,label);
      d.open=open;
      return d;
    }
    function control(parent,label,value,change,tag='input'){
      const wrap=el('label',parent,label);
      const input=el(tag,wrap);
      input.value=value||'';
      input.oninput=()=>{change(input.value);update()};
      return input;
    }
    function action(parent,label,fn){
      const button=el('button',parent,label);
      button.onclick=()=>{fn();update()};
    }
    let busy=0;
    function upload(parent,multiple,fn){
      const picker=el('input',parent);
      picker.type='file';
      picker.accept='image/png,image/jpeg,image/webp,image/avif';
      picker.multiple=multiple;
      picker.onchange=async()=>{
        busy++;
        ui('#applySub').disabled=true;
        try{
          for(const file of picker.files){
            if(!/^image\/(png|jpeg|webp|avif)$/.test(file.type)||file.size>12*1024*1024) throw Error('Chọn ảnh PNG, JPG, WebP hoặc AVIF tối đa 12 MB mỗi ảnh.');
            const data=await new Promise((ok,fail)=>{
              const reader=new FileReader();
              reader.onload=()=>ok(reader.result);
              reader.onerror=()=>fail(reader.error);
              reader.readAsDataURL(file);
            });
            fn(data);
          }
          update();
        }catch(err){alert(err.message)}finally{picker.value='';ui('#applySub').disabled=!!(--busy)}
      };
      return picker;
    }
    function media(parent,label,value,change){
      const box=el('div',parent);
      box.className='asset';
      const thumb=el('img',box);
      thumb.loading='lazy';
      function show(v){thumb.hidden=!v;if(v)thumb.src=v}
      show(value);
      const inp=control(box,label,value.startsWith('data:')?'':value,v=>{
        v=v.trim();
        if(/^(?!https?:)[a-z]+:|["'<>\\]/i.test(v))return;
        show(v);change(v);
      });
      inp.placeholder='Đường dẫn ảnh hoặc chọn tệp';
      upload(box,false,v=>{inp.value='';show(v);change(v)});
      return box;
    }
    const info=group('Thông tin trang',true);
    control(info,'Tiêu đề tab',doc.title,v=>doc.title=v);
    const hero=one('.story-bg');
    let cover=hero?.style.backgroundImage.match(/url\(["']?(.*?)["']?\)/)?.[1]||'';
    if(hero){
      function setCover(v){
        cover=v;
        hero.style.backgroundImage=v?'linear-gradient(#0003,#000b),url("'+v+'")':'none';
      }
      if(creating)setCover(item.image);
      media(info,'Ảnh bìa',cover,setCover);
      const y=control(info,'Vị trí dọc ảnh bìa (%)',hero.dataset.heroPositionY||50,v=>{
        hero.dataset.heroPositionY=v;
        hero.style.setProperty('background-position','center '+v+'%','important');
      });
      y.type='range';
    }
    const copy=group('Nội dung',true);
    if(creating)el('p',copy,'Điền tên, loại hình, quy mô và diện tích. Ảnh bìa sẽ dùng cho thẻ dự án.');
    const metaLabels=['Loại hình','Quy mô','Diện tích'];
    const story=one('.story-text');
    function storyField(){
      const paragraphs=()=>Array.from(story.querySelectorAll(':scope > p'));
      const old=paragraphs();
      const value=old.length ? old.map(p=>p.textContent.trim()).join('\n') : story.textContent.trim();
      const input=control(copy,'Mô tả dự án',value,text=>{
        const previous=paragraphs();
        const lines=text ? text.split('\n') : [];
        story.replaceChildren(...lines.map((line,index)=>{
          const p=previous[index] || doc.createElement('p');
          if(!previous[index]){
            const style=(previous.at(-1)||one('.project-slogan'))?.style;
            p.style.fontFamily=style?.fontFamily||'';
            p.style.fontSize=style?.fontSize||'';
          }
          p.textContent=line;
          if(!line.trim()) p.append(doc.createElement('br'));
          return p;
        }));
      },'textarea');
      input.rows=14;
      input.className='story-editor';
      input.placeholder='Nhập mô tả dự án…';
      el('small',input.parentElement,'Nhấn Enter để tạo đoạn mới. Nhấn Enter hai lần để chừa một dòng trống.');
    }
    const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);
    let n;
    while((n=walker.nextNode())){
      if(n===story){storyField();continue}
      if(n.nodeType!==Node.TEXT_NODE || story?.contains(n))continue;
      const node=n,p=node.parentElement;
      if(!p.closest('.story-content,.project-content,.project-contact,main,.journey-intro,.milestone,dialog')||p.closest('button.nav-btn,script,style,svg')||!node.textContent.trim())continue;
      const label=creating&&p.matches('.project-meta span')?metaLabels[all('.project-meta span').indexOf(p)]:p.matches('h1,h2,h3')?'Tiêu đề':p.closest('dialog')?'Chi tiết':p.matches('strong')?'Nhãn':'Nội dung';
      control(copy,label,node.textContent.trim(),v=>node.textContent=' '+v+' ',node.length>70?'textarea':'input');
    }
    for(const p of all('.project-slogan')){
      if(!p.textContent.trim())control(copy,'Slogan','',v=>p.textContent=v);
    }
    if (!one('link[href^="css/studio-fonts.css"]')) {
      const sheet=doc.createElement('link');
      sheet.rel='stylesheet';
      sheet.setAttribute('href','css/studio-fonts.css?v=1');
      doc.head.append(sheet);
    }
    const design=group('Font chữ và kích thước');
    for(const [label,selector] of [['Tiêu đề','h1,h2,h3'],['Nội dung','p,.project-meta,.project-meta span,.project-meta strong']]){
      const nodes=all(selector);
      const sel=control(design,'Font '+label,'',v=>all(selector).forEach(a=>a.style.fontFamily=v),'select');
      for(const {label,value} of fontOptions) sel.add(new Option(label,value));
      const current=nodes[0]?.style.fontFamily.replaceAll('"','')||'';
      sel.value=({God:'UTM God Word',Avo:'UTM Avo'})[current]||current;
      const size=control(design,label+' (px)',parseFloat(nodes[0]?.style.fontSize),v=>all(selector).forEach(a=>a.style.fontSize=v?Math.min(120,Math.max(8,+v))+'px':''));
      size.type='number';size.min=8;size.max=120;
    }
    const imgs=()=>all('.gallery-page img,.milestone img,.intro-art,dialog img').filter(a=>!a.closest('.studio'));
    const width=control(design,hero?'Chiều rộng ảnh album mong muốn (px)':'Chiều rộng ảnh (%)',hero?one('#galleryTrack').dataset.imageWidth:parseFloat(imgs()[0]?.style.width),v=>{
      if(hero){
        one('#galleryTrack').dataset.imageWidth=v?Math.max(60,Math.min(1600,+v)):'';
        one('script[src*="Project-Site.js"]').src='JS/Project-Site.js?v=no-form-20261228';
        return;
      }
      for(const img of imgs())img.style.setProperty('width',v?Math.min(hero?1600:100,Math.max(1,+v))+(hero?'px':'%'):'','important');
    });
    width.type='number';
    const gallery=group(hero?'Album ảnh':'Ảnh quy trình',creating);
    const track=one('#galleryTrack');
    const list=el('div',gallery);
    function renumber(){
      Array.from(list.children).forEach((row,i)=>{
        const grip=row.querySelector('.grip');
        grip.textContent=String(i+1);
        grip.setAttribute('aria-label','Ảnh '+(i+1)+' · '+grip.title);
      });
    }
    const menu=el('div',modal);
    menu.className='album-menu';
    menu.hidden=true;
    let targetRow;
    function move(box,anchor,after){
      if(!anchor||anchor===box)return;
      const method=after?'after':'before';
      anchor[method](box);
      anchor.galleryImage[method](box.galleryImage);
      renumber();
      update();
    }
    for(const bottom of [false,true]){
      const option=el('button',menu,bottom?'↓  Đưa xuống cuối':'↑  Đưa lên đầu');
      option.onclick=()=>{
        menu.hidden=true;
        move(targetRow,bottom?list.lastElementChild:list.firstElementChild,bottom);
        targetRow.scrollIntoView({block:'nearest'});
      };
    }
    modal.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))menu.hidden=true},true);
    panel.addEventListener('scroll',()=>menu.hidden=true);
    modal.addEventListener('cancel',e=>{
      if(!menu.hidden){e.preventDefault();menu.hidden=true}
    });
    function attachGrip(grip,box){
      grip.oncontextmenu=e=>{
        e.preventDefault();
        targetRow=box;
        menu.hidden=false;
        const rect=modal.getBoundingClientRect();
        menu.style.left=Math.max(0,Math.min(e.clientX-rect.left,rect.width-menu.offsetWidth-6))+'px';
        menu.style.top=Math.max(0,Math.min(e.clientY-rect.top,rect.height-menu.offsetHeight-6))+'px';
      };
      grip.onkeydown=e=>{
        if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
        e.preventDefault();
        const anchor={ArrowUp:box.previousElementSibling,ArrowDown:box.nextElementSibling,Home:list.firstElementChild,End:list.lastElementChild}[e.key];
        move(box,anchor,['ArrowDown','End'].includes(e.key));
        grip.focus();
      };
      grip.onpointerdown=e=>{
        if(e.button!==0||!e.isPrimary)return;
        e.preventDefault();
        grip.setPointerCapture(e.pointerId);
        let y=e.clientY,anchor,after,raf,active=false;
        function draw(){
          if(!modal.open)return;
          const bounds=panel.getBoundingClientRect();
          if(y<bounds.top+38)panel.scrollTop-=12;
          if(y>bounds.bottom-38)panel.scrollTop+=12;
          anchor?.classList.remove('mark-before','mark-after');
          const rows=Array.from(list.children).filter(r=>r!==box);
          anchor=rows.find(r=>{
            const rect=r.getBoundingClientRect();
            return y<rect.top+rect.height/2;
          });
          after=!anchor;
          if(after)anchor=rows.at(-1);
          anchor?.classList.add(after?'mark-after':'mark-before');
          raf=requestAnimationFrame(draw);
        }
        grip.onpointermove=ev=>{
          y=ev.clientY;
          if(!active&&Math.abs(y-e.clientY)>3){
            active=true;
            box.classList.add('moving');
            draw();
          }
        };
        const finish=ev=>{
          cancelAnimationFrame(raf);
          grip.onpointermove=grip.onpointerup=grip.onlostpointercapture=null;
          box.classList.remove('moving');
          anchor?.classList.remove('mark-before','mark-after');
          if(active&&ev.type==='pointerup')move(box,anchor,after);
        };
        grip.onpointerup=grip.onlostpointercapture=finish;
      };
    }
    if(track){
      one('script[src*="Project-Site.js"]')?.setAttribute('src','JS/Project-Site.js?v=no-form-20261228');
      one('link[href*="Project-Site.css"]')?.setAttribute('href','CSS/Project-Site.css?v=no-form-20261228');
      const toolbar=el('div',gallery);
      list.before(toolbar);
      const add=el('button',toolbar,'＋ Thêm ảnh');
      const picker=upload(toolbar,true,data=>{
        const img=el('img',all('.gallery-page').at(-1));
        img.src=data;img.loading='lazy';
        row(img);
      });
      picker.style.display='none';
      add.onclick=()=>picker.click();
      el('small',toolbar,'Nhấp để xem lớn · Nhấp đúp hoặc thả ảnh để thay. Kéo số để sắp xếp · Nhấp đúp số để chèn trước ảnh khác · Chuột phải để đưa lên đầu hoặc xuống cuối.');
      toolbar.className='album-tools';
    }
    function row(img){
      const key=img.hasAttribute('data-src')?'data-src':'src';
      if(!track||!img.closest('.gallery-page')){
        media(gallery,img.alt||'Hình ảnh',img.getAttribute(key)||'',v=>img.setAttribute(key,v));
        return;
      }
      const box=el('div',list);
      box.className='asset album-row';
      box.galleryImage=img;
      function button(parent,cls,title,svg){
        const b=el('button',parent);
        b.className=cls;
        b.title=title;
        b.setAttribute('aria-label',title);
        if(svg)b.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="'+svg+'"/></svg>';
        return b;
      }
      const rail=el('div',box);
      rail.className='album-rail';
      const grip=button(rail,'grip','Kéo để di chuyển · Nhấp đúp để chèn trước số khác · Chuột phải để đưa lên đầu hoặc xuống cuối');
      grip.textContent=String(list.childElementCount);
      grip.setAttribute('aria-label','Ảnh '+grip.textContent+' · '+grip.title);
      function insertBeforeNumber(){
        const value=prompt('Chèn ảnh '+grip.textContent+' ngay trước ảnh số bao nhiêu? (1–'+list.childElementCount+')');
        if(value===null)return;
        const n=Number(value);
        if(!Number.isInteger(n)||n<1||n>list.childElementCount){
          alert('Nhập số nguyên từ 1 đến '+list.childElementCount+'.');
          return;
        }
        move(box,list.children[n-1],false);
        box.scrollIntoView({block:'nearest'});
      }
      grip.ondblclick=insertBeforeNumber;
      grip.onclick=e=>{if(e.detail===0)insertBeforeNumber()};
      attachGrip(grip,box);
      button(rail,'trash','Xóa ảnh','M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7').onclick=()=>{
        if(!confirm('Xóa ảnh này và thuyết minh khỏi album?'))return;
        img.remove();box.remove();renumber();update();
      };
      const tile=button(box,'album-tile','Nhấp xem lớn · Nhấp đúp hoặc thả ảnh để thay');
      const thumb=el('img',tile);
      thumb.alt='';thumb.loading='lazy';thumb.draggable=false;
      thumb.onerror=()=>thumb.hidden=true;
      thumb.onload=()=>thumb.hidden=false;
      if(img.getAttribute(key))thumb.src=img.getAttribute(key);
      const picker=upload(box,false,data=>{
        img.setAttribute(key,data);
        if(key==='data-src')img.removeAttribute('src');
        thumb.hidden=false;
        thumb.src=data;
      });
      picker.style.display='none';
      let clickTimer;
      tile.onclick=()=>{
        clearTimeout(clickTimer);
        clickTimer=setTimeout(()=>{
          if(!thumb.naturalWidth||!modal.open)return;
          const zoom=el('dialog',modal);
          zoom.className='album-zoom';
          const large=el('img',zoom);
          large.src=thumb.src;
          large.alt=img.dataset.title||img.alt||'Ảnh dự án';
          el('button',zoom,'×').setAttribute('aria-label','Đóng ảnh');
          zoom.onclick=()=>zoom.close();
          zoom.onclose=()=>zoom.remove();
          zoom.showModal();
        },320);
      };
      tile.ondblclick=()=>{clearTimeout(clickTimer);picker.click()};
      tile.onkeydown=e=>{if(e.key==='Enter'&&e.shiftKey){e.preventDefault();picker.click()}};
      tile.ondragover=e=>{e.preventDefault();tile.classList.add('drop-ready')};
      tile.ondragleave=()=>tile.classList.remove('drop-ready');
      tile.ondrop=e=>{
        e.preventDefault();
        tile.classList.remove('drop-ready');
        if(e.dataTransfer.files.length!==1)return alert('Thả một ảnh để thay ảnh hiện tại.');
        picker.files=e.dataTransfer.files;
        picker.onchange();
      };
      const fields=el('div',box);
      fields.className='album-fields';
      for(const [attr,name,tag] of [['title','Tiêu đề ảnh','input'],['desc','Thuyết minh ảnh','textarea']]){
        const input=el(tag,fields);
        input.className='render-caption';
        input.placeholder=name;
        input.setAttribute('aria-label',name);
        input.value=img.dataset[attr]||'';
        input.oninput=()=>{
          if(input.value.trim())img.dataset[attr]=input.value;
          else delete img.dataset[attr];
          update();
        };
        input.onfocus=update;
      }
    }
    imgs().forEach(row);
    ui('#applySub').onclick=()=>{
      if(creating&&!cover)return alert('Hãy chọn ảnh bìa.');
      if(!one('h1')?.textContent.trim())return alert('Cần có tiêu đề.');
      if(creating&&track&&!imgs().length)el('img',one('.gallery-page')).src=cover;
      if(creating){
        const title=one('h1').textContent.trim();
        const category=one('.project-meta span')?.textContent.trim()||'';
        for(const span of all('.project-meta span')){
          if(metaLabels.includes(span.textContent.trim())||!span.textContent.trim())span.remove();
        }
        Object.assign(item,{title,href:path,image:cover,subtitle:one('.project-slogan').textContent.trim(),category:category==='Loại hình'?'':category});
        delete item.mobile;
        if(fresh)config.projects.push(item);
      }
      for(const p of all('.story-text p'))if(!p.textContent.trim()&&!p.children.length)p.remove();
      pages[path]={original,html:html()};
      modal.close();
      normalizeWorkingConfig();renderPanel();setDirty();syncPreview();
      showToast('Đã áp dụng vào bản làm việc. Chọn Lưu nháp hoặc Xuất bản.');
    };
    modal.showModal();update();
  }

  function dreameseSocialMarkup(html, meta, publicRoot) {
    // Keep all current and future project footers identical to T&T Villa.
    if (/JS\/Project-Site\.js/i.test(html)) {
      const footer = "<footer>\n        <div class=\"footer-left\">\n            <div class=\"footer-logo\">© DREAMESE STUDIO – Architecture &amp; Interior Design</div>\n            <a href=\"mailto:dreamese.studio@gmail.com\" class=\"footer-contact\">dreamese.studio@gmail.com - 09 4363 4758</a>\n        </div>\n    </footer>";
      html = html.replace(/<footer\b[^>]*>[\s\S]*?<\/footer\s*>/i, () => footer);
      html = html.replace(/JS\/Project-Site\.js(?:\?[^"'\s<>]*)?/gi, 'JS/Project-Site.js?v=no-form-20261228');
    }
    const absolute = value => {
      const raw=String(value||'').trim();
      if(!raw)return '';
      const url=new URL(raw,publicRoot);
      if(!['http:','https:'].includes(url.protocol))throw Error('Đường dẫn chia sẻ không hợp lệ.');
      return url.href;
    };
    const props={'og:type':'website','og:site_name':'DREAMESE','og:locale':'vi_VN','og:title':meta.title,'og:description':meta.description,'og:url':absolute(meta.path),'og:image':absolute(meta.image),'og:image:alt':meta.title};
    if(!/<\/head\s*>/i.test(html))throw Error('Trang thiếu thẻ head: '+meta.path);
    const clean=html.replace(/<!-- DREAMESE SOCIAL BEGIN -->[\s\S]*?<!-- DREAMESE SOCIAL END -->\s*/g,'').replace(/<head\b[^>]*>[\s\S]*?<\/head\s*>/i,head=>head.replace(/<meta\b[^>]*\b(?:property|name)\s*=\s*["']og:[^"']+["'][^>]*>\s*/gi,'').replace(/<script\b[^>]*\bsrc\s*=\s*["']js\/social-links\.js(?:\?[^"']*)?["'][^>]*>\s*<\/script>\s*/gi,''));
    const tags=Object.entries(props).filter(([,v])=>v).map(([k,v])=>'  <meta property="'+k+'" content="'+escapeHtml(v)+'">').join('\n');
    return clean.replace(/<\/head\s*>/i,'<!-- DREAMESE SOCIAL BEGIN -->\n'+tags+'\n  <script src="js/social-links.js?v=1" defer></script>\n  <!-- DREAMESE SOCIAL END -->\n</head>');
  }
  async function publishSocialImage(path,publicRoot,uploads){
    if(!path)throw Error('Chưa chọn ảnh xem trước Facebook.');
    const raw=String(path);
    if(/\.(?:jpe?g|png|gif)(?:[?#].*)?$/i.test(raw))return raw;
    const data=uploads.get(raw);
    const url=data?'data:image/'+(/\.webp$/i.test(raw)?'webp':/\.avif$/i.test(raw)?'avif':'png')+';base64,'+data:new URL(raw,publicRoot).href;
    const img=new Image();img.crossOrigin='anonymous';
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Không đọc được ảnh chia sẻ '+raw+'. Hãy chọn JPG/PNG.'));img.src=url;});
    const scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
    const jpeg=canvas.toDataURL('image/jpeg',0.9);const dest=GITHUB_UPLOAD_DIRECTORY+'/social-'+await shortHash(jpeg)+'.jpg';uploads.set(dest,dataUrlToBase64(jpeg));return dest;
  }

  async function publishConfigToGitHub(connection){
    const {token,owner,repo,branch}=connection;
    const base='https://api.github.com/repos/'+encodeURIComponent(owner)+'/'+encodeURIComponent(repo)+'/git/';
    const api=(path,body,method=body?'POST':'GET')=>githubRequest(base+path,{token,body,method});
    const ref='heads/'+encodeURIComponent(branch);
    const head=(await api('ref/'+ref)).object.sha;
    const treeId=(await api('commits/'+head)).tree.sha;
    const root=await api('trees/'+treeId);
    if(root.truncated)throw Error('Không đọc đủ danh sách trang.');
    const entries=new Map(root.tree.map(x=>[x.path,x.sha]));
    async function check(path,expected){
      if(!expected){
        if([...entries.keys()].some(p=>p.toLowerCase()===path.toLowerCase()))throw Error('Tên tệp đã tồn tại: '+path);
        return;
      }
      if(entries.has(path)){
        const file=await api('blobs/'+entries.get(path));
        if(file.content.replace(/\s/g,'')===textToBase64(expected))return;
      }
      throw Error(path+' đã thay đổi trên GitHub. Hãy mở lại bản công khai và đối chiếu bản nháp.');
    }
    await check(GITHUB_CONFIG_PATH,baseline);
    const prepared=await preparePublishedConfig(config);
    const uploads=new Map(prepared.uploads.map(u=>[u.path,u.contentBase64]));
    const files={};
    for(const [path,page] of Object.entries(pages)){
      if(!linked(path))continue;
      if(!safePage(path))throw Error('Tên trang không hợp lệ.');
      await check(path,page.original);
      let html=page.html;
      for(const data of new Set(html.match(/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi)||[])){
        const dest=GITHUB_UPLOAD_DIRECTORY+'/'+await shortHash(data)+'.'+imageExtensionFromDataUrl(data);
        uploads.set(dest,dataUrlToBase64(data));
        html=html.replaceAll(data,dest);
      }
      files[path]=html;
    }
    const published=prepared.publishedConfig;
    const publicRoot='https://'+owner+'.github.io/'+(repo.toLowerCase()===owner.toLowerCase()+'.github.io'?'':repo+'/');
    async function pageHtml(path){
      if(Object.prototype.hasOwnProperty.call(files,path))return files[path];
      if(!entries.has(path))throw Error('Không tìm thấy trang '+path);
      const blob=await api('blobs/'+entries.get(path));
      return new TextDecoder().decode(base64ToBytes(blob.content));
    }
    async function syncShare(path,title,description,image){
      const original=await pageHtml(path);
      const socialImage=await publishSocialImage(image,publicRoot,uploads);
      const html=dreameseSocialMarkup(original,{path,title,description,image:socialImage},publicRoot);
      if(html!==original||Object.prototype.hasOwnProperty.call(files,path))files[path]=html;
    }
    await syncShare('index.html',published.brand.browserTitle||published.brand.name,published.brand.metaDescription,published.brand.ogImage||published.projects[0]?.ogImage||published.projects[0]?.image);
    for(const item of published.projects){
      if(!safePage(item.href))continue;
      await syncShare(item.href,item.title+' — DREAMESE',item.subtitle||item.description||'Architecture & Interior Design',item.ogImage||item.image);
    }
    const next=JSON.stringify(prepared.publishedConfig,null,2);
    files[GITHUB_CONFIG_PATH]=next;
    const tree=[];
    async function add(path,content,encoding){
      status.textContent='Đang chuẩn bị '+(tree.length+1)+' / '+(uploads.size+Object.keys(files).length);
      const blob=await api('blobs',{content,encoding});
      tree.push({path,sha:blob.sha,type:'blob',mode:'100644'});
    }
    for(const [path,data] of uploads)await add(path,data,'base64');
    for(const [path,data] of Object.entries(files))await add(path,data,'utf-8');
    const updated=await api('trees',{base_tree:treeId,tree});
    if(updated.sha!==treeId){
      const commit=await api('commits',{tree:updated.sha,parents:[head],message:'Publish Dreamese pages and media from Studio'});
      await api('refs/'+ref,{sha:commit.sha,force:false},'PATCH');
    }
    baseline=next;
    config=prepared.publishedConfig;
    pages={};
  }
  async function save(){
    if(githubPublishInProgress)return;
    const changed=Object.keys(pages).filter(linked);
    if(Object.keys(pages).some(path=>!linked(path)))return alert('Có trang nháp đã mất liên kết. Hãy kiểm tra đường dẫn của thẻ trước khi xuất bản.');
    if(!confirm('Xuất bản trang chủ và '+changed.length+' trang con lên GitHub?\n'+changed.join('\n')))return;
    githubPublishInProgress=true;
    q('.manager-shell').inert=true;
    try{
      normalizeWorkingConfig();
      await saveDraft();
      await publishConfigToGitHub(await getGitHubConnection());
      await draftDB(null).catch(()=>{});
      renderPanel();syncPreview();
      status.textContent='Đã cập nhật GitHub. Chờ Pages triển khai.';
      showToast('Đã gửi bản cập nhật lên GitHub.');
    }catch(e){
      status.textContent='Chưa xuất bản. '+e.message;
      if(e.name!=='AbortError')alert(status.textContent);
    }finally{
      q('.manager-shell').inert=false;
      githubPublishInProgress=false;
    }
  }

  function exportConfig() {
    normalizeWorkingConfig();
    DreameseStore.downloadJson(config, 'site-config.json');
    showToast('Đã xuất site-config.json.');
  }

  async function importFile(file) {
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      config = DreameseStore.normalizeV06(
        DreameseStore.mergeDeep(DreameseStore.clone(window.DREAMESE_DEFAULT_CONFIG), parsed),
        window.DREAMESE_DEFAULT_CONFIG
      );
      pages={};
      await saveDraft();
      setDirty(false);
      renderPanel();
      syncPreview();
      showToast('Đã nhập cấu hình thành công.');
    } catch (error) {
      console.error(error);
      showToast('File JSON không hợp lệ.');
    }
  }

  async function resetDefaults() {
    if (!confirm('Bạn có chắc muốn xóa toàn bộ chỉnh sửa và quay về dữ liệu mặc định?')) return;
    await DreameseStore.clearConfig();
    pages={};
    await draftDB(null);
    config = DreameseStore.clone(window.DREAMESE_DEFAULT_CONFIG);
    setDirty(false);
    renderPanel();
    syncPreview();
    showToast('Đã khôi phục dữ liệu mặc định.');
  }

  function bindEvents() {
    q('#deviceEditSwitch').addEventListener('click', (event) => {
      const button = event.target.closest('[data-edit-device]');
      if (!button) return;
      editingDevice = button.dataset.editDevice;
      qa('[data-edit-device]', q('#deviceEditSwitch')).forEach((item) => item.classList.toggle('is-active', item === button));
      renderPanel();
      editor.scrollTop = 0;
      if (editingDevice === 'mobile') preview.style.width = `${Math.min(390, previewStage.clientWidth)}px`;
      else preview.style.width = '100%';
      syncPreview();
    });

    tabs.addEventListener('change', event => {
      const box = event.target.closest('[data-visible]');
      if (!box) return;
      config.sectionVisibility ??= {};
      config.sectionVisibility[box.dataset.visible] = box.checked;
      setDirty();
      syncPreview();
      const name = box.closest('.visibility-row').querySelector('button').textContent;
      showToast((box.checked ? 'Đang hiện ' : 'Đã ẩn ') + name + ' trong bản xem trước.');
    });

    tabs.addEventListener('click', (event) => {
      const button = event.target.closest('[data-panel]');
      if (!button) return;
      activePanel = button.dataset.panel;
      qa('[data-panel]', tabs).forEach((tab) => tab.classList.toggle('is-active', tab === button));
      renderPanel();
      editor.scrollTop = 0;
    });

    editor.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      const summary = event.target.closest('summary');
      const item = summary?.closest('[data-project-reorder-item]');
      if (!item) return;
      if (event.target.closest('input, textarea, select, button, a, label, .image-preview')) return;

      window.clearTimeout(dragPressTimer);
      draggedProjectIndex = Number(item.dataset.index);
      draggedProjectArrayPath = item.dataset.arrayPath || 'projects';
      draggedProjectElement = item;
      dragProjectStartX = event.clientX;
      dragProjectStartY = event.clientY;
      dragProjectStartScrollTop = editor.scrollTop;
      dragProjectMoved = false;
      dragProjectArmed = false;
      dragProjectGestureScrolling = false;
      dragProjectPointerId = event.pointerId;
      dragProjectPointerType = event.pointerType || 'mouse';
      dragProjectTargetIndex = draggedProjectIndex;
      dragProjectPlaceAfter = false;

      dragPressTimer = window.setTimeout(() => {
        if (!draggedProjectElement || dragProjectGestureScrolling) return;
        dragProjectArmed = true;
        draggedProjectElement.classList.add('is-drag-ready');
        try { draggedProjectElement.setPointerCapture?.(dragProjectPointerId); } catch {}
        try { navigator.vibrate?.(18); } catch {}
      }, 360);
    });

    editor.addEventListener('pointermove', (event) => {
      if (draggedProjectIndex === null || !draggedProjectElement || event.pointerId !== dragProjectPointerId) return;
      const dx = event.clientX - dragProjectStartX;
      const dy = event.clientY - dragProjectStartY;
      const distance = Math.hypot(dx, dy);

      // Vuốt ngay lập tức vẫn cuộn trang quản trị. Chỉ khi giữ đủ lâu mới chuyển sang kéo thẻ.
      if (!dragProjectArmed) {
        if (distance < 7) return;
        window.clearTimeout(dragPressTimer);
        dragPressTimer = 0;
        if (dragProjectPointerType === 'touch' || dragProjectPointerType === 'pen') {
          dragProjectGestureScrolling = true;
          suppressProjectToggleUntil = performance.now() + 320;
          editor.scrollTop = dragProjectStartScrollTop - dy;
          event.preventDefault();
        } else {
          suppressProjectToggleUntil = performance.now() + 260;
          clearProjectDragState();
        }
        return;
      }

      if (!dragProjectMoved && distance < 4) return;
      if (!dragProjectMoved) {
        dragProjectMoved = true;
        draggedProjectElement.classList.remove('is-drag-ready');
        draggedProjectElement.classList.add('is-dragging');
      }

      event.preventDefault();
      const editorRect = editor.getBoundingClientRect();
      if (event.clientY < editorRect.top + 60) editor.scrollBy({ top: -22, behavior: 'auto' });
      if (event.clientY > editorRect.bottom - 60) editor.scrollBy({ top: 22, behavior: 'auto' });

      const elementAtPoint = document.elementFromPoint(event.clientX, event.clientY);
      const target = elementAtPoint?.closest?.('[data-project-reorder-item]');
      if (!target || target.dataset.arrayPath !== draggedProjectArrayPath) return;

      qa('[data-project-reorder-item]', editor).forEach((projectItem) => projectItem.classList.remove('drag-before', 'drag-after'));
      const rect = target.getBoundingClientRect();
      dragProjectPlaceAfter = event.clientY > rect.top + rect.height / 2;
      dragProjectTargetIndex = Number(target.dataset.index);
      target.classList.add(dragProjectPlaceAfter ? 'drag-after' : 'drag-before');
    });

    const finishProjectPointerDrag = (event) => {
      if (draggedProjectIndex === null || event.pointerId !== dragProjectPointerId) return;
      window.clearTimeout(dragPressTimer);
      dragPressTimer = 0;
      try {
        if (draggedProjectElement?.hasPointerCapture?.(event.pointerId)) draggedProjectElement.releasePointerCapture(event.pointerId);
      } catch {}

      if (dragProjectGestureScrolling) {
        suppressProjectToggleUntil = performance.now() + 320;
        clearProjectDragState();
        return;
      }

      if (dragProjectArmed) {
        suppressProjectToggleUntil = performance.now() + 320;
        if (dragProjectMoved && dragProjectTargetIndex !== null) {
          reorderProject(
            draggedProjectArrayPath,
            draggedProjectIndex,
            dragProjectTargetIndex,
            dragProjectPlaceAfter
          );
          return;
        }
        clearProjectDragState();
        return;
      }

      clearProjectDragState();
    };

    editor.addEventListener('pointerup', finishProjectPointerDrag);
    editor.addEventListener('pointercancel', finishProjectPointerDrag);

    // Bấm một lần vào đầu thẻ để mở/thu gọn. Click sau thao tác giữ-kéo sẽ bị loại bỏ.
    editor.addEventListener('click', (event) => {
      const reorderItem = event.target.closest('[data-project-reorder-item]');
      if (performance.now() < suppressProjectToggleUntil && reorderItem) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }

      const summary = event.target.closest('summary');
      if (!summary || !reorderItem) return;
      if (event.target.closest('input, textarea, select, button, a, label')) return;
      event.preventDefault();
      const details = summary.closest('details.editor-section');
      if (details) details.open = !details.open;
    }, true);

    editor.addEventListener('input', (event) => {
      const input = event.target.closest('[data-path]');
      if (!input) return;
      const path = input.dataset.path;
      const previousValue = getPath(config, path);
      let value = input.value;
      if (input.dataset.number === 'true') value = Number(value);
      if (input.dataset.lines === 'true') value = value.split('\n').map((line) => line.trim()).filter(Boolean);
      if (/^media\.items\.\d+\.(?:mobile\.)?url$/.test(path)) {
        value = normalizeMediaUrlInput(value);
        if (input.value !== value) input.value = value;
      }
      setPath(config, path, value);
      syncDesktopValueToMobile(path, previousValue, value);

      if (/^contact\.cards\.\d+\.type$/.test(path)) {
        const openItems = captureOpenItems();
        setDirty();
        renderPanelPreservingOpen(openItems);
        syncPreview();
        return;
      }

      // Nhận diện Header là dữ liệu dùng chung. Giữ bản mobile trong cấu hình
      // được đồng bộ để file JSON xuất ra không còn giá trị cũ.
      const sharedBrandField = path.match(/^brand\.(name|tagline|logoLink)$/);
      if (sharedBrandField) setPath(config, `brand.mobile.${sharedBrandField[1]}`, value);


      if (input.type === 'range') {
        qa(`[data-path="${CSS.escape(input.dataset.path)}"]`, editor).forEach((peer) => {
          if (peer !== input) peer.value = input.value;
        });
      }

      const zone = q(`[data-drop-image-path="${CSS.escape(input.dataset.path)}"]`, editor);
      if (zone) zone.innerHTML = value ? `<img src="${escapeHtml(value)}" alt="Xem trước">` : '<span>Kéo thả hình vào đây</span>';

      updateManagerBrandChrome();
      setDirty();
      syncPreview();
    });

    editor.addEventListener('change', (event) => {
      const fileInput = event.target.closest('[data-image-path]');
      if (fileInput) handleImageFile(fileInput.files?.[0], fileInput.dataset.imagePath);
      const importInput = event.target.closest('[data-backup-import]');
      if (importInput) importFile(importInput.files?.[0]);
    });

    editor.addEventListener('click', (event) => {
      const add = event.target.closest('[data-add-item]');
      if (add) {
        const openItems = captureOpenItems();
        const array = getPath(config, add.dataset.arrayPath);
        array.push(DreameseStore.clone(templates[add.dataset.template]));
        setDirty();
        renderPanelPreservingOpen(openItems);
        syncPreview();
        return;
      }
      const del = event.target.closest('[data-delete-item]');
      if (del) {
        const openItems = captureOpenItems();
        const array = getPath(config, del.dataset.arrayPath);
        const index = Number(del.dataset.index);
        if (array.length <= 1) { showToast('Cần giữ lại ít nhất một mục.'); return; }
        const removed = array[index];
        array.splice(index, 1);
        if (!linked(removed.href)) delete pages[removed.href];
        setDirty();
        renderPanelPreservingOpen(openItems);
        syncPreview();
        return;
      }
      const duplicate = event.target.closest('[data-duplicate-item]');
      if (duplicate) {
        const openItems = captureOpenItems();
        const array = getPath(config, duplicate.dataset.arrayPath);
        const index = Number(duplicate.dataset.index);
        const copy = DreameseStore.clone(array[index]);
        if (array === config.projects) {
          copy.href = '#';
          if (copy.mobile) copy.mobile.href = '#';
        }
        array.splice(index + 1, 0, copy);
        setDirty();
        renderPanelPreservingOpen(openItems);
        syncPreview();
        return;
      }
      const move = event.target.closest('[data-move-item]');
      if (move) {
        moveItem(move.dataset.arrayPath, Number(move.dataset.index), move.dataset.moveItem);
        return;
      }
      const testMediaLink = event.target.closest('[data-test-media-link]');
      if (testMediaLink) {
        event.preventDefault();
        const href = normalizeMediaUrlInput(getPath(config, testMediaLink.dataset.path));
        if (!href) {
          showToast('Link video chưa hợp lệ.');
          return;
        }
        const opened = window.open(href, '_blank', 'noopener,noreferrer');
        if (!opened) window.location.href = href;
        return;
      }

      const addSocial = event.target.closest('[data-add-social-link]');
      if (addSocial) {
        const openItems = captureOpenItems();
        const card = config.contact.cards[Number(addSocial.dataset.cardIndex)];
        if (!Array.isArray(card.socialLinks)) card.socialLinks = [];
        card.socialLinks.push(DreameseStore.clone(templates.socialLink));
        setDirty();
        renderPanelPreservingOpen(openItems);
        syncPreview();
        return;
      }

      const deleteSocial = event.target.closest('[data-delete-social-link]');
      if (deleteSocial) {
        const openItems = captureOpenItems();
        const card = config.contact.cards[Number(deleteSocial.dataset.cardIndex)];
        const links = card?.socialLinks;
        if (!Array.isArray(links)) return;
        links.splice(Number(deleteSocial.dataset.socialIndex), 1);
        setDirty();
        renderPanelPreservingOpen(openItems);
        syncPreview();
        return;
      }

      const backup = event.target.closest('[data-backup-action]');
      if (backup?.dataset.backupAction === 'export-site') exportWebsiteBackup();
      if (backup?.dataset.backupAction === 'export') exportConfig();
      if (backup?.dataset.backupAction === 'reset') resetDefaults();
    });

    q('#saveConfig').addEventListener('click', save);
    q('#exportConfig').addEventListener('click', exportWebsiteBackup);
    q('#importConfig').addEventListener('change', (event) => importFile(event.target.files?.[0]));
    q('#openWebsite').addEventListener('click', () => window.open('index.html', '_blank'));
    q('#refreshPreview').addEventListener('click', () => {
      preview.src = `index.html?preview=1&ts=${Date.now()}`;
    });
    qa('[data-preview-width]').forEach((button) => {
      button.addEventListener('click', () => {
        const width = Number(button.dataset.previewWidth);
        preview.style.width = `${Math.min(width, previewStage.clientWidth)}px`;
      });
    });
    preview.addEventListener('load', syncPreview);
    window.addEventListener('beforeunload', (event) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = '';
    });
  }

  async function init() {
    baseline = await source('site-config.json');
    config = DreameseStore.normalizeV06(JSON.parse(baseline),window.DREAMESE_DEFAULT_CONFIG);
    const saved = await draftDB().catch(()=>null);
    if (saved && confirm('Mở bản nháp trên máy này? Bấm Hủy để xem bản công khai.')) {
      ({config,pages,baseline}=saved);
    }
    status.textContent = saved && config===saved.config?'Đã mở bản nháp':'Đã tải dữ liệu';
    renderPanel();
    updateManagerBrandChrome();
    bindEvents();
    syncPreview();
  }

  init().catch((error) => {
    console.error(error);
    config = DreameseStore.clone(window.DREAMESE_DEFAULT_CONFIG);
    status.textContent = 'Chưa tải được cấu hình công khai. Hãy tải lại trước khi xuất bản.';
    q('#saveConfig').disabled = true;
    renderPanel();
    updateManagerBrandChrome();
    bindEvents();
    syncPreview();
  });
})();

