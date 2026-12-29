#!/usr/bin/env node
/**
 * DreamStory Automated Verification Suite (Web Speech API Edition)
 * Verifies:
 * 1. JSON schemas & 100% file existence (covers, scenes, BGM, SFX, icons)
 * 2. Zero unverified third-party narration MP3 files in stories/
 * 3. Relative path compliance for GitHub Pages (no root-relative '/' asset paths)
 * 4. Zero external / paid API calls in runtime source code
 * 5. Storage module unit tests (favorites, recent, resume progress, completion, settings)
 * 6. Web Speech API Voice engine unit tests (anti-overlap token, BGM ducking, character pitch/rate, stopAll)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const results = [];

function check(name, fn) {
  try {
    const detail = fn();
    results.push({ name, status: 'PASS', detail: detail || '' });
  } catch (err) {
    results.push({ name, status: 'FAIL', detail: err.message });
  }
}

function readJson(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) throw new Error(`Missing file: ${rel}`);
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

function assertFileExists(rel) {
  const clean = rel.replace(/^\.\//, '');
  const full = path.join(ROOT, clean);
  if (!fs.existsSync(full)) throw new Error(`Missing asset: ${clean}`);
  const st = fs.statSync(full);
  if (st.size === 0) throw new Error(`Empty file (0 bytes): ${clean}`);
  return st.size;
}

// 1. Catalog & Character JSON integrity
check('동화 목록 및 등장인물 데이터 JSON 유효성', () => {
  const stories = readJson('data/stories.json');
  const chars = readJson('data/characters.json');
  if (!Array.isArray(stories.stories) || stories.stories.length !== 3) {
    throw new Error(`Expected 3 Phase-1 stories, got ${stories.stories ? stories.stories.length : 0}`);
  }
  const charCount = Object.keys(chars.characters || {}).length;
  if (charCount !== 11) {
    throw new Error(`Expected 11 character voice profiles, got ${charCount}`);
  }
  return `동화 ${stories.stories.length}편, 캐릭터 음성 프로필 ${charCount}종 확인`;
});

// 2. All referenced assets exist & zero unverified narration MP3s
check('표지·장면 삽화·BGM·효과음 존재 확인 및 미검증 대사 MP3 제거 확인', () => {
  const catalog = readJson('data/stories.json');
  const chars = readJson('data/characters.json').characters;
  let imgCount = 0;
  let lineCount = 0;
  let sfxSet = new Set();
  let bgmSet = new Set();

  for (const entry of catalog.stories) {
    assertFileExists(entry.cover);
    imgCount++;
    const audioDir = path.join(ROOT, 'stories', entry.id, 'audio');
    if (fs.existsSync(audioDir)) {
      throw new Error(`Unexpected audio directory still present: stories/${entry.id}/audio`);
    }
    const story = readJson(entry.dataPath);
    if (!story.scenes || story.scenes.length < 5 || story.scenes.length > 8) {
      throw new Error(`${story.id}: scene count out of range 5~8`);
    }
    if (story.bgm && story.bgm.src) {
      assertFileExists(story.bgm.src);
      bgmSet.add(story.bgm.src);
    }
    for (const sc of story.scenes) {
      assertFileExists(sc.image);
      imgCount++;
      if (sc.sfx) {
        assertFileExists(sc.sfx);
        sfxSet.add(sc.sfx);
      }
      for (const ln of sc.lines) {
        if (!chars[ln.character]) {
          throw new Error(`${story.id}: unknown character '${ln.character}'`);
        }
        if (ln.audio) {
          throw new Error(`${story.id}: unexpected audio field still present`);
        }
        if (!ln.text || !ln.text.trim()) {
          throw new Error(`${story.id}: empty line text`);
        }
        lineCount++;
        if (ln.sfx) {
          assertFileExists(ln.sfx);
          sfxSet.add(ln.sfx);
        }
      }
    }
  }
  return `삽화 ${imgCount}장(표지 3+장면 18), 대사 ${lineCount}줄(Web Speech API), BGM ${bgmSet.size}종, 효과음 ${sfxSet.size}종 확인`;
});

// 3. PWA Manifest & Icons
check('PWA 매니페스트 및 앱 아이콘 검증', () => {
  const manifest = readJson('manifest.json');
  if (!manifest.name || !manifest.start_url || !manifest.display) {
    throw new Error('Missing required manifest fields');
  }
  if (manifest.start_url.startsWith('/')) {
    throw new Error('start_url must be relative for GitHub Pages');
  }
  for (const icon of manifest.icons || []) {
    assertFileExists(icon.src);
  }
  assertFileExists('sw.js');
  return `manifest.json + 아이콘 ${manifest.icons.length}종 + sw.js 확인`;
});

// 4. GitHub Pages relative paths & zero paid/external APIs
check('GitHub Pages 상대 경로 및 외부 유료 API 미호출 검사', () => {
  const filesToScan = [
    'index.html', 'manifest.json', 'sw.js',
    'css/style.css', 'js/storage.js', 'js/voice.js', 'js/player.js', 'js/app.js'
  ];
  for (const rel of filesToScan) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (/https?:\/\/(?!localhost|127\.0\.0\.1)/i.test(text)) {
      throw new Error(`External URL found in ${rel}`);
    }
    if (/(?:src|href)=["']\/(?!\/)/i.test(text)) {
      throw new Error(`Root-relative path found in ${rel}`);
    }
  }
  return `핵심 파일 ${filesToScan.length}개 모두 상대 경로 준수 및 외부/유료 API 호출 0건`;
});

// 5. Storage unit test
check('localStorage 저장 기능 검증 (즐겨찾기, 이어 듣기, 완독, 설정)', () => {
  const store = new Map();
  const sandbox = {
    window: {},
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v))
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/storage.js'), 'utf8'), sandbox);
  const DS = sandbox.DreamStorage;

  if (!DS.toggleFavorite('story001') || !DS.isFavorite('story001')) throw new Error('Favorite toggle ON failed');
  if (DS.toggleFavorite('story001') || DS.isFavorite('story001')) throw new Error('Favorite toggle OFF failed');

  DS.saveProgress('story002', 3, 1);
  const prog = DS.getProgress('story002');
  if (!prog || prog.sceneIndex !== 3 || prog.lineIndex !== 1) throw new Error('Progress resume save failed');

  DS.markCompleted('story002');
  if (!DS.isCompleted('story002') || DS.getProgress('story002') !== null) throw new Error('Completion mark failed');

  DS.updateSettings({ rate: 1.15, bedtimeMode: true, preferredVoiceURI: 'Google 한국의' });
  const s = DS.getSettings();
  if (s.rate !== 1.15 || !s.bedtimeMode || s.preferredVoiceURI !== 'Google 한국의') throw new Error('Settings update failed');

  return '즐겨찾기·진행위치·완독·설정 저장 정상 작동';
});

// 6. Web Speech API voice engine unit test
check('Web Speech API 캐릭터별 음높이·속도 전환, 중복 방지, BGM 자동감소 검증', () => {
  let spokenUtterances = [];

  class MockAudio {
    constructor() { this.src = ''; this.volume = 1; this.paused = true; this.currentTime = 0; }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
  }

  const immediateSetTimeout = (fn) => { fn(); return 1; };
  const sandbox = {
    window: {},
    setTimeout: immediateSetTimeout,
    clearTimeout: () => {},
    Audio: MockAudio,
    SpeechSynthesisUtterance: function (text) { this.text = text; },
    speechSynthesis: {
      paused: false,
      speaking: false,
      getVoices: () => [
        { lang: 'ko-KR', name: 'Korean Female Voice', voiceURI: 'ko-f' },
        { lang: 'ko-KR', name: 'Korean Male Voice', voiceURI: 'ko-m' }
      ],
      cancel: () => {},
      speak: (u) => { spokenUtterances.push(u); if (u.onstart) u.onstart(); },
      pause: () => {},
      resume: () => {}
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/voice.js'), 'utf8'), sandbox);
  const chars = readJson('data/characters.json').characters;
  const engine = new sandbox.DreamVoiceEngine();
  engine.setCharacters(chars);

  engine.startBgm({ src: 'sounds/bgm_dreamy.mp3', volume: 0.22, duckVolume: 0.08 });
  const bgmBefore = engine.bgmAudio.volume;

  let firstEnded = false;
  let secondEnded = false;
  engine.speakLine({ character: 'rabbit', emotion: 'happy', text: '우와, 달나라다!' }, {
    onEnd: () => { firstEnded = true; }
  });
  const bgmDuring = engine.bgmAudio.volume;
  if (!(bgmDuring < bgmBefore)) throw new Error('BGM ducking failed');

  const firstUtter = spokenUtterances[0];
  engine.speakLine({ character: 'bear', emotion: 'warm', text: '뿡이야, 걱정하지 마.' }, {
    onEnd: () => { secondEnded = true; }
  });
  const secondUtter = spokenUtterances[1];

  // Stale callback from first utterance must NOT fire
  firstUtter.onend();
  if (firstEnded) throw new Error('Stale callback fired after line switch');

  secondUtter.onend();
  if (!secondEnded) throw new Error('Active utterance onEnd did not fire');

  if (!(firstUtter.pitch > secondUtter.pitch)) {
    throw new Error(`Expected rabbit pitch (${firstUtter.pitch}) > bear pitch (${secondUtter.pitch})`);
  }
  if (firstUtter.voice.voiceURI === secondUtter.voice.voiceURI) {
    throw new Error('Expected distinct female/male Korean voices when multiple voices exist');
  }

  engine.stopAll();
  if (!engine.bgmAudio.paused) throw new Error('stopAll did not pause BGM');

  return '토끼/곰 성별·음높이 자동 구분, 중복 방지 토큰, BGM 자동감소, 전체 정지 정상';
});

let failed = 0;
for (const r of results) {
  console.log(`[${r.status}] ${r.name}${r.detail ? ' — ' + r.detail : ''}`);
  if (r.status === 'FAIL') failed++;
}

process.exit(failed > 0 ? 1 : 0);
