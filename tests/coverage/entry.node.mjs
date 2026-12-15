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
 let saved,denyWrites=false; globalThis.localStorage={getItem(){return null;},setItem(k,v){assert.equal(k,'lantern-vale-v1');if(denyWrites)throw Error('Storage denied');saved=JSON.parse(v);}};
 globalThis.matchMedia=()=>({matches:true});
 let frame;globalThis.requestAnimationFrame=(fn)=>{frame=fn;};
 await import('../../src/main.ts');
 assert.equal($('trail-number').textContent,'YOUR JOURNEY');
 assert.match($('overlay').html,/Your lanterns are saved/);
 $('pause').onclick();$('restart').onclick();
 $('sound').click();assert.equal($('sound').textContent,'Sound on');
 $('sound').click();assert.equal($('sound').textContent,'Sound off');
 assert.equal($('overlay').levels[1].disabled,true);$('overlay').levels[1].onclick();
 assert.equal($('trail-number').textContent,'YOUR JOURNEY');
 frame(performance.now()+16);
 $('overlay').levels[0].click();
 assert.match($('trail-number').textContent,/TRAIL 01/);assert.ok($('game').focused);
 assert.equal($('motion').attrs['aria-pressed'],'true');$('motion').click();assert.equal($('motion').attrs['aria-pressed'],'false');
 const key=(key,code,target=$('game'),repeat=false)=>{let prevented=false;events.get('keydown')({key,code,target,repeat,preventDefault(){prevented=true;}});return prevented;};
 assert.equal(key(' ','Space',$('sound')),false);
 assert.equal(key('F1','F1'),false);
 $('sound').click();assert.ok($('game').focused);
 $('sound').click();
 assert.equal(key('ArrowRight','ArrowRight'),true);
 let now=performance.now();for(let i=1;i<20;i++)frame(now+i*17);
 events.get('keyup')({code:'ArrowRight'});
 const p=pads.find(p=>p.dataset.key==='jump');assert.ok(p);
 p.onpointerdown({pointerId:7,preventDefault(){}});assert.equal(p.capture,7);assert.ok(p.classes.has('active'));
 p.onpointercancel({pointerId:7});assert.equal(p.classes.size,0);
 p.onpointerdown({pointerId:7,preventDefault(){}});
 $('restart').click();assert.match($('trail-number').textContent,/TRAIL 01/);
 document.hidden=true;docEvents.get('visibilitychange')();assert.equal($('pause').textContent,'Resume');assert.equal(p.classes.size,0);
 document.hidden=false;$('resume').click();assert.equal($('pause').textContent,'Pause');
 assert.ok(key('Escape','Escape'));$('cancel').click();assert.equal($('trail-number').textContent,'YOUR JOURNEY');
 assert.ok($('restart').disabled);
 p.onpointerdown({pointerId:9,preventDefault(){throw Error('map should not capture pointers');}});
 assert.equal(key('ArrowRight','ArrowRight'),false);
 docEvents.get('visibilitychange')();
 assert.ok(key('Escape','Escape',$('game'),true));
 assert.match($('overlay').html,/Follow the little lights/);

 // Follow the existing route policy on a separate prediction. The app itself
 // only receives keyboard input and frame times; no game state is injected.
 $('overlay').levels[0].click();
 let clockTime=performance.now();
 const finishTrail=index=>{
  const prediction=createGame(index);
  let heldFor=0,cooldown=0,jump=false;
  assert.ok(key('ArrowRight','ArrowRight'));
  assert.ok(key('Shift','ShiftLeft'));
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
   frame(clockTime+=DT*1000+.00001);
  }
  assert.equal(prediction.status,'won','trail '+index);
  assert.ok($('pause').disabled);
  assert.match($('overlay').html,index===6?/You brought the dawn home/:/One more light in the valley/);
 };
 for(let index=0;index<7;index++){
  assert.match($('trail-number').textContent,new RegExp('TRAIL 0'+(index+1)));
  finishTrail(index);
  assert.deepEqual(saved.completed,Array.from({length:index+1},(_,i)=>i));
  $('next').click();
 }
 assert.match($('overlay').html,/Morning has come home/);
 assert.match($('overlay').html,/Replay/);
 $('overlay').levels[0].click();
 denyWrites=true;
 finishTrail(0);
 assert.match($('toast').textContent,/Storage unavailable/);
 $('winmap').click();
 assert.match($('overlay').html,/Saving unavailable/);
 assert.equal(saved.completed.length,7);
 $('motion').click();$('motion').click();
 frame(clockTime+=100); // Let the full-motion map draw before returning to a trail.

 // Replay the flight route through keyboard input only, keeping the pilot's
 // independent public simulation in lockstep with the animation clock.
 denyWrites=false;
 $('overlay').levels[2].click();
 const flight=createGame(2);
 let launched=false,flapping=true,found=false;
 const notices=new Set();
 const inputs=new Map();
 const setKey=(label,code,on)=>{
  if(on===inputs.get(code))return;
  if(on)key(label,code);else events.get('keyup')({code});
  inputs.set(code,on);
 };
 for(let tick=0;tick<2400;tick++){
  const p=flight.player;
  let hop=false;
  if(!launched&&p.power===1&&p.sail){launched=true;hop=true;}
  else if(launched){
   if(p.y<20)flapping=false;
   hop=flapping?tick%30===0:p.vy>0&&!p.grounded;
  }
  const left=p.x>1120,right=p.x<1090;
  setKey('ArrowLeft','ArrowLeft',left);setKey('ArrowRight','ArrowRight',right);
  setKey('Shift','ShiftLeft',true);setKey(' ','Space',hop);
  step(flight,{left,right,run:true,jump:hop});
  frame(clockTime+=DT*1000+.00001);
  notices.add($('toast').textContent);
  if(flight.collected.has('2-seal')&&p.grounded){found=true;break;}
 }
 assert.ok(launched&&found,'pilot reaches the cloud seal');
 assert.ok([...notices].some(text=>/Moon seal found/.test(text)),'seal toast appears before landing');
 for(const code of inputs.keys())events.get('keyup')({code});
 // Continue from that actual cloud landing to the exit using ordinary controls.
 assert.ok(key('ArrowRight','ArrowRight'));assert.ok(key('Shift','ShiftLeft'));
 let jump=false,cooldown=0,hold=0;
 for(let tick=0;tick<2400&&flight.status==='playing';tick++){
  const p=flight.player;
  cooldown=Math.max(0,cooldown-DT);
  const nextGround=flight.level.platforms.find(s=>s.h>50&&p.x+p.w/2>=s.x&&p.x+p.w/2<s.x+s.w);
  const edge=nextGround&&nextGround.x+nextGround.w<flight.level.width&&nextGround.x+nextGround.w-p.x<85;
  const closeHazard=[...flight.level.enemies.filter(e=>e.alive),...flight.level.hazards].some(h=>h.x>p.x&&h.x-p.x<130);
  if(p.grounded&&cooldown===0&&(edge||closeHazard)){hold=.5;cooldown=.8;}
  const pressed=hold>0;
  if(pressed&&!jump)key(' ','Space');
  if(!pressed&&jump)events.get('keyup')({code:'Space'});
  jump=pressed;hold=Math.max(0,hold-DT);
  step(flight,{left:false,right:true,jump,run:true});
  frame(clockTime+=DT*1000+.00001);
 }
 assert.equal(flight.status,'won');
 assert.match($('overlay').html,/Moon seal found/);
 assert.ok(saved.seals.includes(2));
 $('winmap').click();
 assert.match($('overlay').html,/seal found/);
 $('overlay').levels[1].click();
 assert.ok(key('ArrowRight','ArrowRight'));
 for(let i=0;i<2400&&!$('toast').textContent.includes('The waystone remembers');i++)
  frame(clockTime+=DT*1000+.00001);
 assert.match($('toast').textContent,/The waystone remembers/);
});

test('trail renderer draws water, landmarks and active hazards, and updates flight and finale HUD', async () => {
 const {renderGame}=await import('../../src/render.ts');
 const gradient={addColorStop(){}};
 function draw(game,reduced=false){
  const rects=[],fills=[],labels=[],scales=[],strokes=[];
  const c=new Proxy({
   createLinearGradient(){return gradient;}, createRadialGradient(){return gradient;},
   fillRect(...args){rects.push([this.fillStyle,...args]);}, fill(){fills.push(this.fillStyle);},
   fillText(text){labels.push(text);}, scale(...args){scales.push(args);},
   stroke(){strokes.push(this.strokeStyle);},
   measureText(text){return {width:text.length*8};},
  },{get(o,k){return o[k]??(()=>{});}});
  renderGame(c,game,reduced);
  return {rects,fills,labels,scales,strokes};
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
 assert.ok(draw(createGame(2)).fills.includes('#fff6dd'),'one-way cloud gets its own silhouette');
 const foundry=createGame(3);
 assert.ok(draw(foundry).strokes.includes('#8b6951'),'conveyors show direction arrows');
 delete foundry.level.platforms.find(p=>p.kind==='conveyor').direction;
 assert.ok(draw(foundry).strokes.includes('#8b6951'));
 const crumble=house.level.platforms.find(p=>p.kind==='crumble');
 assert.ok(crumble,'a crumble ledge exists');
 crumble.broken=.3;
 assert.ok(draw(house).strokes.includes('#fff'),'damaged ledge has a crack');
 crumble.broken=1;
 assert.ok(!draw(house).strokes.includes('#fff'),'collapsed ledge no longer draws its crack');
 assert.ok(draw(createGame(5)).fills.includes('#f8efd9'),'moonlight uses distinct palette');
});
