'use strict';
const fs=require('fs'), vm=require('vm'), assert=require('assert');
class Audio {
 constructor(){this.paused=true;this.currentTime=0;}
 play(){this.paused=false;if(this.fail)return Promise.reject(this.fail);this.onplay?.();return Promise.resolve();}
 pause(){this.paused=true;}
}
(async()=>{
 let tts=0;const window={DreamAsset:p=>p+'?v=1.2.1',speechSynthesis:{getVoices:()=>[],cancel(){},speak(){tts++}},SpeechSynthesisUtterance:class{}};
 vm.runInNewContext(fs.readFileSync('js/voice.js','utf8'),{window,Audio,setTimeout,clearTimeout});
 const voice=new window.DreamVoiceEngine();let ended=0,prev;
 for(const id of ['story001','story002','story003']){
  const story=JSON.parse(fs.readFileSync('stories/'+id+'/story.json'));
  for(const scene of story.scenes)for(const line of scene.lines){
   voice.speakLine(line,{onStart:mode=>assert.equal(mode,'audio'),onEnd:()=>ended++});
   assert.equal(voice.voiceAudio.src,line.audio+'?v=1.2.1');prev?.();prev=voice.voiceAudio.onended;
   voice.pause();assert(voice.voiceAudio.paused);voice.resume();assert(!voice.voiceAudio.paused);voice.voiceAudio.onended();
  }
 }
 assert.equal(ended,54);
 voice.stopAll();assert(voice.voiceAudio.paused);
 voice.voiceAudio.fail=new Error('decode');voice.speakLine({audio:'x.mp3',text:'test'},{});
 const fail=voice.voiceAudio.onerror;fail();fail();await new Promise(r=>setTimeout(r,100));assert.equal(tts,1);voice.stopAll();
 voice.voiceAudio.fail=Object.assign(new Error('blocked'),{name:'NotAllowedError'});let errors=0;voice.speakLine({audio:'x.mp3'},{onError:()=>errors++});await new Promise(r=>setTimeout(r,100));assert.equal(errors,1);assert.equal(tts,1);
 console.log('54 MP3 routes, stale events, pause/resume, one fallback and autoplay retry: PASS');
 const handlers={},deleted=[],stored=new Map();let network=0;
 const scope='https://example.com/DreamStory/';
 const self={registration:{scope},location:{origin:'https://example.com'},addEventListener:(n,fn)=>handlers[n]=fn,skipWaiting(){},clients:{claim(){}}};
 const cache={match:async r=>stored.get(r.url)?.clone(),put:async(r,v)=>stored.set(r.url,v.clone()),keys:async()=>[]};
 const caches={open:async()=>cache,keys:async()=>['dreamstory-shell-v1.0','dreamstory-media-v1.2','dreamstory-shell-v1.2.1','dreamstory-media-v1.2.1','other-project-cache'],delete:async k=>deleted.push(k)};
 vm.runInNewContext(fs.readFileSync('sw.js','utf8'),{self,URL,Request,Response,caches,fetch:async()=>{network++;return new Response(Uint8Array.from([0,1,2,3,4,5]),{headers:{'Content-Type':'audio/mpeg'}})}});
 let activation;handlers.activate({waitUntil:p=>activation=p});await activation;
 assert.deepEqual(deleted.sort(),['dreamstory-media-v1.2','dreamstory-shell-v1.0']);
 const invoke=(url,range)=>{let result;handlers.fetch({request:new Request(url,{headers:range?{Range:range}:{}}),respondWith:p=>result=p});return result;};
 assert(!invoke('https://example.com/Other/index.html'));
 let a=await invoke(scope+'a.mp3?v=1.2.1','bytes=2-4');assert.equal(a.status,206);assert.equal(a.headers.get('Content-Range'),'bytes 2-4/6');assert.deepEqual([...new Uint8Array(await a.arrayBuffer())],[2,3,4]);assert.equal(network,1);
 a=await invoke(scope+'a.mp3?v=1.2.1','bytes=-2');assert.equal(a.status,206);assert.deepEqual([...new Uint8Array(await a.arrayBuffer())],[4,5]);assert.equal(network,1);
 a=await invoke(scope+'a.mp3?v=1.2.1','bytes=8-');assert.equal(a.status,416);
 console.log('Scoped cache cleanup, cached and uncached Range, suffix and 416: PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
