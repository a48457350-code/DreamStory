'use strict';
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
class Audio {
  constructor(){this.paused=true; this.currentTime=0;}
  play(){this.paused=false;this.onplay?.();return Promise.resolve();}
  pause(){this.paused=true;}
}
const window = {};
vm.runInNewContext(fs.readFileSync('js/voice.js','utf8'),{window,Audio,setTimeout,clearTimeout});
const voice = new window.DreamVoiceEngine();
const story = JSON.parse(fs.readFileSync('stories/story001/story.json'));
let started=0,ended=0,prev;
for (const scene of story.scenes) for(const line of scene.lines){
 voice.speakLine(line,{onStart:mode=>{assert.equal(mode,'audio');started++},onEnd:()=>ended++});
 assert.equal(voice.voiceAudio.src,line.audio);assert.equal(voice.activeMode,'audio');
 prev?.(); // stale ended event cannot advance the current line
 prev=voice.voiceAudio.onended;
 voice.pause();assert(voice.voiceAudio.paused);voice.resume();assert(!voice.voiceAudio.paused);
 voice.voiceAudio.onended();
}
assert.equal(ended,18);voice.stopAll();assert(voice.voiceAudio.paused);
console.log('18 MP3 routes, stale events, pause/resume and stop: PASS');
const handlers={},deleted=[];
let activation;
const self={registration:{scope:'https://example.com/DreamStory/'},location:{origin:'https://example.com'},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting(){},clients:{claim(){}}};
vm.runInNewContext(fs.readFileSync('sw.js','utf8'),{self,URL,caches:{keys:async()=>['dreamstory-shell-v1.0','dreamstory-media-v1.0','dreamstory-shell-v1.1.1','dreamstory-media-v1.1.1','other-project-cache'],delete:async k=>deleted.push(k)}});
handlers.activate({waitUntil:p=>activation=p});
activation.then(()=>{assert.deepEqual(deleted.sort(),['dreamstory-media-v1.0','dreamstory-shell-v1.0']);let intercepted=false;handlers.fetch({request:{method:'GET',url:'https://example.com/Other/index.html',headers:{has:()=>false}},respondWith:()=>intercepted=true});assert(!intercepted);handlers.fetch({request:{method:'GET',url:'https://example.com/DreamStory/a.mp3',headers:{has:k=>k==='Range'}},respondWith:()=>intercepted=true});assert(!intercepted);console.log('Cache upgrade preserves other projects; MP3 byte-range passthrough: PASS')}).catch(e=>{console.error(e);process.exitCode=1});
