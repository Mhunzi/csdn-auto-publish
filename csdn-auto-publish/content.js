// ===== CSDN Auto-Publish - Content Script =====
// Runs on CSDN editor pages to assist with article publishing

(function() {
  'use strict';

  // Listen for messages from popup/background
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    switch (message.type) {
      case 'fillArticle':
        fillArticle(message.data).then(sendResponse);
        return true;
      case 'getPageInfo':
        sendResponse(getPageInfo());
        return true;
      case 'clickPublish':
        clickPublishButton().then(sendResponse);
        return true;
    }
  });

  // Fill article content into CSDN editor
  async function fillArticle(data) {
    try {
      // Wait for editor to be ready
      await waitForElement('.article-bar__title--input, .editor__inner, .editor, #editor, .monaco-editor', 20000);

      // Fill title
      const titleSelectors = [
        '.article-bar__title--input',
        'input[placeholder*="标题"]',
        '#txtTitle',
        '.article-bar__title input',
        '.title-input input',
        '#article-title'
      ];

      let titleFilled = false;
      for (const sel of titleSelectors) {
        const el = document.querySelector(sel);
        if (el) {
          el.focus();
          const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype, 'value'
          ).set;
          nativeInputValueSetter.call(el, data.title);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          el.dispatchEvent(new InputEvent('input', {
            bubbles: true, data: data.title, inputType: 'insertText'
          }));
          titleFilled = true;
          break;
        }
      }

      // Fill content - try multiple strategies
      let contentFilled = false;
      let contentMethod = '';

      // Strategy 1: Monaco editor — pushEditOperations (most reliable)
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
                  contentFilled = true;
                  contentMethod = 'monacoPushEdit';
                }
              } catch (e) { /* fallback below */ }

              if (!contentFilled) {
                try {
                  model.setValue(data.content);
                  editor.trigger('keyboard', 'editor.action.selectAll', null);
                  editor.layout();
                  contentFilled = true;
                  contentMethod = 'monacoSetValue';
                } catch (e) { /* ignore */ }
              }
            }
          }
        }
      } catch (e) {
        console.warn('[CSDN Publisher] Monaco direct failed:', e);
      }

      // Strategy 2: Monaco textarea — execCommand
      if (!contentFilled) {
        try {
          const textarea = document.querySelector('.monaco-editor .inputarea, textarea.inputarea');
          if (textarea) {
            textarea.focus();
            textarea.select();
            document.execCommand('insertText', false, data.content);
            contentFilled = true;
            contentMethod = 'monacoTextareaExec';
          }
        } catch (e) { /* ignore */ }
      }

      // Strategy 3: Vuex store dispatch
      if (!contentFilled) {
        try {
          const appEl = document.getElementById('app');
          if (appEl && appEl.__vue__ && appEl.__vue__.$store) {
            const store = appEl.__vue__.$store;
            const currentContent = store.getters["content/current"];
            if (currentContent) {
              store.dispatch("content/patchCurrent", Object.assign({}, currentContent, { text: data.content }));
              contentFilled = true;
              contentMethod = 'vuexDispatch';
            }
          }
        } catch (e) {
          console.warn('[CSDN Publisher] Vuex dispatch failed:', e);
        }
      }

      // Strategy 4: CodeMirror
      if (!contentFilled) {
        try {
          const cmElement = document.querySelector('.CodeMirror');
          if (cmElement && cmElement.CodeMirror) {
            cmElement.CodeMirror.setValue(data.content);
            cmElement.CodeMirror.refresh();
            contentFilled = true;
            contentMethod = 'codeMirror';
          }
        } catch (e) {
          console.warn('[CSDN Publisher] CodeMirror failed:', e);
        }
      }

      // Strategy 5: Contenteditable execCommand
      if (!contentFilled) {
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
            contentFilled = true;
            contentMethod = 'execCommand';
          }
        } catch (e) {
          console.warn('[CSDN Publisher] execCommand failed:', e);
        }
      }

      // Strategy 6: Textarea fallback
      if (!contentFilled) {
        const textareas = document.querySelectorAll('textarea');
        for (const ta of textareas) {
          if (ta.offsetHeight > 50 || ta.offsetWidth > 300) {
            ta.focus();
            const nativeTextAreaValueSetter = Object.getOwnPropertyDescriptor(
              window.HTMLTextAreaElement.prototype, 'value'
            ).set;
            nativeTextAreaValueSetter.call(ta, data.content);
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            ta.dispatchEvent(new Event('change', { bubbles: true }));
            contentFilled = true;
            contentMethod = 'textarea';
            break;
          }
        }
      }

      // Fill tags
      if (data.tags && data.tags.length > 0) {
        const tagInput = document.querySelector('#inputTag, input[placeholder*="标签"], .tag-input input');
        if (tagInput) {
          for (const tag of data.tags) {
            tagInput.focus();
            tagInput.value = tag;
            tagInput.dispatchEvent(new Event('input', { bubbles: true }));
            await delay(500);
            tagInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
            await delay(300);
          }
        }
      }

      return {
        success: titleFilled || contentFilled,
        titleFilled,
        contentFilled,
        contentMethod,
        message: `Title: ${titleFilled}, Content: ${contentFilled} (${contentMethod})`
      };

    } catch (e) {
      return { success: false, message: e.message };
    }
  }

  // Get current page info
  function getPageInfo() {
    return {
      url: window.location.href,
      title: document.title,
      isEditor: !!document.querySelector('.editor__inner, .editor_content_wrap, .CodeMirror, #editor, .monaco-editor'),
      hasTitle: !!document.querySelector('.article-bar__title--input, #txtTitle, input[placeholder*="标题"]'),
      hasContent: !!document.querySelector('.editor__inner, .editor_content_wrap textarea, .CodeMirror, .monaco-editor')
    };
  }

  // Click publish button
  async function clickPublishButton() {
    // Priority 1: Exact class match for CSDN's red publish button
    // <button data-report-click="..." data-report-view="..." class="button btn-b-red ml16"> 发布文章 </button>
    const exactSelectors = [
      'button.btn-b-red',
      'button.btn-publish',
      '#btnPublish',
      '.publish-btn',
      'button[data-report-click]'
    ];

    for (const sel of exactSelectors) {
      const els = document.querySelectorAll(sel);
      for (const el of els) {
        const text = el.textContent.trim();
        if (text.includes('发布') && !text.includes('定时') && !text.includes('草稿')) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0 && !el.disabled) {
            el.click();
            return { success: true, method: 'exactSelector:' + sel, text };
          }
        }
      }
    }

    // Priority 2: Find by button text content
    const allButtons = document.querySelectorAll('button, a.btn, div.btn, span.btn');
    for (const btn of allButtons) {
      const text = btn.textContent.trim();
      if ((text === '发布文章' || text === '发布' || text === '确认发布' || text === '提交') &&
          !text.includes('定时') && !text.includes('草稿') && !text.includes('取消')) {
        const rect = btn.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && !btn.disabled) {
          btn.click();
          return { success: true, method: 'textMatch', text };
        }
      }
    }

    // Priority 3: Find button with red/primary styling containing "发布"
    for (const btn of allButtons) {
      const text = btn.textContent.trim();
      const classes = btn.className || '';
      if (text.includes('发布') && (classes.includes('red') || classes.includes('primary') || classes.includes('btn-b'))) {
        const rect = btn.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && !btn.disabled) {
          btn.click();
          return { success: true, method: 'styleMatch', text, classes: classes.substring(0, 50) };
        }
      }
    }

    return { success: false, message: '未找到发布按钮' };
  }

  // Utility: wait for element to appear
  function waitForElement(selector, timeout = 5000) {
    return new Promise((resolve, reject) => {
      const el = document.querySelector(selector);
      if (el) return resolve(el);

      const observer = new MutationObserver(() => {
        const el = document.querySelector(selector);
        if (el) {
          observer.disconnect();
          resolve(el);
        }
      });

      observer.observe(document.body, { childList: true, subtree: true });

      setTimeout(() => {
        observer.disconnect();
        const el = document.querySelector(selector);
        if (el) resolve(el);
        else reject(new Error(`Element ${selector} not found within ${timeout}ms`));
      }, timeout);
    });
  }

  function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  console.log('[CSDN Publisher] Content script loaded');
})();
