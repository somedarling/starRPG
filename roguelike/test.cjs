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
let houses=0,roomsSampled=0,lootRoomsSampled=0;const roomCounts=new Set(),lootDistribution=new Map();
for(let iteration=0;iteration<450;iteration++){
 for(let d=0;d<DUNGEONS.length;d++){
  const f=iteration%DUNGEONS[d].floors+1,m=generate(f,d);
  assert.ok(m.rooms.length>=5&&m.rooms.length<=7);
  roomCounts.add(m.rooms.length);
  assert.equal(m.roomLinks.length,m.rooms.length-1);
  assert.ok(m.exitDepth>=3);
  const start=key(m.player.x,m.player.y),visited=new Set([start]),queue=[start];
  for(let i=0;i<queue.length;i++){
   for(const v of near(...xy(queue[i]))){
    const k=key(v.x,v.y);if(!m.grid[k]&&!visited.has(k)){visited.add(k);queue.push(k)}
   }
  }
  assert.equal(visited.size,m.grid.filter(v=>!v).length);
  assert.ok(visited.has(m.exit));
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
   const expected={1:'cat',2:'merchant',3:'researcher',0:'vault'}[f%4];
   assert.ok(Object.values(m.contents).includes(expected),expected+' is available');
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
   assert.equal(m.enemies.filter(e=>!e.boss).length,m.rooms.length-1+Math.floor((f-1)/4)+d);
   const items=Object.values(m.contents);
   assert.ok(items.includes('bread')||items.includes('feast'));
   assert.ok(items.includes('potion')||items.includes('herb'));
   assert.ok(items.filter(id=>SUPPLIES[id]||['star','gear','scroll','pack'].includes(id)).length<=10);
  }
  if(m.houseRoom>=0){
   houses++;
   const inRoom=(x,y)=>m.roomAt[key(x,y)]===m.houseRoom;
   const count=m.enemies.filter(e=>inRoom(e.x,e.y)).length;
   assert.ok(count>=5&&count<=8);
   assert.ok(Object.entries(m.contents).filter(([k,v])=>inRoom(...xy(Number(k)))&&['gear','scroll','herb','goodHerb','meteor'].includes(v)).length>=3);
  }
 }
}
assert.ok(houses>0);assert.equal(roomCounts.size,3);
for(const observed of lootDistribution.values())assert.ok(observed.size>=2);
const share=lootRoomsSampled/roomsSampled;
assert.ok(share>=.25&&share<=.35);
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
step(1,0);click('次の階へ進む');assert.equal(S.floor,2);click('星パン1個');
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
G.owned.push('spear0');G.equipped.sword='spear0';
const visibleEnemy=createEnemy('slime',3,1,1,0);S.map.enemies=[visibleEnemy];
tapAt(2,1);assert.equal(S.map.player.x,2);assert.equal(visibleEnemy.hp,visibleEnemy.maxHp);
tapAt(3,1);assert.equal(S.map.enemies.length,0);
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
S.map.contents[key(2,1)]='merchant';step(1,0);click('交換する');assert.equal(G.trade.coin,0);assert.equal(S.bag.herb,1);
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
G.trade.coin=2;G.owned.push('spear1');G.equipped.sword='spear1';G.enhance.spear1=9;G.scrolls.weapon=2;
openHome();click('工房');click('三日月の槍');assert.equal(G.enhance.spear1,10);click('三日月の槍');assert.equal(G.scrolls.weapon,1);
click('拠点へ戻る');click('途中に戻る');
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
S.turn=11;S.hp=1;S.map.enemies=[createEnemy('golem',3,1,1,0)];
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
const slime=createEnemy('slime',2,1,1,0);S.map.enemies=[slime];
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
const migrated={...defaultGear(),scrolls:{weapon:6,shield:1},unlocked:2};delete migrated.trade;
localStorage.setItem('mint-labyrinth-v6-gear',JSON.stringify(migrated));G=defaultGear();
`;
vm.runInNewContext(script.replace('})();',tests+'})();'),env);
const old=stored.get('mint-labyrinth-v6-gear');stored.delete('mint-labyrinth-v7-gear');
vm.runInNewContext(script.replace('})();',`assert.equal(G.scrolls.weapon,6);assert.equal(G.unlocked,2);assert.equal(G.trade.coin,0);})();`),env);
assert.equal(stored.get('mint-labyrinth-v6-gear'),old);
console.log('PASS: 1,800 generated floors and passable NPC/chest placement, bosses/monster houses, loot and enemies, variable room layouts, fixed loot, camera and HUD, known map and stair confirmation, tap movement, waiting, regeneration and controls, items/throwing, dialogue, guarded trades, directed scrolls and throws, forge, unlock, field equipment loss, warehouse return and retry, boss clear and v6 migration');
