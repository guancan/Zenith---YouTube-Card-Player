(() => {
  if (window.__zenithCollectorInitialized) return;
  window.__zenithCollectorInitialized = true;

  const CARD_SELECTOR = [
    'ytd-video-renderer',
    'ytd-grid-video-renderer',
    'ytd-rich-item-renderer',
    'ytd-rich-grid-media',
    'ytd-compact-video-renderer',
    'ytd-reel-item-renderer',
    'ytm-shorts-lockup-view-model',
    'ytm-shorts-lockup-view-model-v2'
  ].join(',');

  const TITLE_SELECTORS = [
    'a#video-title',
    'a#video-title-link',
    'a.shortsLockupViewModelHostOutsideMetadataEndpoint',
    'a.shortsLockupViewModelHostEndpoint[title]',
    'a[href^="/shorts/"]:not([aria-hidden="true"])',
    'a[href*="youtube.com/watch"]',
    'a[href*="youtube.com/shorts"]',
    'a[href*="youtu.be/"]'
  ];

  const DETAIL_TITLE_SELECTORS = [
    'ytd-watch-metadata h1 yt-formatted-string',
    'ytd-video-description-header-renderer yt-formatted-string',
    'ytd-reel-video-renderer span.yt-core-attributed-string[role="text"]'
  ];

  const TITLE_ANCHOR_SELECTOR = TITLE_SELECTORS.join(',');
  const DETAIL_TITLE_SELECTOR = DETAIL_TITLE_SELECTORS.join(',');

  const state = {
    items: new Map(),
    topic: '',
    topicManual: false,
    lastAutoTopic: ''
  };

  let scanScheduled = false;
  let panelRoot = null;

  const getText = (node) => (node ? node.textContent.trim() : '');

  const getSearchQuery = () => {
    const urlParams = new URLSearchParams(window.location.search);
    const queryParam = urlParams.get('search_query');
    if (queryParam) {
      return queryParam.replace(/\+/g, ' ').trim();
    }
    const input = document.querySelector('input[name="search_query"]');
    if (input && input.value) {
      return input.value.trim();
    }
    return '';
  };

  const updateAutoTopic = (force = false) => {
    const query = getSearchQuery();
    if (!query) return;
    if (!state.topicManual || force) {
      state.topic = query;
      state.lastAutoTopic = query;
      updatePanel();
    }
  };

  const normalizeUrl = (href) => {
    if (!href) return null;
    let url;
    try {
      url = new URL(href, window.location.origin);
    } catch (err) {
      return null;
    }

    if (url.pathname === '/watch') {
      const videoId = url.searchParams.get('v');
      if (!videoId) return null;
      return `https://www.youtube.com/watch?v=${videoId}`;
    }

    if (url.pathname.startsWith('/shorts/')) {
      const parts = url.pathname.split('/');
      if (parts.length < 3 || !parts[2]) return null;
      return `https://www.youtube.com/shorts/${parts[2]}`;
    }

    return url.toString();
  };

  const getVideoIdAndType = (urlString) => {
    if (!urlString) return { id: null, type: 'video' };
    try {
      const url = new URL(urlString);
      if (url.pathname === '/watch') {
        return { id: url.searchParams.get('v'), type: 'video' };
      }
      if (url.pathname.startsWith('/shorts/')) {
        const parts = url.pathname.split('/');
        return { id: parts[2], type: 'short' };
      }
    } catch (err) {
      return { id: null, type: 'video' };
    }
    return { id: null, type: 'video' };
  };

  const extractAnalytics = (card) => {
    const analytics = {};
    const inlineStats = card ? card.querySelector('.inline-video-stats') : null;
    if (inlineStats) {
      const vph = inlineStats.querySelector('[data-react-popover="VphPopover"]');
      const outlier = inlineStats.querySelector('[data-react-popover="OutlierPopover"]');
      const vphText = getText(vph);
      const outlierText = getText(outlier);
      if (vphText) analytics.vidiqVph = vphText;
      if (outlierText) analytics.vidiqOutlier = outlierText;
    }

    const socialStats = card ? card.querySelector('.vidiq-social-stats') : null;
    if (socialStats) {
      const viewsText = getText(socialStats.querySelector('.stat.youtube-stats'));
      const engagementText = getText(socialStats.querySelector('.engagement-rate'));
      if (viewsText) analytics.vidiqViewsText = viewsText;
      if (engagementText) analytics.vidiqEngagementRate = engagementText;
    }

    return analytics;
  };

  const extractVideoData = (card, target, urlOverride) => {
    const rawHref = urlOverride || (target ? target.getAttribute('href') : null);
    const hrefProp = target && target.href ? target.href : null;
    const normalizedUrl = normalizeUrl(rawHref || hrefProp);
    if (!normalizedUrl) return null;

    const { id, type } = getVideoIdAndType(normalizedUrl);
    const titleEl = card ? card.querySelector('#video-title') : null;
    const fallbackTitle = target ? (target.getAttribute('title') || getText(target)) : '';
    const title = getText(titleEl) || (fallbackTitle || '').trim();

    const channelEl = card ? card.querySelector('#channel-name a, ytd-channel-name a') : null;
    const channel = getText(channelEl);

    const analytics = extractAnalytics(card);

    return {
      id: id || normalizedUrl,
      url: normalizedUrl,
      type,
      title,
      channel,
      topic: state.topic || '',
      searchQuery: getSearchQuery(),
      analytics,
      collectedAt: new Date().toISOString(),
      source: 'youtube'
    };
  };

  const getCurrentVideoUrl = () => {
    const path = window.location.pathname;
    if (path === '/watch' || path.startsWith('/shorts/')) {
      return window.location.href;
    }
    return '';
  };


  const showToast = (message) => {
    const existing = document.querySelector('.zenith-collector-toast');
    if (existing) existing.remove();
    const toast = document.createElement('div');
    toast.className = 'zenith-collector-toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2200);
  };

  const updatePanel = () => {
    if (!panelRoot) return;
    const countEl = panelRoot.querySelector('.zenith-collector-count');
    const listEl = panelRoot.querySelector('.zenith-collector-list');
    const footerEl = panelRoot.querySelector('.zenith-collector-footer');
    const topicInput = panelRoot.querySelector('.zenith-collector-input');

    if (countEl) {
      countEl.textContent = `${state.items.size}`;
    }

    if (topicInput && !state.topicManual) {
      topicInput.value = state.topic || '';
    }

    if (listEl) {
      listEl.innerHTML = '';
      const items = Array.from(state.items.values()).reverse();
      if (items.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'zenith-collector-item';
        empty.textContent = 'No videos collected yet';
        listEl.appendChild(empty);
      } else {
        items.forEach((item) => {
          const row = document.createElement('div');
          row.className = 'zenith-collector-item';

          const title = document.createElement('div');
          title.className = 'zenith-collector-item-title';
          title.textContent = item.title || item.url;

          const removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'zenith-collector-item-remove';
          removeBtn.textContent = 'Remove';
          removeBtn.addEventListener('click', () => {
            state.items.delete(item.id);
            updatePanel();
          });

          row.appendChild(title);
          row.appendChild(removeBtn);
          listEl.appendChild(row);
        });
      }
    }

    if (footerEl) {
      const query = getSearchQuery();
      footerEl.textContent = query ? `Search: ${query}` : 'Search: (none)';
    }
  };

  const submitCollection = async () => {
    const payload = {
      topic: state.topic || '',
      searchQuery: getSearchQuery(),
      collectedAt: new Date().toISOString(),
      items: Array.from(state.items.values()),
      source: 'youtube'
    };

    const json = JSON.stringify(payload, null, 2);

    window.postMessage(
      { type: 'ZENITH_COLLECTION_SUBMIT', payload },
      window.location.origin
    );

    try {
      await navigator.clipboard.writeText(json);
      showToast('Collection copied to clipboard');
    } catch (err) {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `zenith-collection-${Date.now()}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('Clipboard blocked, downloaded JSON');
    }
  };

  const ensurePanel = () => {
    if (panelRoot) return;
    panelRoot = document.createElement('div');
    panelRoot.id = 'zenith-collector-root';
    panelRoot.innerHTML = `
      <div class="zenith-collector-header">
        <div class="zenith-collector-title">Zenith Collector</div>
        <div class="zenith-collector-count">0</div>
      </div>
      <div class="zenith-collector-body">
        <div>
          <div class="zenith-collector-label">Topic / Session</div>
          <input class="zenith-collector-input" type="text" placeholder="Search keyword or custom" />
        </div>
        <div>
          <div class="zenith-collector-label">Collected Videos</div>
          <div class="zenith-collector-list"></div>
        </div>
        <div class="zenith-collector-actions">
          <button class="zenith-collector-btn zenith-collector-btn-secondary" type="button">Clear</button>
          <button class="zenith-collector-btn zenith-collector-btn-primary" type="button">Submit</button>
        </div>
      </div>
      <div class="zenith-collector-footer">Search: (none)</div>
    `;

    const input = panelRoot.querySelector('.zenith-collector-input');
    const clearBtn = panelRoot.querySelector('.zenith-collector-btn-secondary');
    const submitBtn = panelRoot.querySelector('.zenith-collector-btn-primary');

    if (input) {
      input.value = state.topic || '';
      input.addEventListener('input', (event) => {
        const value = event.target.value.trim();
        state.topic = value;
        state.topicManual = value.length > 0 && value !== state.lastAutoTopic;
        updatePanel();
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state.items.clear();
        updatePanel();
      });
    }

    if (submitBtn) {
      submitBtn.addEventListener('click', submitCollection);
    }

    document.body.appendChild(panelRoot);
    updatePanel();
  };

  const handleCollectClick = (event, target, button, urlOverride) => {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    const card = target.closest ? target.closest(CARD_SELECTOR) : null;
    const data = extractVideoData(card, target, urlOverride);
    if (!data) return;

    if (!state.items.has(data.id)) {
      state.items.set(data.id, data);
      showToast('Video added');
      if (button) {
        button.dataset.collected = 'true';
        button.textContent = '✅';
        button.title = 'Collected';
      }
    } else {
      showToast('Already collected');
      if (button) {
        button.dataset.collected = 'true';
        button.textContent = '✅';
        button.title = 'Collected';
      }
    }

    updatePanel();
  };

  const attachButtons = (root = document) => {
    const anchors = root.querySelectorAll(TITLE_ANCHOR_SELECTOR);
    anchors.forEach((anchor) => {
      if (anchor.dataset.zenithCollectorAttached === 'true') return;
      if (!anchor.href || (!anchor.href.includes('/watch') && !anchor.href.includes('/shorts/') && !anchor.href.includes('youtu.be/'))) {
        return;
      }

      anchor.dataset.zenithCollectorAttached = 'true';
      anchor.classList.add('zenith-collect-anchor');

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'zenith-collect-btn';
      button.textContent = '+';
      button.title = 'Collect video';

      button.addEventListener('click', (event) => {
        handleCollectClick(event, anchor, button);
      });

      anchor.appendChild(button);
    });

    const detailTitles = root.querySelectorAll(DETAIL_TITLE_SELECTOR);
    detailTitles.forEach((titleNode) => {
      if (titleNode.dataset.zenithCollectorAttached === 'true') return;
      if (titleNode.closest('a')) return;

      const urlOverride = getCurrentVideoUrl();
      if (!urlOverride) return;

      titleNode.dataset.zenithCollectorAttached = 'true';
      titleNode.classList.add('zenith-collect-anchor');

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'zenith-collect-btn';
      button.textContent = '+';
      button.title = 'Collect video';

      button.addEventListener('click', (event) => {
        handleCollectClick(event, titleNode, button, urlOverride);
      });

      titleNode.appendChild(button);
    });
  };

  const scheduleScan = () => {
    if (scanScheduled) return;
    scanScheduled = true;
    window.requestAnimationFrame(() => {
      ensurePanel();
      updateAutoTopic();
      attachButtons();
      scanScheduled = false;
    });
  };

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.addedNodes && mutation.addedNodes.length > 0) {
        scheduleScan();
        break;
      }
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });

  document.addEventListener('yt-navigate-finish', () => {
    updateAutoTopic(true);
    scheduleScan();
  });

  document.addEventListener('input', (event) => {
    const target = event.target;
    if (target && target.matches && target.matches('input[name="search_query"]')) {
      if (!state.topicManual) {
        updateAutoTopic(true);
      }
    }
  });

  scheduleScan();
})();
