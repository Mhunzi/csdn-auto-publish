// ===== CSDN Auto-Publish - Background Service Worker =====

// Handle alarm-based scheduled publishing
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith('publish_')) return;

  const itemId = alarm.name.replace('publish_', '');
  console.log('[CSDN Publisher] Alarm fired for:', itemId);

  try {
    const result = await chrome.storage.local.get(['scheduledItems']);
    const items = result.scheduledItems || [];
    const itemIndex = items.findIndex(i => String(i.id) === String(itemId));

    if (itemIndex === -1) {
      console.warn('[CSDN Publisher] Scheduled item not found:', itemId);
      return;
    }

    const item = items[itemIndex];
    const publishResult = await publishViaApi(item);

    chrome.runtime.sendMessage({
      type: 'publishResult',
      id: item.id,
      success: publishResult.success,
      error: publishResult.message
    }).catch(() => {});

    items.splice(itemIndex, 1);
    await chrome.storage.local.set({ scheduledItems: items });

    chrome.notifications.create(`csdn_${itemId}`, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: publishResult.success ? 'CSDN 发布成功' : 'CSDN 发布失败',
      message: publishResult.success
        ? `「${item.title}」已成功发布到 CSDN`
        : `「${item.title}」发布失败: ${publishResult.message}`
    });

  } catch (e) {
    console.error('[CSDN Publisher] Error:', e);
  }
});

// ===== Get CSDN cookies for API calls =====
async function getCsdnCookies() {
  const domains = ['.csdn.net', 'csdn.net', 'www.csdn.net', 'blog.csdn.net', 'editor.csdn.net', '.csdn.com'];
  let allCookies = [];
  for (const domain of domains) {
    try {
      const cookies = await chrome.cookies.getAll({ domain });
      allCookies = allCookies.concat(cookies);
    } catch (e) { /* ignore */ }
  }
  // Deduplicate
  const seen = new Set();
  return allCookies.filter(c => {
    const key = `${c.domain}|${c.name}|${c.path}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ===== Build cookie string =====
async function buildCookieStr() {
  const cookies = await getCsdnCookies();
  return cookies.map(c => `${c.name}=${c.value}`).join('; ');
}

// ===== Check if user is logged in =====
async function isLoggedIn() {
  const cookies = await getCsdnCookies();
  return cookies.some(c =>
    ['UserToken', 'UserNick', 'dc_sid', 'UserInfo', 'userId'].includes(c.name) && c.value
  );
}

// ===== Publish article via CSDN API =====
async function publishViaApi(item) {
  try {
    const cookieStr = await buildCookieStr();

    if (!cookieStr) {
      return { success: false, message: '未找到 CSDN 登录 Cookie，请先登录' };
    }

    if (!(await isLoggedIn())) {
      return { success: false, message: '未检测到登录状态，请先登录 CSDN' };
    }

    // Determine if we're publishing or saving as draft
    const isDraft = item.publishType === 'draft';

    // ===== Build article payload matching CSDN's actual API format =====
    const htmlContent = item.html || item.content;
    const plainDesc = (item.content || '').substring(0, 200).replace(/[#*`\[\]!]/g, '').trim();

    const articleData = {
      title: item.title || '',
      markdowncontent: item.content || '',
      content: htmlContent || '',
      description: plainDesc,
      tags: Array.isArray(item.tags) ? item.tags.join(',') : (item.tags || ''),
      channel: 'blog',
      type: String(item.articleType || '1'),        // 1=原创, 2=转载, 4=翻译
      status: isDraft ? '2' : '0',                  // 0=发布, 2=草稿
      readType: 'read_need_fans',                    // 仅粉丝可见
      not_share: false,
      authorized: false,
      groups: '',
      vote_id: 0,
      vote_score: 0
    };

    // Set cover image if available
    if (item.coverUrl) {
      articleData.cover_images = [item.coverUrl];
      articleData.cover_type = 2; // 2=自定义封面
    }

    // ===== Use the CORRECT CSDN API endpoints =====
    const endpoint = isDraft
      ? 'https://bizapi.csdn.net/blog/ph/web/write/draftArticle'
      : 'https://bizapi.csdn.net/blog/ph/web/write/postArticle';

    console.log('[CSDN Publisher] Publishing:', item.title, 'endpoint:', endpoint, 'isDraft:', isDraft, 'contentLen:', (item.content || '').length);

    const resp = await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
        'Referer': 'https://editor.csdn.net/',
        'Origin': 'https://editor.csdn.net',
        'Cookie': cookieStr,
        'User-Agent': navigator.userAgent
      },
      body: JSON.stringify(articleData)
    });

    const data = await resp.json();
    console.log('[CSDN Publisher] API response:', resp.status, JSON.stringify(data).substring(0, 500));

    // ===== Strict success check =====
    // CSDN API returns {code: 200, data: {...}} on success
    // We need to verify we got a REAL article back, not just a 200 status
    if (resp.ok && data.code === 200) {
      // Case 1: Has data object with article ID — definite success
      if (data.data && typeof data.data === 'object') {
        const articleId = data.data.article_id || data.data.id || data.data.url;
        if (articleId) {
          console.log('[CSDN Publisher] Success! Article ID:', articleId);
          return { success: true, data: data.data, articleId };
        }
      }
      // Case 2: Has status=true — likely success
      if (data.status === true) {
        return { success: true, data: data.data };
      }
      // Case 3: code=200 but no data/status — this is AMBIGUOUS
      // CSDN sometimes returns {code: 200, message: "success"} without data
      // Treat as success ONLY if message contains "success" or "成功"
      if (data.message && (data.message.includes('success') || data.message.includes('成功'))) {
        return { success: true, data: data.data, message: data.message };
      }
      // Case 4: code=200 but no useful data — report as uncertain
      console.warn('[CSDN Publisher] API returned 200 but no article data:', data);
      return {
        success: false,
        message: 'API 返回 200 但未确认发布成功: ' + (data.message || data.msg || JSON.stringify(data).substring(0, 200))
      };
    }

    // Check for known error codes
    if (data.code === 401 || data.code === 403) {
      return { success: false, message: '登录已过期，请重新登录 CSDN' };
    }

    if (data.code === 400) {
      return { success: false, message: '请求参数错误: ' + (data.message || data.msg || JSON.stringify(data)) };
    }

    // If we got here, it's not a clear success
    const errorMsg = data.message || data.msg || data.error || JSON.stringify(data);
    console.warn('[CSDN Publisher] Unclear response:', data);
    return { success: false, message: 'API 返回异常: ' + errorMsg };

  } catch (e) {
    console.error('[CSDN Publisher] Publish error:', e);
    return { success: false, message: e.message };
  }
}

// ===== Upload image to CSDN (2-step: get signature → upload to OSS) =====
async function uploadImageToCsdn(base64Data) {
  try {
    const cookieStr = await buildCookieStr();

    // Convert base64 to blob
    const arr = base64Data.split(',');
    const mime = arr[0].match(/:(.*?);/)?.[1] || 'image/png';
    const bstr = atob(arr[1] || '');
    const u8arr = new Uint8Array(bstr.length);
    for (let i = 0; i < bstr.length; i++) u8arr[i] = bstr.charCodeAt(i);
    const blob = new Blob([u8arr], { type: mime });

    // Step 1: Get upload signature from CSDN
    const imageSuffix = mime.split('/')[1] || 'png';
    const signResp = await fetch('https://bizapi.csdn.net/resource-api/v1/image/direct/upload/signature', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
        'Cookie': cookieStr,
        'Referer': 'https://editor.csdn.net/',
        'Origin': 'https://editor.csdn.net'
      },
      body: JSON.stringify({
        imageTemplate: '',
        appName: 'blog',
        imageSuffix: imageSuffix
      })
    });

    const signData = await signResp.json();
    console.log('[CSDN Publisher] Signature response:', signData.code, JSON.stringify(signData).substring(0, 300));

    if (signData.code !== 200 || !signData.data) {
      console.warn('[CSDN Publisher] Signature failed:', signData.message || signData.msg);
      return '';
    }

    const signInfo = signData.data;

    // Step 2: Upload file to cloud storage (OSS/OBS)
    const uploadFormData = new FormData();
    const fileName = `cover_${Date.now()}.${imageSuffix}`;

    uploadFormData.append('file', blob, fileName);

    if (signInfo.provider === 'obs') {
      // Huawei OBS
      uploadFormData.append('key', signInfo.filePath);
      uploadFormData.append('policy', signInfo.policy);
      uploadFormData.append('signature', signInfo.signature);
      uploadFormData.append('callbackBody', signInfo.callbackBody);
      uploadFormData.append('callbackBodyType', signInfo.callbackBodyType);
      uploadFormData.append('callbackUrl', signInfo.callbackUrl);
      uploadFormData.append('AccessKeyId', signInfo.accessId);
    } else {
      // Aliyun OSS
      uploadFormData.append('key', signInfo.filePath);
      uploadFormData.append('policy', signInfo.policy);
      uploadFormData.append('signature', signInfo.signature);
      uploadFormData.append('callback', signInfo.callbackUrl);
      uploadFormData.append('OSSAccessKeyId', signInfo.accessId);
      if (signInfo.callbackBody) uploadFormData.append('callbackBody', signInfo.callbackBody);
      if (signInfo.callbackBodyType) uploadFormData.append('callbackBodyType', signInfo.callbackBodyType);
    }

    // Custom params
    if (signInfo.customParam) {
      for (const [k, v] of Object.entries(signInfo.customParam)) {
        uploadFormData.append('x:' + k, v);
      }
    }

    const uploadResp = await fetch(signInfo.host, {
      method: 'POST',
      body: uploadFormData
    });

    const uploadResult = await uploadResp.json();
    console.log('[CSDN Publisher] Upload result:', uploadResp.status, JSON.stringify(uploadResult).substring(0, 300));

    // Extract image URL from response
    if (uploadResult.code === 200 && uploadResult.data) {
      return uploadResult.data.url || uploadResult.data.imageUrl || uploadResult.data;
    }
    if (uploadResult.status === true || uploadResult.Location) {
      return uploadResult.data?.url || uploadResult.data?.imageUrl || uploadResult.Location || '';
    }
    return '';
  } catch (e) {
    console.error('[CSDN Publisher] Upload image error:', e);
    return '';
  }
}

// ===== Verify article was actually published =====
async function verifyArticlePublished(title) {
  try {
    const cookieStr = await buildCookieStr();
    if (!cookieStr) return { verified: false, reason: 'no cookies' };

    // Try to find the article in the blog list
    const resp = await fetch('https://bizapi.csdn.net/blog/ph/web/blog/list', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'Referer': 'https://mp.csdn.net/',
        'Cookie': cookieStr
      },
      body: JSON.stringify({ page: 1, size: 5, status: 'publish' })
    });

    const data = await resp.json();
    if (data.code === 200 && data.data) {
      const articles = data.data.list || data.data.articles || [];
      const found = articles.some(a =>
        (a.title || a.articleTitle || '').trim() === title.trim()
      );
      return { verified: found, articles: articles.length };
    }
    return { verified: false, reason: 'api error', data };
  } catch (e) {
    return { verified: false, reason: e.message };
  }
}

// Handle extension install
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('[CSDN Publisher] Extension installed');
    chrome.storage.local.set({
      scheduledItems: [],
      csdnState: {}
    });
  }
});

// Handle messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'checkCookies') {
    getCsdnCookies().then(cookies => {
      const hasToken = cookies.some(c =>
        c.name === 'UserToken' || c.name === 'UserNick' || c.name === 'dc_sid'
      );
      sendResponse({ loggedIn: hasToken });
    });
    return true;
  }

  if (message.type === 'publishViaApi') {
    publishViaApi(message.item).then(result => {
      console.log('[CSDN Publisher] API result:', JSON.stringify(result));
      sendResponse(result);
    }).catch(e => {
      console.error('[CSDN Publisher] API error:', e);
      sendResponse({ success: false, message: e.message });
    });
    return true;
  }

  if (message.type === 'verifyArticle') {
    verifyArticlePublished(message.title).then(result => {
      sendResponse(result);
    }).catch(e => {
      sendResponse({ verified: false, reason: e.message });
    });
    return true;
  }

  if (message.type === 'uploadImage') {
    uploadImageToCsdn(message.base64).then(url => {
      console.log('[CSDN Publisher] Upload result:', url);
      sendResponse({ url });
    }).catch(e => {
      console.error('[CSDN Publisher] Upload error:', e);
      sendResponse({ url: '' });
    });
    return true;
  }

  if (message.type === 'setAlarm') {
    chrome.alarms.create(`publish_${message.id}`, {
      when: message.when
    });
    sendResponse({ success: true });
    return true;
  }

  if (message.type === 'clearAlarms') {
    chrome.alarms.clearAll();
    sendResponse({ success: true });
    return true;
  }
});
