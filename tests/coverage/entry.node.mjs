import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,step,DT} from '../../src/simulation.ts';
test('map locks future paths; entering a trail, changing motion and focus loss respect game state', async()=>{
 const n=new Map(), events=new Map(), docEvents=new Map(), labels=[];
 const gradient={addColorStop(){}};
 const ctx=new Proxy({fillText(t){labels.push(t);},createLinearGradient(){return gradient;},createRadialGradient(){return gradient;},measureText(t){return {width:t.length*8};}},{get(o,k){return o[k]??(()=>{});}});
 class Item {
  constructor(tag='DIV'){this.tagName=tag.toUpperCase();this.dataset={};this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x)};this.attrs={};}
  set innerHTML(s){this.html=s;parse(s);this.levels=Array.from(s.matchAll(/<button[^>]*data-level="(\d+)"[^>]*>/g),([tag,level])=>{let b=new Item('button');b.dataset.level=level;b.disabled=/\bdisabled\b/.test(tag);return b;});}
  querySelectorAll(){return this.levels??[];}
  getContext(){return ctx;}
  focus(){this.focused=true;}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,v){this['on'+k]=v;}
  click(){if(!this.disabled)this.onclick?.();}
  setPointerCapture(p){this.capture=p;}
 }
 function parse(s){for(const [,tag,id] of s.matchAll(/<(\w+)[^>]*\bid="([^"]+)"/g))n.set(id,new Item(tag));}
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');parse(html);
 const pads=Array.from(html.matchAll(/data-key="([^"]+)"/g),([_,key])=>{let p=new Item('button');p.dataset.key=key;return p;});
 const $=id=>{assert.ok(n.has(id),id);return n.get(id);};
 globalThis.document={getElementById:id=>n.get(id),querySelectorAll:()=>pads,addEventListener:(k,v)=>docEvents.set(k,v),hidden:false};
 globalThis.addEventListener=(k,v)=>events.set(k,v);
 let saved; globalThis.localStorage={getItem(){throw new Error('Storage denied');},setItem(k,v){assert.equal(k,'lantern-vale-v1');saved=JSON.parse(v);}};
 globalThis.matchMedia=()=>({matches:true});
 let frame;globalThis.requestAnimationFrame=(fn)=>{frame=fn;};
 await import('../../src/main.ts');
 assert.equal($('trail-number').textContent,'YOUR JOURNEY');
 assert.match($('overlay').html,/Saving unavailable/);
 assert.equal($('overlay').levels[1].disabled,true);$('overlay').levels[1].click();
 assert.equal($('trail-number').textContent,'YOUR JOURNEY');
 frame(performance.now()+16);
 $('overlay').levels[0].click();
 assert.match($('trail-number').textContent,/TRAIL 01/);assert.ok($('game').focused);
 assert.equal($('motion').attrs['aria-pressed'],'true');$('motion').click();assert.equal($('motion').attrs['aria-pressed'],'false');
 const key=(key,code)=>{let prevented=false;events.get('keydown')({key,code,target:$('game'),preventDefault(){prevented=true;}});return prevented;};
 assert.equal(key('ArrowRight','ArrowRight'),true);
 let now=performance.now();for(let i=1;i<20;i++)frame(now+i*17);
 events.get('keyup')({code:'ArrowRight'});
 const p=pads.find(p=>p.dataset.key==='jump');assert.ok(p);
 p.onpointerdown({pointerId:7,preventDefault(){}});assert.equal(p.capture,7);assert.ok(p.classes.has('active'));
 document.hidden=true;docEvents.get('visibilitychange')();assert.equal($('pause').textContent,'Resume');assert.equal(p.classes.size,0);
 document.hidden=false;$('resume').click();assert.equal($('pause').textContent,'Pause');
 assert.ok(key('Escape','Escape'));$('cancel').click();assert.equal($('trail-number').textContent,'YOUR JOURNEY');
 assert.ok($('restart').disabled);

 // Follow the existing route policy on a separate prediction. The app itself
 // only receives keyboard input and frame times; no game state is injected.
 $('overlay').levels[0].click();
 const prediction=createGame(0);
 let heldFor=0,cooldown=0,jump=false;
 assert.ok(key('ArrowRight','ArrowRight'));
 assert.ok(key('Shift','ShiftLeft'));
 now=performance.now();
 for(let tick=1;tick<=120*45&&prediction.status==='playing';tick++){
  const p=prediction.player;
  cooldown=Math.max(0,cooldown-DT);
  const ground=prediction.level.platforms.find(s=>s.h>50&&p.x+p.w/2>=s.x&&p.x+p.w/2<s.x+s.w);
  const edge=ground&&ground.x+ground.w<prediction.level.width&&ground.x+ground.w-p.x<85;
  const enemy=prediction.level.enemies.some(e=>e.alive&&e.x>p.x&&e.x-p.x<130);
  const fire=prediction.level.hazards.some(h=>h.x>p.x&&h.x-p.x<115);
  if(p.grounded&&cooldown===0&&(edge||enemy||fire)){heldFor=.5;cooldown=.8;}
  const nextJump=heldFor>0;
  if(nextJump&&!jump)key(' ','Space');
  if(!nextJump&&jump)events.get('keyup')({code:'Space'});
  jump=nextJump;
  step(prediction,{left:false,right:true,jump,run:true});
  heldFor=Math.max(0,heldFor-DT);
  frame(now+tick*(DT*1000+.00001));
 }
 assert.equal(prediction.status,'won');
 assert.match($('overlay').html,/One more light in the valley/);
 assert.deepEqual(saved.completed,[0]);
 assert.ok($('pause').disabled);
 $('next').click();
 assert.match($('trail-number').textContent,/TRAIL 02/);
});

test('trail renderer draws water, landmarks and active hazards, and updates flight and finale HUD', async () => {
 const {renderGame}=await import('../../src/render.ts');
 const gradient={addColorStop(){}};
 function draw(game,reduced=false){
  const rects=[],fills=[],labels=[],scales=[];
  const c=new Proxy({
   createLinearGradient(){return gradient;}, createRadialGradient(){return gradient;},
   fillRect(...args){rects.push([this.fillStyle,...args]);}, fill(){fills.push(this.fillStyle);},
   fillText(text){labels.push(text);}, scale(...args){scales.push(args);},
   measureText(text){return {width:text.length*8};},
  },{get(o,k){return o[k]??(()=>{});}});
  renderGame(c,game,reduced);
  return {rects,fills,labels,scales};
 }
 const river=createGame(1);
 assert.ok(draw(river,true).rects.some(([color,x,y,w,h])=>color==='#579caa'&&x===0&&y===475&&w===river.level.width&&h===80));
 const house=createGame(4);
 assert.ok(draw(house).fills.includes(house.level.leaf+'44'));

 const fireTrail=[0,1,2,3,4,5,6].map(createGame).find(g=>g.level.hazards.some(h=>h.period>2));
 assert.ok(fireTrail,'at least one trail has a timed hazard');
 fireTrail.time=0.3;
 assert.ok(draw(fireTrail).fills.includes('#b96564'),'inactive hazard is visibly distinct');
 fireTrail.time=1.75;
 assert.ok(draw(fireTrail).fills.includes('#fff3b3'),'active hazard has a lit core');

 const finale=createGame(6);
 const waiting=draw(finale);
 assert.ok(waiting.labels.includes('DAWN BEACONS  0 / 3'));
 assert.ok(waiting.fills.includes('#98c0c9'));
 finale.beacons=3;
 finale.player.sail=true;
 finale.player.grounded=false;
 finale.player.flight=2.5;
 finale.player.flap=0.1;
 const flight=draw(finale);
 assert.ok(flight.labels.includes('DAWN BEACONS  3 / 3'));
 assert.ok(flight.labels.includes('POWERED FLIGHT · 2.5s'));
 assert.ok(flight.labels.includes('TAP'));
 assert.ok(flight.fills.includes('#fff2c3'));
 finale.player.flight=0;
 finale.player.flap=0;
 finale.player.vy=1;
 finale.jumpHeld=true;
 assert.ok(draw(finale).fills.includes('#fff2c3'),'held jump glides while falling');
 finale.player.grounded=true;
 finale.player.power=1;
 assert.ok(draw(finale).labels.includes('P!'));
 assert.ok(!draw(finale).fills.includes('#fff2c3'),'sail stays folded on the ground');
});
