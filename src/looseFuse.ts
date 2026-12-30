import * as T from 'three'
import {clamp,smooth} from './levels.ts'

// The detached strand owns its clock so it can finish burning across a level change.
const links=24, step=1/120, floor=.113
export class LooseFuse {
  points=Array.from({length:links+1},()=>new T.Vector3())
  old=this.points.map(p=>p.clone())
  start=0
  split=0
  initialFront=1
  segment=0
  frames=0
  burnMs=0
  get lit(){return this.burnMs>0}
  spent=false
  landed=false
  groundZ=1.38
  ember=new T.Vector3()

  release(now:number,split:number,front:number,fullBurnMs:number,at:(u:number)=>T.Vector3,kick=2.55){
    this.start=now
    this.split=split
    this.initialFront=front
    // Only the unburnt part between the cut and the ember is fuel.
    this.burnMs=Math.round(fullBurnMs*clamp((front-split)/(1-split)))
    this.spent=false
    this.frames=0
    this.landed=false
    this.segment=at(1).distanceTo(at(split))/links
    const side=at(split).x<0?-1:1
    this.points.forEach((p,i)=>{
      const u=i/links
      p.copy(at(split+(1-split)*u))
      this.old[i].copy(p)
      this.old[i].x-=side*(kick-5.6*u)*step
      this.old[i].y-=step*(1.24-.6*u)
    })
  }

  update(now:number,width:number){
    const age=Math.max(0,now-this.start)
    const t=age/1000
    const limit=Math.min(width*.405,2.65)
    const p=this.points
    // Fixed steps and length constraints let the cut end hit first and the rest coil up.
    while(this.frames<Math.min(125,Math.floor(t/step))){
      this.frames++
      for(let i=0;i<=links;i++){
        const a=p[i],b=this.old[i]
        const vx=(a.x-b.x)*(a.y<=floor?.74:.997),vy=a.y-b.y
        b.copy(a)
        a.x+=vx
        a.y+=vy-24*step*step
        a.z=T.MathUtils.lerp(b.z,this.groundZ+.24*Math.sin(i*.24),smooth(this.frames/55))
      }
      for(let pass=0;pass<6;pass++){
        for(let i=0;i<links;i++){
          const a=p[i],b=p[i+1]
          const correction=.5*(1-this.segment/Math.max(.0001,a.distanceTo(b)))
          const dx=(b.x-a.x)*correction,dy=(b.y-a.y)*correction
          a.x+=dx;a.y+=dy;b.x-=dx;b.y-=dy
        }
        for(const a of p){
          a.x=T.MathUtils.clamp(a.x,-limit,limit)
          if(a.y<floor){a.y=floor;this.landed=true}
        }
      }
    }
    const remaining=this.lit?1-clamp(age/this.burnMs):0
    const front=!this.lit?1.2:remaining>0?this.split+(this.initialFront-this.split)*remaining:this.split-.04
    const index=clamp((front-this.split)/(1-this.split))*links
    this.ember.copy(p[Math.floor(index)]).lerp(p[Math.ceil(index)],index%1)
    const fade=smooth((age-Math.max(800,this.burnMs+80))/300)
    return {front,alight:remaining>0,fade}
  }
}
