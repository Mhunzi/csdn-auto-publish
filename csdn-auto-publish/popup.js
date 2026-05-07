// ===== CSDN Auto-Publish Extension - Popup Script =====

// ----- Constants -----
const TAGS = [
  '人工智能','AI','智能体','大模型',
  'Agent开发','Prompt工程','数据标注','数字图像处理','策略评估','评估量规',
  '数据飞轮','数据科学','图像分割与标注','多模态','空间智能','世界模型',
  '扩散模型','具身智能','数据增强','VLM','RAG','GAN','SFT',
  '虚假信息检测','舆情监控','OCR','相关文献筛选','机器学习','深度学习',
  '数据库设计','汇编语言','数据分析','主题聚类','模型运用与训练',
  '数据可视化','自然语言处理','Python语言','云服务器使用','MySQL',
  '自然语言理解','环境风险评估','数据驱动','图表绘制','强化学习',
  '气候建模','计算机视觉','R语言','数据集整理','爬虫'
];

// 默认标签
const DEFAULT_TAGS = ['人工智能', 'AI', '智能体', '大模型'];

// 每日发布限制
const DAILY_PUBLISH_LIMIT = 10;

const CSDN_API = {
  login: 'https://passport.csdn.net/v1/web/login',
  captcha: 'https://passport.csdn.net/v1/web/captcha',
  userInfo: 'https://bizapi.csdn.net/blog/ph/web/getCurrentUser',
  uploadImage: 'https://img-home.csdnimg.cn/images/20240101000000.png',
  publishArticle: 'https://bizapi.csdn.net/blog/ph/web/write/postArticle',
  draftArticle: 'https://bizapi.csdn.net/blog/ph/web/write/draftArticle',
  articleList: 'https://bizapi.csdn.net/blog/ph/web/blog/list'
};

// ----- State -----
let state = {
  loggedIn: false,
  userInfo: null,
  coverFiles: [],        // { file, base64, name }
  coverImages: [],       // array of base64 strings from images_front folder
  mdFiles: [],        // { id, name, size, content, parsed, title, published }
  selectedTags: DEFAULT_TAGS.slice(),  // 默认标签
  fanOnly: true,      // 默认粉丝可见
  articleType: '1',
  publishType: 'publish',
  scheduleEnabled: false,
  scheduleStart: null,
  scheduleIntervalSec: 30,  // 默认 30 秒间隔
  queue: [],           // { id, title, content, html, tags, cover, status, scheduledTime, error }
  publishing: false,
  publishHistory: {},  // { date: count } 记录每天发布的数量
  publishedArticles: []  // 已发布文章的标题列表
};

// ----- DOM Refs -----
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ----- Init -----
document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  initLogin();
  initCoverUpload();
  initMdUpload();
  initTags();
  initOptions();
  initSchedule();
  initQueue();
  initBlog();
  loadState();
  checkLoginStatus();
  updateDailyLimitBadge();
});

// ===== Tab Navigation =====
function initTabs() {
  $$('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      $$('.tab').forEach(t => t.classList.remove('active'));
      $$('.tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      $(`#tab-${tab.dataset.tab}`).classList.add('active');
    });
  });
}

// ===== Login =====
function initLogin() {
  $('#btnLogin').addEventListener('click', handleLogin);
  $('#btnLogout').addEventListener('click', handleLogout);
  $('#btnCheckCookie').addEventListener('click', checkLoginStatus);
  $('#btnSetCookie').addEventListener('click', handleManualCookie);
}

async function handleLogin() {
  showToast('正在打开 CSDN 登录页面...', 'info');
  try {
    const tab = await chrome.tabs.create({
      url: 'https://passport.csdn.net/login',
      active: true
    });

    // Listen for tab URL change (login redirects to csdn.net)
    const urlListener = async (tabId, changeInfo) => {
      if (tabId !== tab.id) return;
      if (changeInfo.url && (changeInfo.url.includes('csdn.net') && !changeInfo.url.includes('passport'))) {
        // User likely logged in, check via content script
        chrome.tabs.onUpdated.removeListener(urlListener);
        setTimeout(() => checkLoginViaContentScript(tab.id), 2000);
      }
    };
    chrome.tabs.onUpdated.addListener(urlListener);

    // Listen for tab close
    const tabListener = (tabId) => {
      if (tabId === tab.id) {
        chrome.tabs.onRemoved.removeListener(tabListener);
        chrome.tabs.onUpdated.removeListener(urlListener);
      }
    };
    chrome.tabs.onRemoved.addListener(tabListener);

    showToast('请在 CSDN 页面登录，登录后会自动检测', 'info');
  } catch (e) {
    showToast('请手动访问 passport.csdn.net 登录', 'error');
  }
}

async function handleManualCookie() {
  const name = $('#manualCookieName').value.trim();
  const value = $('#manualCookieValue').value.trim();
  if (!name || !value) {
    showToast('请输入 Cookie 名称和值', 'error');
    return;
  }
  try {
    // Set the cookie on CSDN domains
    await chrome.cookies.set({
      url: 'https://www.csdn.net',
      name: name,
      value: value,
      domain: '.csdn.net',
      path: '/'
    });
    showToast('Cookie 已设置，正在检测...', 'info');
    setTimeout(() => checkLoginStatus(), 500);
  } catch (e) {
    showToast('设置 Cookie 失败: ' + e.message, 'error');
  }
}

async function checkLoginViaContentScript(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        // Check login indicators on the page
        const hasAvatar = !!document.querySelector('.user_avatar, .avatar, .header-user-avatar, img[src*="avatar"]');
        const hasNickname = !!document.querySelector('.user-name, .nickname, .header-user-name, .user-info .name');
        const bodyText = document.body?.innerText || '';
        const isLoggedIn = hasAvatar || hasNickname ||
          document.cookie.includes('UserToken') ||
          document.cookie.includes('UserNick') ||
          document.cookie.includes('dc_sid');

        return {
          isLoggedIn,
          hasAvatar,
          hasNickname,
          cookies: document.cookie.substring(0, 500)
        };
      }
    });

    const result = results?.[0]?.result;
    if (result?.isLoggedIn) {
      state.loggedIn = true;
      updateLoginUI(true);
      showToast('登录成功！✓', 'success');
      // Try to close the CSDN tab
      try { await chrome.tabs.remove(tabId); } catch (e) { /* ignore */ }
    } else {
      // Fallback: try cookie API
      await checkLoginStatus();
    }
  } catch (e) {
    console.warn('Content script check failed:', e);
    await checkLoginStatus();
  }
}

async function loadCaptcha() {
  // No longer needed - login via CSDN official page
}

async function checkLoginStatus() {
  // Method 1: Check cookies from all CSDN domains
  try {
    const allDomains = [
      '.csdn.net', 'csdn.net', 'www.csdn.net',
      'blog.csdn.net', 'editor.csdn.net', 'mp.csdn.net',
      'passport.csdn.net', 'passport.csdn.com',
      '.csdn.com', 'www.csdn.com'
    ];
    let allCookies = [];
    for (const domain of allDomains) {
      try {
        const cookies = await chrome.cookies.getAll({ domain });
        allCookies = allCookies.concat(cookies);
      } catch (e) { /* ignore */ }
    }
    // Also try URL-based
    for (const url of ['https://www.csdn.net', 'https://blog.csdn.net', 'https://mp.csdn.net']) {
      try {
        const cookies = await chrome.cookies.getAll({ url });
        allCookies = allCookies.concat(cookies);
      } catch (e) { /* ignore */ }
    }

    // Deduplicate
    const seen = new Set();
    allCookies = allCookies.filter(c => {
      const key = `${c.domain}|${c.name}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const loginIndicators = ['UserToken', 'UserNick', 'dc_sid', 'UserInfo', 'userId', 'UserName'];
    const found = allCookies.filter(c => loginIndicators.includes(c.name) && c.value);

    if (found.length > 0) {
      state.loggedIn = true;
      const nickCookie = found.find(c => c.name === 'UserNick');
      if (nickCookie) {
        state.userInfo = { nickname: decodeURIComponent(nickCookie.value) };
      }
      updateLoginUI(true);
      saveState();
      showToast('登录状态检测成功 ✓', 'success');
      return;
    }
  } catch (e) {
    console.warn('Cookie check failed:', e);
  }

  // Method 2: Check via content script on active tab
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.url && tab.url.includes('csdn.net')) {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          return {
            cookies: document.cookie,
            hasUser: !!document.querySelector('.user_avatar, .avatar, .header-user-avatar, .user-name, .user-info'),
            url: window.location.href
          };
        }
      });
      const r = results?.[0]?.result;
      if (r) {
        const hasLogin = r.hasUser ||
          r.cookies.includes('UserToken') ||
          r.cookies.includes('UserNick') ||
          r.cookies.includes('dc_sid');
        if (hasLogin) {
          state.loggedIn = true;
          updateLoginUI(true);
          saveState();
          showToast('登录状态检测成功 ✓', 'success');
          return;
        }
      }
    }
  } catch (e) {
    console.warn('Content script check failed:', e);
  }

  // Method 3: Try CSDN API
  try {
    const resp = await fetch('https://bizapi.csdn.net/blog/ph/web/getCurrentUser', {
      method: 'GET',
      credentials: 'include',
      headers: { 'Referer': 'https://editor.csdn.net/' }
    });
    const data = await resp.json();
    if (data.code === 200 && data.data) {
      state.loggedIn = true;
      state.userInfo = data.data;
      updateLoginUI(true);
      saveState();
      showToast('登录状态检测成功 ✓', 'success');
      return;
    }
  } catch (e) {
    console.warn('API check failed:', e);
  }

  state.loggedIn = false;
  state.userInfo = null;
  updateLoginUI(false);
  showToast('未检测到登录状态，请确认已在 CSDN 官网登录', 'error');
}

function updateLoginUI(loggedIn) {
  const badge = $('#loginStatus');
  const loginInfo = $('#loginInfo');

  if (loggedIn && state.userInfo) {
    badge.textContent = '已登录';
    badge.className = 'status-badge status-online';
    loginInfo.style.display = 'flex';
    if (state.userInfo.avatar) {
      $('#userAvatar').src = state.userInfo.avatar;
    }
    $('#userName').textContent = state.userInfo.nickname || state.userInfo.userName || 'CSDN用户';
    $('#userBlog').textContent = state.userInfo.blogUrl || '';
  } else if (loggedIn) {
    badge.textContent = '已登录';
    badge.className = 'status-badge status-online';
    loginInfo.style.display = 'none';
  } else {
    badge.textContent = '未登录';
    badge.className = 'status-badge status-offline';
    loginInfo.style.display = 'none';
  }
}

function handleLogout() {
  state.loggedIn = false;
  state.userInfo = null;
  updateLoginUI(false);
  showToast('已退出登录', 'success');
}

function setLoginLoading(loading) {
  // No longer needed - login via CSDN official page
}

// ===== Cover Upload =====
function initCoverUpload() {
  const zone = $('#coverDropZone');
  const input = $('#coverFileInput');
  const placeholder = $('#coverPlaceholder');

  // 支持文件夹选择以读取images_front
  input.setAttribute('webkitdirectory', '');
  input.setAttribute('directory', '');

  placeholder.addEventListener('click', () => input.click());

  zone.addEventListener('dragover', (e) => {
    e.preventDefault();
    zone.classList.add('dragover');
  });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('dragover');
    const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
    files.forEach(f => handleCoverFile(f));
  });

  input.addEventListener('change', () => {
    const files = Array.from(input.files).filter(f => f.type.startsWith('image/'));
    if (files.length > 0) {
      showToast(`正在加载 ${files.length} 张封面图...`, 'info');
      files.forEach(f => handleCoverFile(f));
    }
    input.value = '';
  });
}

function handleCoverFile(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const base64 = e.target.result;
    state.coverFiles.push({ file, base64, name: file.name });
    state.coverImages.push(base64);
    renderCoverGrid();
    showToast(`封面已添加: ${file.name}（共 ${state.coverImages.length} 张）`, 'success');
  };
  reader.readAsDataURL(file);
}

function renderCoverGrid() {
  const grid = $('#coverGrid');
  const placeholder = $('#coverPlaceholder');

  if (state.coverImages.length === 0) {
    grid.style.display = 'none';
    placeholder.style.display = 'flex';
    return;
  }

  placeholder.style.display = 'none';
  grid.style.display = 'grid';

  grid.innerHTML = state.coverImages.map((img, i) => `
    <div class="cover-grid-item" data-index="${i}">
      <img src="${img}" alt="cover ${i + 1}">
      <button class="cover-remove" data-index="${i}" title="移除">&times;</button>
    </div>
  `).join('') + `
    <div class="cover-grid-add" id="btnAddMoreCover" title="添加更多">+</div>
  `;

  grid.querySelectorAll('.cover-remove').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = parseInt(btn.dataset.index);
      state.coverFiles.splice(idx, 1);
      state.coverImages.splice(idx, 1);
      renderCoverGrid();
    });
  });

  const addBtn = grid.querySelector('#btnAddMoreCover');
  if (addBtn) {
    addBtn.addEventListener('click', () => $('#coverFileInput').click());
  }
}

// ===== Markdown Upload =====
function initMdUpload() {
  const zone = $('#mdDropZone');
  const input = $('#mdFileInput');

  // 支持文件夹选择
  input.setAttribute('webkitdirectory', '');
  input.setAttribute('directory', '');

  zone.addEventListener('click', () => input.click());

  zone.addEventListener('dragover', (e) => {
    e.preventDefault();
    zone.classList.add('dragover');
  });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('dragover');
    handleMdFiles(e.dataTransfer.files);
  });

  input.addEventListener('change', () => {
    handleMdFiles(input.files);
    input.value = '';
  });
}

function handleMdFiles(files) {
  let addedCount = 0;
  Array.from(files).forEach(file => {
    if (!file.name.endsWith('.md') && !file.name.endsWith('.markdown')) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target.result;
      const { title, body } = extractFrontmatter(content);
      const html = parseMarkdown(body);

      const articleTitle = title || file.name.replace(/\.md$/, '').replace(/\.markdown$/, '');

      // 检查是否已发布
      const isPublished = state.publishedArticles.includes(articleTitle);

      // 检查是否已存在
      const exists = state.mdFiles.some(f => f.title === articleTitle);

      if (!exists && !isPublished) {
        state.mdFiles.push({
          id: Date.now() + Math.random(),
          name: file.name,
          size: file.size,
          content: body,
          html: html,
          title: articleTitle,
          published: false
        });
        addedCount++;
      }

      renderFileList();
      if (addedCount > 0) {
        showToast(`已添加 ${addedCount} 个未发布的文件`, 'success');
      }
    };
    reader.readAsText(file);
  });
}

function extractFrontmatter(content) {
  let title = '';
  let body = content;

  // Extract YAML frontmatter
  const fmMatch = content.match(/^---\s*\n([\s\S]*?)\n---\s*\n/);
  if (fmMatch) {
    const fm = fmMatch[1];
    const titleMatch = fm.match(/title:\s*["']?(.+?)["']?\s*$/m);
    if (titleMatch) title = titleMatch[1].trim();
    body = content.slice(fmMatch[0].length);
  }

  // Find all h1 headings
  const h1Regex = /^#\s+(.+)$/gm;
  const h1Matches = [];
  let m;
  while ((m = h1Regex.exec(body)) !== null) {
    h1Matches.push({ index: m.index, length: m[0].length, text: m[1].trim() });
  }

  // 提取标题：优先使用 frontmatter，否则使用第一个 h1
  if (!title && h1Matches.length > 0) {
    title = h1Matches[0].text;
  }

  // 内容处理：保留完整内容，不删除任何标题
  // CSDN 编辑器会自动处理标题显示
  // 如果用户希望删除第一个 h1，可以在这里取消注释：
  // if (h1Matches.length > 0) {
  //   const afterFirstH1 = h1Matches[0].index + h1Matches[0].length;
  //   body = body.slice(afterFirstH1).replace(/^\s*\n/, '');
  // }

  return { title, body };
}

function renderFileList() {
  const list = $('#fileList');

  // 只显示未发布的文章
  const unpublishedFiles = state.mdFiles.filter(f => !f.published);

  if (unpublishedFiles.length === 0) {
    list.innerHTML = '<div class="empty-state" style="padding:20px;text-align:center;color:#999;">暂无未发布的文章</div>';
    return;
  }

  list.innerHTML = unpublishedFiles.map((f, i) => {
    const originalIndex = state.mdFiles.indexOf(f);
    return `
    <div class="file-item" data-id="${f.id}">
      <div class="file-icon">
        <svg viewBox="0 0 20 20" width="18" height="18"><path fill="#1890ff" d="M4 4h8l4 4v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zm8 0v4h4H12zM6 10h8v1H6v-1zm0 3h6v1H6v-1z"/></svg>
      </div>
      <div class="file-meta">
        <div class="file-name">${escapeHtml(f.title)}</div>
        <div class="file-size">${formatSize(f.size)} · 未发布</div>
      </div>
      <span class="file-status ready">就绪</span>
      <button class="file-remove" data-index="${originalIndex}" title="删除">
        <svg viewBox="0 0 20 20" width="16" height="16"><path fill="currentColor" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"/></svg>
      </button>
    </div>
  `;
  }).join('');

  list.querySelectorAll('.file-remove').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.index);
      if (confirm(`确定要删除「${state.mdFiles[idx].title}」吗？`)) {
        state.mdFiles.splice(idx, 1);
        renderFileList();
        saveState();
        showToast('已删除', 'success');
      }
    });
  });
}

// ===== Tags =====
function initTags() {
  // 默认选中标签
  state.selectedTags = DEFAULT_TAGS.slice();
  renderTags();

  $('#tagSearch').addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    $$('.tag-chip').forEach(chip => {
      chip.classList.toggle('hidden', q && !chip.dataset.tag.toLowerCase().includes(q));
    });
  });
}

function renderTags() {
  const grid = $('#tagGrid');
  grid.innerHTML = TAGS.map(tag => {
    const selected = state.selectedTags.includes(tag);
    return `<span class="tag-chip ${selected ? 'selected' : ''}" data-tag="${tag}">${tag}</span>`;
  }).join('');

  grid.querySelectorAll('.tag-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const tag = chip.dataset.tag;
      if (state.selectedTags.includes(tag)) {
        state.selectedTags = state.selectedTags.filter(t => t !== tag);
        chip.classList.remove('selected');
      } else {
        state.selectedTags.push(tag);
        chip.classList.add('selected');
      }
      renderSelectedTags();
    });
  });

  renderSelectedTags();
}

function renderSelectedTags() {
  const container = $('#selectedTags');
  if (state.selectedTags.length === 0) {
    container.innerHTML = '<span class="text-muted text-sm">未选择标签</span>';
    return;
  }
  container.innerHTML = state.selectedTags.map(tag => `
    <span class="tag-pill">${tag}<span class="remove" data-tag="${tag}">&times;</span></span>
  `).join('');

  container.querySelectorAll('.remove').forEach(btn => {
    btn.addEventListener('click', () => {
      const tag = btn.dataset.tag;
      state.selectedTags = state.selectedTags.filter(t => t !== tag);
      renderTags();
    });
  });
}

// ===== Options =====
function initOptions() {
  state.fanOnly = true;  // 永远粉丝可见
  $('#articleType').addEventListener('change', (e) => {
    state.articleType = e.target.value;
  });
  $('#publishType').addEventListener('change', (e) => {
    state.publishType = e.target.value;
  });
}

// ===== Schedule =====
function initSchedule() {
  $('#enableSchedule').addEventListener('change', (e) => {
    state.scheduleEnabled = e.target.checked;
    $('#scheduleOptions').style.display = e.target.checked ? 'block' : 'none';
    updateSchedulePreview();
  });

  // Default: tomorrow 9:00
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 86400000);
  tomorrow.setHours(9, 0, 0, 0);
  $('#scheduleStart').value = formatDatetimeLocal(tomorrow);

  $('#scheduleStart').addEventListener('change', (e) => {
    state.scheduleStart = new Date(e.target.value);
    updateSchedulePreview();
  });

  $('#scheduleIntervalSec').addEventListener('change', (e) => {
    state.scheduleIntervalSec = Math.max(10, parseInt(e.target.value) || 30);
    updateSchedulePreview();
  });
}

function updateSchedulePreview() {
  const preview = $('#schedulePreview');
  const timeline = $('#scheduleTimeline');

  if (!state.scheduleEnabled || state.mdFiles.length === 0) {
    preview.style.display = 'none';
    return;
  }

  preview.style.display = 'block';
  const start = new Date($('#scheduleStart').value);
  const intervalMs = state.scheduleIntervalSec * 1000;

  timeline.innerHTML = state.mdFiles.map((f, i) => {
    const time = new Date(start.getTime() + i * intervalMs);
    return `
      <div class="timeline-item">
        <span class="timeline-time">${formatDateTime(time)}</span>
        <div class="timeline-dot"></div>
        <div class="timeline-content">
          <span class="timeline-title">${escapeHtml(f.title)}</span>
        </div>
      </div>
    `;
  }).join('');
}

// ===== Queue =====
function initQueue() {
  $('#btnPublishAll').addEventListener('click', startPublishing);
  $('#btnClearQueue').addEventListener('click', clearQueue);
  $('#btnClearLog').addEventListener('click', () => {
    $('#logArea').innerHTML = '<div class="log-empty">暂无日志</div>';
  });
}

function buildQueue() {
  // 只将未发布的文章加入队列
  const unpublishedFiles = state.mdFiles.filter(f => !f.published);

  state.queue = unpublishedFiles.map((f, i) => {
    const existing = state.queue.find(q => q.title === f.title);
    const scheduledTime = state.scheduleEnabled
      ? new Date(new Date($('#scheduleStart').value).getTime() + i * state.scheduleIntervalSec * 1000)
      : null;

    // 从封面库中随机挑选一张
    const randomCover = state.coverImages.length > 0
      ? state.coverImages[Math.floor(Math.random() * state.coverImages.length)]
      : null;

    return {
      id: f.id || Date.now() + i,
      title: f.title,
      content: f.content,
      html: f.html,
      tags: state.selectedTags.length > 0 ? [...state.selectedTags] : DEFAULT_TAGS.slice(),
      cover: randomCover,
      fanOnly: true,  // 永远粉丝可见
      articleType: state.articleType,
      publishType: state.publishType,
      status: existing ? existing.status : 'waiting',
      scheduledTime: scheduledTime,
      error: existing ? existing.error : null
    };
  });
  renderQueue();
}

function renderQueue() {
  const list = $('#queueList');

  // 只显示未发布的文章
  const unpublishedQueue = state.queue.filter(item => {
    return item.status !== 'success' || !state.publishedArticles.includes(item.title);
  });

  const q = unpublishedQueue;

  if (q.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 64 64" width="64" height="64"><path fill="#ddd" d="M32 4C16.536 4 4 16.536 4 32s12.536 28 28 28 28-12.536 28-28S47.464 4 32 4zm0 4c13.255 0 24 10.745 24 24S45.255 56 32 56 8 45.255 8 32 18.745 8 32 8zm-4 12v4h8v-4h-8zm0 8v16h8V28h-8z"/></svg>
        <p>还没有文章，请先在「上传」页面添加文件</p>
      </div>`;
    updateStats();
    return;
  }

  list.innerHTML = q.map((item, i) => {
    const originalIndex = state.queue.indexOf(item);
    return `
    <div class="queue-item" data-id="${item.id}">
      <span class="queue-index">${i + 1}</span>
      <div class="queue-info">
        <div class="queue-title">${escapeHtml(item.title)}</div>
        <div class="queue-meta">
          ${item.tags.length > 0 ? item.tags.slice(0, 3).join(' · ') : '无标签'}
          ${item.scheduledTime ? ' · ' + formatDateTime(item.scheduledTime) : ''}
          ${item.fanOnly ? ' · 🔒仅粉丝' : ''}
          ${item.cover ? ' · 📷有封面' : ''}
        </div>
      </div>
      <span class="queue-status ${item.status}">${statusText(item.status)}</span>
      <div class="queue-actions-cell">
        <button class="queue-btn" data-action="remove" data-index="${originalIndex}" title="移除">
          <svg viewBox="0 0 20 20" width="14" height="14"><path fill="currentColor" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"/></svg>
        </button>
      </div>
    </div>
  `;
  }).join('');

  list.querySelectorAll('[data-action="remove"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.index);
      const item = state.queue[idx];
      if (confirm(`确定要从队列中移除「${item.title}」吗？`)) {
        state.queue.splice(idx, 1);
        // 同时从mdFiles中移除
        const mdIndex = state.mdFiles.findIndex(f => f.title === item.title);
        if (mdIndex !== -1) {
          state.mdFiles.splice(mdIndex, 1);
        }
        renderQueue();
        renderFileList();
        saveState();
      }
    });
  });

  updateStats();
}

function updateStats() {
  const q = state.queue;
  $('#statTotal').textContent = q.length;
  $('#statSuccess').textContent = q.filter(i => i.status === 'success').length;
  $('#statPending').textContent = q.filter(i => i.status === 'waiting' || i.status === 'scheduled').length;
  $('#statError').textContent = q.filter(i => i.status === 'failed').length;
}

function clearQueue() {
  if (state.queue.length === 0) return;
  if (confirm('确定清空所有未发布的文章队列？')) {
    // 只清空未发布的文章
    state.mdFiles = state.mdFiles.filter(f => f.published);
    state.queue = [];
    renderQueue();
    renderFileList();
    saveState();
    showToast('队列已清空', 'success');
  }
}

// ===== Publishing =====
async function startPublishing() {
  if (state.publishing) {
    showToast('正在发布中，请等待完成', 'error');
    return;
  }

  buildQueue();

  if (state.queue.length === 0) {
    showToast('没有待发布的文章', 'error');
    return;
  }

  // Check login
  if (!state.loggedIn) {
    // Try to detect login
    await checkLoginStatus();
    if (!state.loggedIn) {
      showToast('请先登录 CSDN 账号', 'error');
      return;
    }
  }

  // 检查今日发布数量
  const today = getTodayDateString();
  const todayCount = state.publishHistory[today] || 0;

  if (todayCount >= DAILY_PUBLISH_LIMIT) {
    showToast(`今日已发布 ${todayCount} 篇，已达每日限制（${DAILY_PUBLISH_LIMIT}篇）`, 'error');
    addLog('warn', `今日发布已达上限（${DAILY_PUBLISH_LIMIT}篇），请明天再试`);
    return;
  }

  // 计算今天还能发布多少篇
  const remainingToday = DAILY_PUBLISH_LIMIT - todayCount;
  const toPublishCount = Math.min(state.queue.length, remainingToday);

  if (toPublishCount < state.queue.length) {
    addLog('info', `今日还可发布 ${remainingToday} 篇，剩余 ${state.queue.length - remainingToday} 篇将保留在队列中`);
  }

  state.publishing = true;
  $('#btnPublishAll').disabled = true;
  addLog('info', `开始批量发布... (今日已发布 ${todayCount}/${DAILY_PUBLISH_LIMIT})`);

  let publishedToday = 0;

  for (let i = 0; i < state.queue.length; i++) {
    const item = state.queue[i];

    // 检查今日发布限制
    const currentTodayCount = (state.publishHistory[today] || 0) + publishedToday;
    if (currentTodayCount >= DAILY_PUBLISH_LIMIT) {
      addLog('warn', `今日发布已达上限（${DAILY_PUBLISH_LIMIT}篇），剩余文章将保留在队列中`);
      break;
    }

    // Check schedule
    if (item.scheduledTime && state.scheduleEnabled) {
      const now = new Date();
      const scheduledDate = new Date(item.scheduledTime);
      if (scheduledDate > now) {
        item.status = 'scheduled';
        renderQueue();
        addLog('info', `「${item.title}」已安排在 ${formatDateTime(scheduledDate)} 发布`);

        // Set alarm for scheduled publish
        chrome.alarms.create(`publish_${item.id}`, {
          when: scheduledDate.getTime()
        });

        // Save to storage for background script
        saveScheduledItem(item);
        continue;
      }
    }

    // Publish immediately
    item.status = 'publishing';
    renderQueue();
    addLog('info', `正在发布: 「${item.title}」(${publishedToday + 1}/${Math.min(state.queue.length, DAILY_PUBLISH_LIMIT - (state.publishHistory[today] || 0))})`);

    try {
      const result = await publishArticle(item);
      if (result.success) {
        item.status = 'success';
        publishedToday++;

        // 记录已发布
        if (!state.publishHistory[today]) {
          state.publishHistory[today] = 0;
        }
        state.publishHistory[today]++;

        // 添加到已发布列表
        if (!state.publishedArticles.includes(item.title)) {
          state.publishedArticles.push(item.title);
        }

        // 标记文件为已发布
        const mdFile = state.mdFiles.find(f => f.title === item.title);
        if (mdFile) {
          mdFile.published = true;
        }

        saveState();
        addLog('success', `✅ 「${item.title}」发布成功 (今日已发布 ${state.publishHistory[today]}/${DAILY_PUBLISH_LIMIT})`);

        // 更新每日限制徽章
        updateDailyLimitBadge();
      } else {
        item.status = 'failed';
        item.error = result.message;
        addLog('error', `❌ 「${item.title}」发布失败: ${result.message}`);
      }
    } catch (e) {
      item.status = 'failed';
      item.error = e.message;
      addLog('error', `❌ 「${item.title}」发布异常: ${e.message}`);
    }

    renderQueue();

    // Delay between publishes (随机30-60秒，模拟人的操作)
    if (i < state.queue.length - 1 && publishedToday < DAILY_PUBLISH_LIMIT) {
      const randomDelay = 30000 + Math.random() * 30000; // 30-60秒
      addLog('info', `等待 ${Math.round(randomDelay / 1000)} 秒后继续发布下一篇...`);
      await delay(randomDelay);
    }
  }

  state.publishing = false;
  $('#btnPublishAll').disabled = false;

  const success = state.queue.filter(i => i.status === 'success').length;
  const failed = state.queue.filter(i => i.status === 'failed').length;
  const scheduled = state.queue.filter(i => i.status === 'scheduled').length;
  const todayTotal = state.publishHistory[today] || 0;

  addLog('info', `发布完成: ${success} 成功, ${failed} 失败, ${scheduled} 已排期 (今日共 ${todayTotal}/${DAILY_PUBLISH_LIMIT})`);
  showToast(`发布完成: ${success} 成功, ${failed} 失败 (今日共 ${todayTotal}/${DAILY_PUBLISH_LIMIT})`, success > 0 ? 'success' : 'error');

  // 刷新文件列表，移除已发布的文章
  renderFileList();
}

async function publishArticle(item) {
  try {
    // Upload cover image first if exists (via background script)
    let coverUrl = '';
    if (item.cover) {
      addLog('info', '正在上传封面图...');
      try {
        const uploadResult = await new Promise((resolve, reject) => {
          chrome.runtime.sendMessage({ type: 'uploadImage', base64: item.cover }, (resp) => {
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
            } else {
              resolve(resp || {});
            }
          });
        });
        coverUrl = uploadResult.url || '';
        if (coverUrl) {
          addLog('success', '封面图已上传 ✓');
        } else {
          addLog('warn', '封面图上传失败，将不带封面发布');
        }
      } catch (e) {
        addLog('warn', '封面图上传异常: ' + e.message);
      }
    }

    // Build article data
    const articleData = {
      title: item.title,
      content: item.content,
      html: item.html || parseMarkdown(item.content),
      tags: item.tags || [],
      fanOnly: true,
      articleType: item.articleType || '1',
      publishType: item.publishType || 'publish',
      coverUrl: coverUrl,
      coverBase64: item.cover || ''
    };

    // Method 1: API 直接发布
    addLog('info', '正在通过 API 发布...');
    try {
      const apiResult = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({
          type: 'publishViaApi',
          item: {
            title: articleData.title,
            content: articleData.content,
            html: articleData.html,
            tags: articleData.tags,
            fanOnly: true,
            articleType: articleData.articleType,
            publishType: articleData.publishType,
            coverUrl: articleData.coverUrl
          }
        }, (resp) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(resp || { success: false, message: 'background 无响应' });
          }
        });
      });

      addLog('info', 'API 返回: ' + JSON.stringify(apiResult).substring(0, 200));

      // Strict check: only trust API success if we got a real article ID/URL back
      if (apiResult.success && apiResult.data) {
        const articleId = apiResult.data.article_id || apiResult.data.id || apiResult.data.url;
        if (articleId) {
          addLog('success', 'API 确认发布成功，文章 ID: ' + articleId);
          // Double-verify: try to find the article in the blog list
          try {
            const verifyResult = await new Promise((resolve) => {
              chrome.runtime.sendMessage({ type: 'verifyArticle', title: item.title }, (resp) => {
                resolve(resp || {});
              });
            });
            if (verifyResult.verified) {
              addLog('success', '✅ 已在博客列表中确认文章存在');
            } else {
              addLog('info', '博客列表验证: ' + (verifyResult.reason || '未找到，可能需要等待几秒'));
            }
          } catch (e) { /* ignore verification errors */ }
          return { success: true, message: '已通过 API 发布成功，文章 ID: ' + articleId };
        }
      }

      // Even if API says success, if no article ID, treat as uncertain → fallback to editor
      if (apiResult.success) {
        addLog('warn', 'API 返回成功但未返回文章 ID，切换到编辑器方式确认...');
      } else {
        addLog('warn', 'API 发布失败: ' + (apiResult.message || '未知错误'));
      }
    } catch (e) {
      addLog('warn', 'API 发布异常: ' + e.message);
    }

    // Method 2: Fallback - 通过编辑器发布（模拟人操作）
    addLog('info', '切换到编辑器方式发布（模拟人操作）...');
    return await publishViaEditor(item, articleData);

  } catch (e) {
    console.error('Publish error:', e);
    return { success: false, message: e.message };
  }
}


async function publishViaEditor(item, articleData) {
  try {
    const tab = await chrome.tabs.create({
      url: 'https://editor.csdn.net/md/',
      active: false
    });

    addLog('info', '等待编辑器加载...');
    await waitForTabLoad(tab.id, 20000);
    await delay(8000); // Give CSDN's SPA more time to fully initialize

    // Step 1: Fill title and content
    addLog('info', '正在填入标题和内容...');
    const fillResult = await fillEditorContent(tab.id, articleData);

    if (!fillResult?.success) {
      addLog('warn', '内容填入失败: ' + (fillResult?.message || '未知错误'));
      chrome.tabs.update(tab.id, { active: true });
      return { success: false, message: '内容填入失败，请手动在编辑器中操作' };
    }

    let logMsg = '「' + item.title + '」内容已填入 (' + fillResult.contentMethod + ', ' + fillResult.attempts + '次尝试)';
    if (fillResult.verifyContent) {
      logMsg += ' 验证: "' + fillResult.verifyContent + '..."';
    }
    addLog('success', logMsg);

    // Wait for editor to process the content change
    await delay(3000);

    // Step 2: Click "发布文章" button to open publish dialog
    addLog('info', '正在点击"发布文章"按钮打开发布对话框...');
    const openResult = await clickPublishArticleButton(tab.id);

    if (!openResult?.clicked) {
      addLog('warn', '未找到"发布文章"按钮，请手动发布');
      chrome.tabs.update(tab.id, { active: true });
      return { success: false, message: '未找到发布按钮，请手动在编辑器中点击发布' };
    }

    addLog('info', '已点击"发布文章"按钮 (' + (openResult.method || '') + ', 文字: "' + (openResult.text || '') + '")');

    // Wait for publish dialog to fully load
    addLog('info', '等待发布对话框加载...');
    await delay(5000);

    // Step 3: Verify dialog is open
    const dialogCheck = await verifyPublishDialogOpen(tab.id);
    if (!dialogCheck?.open) {
      addLog('warn', '发布对话框未检测到，等待更长时间...');
      await delay(5000);
      const retryCheck = await verifyPublishDialogOpen(tab.id);
      if (!retryCheck?.open) {
        addLog('warn', '发布对话框仍未打开，可能需要手动操作');
        chrome.tabs.update(tab.id, { active: true });
        return { success: false, message: '发布对话框未打开，请手动在页面中操作' };
      }
    }
    addLog('success', '发布对话框已打开 ✓');

    // Step 4: Set cover image (if available)
    // CSDN uses vue-image-crop-upload component:
    //   1. button.upload-img-box → triggers input[type="file"].el-upload__input
    //   2. File selected → crop editor (.vue-image-crop-upload) opens
    //   3. User clicks "确认上传" (.vicp-operate-btn) → image uploaded
    if (articleData.coverBase64 || articleData.coverUrl) {
      try {
        addLog('info', '正在设置封面图...');
        let coverSet = false;
        for (let coverAttempt = 0; coverAttempt < 3 && !coverSet; coverAttempt++) {
          if (coverAttempt > 0) { addLog('info', '封面上传重试 (' + (coverAttempt + 1) + '/3)...'); await delay(3000); }
          const coverResult = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            world: 'MAIN',
            func: (coverBase64) => {
              return new Promise((resolve) => {
                const debug = [];

                function base64ToFile(base64, filename) {
                  const arr = base64.split(',');
                  const mime = arr[0].match(/:(.*?);/)?.[1] || 'image/png';
                  const bstr = atob(arr[1] || '');
                  const u8arr = new Uint8Array(bstr.length);
                  for (let i = 0; i < bstr.length; i++) u8arr[i] = bstr.charCodeAt(i);
                  return new File([u8arr], filename, { type: mime });
                }

                const doCover = async () => {
                  await new Promise(r => setTimeout(r, 2000));

                  // Find the publish dialog
                  const modal = document.querySelector(
                    '.modal__publish-article, .el-dialog__wrapper, ' +
                    '[class*="publish-modal"], [class*="publish-dialog"], ' +
                    '.el-dialog'
                  );
                  const searchRoot = modal || document;

                  // ===== Find the file input =====
                  // CSDN structure: .el-upload contains button.upload-img-box + input[type="file"].el-upload__input
                  let coverFileInput = null;

                  // Priority 1: Find input[type="file"] with accept for images near cover area
                  const allFileInputs = searchRoot.querySelectorAll('input[type="file"]');
                  for (const fi of allFileInputs) {
                    const accept = fi.getAttribute('accept') || '';
                    // Match .png,.jpg,.jpeg,.gif or image/*
                    if ((accept.includes('.png') || accept.includes('.jpg') || accept.includes('image')) &&
                        fi.classList.contains('el-upload__input')) {
                      coverFileInput = fi;
                      debug.push('found el-upload__input: accept=' + accept);
                      break;
                    }
                  }

                  // Priority 2: Any file input in cover/upload area
                  if (!coverFileInput) {
                    for (const fi of allFileInputs) {
                      const accept = fi.getAttribute('accept') || '';
                      if (accept.includes('.png') || accept.includes('.jpg') || accept.includes('image')) {
                        const parent = fi.closest('[class*="cover"], .el-upload, [class*="upload"]');
                        if (parent) {
                          coverFileInput = fi;
                          debug.push('found file input in cover area: accept=' + accept);
                          break;
                        }
                      }
                    }
                  }

                  // Priority 3: Any file input with image accept
                  if (!coverFileInput) {
                    for (const fi of allFileInputs) {
                      const accept = fi.getAttribute('accept') || '';
                      if (accept.includes('image') || accept.includes('.png')) {
                        coverFileInput = fi;
                        debug.push('found image file input globally: accept=' + accept);
                        break;
                      }
                    }
                  }

                  if (!coverFileInput) {
                    debug.push('no file input found at all');
                    resolve({ success: false, debug });
                    return;
                  }

                  // ===== Inject file into the file input =====
                  const file = base64ToFile(coverBase64, 'cover.png');
                  debug.push('injecting file: ' + file.name + ' ' + file.size + ' bytes, type=' + file.type);

                  const dt = new DataTransfer();
                  dt.items.add(file);
                  coverFileInput.files = dt.files;

                  // Dispatch change event — this triggers vue-image-crop-upload to open
                  coverFileInput.dispatchEvent(new Event('change', { bubbles: true }));
                  coverFileInput.dispatchEvent(new Event('input', { bubbles: true }));
                  debug.push('file injected, change event dispatched');

                  // ===== Wait for the crop editor to appear =====
                  // vue-image-crop-upload has class .vue-image-crop-upload and contains .vicp-operate-btn
                  debug.push('waiting for crop editor...');
                  let cropEditor = null;
                  for (let w = 0; w < 20; w++) {
                    await new Promise(r => setTimeout(r, 500));
                    // The crop editor might be a child of the upload area or a sibling
                    cropEditor = document.querySelector('.vue-image-crop-upload:not([aria-hidden="true"])')
                      || document.querySelector('.vicp-wrap');
                    if (cropEditor) {
                      // Check if it's actually visible (not display:none)
                      const style = window.getComputedStyle(cropEditor);
                      if (style.display !== 'none' && style.visibility !== 'hidden') {
                        debug.push('crop editor visible after ' + ((w + 1) * 500) + 'ms');
                        break;
                      }
                      cropEditor = null; // not visible yet
                    }
                  }

                  if (!cropEditor) {
                    debug.push('crop editor did not appear');
                    // Maybe the file was injected but crop editor didn't open
                    // Try clicking the upload button first, then re-inject
                    const coverBtn = searchRoot.querySelector('button.upload-img-box');
                    if (coverBtn) {
                      debug.push('trying: click upload button first...');
                      coverBtn.click();
                      await new Promise(r => setTimeout(r, 2000));
                      // Re-inject
                      const dt2 = new DataTransfer();
                      dt2.items.add(file);
                      coverFileInput.files = dt2.files;
                      coverFileInput.dispatchEvent(new Event('change', { bubbles: true }));
                      await new Promise(r => setTimeout(r, 3000));
                      cropEditor = document.querySelector('.vue-image-crop-upload:not([aria-hidden="true"])')
                        || document.querySelector('.vicp-wrap');
                      if (cropEditor) {
                        const style = window.getComputedStyle(cropEditor);
                        if (style.display === 'none' || style.visibility === 'hidden') cropEditor = null;
                      }
                    }
                  }

                  if (!cropEditor) {
                    debug.push('crop editor still not found, trying Vuex store approach...');
                    // Fallback: try to set cover via Vuex store directly
                    try {
                      const appEl = document.getElementById('app');
                      if (appEl && appEl.__vue__ && appEl.__vue__.$store) {
                        const store = appEl.__vue__.$store;
                        const currentFile = store.getters['file/current'];
                        if (currentFile) {
                          // We need an image URL. Try to get one by uploading via CSDN's internal API
                          // First check if csdn.upload exists
                          if (window.csdn && window.csdn.upload && window.csdn.upload.uploadImg) {
                            debug.push('uploading via csdn.upload.uploadImg...');
                            const uploadResult = await window.csdn.upload.uploadImg({
                              file: file, appName: 'blog', imageDir: ''
                            });
                            debug.push('upload result: ' + JSON.stringify(uploadResult).substring(0, 200));
                            if (uploadResult && uploadResult.code === 200 && uploadResult.data) {
                              const coverUrl = uploadResult.data.url || uploadResult.data.imageUrl || '';
                              if (coverUrl) {
                                const updates = Object.assign({}, currentFile, {
                                  coverimages: [coverUrl], covertype: 2
                                });
                                store.dispatch('file/patchCurrent', updates);
                                debug.push('set cover via store: ' + coverUrl.substring(0, 60));
                                resolve({ success: true, method: 'apiUpload+store', coverUrl, debug });
                                return;
                              }
                            }
                          }
                          debug.push('csdn.upload.uploadImg not available or failed');
                        }
                      }
                    } catch (e) { debug.push('store fallback error: ' + e.message); }

                    resolve({ success: false, debug });
                    return;
                  }

                  // ===== Click "确认上传" button in the crop editor =====
                  // .vicp-operate contains .vicp-operate-btn with text "确认上传"
                  debug.push('looking for confirm upload button...');
                  let confirmBtn = cropEditor.querySelector('.vicp-operate-btn');

                  if (!confirmBtn) {
                    // Try by text
                    const allBtns = cropEditor.querySelectorAll('button, .btn, div, span');
                    for (const btn of allBtns) {
                      const text = btn.textContent.trim();
                      if (text === '确认上传' || text === '确定' || text === '确认') {
                        confirmBtn = btn;
                        debug.push('found confirm button by text: ' + text);
                        break;
                      }
                    }
                  }

                  if (confirmBtn) {
                    debug.push('clicking "确认上传" button...');
                    // Wait a bit for the image to load in the crop editor
                    await new Promise(r => setTimeout(r, 2000));
                    confirmBtn.click();
                    debug.push('clicked confirm button');

                    // Wait for upload to complete
                    await new Promise(r => setTimeout(r, 3000));

                    // Verify: check if preview image has a src now
                    const previewImg = searchRoot.querySelector('.preview-box .preview, .cover-upload-box img[src], .preview img[src]');
                    if (previewImg && previewImg.src && previewImg.src.startsWith('http')) {
                      debug.push('preview image found: ' + previewImg.src.substring(0, 60));
                      resolve({ success: true, method: 'cropEditorConfirm', debug });
                      return;
                    }

                    // Check if crop editor closed (another success indicator)
                    const editorStillOpen = document.querySelector('.vue-image-crop-upload:not([aria-hidden="true"])');
                    if (!editorStillOpen) {
                      debug.push('crop editor closed, likely success');
                      resolve({ success: true, method: 'cropEditorConfirm+closed', debug });
                      return;
                    }

                    debug.push('confirm clicked but verification unclear');
                    resolve({ success: true, method: 'cropEditorConfirm(unverified)', debug });
                  } else {
                    debug.push('confirm button not found in crop editor');
                    resolve({ success: false, debug });
                  }
                };
                doCover();
              });
            },
            args: [articleData.coverBase64 || '']
          });
          const cRes = coverResult?.[0]?.result;
          if (cRes?.debug) addLog('info', '封面调试: ' + cRes.debug.join(' | '));
          if (cRes?.success) { addLog('success', '封面图已上传 ✓ (' + (cRes.method || '') + ')'); coverSet = true; }
          else if (coverAttempt === 2) addLog('warn', '封面图上传失败，请手动点击「添加封面」按钮');
        }
      } catch (e) { addLog('warn', '封面图设置异常: ' + e.message); }
    }

    // Step 5: Set fan-only visibility
    // CSDN HTML: <input type="radio" id="needfans" value="read_need_fans">
    //            <label for="needfans" class="lab-switch">粉丝可见</label>
    if (articleData.fanOnly) {
      try {
        addLog('info', '正在设置粉丝可见...');
        let fanSet = false;
        for (let fanAttempt = 0; fanAttempt < 5 && !fanSet; fanAttempt++) {
          if (fanAttempt > 0) { addLog('info', '可见范围重试 (' + (fanAttempt + 1) + '/5)...'); await delay(2000); }
          const fanResult = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            world: 'MAIN',
            func: () => {
              return new Promise((resolve) => {
                const debug = [];
                const doFan = async () => {
                  await new Promise(r => setTimeout(r, 1500));

                  // ===== Helper: verify radio is checked =====
                  const verifyChecked = () => {
                    const r = document.getElementById('needfans');
                    return r && r.checked === true;
                  };

                  // ===== Method 1: label.click() — most natural, works with Vue =====
                  // <label for="needfans" class="lab-switch">粉丝可见</label>
                  const label = document.querySelector('label[for="needfans"]');
                  if (label) {
                    debug.push('found label[for=needfans]: "' + label.textContent.trim() + '"');
                    label.click();
                    await new Promise(r => setTimeout(r, 1000));
                    if (verifyChecked()) {
                      debug.push('label.click() → radio checked ✓');
                      resolve({ success: true, method: 'labelClick', debug });
                      return;
                    }
                    debug.push('label.click() did not check radio, trying mouse events...');
                    // Try with explicit mouse events
                    label.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
                    await new Promise(r => setTimeout(r, 800));
                    if (verifyChecked()) {
                      resolve({ success: true, method: 'labelMouseClick', debug });
                      return;
                    }
                  } else {
                    debug.push('label[for=needfans] NOT found');
                  }

                  // ===== Method 2: Direct radio.click() =====
                  // <input type="radio" id="needfans" value="read_need_fans">
                  const radio = document.getElementById('needfans');
                  if (radio) {
                    debug.push('found radio #needfans: value=' + radio.value + ', checked=' + radio.checked + ', type=' + radio.type);
                    if (!radio.checked) {
                      radio.click();
                      await new Promise(r => setTimeout(r, 1000));
                      if (verifyChecked()) {
                        debug.push('radio.click() → checked ✓');
                        resolve({ success: true, method: 'radioClick', debug });
                        return;
                      }
                      // Force set
                      debug.push('radio.click() did not work, trying force checked + dispatch...');
                      radio.checked = true;
                      radio.dispatchEvent(new Event('change', { bubbles: true }));
                      radio.dispatchEvent(new Event('input', { bubbles: true }));
                      await new Promise(r => setTimeout(r, 500));
                      if (verifyChecked()) {
                        resolve({ success: true, method: 'radioForce', debug });
                        return;
                      }
                    } else {
                      debug.push('radio already checked');
                      resolve({ success: true, method: 'alreadyChecked', debug });
                      return;
                    }
                  } else {
                    debug.push('radio #needfans NOT found by ID');
                  }

                  // ===== Method 3: Find radio by value attribute =====
                  const radioByValue = document.querySelector('input[type="radio"][value="read_need_fans"]');
                  if (radioByValue) {
                    debug.push('found radio by value=read_need_fans, id=' + radioByValue.id);
                    radioByValue.click();
                    await new Promise(r => setTimeout(r, 800));
                    if (radioByValue.checked) {
                      resolve({ success: true, method: 'radioByValue', debug });
                      return;
                    }
                    radioByValue.checked = true;
                    radioByValue.dispatchEvent(new Event('change', { bubbles: true }));
                    await new Promise(r => setTimeout(r, 500));
                    if (radioByValue.checked) {
                      resolve({ success: true, method: 'radioByValueForce', debug });
                      return;
                    }
                  }

                  // ===== Method 4: Find "粉丝可见" text and click parent =====
                  const allLabels = document.querySelectorAll('label.lab-switch, label[for]');
                  for (const lbl of allLabels) {
                    const text = lbl.textContent.trim();
                    if (text === '粉丝可见' || text === '仅粉丝可见') {
                      debug.push('found label by text: "' + text + '", for=' + (lbl.htmlFor || 'none'));
                      lbl.click();
                      await new Promise(r => setTimeout(r, 800));
                      // Check the associated radio
                      const associatedRadio = lbl.htmlFor ? document.getElementById(lbl.htmlFor) : null;
                      if (associatedRadio && associatedRadio.checked) {
                        resolve({ success: true, method: 'textLabelClick', debug });
                        return;
                      }
                      // Check needfans specifically
                      if (verifyChecked()) {
                        resolve({ success: true, method: 'textLabelClick2', debug });
                        return;
                      }
                    }
                  }

                  // ===== Method 5: All radios — find by value =====
                  const allRadios = document.querySelectorAll('input[type="radio"]');
                  debug.push('total radios on page: ' + allRadios.length);
                  for (const r of allRadios) {
                    debug.push('  radio: id=' + r.id + ', name=' + r.name + ', value=' + r.value + ', checked=' + r.checked);
                    if (r.value === 'read_need_fans' || r.id === 'needfans') {
                      r.click();
                      await new Promise(r => setTimeout(r, 800));
                      if (r.checked) {
                        resolve({ success: true, method: 'allRadiosClick', debug });
                        return;
                      }
                      r.checked = true;
                      r.dispatchEvent(new Event('change', { bubbles: true }));
                      if (r.checked) {
                        resolve({ success: true, method: 'allRadiosForce', debug });
                        return;
                      }
                    }
                  }

                  // ===== Method 6: Vuex store =====
                  try {
                    const appEl = document.getElementById('app');
                    if (appEl && appEl.__vue__ && appEl.__vue__.$store) {
                      const store = appEl.__vue__.$store;
                      const currentFile = store.getters['file/current'];
                      if (currentFile) {
                        debug.push('current readType: ' + currentFile.readType);
                        const updates = Object.assign({}, currentFile, { readType: 'read_need_fans' });
                        store.dispatch('file/patchCurrent', updates);
                        await new Promise(r => setTimeout(r, 500));
                        const verify = store.getters['file/current'];
                        debug.push('verify readType: ' + verify.readType);
                        if (verify.readType === 'read_need_fans') {
                          resolve({ success: true, method: 'vuexStore', debug });
                          return;
                        }
                      }
                    }
                  } catch (e) { debug.push('vuex error: ' + e.message); }

                  debug.push('ALL fan-only methods failed');
                  resolve({ success: false, debug });
                };
                doFan();
              });
            }
          });
          const fRes = fanResult?.[0]?.result;
          if (fRes?.debug) addLog('info', '可见范围调试: ' + fRes.debug.join(' | '));
          if (fRes?.success) { addLog('success', '已设置为粉丝可见 ✓ (' + (fRes.method || '') + ')'); fanSet = true; }
          else if (fanAttempt === 4) addLog('warn', '粉丝可见设置失败，请手动在弹窗中选择');
        }
      } catch (e) { addLog('warn', '可见范围设置异常: ' + e.message); }
    }

    await delay(2000);

    // Step 6: Click the final "确认发布" button in the publish dialog
    addLog('info', '正在点击确认发布按钮...');
    const submitResult = await clickConfirmPublishButton(tab.id);

    if (submitResult?.clicked) {
      addLog('success', '已确认发布 (' + (submitResult.text || submitResult.method) + ')');

      // Wait for publish to complete
      await delay(5000);

      // Check for success indicators (dialog closed, URL changed, etc.)
      const postCheck = await checkPublishSuccess(tab.id, item.title);
      if (postCheck?.success) {
        addLog('success', '✅ 发布成功已确认');
        try { await chrome.tabs.remove(tab.id); } catch (e) { /* ignore */ }
        return { success: true, message: '已自动发布成功' };
      } else {
        addLog('info', '发布状态: ' + (postCheck?.reason || '未知'));
        // Even if we can't confirm, the button was clicked — report partial success
        try { await chrome.tabs.remove(tab.id); } catch (e) { /* ignore */ }
        return { success: true, message: '已点击发布按钮，请检查 CSDN 博客确认' };
      }
    } else if (submitResult?.modalFound) {
      addLog('warn', '发布对话框已打开但未找到确认按钮，请手动点击发布');
      chrome.tabs.update(tab.id, { active: true });
      return { success: false, message: '发布对话框已打开，请手动点击确认发布按钮' };
    } else {
      addLog('info', '发布对话框未检测到，可能已直接发布或需要手动操作');
      chrome.tabs.update(tab.id, { active: true });
      return { success: false, message: '未检测到发布对话框，请手动在页面中点击发布' };
    }
  } catch (e) {
    return { success: false, message: '编辑器操作失败: ' + e.message };
  }
}

// ===== Fill editor content (title + body) =====
async function fillEditorContent(tabId, articleData) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: (data) => {
      return new Promise((resolve) => {
        let attempts = 0;
        const maxAttempts = 40;

        const tryFill = () => {
          attempts++;
          let titleOk = false;
          let contentOk = false;
          let contentMethod = '';

          // ===== Fill Title =====
          const titleInput = document.querySelector('.article-bar__title--input')
            || document.querySelector('input[placeholder*="标题"]');
          if (titleInput) {
            const setter = Object.getOwnPropertyDescriptor(
              window.HTMLInputElement.prototype, 'value'
            ).set;
            setter.call(titleInput, data.title);
            titleInput.dispatchEvent(new Event('input', { bubbles: true }));
            titleInput.dispatchEvent(new Event('change', { bubbles: true }));
            titleInput.dispatchEvent(new InputEvent('input', {
              bubbles: true, data: data.title, inputType: 'insertText'
            }));
            titleOk = true;
          }

          // ===== Fill Content =====
          // Strategy A: Monaco editor — pushEditOperations (fires onDidChangeContent)
          try {
            if (window.monaco && window.monaco.editor) {
              const editors = window.monaco.editor.getEditors();
              if (editors && editors.length > 0) {
                const editor = editors[0];
                const model = editor.getModel();
                if (model) {
                  editor.focus();
                  const fullRange = model.getFullModelRange();
                  editor.setSelection(fullRange);

                  try {
                    model.pushEditOperations(
                      editor.getSelections(),
                      [{ range: model.getFullModelRange(), text: data.content }],
                      () => null
                    );
                    editor.trigger('keyboard', 'editor.action.selectAll', null);
                    const readBack = model.getValue();
                    if (readBack && readBack.length > 10) {
                      contentOk = true;
                      contentMethod = 'monacoPushEdit';
                    }
                  } catch (e) { /* fallback below */ }

                  if (!contentOk) {
                    try {
                      model.setValue(data.content);
                      editor.trigger('keyboard', 'editor.action.selectAll', null);
                      editor.layout();
                      const readBack = model.getValue();
                      if (readBack && readBack.length > 10) {
                        contentOk = true;
                        contentMethod = 'monacoSetValue';
                      }
                    } catch (e) { /* fallback below */ }
                  }
                }
              }
            }
          } catch (e) { console.warn('Monaco strategies failed:', e); }

          // Strategy B: Monaco textarea — execCommand
          if (!contentOk) {
            try {
              const textarea = document.querySelector('.monaco-editor .inputarea, textarea.inputarea');
              if (textarea) {
                textarea.focus();
                textarea.select();
                document.execCommand('insertText', false, data.content);
                const readBack = textarea.value;
                if (readBack && readBack.length > 10) {
                  contentOk = true;
                  contentMethod = 'monacoTextareaExec';
                }
              }
            } catch (e) { /* ignore */ }
          }

          // Strategy C: Vuex store dispatch
          if (!contentOk) {
            try {
              const appEl = document.getElementById('app');
              if (appEl && appEl.__vue__ && appEl.__vue__.$store) {
                const store = appEl.__vue__.$store;
                const currentContent = store.getters["content/current"];
                if (currentContent) {
                  store.dispatch("content/patchCurrent", Object.assign({}, currentContent, { text: data.content }));
                  contentOk = true;
                  contentMethod = 'vuexDispatch';
                }
              }
            } catch (e) { /* ignore */ }
          }

          // Strategy D: Vue component tree — clEditor
          if (!contentOk) {
            try {
              const layoutEl = document.querySelector('.layout');
              if (layoutEl && layoutEl.__vue__) {
                const findEditor = (component) => {
                  if (component.clEditor) return component.clEditor;
                  if (component.Zn && component.Zn.clEditor) return component.Zn.clEditor;
                  if (component.$children) {
                    for (const child of component.$children) {
                      const found = findEditor(child);
                      if (found) return found;
                    }
                  }
                  return null;
                };
                const editor = findEditor(layoutEl.__vue__);
                if (editor && typeof editor.setContent === 'function') {
                  editor.setContent(data.content);
                  contentOk = true;
                  contentMethod = 'vueComponentTree';
                }
              }
            } catch (e) { /* ignore */ }
          }

          // Strategy E: CodeMirror
          if (!contentOk) {
            try {
              const cmElement = document.querySelector('.CodeMirror');
              if (cmElement && cmElement.CodeMirror) {
                cmElement.CodeMirror.setValue(data.content);
                cmElement.CodeMirror.refresh();
                contentOk = true;
                contentMethod = 'codeMirror';
              }
            } catch (e) { /* ignore */ }
          }

          // Strategy F: Contenteditable execCommand
          if (!contentOk) {
            try {
              const editorEl = document.querySelector('.editor__inner');
              if (editorEl && editorEl.contentEditable === 'true') {
                editorEl.focus();
                const range = document.createRange();
                range.selectNodeContents(editorEl);
                const sel = window.getSelection();
                sel.removeAllRanges();
                sel.addRange(range);
                document.execCommand('insertText', false, data.content);
                contentOk = true;
                contentMethod = 'execCommand';
              }
            } catch (e) { /* ignore */ }
          }

          // Strategy G: Textarea fallback
          if (!contentOk) {
            try {
              const textareas = document.querySelectorAll('textarea');
              for (const ta of textareas) {
                if (ta.offsetHeight > 50 || ta.offsetWidth > 300) {
                  ta.focus();
                  ta.select();
                  document.execCommand('insertText', false, data.content);
                  contentOk = true;
                  contentMethod = 'textarea';
                  break;
                }
              }
            } catch (e) { /* ignore */ }
          }

          if (titleOk && contentOk) {
            let verifyContent = '';
            try {
              if (window.monaco && window.monaco.editor) {
                const eds = window.monaco.editor.getEditors();
                if (eds && eds.length > 0) {
                  verifyContent = eds[0].getModel().getValue().substring(0, 80);
                }
              }
            } catch (e) { /* ignore */ }

            resolve({
              success: true, titleOk, contentOk, contentMethod, attempts,
              verifyContent: verifyContent,
              contentLength: data.content.length
            });
          } else if (attempts < maxAttempts) {
            setTimeout(tryFill, 800);
          } else {
            resolve({
              success: false, titleOk, contentOk, attempts,
              message: 'title:' + titleOk + ', content:' + contentOk
            });
          }
        };

        tryFill();
      });
    },
    args: [articleData]
  });

  return results?.[0]?.result;
}

// ===== Click "发布文章" button to open publish dialog =====
async function clickPublishArticleButton(tabId) {
  const result = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: () => {
      // Priority 1: Exact class + text match
      const exactSelectors = [
        'button.btn-b-red',
        'button.btn-publish',
        '#btnPublish',
        '.publish-btn',
        '.editor-toolbar .btn-publish',
        'button[data-report-click]'
      ];

      for (const sel of exactSelectors) {
        const els = document.querySelectorAll(sel);
        for (const btn of els) {
          const text = btn.textContent.trim();
          if (text.includes('发布') && !text.includes('定时') && !text.includes('草稿')) {
            const rect = btn.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0 && !btn.disabled) {
              btn.click();
              return { clicked: true, text, method: 'selector:' + sel };
            }
          }
        }
      }

      // Priority 2: Find by exact text content
      const allButtons = document.querySelectorAll('button, a.btn, div.btn, span.btn');
      for (const btn of allButtons) {
        const text = btn.textContent.trim();
        if ((text === '发布文章' || text === '发布' || text === '确认发布' || text === '提交') &&
            !text.includes('定时') && !text.includes('草稿') && !text.includes('取消')) {
          const rect = btn.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0 && !btn.disabled) {
            btn.click();
            return { clicked: true, text, method: 'textMatch' };
          }
        }
      }

      // Priority 3: Red/primary styled button with "发布"
      for (const btn of allButtons) {
        const text = btn.textContent.trim();
        const classes = btn.className || '';
        if (text.includes('发布') && (classes.includes('red') || classes.includes('primary') || classes.includes('btn-b'))) {
          const rect = btn.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0 && !btn.disabled) {
            btn.click();
            return { clicked: true, text, method: 'styleMatch', classes: classes.substring(0, 50) };
          }
        }
      }

      return { clicked: false };
    }
  });

  return result?.[0]?.result;
}

// ===== Verify publish dialog is open =====
async function verifyPublishDialogOpen(tabId) {
  const result = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: () => {
      const selectors = [
        '.modal__publish-article',
        '.el-dialog__wrapper',
        '[class*="publish-modal"]',
        '[class*="publish-dialog"]',
        '.el-dialog'
      ];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el) {
          const style = window.getComputedStyle(el);
          if (style.display !== 'none' && style.visibility !== 'hidden') {
            return { open: true, selector: sel };
          }
        }
      }
      return { open: false };
    }
  });

  return result?.[0]?.result;
}

// ===== Click confirm publish button in the dialog =====
async function clickConfirmPublishButton(tabId) {
  const result = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: () => {
      const debug = [];

      // Find the publish dialog
      const modalSelectors = [
        '.modal__publish-article',
        '.el-dialog__wrapper',
        '[class*="publish-modal"]',
        '[class*="publish-dialog"]',
        '.el-dialog'
      ];

      let modal = null;
      for (const sel of modalSelectors) {
        const el = document.querySelector(sel);
        if (el) {
          const style = window.getComputedStyle(el);
          if (style.display !== 'none' && style.visibility !== 'hidden') {
            modal = el;
            debug.push('modal: ' + sel);
            break;
          }
        }
      }

      const searchRoot = modal || document;

      // Strategy 1: Find button in modal by text
      if (modal) {
        const allBtns = modal.querySelectorAll('button, .btn, .el-button');
        debug.push('buttons in modal: ' + allBtns.length);

        for (const btn of allBtns) {
          const text = btn.textContent.trim();
          const cls = btn.className || '';
          debug.push('  btn: "' + text + '" cls=' + cls.substring(0, 40));

          if ((text === '发布' || text === '确认发布' || text === '确定' || text === '提交' || text === '发布文章') &&
              !text.includes('取消') && !text.includes('草稿') && !text.includes('定时') && !text.includes('返回')) {
            const rect = btn.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0 && !btn.disabled) {
              btn.click();
              return { clicked: true, method: 'modal-button', text, debug };
            }
          }
        }

        // Also try red/primary styled buttons
        for (const btn of allBtns) {
          const text = btn.textContent.trim();
          const cls = btn.className || '';
          if (text.includes('发布') && (cls.includes('red') || cls.includes('primary') || cls.includes('btn-b'))) {
            const rect = btn.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0 && !btn.disabled) {
              btn.click();
              return { clicked: true, method: 'modal-styled-button', text, debug };
            }
          }
        }

        return { clicked: false, modalFound: true, debug };
      }

      // Strategy 2: Global search for red publish button
      const globalBtns = document.querySelectorAll('button.btn-b-red, button.btn-publish');
      for (const btn of globalBtns) {
        const text = btn.textContent.trim();
        if (text.includes('发布') && !text.includes('取消')) {
          const rect = btn.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0 && !btn.disabled) {
            btn.click();
            return { clicked: true, method: 'global-red-button', text, debug };
          }
        }
      }

      // Strategy 3: Message box
      const msgBox = document.querySelector('.el-message-box__wrapper');
      if (msgBox && msgBox.style.display !== 'none') {
        const cb = msgBox.querySelector('.el-button--primary, .el-button--danger');
        if (cb) {
          cb.click();
          return { clicked: true, method: 'message-box', debug };
        }
      }

      return { clicked: false, modalFound: false, debug };
    }
  });

  return result?.[0]?.result;
}

// ===== Check if publish was actually successful =====
async function checkPublishSuccess(tabId, title) {
  const result = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: (articleTitle) => {
      // Check 1: Dialog closed = likely success
      const modal = document.querySelector('.modal__publish-article, .el-dialog__wrapper');
      if (modal) {
        const style = window.getComputedStyle(modal);
        if (style.display === 'none' || style.visibility === 'hidden') {
          return { success: true, reason: 'dialog closed' };
        }
      }

      // Check 2: Success message/notification appeared
      const successMsgs = document.querySelectorAll('.el-message--success, .el-notification__content, [class*="success"]');
      for (const msg of successMsgs) {
        const text = msg.textContent.trim();
        if (text.includes('成功') || text.includes('发布')) {
          return { success: true, reason: 'success message: ' + text.substring(0, 50) };
        }
      }

      // Check 3: URL changed
      if (window.location.href.includes('article') || window.location.href.includes('blog')) {
        return { success: true, reason: 'url changed: ' + window.location.href.substring(0, 80) };
      }

      // Check 4: Page shows success text
      const bodyText = document.body.innerText || '';
      if (bodyText.includes('发布成功') || bodyText.includes('已发布')) {
        return { success: true, reason: 'page contains success text' };
      }

      return { success: false, reason: 'no success indicators found' };
    },
    args: [title]
  });

  return result?.[0]?.result;
}
function waitForTabLoad(tabId, timeout) {
  return new Promise((resolve) => {
    const listener = (id, info) => {
      if (id === tabId && info.status === 'complete') {
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
    setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    }, timeout);
  });
}

function saveScheduledItem(item) {
  chrome.storage.local.get(['scheduledItems'], (result) => {
    const items = result.scheduledItems || [];
    items.push({
      id: item.id,
      title: item.title,
      content: item.content,
      html: item.html,
      tags: item.tags,
      cover: item.cover,
      fanOnly: item.fanOnly,
      articleType: item.articleType,
      publishType: item.publishType,
      scheduledTime: item.scheduledTime
    });
    chrome.storage.local.set({ scheduledItems: items });
  });
}

// ===== Blog Management =====
let blogState = {
  status: 'publish',  // 'publish', 'draft', '' (all)
  page: 1,
  pageSize: 20,
  total: 0,
  articles: [],
  loading: false
};

function initBlog() {
  // Filter buttons
  $$('#blogFilters .blog-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('#blogFilters .blog-filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      blogState.status = btn.dataset.status;
      blogState.page = 1;
      loadBlogList();
    });
  });

  // Refresh button
  $('#btnRefreshBlog').addEventListener('click', () => {
    loadBlogList();
  });

  // Pagination
  $('#btnPrevPage').addEventListener('click', () => {
    if (blogState.page > 1) {
      blogState.page--;
      loadBlogList();
    }
  });
  $('#btnNextPage').addEventListener('click', () => {
    const totalPages = Math.ceil(blogState.total / blogState.pageSize);
    if (blogState.page < totalPages) {
      blogState.page++;
      loadBlogList();
    }
  });

  // Load when tab is clicked
  document.querySelector('.tab[data-tab="blog"]').addEventListener('click', () => {
    if (blogState.articles.length === 0) {
      loadBlogList();
    }
  });
}

async function loadBlogList() {
  if (blogState.loading) return;
  blogState.loading = true;

  const list = $('#blogList');
  list.innerHTML = '<div class="blog-loading">加载中...</div>';
  $('#blogPagination').style.display = 'none';

  try {
    // Ensure login state
    if (!state.loggedIn) {
      await checkLoginStatus();
    }

    // Build request params - CSDN blog list API
    const requestBody = {
      page: blogState.page,
      size: blogState.pageSize,
      blogUrl: (state.userInfo && state.userInfo.blogUrl) || ''
    };

    // Add status filter
    if (blogState.status === 'publish') {
      requestBody.status = 'publish';
    } else if (blogState.status === 'draft') {
      requestBody.status = 'draft';
    }

    let data = null;

    // Method 1: POST request (CSDN's actual API format)
    try {
      const resp = await fetch(CSDN_API.articleList, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Referer': 'https://mp.csdn.net/',
          'Accept': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      if (resp.ok) {
        data = await resp.json();
      }
    } catch (e) {
      console.warn('POST blog list failed:', e);
    }

    // Method 2: GET request fallback
    if (!data) {
      try {
        const params = new URLSearchParams();
        params.set('page', blogState.page);
        params.set('size', blogState.pageSize);
        if (blogState.status) params.set('status', blogState.status);
        if (state.userInfo && state.userInfo.blogUrl) {
          params.set('blogUrl', state.userInfo.blogUrl);
        }

        const resp = await fetch(`${CSDN_API.articleList}?${params.toString()}`, {
          method: 'GET',
          credentials: 'include',
          headers: {
            'Referer': 'https://mp.csdn.net/',
            'Accept': 'application/json'
          }
        });

        if (resp.ok) {
          data = await resp.json();
        }
      } catch (e) {
        console.warn('GET blog list failed:', e);
      }
    }

    if (data && data.code === 200 && data.data) {
      const articles = data.data.list || data.data.articles || data.data || [];
      blogState.total = data.data.total || data.data.count || articles.length;
      blogState.articles = Array.isArray(articles) ? articles : [];
      renderBlogList();
    } else if (data && (data.code === 401 || data.code === 403)) {
      list.innerHTML = '<div class="blog-empty">请先登录 CSDN 账号</div>';
    } else if (data) {
      list.innerHTML = `<div class="blog-empty">加载失败: ${data.msg || data.message || '未知错误'}</div>`;
    } else {
      throw new Error('API 请求无响应');
    }
  } catch (e) {
    console.error('Blog list error:', e);
    // Fallback: try to get list via content script on CSDN page
    try {
      const result = await fetchBlogListViaContentScript();
      if (result && result.length > 0) {
        blogState.articles = result;
        blogState.total = result.length;
        renderBlogList();
      } else {
        list.innerHTML = `<div class="blog-empty">加载失败: ${e.message}</div>`;
      }
    } catch (e2) {
      list.innerHTML = `<div class="blog-empty">加载失败: ${e.message}</div>`;
    }
  } finally {
    blogState.loading = false;
  }
}

async function fetchBlogListViaContentScript() {
  try {
    const tab = await chrome.tabs.create({
      url: 'https://mp.csdn.net/mp_blog/management/article',
      active: false
    });

    await waitForTabLoad(tab.id, 15000);
    await delay(5000);

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const items = document.querySelectorAll('.article-item, .blog-list-item, tr.article-row, [class*="article"]');
        const articles = [];
        items.forEach(item => {
          const titleEl = item.querySelector('.title, .article-title, a[href*="article"], td:first-child a');
          const statusEl = item.querySelector('.status, .article-status, .tag');
          const dateEl = item.querySelector('.date, .time, .article-date, td:last-child');
          if (titleEl) {
            articles.push({
              title: titleEl.textContent.trim(),
              url: titleEl.href || '',
              status: statusEl ? statusEl.textContent.trim() : '',
              date: dateEl ? dateEl.textContent.trim() : ''
            });
          }
        });
        return articles;
      }
    });

    try { await chrome.tabs.remove(tab.id); } catch (e) { /* ignore */ }
    return results?.[0]?.result || [];
  } catch (e) {
    console.warn('Content script blog list failed:', e);
    return [];
  }
}

function renderBlogList() {
  const list = $('#blogList');
  const articles = blogState.articles;

  if (!articles || articles.length === 0) {
    list.innerHTML = '<div class="blog-empty">暂无文章</div>';
    $('#blogPagination').style.display = 'none';
    return;
  }

  list.innerHTML = articles.map((article, i) => {
    const title = article.title || article.articleTitle || '无标题';
    const url = article.url || article.articleUrl || '';
    const status = article.status || article.articleStatus || blogState.status;
    const date = article.postTime || article.createTime || article.date || article.gmtCreate || '';
    const statusClass = status === 'publish' ? 'publish' : 'draft';
    const statusText = status === 'publish' ? '已发布' : '草稿';

    return `
      <div class="blog-item">
        <span class="blog-item-title" data-url="${escapeHtml(url)}" title="${escapeHtml(title)}">${escapeHtml(title)}</span>
        <span class="blog-item-status ${statusClass}">${statusText}</span>
        <span class="blog-item-date">${date ? formatDateShort(date) : ''}</span>
        <div class="blog-item-actions">
          ${url ? `<button class="blog-item-btn" data-action="open" data-url="${escapeHtml(url)}" title="查看">
            <svg viewBox="0 0 20 20" width="14" height="14"><path fill="currentColor" d="M10 12a2 2 0 100-4 2 2 0 000 4z"/><path fill="currentColor" fill-rule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clip-rule="evenodd"/></svg>
          </button>` : ''}
        </div>
      </div>
    `;
  }).join('');

  // Event listeners
  list.querySelectorAll('.blog-item-title[data-url]').forEach(el => {
    el.addEventListener('click', () => {
      const url = el.dataset.url;
      if (url) chrome.tabs.create({ url });
    });
  });

  list.querySelectorAll('[data-action="open"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const url = btn.dataset.url;
      if (url) chrome.tabs.create({ url });
    });
  });

  // Pagination
  const totalPages = Math.ceil(blogState.total / blogState.pageSize);
  if (totalPages > 1) {
    $('#blogPagination').style.display = 'flex';
    $('#blogPageInfo').textContent = `${blogState.page} / ${totalPages}`;
    $('#btnPrevPage').disabled = blogState.page <= 1;
    $('#btnNextPage').disabled = blogState.page >= totalPages;
  } else {
    $('#blogPagination').style.display = 'none';
  }
}

function formatDateShort(dateStr) {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  } catch (e) {
    return dateStr;
  }
}

// ===== Logging =====
function addLog(level, message) {
  const area = $('#logArea');
  const empty = area.querySelector('.log-empty');
  if (empty) empty.remove();

  const time = new Date().toLocaleTimeString('zh-CN');
  const line = document.createElement('div');
  line.className = 'log-line';
  line.innerHTML = `<span class="log-time">[${time}]</span> <span class="log-${level}">${escapeHtml(message)}</span>`;
  area.appendChild(line);
  area.scrollTop = area.scrollHeight;
}

// ===== State Persistence =====
function saveState() {
  chrome.storage.local.set({
    csdnState: {
      selectedTags: state.selectedTags,
      fanOnly: state.fanOnly,
      articleType: state.articleType,
      publishType: state.publishType,
      scheduleEnabled: state.scheduleEnabled,
      scheduleIntervalSec: state.scheduleIntervalSec,
      publishHistory: state.publishHistory,
      publishedArticles: state.publishedArticles,
      mdFiles: state.mdFiles.map(f => ({
        id: f.id,
        name: f.name,
        title: f.title,
        published: f.published
      }))
    }
  });
}

// 获取今天的日期字符串 (YYYY-MM-DD)
function getTodayDateString() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// 更新每日限制徽章
function updateDailyLimitBadge() {
  const badge = $('#dailyLimitBadge');
  if (badge) {
    const today = getTodayDateString();
    const todayCount = state.publishHistory[today] || 0;
    badge.textContent = `${todayCount}/${DAILY_PUBLISH_LIMIT}`;

    // 根据发布数量改变颜色
    if (todayCount >= DAILY_PUBLISH_LIMIT) {
      badge.style.background = 'rgba(255,77,79,0.1)';
      badge.style.color = '#ff4d4f';
    } else if (todayCount >= DAILY_PUBLISH_LIMIT * 0.8) {
      badge.style.background = 'rgba(250,173,20,0.1)';
      badge.style.color = '#faad14';
    } else {
      badge.style.background = 'rgba(24,144,255,0.1)';
      badge.style.color = '#1890ff';
    }
  }
}

function loadState() {
  chrome.storage.local.get(['csdnState'], (result) => {
    if (result.csdnState) {
      const s = result.csdnState;
      if (s.selectedTags && s.selectedTags.length > 0) {
        state.selectedTags = s.selectedTags;
      } else {
        state.selectedTags = DEFAULT_TAGS.slice();
      }
      renderTags();

      state.fanOnly = true;  // 永远粉丝可见
      if (s.articleType) {
        state.articleType = s.articleType;
        $('#articleType').value = s.articleType;
      }
      if (s.publishType) {
        state.publishType = s.publishType;
        $('#publishType').value = s.publishType;
      }
      if (s.scheduleEnabled) {
        state.scheduleEnabled = s.scheduleEnabled;
        $('#enableSchedule').checked = true;
        $('#scheduleOptions').style.display = 'block';
      }
      if (s.scheduleIntervalSec) {
        state.scheduleIntervalSec = s.scheduleIntervalSec;
        $('#scheduleIntervalSec').value = String(s.scheduleIntervalSec);
      }
      if (s.publishHistory) {
        state.publishHistory = s.publishHistory;
      }
      if (s.publishedArticles) {
        state.publishedArticles = s.publishedArticles;
      }
      if (s.mdFiles) {
        // 恢复文件列表（只保留元数据，不保存内容）
        // 用户需要重新选择文件夹
      }

      // 显示今日发布统计
      const today = getTodayDateString();
      const todayCount = state.publishHistory[today] || 0;
      if (todayCount > 0) {
        showToast(`今日已发布 ${todayCount}/${DAILY_PUBLISH_LIMIT} 篇`, 'info');
      }

      // 更新每日限制徽章
      updateDailyLimitBadge();
    }
  });
}

// ===== Markdown Parser =====
function parseMarkdown(md) {
  if (!md) return '';
  // Use marked.js if available (loaded from lib/marked.min.js)
  if (typeof marked !== 'undefined') {
    try {
      if (typeof marked.parse === 'function') {
        return marked.parse(md, { breaks: true, gfm: true });
      }
      return marked(md, { breaks: true, gfm: true });
    } catch (e) {
      console.warn('marked.js parse error, falling back to basic parser:', e);
    }
  }
  // Fallback basic parser
  let html = md;
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    return `<pre><code class="language-${lang}">${escapeHtml(code.trim())}</code></pre>`;
  });
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/^######\s+(.+)$/gm, '<h6>$1</h6>');
  html = html.replace(/^#####\s+(.+)$/gm, '<h5>$1</h5>');
  html = html.replace(/^####\s+(.+)$/gm, '<h4>$1</h4>');
  html = html.replace(/^###\s+(.+)$/gm, '<h3>$1</h3>');
  html = html.replace(/^##\s+(.+)$/gm, '<h2>$1</h2>');
  html = html.replace(/^#\s+(.+)$/gm, '<h1>$1</h1>');
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1">');
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  html = html.replace(/^>\s+(.+)$/gm, '<blockquote>$1</blockquote>');
  html = html.replace(/^---+$/gm, '<hr>');
  html = html.replace(/^\s*[-*+]\s+(.+)$/gm, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>\n?)+/g, '<ul>$&</ul>');
  html = html.replace(/^\s*\d+\.\s+(.+)$/gm, '<li>$1</li>');
  html = html.replace(/\n\n+/g, '</p><p>');
  html = html.replace(/\n/g, '<br>');
  if (!html.startsWith('<')) html = '<p>' + html + '</p>';
  return html;
}

// ===== Utilities =====
function showToast(message, type = 'info') {
  const toast = $('#toast');
  toast.textContent = message;
  toast.className = `toast show toast-${type}`;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.className = 'toast';
  }, 3000);
}

function escapeHtml(text) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return String(text).replace(/[&<>"']/g, c => map[c]);
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

function formatDateTime(date) {
  if (!date) return '';
  const d = new Date(date);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDatetimeLocal(date) {
  const d = new Date(date);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function statusText(status) {
  const map = {
    'waiting': '等待中',
    'publishing': '发布中',
    'success': '已发布',
    'failed': '失败',
    'scheduled': '已排期'
  };
  return map[status] || status;
}

function base64ToBlob(base64, mimeType) {
  const byteString = atob(base64.split(',')[1]);
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }
  return new Blob([ab], { type: mimeType });
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Listen for messages from background
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'publishResult') {
    const item = state.queue.find(q => q.id === message.id);
    if (item) {
      item.status = message.success ? 'success' : 'failed';
      item.error = message.error;
      renderQueue();
      addLog(message.success ? 'success' : 'error',
        message.success ? `✅ 「${item.title}」定时发布成功` : `❌ 「${item.title}」定时发布失败: ${message.error}`);
    }
  }
  if (message.type === 'loginStatus') {
    state.loggedIn = message.loggedIn;
    state.userInfo = message.userInfo;
    updateLoginUI(message.loggedIn);
  }
});

// On tab click, build queue
document.querySelector('.tab[data-tab="queue"]').addEventListener('click', () => {
  buildQueue();
});
