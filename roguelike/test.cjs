const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const elements=new Map(),stored=new Map();
class Element {
 constructor(){this.children=[];this.dataset={};this.style={};this.classList={add(){},remove(){}}}
 append(...children){this.children.push(...children)}
 appendChild(child){this.append(child)}
 replaceChildren(...children){this.children=children}
 set innerHTML(value){this.children=[];this.markup=value}
 get innerHTML(){return this.markup}
 setAttribute(){}
 addEventListener(){}
}
const document={
 getElementById(id){if(!elements.has(id))elements.set(id,new Element());return elements.get(id)},
 createElement(){return new Element()},querySelectorAll(){return []},addEventListener(){}
};
const env={assert,document,console,localStorage:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,String(v))}};
const script=html.split('<script>')[1].split('</script>')[0];
const tests=`
const click=text=>[...$('choices').children].find(button=>button.textContent.includes(text)).onclick();
let houses=0,houseEligible=0,normalScrolls=0,normalScrollFloors=0,roomsSampled=0,lootRoomsSampled=0;const roomCounts=new Set(),lootDistribution=new Map(),startSlots=new Set();
let eventFloors=0;
const eventPairs=[['cat','niboshi'],['researcher','stone']].map(([npc,item])=>({npc,item,onlyNpc:0,onlyItem:0,both:0,near:0}));
for(let iteration=0;iteration<450;iteration++){
 for(let d=0;d<DUNGEONS.length;d++){
  const f=iteration%DUNGEONS[d].floors+1,m=generate(f,d);
  assert.ok(m.rooms.length>=5&&m.rooms.length<=7);
  roomCounts.add(m.rooms.length);
  assert.equal(m.roomLinks.length,m.rooms.length-1);
  assert.ok(m.exitDepth>=3);
  startSlots.add(Math.floor(m.player.x/6)+3*Math.floor(m.player.y/6));
  const start=key(m.player.x,m.player.y),visited=new Set([start]),queue=[start],walking=new Map([[start,0]]);
  for(let i=0;i<queue.length;i++){
   for(const v of near(...xy(queue[i]))){
    const k=key(v.x,v.y);if(!m.grid[k]&&!visited.has(k)){visited.add(k);queue.push(k);walking.set(k,walking.get(queue[i])+1)}
   }
  }
  assert.equal(visited.size,m.grid.filter(v=>!v).length);
  assert.ok(visited.has(m.exit));assert.ok(walking.get(m.exit)>=12);
  const fixtures=new Set(Object.keys(m.contents).map(Number).filter(k=>FIXTURES.has(m.contents[k])));
  const unblocked=reachableFloor(m.grid,start,fixtures);
  assert.equal(unblocked.size,visited.size-fixtures.size);
  assert.ok(unblocked.has(m.exit));
  for(const keyOfFixture of fixtures){
   const neighbors=near(...xy(keyOfFixture));
   assert.ok(neighbors.some(v=>m.grid[key(v.x,v.y)]));
   assert.ok(!neighbors.some(v=>!m.grid[key(v.x,v.y)]&&m.roomAt[key(v.x,v.y)]!==m.roomAt[keyOfFixture]));
   assert.ok(neighbors.some(v=>unblocked.has(key(v.x,v.y))));
  }
  if(f!==DUNGEONS[d].floors){
   eventFloors++;
   const entries=Object.entries(m.contents);
   if(f%4===2)assert.ok(entries.some(([,id])=>id==='merchant'));
   if(f%4===0)assert.ok(entries.some(([,id])=>id==='vault'));
   for(const pair of eventPairs){
    const npc=entries.find(([,id])=>id===pair.npc),item=entries.find(([,id])=>id===pair.item);
    if(npc&&item){
     pair.both++;
     const [a,b]=[m.roomAt[Number(npc[0])],m.roomAt[Number(item[0])]];
     if(a===b||m.roomLinks.some(([x,y])=>x===a&&y===b||x===b&&y===a))pair.near++;
    }else if(npc)pair.onlyNpc++;
    else if(item)pair.onlyItem++;
   }
  }
  assert.equal(new Set(m.enemies.map(e=>key(e.x,e.y))).size,m.enemies.length);
  assert.ok(m.enemies.every(e=>!m.contents[key(e.x,e.y)]));
  assert.equal(m.enemies.filter(e=>e.boss).length,Number(f===DUNGEONS[d].floors));
  roomsSampled+=m.rooms.length;lootRoomsSampled+=m.lootRooms.length;
  if(!lootDistribution.has(m.rooms.length))lootDistribution.set(m.rooms.length,new Set());
  lootDistribution.get(m.rooms.length).add(m.lootRooms.length);
  assert.ok(m.lootRooms.length>=1&&m.lootRooms.length<=m.rooms.length-2);
  assert.ok(!m.lootRooms.includes(0)&&!m.lootRooms.includes(m.houseRoom));
  const ordinaryLoot=(k,id)=>m.roomAt[k]!==m.houseRoom&&(!!SUPPLIES[id]||['star','gear','scroll','pack'].includes(id));
  const placed=new Set(Object.entries(m.contents).filter(([k,id])=>ordinaryLoot(Number(k),id)).map(([k])=>m.roomAt[Number(k)]));
  assert.equal(placed.size,m.lootRooms.length);
  assert.ok(m.lootRooms.every(room=>placed.has(room)));
  assert.ok(m.enemies.some(enemy=>!enemy.boss&&m.roomAt[key(enemy.x,enemy.y)]!==m.houseRoom&&!placed.has(m.roomAt[key(enemy.x,enemy.y)])));
  for(const [position,id] of Object.entries(m.contents)){
   if(id==='gear')assert.ok(Object.hasOwn(m.rewards,position));
   if(id==='scroll')assert.ok(['weapon','shield'].includes(m.rewards[position]));
  }
  if(m.houseRoom<0){
   assert.equal(m.enemies.filter(e=>!e.boss).length,normalEnemyCount(m.rooms.length,f,d));
   const items=Object.values(m.contents);
   assert.ok(items.includes('bread')||items.includes('feast'));
   assert.ok(items.includes('potion')||items.includes('herb'));
   assert.ok(items.filter(id=>SUPPLIES[id]||['star','gear','scroll','pack'].includes(id)).length<=10);
  }
  if(d===0&&f<=2)assert.equal(m.houseRoom,-1);
  if(f!==DUNGEONS[d].floors&&(d!==0||f>=3))houseEligible++;
  if(f!==DUNGEONS[d].floors&&m.houseRoom<0){
   normalScrollFloors++;if(Object.values(m.contents).includes('scroll'))normalScrolls++;
  }
  assert.ok(!Object.values(m.contents).some(id=>SUPPLIES[id]?.special));
  if(m.houseRoom>=0){
   houses++;
   const inRoom=(x,y)=>m.roomAt[key(x,y)]===m.houseRoom;
   const count=m.enemies.filter(e=>inRoom(e.x,e.y)).length;
   assert.ok(count>=5&&count<=8);
   assert.ok(Object.entries(m.contents).filter(([k,v])=>inRoom(...xy(Number(k)))&&['gear','scroll','herb','goodHerb','meteor'].includes(v)).length>=3);
  }
 }
}
assert.ok(houses/houseEligible>.065&&houses/houseEligible<.145);
assert.ok(normalScrolls/normalScrollFloors>.12&&normalScrolls/normalScrollFloors<.23);
console.log('Monster houses: '+houses+'/'+houseEligible+'; ordinary scroll floors: '+normalScrolls+'/'+normalScrollFloors);
assert.equal(roomCounts.size,3);assert.equal(startSlots.size,9);
for(const observed of lootDistribution.values())assert.ok(observed.size>=2);
const share=lootRoomsSampled/roomsSampled;
assert.ok(share>=.25&&share<=.35);
for(const pair of eventPairs){
 assert.ok(pair.onlyNpc>pair.both&&pair.onlyItem>pair.both);
 const together=pair.both/eventFloors,near=pair.near/eventFloors;
 assert.ok(together>.025&&together<.13);
 assert.ok(near>0&&near<.08&&pair.near<pair.both);
 console.log(pair.npc+'/'+pair.item+': same floor '+(together*100).toFixed(1)+'%, same or connected room '+(near*100).toFixed(1)+'% across '+eventFloors+' non-boss floors');
}
console.log('Normal loot rooms: '+(share*100).toFixed(1)+'% ('+lootRoomsSampled+'/'+roomsSampled+')');
click('出発');click('星降る森');assert.equal($('board').children.length,169);
assert.equal($('region').textContent,'星降る森');assert.equal($('health').textContent,'12/12');
assert.equal($('food').textContent,'100/100');assert.equal($('coins').textContent,0);
$('menu').onclick();assert.ok($('choices').children.some(button=>button.textContent.includes('装備')));click('閉じる');
$('bag').onclick();assert.ok($('choices').children.some(button=>button.textContent.includes('星パン')));click('閉じる');
const cameraMap={player:{x:1,y:1}};
assert.equal(boardOrigin(cameraMap).x,0);cameraMap.player.x=8;
assert.equal(boardOrigin(cameraMap).x,0);cameraMap.player.x=10;
assert.equal(boardOrigin(cameraMap).x,1);cameraMap.player.x=N-2;
assert.equal(boardOrigin(cameraMap).x,N-VIEW);

function arena(){return {grid:Array.from({length:N*N},(_,i)=>Number(i===key(5,4))),roomAt:Array(N*N).fill(0),rooms:[{tiles:[key(1,1),key(3,3),key(4,4),key(4,5),key(5,5)]}],contents:{},enemies:[],seen:new Set(),player:{x:1,y:1},houseRoom:-1,stock:'herb'}}
S.map=arena();S.map.exit=key(2,1);S.map.contents[S.map.exit]='exit';
tapAt(2,1);click('まだ移動しない');
assert.equal(S.floor,1);assert.equal(S.turn,0);assert.equal(S.map.player.x,1);
S.hp=8;S.food=49;const itemsBefore=JSON.stringify(S.bag);
step(1,0);click('次の階へ進む');assert.equal(S.floor,2);assert.equal(S.hp,8);assert.equal(S.food,49);
assert.equal(JSON.stringify(S.bag),itemsBefore);assert.equal(locked,false);
newRun();S.map=arena();S.map.exit=key(2,1);S.map.contents[S.map.exit]='exit';S.map.seen.add(key(8,8));
openMenu();click('探索済みの地図');
const overview=$('modalbody').children[2];
assert.equal(overview.children[key(8,8)].className,'remembered-floor');
assert.equal(overview.children[key(10,10)].className,'unseen');
assert.equal(overview.children[key(1,1)].className,'here');
click('メニューに戻る');click('閉じる');
S.map.contents={};S.map.rewards={};S.map.contents[key(3,1)]='gear';S.map.rewards[key(3,1)]='spear1';
const fixedLoot=JSON.stringify(S.map.contents);
step(0,1);step(0,-1);assert.equal(JSON.stringify(S.map.contents),fixedLoot);
step(1,0);step(1,0);assert.ok(S.fieldGear.includes('spear1'));assert.equal(S.map.contents[key(3,1)],undefined);
step(-1,0);step(1,0);assert.ok(!Object.keys(S.map.contents).length);
newRun();
S.map=arena();
const beforeWait=S.turn;
tapAt(1,1);assert.equal(S.turn,beforeWait+1);assert.equal(S.map.player.x,1);assert.equal(S.map.player.y,1);
S.sleep=1;tapAt(1,1);assert.equal(S.turn,beforeWait+2);assert.equal(S.sleep,0);
waitTurn();assert.equal(S.turn,beforeWait+3);
openBag();tapAt(1,1);assert.equal(S.turn,beforeWait+3);click('閉じる');
G.owned.push('spear0');S.departure.sword='spear0';
const visibleEnemy=createEnemy('slime',3,1,1,0);S.map.enemies=[visibleEnemy];
tapAt(2,1);assert.equal(S.map.player.x,2);assert.equal(visibleEnemy.hp,visibleEnemy.maxHp);
tapAt(3,1);tapAt(3,1);assert.equal(S.map.enemies.length,0);
S.map.grid[key(3,1)]=1;const moveTurn=S.turn;
tapAt(4,1);assert.equal(S.turn,moveTurn+1);assert.equal(Math.abs(S.map.player.y-1),1);
S.map.roomAt.fill(-1);const blindTurn=S.turn;tapAt(8,8);assert.equal(S.turn,blindTurn);
newRun();S.map=arena();S.capacity=1;S.bag={herb:4};
assert.equal(addItem('herb'),true);assert.equal(addItem('herb'),false);assert.equal(addItem('bread'),false);
S.capacity=30;S.bag={herb:2,rotten:1,sleepScroll:1,meteor:1,rareBread:1};
const enemy=createEnemy('golem',3,1,1,0);enemy.hp=1;S.map.enemies=[enemy];
S.map.grid[key(2,1)]=1;const before=S.turn;throwItem('herb',1,0);assert.equal(S.turn,before);assert.equal(S.bag.herb,2);
S.map.grid[key(2,1)]=0;throwItem('herb',1,0);assert.equal(enemy.hp,enemy.maxHp);assert.equal(S.bag.herb,1);
throwItem('herb',0,1);assert.equal(S.map.contents[key(1,6)],'herb');
S.facing=[1,0];useItem('sleepScroll');assert.ok(enemy.sleep>0);
useItem('meteor');assert.equal(S.map.enemies.length,0);
useItem('rareBread');assert.equal(S.maxFood,110);
S.map.contents[key(2,1)]='cat';
const beforeChat=S.turn;tapAt(2,1);assert.equal(S.turn,beforeChat);assert.equal(S.map.player.x,1);
click('通り抜ける');assert.equal(S.map.player.x,2);assert.equal(S.map.contents[key(2,1)],'cat');
step(-1,0);G.trade.niboshi=1;tapAt(2,1);click('交換する');assert.equal(G.trade.coin,1);assert.equal($('coins').textContent,1);
S.map.contents[key(2,1)]='merchant';S.map.coinStock=['moonIncense'];step(1,0);click('月影の香');assert.equal(G.trade.coin,0);assert.equal(S.bag.moonIncense,1);
const researcherTile=key(2,1);
S.map.contents[researcherTile]='researcher';
const dialogText=()=>$('modalbody').children[1].innerHTML;
const hasChoice=text=>$('choices').children.some(button=>button.textContent.includes(text));
const beforeResearch=S.turn;
tapAt(2,1);
assert.match(dialogText(),/とある石を探しているのだ。エネルギーを秘めた/);
assert.ok(!/礼|鍵/.test(dialogText()));assert.equal(hasChoice('石を渡す'),false);
click('閉じる');assert.equal(G.trade.starKey,0);assert.equal(S.turn,beforeResearch);
G.trade.stone=2;
tapAt(2,1);assert.equal(hasChoice('石を渡す'),true);assert.ok(!/礼|鍵/.test(dialogText()));
const giveStone=$('choices').children.find(button=>button.textContent==='石を渡す').onclick;
const originalSet=localStorage.setItem;
localStorage.setItem=()=>{throw Error('blocked')};
giveStone();assert.equal(G.trade.stone,2);assert.equal(G.trade.starKey,0);
assert.equal(S.map.contents[researcherTile],'researcher');
localStorage.setItem=originalSet;tapAt(2,1);click('石を渡す');
assert.equal(G.trade.stone,1);assert.equal(G.trade.starKey,1);
assert.match($('status').textContent,/研究の礼に、星印の鍵/);
giveStone();assert.equal(G.trade.stone,1);assert.equal(G.trade.starKey,1);
S.map.contents[researcherTile]='researcher';tapAt(2,1);
assert.equal(hasChoice('石を渡す'),false);click('閉じる');
assert.equal(G.trade.stone,1);assert.equal(G.trade.starKey,1);
S.map.contents[key(2,1)]='vault';step(1,0);click('鍵を使う');assert.equal(G.trade.starKey,0);assert.equal(Object.values(S.map.contents).filter(v=>['rareGear','scroll','greatHerb'].includes(v)).length,3);
G.trade.coin=2;G.owned.push('spear1');G.equipped.sword='spear1';S.departure.sword='spear1';G.enhance.spear1=9;G.scrolls.weapon=2;
S.fieldEquip.sword='sword2';assert.match(markedGear('sword2'),/^🌟 装備中/);assert.doesNotMatch(markedGear('spear1'),/🌟/);delete S.fieldEquip.sword;
openForge(true);assert.ok($('choices').children.some(b=>b.textContent.includes('🌟 装備中 ／ 三日月の槍')&&/基本：攻撃 1.*防御 0.*直線2マス/.test(b.textContent)));click('三日月の槍');assert.match($('modalbody').children[1].innerHTML,/基本：攻撃 1.*直線2マス/);click('強化する');assert.equal(G.enhance.spear1,10);
assert.equal(G.scrolls.weapon,1);assert.match(strengthen('spear1',true),/上限/);assert.equal(G.scrolls.weapon,1);
const spearTarget={x:3,y:1};assert.ok(canStrike(spearTarget));
S.map.grid[key(2,1)]=1;assert.equal(canStrike(spearTarget),false);
endGame(false);openHome();assert.ok(!$('choices').children.some(b=>b.textContent.includes('途中に戻る')));
G=defaultGear();loadGear();assert.equal(G.trade.coin,2);assert.equal(G.enhance.spear1,10);
newRun();S.map=arena();S.floor=5;S.map.enemies=[{boss:true}];nextFloor();assert.equal(G.unlocked,0);
S.map.enemies=[];nextFloor();assert.equal(G.unlocked,1);const reward=G.scrolls.weapon;
endGame(true);assert.equal(G.scrolls.weapon,reward);
// Directed scrolls affect only the first enemy along a clear two-tile ray.
function prepareScroll(id){
 newRun();S.map=arena();S.facing=[1,0];S.bag[id]=2;
 const target=createEnemy('golem',3,1,1,0);
 S.map.enemies=[target];return target;
}
let target=prepareScroll('poisonScroll');
const behind=createEnemy('golem',1,2,1,0);behind.sleep=3;S.map.enemies.push(behind);
useItem('poisonScroll');
assert.ok(target.poison>0);assert.ok(!behind.poison);assert.equal(S.poison,0);
assert.equal(S.bag.poisonScroll,1);assert.match($('status').textContent,/ゴーレムに効いた/);
target=prepareScroll('sleepScroll');
S.map.grid[key(2,1)]=1;
useItem('sleepScroll');assert.equal(S.turn,0);assert.equal(S.bag.sleepScroll,2);assert.ok(!target.sleep);
S.map.grid[key(2,1)]=0;target.x=4;
useItem('sleepScroll');assert.equal(S.turn,0);assert.equal(S.bag.sleepScroll,2);
S.map.enemies=[];useItem('sleepScroll');
assert.equal(S.turn,0);assert.equal(S.sleep,0);assert.equal(S.bag.sleepScroll,2);
target=prepareScroll('sleepScroll');
const nearer=createEnemy('golem',2,1,1,0);S.map.enemies.unshift(nearer);
useItem('sleepScroll');assert.ok(nearer.sleep>0);assert.ok(!target.sleep);assert.equal(S.sleep,0);
target=prepareScroll('blind');useItem('blind');assert.ok(target.confused>0);assert.ok(!S.confused);
target=prepareScroll('gale');target.sleep=3;
useItem('gale');assert.equal(target.x,6);assert.equal(S.map.player.x,1);assert.equal(S.map.player.y,1);
target=prepareScroll('meteor');useItem('meteor');assert.equal(S.map.enemies.length,0);assert.equal(S.hp,12);
target=prepareScroll('meteor');target.sleep=3;target.hp=20;
const distant=createEnemy('golem',10,9,1,0);distant.hp=20;distant.sleep=3;
const hall=createEnemy('golem',2,1,1,0);hall.sleep=3;S.map.roomAt[key(2,1)]=-1;
const other=createEnemy('golem',4,1,1,0);other.sleep=3;S.map.roomAt[key(4,1)]=1;
const amounts=[hall.hp,other.hp];S.map.enemies.push(distant,hall,other);
useItem('meteor');assert.equal(target.hp,8);assert.equal(distant.hp,8);
assert.deepEqual([hall.hp,other.hp],amounts);assert.equal(S.turn,1);assert.equal(S.bag.meteor,1);
S.map.enemies=[hall,other];useItem('meteor');assert.equal(S.turn,1);assert.equal(S.bag.meteor,1);
S.map.roomAt[key(1,1)]=-1;S.map.grid[key(2,1)]=1;useItem('meteor');assert.equal(S.turn,1);
S.map.grid[key(2,1)]=0;useItem('meteor');assert.equal(S.turn,2);assert.equal(other.hp,amounts[1]);

for(const id of ['sleepScroll','poisonScroll','blind','gale','meteor']){
 target=prepareScroll(id);target.sleep=3;const hp=target.hp;
 throwItem(id,1,0);
 assert.equal(target.hp,hp-1);assert.equal(S.turn,1);
 assert.equal(S.sleep,0);assert.equal(S.poison,0);assert.ok(!target.poison&&!target.confused);assert.equal(target.x,3);
}
target=prepareScroll('poisonScroll');target.x=4;target.sleep=3;
throwItem('poisonScroll',1,0);assert.equal(target.hp,target.maxHp);assert.equal(S.map.contents[key(3,1)],'poisonScroll');
target=prepareScroll('blind');openItem('blind');click('読む向きを変える');click('↓');
assert.equal(S.turn,0);assert.equal(facingArrow(),'↓');assert.ok($('choices').children.some(button=>button.textContent==='読む ↓'));click('持ち物に戻る');click('閉じる');
// Healing follows the turn counter, caps at maximum HP, and cannot reverse a defeat.
newRun();S.map=arena();S.hp=S.maxHp-2;
tapAt(1,1);step(1,0);assert.equal(S.hp,S.maxHp-2);
waitTurn();assert.equal(S.turn,3);assert.equal(S.hp,S.maxHp-1);
assert.match($('status').textContent,/自然回復でHP＋1/);
waitTurn();waitTurn();waitTurn();assert.equal(S.turn,6);assert.equal(S.hp,S.maxHp);
waitTurn();waitTurn();waitTurn();assert.equal(S.hp,S.maxHp);
S.turn=11;S.hp=1;S.map.enemies=[{...createEnemy('golem',3,1,1,0),windup:true}];
waitTurn();assert.equal(S.turn,12);assert.ok(S.hp<=0&&S.ended);
newRun();S.map=arena();S.hp=1;S.poison=1;S.turn=2;
waitTurn();assert.ok(S.ended&&S.hp<=0);
newRun();S.map=arena();S.hp=8;S.turn=2;S.food=1;
waitTurn();assert.equal(S.food,0);assert.equal(S.hp,7);
newRun();S.map=arena();S.hp=8;S.turn=2;S.poison=1;
waitTurn();assert.equal(S.poison,0);assert.equal(S.hp,7);
waitTurn();waitTurn();assert.equal(S.hp,7);
waitTurn();assert.equal(S.hp,8);
newRun();S.map=arena();S.hp=5;
const slime=createEnemy('slime',2,1,1,0);slime.hp=3;S.map.enemies=[slime];
strike(slime);assert.equal(S.turn,1);
S.bag.poisonDrink=1;useItem('poisonDrink');assert.equal(S.turn,2);assert.equal(S.hp,5);
step(0,1);assert.equal(S.turn,3);assert.equal(S.hp,6);
for(let i=0;i<12;i++)waitTurn();
assert.equal(S.hp,10);
// Loot becomes permanent only after a successful return or clear.
G=defaultGear();saveGear();newRun();
const startEquipment=equipped('sword');
S.fieldGear.push('spear1');openGear();click('三日月の槍');
assert.equal(equipped('sword'),'spear1');assert.equal(G.equipped.sword,startEquipment);
assert.ok(!JSON.parse(localStorage.getItem(SAVE)).owned.includes('spear1'));
endGame(false);assert.equal(equipped('sword'),startEquipment);assert.ok(!G.owned.includes('spear1'));
newRun();acquireGear(true);const found=S.fieldGear[0];assert.ok(byId(found).rare);
assert.ok(!G.owned.includes(found));saveGear();
assert.ok(!JSON.parse(localStorage.getItem(SAVE)).owned.includes(found));
const setItem=localStorage.setItem;
localStorage.setItem=()=>{throw Error('storage blocked')};
confirmReturn();click('帰還して保管する');
assert.equal(S.ended,false);assert.equal(S.fieldGear[0],found);assert.ok(!G.owned.includes(found));
localStorage.setItem=setItem;
click('帰還をやり直す');click('帰還して保管する');
assert.equal(S.ended,true);assert.ok(G.owned.includes(found));
newRun();endGame(false);assert.ok(G.owned.includes(found));
newRun();S.fieldGear.push('spear1');
endGame(true);assert.ok(G.owned.includes('spear1'));G=defaultGear();loadGear();
assert.ok(G.owned.includes(found)&&G.owned.includes('spear1'));
// Growth never enters the warehouse save and all defeat/return paths start a new run at Lv.1.
G=defaultGear();newRun();S.map=arena();
assert.equal(S.level,1);assert.equal(S.xp,0);
let earlyDamage=0;
for(let i=0;i<3;i++){
 const enemy=createEnemy('slime',2,1,1,0);S.map.enemies=[enemy];
 const hp=S.hp;strike(enemy);earlyDamage+=Math.max(0,hp-S.hp);strike(enemy);
}
assert.ok(earlyDamage>=3&&earlyDamage<=6);assert.equal(S.level,2);assert.equal(S.maxHp,14);
assert.equal(attack(),3);
const levelTwoHp=S.hp;gainExperience(xpToNext());
assert.equal(S.level,3);assert.equal(S.maxHp,16);assert.equal(S.hp,levelTwoHp+2);assert.equal(attack(),4);
G.scrolls.weapon=4;confirmReturn();click('帰還して保管する');
assert.ok(!Object.hasOwn(JSON.parse(localStorage.getItem(SAVE)),'level'));
newRun();assert.equal(S.level,1);assert.equal(S.xp,0);assert.equal(G.scrolls.weapon,4);
gainExperience(10);endGame(false);newRun();assert.equal(S.level,1);assert.equal(S.xp,0);
const early=createEnemy('mushroom',2,1,1,1),late=createEnemy('mushroom',2,1,8,1);
assert.ok(late.maxHp>early.maxHp&&late.damage>early.damage&&late.xp>early.xp);
assert.ok(!enemyPool(0,1).includes('owl')&&enemyPool(0,4).includes('owl'));
assert.ok(!enemyPool(1,1).includes('golem')&&enemyPool(1,5).includes('golem'));
S.map=arena();const windup=createEnemy('golem',2,1,4,1);S.map.enemies=[windup];
const safeHp=S.hp;waitTurn();assert.equal(windup.windup,true);assert.equal(S.hp,safeHp);
step(0,1);assert.equal(windup.windup,false);assert.equal(S.hp,safeHp);
waitTurn();assert.ok(S.hp>0);
// Sales, disposal, escape stock and deep floors preserve the existing warehouse boundary.
G=defaultGear();newRun();S.map=arena();
G.owned.push('sword1','shield1','spear0');G.enhance.sword1=2;G.trade.starKey=1;
G.stock={herb:2,escape:1};S.bag.herb=2;
assert.equal(equipmentPrice('sword0'),0);assert.equal(equipmentPrice('spear0'),0);
assert.equal(supplyPrice('starKey'),0);assert.equal(supplyPrice('escape'),0);
const gearPrice=equipmentPrice('sword1');assert.ok(gearPrice>equipmentPrice('shield1'));
openHome();click('売却する');click('装備倉庫：月光の剣');click('売却する');
assert.equal(G.gold,gearPrice);assert.ok(!G.owned.includes('sword1'));assert.ok(!Object.hasOwn(G.enhance,'sword1'));
sell('stock','herb');assert.equal(G.stock.herb,1);assert.equal(G.gold,gearPrice+supplyPrice('herb'));
sell('bag','herb');assert.equal(S.bag.herb,1);assert.equal(G.gold,gearPrice+2*supplyPrice('herb'));
sell('gear','spear0');sell('stock','escape');assert.ok(G.owned.includes('spear0'));assert.equal(G.stock.escape,1);assert.equal(G.trade.starKey,1);
const writeStore=localStorage.setItem,goldBefore=G.gold;
localStorage.setItem=()=>{throw Error('blocked')};
sell('stock','herb');assert.equal(G.gold,goldBefore);assert.equal(G.stock.herb,1);
localStorage.setItem=writeStore;
click('拠点へ戻る');click('途中に戻る');
confirmDiscard('herb');click('捨てる');assert.ok(!S.bag.herb);
S.fieldGear=['shield2'];S.fieldEquip.shield='shield2';openEquipmentDiscard();
click(byId('shield2').name);click('捨てる');assert.ok(!S.fieldGear.length);assert.equal(equipped('shield'),'shield0');
newRun(ENDLESS,true);assert.equal(S.level,1);assert.equal(S.bag.escape,1);assert.ok(!G.stock.escape);assert.ok(usedSlots()<=30);
openMenu();assert.ok(!$('choices').children.some(b=>/拠点|帰還/.test(b.textContent)));click('閉じる');
confirmReturn();assert.equal(S.ended,false);openHome();assert.equal(locked,false);
S.floor=10000;S.map.enemies=[];nextFloor();assert.equal(S.floor,10001);assert.equal(S.ended,false);
assert.ok(S.map.enemies.length<=12);assert.ok(S.map.enemies.every(e=>Number.isFinite(e.hp)&&!e.boss));
assert.ok(createEnemy('golem',1,1,100,ENDLESS).damage>createEnemy('golem',1,1,10,ENDLESS).damage);
assert.ok(Object.values(generate(3,ENDLESS).contents).includes('escape'));
S.fieldGear=['sword1'];S.bag.herb=2;S.bag.escape=2;
localStorage.setItem=()=>{throw Error('blocked')};
useItem('escape');click('脱出する');assert.equal(S.bag.escape,2);assert.equal(S.ended,false);
localStorage.setItem=writeStore;
useItem('escape');click('脱出する');assert.equal(S.ended,true);assert.ok(G.owned.includes('sword1'));
assert.equal(G.stock.escape,1);assert.equal(G.stock.herb,2);assert.equal(G.trade.starKey,1);
newRun(ENDLESS,true);assert.equal(S.level,1);assert.equal(S.bag.herb,2);assert.ok(!G.stock.herb);
S.fieldGear=['shield2'];endGame(false);assert.ok(!S.bag.herb);assert.ok(!G.stock.herb);
assert.ok(!G.owned.includes('shield2')&&G.owned.includes('sword1'));assert.equal(G.trade.starKey,1);
newRun();assert.equal(S.level,1);assert.equal(S.dungeon,0);
// Meeting an NPC first does not require the find to be on that floor.
G=defaultGear();newRun();S.map=arena();
S.map.contents[key(2,1)]='cat';tapAt(2,1);assert.equal(hasChoice('交換する'),false);
click('閉じる');assert.equal(G.trade.coin,0);
nextFloor();S.map=arena();
S.map.contents[key(2,1)]='niboshi';step(1,0);assert.equal(G.trade.niboshi,1);
nextFloor();S.map=arena();
S.map.contents[key(2,1)]='cat';tapAt(2,1);click('交換する');
assert.equal(G.trade.niboshi,0);assert.equal(G.trade.coin,1);
assert.ok(!Object.values(S.map.contents).includes('cat'));
G=defaultGear();loadGear();assert.equal(G.trade.coin,1);
// Warehouse swaps require return; the loadout used in the field is a snapshot.
G=defaultGear();newRun();S.ended=true;
G.owned.push('spear1','shield1','charm1');
openGear(true);click('三日月の槍');
assert.ok(locked);assert.equal(equipped('sword'),'spear1');
assert.ok($('choices').children.some(b=>b.textContent.includes('🌟 装備中 ／ 三日月の槍')));
click(byId('charm1').name);assert.ok(locked);assert.equal(G.equipped.charm,'charm1');
click('拠点へ戻る');click('出発');click('星降る森');
assert.equal(S.departure.sword,'spear1');assert.equal(S.departure.charm,'charm1');
assert.notEqual(equipItem('shield1',true),'');assert.notEqual(equipItem('shield1',false),'');
assert.notEqual(equipItem('sword0',false),'');assert.equal(equipped('sword'),'spear1');
openHome();click('装備倉庫');
const listedShield=$('choices').children.find(b=>b.textContent.includes(byId('shield1').name));
assert.equal(listedShield.disabled,true);listedShield.onclick();
assert.ok(locked);assert.equal(equipped('shield'),'shield0');click('拠点へ戻る');click('途中に戻る');
S.fieldGear.push('sword2','shield2');
openGear();assert.ok(!$('choices').children.some(b=>b.textContent.includes(byId('shield1').name)));
click(byId('sword2').name);assert.ok(locked);assert.equal(equipped('sword'),'sword2');
click(byId('shield2').name);assert.ok(locked);assert.equal(equipped('shield'),'shield2');
click('三日月の槍');assert.ok(locked);assert.equal(equipped('sword'),'spear1');
assert.equal(JSON.parse(localStorage.getItem(SAVE)).equipped.shield,'shield0');
click('閉じる');assert.equal(locked,false);
endGame(false);assert.equal(equipped('sword'),'spear1');assert.equal(equipped('shield'),'shield0');
assert.ok(G.owned.includes('spear1')&&!G.owned.includes('shield2'));
openHome();click('装備倉庫');
const storeItem=localStorage.setItem;localStorage.setItem=()=>{throw Error('blocked')};
click(byId('shield1').name);assert.ok(locked);assert.equal(G.equipped.shield,'shield0');
localStorage.setItem=storeItem;
click(byId('shield1').name);assert.ok(locked);assert.equal(G.equipped.shield,'shield1');
// Shop checks, field enhancement transactions, HP and hunger warnings.
G=defaultGear();newRun();S.ended=true;G.gold=100;
assert.equal(buyItem('escape'),true);assert.equal(G.gold,20);assert.equal(G.stock.escape,1);
assert.equal(buyItem('escape'),false);
assert.equal(buyItem('potion'),true);assert.equal(buyItem('herb'),false);assert.equal(G.gold,12);
assert.equal(buyItem('bread'),true);assert.equal(G.stock.bread,1);
openBuy();assert.ok($('choices').children.some(b=>b.textContent.includes('薬草 ／ 18G（所持金不足）')&&b.disabled));
const shopWriter=localStorage.setItem;localStorage.setItem=()=>{throw Error('blocked')};
G.gold=100;assert.equal(buyItem('feast'),false);assert.equal(G.gold,100);assert.ok(!G.stock.feast);
localStorage.setItem=shopWriter;
click('拠点へ戻る');newRun(0,true);S.map=arena();
assert.equal(S.bag.potion,2);assert.equal(S.bag.bread,2);assert.equal(G.stock.escape,1);
assert.equal(buyItem('bread'),false);assert.equal(sell('bag','bread'),undefined);assert.equal(S.bag.bread,1);
sell('bag','bread');assert.equal(S.bag.bread,1);
click('拠点へ戻る');click('途中に戻る');
G.scrolls.weapon=2;G.scrolls.shield=1;S.fieldGear=['sword1'];S.fieldEquip.sword='sword1';
const enhanceTurn=S.turn;
assert.match(strengthen('sword1',true),/強化しました/);assert.equal(S.turn,enhanceTurn+1);assert.equal(S.fieldEnhance.sword1,1);
assert.equal(G.scrolls.weapon,1);assert.ok(!Object.hasOwn(G.enhance,'sword1'));
assert.match(strengthen('sword1',false),/ここでは/);
assert.match(strengthen('shield0',true),/強化しました/);assert.equal(G.enhance.shield0,1);
assert.match(strengthen('shield0',true),/巻物がありません/);assert.equal(S.turn,enhanceTurn+2);
confirmReturn();click('帰還して保管する');assert.equal(G.enhance.sword1,1);
openForge(false);assert.ok($('choices').children.some(b=>b.textContent.includes('🌟 装備中')&&b.textContent.includes(labelGear(equipped('sword')))));assert.match($('modalbody').children[1].innerHTML,/費用：0G.*上限：＋10/);
click('拠点へ戻る');
newRun();S.map=arena();S.maxHp=20;S.hp=6;render();
assert.equal($('health-stat').className,'danger');assert.equal($('hp-alert-frame').className,'hidden');
assert.match($('health-alert').textContent,/危険/);
S.hp=3;render();assert.equal($('hp-alert-frame').className,'');assert.match($('health-alert').textContent,/瀕死/);
S.hp=7;render();assert.equal($('health-alert').textContent,'');assert.equal($('health-stat').className,'');assert.equal($('hp-alert-frame').className,'hidden');
G.owned.push('rareShield');G.enhance.rareShield=3;
openShop();
assert.ok($('choices').children.some(b=>b.textContent.includes('🌟 装備中')&&b.textContent.includes(labelGear(equipped('sword')))));
assert.ok($('choices').children.some(b=>/星守りの盾.*＋3.*基本：攻撃 0.*防御 5.*15%で被害を防ぐ/.test(b.textContent)));
click('星守りの盾');assert.match($('modalbody').children[1].innerHTML,/基本：攻撃 0.*防御 5.*15%で被害を防ぐ/);
locked=false;
S.food=31;waitTurn();assert.match($('status').textContent,/お腹が空いてきた/);
assert.equal($('food-stat').className,'caution');assert.match($('food-alert').textContent,/空腹/);
waitTurn();assert.doesNotMatch($('status').textContent,/お腹が空いてきた/);
S.food=16;waitTurn();assert.match($('status').textContent,/お腹がペコペコだ/);
assert.equal($('food-stat').className,'danger');assert.match($('food-alert').textContent,/空腹/);waitTurn();assert.doesNotMatch($('status').textContent,/お腹がペコペコだ/);
S.food=1;S.hp=15;waitTurn();assert.match($('status').textContent,/満腹度が0/);waitTurn();assert.doesNotMatch($('status').textContent,/満腹度が0/);
useItem('bread');assert.equal($('food-stat').className,'');S.food=31;waitTurn();assert.match($('status').textContent,/お腹が空いてきた/);
newRun(ENDLESS);S.floor=10000;
S.map=generate(S.floor,ENDLESS);
const respawnMap=S.map,spawnPlayerRoom=respawnMap.roomAt[key(respawnMap.player.x,respawnMap.player.y)];
respawnMap.enemies=[];
const oldSeen=new Set(respawnMap.seen);
for(let i=0;i<28;i++)spawnWanderingEnemy(()=>0);
assert.equal(respawnMap.enemies.length,0);
for(const [room,area] of respawnMap.rooms.entries()){
 if(room===spawnPlayerRoom)continue;
 respawnMap.visitedRooms.add(room);
 for(const position of area.tiles)respawnMap.seen.add(position);
}
for(let i=0;i<27;i++)spawnWanderingEnemy(()=>0);
assert.equal(respawnMap.enemies.length,0);
spawnWanderingEnemy(()=>.99);
assert.equal(respawnMap.enemies.length,0);
let reinforcements=0;
for(let i=0;i<2048;i++){
 const count=respawnMap.enemies.length;
 spawnWanderingEnemy(()=>0);
 assert.ok(respawnMap.enemies.length<=respawnMap.enemyCap);
 if(respawnMap.enemies.length===count)continue;
 assert.equal(i%28,27);assert.equal(respawnMap.enemies.length,count+1);
 const fresh=respawnMap.enemies.at(-1),position=key(fresh.x,fresh.y),room=respawnMap.roomAt[position];
 assert.ok(respawnMap.visitedRooms.has(room)&&room!==spawnPlayerRoom);
 assert.ok(!respawnMap.contents[position]&&!isVisible(fresh.x,fresh.y));
 assert.ok(near(fresh.x,fresh.y).every(v=>respawnMap.roomAt[key(v.x,v.y)]===room));
 assert.equal(fresh.hp,createEnemy(fresh.kind,fresh.x,fresh.y,S.floor,ENDLESS).hp);
 reinforcements++;
}
assert.equal(reinforcements,3);assert.equal(respawnMap.reinforcementsLeft,0);
respawnMap.enemies=[];
for(let i=0;i<280;i++)spawnWanderingEnemy(()=>0);
assert.equal(respawnMap.enemies.length,0);
assert.ok([...oldSeen].every(position=>respawnMap.seen.has(position)));
respawnMap.enemyCap=respawnMap.enemies.length;
const cappedCount=respawnMap.enemies.length;
for(let i=0;i<128;i++)spawnWanderingEnemy(()=>0);
assert.equal(respawnMap.enemies.length,cappedCount);
newRun(ENDLESS);S.floor=20;
S.map={...arena(),roomAt:Array(N*N).fill(-1),visitedRooms:new Set(),walkedCorridors:new Set(),
 turnsOnFloor:27,reinforcementsLeft:3,enemyCap:2,exit:key(9,9)};
const corridor=key(8,8);
spawnWanderingEnemy(()=>0);assert.equal(S.map.enemies.length,0);
S.map.walkedCorridors.add(corridor);S.map.turnsOnFloor=27;S.map.contents[corridor]='exit';
spawnWanderingEnemy(()=>0);assert.equal(S.map.enemies.length,0);
delete S.map.contents[corridor];S.map.turnsOnFloor=27;
spawnWanderingEnemy(()=>0);
assert.equal(S.map.enemies.length,1);assert.equal(key(S.map.enemies[0].x,S.map.enemies[0].y),corridor);
assert.equal(S.map.enemies[0].xp,4);assert.ok(!isVisible(8,8));
S.map.walkedCorridors.add(key(8,9));S.map.turnsOnFloor=27;
spawnWanderingEnemy(()=>0);assert.equal(S.map.enemies.length,1);
G=defaultGear();newRun();S.map=arena();S.maxHp=120;S.hp=120;
const powers=[createEnemy('slime',1,1,1,0).damage,createEnemy('bat',1,1,8,1).damage,createEnemy('golem',1,1,80,ENDLESS).damage];
const damages=[];
for(const [id,upgradeLevel] of [['shield0',0],['shield4',0],['shield4',10]]){
 S.departure.shield=id;G.enhance[id]=upgradeLevel;
 damages.push(powers.map(power=>incomingDamage(power)));
}
assert.equal(damages[0][0],2);assert.ok(damages[2][1]>=2);
assert.ok(damages[2][2]<damages[1][2]&&damages[1][2]<damages[0][2]);
assert.ok(damages[2][2]>damages[2][1]&&damages[2][1]>damages[2][0]);
S.maxHp=12;S.departure.shield='shield0';
assert.equal(incomingDamage(10000),7);assert.equal(incomingDamage(10000,3),9);
S.hp=S.maxHp=12;S.departure.shield='shield0';
S.map.enemies=near(1,1).map(({x,y})=>createEnemy('bat',x,y,10000,ENDLESS));
const crowd=enemyTurns();
assert.equal(crowd.damage,10);assert.equal(S.hp,2);
S.map.enemies=[];
S.maxHp=120;S.departure.shield='shield4';S.hp=120;
const robot=createEnemy('golem',2,1,8,1);S.map.enemies=[robot];
const robotHp=S.hp;waitTurn();assert.equal(robot.windup,true);assert.equal(S.hp,robotHp);
waitTurn();assert.ok(robotHp-S.hp>1);assert.equal(robot.windup,false);
console.log('Damage [early, middle, endless 80F] by DEF 0/4/14: '+JSON.stringify(damages));
G=defaultGear();newRun();S.map=arena();S.ended=true;
G.trade.coin=6;G.gold=70;
assert.equal(buyItem('talisman'),false);
localStorage.setItem=()=>{throw Error('blocked')};
assert.equal(exchangeCoin('talisman'),false);assert.equal(G.trade.coin,6);
localStorage.setItem=originalSet;
for(const id of ['talisman','polish','starMap'])assert.equal(exchangeCoin(id),true);
assert.equal(G.trade.coin,0);assert.deepEqual(G.stock,{talisman:1,polish:1,starMap:1});assert.equal(G.gold,70);
assert.equal(exchangeCoin('polish'),false);
assert.equal(paidEnhance('shield0','gold',false),'素材・所持金・利用回数を確認してください。');
newRun(0,true);S.map=arena();S.hp=1;S.bag.talisman=2;
const lethal=createEnemy('slime',2,1,1,0);
S.map.enemies=[lethal];S.turn=2;tick('テスト');
assert.equal(S.hp,1);assert.equal(S.bag.talisman,1);assert.match($('status').textContent,/致命傷を防いだ/);
S.map.enemies=[];S.hp=10;S.map.exit=key(9,9);S.map.contents[key(8,8)]='gear';S.map.roomAt[key(8,8)]=1;
const oldTurns=S.turn;
useItem('starMap');assert.equal(S.turn,oldTurns+1);assert.equal(S.map.seen.size,N*N);
assert.ok($('modalbody').children.at(-1).children[key(8,8)].className==='chest');
assert.ok(!isVisible(8,8));locked=false;
assert.equal(S.bag.starMap,undefined);
const polishTurn=S.turn;paidEnhance('shield0','polish',true);
assert.equal(G.enhance.shield0,1);assert.equal(S.turn,polishTurn+1);assert.equal(S.bag.polish,undefined);
S.floor=1;S.turn=30;confirmReturn();click('帰還して保管する');assert.equal(!!G.forgeReady,false);
newRun();S.map=arena();S.floor=2;S.turn=19;
confirmReturn();click('帰還して保管する');assert.equal(!!G.forgeReady,false);
newRun();S.map=arena();S.floor=2;S.turn=20;
confirmReturn();click('帰還して保管する');assert.equal(G.forgeReady,true);
const fee=goldForgePrice(1),beforeGold=G.gold;
localStorage.setItem=()=>{throw Error('blocked')};
assert.match(paidEnhance('shield0','gold',false),/保存に失敗/);
assert.equal(G.gold,beforeGold);assert.equal(G.enhance.shield0,1);assert.equal(G.forgeReady,true);
localStorage.setItem=originalSet;
paidEnhance('shield0','gold',false);assert.equal(G.enhance.shield0,2);assert.equal(G.gold,beforeGold-fee);
assert.equal(G.forgeReady,false);
assert.match(paidEnhance('shield0','gold',false),/利用回数/);
assert.ok(goldForgePrice(9)>goldForgePrice(5));assert.equal(upgrade('shield0'),2);
G=defaultGear();G.owned.push('sword2','rareCharm','spear0','shield2');
Object.assign(G.enhance,{sword0:10,shield0:5,sword2:7,spear0:6,shield2:4});
newRun();S.map=arena();
S.fieldGear.push('sword3','rareShield');S.fieldEquip.sword='sword3';
S.fieldEnhance={sword3:2,rareShield:4};
localStorage.setItem=()=>{throw Error('blocked')};
endGame(false);
assert.equal(S.ended,false);assert.equal(G.enhance.sword0,10);assert.equal(S.fieldGear.length,2);
localStorage.setItem=originalSet;click('保存を再試行');
assert.equal(S.ended,true);assert.equal(G.enhance.sword0,0);assert.equal(G.enhance.shield0,0);
assert.equal(G.enhance.spear0,6);assert.equal(G.enhance.shield2,4);assert.equal(G.enhance.sword2,7);
assert(!G.owned.includes('sword3')&&!G.owned.includes('rareShield')&&G.owned.includes('rareCharm'));
assert.match($('modalbody').children[1].innerHTML,/失った未保管の装備：.*＋2.*星守りの盾 ＋4/);
assert.match($('modalbody').children[1].innerHTML,/＋10 → ＋0/);
assert.equal(new Set(G.owned).size,G.owned.length);
const savedLoss=JSON.parse(localStorage.getItem(SAVE));
assert.equal(savedLoss.enhance.sword0,0);assert.equal(savedLoss.enhance.shield0,0);
G.enhance.sword0=2;G.enhance.shield0=3;
newRun();S.map=arena();confirmReturn();click('帰還して保管する');
assert.equal(G.enhance.sword0,2);assert.equal(G.enhance.shield0,3);
G.owned=G.owned.filter(id=>id!=='spear0');
delete G.enhance.spear0;
newRun();S.map=arena();S.fieldGear.push('spear0');S.fieldEnhance.spear0=4;
endGame(false);assert.equal(G.owned.filter(id=>id==='spear0').length,1);assert.equal(G.enhance.spear0,0);
newRun();S.map=arena();endGame(false);assert.equal(G.owned.filter(id=>id==='spear0').length,1);
G=defaultGear();
const merchantSizes=new Set(),curiosSeen=new Set();
for(let i=0;i<150;i++){
 const floor=generate(2,0);
 assert.ok(Object.values(floor.contents).includes('merchant'));
 assert.ok(floor.coinStock.length>=1&&floor.coinStock.length<=2);
 assert.equal(new Set(floor.coinStock).size,floor.coinStock.length);
 assert.ok(!SUPPLIES[floor.stock].special);
 merchantSizes.add(floor.coinStock.length);
 floor.coinStock.forEach(id=>curiosSeen.add(id));
 assert.ok(Object.values(floor.contents).every(id=>!Object.hasOwn(DUNGEON_COIN_PRICES,id)));
}
assert.equal(merchantSizes.size,2);assert.equal(curiosSeen.size,4);
newRun();S.map=arena();
const merchantPos=key(2,1),merchantMap=S.map;
merchantMap.contents[merchantPos]='merchant';merchantMap.coinStock=['starFeather','timeGlass'];
G.trade.coin=1;G.gold=50;
tradeAt('merchant',merchantPos);
assert.match($('modalbody').children[1].innerHTML,/小判 1枚/);
assert.ok($('choices').children.some(b=>b.disabled&&b.textContent.includes('小判が足りない')));
const tradeTurn=S.turn;
buyFromMerchant(merchantMap,merchantPos,'timeGlass');
assert.equal(S.turn,tradeTurn);assert.equal(G.trade.coin,1);
G.trade.coin=6;S.capacity=usedSlots();
buyFromMerchant(merchantMap,merchantPos,'timeGlass');assert.equal(G.trade.coin,6);assert.equal(S.turn,tradeTurn);
S.capacity=30;
localStorage.setItem=()=>{throw Error('blocked')};
buyFromMerchant(merchantMap,merchantPos,'timeGlass');assert.equal(G.trade.coin,6);assert.ok(!S.bag.timeGlass);
localStorage.setItem=originalSet;
click('閉じる');tradeAt('merchant',merchantPos);click('時止めの砂時計');
assert.equal(G.trade.coin,3);assert.equal(G.gold,50);assert.equal(S.bag.timeGlass,1);
buyFromMerchant(merchantMap,merchantPos,'timeGlass');assert.equal(G.trade.coin,3);
buyFromMerchant(merchantMap,merchantPos,'herb');assert.equal(G.gold,32);assert.equal(G.trade.coin,3);assert.equal(S.bag.herb,1);
confirmReturn();click('帰還して保管する');loadGear();assert.equal(G.stock.timeGlass,1);
newRun(0,true);assert.equal(S.bag.timeGlass,1);

S.map=arena();S.map.exit=key(8,8);S.map.contents[S.map.exit]='exit';S.bag.starFeather=2;
const stairNeighbors=near(8,8);
S.map.enemies=stairNeighbors.map(({x,y})=>createEnemy('slime',x,y,1,0));
const featherTurn=S.turn;
useItem('starFeather');assert.equal(S.bag.starFeather,2);assert.equal(S.turn,featherTurn);
S.map.enemies=[];S.map.contents[key(8,7)]='cat';
useItem('starFeather');assert.equal(S.bag.starFeather,1);assert.equal(S.turn,featherTurn+1);
const landing=key(S.map.player.x,S.map.player.y);
assert.ok(nearbyFloor(S.map.exit,3).has(landing)&&landing!==S.map.exit&&!S.map.contents[landing]);

newRun();S.map=arena();S.bag.moonIncense=2;
const chaser=createEnemy('bat',5,1,1,0);
S.map.enemies=[chaser];
useItem('moonIncense');assert.equal(S.incense,5);assert.equal(chaser.x,5);
const incenseTurn=S.turn;useItem('moonIncense');assert.equal(S.turn,incenseTurn);assert.equal(S.bag.moonIncense,1);
for(let i=0;i<5;i++)tick('待機');
assert.equal(chaser.x,5);assert.equal(S.incense,0);
tick('待機');assert.equal(chaser.x,4);

newRun();S.map=arena();S.bag.timeGlass=2;
const frozen=createEnemy('golem',2,1,1,0), behindWall=createEnemy('slime',3,1,1,0);
S.map.enemies=[frozen,behindWall];S.map.grid[key(2,1)]=1;
useItem('timeGlass');assert.equal(S.bag.timeGlass,2);assert.ok(!behindWall.stasis);
S.map.grid[key(2,1)]=0;S.map.enemies=[frozen];frozen.windup=true;
useItem('timeGlass');assert.equal(frozen.stasis,2);assert.equal(frozen.windup,false);
const frozenTurn=S.turn;useItem('timeGlass');assert.equal(S.turn,frozenTurn);
tick('待機');tick('待機');assert.equal(frozen.stasis,0);assert.equal(frozen.windup,false);
tick('待機');assert.equal(frozen.windup,true);

G=defaultGear();G.enhance.sword0=8;G.enhance.shield0=4;
G.owned.push('shield2');G.enhance.shield2=6;
newRun();S.map=arena();S.bag.starBottle=2;S.bag.herb=2;
S.fieldGear=['sword3','rareShield'];S.fieldEnhance={sword3:3,rareShield:2};
useItem('starBottle');assert.ok(!$('choices').children.some(b=>b.textContent.includes(byId('sword0').name)));
click(byId('sword3').name);click('この品を保護');assert.equal(S.bag.starBottle,1);
protectWithBottle('supply','herb');assert.equal(S.bottleProtection.id,'sword3');
localStorage.setItem=()=>{throw Error('blocked')};
endGame(false);assert.equal(S.ended,false);assert.ok(!G.owned.includes('sword3'));
localStorage.setItem=originalSet;click('保存を再試行');loadGear();
assert.equal(G.owned.filter(id=>id==='sword3').length,1);assert.equal(G.enhance.sword3,3);
assert.equal(G.enhance.sword0,0);assert.equal(G.enhance.shield0,0);assert.equal(G.enhance.shield2,6);
assert.ok(!G.owned.includes('rareShield')&&!G.stock.herb);
assert.match($('modalbody').children[1].innerHTML,/星の保存瓶で倉庫へ持ち帰った/);
newRun();S.map=arena();S.bag={starBottle:1,herb:3,bread:2};
protectWithBottle('supply','herb');endGame(false);loadGear();assert.equal(G.stock.herb,1);assert.ok(!G.stock.bread);
newRun();S.map=arena();S.bag={starBottle:1,herb:1};
protectWithBottle('supply','herb');spendItem('herb');addItem('herb');
endGame(false);loadGear();assert.equal(G.stock.herb,1);
console.log('PASS: dungeon merchant stock, both currencies, safe relocation, stealth, stasis and one-item death recovery');

function simulate(seed,dungeon,careful){
 let randomState=seed;
 Math.random=()=>((randomState=(Math.imul(randomState,1664525)+1013904223)>>>0)/4294967296);
 G=defaultGear();
 if(dungeon>0){
  G.owned.push('spear1','shield1');G.equipped.sword='spear1';G.equipped.shield='shield1';
 }
 newRun(dungeon);
 let dealt=0,heals=0,scrolls=0,visitedFloors=1;
 for(let action=0;action<540&&!S.ended;action++){
  const points=S.hp,p=S.map.player;
  const nearby=S.map.enemies.filter(enemy=>distance(enemy,p)<=2);
  const charged=nearby.find(enemy=>enemy.kind==='golem'&&enemy.windup&&distance(enemy,p)===1);
  const heal=Object.keys(S.bag).find(id=>SUPPLIES[id].heal);
  const scroll=Object.keys(S.bag).find(id=>SUPPLIES[id].effect);
  const reachable=nearby.find(enemy=>canStrike(enemy));
  const aligned=nearby.find(enemy=>enemy.x===p.x||enemy.y===p.y);
  const retreat=charged&&near(p.x,p.y).find(cell=>clearLine(cell.x,cell.y)&&!enemyAt(cell.x,cell.y)&&distance(cell,charged)>1&&!S.map.contents[key(cell.x,cell.y)]);
  if(careful&&retreat){step(retreat.x-p.x,retreat.y-p.y,false)}
  else if(heal&&S.hp<=(careful?Math.max(4,S.maxHp-7):3)){
   useItem(heal);heals++;
  }else if(S.food<48&&S.bag.bread)useItem('bread');
  else if(S.food<30&&S.bag.feast)useItem('feast');
  else if(careful&&scroll&&aligned&&(nearby.length>1||aligned.hp>attack()*2||aligned.trait)){
   S.facing=[Math.sign(aligned.x-p.x),Math.sign(aligned.y-p.y)];
   if(traceItem(...S.facing,2).enemy){useItem(scroll);scrolls++}else if(reachable)strike(reachable);else waitTurn();
  }else if(reachable)attackAt(reachable.x,reachable.y);
  else{
   if(careful){
    for(const slot of ['sword','shield','charm']){
     const stat=slot==='shield'?'def':'atk';
     const better=S.fieldGear.find(id=>byId(id).slot===slot&&byId(id)[stat]>byId(equipped(slot))[stat]);
     if(better)S.fieldEquip[slot]=better;
    }
   }
   const supplies=Object.entries(S.map.contents).filter(([,id])=>['potion','herb','bread','feast','gear'].includes(id)||SUPPLIES[id]?.effect);
   const candidates=(careful?supplies:[]).sort(([ak],[bk])=>{
    const [ax,ay]=xy(Number(ak)),[bx,by]=xy(Number(bk));return distance(p,{x:ax,y:ay})-distance(p,{x:bx,y:by});
   }).map(([k])=>Number(k));
   const boss=S.map.enemies.find(enemy=>enemy.boss);
   candidates.push(boss?key(boss.x,boss.y):S.map.exit);
   let next;
   for(const position of candidates){
    const [x,y]=xy(position);
    if(x===p.x&&y===p.y)continue;
    next=firstStep(p,{x,y},v=>{
     const k=key(v.x,v.y);
     return clearLine(v.x,v.y)&&!TALKERS.has(S.map.contents[k])&&(k===position||k!==S.map.exit);
    });
    if(next)break;
   }
   if(next)step(next.x-p.x,next.y-p.y,false);else waitTurn();
  }
  dealt+=Math.max(0,points-S.hp);
  if(locked&&!S.ended){
   const stairs=$('choices').children.find(b=>b.textContent==='次の階へ進む'||b.textContent==='拠点へ帰る');
   if(stairs){
    stairs.onclick();visitedFloors=Math.max(visitedFloors,S.floor);

   }else click('まだ移動しない');
  }
 }
 return {visitedFloors,clear:G.cleared.includes(dungeon),level:S.level,dealt,heals,scrolls};
}
const forest=Array.from({length:12},(_,i)=>simulate(i+11,0,true));
const cave=Array.from({length:8},(_,i)=>simulate(i+31,1,true));
const forestSimple=Array.from({length:12},(_,i)=>simulate(i+11,0,false));
const report=(name,runs)=>{
 const victories=runs.filter(run=>run.clear).length;
 const damage=runs.map(run=>run.dealt);
 const healedRuns=runs.filter(run=>run.heals).length,scrollRuns=runs.filter(run=>run.scrolls).length;
 const deepest=Math.max(...runs.map(run=>run.visitedFloors));
 console.log(name+': '+victories+'/'+runs.length+' clears; deepest floor '+deepest+
  '; net turn damage '+Math.min(...damage)+'–'+Math.max(...damage)+
  '; healing in '+healedRuns+' runs, scrolls in '+scrollRuns);
};
report('Forest with supplies',forest);report('Forest direct route',forestSimple);report('Cave with supplies',cave);
assert.ok(forest.filter(run=>run.visitedFloors>=3).length>=9);
assert.ok(forest.filter(run=>run.clear).length>=5);
assert.ok(forest.some(run=>run.dealt>5&&run.heals>0));
assert.ok(forest.filter(run=>run.clear).length>forestSimple.filter(run=>run.clear).length);
assert.ok(cave.some(run=>run.visitedFloors>=5&&run.scrolls>0));
const migrated={...defaultGear(),scrolls:{weapon:6,shield:1},unlocked:2};delete migrated.trade;
localStorage.setItem('mint-labyrinth-v6-gear',JSON.stringify(migrated));G=defaultGear();
`;
vm.runInNewContext(script.replace('})();',tests+'})();'),env);
const old=stored.get('mint-labyrinth-v6-gear');stored.delete('mint-labyrinth-v7-gear');
vm.runInNewContext(script.replace('})();',`assert.equal(G.scrolls.weapon,6);assert.equal(G.unlocked,2);assert.equal(G.trade.coin,0);assert.equal(G.gold,0);assert.equal(Object.keys(G.stock).length,0);})();`),env);
assert.equal(stored.get('mint-labyrinth-v6-gear'),old);
console.log('PASS: 2,250 generated floors and passable NPC/chest placement, bosses/monster houses, loot and enemies, variable room layouts, fixed loot, camera and HUD, known map and stair confirmation, tap movement, waiting, regeneration, experience, resource warnings, shop and controls, items/throwing, dialogue, independent event rates, cross-floor trades, directed scrolls and throws, forge, unlock, field equipment loss, warehouse return, persistent equipment menus and field loadout restrictions, sales, disposal, endless escape, boss clear and v6 migration');
