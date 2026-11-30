import test from 'node:test';
import assert from 'node:assert/strict';
import {tone} from '../../src/audio.ts';

test('Lantern Vale schedules a bounded sound envelope, reuses its context, and tolerates unavailable audio',()=>{
 const notes=[];let attempts=0,resumes=0;
 class Context {
   currentTime=4;
   destination={};
   constructor(){attempts++;}
   resume(){resumes++;}
   createGain(){const gain={events:[],connect(dest){this.target=dest;}};gain.gain={setValueAtTime:(...a)=>gain.events.push(a),exponentialRampToValueAtTime:(...a)=>gain.events.push(a)};return gain;}
   createOscillator(){const note={events:[],connect(g){this.gain=g;},start(t){this.from=t;},stop(t){this.until=t;}};note.frequency={setValueAtTime:(...a)=>note.events.push(a),exponentialRampToValueAtTime:(...a)=>note.events.push(a)};notes.push(note);return note;}
 }
 globalThis.AudioContext=class {constructor(){throw new Error('Web Audio not available');}};
 assert.doesNotThrow(()=>tone('mote',true));
 globalThis.AudioContext=Context;
 tone('mote',false);assert.equal(attempts,0);
 tone('hurt',true);tone('win',true);tone('other',true);
 assert.equal(attempts,1);assert.equal(resumes,3);
 assert.deepEqual(notes.map(n=>[n.type,n.events[0],n.from,n.until]),[['sawtooth',[110,4],4,4.2],['sine',[1040,4],4,4.2],['sine',[440,4],4,4.2]]);
 for(const n of notes){assert.equal(n.events[1][1],4.1);assert.deepEqual(n.gain.events,[[0.035,4],[0.0001,4.18]]);assert.ok(n.gain.target);}
});
