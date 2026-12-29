/**
 * DreamStory - Interactive Storybook Player
 * Handles scene rendering, strict voice-to-image synchronization, preloading,
 * sleep timer, wake lock, fullscreen, and touch swipe controls.
 */
(function (global) {
  'use strict';

  class DreamStoryPlayer {
    constructor(voiceEngine, callbacks) {
      this.voice = voiceEngine;
      this.callbacks = callbacks || {};

      this.story = null;
      this.sceneIndex = 0;
      this.lineIndex = 0;
      this.isPlaying = false;
      this.isPaused = false;
      this.gapTimer = null;

      this.sleepTimerId = null;
      this.sleepEndTime = null;
      this.wakeLock = null;
      this.imageCache = new Map();

      this._bindElements();
      this._bindEvents();
      this._populateKoreanVoices();
      this.voice.onVoicesReady = () => this._populateKoreanVoices();
    }

    _bindElements() {
      this.el = {
        view: document.getElementById('player-view'),
        title: document.getElementById('player-title'),
        sceneCounter: document.getElementById('scene-counter'),
        stage: document.getElementById('story-stage'),
        img: document.getElementById('scene-image'),
        imgNextHint: document.getElementById('scene-loading'),
        subtitleBox: document.getElementById('subtitle-box'),
        speakerBadge: document.getElementById('speaker-badge'),
        subtitleText: document.getElementById('subtitle-text'),
        voiceModeBadge: document.getElementById('voice-mode-badge'),
        progressBar: document.getElementById('story-progress-fill'),
        sceneDots: document.getElementById('scene-dots'),
        btnPrev: document.getElementById('btn-prev-scene'),
        btnNext: document.getElementById('btn-next-scene'),
        btnPlayPause: document.getElementById('btn-play-pause'),
        btnRestart: document.getElementById('btn-restart'),
        btnHome: document.getElementById('btn-home'),
        btnFullscreen: document.getElementById('btn-fullscreen'),
        btnFav: document.getElementById('btn-player-fav'),
        btnSpeed: document.getElementById('btn-speed'),
        btnSubtitles: document.getElementById('btn-subtitles'),
        btnBgm: document.getElementById('btn-bgm'),
        btnSfx: document.getElementById('btn-sfx'),
        btnAutoPage: document.getElementById('btn-auto-page'),
        btnAutoNext: document.getElementById('btn-auto-next'),
        btnBedtime: document.getElementById('btn-player-bedtime'),
        btnTimer: document.getElementById('btn-player-timer'),
        btnSettingsToggle: document.getElementById('btn-audio-drawer'),
        audioDrawer: document.getElementById('audio-drawer'),
        sliderVoice: document.getElementById('slider-voice-vol'),
        sliderBgm: document.getElementById('slider-bgm-vol'),
        selectVoice: document.getElementById('select-korean-voice'),
        errorBanner: document.getElementById('player-error-banner'),
        errorText: document.getElementById('player-error-text'),
        btnRetry: document.getElementById('btn-retry-line'),
        btnSkipError: document.getElementById('btn-skip-error'),
        endOverlay: document.getElementById('story-end-overlay'),
        endTitle: document.getElementById('end-story-title'),
        btnEndReplay: document.getElementById('btn-end-replay'),
        btnEndNext: document.getElementById('btn-end-next'),
        btnEndHome: document.getElementById('btn-end-home'),
        timerBadgePlayer: document.getElementById('player-timer-badge')
      };
    }

    _populateKoreanVoices() {
      const sel = this.el.selectVoice;
      if (!sel) return;
      const voices = this.voice.getKoreanVoices();
      const saved = global.DreamStorage.getSettings().preferredVoiceURI || 'auto';

      sel.innerHTML = '<option value="auto">캐릭터별 자동 선택 (추천)</option>';
      voices.forEach((v) => {
        const opt = document.createElement('option');
        opt.value = v.voiceURI || v.name;
        opt.textContent = `${v.name} (${v.lang})`;
        sel.appendChild(opt);
      });
      sel.value = Array.from(sel.options).some((o) => o.value === saved) ? saved : 'auto';
    }

    _bindEvents() {
      this.el.btnPlayPause.addEventListener('click', () => this.togglePlayPause());
      this.el.btnPrev.addEventListener('click', () => this.prevScene());
      this.el.btnNext.addEventListener('click', () => this.nextScene());
      this.el.btnRestart.addEventListener('click', () => this.restart());
      this.el.btnHome.addEventListener('click', () => this.exitToHome());
      this.el.btnFullscreen.addEventListener('click', () => this.toggleFullscreen());

      this.el.btnFav.addEventListener('click', () => {
        if (!this.story) return;
        const isFav = global.DreamStorage.toggleFavorite(this.story.id);
        this._updateFavButton(isFav);
        if (this.callbacks.onStateChange) this.callbacks.onStateChange();
      });

      this.el.btnSpeed.addEventListener('click', () => {
        const speeds = [0.85, 1.0, 1.15, 1.3];
        const cur = global.DreamStorage.getSettings().rate || 1.0;
        const idx = speeds.findIndex((s) => Math.abs(s - cur) < 0.05);
        const next = speeds[(idx + 1) % speeds.length];
        const updated = global.DreamStorage.updateSettings({ rate: next });
        this.voice.applySettings(updated);
        this._syncControlButtons(updated);
      });

      this.el.btnSubtitles.addEventListener('click', () => {
        const cur = global.DreamStorage.getSettings().subtitlesEnabled;
        const updated = global.DreamStorage.updateSettings({ subtitlesEnabled: !cur });
        this._syncControlButtons(updated);
      });

      this.el.btnBgm.addEventListener('click', () => {
        const cur = global.DreamStorage.getSettings().bgmEnabled;
        const updated = global.DreamStorage.updateSettings({ bgmEnabled: !cur });
        this.voice.applySettings(updated);
        if (updated.bgmEnabled && this.isPlaying && !this.isPaused && this.story) {
          this.voice.startBgm(this.story.bgm);
        }
        this._syncControlButtons(updated);
      });

      this.el.btnSfx.addEventListener('click', () => {
        const cur = global.DreamStorage.getSettings().sfxEnabled;
        const updated = global.DreamStorage.updateSettings({ sfxEnabled: !cur });
        this.voice.applySettings(updated);
        this._syncControlButtons(updated);
      });

      this.el.btnAutoPage.addEventListener('click', () => {
        const cur = global.DreamStorage.getSettings().autoPageTurn;
        const updated = global.DreamStorage.updateSettings({ autoPageTurn: !cur });
        this._syncControlButtons(updated);
      });

      this.el.btnAutoNext.addEventListener('click', () => {
        const cur = global.DreamStorage.getSettings().autoNextStory;
        const updated = global.DreamStorage.updateSettings({ autoNextStory: !cur });
        this._syncControlButtons(updated);
      });

      this.el.btnSettingsToggle.addEventListener('click', () => {
        this._populateKoreanVoices();
        this.el.audioDrawer.classList.toggle('open');
      });

      this.el.sliderVoice.addEventListener('input', (e) => {
        const val = Number(e.target.value);
        const updated = global.DreamStorage.updateSettings({ voiceVolume: val });
        this.voice.applySettings(updated);
      });

      this.el.sliderBgm.addEventListener('input', (e) => {
        const val = Number(e.target.value);
        const updated = global.DreamStorage.updateSettings({ bgmVolume: val });
        this.voice.applySettings(updated);
      });

      this.el.selectVoice.addEventListener('change', (e) => {
        const updated = global.DreamStorage.updateSettings({ preferredVoiceURI: e.target.value });
        this.voice.applySettings(updated);
        if (this.isPlaying && !this.isPaused) {
          this._playCurrentLine();
        }
      });

      this.el.btnRetry.addEventListener('click', () => {
        this._hideError();
        this.isPlaying = true;
        this.isPaused = false;
        this._updatePlayButton();
        this._playCurrentLine();
      });

      this.el.btnSkipError.addEventListener('click', () => {
        this._hideError();
        this.nextScene();
      });

      this.el.btnEndReplay.addEventListener('click', () => this.restart());
      this.el.btnEndNext.addEventListener('click', () => {
        if (this.callbacks.onRequestNextStory && this.story) {
          this.callbacks.onRequestNextStory(this.story.id);
        }
      });
      this.el.btnEndHome.addEventListener('click', () => this.exitToHome());

      // Touch swipe navigation on story image
      let touchStartX = 0;
      let touchStartY = 0;
      this.el.stage.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }, { passive: true });

      this.el.stage.addEventListener('touchend', (e) => {
        if (!e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
          if (dx < 0) this.nextScene();
          else this.prevScene();
        }
      }, { passive: true });

      // Keyboard shortcuts for desktop/tablet
      document.addEventListener('keydown', (e) => {
        if (!this.el.view.classList.contains('active')) return;
        if (e.key === 'ArrowRight') this.nextScene();
        else if (e.key === 'ArrowLeft') this.prevScene();
        else if (e.key === ' ') {
          e.preventDefault();
          this.togglePlayPause();
        } else if (e.key === 'Escape') {
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
        }
      });
    }

    openStory(storyData, options) {
      const opts = options || {};
      this._clearGapTimer();
      this.voice.stopAll();
      this._hideError();
      this.el.endOverlay.classList.add('hidden');
      this.el.audioDrawer.classList.remove('open');

      this.story = storyData;
      const saved = global.DreamStorage.getProgress(storyData.id);
      if (opts.resume && saved && saved.sceneIndex < storyData.scenes.length) {
        this.sceneIndex = saved.sceneIndex;
        this.lineIndex = saved.lineIndex || 0;
      } else {
        this.sceneIndex = 0;
        this.lineIndex = 0;
      }

      this.isPlaying = false;
      this.isPaused = false;

      global.DreamStorage.recordRecent(storyData.id);
      const settings = global.DreamStorage.getSettings();
      this.voice.applySettings(settings);
      this._syncControlButtons(settings);
      this._updateFavButton(global.DreamStorage.isFavorite(storyData.id));

      this.el.title.textContent = storyData.title;
      this.el.voiceModeBadge.textContent = storyData.scenes.some(sc => sc.lines.some(l => l.audio))
        ? '🎙️ AI 생성 음성 (Qwen3)' : '🔊 기기 TTS (대체 음성)';
      this._renderSceneDots();
      this._renderCurrentScene(false);
      this._updatePlayButton();

      document.getElementById('home-view').classList.remove('active');
      this.el.view.classList.add('active');
      window.scrollTo(0, 0);

      if (opts.autoStart !== false) {
        this.play();
      }
    }

    _renderSceneDots() {
      this.el.sceneDots.innerHTML = '';
      if (!this.story) return;
      this.story.scenes.forEach((sc, idx) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'scene-dot' + (idx === this.sceneIndex ? ' active' : '');
        dot.setAttribute('aria-label', `${idx + 1}번 장면으로 이동`);
        dot.addEventListener('click', () => this.goToScene(idx));
        this.el.sceneDots.appendChild(dot);
      });
    }

    _renderCurrentScene(playSceneSfx) {
      if (!this.story) return;
      const scene = this.story.scenes[this.sceneIndex];
      if (!scene) return;

      this.el.sceneCounter.textContent = `${this.sceneIndex + 1} / ${this.story.scenes.length}`;
      this.el.btnPrev.disabled = this.sceneIndex === 0;
      this.el.btnNext.disabled = this.sceneIndex >= this.story.scenes.length - 1;
      this.el.btnNext.classList.remove('pulse-hint');

      this.el.img.classList.add('fading');
      const loadSrc = scene.image;
      const storyAtLoad = this.story;
      const imgLoader = new Image();
      imgLoader.onload = () => {
        if (this.story !== storyAtLoad || this.story.scenes[this.sceneIndex]?.image !== loadSrc) return;
        this.el.img.src = global.DreamAsset(loadSrc);
        this.el.img.alt = scene.alt || this.story.title;
        this.el.img.classList.remove('fading');
      };
      imgLoader.onerror = () => {
        if (this.story !== storyAtLoad || this.story.scenes[this.sceneIndex]?.image !== loadSrc) return;
        this.el.img.src = global.DreamAsset(loadSrc);
        this.el.img.alt = scene.alt || this.story.title;
        this.el.img.classList.remove('fading');
      };
      imgLoader.src = global.DreamAsset(loadSrc);

      const dots = this.el.sceneDots.querySelectorAll('.scene-dot');
      dots.forEach((d, idx) => {
        d.classList.toggle('active', idx === this.sceneIndex);
        d.classList.toggle('done', idx < this.sceneIndex);
      });

      const line = scene.lines[this.lineIndex] || scene.lines[0];
      this._renderLineSubtitle(line);
      this._updateProgressBar();
      this._preloadNext();

      if (playSceneSfx && scene.sfx) {
        this.voice.playSfx(scene.sfx);
      }
    }

    _renderLineSubtitle(line) {
      if (!line) return;
      const profile = this.voice.getCharacterProfile(line.character);
      const isNarrator = line.character === 'narrator';

      this.el.speakerBadge.textContent = `${profile.avatar || '📖'} ${line.speaker || profile.name}`;
      this.el.speakerBadge.style.color = profile.badgeColor || '#8B74BD';
      this.el.speakerBadge.style.backgroundColor = profile.badgeBg || '#F3EEFF';

      this.el.subtitleText.textContent = isNarrator ? line.text : `"${line.text}"`;
      this.el.subtitleText.classList.toggle('dialogue', !isNarrator);
      this.el.subtitleBox.classList.remove('highlight-pop');
      void this.el.subtitleBox.offsetWidth;
      this.el.subtitleBox.classList.add('highlight-pop');
    }

    _updateProgressBar() {
      if (!this.story) return;
      let totalLines = 0;
      let currentLineGlobal = 0;
      this.story.scenes.forEach((sc, sIdx) => {
        if (sIdx < this.sceneIndex) currentLineGlobal += sc.lines.length;
        else if (sIdx === this.sceneIndex) currentLineGlobal += this.lineIndex + 1;
        totalLines += sc.lines.length;
      });
      const pct = totalLines ? Math.round((currentLineGlobal / totalLines) * 100) : 0;
      this.el.progressBar.style.width = `${pct}%`;
    }

    _preloadNext() {
      if (!this.story) return;
      const nextScene = this.story.scenes[this.sceneIndex + 1];
      if (nextScene && !this.imageCache.has(nextScene.image)) {
        const pre = new Image();
        pre.src = global.DreamAsset(nextScene.image);
        this.imageCache.set(nextScene.image, pre);
      }
    }

    play() {
      if (!this.story) return;
      this.el.endOverlay.classList.add('hidden');
      this._hideError();
      this.isPlaying = true;
      this.isPaused = false;
      this._updatePlayButton();
      this._requestWakeLock();

      const settings = global.DreamStorage.getSettings();
      this.voice.applySettings(settings);
      this.voice.startBgm(this.story.bgm);

      const scene = this.story.scenes[this.sceneIndex];
      if (this.lineIndex === 0 && scene && scene.sfx) {
        this.voice.playSfx(scene.sfx);
      }

      this._playCurrentLine();
    }

    togglePlayPause() {
      if (!this.story) return;
      if (!this.isPlaying) {
        this.play();
        return;
      }
      if (this.isPaused) {
        this.isPaused = false;
        this._updatePlayButton();
        this._requestWakeLock();
        this.voice.resume();
      } else {
        this.isPaused = true;
        this._clearGapTimer();
        this.voice.pause();
        this._releaseWakeLock();
        this._updatePlayButton();
      }
    }

    _playCurrentLine() {
      if (!this.story || !this.isPlaying || this.isPaused) return;
      this._clearGapTimer();
      const scene = this.story.scenes[this.sceneIndex];
      if (!scene) return;
      const line = scene.lines[this.lineIndex];
      if (!line) return;

      global.DreamStorage.saveProgress(this.story.id, this.sceneIndex, this.lineIndex);
      this._renderLineSubtitle(line);
      this._updateProgressBar();
      this._preloadNext();

      if (line.sfx) {
        this.voice.playSfx(line.sfx);
      }

      this.voice.speakLine(line, {
        onStart: (mode) => {
          this.el.voiceModeBadge.textContent = mode === 'audio'
            ? '🎙️ AI 생성 음성 (Qwen3)'
            : '🔊 기기 TTS (대체 음성)';
        },
        onEnd: () => {
          if (!this.isPlaying || this.isPaused) return;
          const pauseMs = typeof line.pauseAfterMs === 'number' ? line.pauseAfterMs : 450;
          this.gapTimer = setTimeout(() => {
            if (!this.isPlaying || this.isPaused) return;
            this._advanceAfterLine();
          }, pauseMs);
        },
        onError: (msg) => {
          this.isPaused = true;
          this._updatePlayButton();
          this._showError(msg);
        }
      });
    }

    _advanceAfterLine() {
      if (!this.story) return;
      const scene = this.story.scenes[this.sceneIndex];
      if (this.lineIndex + 1 < scene.lines.length) {
        this.lineIndex++;
        this._playCurrentLine();
        return;
      }

      const settings = global.DreamStorage.getSettings();
      if (this.sceneIndex + 1 < this.story.scenes.length) {
        if (settings.autoPageTurn) {
          this.sceneIndex++;
          this.lineIndex = 0;
          this._renderCurrentScene(true);
          this._playCurrentLine();
        } else {
          this.isPlaying = false;
          this.isPaused = false;
          this._updatePlayButton();
          this.el.btnNext.classList.add('pulse-hint');
        }
        return;
      }

      this._handleStoryComplete();
    }

    _handleStoryComplete() {
      this._clearGapTimer();
      this.voice.stopAll();
      this.isPlaying = false;
      this.isPaused = false;
      this._releaseWakeLock();
      this._updatePlayButton();

      if (this.story) {
        global.DreamStorage.markCompleted(this.story.id);
        if (this.callbacks.onStateChange) this.callbacks.onStateChange();
      }

      const settings = global.DreamStorage.getSettings();
      if ((settings.autoNextStory || settings.bedtimeMode) && this.callbacks.onRequestNextStory && this.story) {
        this.gapTimer = setTimeout(() => {
          this.callbacks.onRequestNextStory(this.story.id);
        }, 1800);
        return;
      }

      this.el.endTitle.textContent = `"${this.story.title}" 이야기를 다 들었어요!`;
      this.el.endOverlay.classList.remove('hidden');
    }

    goToScene(targetIdx) {
      if (!this.story) return;
      if (targetIdx < 0 || targetIdx >= this.story.scenes.length) return;
      this._clearGapTimer();
      this.voice.stopSpeechOnly();
      this._hideError();
      this.el.endOverlay.classList.add('hidden');

      this.sceneIndex = targetIdx;
      this.lineIndex = 0;
      this._renderCurrentScene(true);

      if (this.isPlaying && !this.isPaused) {
        this._playCurrentLine();
      } else {
        global.DreamStorage.saveProgress(this.story.id, this.sceneIndex, 0);
      }
    }

    prevScene() {
      if (this.sceneIndex > 0) this.goToScene(this.sceneIndex - 1);
    }

    nextScene() {
      if (this.story && this.sceneIndex < this.story.scenes.length - 1) {
        this.goToScene(this.sceneIndex + 1);
      }
    }

    restart() {
      if (!this.story) return;
      this._clearGapTimer();
      this.voice.stopAll();
      this.sceneIndex = 0;
      this.lineIndex = 0;
      this.el.endOverlay.classList.add('hidden');
      this._renderCurrentScene(false);
      this.play();
    }

    exitToHome() {
      this._clearGapTimer();
      this.voice.stopAll();
      this.isPlaying = false;
      this.isPaused = false;
      this._releaseWakeLock();
      this.el.audioDrawer.classList.remove('open');

      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }

      this.el.view.classList.remove('active');
      document.getElementById('home-view').classList.add('active');
      if (this.callbacks.onExitHome) this.callbacks.onExitHome();
    }

    toggleFullscreen() {
      const target = this.el.view;
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
        else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen();
      } else {
        if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      }
    }

    setSleepTimer(minutes) {
      this.clearSleepTimer();
      if (!minutes || minutes <= 0) {
        this._updateTimerBadges('');
        return;
      }
      this.sleepEndTime = Date.now() + minutes * 60 * 1000;
      this._tickSleepTimer();
      this.sleepTimerId = setInterval(() => this._tickSleepTimer(), 1000);
    }

    clearSleepTimer() {
      if (this.sleepTimerId) {
        clearInterval(this.sleepTimerId);
        this.sleepTimerId = null;
      }
      this.sleepEndTime = null;
      this._updateTimerBadges('');
    }

    _tickSleepTimer() {
      if (!this.sleepEndTime) return;
      const remainMs = this.sleepEndTime - Date.now();
      if (remainMs <= 0) {
        this.clearSleepTimer();
        this._clearGapTimer();
        this.voice.stopAll();
        this.isPlaying = false;
        this.isPaused = false;
        this._releaseWakeLock();
        this._updatePlayButton();
        if (this.callbacks.onSleepTimerDone) this.callbacks.onSleepTimerDone();
        return;
      }
      const totalSec = Math.ceil(remainMs / 1000);
      const min = Math.floor(totalSec / 60);
      const sec = String(totalSec % 60).padStart(2, '0');
      this._updateTimerBadges(`${min}:${sec}`);
    }

    _updateTimerBadges(text) {
      const homeBadge = document.getElementById('home-timer-badge');
      if (homeBadge) {
        homeBadge.textContent = text ? `🌙 ${text}` : '';
        homeBadge.classList.toggle('hidden', !text);
      }
      if (this.el.timerBadgePlayer) {
        this.el.timerBadgePlayer.textContent = text ? `🌙 ${text}` : '';
        this.el.timerBadgePlayer.classList.toggle('hidden', !text);
      }
    }

    _syncControlButtons(settings) {
      this.el.btnSpeed.textContent = `${settings.rate}x`;
      this.el.btnSubtitles.classList.toggle('is-on', settings.subtitlesEnabled);
      this.el.subtitleBox.classList.toggle('hidden', !settings.subtitlesEnabled);
      this.el.btnBgm.classList.toggle('is-on', settings.bgmEnabled);
      this.el.btnSfx.classList.toggle('is-on', settings.sfxEnabled);
      this.el.btnAutoPage.classList.toggle('is-on', settings.autoPageTurn);
      this.el.btnAutoNext.classList.toggle('is-on', settings.autoNextStory);
      this.el.btnBedtime.classList.toggle('is-on', settings.bedtimeMode);
      this.el.sliderVoice.value = String(settings.voiceVolume);
      this.el.sliderBgm.value = String(settings.bgmVolume);
    }

    _updatePlayButton() {
      const playingNow = this.isPlaying && !this.isPaused;
      this.el.btnPlayPause.innerHTML = playingNow ? '⏸️<span>일시정지</span>' : '▶️<span>재생</span>';
      this.el.btnPlayPause.setAttribute('aria-label', playingNow ? '일시정지' : '재생');
    }

    _updateFavButton(isFav) {
      this.el.btnFav.textContent = isFav ? '❤️' : '🤍';
      this.el.btnFav.setAttribute('aria-label', isFav ? '즐겨찾기 해제' : '즐겨찾기 추가');
    }

    _showError(msg) {
      this.el.errorText.textContent = msg;
      this.el.errorBanner.classList.remove('hidden');
    }

    _hideError() {
      this.el.errorBanner.classList.add('hidden');
    }

    _clearGapTimer() {
      if (this.gapTimer) {
        clearTimeout(this.gapTimer);
        this.gapTimer = null;
      }
    }

    async _requestWakeLock() {
      if (!('wakeLock' in navigator)) return;
      try {
        if (!this.wakeLock) {
          this.wakeLock = await navigator.wakeLock.request('screen');
          this.wakeLock.addEventListener('release', () => { this.wakeLock = null; });
        }
      } catch (e) {}
    }

    _releaseWakeLock() {
      if (this.wakeLock) {
        this.wakeLock.release().catch(() => {});
        this.wakeLock = null;
      }
    }
  }

  global.DreamStoryPlayer = DreamStoryPlayer;
})(window);
