/**
 * DreamStory - Local Storage Manager
 * Zero server, zero external transmission, 100% client-side localStorage.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'dreamstory_v1_state';

  const DEFAULT_STATE = {
    favorites: [],
    recent: [], // [{ id, timestamp }]
    progress: {}, // { [storyId]: { sceneIndex, lineIndex, updatedAt } }
    completed: [],
    settings: {
      rate: 1.0,
      bgmEnabled: true,
      bgmVolume: 0.35,
      voiceVolume: 1.0,
      sfxEnabled: true,
      subtitlesEnabled: true,
      autoPageTurn: true,
      autoNextStory: false,
      bedtimeMode: false,
      preferredVoiceURI: 'auto' // 'auto' or specific SpeechSynthesisVoice.voiceURI
    }
  };

  let memoryFallback = JSON.parse(JSON.stringify(DEFAULT_STATE));

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return JSON.parse(JSON.stringify(DEFAULT_STATE));
      const parsed = JSON.parse(raw);
      return {
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
        recent: Array.isArray(parsed.recent) ? parsed.recent : [],
        progress: parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {},
        completed: Array.isArray(parsed.completed) ? parsed.completed : [],
        settings: Object.assign({}, DEFAULT_STATE.settings, parsed.settings || {})
      };
    } catch (e) {
      return memoryFallback;
    }
  }

  function saveState(state) {
    memoryFallback = state;
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // Ignore quota / private browsing errors gracefully
    }
  }

  const DreamStorage = {
    getState() {
      return loadState();
    },

    getSettings() {
      return loadState().settings;
    },

    updateSettings(partial) {
      const state = loadState();
      state.settings = Object.assign({}, state.settings, partial);
      saveState(state);
      return state.settings;
    },

    getFavorites() {
      return loadState().favorites;
    },

    isFavorite(storyId) {
      return loadState().favorites.includes(storyId);
    },

    toggleFavorite(storyId) {
      const state = loadState();
      const idx = state.favorites.indexOf(storyId);
      if (idx >= 0) {
        state.favorites.splice(idx, 1);
      } else {
        state.favorites.unshift(storyId);
      }
      saveState(state);
      return idx < 0;
    },

    getRecent() {
      return loadState().recent;
    },

    recordRecent(storyId) {
      const state = loadState();
      state.recent = state.recent.filter((item) => item.id !== storyId);
      state.recent.unshift({ id: storyId, timestamp: Date.now() });
      state.recent = state.recent.slice(0, 20);
      saveState(state);
    },

    getProgress(storyId) {
      return loadState().progress[storyId] || null;
    },

    saveProgress(storyId, sceneIndex, lineIndex) {
      const state = loadState();
      state.progress[storyId] = {
        sceneIndex,
        lineIndex,
        updatedAt: Date.now()
      };
      saveState(state);
    },

    clearProgress(storyId) {
      const state = loadState();
      delete state.progress[storyId];
      saveState(state);
    },

    isCompleted(storyId) {
      return loadState().completed.includes(storyId);
    },

    markCompleted(storyId) {
      const state = loadState();
      if (!state.completed.includes(storyId)) {
        state.completed.push(storyId);
      }
      delete state.progress[storyId];
      saveState(state);
    }
  };

  global.DreamStorage = DreamStorage;
})(window);
