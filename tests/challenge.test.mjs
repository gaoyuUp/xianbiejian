import assert from 'node:assert/strict'
import test from 'node:test'
import {targetScore,compareScore,challengeUrl} from '../src/challenge.ts'
import {Game} from '../src/game.ts'

test('挑战链接替换旧分数并去掉无关参数',()=>{
  const url=challengeUrl('https://www.lingsouai.com/?beat=100&ref=123#hash',150)
  assert.equal(url,'https://www.lingsouai.com/?beat=150')
  assert.equal(targetScore(new URL(url).search),150)
  assert.equal(targetScore('?beat=0'),0)
  assert.equal(targetScore('?beat=9999999'),9999999)
  for(const v of ['','?beat=','?beat=-5','?beat=100.2','?beat=hello','?beat=99999999999999999','?beat=150000000000000','?beat=10000000','?beat=1&beat=2'])assert.equal(targetScore(v),null)
  assert.equal(challengeUrl('https://www.lingsouai.com/',150000000000000),'https://www.lingsouai.com/?beat=9999999')
})
test('只有严格超过好友分数才算获胜',()=>{
  assert.equal(compareScore(149,150),'behind')
  assert.equal(compareScore(150,150),'tie')
  assert.equal(compareScore(151,150),'beaten')
})
test('早剪后长按复活重新入场，保留分数、关卡和剩余心数',()=>{
  const g=new Game()
  g.records.taught=true;g.level=g.book(4);g.score=630
  g.press(0,120);g.release(400)
  g.press(3400,120);g.tick(3700)
  assert.equal(g.result,null)
  assert.equal(g.entry.keep,0)
  assert.equal(g.entry.changed,false)
  assert.equal(g.level.n,4)
  assert.equal(g.lives,2)
  assert.equal(g.score,630)
  assert.equal(g.time(3700),0)
})
test('结算统计准确保留本局数据与此前纪录',()=>{
  const g=new Game()
  g.records.best=100;g.press(0,100);g.tick(300)
  g.release(500+g.round.ignite);g.tick(g.ended+1400)
  for(let i=0;i<3;i++){
    const now=g.ended+4000
    g.press(now,100);g.tick(now+300);g.release(now+510)
  }
  g.tick(g.ended+g.blastDelay+1200)
  assert.equal(g.over,true)
  assert.equal(g.correct,1)
  assert.equal(g.earlyCount,3)
  assert.equal(g.previousBest,100)
  assert.equal(g.records.best,150)
})

test('普通局超个人最高分才庆祝，好友局以挑战分为准',()=>{
  const g=new Game()
  g.previousBest=1450
  g.score=1450
  assert.equal(g.celebrates(null),false)
  assert.equal(g.celebrates(1400),true)
  g.score=1451
  assert.equal(g.celebrates(null),true)
  assert.equal(g.celebrates(1451),false)
  assert.equal(g.celebrates(2000),false)
})
