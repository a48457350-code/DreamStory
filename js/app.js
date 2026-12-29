/**
 * DreamStory - Main Application Controller
 * Loads story catalog & character voice profiles, renders library UI,
 * manages filters, bedtime mode, sleep timer modal, and PWA install.
 */
(function (global) {
  'use strict';

  const state = {
    catalog: null,
    characters: null,
    storyCache: new Map(),
    activeCategory: 'all',
    deferredInstallPrompt: null
  };

  let voiceEngine = null;
  let player = null;

  async function init() {
    voiceEngine = new global.DreamVoiceEngine();
    player = new global.DreamStoryPlayer(voiceEngine, {
      onStateChange: () => renderLibrary(),
      onExitHome: () => renderLibrary(),
      onRequestNextStory: (currentId) => playNextStory(currentId),
      onSleepTimerDone: () => showToast('🌙 취침 타이머가 종료되어 모든 소리를 멈췄어요. 잘 자요!')
    });

    applyBedtimeTheme(global.DreamStorage.getSettings().bedtimeMode);
    bindGlobalControls();
    registerServiceWorker();
    monitorNetworkStatus();

    try {
      const [storiesRes, charsRes] = await Promise.all([
        fetch('data/stories.json?v=1.1.1', { cache: 'no-cache' }),
        fetch('data/characters.json?v=1.1.1', { cache: 'no-cache' })
      ]);
      if (!storiesRes.ok || !charsRes.ok) {
        throw new Error('동화 목록을 불러오지 못했어요.');
      }
      state.catalog = await storiesRes.json();
      state.characters = await charsRes.json();
      voiceEngine.setCharacters(state.characters.characters);

      renderCategoryTabs();
      renderTodayPick();
      renderLibrary();
    } catch (err) {
      const grid = document.getElementById('story-grid');
      if (grid) {
        grid.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon">📡</div>
            <h3>동화책을 불러오는 중 문제가 생겼어요</h3>
            <p>인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p>
            <button type="button" class="btn-primary" onclick="location.reload()">다시 불러오기</button>
          </div>
        `;
      }
    }
  }

  function bindGlobalControls() {
    // Bedtime toggles (Home & Player)
    const homeBedtime = document.getElementById('btn-home-bedtime');
    const playerBedtime = document.getElementById('btn-player-bedtime');
    const toggleBedtime = () => {
      const cur = global.DreamStorage.getSettings().bedtimeMode;
      const updated = global.DreamStorage.updateSettings({ bedtimeMode: !cur });
      applyBedtimeTheme(updated.bedtimeMode);
      voiceEngine.applySettings(updated);
      player._syncControlButtons(updated);
      renderTodayPick();
      showToast(updated.bedtimeMode ? '🌙 잠자리 모드가 켜졌어요 (어두운 화면 · 잔잔한 소리)' : '☀️ 밝은 낮 모드로 돌아왔어요');
    };
    homeBedtime.addEventListener('click', toggleBedtime);
    playerBedtime.addEventListener('click', toggleBedtime);

    // Random story button
    document.getElementById('btn-random-story').addEventListener('click', () => {
      if (!state.catalog || !state.catalog.stories.length) return;
      const list = state.catalog.stories;
      const pick = list[Math.floor(Math.random() * list.length)];
      openStoryById(pick.id, { resume: false });
    });

    // Sleep timer modal
    const modal = document.getElementById('timer-modal');
    const openTimer = () => modal.classList.remove('hidden');
    const closeTimer = () => modal.classList.add('hidden');

    document.getElementById('btn-home-timer').addEventListener('click', openTimer);
    document.getElementById('btn-player-timer').addEventListener('click', openTimer);
    document.getElementById('btn-close-timer').addEventListener('click', closeTimer);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeTimer();
    });

    modal.querySelectorAll('[data-minutes]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const min = Number(btn.getAttribute('data-minutes'));
        if (min === 0) {
          player.clearSleepTimer();
          showToast('취침 타이머를 해제했어요.');
        } else {
          player.setSleepTimer(min);
          showToast(`🌙 ${min}분 뒤에 자동으로 소리가 꺼져요.`);
        }
        closeTimer();
      });
    });

    // PWA Install button
    const installBtn = document.getElementById('btn-pwa-install');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      installBtn.classList.remove('hidden');
    });
    installBtn.addEventListener('click', async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      installBtn.classList.add('hidden');
    });
  }

  function applyBedtimeTheme(enabled) {
    document.body.classList.toggle('bedtime-mode', Boolean(enabled));
    const homeBtn = document.getElementById('btn-home-bedtime');
    if (homeBtn) {
      homeBtn.classList.toggle('is-on', Boolean(enabled));
      homeBtn.setAttribute('aria-pressed', String(Boolean(enabled)));
    }
  }

  function renderCategoryTabs() {
    const container = document.getElementById('category-tabs');
    if (!container || !state.catalog) return;

    const tabs = [
      ...state.catalog.genres.map((g) => ({ id: g.id, name: g.name, icon: g.icon })),
      { id: 'favorites', name: '즐겨찾기', icon: '❤️' },
      { id: 'recent', name: '최근 들은 동화', icon: '🕒' }
    ];

    container.innerHTML = '';
    tabs.forEach((tab) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-pill' + (state.activeCategory === tab.id ? ' active' : '');
      btn.dataset.category = tab.id;
      btn.innerHTML = `<span class="cat-icon">${tab.icon}</span><span>${tab.name}</span>`;
      btn.addEventListener('click', () => {
        state.activeCategory = tab.id;
        container.querySelectorAll('.cat-pill').forEach((b) => b.classList.toggle('active', b.dataset.category === tab.id));
        renderLibrary();
      });
      container.appendChild(btn);
    });
  }

  function renderTodayPick() {
    const box = document.getElementById('today-pick');
    if (!box || !state.catalog || !state.catalog.stories.length) return;

    const isBedtime = global.DreamStorage.getSettings().bedtimeMode;
    const pool = isBedtime
      ? state.catalog.stories.filter((s) => s.isBedtimeRecommended)
      : state.catalog.stories;
    const candidates = pool.length ? pool : state.catalog.stories;

    const daySeed = new Date().getDate();
    const pick = candidates[daySeed % candidates.length];

    box.innerHTML = `
      <div class="today-card" style="--card-tint: ${pick.themeColor}">
        <div class="today-cover-wrap">
          <img src="${pick.cover}" alt="${pick.title} 표지" class="today-cover" loading="eager">
          <span class="today-badge">${isBedtime ? '🌙 잠자리 추천 동화' : '🌟 오늘의 추천 동화'}</span>
        </div>
        <div class="today-info">
          <div class="today-meta">
            <span class="genre-chip">${pick.genreLabel}</span>
            <span class="meta-dot">·</span>
            <span>${pick.durationText}</span>
            <span class="meta-dot">·</span>
            <span>${pick.sceneCount}장면</span>
            ${pick.voiceMode === 'ai' ? '<span class="genre-chip">AI 캐릭터 음성</span>' : ''}
          </div>
          <h2>${pick.title}</h2>
          <p>${pick.summary}</p>
          <div class="today-actions">
            <button type="button" class="btn-primary btn-big-play" id="btn-today-play">▶️ 지금 바로 듣기</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-today-play').addEventListener('click', () => {
      openStoryById(pick.id, { resume: false });
    });
  }

  function renderLibrary() {
    const grid = document.getElementById('story-grid');
    const countLabel = document.getElementById('library-count');
    if (!grid || !state.catalog) return;

    const allStories = state.catalog.stories;
    const favs = global.DreamStorage.getFavorites();
    const recents = global.DreamStorage.getRecent();

    let list = [];
    if (state.activeCategory === 'all') {
      list = allStories;
    } else if (state.activeCategory === 'favorites') {
      list = allStories.filter((s) => favs.includes(s.id));
    } else if (state.activeCategory === 'recent') {
      list = recents
        .map((r) => allStories.find((s) => s.id === r.id))
        .filter(Boolean);
    } else {
      list = allStories.filter((s) => s.genre === state.activeCategory);
    }

    if (countLabel) {
      countLabel.textContent = `현재 공개된 동화 ${allStories.length}편 (총 ${state.catalog.targetLibrarySize}편 확장 구조)`;
    }

    if (!list.length) {
      let emptyTitle = '아직 이 주제의 동화가 준비 중이에요';
      let emptyDesc = '1차 테스트 동화 3편이 먼저 완성되어 있어요. 앞으로 총 50편까지 차근차근 채워질 예정이에요!';
      if (state.activeCategory === 'favorites') {
        emptyTitle = '아직 즐겨찾기한 동화가 없어요';
        emptyDesc = '마음에 드는 동화책의 하트(🤍)를 눌러 모아 보세요!';
      } else if (state.activeCategory === 'recent') {
        emptyTitle = '아직 들은 동화가 없어요';
        emptyDesc = '그림책을 눌러 첫 번째 동화를 들어 볼까요?';
      }
      grid.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📖</div>
          <h3>${emptyTitle}</h3>
          <p>${emptyDesc}</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = '';
    list.forEach((story) => {
      const isFav = global.DreamStorage.isFavorite(story.id);
      const isDone = global.DreamStorage.isCompleted(story.id);
      const progress = global.DreamStorage.getProgress(story.id);
      const hasResume = progress && progress.sceneIndex > 0;

      const card = document.createElement('article');
      card.className = 'story-card';
      card.style.setProperty('--card-tint', story.themeColor || '#F6F1FF');

      card.innerHTML = `
        <div class="card-cover-wrap">
          <img src="${story.cover}" alt="${story.title} 표지" class="card-cover" loading="lazy">
          <button type="button" class="card-fav-btn" aria-label="즐겨찾기">${isFav ? '❤️' : '🤍'}</button>
          ${isDone ? '<span class="card-done-badge">⭐ 다 들었어요</span>' : ''}
        </div>
        <div class="card-body">
          <div class="card-meta">
            <span class="genre-chip">${story.genreLabel}</span>
            <span class="duration-chip">⏱️ ${story.durationText}</span>
          </div>
          <h3 class="card-title">${story.title}</h3>
          ${story.voiceMode === 'ai' ? '<span class="voice-mode-badge">🎙️ AI 생성 캐릭터 음성</span>' : '<span class="voice-mode-badge">기기 TTS</span>'}
          <p class="card-summary">${story.summary}</p>
          <div class="card-actions">
            <button type="button" class="btn-card-play">${hasResume ? `▶️ ${progress.sceneIndex + 1}장면 이어 듣기` : '▶️ 동화 듣기'}</button>
          </div>
        </div>
      `;

      card.querySelector('.card-fav-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        global.DreamStorage.toggleFavorite(story.id);
        renderLibrary();
      });

      const launch = () => openStoryById(story.id, { resume: Boolean(hasResume) });
      card.querySelector('.card-cover-wrap').addEventListener('click', launch);
      card.querySelector('.btn-card-play').addEventListener('click', launch);
      grid.appendChild(card);
    });
  }

  async function openStoryById(storyId, options) {
    if (!state.catalog) return;
    const entry = state.catalog.stories.find((s) => s.id === storyId);
    if (!entry) return;

    try {
      let storyData = state.storyCache.get(storyId);
      if (!storyData) {
        const res = await fetch(entry.dataPath + '?v=1.1.1', { cache: 'no-cache' });
        if (!res.ok) throw new Error('동화 데이터를 불러오지 못했어요.');
        storyData = await res.json();
        state.storyCache.set(storyId, storyData);
      }
      player.openStory(storyData, options);
    } catch (err) {
      showToast('인터넷 연결을 확인한 뒤 다시 눌러 주세요.');
    }
  }

  function playNextStory(currentId) {
    if (!state.catalog || !state.catalog.stories.length) return;
    const list = state.catalog.stories;
    const idx = list.findIndex((s) => s.id === currentId);
    const next = list[(idx + 1) % list.length];
    openStoryById(next.id, { resume: false });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
    }
  }

  function monitorNetworkStatus() {
    const banner = document.getElementById('offline-banner');
    if (!banner) return;
    const sync = () => banner.classList.toggle('hidden', navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    sync();
  }

  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
