import {capPauseMs,cutRemaining,levelBook, plan, position, smooth, type Move, type Round} from './levels.ts'

export type Result = 'cut'|'early'|'wrong'|'none'|'late'|'held'
export type Records = {best:number,streak:number,level:number,fastest:number,taught:boolean}
export const defaults:Records={best:0,streak:0,level:1,fastest:0,taught:false}
const centerDelay=150
export const settleMs=310

export class Game {
  book=levelBook()
  level=this.book(1)
  score=0
  lives=3
  combo=0
  wins=0
  assist=0
  errors=0
  peak=0
  correct=0
  earlyCount=0
  previousBest=0
  fastest=0
  seen=new Set<number>()
  records={...defaults}
  down:number|null=null
  round:Round|null=null
  result:Result|null=null
  ended=0
  selected=0
  cutId=-1
  chaseCut:Move|null=null
  // At the start of each round, logical target IDs are the starting slots.
  // Preserve their appearance when the previous round ended with a swap.
  cast=[0,1,2]
  private demo:Move[]=[]
  private demoSide=0
  private scares=0
  entry:{at:number,keep:number,regrow:number,changed:boolean,outgoing?:number}|null=null
  points=0
  cleared=false
  over=false
  origin=0
  extreme=0
  centerAt=Infinity
  preview=0

  resumeAt:number|null=null
  retryAt:number|null=null
  blastDelay=Infinity
  tailMs=0
  get explodeAt(){return this.blastDelay+this.tailMs+capPauseMs}
  get settledAt(){return this.explodeAt+940}
  lateMs=0
  get failed(){return !!this.result&&this.result!=='cut'}

  celebrates(goal:number|null){return this.score>(goal??this.previousBest)}

  scareSwap(now:number){
    if(this.down!==null||this.result||this.over||this.level.count!==3)return
    if(this.demo.length||++this.scares<2)return
    this.scares=0
    this.demo.push({at:now+260,left:this.demoSide,duration:380})
  }

  // Finish an in-flight demonstration, then keep the colors in their new slots.
  demoSwaps(now:number,enabled:boolean){
    const idle=enabled&&this.level.count===3&&this.down===null
    const move=this.demo[0]
    if(move&&now>=move.at+move.duration){
      const i=move.left
      ;[this.cast[i],this.cast[i+1]]=[this.cast[i+1],this.cast[i]]
      this.demoSide=1-i
      this.demo.length=0
    }else if(move&&!idle&&now<move.at-100)this.demo.length=0
    return this.demo
  }

  press(now:number,x:number){
    if(this.waitingForHold){
      if(this.resumeAt!==null)return false
      this.resumeAt=now
      this.origin=x
      return true
    }
    if(this.chaseCut&&now-this.ended>=this.nextPressDelay)this.advance(now)
    if(this.failed&&this.lives&&now-this.ended>=650&&this.retryAt===null){
      this.retryAt=now
      this.origin=x
      return true
    }
    if(this.down!==null||this.result||this.over)return false
    this.scares=0
    this.down=now
    this.origin=this.extreme=x
    this.select(this.level.count===2?-1:Math.floor(this.level.count/2))
    return true
  }
  time(now:number){
    return (this.result?this.ended:now)-(this.down??now)-300
  }
  get nextPressDelay(){return this.cleared?1350:880}
  get cutDuration(){return this.chaseCut?2100:this.nextPressDelay}
  get waitingForHold(){return this.result==='cut'&&!this.cleared}
  get settleAt(){
    if(this.waitingForHold)return this.resumeAt===null?Infinity:Math.max(this.nextPressDelay,this.resumeAt-this.ended+300)
    return this.cutDuration-455
  }
  // The same strand grows across the change from celebration to the next hold.
  regrowth(now:number){
    if(this.waitingForHold)return smooth((now-this.ended-this.settleAt)/640)
    if(this.result||!this.entry||this.entry.changed||this.entry.regrow<0)return 0
    return smooth((now-this.entry.at+settleMs)/640)
  }
  // The input clock stays frozen. Only the animation finishes an in-flight swap.
  motionTime(now:number){
    const t=this.time(now)
    if(!this.result||!this.round)return t
    const elapsed=Math.max(0,now-this.ended)
    const move=this.chaseCut
    if(move){
      const hold=Math.max(t,move.at+.5*move.duration)
      const stop=t+(hold-t)*smooth(elapsed/155)
      return stop+(move.at+move.duration-stop)*smooth((elapsed-this.settleAt)/settleMs)
    }
    return this.round.moves.reduce((time,m)=>m.at<=t?Math.max(time,Math.min(t+elapsed,m.at+m.duration)):time,t)
  }
  arm(now:number){
    if(this.down===null||this.result||this.round||this.time(now)<0)return
    this.round=plan(this.level,this.assist,!this.seen.has(this.level.n),Math.floor(Math.random()*2**32),this.wins)
    this.seen.add(this.level.n)
  }
  select(slot:number){
    this.selected=slot
    this.preview=0
    this.centerAt=Infinity
  }
  // Only the visual aim follows the drag before the selection threshold.
  aimAt(now:number){
    const side=this.selected-1
    if(this.result)return side
    // Leave the last 70 ms for the rendered spring to settle onto the fuse.
    return (side+this.preview)*smooth((this.centerAt-now-70)/(centerDelay-70))
  }
  slide(x:number,width:number,now:number){
    const count=this.level.count
    if(this.down===null||this.result||count===1)return
    if(now>=this.centerAt)this.select(1)
    const dx=x-this.origin
    if(this.selected<0||(count===3&&this.selected===1)){
      const edge=dx<0?this.origin:width-this.origin
      const threshold=Math.max(3,Math.min(14,edge*.5))
      if(count===3){
        const slack=Math.min(3,threshold*.25)
        this.preview=.42*Math.sign(dx)*smooth((Math.abs(dx)-slack)/(threshold-slack))
      }
      if(Math.abs(dx)>=threshold){
        this.select(dx<0?0:count-1)
        this.extreme=x
      }
      return
    }
    const left=this.selected===0
    this.extreme=left?Math.min(x,this.extreme):Math.max(x,this.extreme)
    const back=Math.abs(x-this.extreme)
    const space=left?width-this.extreme:this.extreme
    const threshold=Math.max(5,Math.min(count===2?22:32,space*.75))
    if(back>=threshold){
      this.select(left?count-1:0)
      this.extreme=x
    }else if(count===3){
      this.preview=(left?1:-1)*.8*back/threshold
      const enter=Math.min(12,space*.34)
      // A small reversal while resting the finger should not cancel the return.
      if(back>=(this.centerAt===Infinity?enter:enter*.6)){
        if(this.centerAt===Infinity)this.centerAt=now+centerDelay
        this.origin=x
      }else this.centerAt=Infinity
    }
  }
  retry(){
    this.result=null
    this.blastDelay=Infinity
    this.tailMs=0
    this.lateMs=0
    this.cancel()
  }
  get replaceCast(){
    return this.cleared&&this.level.count>1&&this.level.count!==this.book(this.level.n+1).count
  }
  private advance(now:number){
    const keep=this.replaceCast?0:this.level.count
    const started=this.round!.moves.filter(m=>m.at<=this.time(now))
    const finalSlot=(id:number)=>position(started,id,Infinity).slot
    const nextCast=[0,1,2]
    for(let id=0;id<keep;id++)nextCast[finalSlot(id)]=this.cast[id]
    this.cast=nextCast
    this.entry={at:now,keep,outgoing:keep?0:this.level.count,changed:this.cleared,regrow:keep?finalSlot(this.cutId):-1}
    if(this.cleared){this.level=this.book(this.level.n+1);this.wins=0}
    this.result=null
    this.cleared=false
    this.cancel()
  }
  tick(now:number){
    if(this.waitingForHold){
      const settled=this.ended+this.settleAt+settleMs
      if(now>=settled){
        this.advance(settled)
        this.press(settled,this.origin)
        this.arm(now)
      }
      return
    }
    if(this.failed){
      if(this.retryAt!==null&&now-this.retryAt>=300){
        const start=this.retryAt
        this.retry()
        this.entry={at:now-180,keep:0,regrow:-1,changed:false}
        this.press(start,this.origin)
        this.arm(now)
      }else if(!this.lives&&!this.over&&now-this.ended>=this.settledAt){
        this.over=true
        this.previousBest=this.records.best
        this.records.best=Math.max(this.records.best,this.score)
      }
      return
    }
    if(this.result){
      if(now-this.ended>=this.cutDuration)this.advance(now)
      return
    }
    this.arm(now)
    if(now>=this.centerAt)this.select(1)
    const r=this.round
    if(r){
      const left=cutRemaining(this.time(now)-r.ignite,r.burn)
      if(left<=0)this.finish('held',now+left)
    }
  }
  cancel(){
    this.resumeAt=null
    this.retryAt=null
    if(this.result)return
    this.round=null
    this.down=null
    this.select(this.level.count===2?-1:Math.floor(this.level.count/2))
    this.cutId=-1
    this.chaseCut=null
  }
  // An intact fuse can still be severed after the burning one passed the blades.
  private unlitSelection(t:number){
    const {target,moves}=this.round!
    if(this.selected<0||Math.round(position(moves,target,t).slot)===this.selected)return -1
    let nearest=-1,distance=Infinity
    for(let id=0;id<this.level.count;id++){
      if(id===target)continue
      const d=Math.abs(position(moves,id,t).slot-this.selected)
      if(d<distance){nearest=id;distance=d}
    }
    return nearest
  }
  release(now:number){
    if(this.resumeAt!==null){
      this.tick(now)
      if(this.waitingForHold){this.resumeAt=null;return 'short'}
    }
    if(this.retryAt!==null){
      if(now-this.retryAt<300){this.retryAt=null;return 'short'}
      this.tick(now)
    }
    if(this.result==='held'&&!this.lateMs&&now-this.ended<=500){
      this.lateMs=Math.max(1,Math.round(now-this.ended))
      this.cutId=this.unlitSelection(this.motionTime(now))
      return
    }
    if(this.down===null||this.result)return
    this.arm(now)
    const r=this.round
    if(!r){this.cancel();return 'short'}
    if(now>=this.centerAt)this.select(1)
    const t=this.time(now)
    if(t<r.ignite)return this.finish('early',now)
    this.cutId=this.unlitSelection(t)
    if(cutRemaining(t-r.ignite,r.burn)<=0)return this.finish('late',now)
    if(this.selected<0)return this.finish('none',now)
    if(this.cutId>=0)return this.finish('wrong',now)
    this.cutId=r.target
    this.chaseCut=r.moves.find(m=>{
      if(m.at<r.ignite||t<m.at||t>=m.at+m.duration)return false
      const from=position(r.moves,r.target,m.at).slot
      return from===m.left||from===m.left+1
    })??null
    return this.finish('cut',now)
  }
  finish(result:Result,now:number){
    this.result=result
    this.ended=now
    const rec=this.records
    if(result==='cut'){
      this.correct++
      this.combo++
      this.peak=Math.max(this.peak,this.combo)
      this.cleared=++this.wins>=this.level.need
      this.points=100+Math.min(100,10*(this.combo-1))+(this.cleared?50*this.level.n:0)
      this.score+=this.points
      this.errors=0
      this.assist=Math.max(0,this.assist-1)
      rec.taught=true
      rec.streak=Math.max(rec.streak,this.combo)
      rec.level=Math.max(rec.level,this.level.n+Number(this.cleared))
      const reaction=Math.round(this.time(now)-this.round!.ignite)
      if(reaction>=140){
        this.fastest=Math.min(this.fastest||Infinity,reaction)
        rec.fastest=Math.min(rec.fastest||Infinity,reaction)
      }
    }else{
      const remaining=cutRemaining(this.time(now)-this.round!.ignite,this.round!.burn)
      this.blastDelay=result==='early'?920+this.round!.burn:Math.max(0,remaining)
      if(result==='late')this.lateMs=Math.max(1,Math.round(-remaining))
      this.combo=0
      if(rec.taught){
        this.lives--
        if(result==='early')this.earlyCount++
      }
      this.errors++
      if(result!=='early'||this.errors>1)this.assist=Math.min(3,this.assist+1)
    }
    return result
  }
}
