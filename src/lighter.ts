import {smooth,type Action,type Level} from './levels.ts'

// Attract-mode cues have no round and cannot start a fuse timer.
export function idleCue(level:Level,now:number,turn:number,random=Math.random):Action{
  const id=turn%level.lights
  const slot=level.lights===level.count?id:level.count===2?turn%2:Math.floor(random()*level.count)
  const types=['tease','dud','lean','tease'] as const
  return {id,slot,type:types[turn%types.length],at:now+1550+random()*1150}
}

// Negative yaw carries the open lid through the foreground on the way across.
export function pairYaw(cues:Action[],time:number,initial:number){
  let yaw=initial
  for(const a of cues){
    const start=a.at-(a.pause??0)-(a.pause?610:405)
    if(time<=start)break
    yaw+=(-Math.PI*a.slot-yaw)*smooth((time-start)/220)
  }
  return yaw
}

export function gesture(a:Action,time:number){
  const age=time-a.at
  const real=a.type==='ignite',lean=a.type==='lean'
  const variation=Math.sin(a.at*.013+2*a.id)
  const lead=age+(a.pause??0)
  const strike=lead+105
  const approach=a.pause?.58*smooth((lead+630)/480)+.42*smooth((age+110)/110):smooth((age+455)/350)
  const retreat=smooth((age-(lean?-60:65+35*variation))/310)
  const reach=approach*(1-retreat)
  const windup=Math.sin(Math.PI*smooth((lead+(a.pause?735:490))/205))
  const snap=Math.sin(Math.PI*smooth((strike+20)/135))
  const bounce=Math.sin(retreat*Math.PI)
  const close=1-(a.pause?smooth((lead+565)/420):smooth((age+340)/100))
  const shut=smooth((lead+(a.pause?745:510))/148)*close
  const spring=Math.sin(Math.PI*smooth((lead+265)/175))*(a.pause?.32:1)
  const light=real||a.type==='tease'
  const off=real?155:110+variation*48
  const flare=smooth(strike/54)
  const flame=light?flare*(1-smooth((age-off+75)/75)):0
  const strength=lean?.53:a.type==='dud'?.88:1
  return {
    reach,flame,off,shut,spring,snap,
    lift:.16*windup+.16*Math.sin(Math.PI*approach)-.085*snap+.27*bounce,
    tilt:(real?.65:lean?.42:.82+.19*variation)*reach-.17*windup+.125*snap-.23*bounce,
    recoil:.12*windup+.075*snap+.08*bounce,
    offset:real?.29:lean?1.01:.64+.12*variation,
    shock:real?0:strength
  }
}

// The window rotates with the lighter. The free surface stays level except
// for the damped wave excited by changes in the window's horizontal velocity.
export class FuelMotion {
  lastX?:number
  velocity=0
  wave=0
  speed=0
  update(x:number,dt:number){
    if(this.lastX===undefined||dt<=0){this.lastX=x;return this.wave}
    const v=Math.max(-7,Math.min(7,(x-this.lastX)/dt))
    this.speed+=.95*(v-this.velocity)
    this.lastX=x
    this.velocity=v
    const decay=Math.exp(-6*dt),c=Math.cos(16*dt),s=Math.sin(16*dt)
    const b=(this.speed+6*this.wave)/16
    this.speed=decay*(this.speed*c-(16*this.wave+6*b)*s)
    this.wave=decay*(this.wave*c+b*s)
    return Math.max(-.46,Math.min(.46,this.wave))
  }
}
