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

check(storiesIndex.stories.length === 3, 'Phase-1 catalog contains exactly 3 stories');
check(Object.keys(charsData.characters).length === 11, '11 character voice profiles defined');

for (const meta of storiesIndex.stories) {
  const sPath = path.join(root, meta.dataPath);
  check(fs.existsSync(sPath), `Story JSON exists: ${meta.dataPath}`);
  const story = JSON.parse(fs.readFileSync(sPath, 'utf8'));
  check(fs.existsSync(path.join(root, story.cover)), `Cover image exists: ${story.cover}`);
  check(fs.existsSync(path.join(root, story.bgm.src)), `BGM exists: ${story.bgm.src}`);

  let audioCount = 0;
  for (const sc of story.scenes) {
    check(fs.existsSync(path.join(root, sc.image)), `Scene image exists: ${sc.image}`);
    if (sc.sfx) check(fs.existsSync(path.join(root, sc.sfx)), `Scene SFX exists: ${sc.sfx}`);
    for (const ln of sc.lines) {
      check(Boolean(charsData.characters[ln.character]), `Character profile exists: ${ln.character}`);
      if (ln.audio) {
        check(fs.existsSync(path.join(root, ln.audio)), `Voice MP3 exists: ${ln.audio}`);
        audioCount++;
      }
    }
  }
  if (story.id === 'story001') {
    check(audioCount === 18, `story001 has all 18 Supertonic-3 MP3 files (found ${audioCount})`);
  } else {
    check(audioCount === 0, `${story.id} remains on Web Speech API fallback pending approval (found ${audioCount})`);
  }
}

const requiredFiles = [
  'index.html', 'css/style.css', 'js/storage.js', 'js/voice.js',
  'js/player.js', 'js/app.js', 'manifest.json', 'sw.js', 'README.md'
];
for (const rf of requiredFiles) {
  check(fs.existsSync(path.join(root, rf)), `Core file exists: ${rf}`);
}

if (errors > 0) {
  console.error(`\nVerification failed with ${errors} error(s).`);
  process.exit(1);
}
console.log('\nAll DreamStory verification checks PASSED.');
