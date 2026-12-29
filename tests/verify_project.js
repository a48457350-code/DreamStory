const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
let errors = 0;

function check(cond, msg) {
  if (!cond) {
    console.error('[FAIL]', msg);
    errors++;
  } else {
    console.log('[PASS]', msg);
  }
}

const storiesIndex = JSON.parse(fs.readFileSync(path.join(root, 'data/stories.json'), 'utf8'));
const charsData = JSON.parse(fs.readFileSync(path.join(root, 'data/characters.json'), 'utf8'));
const swCode = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const voiceCode = fs.readFileSync(path.join(root, 'js/voice.js'), 'utf8');

check(storiesIndex.stories.length === 3, 'Phase-1 catalog contains exactly 3 stories');
check(Object.keys(charsData.characters).length === 11, '11 character voice profiles defined');
check(swCode.includes("dreamstory-shell-v1.2") && swCode.includes("dreamstory-media-v1.2"), 'Service worker cache updated to v1.2');
check(voiceCode.includes("playbackToken") && voiceCode.includes("stopSpeechOnly"), 'Anti-overlap playback token guard present in js/voice.js');

const seenAudio = new Set();
let totalAudio = 0;

for (const meta of storiesIndex.stories) {
  const sPath = path.join(root, meta.dataPath);
  check(fs.existsSync(sPath), `Story JSON exists: ${meta.dataPath}`);
  const story = JSON.parse(fs.readFileSync(sPath, 'utf8'));
  check(fs.existsSync(path.join(root, story.cover)), `Cover exists: ${story.cover}`);
  check(fs.existsSync(path.join(root, story.bgm.src)), `BGM exists: ${story.bgm.src}`);
  check(story.bgm.duckVolume < story.bgm.volume, `BGM ducking configured (${story.bgm.duckVolume} < ${story.bgm.volume})`);

  let storyAudioCount = 0;
  story.scenes.forEach((sc, sIdx) => {
    check(sc.sceneNumber === sIdx + 1, `${story.id} scene numbering sequential (${sc.sceneNumber})`);
    const expectedImg = `stories/${story.id}/images/scene0${sIdx + 1}.webp`;
    check(sc.image === expectedImg && fs.existsSync(path.join(root, sc.image)), `${story.id} scene ${sIdx + 1} image aligned: ${sc.image}`);
    if (sc.sfx) check(fs.existsSync(path.join(root, sc.sfx)), `${story.id} scene ${sIdx + 1} SFX exists: ${sc.sfx}`);
    sc.lines.forEach((ln, lIdx) => {
      check(Boolean(charsData.characters[ln.character]), `Character exists: ${ln.character}`);
      const expectedAudio = `stories/${story.id}/audio/s0${sIdx + 1}_l0${lIdx + 1}.mp3`;
      check(ln.audio === expectedAudio, `${story.id} s${sIdx + 1}_l${lIdx + 1} audio path aligned: ${ln.audio}`);
      check(!seenAudio.has(ln.audio), `Unique audio path (no duplicate): ${ln.audio}`);
      seenAudio.add(ln.audio);
      const fullAudio = path.join(root, ln.audio);
      check(fs.existsSync(fullAudio) && fs.statSync(fullAudio).size > 2000, `Voice MP3 valid: ${ln.audio}`);
      storyAudioCount++;
      totalAudio++;
    });
  });
  check(storyAudioCount === 18, `${story.id} has all 18 Qwen3-TTS MP3 lines (found ${storyAudioCount})`);
}

check(totalAudio === 54, `Total pre-generated MP3 count === 54 (found ${totalAudio})`);

for (const rf of ['index.html', 'css/style.css', 'js/storage.js', 'js/voice.js', 'js/player.js', 'js/app.js', 'manifest.json', 'sw.js', 'README.md', 'LICENSE_AUDIO.txt']) {
  check(fs.existsSync(path.join(root, rf)), `Core file exists: ${rf}`);
}

if (errors > 0) {
  console.error(`\nVerification FAILED with ${errors} error(s).`);
  process.exit(1);
}
console.log('\nALL DreamStory v1.2 verification checks PASSED (0 errors).');
