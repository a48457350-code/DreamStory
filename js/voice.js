/**
 * DreamStory - Multi-Character Web Speech API Voice, BGM & SFX Engine
 * 100% Free, Zero Redistribution Risk:
 * Uses the W3C Web Speech API (window.speechSynthesis) built into the user's browser
 * with distinct per-character pitch, rate, emotion offsets, and Korean voice selection.
 * Also supports optional user-provided local MP3 files if added in future custom stories.
 */
(function (global) {
  'use strict';

  class DreamVoiceEngine {
    constructor() {
      this.characters = {};

      this.bgmAudio = new Audio();
      this.bgmAudio.loop = true;
      this.bgmAudio.preload = 'auto';

      this.sfxAudio = new Audio();
      this.sfxAudio.preload = 'auto';

      this.playbackToken = 0;
      this.speakDelayTimer = null;
      this.isPaused = false;
      this.isSpeaking = false;
      this.currentLine = null;
      this.currentCallbacks = null;

      this.bgmBaseVolume = 0.22;
      this.bgmDuckVolume = 0.08;
      this.userBgmVolume = 0.35;
      this.userVoiceVolume = 1.0;
      this.bgmEnabled = true;
      this.sfxEnabled = true;
      this.bedtimeMode = false;
      this.rate = 1.0;
      this.preferredVoiceURI = 'auto';

      this.koVoices = [];
      this.onVoicesReady = null;
      this.ttsSupported =
        typeof global.speechSynthesis !== 'undefined' &&
        typeof global.SpeechSynthesisUtterance !== 'undefined';

      if (this.ttsSupported) {
        this._loadKoreanVoices();
        if (typeof global.speechSynthesis.onvoiceschanged !== 'undefined') {
          global.speechSynthesis.onvoiceschanged = () => {
            this._loadKoreanVoices();
            if (typeof this.onVoicesReady === 'function') {
              this.onVoicesReady(this.koVoices);
            }
          };
        }
      }
    }

    setCharacters(charactersMap) {
      this.characters = charactersMap || {};
    }

    getKoreanVoices() {
      if (!this.koVoices.length && this.ttsSupported) {
        this._loadKoreanVoices();
      }
      return this.koVoices;
    }

    getCharacterProfile(charId) {
      return this.characters[charId] || this.characters.narrator || {
        id: 'narrator',
        name: '해설자',
        badgeColor: '#8B74BD',
        badgeBg: '#F3EEFF',
        avatar: '📖',
        tts: { pitch: 1.0, rate: 0.92, volume: 1.0, preferGender: 'female' },
        emotions: {}
      };
    }

    _loadKoreanVoices() {
      if (!this.ttsSupported) return;
      try {
        const all = global.speechSynthesis.getVoices() || [];
        this.koVoices = all.filter((v) => v.lang && v.lang.toLowerCase().startsWith('ko'));
      } catch (e) {
        this.koVoices = [];
      }
    }

    _selectKoreanVoice(profile) {
      if (!this.koVoices.length) this._loadKoreanVoices();
      if (!this.koVoices.length) return null;

      // If user explicitly chose a specific Korean voice, use it
      if (this.preferredVoiceURI && this.preferredVoiceURI !== 'auto') {
        const chosen = this.koVoices.find((v) => v.voiceURI === this.preferredVoiceURI || v.name === this.preferredVoiceURI);
        if (chosen) return chosen;
      }

      // Auto-select by character gender/role hints when multiple Korean voices exist
      const preferMale = profile.tts && profile.tts.preferGender === 'male';
      const malePattern = /\bmale\b|\bman\b|hyun|min|injoon|bongjin|gookmin|남|krd|krc/i;
      const femalePattern = /\bfemale\b|\bwoman\b|yuna|sora|sunhi|ji|seo|여|kra|krb/i;
      const pattern = preferMale ? malePattern : femalePattern;

      const matched = this.koVoices.find((v) => {
        const name = `${v.name || ''} ${v.voiceURI || ''}`;
        return pattern.test(name);
      });
      if (matched) return matched;

      // Deterministic spread across available Korean voices if multiple exist
      if (this.koVoices.length > 1) {
        const idStr = profile.id || 'narrator';
        let hash = 0;
        for (let i = 0; i < idStr.length; i++) hash = (hash * 31 + idStr.charCodeAt(i)) >>> 0;
        return this.koVoices[hash % this.koVoices.length];
      }
      return this.koVoices[0];
    }

    applySettings(settings) {
      if (!settings) return;
      this.rate = Number(settings.rate) || 1.0;
      this.bgmEnabled = settings.bgmEnabled !== false;
      this.userBgmVolume = typeof settings.bgmVolume === 'number' ? settings.bgmVolume : 0.35;
      this.userVoiceVolume = typeof settings.voiceVolume === 'number' ? settings.voiceVolume : 1.0;
      this.sfxEnabled = settings.sfxEnabled !== false;
      this.bedtimeMode = Boolean(settings.bedtimeMode);
      this.preferredVoiceURI = settings.preferredVoiceURI || 'auto';

      if (!this.bgmEnabled) {
        this.bgmAudio.pause();
      } else if (this.bgmAudio.src && !this.isPaused && this.isSpeaking) {
        this._updateBgmVolume(true);
        this.bgmAudio.play().catch(() => {});
      } else {
        this._updateBgmVolume(this.isSpeaking);
      }
    }

    _effectiveRate() {
      const bedtimeFactor = this.bedtimeMode ? 0.90 : 1.0;
      return Math.max(0.6, Math.min(1.5, this.rate * bedtimeFactor));
    }

    _updateBgmVolume(ducked) {
      const base = ducked ? this.bgmDuckVolume : this.bgmBaseVolume;
      const bedtimeFactor = this.bedtimeMode ? 0.55 : 1.0;
      const vol = Math.max(0, Math.min(0.6, base * (this.userBgmVolume / 0.35) * bedtimeFactor));
      this.bgmAudio.volume = vol;
    }

    startBgm(bgmConfig) {
      if (!bgmConfig || !bgmConfig.src) {
        this.stopBgm();
        return;
      }
      this.bgmBaseVolume = typeof bgmConfig.volume === 'number' ? bgmConfig.volume : 0.22;
      this.bgmDuckVolume = typeof bgmConfig.duckVolume === 'number' ? bgmConfig.duckVolume : 0.08;

      if (!this.bgmAudio.src || !this.bgmAudio.src.endsWith(bgmConfig.src)) {
        this.bgmAudio.src = bgmConfig.src;
      }
      this._updateBgmVolume(this.isSpeaking);
      if (this.bgmEnabled) {
        this.bgmAudio.play().catch(() => {});
      }
    }

    stopBgm() {
      try {
        this.bgmAudio.pause();
        this.bgmAudio.currentTime = 0;
      } catch (e) {}
    }

    playSfx(sfxSrc) {
      if (!this.sfxEnabled || !sfxSrc) return;
      try {
        this.sfxAudio.pause();
        this.sfxAudio.src = sfxSrc;
        this.sfxAudio.currentTime = 0;
        this.sfxAudio.volume = this.bedtimeMode ? 0.22 : 0.42;
        this.sfxAudio.play().catch(() => {});
      } catch (e) {}
    }

    stopSfx() {
      try {
        this.sfxAudio.pause();
        this.sfxAudio.currentTime = 0;
      } catch (e) {}
    }

    /**
     * Speaks a single story line via browser Web Speech API with character voice profile.
     * Strictly token-guarded to prevent overlapping speech or stale callbacks.
     */
    speakLine(line, callbacks) {
      const cbs = callbacks || {};
      this.stopSpeechOnly();
      const token = ++this.playbackToken;
      this.isPaused = false;
      this.isSpeaking = true;
      this.currentLine = line;
      this.currentCallbacks = cbs;
      this._updateBgmVolume(true);

      if (!this.ttsSupported) {
        this.isSpeaking = false;
        this._updateBgmVolume(false);
        if (cbs.onError) {
          cbs.onError('이 브라우저는 Web Speech API 음성 합성을 지원하지 않아요. Chrome 또는 Safari에서 열어 주세요.');
        }
        return;
      }

      // Small delay after cancel() avoids Chrome/Safari dropping the next utterance
      this.speakDelayTimer = setTimeout(() => {
        if (token !== this.playbackToken) return;
        this._dispatchUtterance(line, token, cbs);
      }, 45);
    }

    _dispatchUtterance(line, token, callbacks) {
      if (token !== this.playbackToken) return;

      const profile = this.getCharacterProfile(line.character);
      const emo =
        (profile.emotions && line.emotion && profile.emotions[line.emotion]) || {
          pitchOffset: 0,
          rateOffset: 0
        };

      const utter = new global.SpeechSynthesisUtterance(line.text);
      utter.lang = 'ko-KR';
      const voice = this._selectKoreanVoice(profile);
      if (voice) utter.voice = voice;

      const basePitch = (profile.tts && profile.tts.pitch) || 1.0;
      const baseRate = (profile.tts && profile.tts.rate) || 0.95;

      utter.pitch = Math.max(
        0.5,
        Math.min(2.0, basePitch + (emo.pitchOffset || 0) + (this.bedtimeMode ? -0.06 : 0))
      );
      utter.rate = Math.max(
        0.6,
        Math.min(1.5, (baseRate + (emo.rateOffset || 0)) * this._effectiveRate())
      );
      utter.volume = Math.max(0, Math.min(1, this.userVoiceVolume));

      utter.onstart = () => {
        if (token !== this.playbackToken) return;
        if (callbacks.onStart) callbacks.onStart(voice ? voice.name : 'ko-KR');
      };

      utter.onend = () => {
        if (token !== this.playbackToken) return;
        this.isSpeaking = false;
        this._updateBgmVolume(false);
        if (callbacks.onEnd) callbacks.onEnd();
      };

      utter.onerror = (ev) => {
        if (token !== this.playbackToken) return;
        if (ev && (ev.error === 'interrupted' || ev.error === 'canceled')) return;
        this.isSpeaking = false;
        this._updateBgmVolume(false);
        if (callbacks.onError) {
          callbacks.onError('기기 한국어 음성을 재생하지 못했어요. 다시 듣기 또는 다음 장면 버튼을 눌러 주세요.');
        }
      };

      try {
        global.speechSynthesis.speak(utter);
      } catch (e) {
        this.isSpeaking = false;
        this._updateBgmVolume(false);
        if (callbacks.onError) {
          callbacks.onError('음성 재생을 시작할 수 없어요. 화면을 터치해 다시 시도해 주세요.');
        }
      }
    }

    pause() {
      this.isPaused = true;
      if (this.speakDelayTimer) {
        clearTimeout(this.speakDelayTimer);
        this.speakDelayTimer = null;
      }
      if (this.ttsSupported) {
        try { global.speechSynthesis.pause(); } catch (e) {}
      }
      try { this.bgmAudio.pause(); } catch (e) {}
    }

    resume() {
      this.isPaused = false;
      if (this.ttsSupported) {
        try {
          if (global.speechSynthesis.paused) {
            global.speechSynthesis.resume();
          } else if (this.currentLine && !global.speechSynthesis.speaking) {
            // Mobile Safari fallback where pause() may cancel speech instead of pausing
            this.speakLine(this.currentLine, this.currentCallbacks);
          }
        } catch (e) {
          if (this.currentLine) {
            this.speakLine(this.currentLine, this.currentCallbacks);
          }
        }
      }
      if (this.bgmEnabled && this.bgmAudio.src) {
        this.bgmAudio.play().catch(() => {});
      }
    }

    stopSpeechOnly() {
      this.playbackToken++;
      this.isSpeaking = false;
      this.isPaused = false;
      if (this.speakDelayTimer) {
        clearTimeout(this.speakDelayTimer);
        this.speakDelayTimer = null;
      }
      if (this.ttsSupported) {
        try { global.speechSynthesis.cancel(); } catch (e) {}
      }
    }

    stopAll() {
      this.stopSpeechOnly();
      this.currentLine = null;
      this.currentCallbacks = null;
      this.stopBgm();
      this.stopSfx();
    }
  }

  global.DreamVoiceEngine = DreamVoiceEngine;
})(window);
