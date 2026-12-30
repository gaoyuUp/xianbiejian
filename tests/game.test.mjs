import test from 'node:test'
import assert from 'node:assert/strict'
import {Game} from '../src/game.ts'
import {levelBook,position,plan} from '../src/levels.ts'

function start(n=1){
  const g=new Game()
  g.level=g.book(n)
  g.press(0,130)
  g.tick(300)
  return g
}
function cut(g,delay=230){
  const r=g.round,t=r.ignite+delay
  g.selected=Math.round(position(r.moves,r.target,t).slot)
  return g.release(g.down+300+t)
}
test('短按、取消、重复抬手和首次保护',()=>{
  const g=new Game()
  g.press(0,0)
  assert.equal(g.release(299),'short')
  assert.equal(g.round,null)
  g.press(301,0);g.tick(601);g.cancel()
  g.release(720)
  assert.equal(g.result,null)
  g.press(800,0)
  assert.equal(g.release(1100),'early')
  assert.equal(g.release(1120),undefined)
  assert.equal(g.lives,3)
  g.tick(1749);assert.equal(g.press(1749,0),false)
  g.tick(1750);assert.equal(g.press(1750,0),true)
})
test('点火边界、假火和超时只结算一次',()=>{
  for(const [offset,expected] of [[-1,'early'],[0,'cut'],[719,'cut'],[720,'late']]){
    const g=start(2)
    assert.equal(cut(g,offset),expected)
  }
  const g=start(2)
  const fake=g.round.actions.find(a=>a.type==='tease')
  assert.ok(fake)
  assert.equal(g.release(300+fake.at),'early')
  const h=start()
  h.records.taught=true
  const now=300+h.round.ignite+h.round.burn
  h.tick(now);h.tick(now+1);h.release(now+2)
  assert.equal(h.result,'held')
  assert.equal(h.lives,2)
})
test('通关奖励、连剪和教学记录',()=>{
  const g=start()
  cut(g)
  assert.equal(g.score,150);assert.equal(g.lives,3)
  g.tick(g.ended+1350)
  assert.equal(g.level.n,2)
  g.press(9000,0);g.release(9450)
  assert.equal(g.lives,2);assert.equal(g.combo,0)
  assert.equal(g.score,150);assert.equal(g.assist,0)
  g.tick(10100);g.press(11000,0);g.release(11400)
  assert.equal(g.assist,1)
  g.tick(12050);g.press(13000,0);g.tick(13300)
  assert.equal(g.round.burn,840)
  cut(g)
  assert.equal(g.assist,0)
})
test('双目标必须选线，反向切换，错剪绑定错误目标',()=>{
  const g=start(3)
  assert.equal(g.release(300+g.round.ignite),'none')
  const h=start(3)
  h.slide(117,390,400);assert.equal(h.selected,-1)
  h.slide(116,390,420);assert.equal(h.selected,0)
  h.slide(138,390,440);assert.equal(h.selected,1)
  h.selected=1-h.round.target
  assert.equal(h.release(400+h.round.ignite),'wrong')
  assert.equal(h.cutId,h.selected)
})
test('三目标停顿回中，交换时以松手时间判定',()=>{
  const g=start(6)
  g.slide(90,390,400);g.slide(105,390,450)
  g.tick(599);assert.equal(g.selected,0)
  g.tick(600);assert.equal(g.selected,1)
  g.slide(135,390,630);assert.equal(g.selected,2)
  for(const [delay,slot] of [[199,0],[201,1]]){
    const h=start(6)
    h.round.target=0
    h.round.moves=[{at:h.round.ignite+100,duration:200,left:0}]
    h.selected=slot
    assert.equal(h.release(300+h.round.ignite+delay),'cut')
  }
})
test('Boss 进度保留并进入无限关，连剪单次基础分封顶 200',()=>{
  const g=start(10)
  g.combo=12
  cut(g,150)
  assert.equal(g.score,200)
  g.tick(g.ended+g.cutDuration)
  g.press(9000,0);g.tick(9910);g.release(10000)
  assert.equal(g.wins,1);assert.equal(g.lives,2)
  for(let i=0;i<2;i++){
    const time=g.ended+g.cutDuration+150
    g.tick(time);g.press(time,0);g.tick(time+910);cut(g,150)
  }
  assert.equal(g.score,910)
  g.tick(g.ended+g.cutDuration);assert.equal(g.level.n,11)
})
test('前十关配置、无限关洗牌缓存及难度下限',()=>{
  const level=levelBook()
  assert.deepEqual(Array.from({length:10},(_,i)=>level(i+1).ms),[1200,900,1400,1200,1800,1420,1250,1110,1380,1300])
  assert.equal(plan(level(1),0,true,1).burn,960)
  assert.equal(plan(level(5),0,true,1).burn,1440)
  for(let n=11;n<=151;n+=5){
    const group=Array.from({length:5},(_,i)=>level(n+i))
    assert.equal(new Set(group.map(l=>l.kind)).size,5)
    assert.equal(group[4].kind,'boss')
    for(const l of group){
      assert.equal(l.need,2)
      assert.equal(l.kind,level(l.n).kind)
      assert.ok(plan(l,0,false,1).burn>=410)
      if(n>100)assert.equal(l.ms,({rush:410,trio:820,twins:420,crowd:850,boss:880})[l.kind])
    }
  }
})
test('同关按成功次数提速，过关后重新从第一剪开始',()=>{
  const timings=[[960],[720],[1120],[960],[1440,1320],[1140,1050],[1000,920],[890,820],[1030,940],[970,890,820]]
  const g=start()
  for(const [index,rounds] of timings.entries()){
    assert.equal(g.level.n,index+1)
    for(const ms of rounds){
      assert.equal(g.round.burn,ms)
      assert.equal(cut(g,ms-1),'cut')
      const next=g.ended+g.cutDuration+100
      g.tick(next)
      g.press(next,130)
      g.tick(next+920)
    }
  }
})

test('失误不叠加提速，重试保留本关进度并获得时间补偿',()=>{
  const g=start(10)
  cut(g)
  const next=g.ended+1500
  g.press(next,130)
  g.tick(next+920)
  assert.equal(g.round.burn,890)
  assert.equal(cut(g,890),'late')
  const retry=g.ended+4000
  g.press(retry,130)
  g.tick(retry+300)
  assert.equal(g.wins,1)
  assert.equal(g.round.burn,1030)
})

test('无限关的最后一剪保留选线时间，追剪换位结束后仍有时间回中',()=>{
  const book=levelBook(()=>.4)
  for(let n=11;n<=160;n++){
    const l=book(n)
    const first=plan(l,0,true,42)
    for(let seed=1;seed<=20;seed++){
      const last=plan(l,0,false,seed*76543,l.need-1)
      assert.ok(last.burn<first.burn)
      assert.ok(last.burn>=(l.count===3?760:500))
      for(const m of last.moves)assert.ok(last.ignite+last.burn-m.at-m.duration>=220)
    }
  }
})

test('多轮随机计划只有一个真点火，目标和换位一致',()=>{
  const level=levelBook()
  for(let n=1;n<=30;n++)for(let seed=0;seed<100;seed++){
    const l=level(n),r=plan(l,0,true,seed*76543)
    const events=r.actions.filter(a=>a.type==='ignite')
    assert.equal(events.length,1)
    assert.equal(events[0].slot,position(r.moves,r.target,r.ignite).slot)
    if(n===4)assert.equal(r.guests.length,1)
    for(const t of [r.ignite,r.ignite+r.burn]){
      assert.equal(new Set(Array.from({length:l.count},(_,i)=>position(r.moves,i,t).slot)).size,l.count)
    }
  }
})
test('抢剪后继续燃烧，短点不打断爆炸，长按才重置',()=>{
  const g=start()
  const r=g.round
  g.release(670)
  const explosion=g.ended+g.blastDelay
  assert.ok(g.blastDelay>r.burn)
  g.tick(1400)
  assert.equal(g.result,'early')
  assert.equal(g.press(1400,50),true)
  g.release(1550)
  assert.equal(g.round,r)
  g.tick(explosion+1300)
  assert.equal(g.result,'early')
  assert.equal(g.press(explosion+1500,99),true)
  g.tick(explosion+1800)
  assert.notEqual(g.round,r)
  assert.equal(g.result,null)
  assert.equal(g.origin,99)
})
test('错剪不截断真引线，最后一心爆炸结束再结算',()=>{
  const g=start(3)
  g.lives=1;g.records.taught=true
  g.selected=1-g.round.target
  g.release(300+g.round.ignite+150)
  assert.equal(g.blastDelay,g.round.burn-150)
  g.tick(g.ended+700)
  assert.equal(g.over,false)
  assert.equal(g.press(g.ended+750,30),false)
  g.tick(g.ended+g.blastDelay+1300)
  assert.equal(g.over,true)
})
test('超时后松手显示真实慢了多少毫秒，扣心一次',()=>{
  const g=start(2)
  g.records.taught=true
  const deadline=300+g.round.ignite+g.round.burn
  g.tick(deadline+20)
  g.release(deadline+124)
  assert.equal(g.lateMs,124)
  assert.equal(g.lives,2)
})

test('剪刀反向滑动连续，30、60、120 帧下抵达同一位置',async()=>{
  const {ScissorMotion}=await import('../src/actors.ts')
  const positions=[30,60,120].map(fps=>{
    const aim=new ScissorMotion()
    for(let i=0;i<fps/10;i++)aim.update(-1,1/fps)
    const before=aim.x
    assert.ok(before<-.78&&before>-.82)
    assert.equal(aim.update(1,0),before)
    for(let i=0;i<fps/5;i++)aim.update(1,1/fps)
    assert.ok(aim.x>.95&&aim.x<1)
    return aim.x
  })
  assert.ok(Math.max(...positions)-Math.min(...positions)<1e-6)
})

test('待机只有假动作，盖子先闭合再弹开，假火和受惊反应相互独立',async()=>{
  const {idleCue,gesture}=await import('../src/lighter.ts')
  const level=levelBook()
  for(let n=1;n<=15;n++){
    const l=level(n)
    for(let i=0;i<12;i++){
      const a=idleCue(l,1000,i,()=>.67)
      assert.notEqual(a.type,'ignite')
      assert.ok(a.slot>=0&&a.slot<l.count&&a.id<l.lights)
      assert.equal(gesture(a,a.at-360).shut,1)
      const m=gesture(a,a.at-40)
      assert.equal(m.shut,0)
      assert.ok(m.shock>0)
      assert.equal(m.flame>0,a.type==='tease')
      const rest=gesture(a,a.at+445)
      assert.equal(rest.flame,0)
      assert.equal(rest.reach,0)
    }
  }
})
test('随机慢开盖打火后就是正常火苗，突然点线，只有真点火后才可剪',async()=>{
  const {gesture}=await import('../src/lighter.ts')
  const level=levelBook()
  const pauses=new Set()
  for(let seed=0;seed<100;seed++){
    const r=plan(level(5),0,true,seed*76543)
    const a=r.actions.at(-1)
    pauses.add(a.pause||0)
    if(!a.pause)continue
    assert.ok(r.actions.at(-2).at+470<r.ignite-750-a.pause)
    const opening=gesture(a,a.at-350-a.pause)
    assert.ok(opening.shut>.25&&opening.shut<.75)
    const hold=gesture(a,a.at-120)
    assert.equal(hold.flame,1)
    assert.ok(hold.reach<.8)
    const hit=gesture(a,a.at)
    assert.equal(hit.flame,1)
    assert.equal(hit.reach,1)
    for(const delay of [-120,-1,0]){
      const g=start(5)
      g.round=r
      assert.equal(cut(g,delay),delay<0?'early':'cut')
    }
  }
  assert.ok(pauses.has(0)&&pauses.size>5)
})
test('最高分在整局结束时更新，最长连剪在失误后保留',()=>{
  const g=start()
  cut(g)
  assert.equal(g.records.best,0)
  assert.equal(g.records.streak,1)
  g.tick(g.ended+1350)
  g.lives=1
  g.press(9000,0)
  g.release(9400)
  assert.equal(g.combo,0)
  assert.equal(g.records.streak,1)
  g.tick(g.ended+g.blastDelay+1200)
  assert.equal(g.over,true)
  assert.equal(g.records.best,150)
})

test('三目标小幅拖动先跟手，回中时保持判定保护并连续移动',()=>{
  const g=start(5)
  g.slide(122,390,320)
  assert.ok(g.aimAt(320)<0&&g.aimAt(320)>-.5)
  assert.equal(g.selected,1)
  g.slide(100,390,350)
  assert.equal(g.aimAt(350),-1)
  g.slide(115,390,400)
  assert.ok(g.aimAt(400)>-1)
  assert.ok(g.aimAt(490)>g.aimAt(400))
  g.tick(549)
  assert.equal(g.selected,0)
  g.tick(550)
  assert.equal(g.selected,1)
  assert.equal(g.aimAt(550),0)
  g.slide(137,390,570)
  assert.equal(g.aimAt(570),1)
  g.cancel()
  assert.equal(g.aimAt(590),0)
})

test('三目标快速反向跨过中间时，回中定时不会干扰新选线',()=>{
  const g=start(5)
  g.slide(96,390,400)
  g.slide(110,390,415)
  g.slide(135,390,440)
  g.tick(600)
  assert.equal(g.selected,2)
  assert.equal(g.aimAt(600),1)
})

test('待机剪刀覆盖左右和中间，示范结束不替玩家选线',async()=>{
  const {demoAim}=await import('../src/actors.ts')
  for(const n of [3,5,7,9,10]){
    const g=new Game()
    g.level=g.book(n)
    g.cancel()
    const poses=Array.from({length:4},(_,i)=>demoAim(g.level.count,1.42*i+.7))
    assert.deepEqual(poses,g.level.count===2?[1,-1,1,-1]:[1,0,-1,0])
    g.press(10000,110)
    g.tick(10300)
    assert.equal(g.selected,g.level.count===2?-1:1)
    assert.equal(g.score,0)
    assert.equal(g.lives,3)
  }
})

test('液面急停时反向摆动，静止时回稳，各打火机独立',async()=>{
  const {FuelMotion}=await import('../src/lighter.ts')
  for(const fps of [30,60,120]){
    const liquid=new FuelMotion(),still=new FuelMotion()
    liquid.update(0,0)
    const waves=[]
    for(let i=1;i<=fps*2;i++){
      waves.push(liquid.update(Math.min(1,i*4/fps),1/fps))
      assert.equal(still.update(1,1/fps),0)
    }
    assert.ok(Math.max(...waves)>.1&&Math.min(...waves)<-.1)
    assert.ok(Math.abs(waves.at(-1))<.001)
  }
})

test('双目标先在正中停稳，再试探两端，换向时过中不跳帧',async()=>{
  const {demoAim}=await import('../src/actors.ts')
  assert.equal(demoAim(2,.25),0)
  let last=0
  for(let i=0;i<=600;i++){
    const x=demoAim(2,i/60)
    assert.ok(Math.abs(x-last)<.16)
    assert.ok(Math.abs(x)<=1)
    last=x
  }
  assert.ok(demoAim(2,1.12)<demoAim(2,.84))
  assert.equal(demoAim(2,2.99),0)
})
test('三人构图给两侧和相邻角色留有空隙，双人保持靠近',async()=>{
  const {formation}=await import('../src/actors.ts')
  for(const width of [3.98,4.5,5.14,8,17,24]){
    const duo=formation(2,width),trio=formation(3,width)
    const diameter=trio.scale*1.504
    assert.ok(trio.step>diameter*1.09)
    assert.ok(trio.step+diameter/2<width*.445)
    assert.ok(duo.step>duo.scale*2.05&&duo.step<duo.scale*2.16)
    assert.ok(diameter<duo.scale*1.6)
  }
})

test('三人待机每两次吓唬换一次，按住时完成已起跑的换位',()=>{
  const g=new Game()
  for(const n of [1,3,5]){
    g.level=g.book(n)
    assert.equal(g.demoSwaps(0,n!==5).length,0)
  }
  g.level=g.book(5)
  g.scareSwap(100)
  assert.equal(g.demoSwaps(100,true).length,0)
  g.scareSwap(2100)
  const first=g.demoSwaps(2100,true)[0]
  assert.equal(first.left,0)
  assert.equal(first.at,2360)
  g.scareSwap(2200)
  assert.equal(g.demoSwaps(2200,true).length,1)
  const done=first.at+first.duration
  assert.equal(g.demoSwaps(done,true).length,0)
  assert.deepEqual(g.cast,[1,0,2])
  assert.equal(g.round,null)
  g.scareSwap(done+1000)
  assert.equal(g.demoSwaps(done+1000,true).length,0)
  g.scareSwap(done+3000)
  const next=g.demoSwaps(done+3000,true)[0]
  assert.equal(next.left,1)
  const now=next.at+next.duration/2
  g.press(now,150)
  assert.equal(position(g.demoSwaps(now,true),1,now).slot,1.5)
  g.tick(now+300)
  assert.equal(g.demoSwaps(now+300,true).length,0)
  assert.deepEqual(g.cast,[1,2,0])
  assert.equal(g.score,0)
  assert.ok(g.round.moves.some(m=>m.at<g.round.ignite))
  assert.equal(cut(g),'cut')
})
test('按住时取消尚未启动的演示换位，非待机状态不会触发',()=>{
  const g=new Game()
  g.level=g.book(6)
  g.scareSwap(0)
  g.scareSwap(60)
  g.press(100,100)
  assert.equal(g.demoSwaps(120,true).length,0)
  assert.deepEqual(g.cast,[0,1,2])
  g.scareSwap(200)
  assert.equal(g.demoSwaps(220,true).length,0)
})

test('同阵容续关保留换位后的角色和断线位置，新增角色才从上方落下',()=>{
  const single=start()
  cut(single)
  single.tick(single.ended+1350)
  assert.equal(single.entry.keep,1)
  assert.equal(single.entry.regrow,0)
  const pair=start(2)
  cut(pair)
  pair.tick(pair.ended+1350)
  assert.equal(pair.entry.keep,1)
  const newCast=start(4)
  cut(newCast)
  newCast.tick(newCast.ended+1350)
  assert.equal(newCast.entry.keep,0)
  assert.equal(newCast.entry.outgoing,2)
  const g=start(5)
  g.round.moves=[{at:300,left:0,duration:250}]
  g.round.target=1
  g.wins=1
  cut(g)
  g.tick(g.ended+1350)
  assert.equal(g.level.n,6)
  assert.deepEqual(g.cast,[1,0,2])
  assert.equal(g.entry.regrow,0)
  assert.equal(g.entry.keep,3)
})
test('同一关继续剪和无限关切换时，出场动画与目标个数匹配',()=>{
  for(let n=1;n<31;n++){
    const g=start(n)
    const count=g.level.count
    cut(g,100)
    const before=g.cleared
    g.tick(g.ended+g.cutDuration)
    if(!before){
      assert.equal(g.entry,null)
      g.press(g.ended+3000,130)
      g.tick(g.ended+3610)
    }
    assert.equal(g.entry.keep,count===g.level.count||count===1?count:0)
    assert.equal(g.level.n,n+Number(before))
    assert.equal(new Set(g.cast).size,3)
    assert.ok(g.entry.keep===0||g.entry.regrow<g.entry.keep)
  }
})

test('剪掉的绳头落地后继续烧到断口，熄灭后保持焦黑并消散',async()=>{
  const {LooseFuse}=await import('../src/looseFuse.ts')
  const {Vector3}=await import('three')
  for(const x of [-1.54,0,1.54]){
    for(const fps of [30,60,120]){
      const piece=new LooseFuse()
      piece.release(0,.24,.87,1200,u=>new Vector3(x,1.6+4.6*u,0))
      let onGround=false,lastFront=1
      for(let frame=0;frame<=fps*1.7;frame++){
        const t=frame*1000/fps
        const {front,alight}=piece.update(t,4.56)
        assert.ok(front<=lastFront)
        if(piece.landed&&alight&&piece.ember.y<.19)onGround=true
        assert.ok(piece.points.every(p=>p.y>=.11&&Math.abs(p.x)<1.86))
        lastFront=front
      }
      assert.ok(onGround)
      assert.equal(piece.update(1700,4.56).fade,1)
      assert.equal(piece.update(1700,4.56).alight,false)
      assert.ok(lastFront<piece.split)
    }
  }
})
test('断线按未烧长度等速燃烧，短线空中熄灭仍会落地，长线落地继续烧',async()=>{
  const {LooseFuse}=await import('../src/looseFuse.ts')
  const {Vector3}=await import('three')
  for(const ms of [10,120,600,1800]){
    const piece=new LooseFuse()
    const split=.25,front=split+(1-split)*ms/1920
    piece.release(100,split,front,1920,u=>new Vector3(0,1.6+4.6*u,0))
    assert.equal(piece.update(100+ms/2,5).front,(split+front)/2)
    assert.equal(piece.update(100+ms-1,5).alight,true)
    assert.equal(piece.update(100+ms,5).alight,false)
    assert.equal(piece.landed,ms>500)
    assert.equal(piece.update(100+Math.max(ms,750),5).fade,0)
    assert.ok(piece.landed)
    assert.equal(piece.update(100+ms+1200,5).fade,1)
  }
})
test('错剪的断线不凭空着火，落地回弹在静止后归零',async()=>{
  const {LooseFuse}=await import('../src/looseFuse.ts')
  const {Vector3}=await import('three')
  const {arrival}=await import('../src/actors.ts')
  const piece=new LooseFuse()
  piece.release(0,.34,1,0,u=>new Vector3(0,1.6+4.6*u,0))
  assert.equal(piece.update(840,5).alight,false)
  assert.equal(arrival(-470).drop,1)
  assert.equal(arrival(0).drop,0)
  assert.ok(arrival(0).squash>.2)
  assert.ok(arrival(120).bounce>.45)
  assert.ok(Math.abs(arrival(900).squash)<.001)
})

test('追剪成功保留交错姿态和反应时间，演出后按换位结果续关',()=>{
  for(const target of [0,1]){
    const g=start(6)
    g.round.target=target
    g.round.burn=2090
    const at=g.round.ignite+520
    g.round.moves=[{at,left:0,duration:300}]
    assert.equal(cut(g,664),'cut')
    assert.ok(g.chaseCut)
    const during=g.ended+950
    g.tick(during)
    assert.equal(g.time(during)-g.round.ignite,664)
    assert.equal(g.round.ignite+g.round.burn-g.time(during),1426)
    const pose=position(g.round.moves,target,g.motionTime(during))
    assert.ok(Math.abs(pose.slot-.5)<.12)
    assert.ok(Math.abs(pose.depth)>.9)
    assert.equal(g.wins,1)
    const resume=g.ended+30000
    g.tick(resume)
    assert.equal(g.result,'cut')
    assert.equal(g.motionTime(resume),g.motionTime(during))
    assert.ok(g.press(resume,120))
    g.tick(resume+450)
    assert.ok(g.motionTime(resume+450)>g.motionTime(during))
    g.tick(resume+610)
    assert.deepEqual(g.cast,[1,0,2])
    assert.equal(g.entry.regrow,1-target)
    assert.equal(g.chaseCut,null)
  }
})
test('非目标移动、已结束的换位与错剪不触发追剪庆祝',()=>{
  for(const [target,delay,slot,result] of [[2,400,2,'cut'],[0,601,1,'cut'],[0,400,1,'wrong']]){
    const g=start(6)
    g.round.target=target
    g.round.moves=[{at:g.round.ignite+300,left:0,duration:300}]
    g.select(slot)
    assert.equal(g.release(300+g.round.ignite+delay),result)
    assert.equal(g.chaseCut,null)
  }
})

test('移动剪中后短按和取消保留结果，再次按住衔接下一轮，不重复计分',()=>{
  const g=start(6)
  g.round.target=1
  g.round.moves=[{at:g.round.ignite+320,left:0,duration:290}]
  cut(g,470)
  assert.ok(g.chaseCut)
  assert.equal(g.press(g.ended+879,100),true)
  assert.equal(g.press(g.ended+880,100),false)
  assert.equal(g.release(g.ended+1020),'short')
  g.tick(g.ended+5000)
  assert.ok(g.chaseCut)
  assert.ok(g.press(g.ended+5100,100))
  g.cancel()
  g.tick(g.ended+6000)
  assert.equal(g.result,'cut')
  assert.equal(g.lives,3)
  const resume=g.ended+7000
  assert.ok(g.press(resume,100))
  g.tick(resume+610)
  assert.equal(g.round,null)
  g.tick(resume+910)
  assert.ok(g.round)
  assert.equal(g.wins,1)
  assert.equal(g.level.n,6)
  assert.equal(g.score,100)
  assert.equal(g.wins,1)
  assert.equal(g.chaseCut,null)
  assert.deepEqual(g.cast,[1,0,2])
})

test('追剪达到通关次数时保持原来的自动升级',()=>{
  const g=start(6)
  g.wins=1
  g.round.target=1
  g.round.moves=[{at:g.round.ignite+320,left:0,duration:290}]
  cut(g,470)
  assert.ok(g.chaseCut)
  g.tick(g.ended+2100)
  assert.equal(g.level.n,7)
  assert.equal(g.wins,0)
})

test('普通多剪关卡停在本轮结果，保持按下才衔接，不丢进度',()=>{
  for(const n of [5,7,10,11,15]){
    const g=start(n)
    cut(g,100)
    assert.equal(g.chaseCut,null)
    g.tick(g.ended+60000)
    assert.equal(g.result,'cut')
    assert.equal(g.wins,1)
    const at=g.ended+61000
    assert.ok(g.press(at,80))
    assert.equal(g.release(at+200),'short')
    g.tick(at+1000)
    assert.equal(g.result,'cut')
    assert.ok(g.press(at+1200,80))
    g.tick(at+1810)
    assert.equal(g.entry.changed,false)
    assert.equal(g.round,null)
    g.tick(at+2110)
    assert.ok(g.round)
    assert.equal(g.level.n,n)
    assert.equal(g.wins,1)
    assert.equal(g.score,100)
  }
})

test('火星到达刀口即过期，刀口以下和低帧率延迟松手都不加分',async()=>{
  const {fuseHeight}=await import('../src/levels.ts')
  for(const n of [1,2,3,5,10,15]){
    for(const delta of [-1,0,1,90,250]){
      const g=start(n)
      const r=g.round,t=r.burn+delta
      for(const split of [.18,.31,.42]){
        const height=fuseHeight(t,r.burn,split)
        if(delta<0)assert.ok(height>split)
        else if(delta===0)assert.equal(height,split)
        else assert.ok(height<split&&height>=0)
      }
      const result=cut(g,t)
      assert.equal(result,delta<0?'cut':'late')
      if(delta>=0)assert.equal(g.score,0)
    }
  }
})

test('引线从顶端到帽口等速，经过刀口不加速，触底后保持在零',async()=>{
  const {fuseHeight,fuseTailMs}=await import('../src/levels.ts')
  for(const ms of [410,900,1200,1800,2660]){
    for(const split of [.17,.25,.36,.43]){
      const before=fuseHeight(ms-50,ms,split)-split
      const after=split-fuseHeight(ms+50,ms,split)
      assert.ok(Math.abs(before-after)<1e-9)
      const total=ms+fuseTailMs(ms,split)
      for(let i=0;i<=20;i++)assert.ok(Math.abs(fuseHeight(total*i/20,ms,split)-(1-i/20))<1e-9)
      assert.equal(fuseHeight(total+100,ms,split),0)
    }
  }
})

test('掉帧不推迟刀口判定，最后一心等触底停顿和爆炸结束再结算',()=>{
  const g=start(5)
  g.lives=1
  g.records.taught=true
  const deadline=300+g.round.ignite+g.round.burn
  g.tick(deadline+84)
  assert.equal(g.ended,deadline)
  g.tailMs=690
  assert.equal(g.explodeAt,690+260)
  g.tick(deadline+g.explodeAt+939)
  assert.equal(g.over,false)
  g.tick(deadline+g.explodeAt+940)
  assert.equal(g.over,true)
})

test('三人剪错后错开捂眼，先露一只眼再放下双手，最后才扶额',async()=>{
  const {missPose}=await import('../src/actors.ts')
  assert.equal(missPose(370,true).cover,0)
  assert.ok(missPose(530,true).cover>missPose(530,false).cover)
  const hiding=missPose(840,true),peeking=missPose(1380,true),rest=missPose(2200,true)
  assert.equal(hiding.cover,1)
  assert.equal(hiding.peek,0)
  assert.equal(hiding.rub,0)
  assert.equal(peeking.cover,1)
  assert.equal(peeking.peek,1)
  assert.equal(rest.cover,0)
  assert.equal(rest.rub,1)
})

test('双人剪对后先后各跳一次，落地后等待长按时不再反复弹跳',async()=>{
  const {cheerPose}=await import('../src/actors.ts')
  const pairHop=(ms,cut)=>cheerPose(ms,cut,true).rise
  assert.ok(pairHop(170,true)>0)
  assert.equal(pairHop(170,false),0)
  for(const cut of [true,false]){
    const heights=Array.from({length:121},(_,i)=>pairHop(i*10,cut))
    assert.equal(heights[0],0)
    assert.ok(Math.min(...heights)>=0)
    assert.ok(Math.max(...heights)>.4)
    assert.equal(heights.filter((h,i)=>h>heights[i-1]&&h>heights[i+1]).length,1)
    assert.equal(pairHop(800,cut),0)
    assert.equal(pairHop(5000,cut),0)
  }
})

test('单人先眨眼再起跳，双人腾空时睁眼，落地后停止回摆',async()=>{
  const {cheerPose}=await import('../src/actors.ts')
  const solo=ms=>cheerPose(ms,true,false)
  assert.ok(solo(135).blink>.9)
  assert.equal(solo(135).rise,0)
  assert.ok(solo(440).rise>.48)
  assert.equal(solo(440).blink,0)
  for(const [cut,pair] of [[true,false],[false,true],[true,true]]){
    for(let ms=0;ms<1400;ms+=10){
      const pose=cheerPose(ms,cut,pair)
      if(pose.rise>0)assert.equal(pose.blink,0)
      if(ms>1050)assert.equal(pose.roll,0)
    }
  }
})

test('双人庆祝时引线滞后甩起，落地快速反摆并收住',async()=>{
  const {cheerPose}=await import('../src/actors.ts')
  for(const cut of [true,false]){
    const start=cut?105:315
    const pose=t=>cheerPose(start+t,cut,true)
    assert.equal(cheerPose(42,cut,true).wick,0)
    assert.ok(pose(80).wick<pose(80).roll)
    assert.ok(pose(255).wick>pose(190).wick)
    assert.ok(pose(420).wick>0)
    assert.ok(pose(510).wick<-.08)
    assert.ok(pose(625).wick>0)
    assert.equal(pose(840).wick,0)
  }
  assert.equal(cheerPose(490,true,false).wick,0)
})

test('双人共用打火机时整机绕竖轴转过侧面，火苗出现前完成转向',async()=>{
  const {idleCue,pairYaw}=await import('../src/lighter.ts')
  const book=levelBook()
  for(const n of [3,4]){
    const l=book(n)
    assert.deepEqual([0,1,2,3].map(i=>idleCue(l,0,i,()=>.1).slot),[0,1,0,1])
    const sides=new Set()
    for(let seed=0;seed<100;seed++){
      const r=plan(l,0,true,seed*76543)
      const cues=r.actions
      if(cues.length>2)assert.notEqual(cues[0].slot,cues[1].slot)
      let from=0
      for(const a of cues){
        const lead=a.at-(a.pause??0)
        const dest=-Math.PI*a.slot
        const samples=[]
        for(let t=lead-750;t<=lead-105;t+=10)samples.push(pairYaw(cues,t,0))
        if(from!==dest)assert.ok(samples.some(y=>Math.abs(Math.cos(y))<.12))
        assert.ok(Math.abs(pairYaw(cues,lead-105,0)-dest)<1e-8)
        from=dest
      }
      assert.ok(Math.abs(pairYaw(cues,r.ignite,0)+r.target*Math.PI)<1e-8)
      sides.add(r.target)
    }
    assert.equal(sides.size,2)
  }
})

test('三人回中允许轻微手抖，落到中间后不会继续漂移',()=>{
  for(const side of [-1,1]){
    const g=start(5)
    const x=130+side*50
    g.slide(x,390,320)
    g.slide(x-side*13,390,360)
    g.slide(x-side*10,390,430)
    g.tick(510)
    assert.equal(g.selected,1)
    g.slide(x-side*12,390,516)
    assert.equal(g.aimAt(516),0)
    g.slide(x-side*26,390,530)
    assert.equal(g.selected,1-side)
  }
})

test('三人回中时两侧对称，确认前剪刀已贴近中间且不过冲',async()=>{
  const {ScissorMotion}=await import('../src/actors.ts')
  for(const fps of [30,60,120])for(const side of [-1,1]){
    const g=start(6),s=new ScissorMotion()
    const x=130+side*50
    g.slide(x,390,320)
    s.x=side
    g.slide(x-side*13,390,380)
    let previous=1
    for(let i=1;i<=Math.ceil(.15*fps);i++){
      const now=380+i*1000/fps
      g.tick(now)
      const current=side*s.update(g.aimAt(now),1/fps,40)
      assert.ok(current<=previous&&current>=0)
      previous=current
    }
    assert.equal(g.selected,1)
    assert.ok(previous<.055)
  }
})

test('双人升到三人时两组短暂同框，旧角色依次离场，新角色落地前已让开',async()=>{
  const {departure,arrivalTime,arrival}=await import('../src/actors.ts')
  const g=start(4)
  cut(g)
  g.tick(g.ended+g.cutDuration)
  assert.equal(g.level.count,3)
  assert.ok(g.entry.changed&&g.entry.keep===0)
  assert.equal(departure(0,0),0)
  assert.ok(departure(300,0)>departure(300,1))
  for(const i of [0,1]){
    assert.ok(departure(300,i)>.1&&departure(300,i)<.8)
    assert.equal(departure(470,i),1)
  }
  for(const i of [0,1,2]){
    assert.ok(arrival(300-arrivalTime(i)).drop<.85)
    if(i>0)assert.ok(arrivalTime(i)>arrivalTime(i-1))
  }
})

test('第九关慢 89 毫秒也会剪断最左侧未点燃的线，超时只扣一次',()=>{
  for(const tickFirst of [true,false]){
    const g=start(9)
    g.wins=1
    g.cast=[1,2,0]
    g.records.taught=true
    const r=g.round
    r.target=2
    r.moves=[{at:300,left:0,duration:260},{at:760,left:1,duration:300}]
    g.select(0)
    const deadline=300+r.ignite+r.burn
    if(tickFirst){
      g.tick(deadline+20)
      assert.equal(g.cutId,-1)
    }
    g.release(deadline+89)
    assert.equal(g.result,tickFirst?'held':'late')
    assert.equal(g.cutId,1)
    assert.equal(g.cast[g.cutId],2)
    assert.equal(g.lateMs,89)
    g.release(deadline+120)
    assert.equal(g.lateMs,89)
    assert.equal(g.lives,2)
    assert.equal(g.score,0)
    assert.equal(g.wins,1)
  }
})

test('过时松手不剪断已经烧过刀口的线，持续按住也不自动剪旁线',()=>{
  for(const n of [3,5,9]){
    const g=start(n)
    g.round.moves=[]
    g.round.target=1
    g.select(0)
    const deadline=300+g.round.ignite+g.round.burn
    g.tick(deadline)
    g.tick(deadline+60)
    assert.equal(g.cutId,-1)
    const h=start(n)
    assert.equal(cut(h,h.round.burn+89),'late')
    assert.equal(h.cutId,-1)
  }
})

test('同关续剪通过长按保护后立即长线，角色复位前后进度连续',()=>{
  for(const n of [5,7,9,10]){
    const g=start(n)
    cut(g,120)
    const hold=g.ended+2000
    g.press(hold,100)
    assert.equal(g.regrowth(hold+299),0)
    let previous=0
    for(let ms=310;ms<=900;ms+=10){
      g.tick(hold+ms)
      const progress=g.regrowth(hold+ms)
      assert.ok(progress>previous&&progress-previous<.03)
      previous=progress
    }
    assert.equal(g.regrowth(hold+1000),1)
    assert.equal(g.wins,1)
  }
})

test('三人过关进入双人关时整体换场，升空顺序覆盖三人',async()=>{
  const {departure}=await import('../src/actors.ts')
  const g=start(6)
  g.wins=1
  cut(g,100)
  assert.ok(g.replaceCast)
  g.tick(g.ended+g.cutDuration)
  assert.equal(g.level.n,7)
  assert.equal(g.entry.outgoing,3)
  assert.equal(g.entry.keep,0)
  for(const i of [0,1,2]){
    assert.ok(departure(300,i)>0&&departure(300,i)<1)
    assert.equal(departure(520,i),1)
  }
})

test('三人待机各自抬手、放手，虚晃时举手护头',async()=>{
  const {idleHands}=await import('../src/actors.ts')
  for(let color=0;color<3;color++){
    const poses=Array.from({length:480},(_,i)=>idleHands(i/60,color,0))
    for(const side of ['left','right']){
      const values=poses.map(p=>p[side])
      assert.ok(Math.min(...values)<.12&&Math.max(...values)>.9)
      assert.ok(values.every((x,i)=>!i||Math.abs(x-values[i-1])<.1))
      assert.equal(idleHands(1,color,1)[side],1)
    }
    assert.ok(poses.some(p=>Math.abs(p.left-p.right)>.25))
  }
})
