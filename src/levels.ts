export type Level = {
  n:number, count:number, lights:number, ms:number, spice:number, need:number,
  guests:number, swaps:number, chase:number, decoy:number, kind:string
}
// targets, lighters, time, spice, wins, guests, max swaps, chase, decoy
const fixed = [
  [1,1,1200,0,1],
  [1,1,900,0,1],
  [2,1,1400,0,1],
  [2,1,1200,.1,1,1],
  [3,1,1800,0,2,0,1,.6],
  [3,1,1420,.5,2,0,2,.6,.12],
  [2,2,1250,.1,2],
  [2,2,1110,.8,2],
  [3,2,1380,.45,2,0,1,.62,.12],
  [3,3,1300,.7,3,0,2,.65,.12]
]
const endless = {
  rush:[2,1,840,410,2], trio:[3,1,1180,820,0],
  twins:[2,2,880,420,1], crowd:[3,2,1220,850,0], boss:[3,3,1250,880,0]
}
export function levelBook(random=Math.random) {
  const groups = new Map<number,(keyof typeof endless)[]>()
  return (n:number):Level=>{
    if(n<=10){
      const [count,lights,ms,spice,need,guests=0,swaps=0,chase=0,decoy=0]=fixed[n-1]
      return {n,count,lights,ms,spice,need,guests,swaps,chase,decoy,kind:n===10?'boss':'normal'}
    }
    const group=Math.floor((n-11)/5)
    if(!groups.has(group)){
      const types:(keyof typeof endless)[]=['rush','trio','twins','crowd']
      for(let i=3;i>0;i--){
        const j=Math.floor(random()*(i+1))
        ;[types[i],types[j]]=[types[j],types[i]]
      }
      groups.set(group,[...types,'boss'])
    }
    const kind=groups.get(group)![(n-11)%5]
    const [count,lights,initial,min,guests]=endless[kind]
    return {n,kind,count,lights,guests,ms:Math.max(min,initial*.965**(n-11)),
      spice:Math.min(1,.6+(n-10)*.04),need:2,swaps:count===3?2:0,
      chase:count===3?(kind==='boss'?.66:.62):0,decoy:count===3?.14:0}
  }
}

export const clamp=(v:number)=>Math.min(1,Math.max(0,v))
export const smooth=(v:number)=>clamp(v)**2*(3-2*clamp(v))
// The advertised time is tip to blades. Continue at the same speed below them.
export const fuseTailMs=(burn:number,split:number)=>burn*split/(1-split)
export const capPauseMs=260
export const cutRemaining=(elapsed:number,burn:number)=>burn-elapsed
export function fuseHeight(elapsed:number,burn:number,split:number){
  return clamp(split+(1-split)*cutRemaining(elapsed,burn)/burn)
}

export type Move={at:number,duration:number,left:number}
export type Action={at:number,id:number,slot:number,type:'lean'|'dud'|'tease'|'sweep'|'ignite',pause?:number}
export function plan(l:Level,assist:number,first:boolean,seed:number,wins=0){
  let state=seed
  function random(){
    state=(Math.imul(1664525,state)+1013904223)>>>0
    return state/4294967296
  }
  const pick=(n:number)=>Math.floor(random()*n)
  // Leave room for the next cut even when endless levels reach their time floor.
  const floor=(l.count===3?760:500)+40*(l.need-1-wins)
  const windowMs=l.ms*.8*(l.n>8?.93:1)*.92**wins
  const burn=Math.round(Math.max(floor,windowMs)*(1+.16*assist)/10)*10
  const spice=l.spice/(1+assist)
  const ignite=Math.round(l.n===1?2200+random()*1000:
    (l.swaps?2450:1450)+(l.n===3&&first?1000:0)+random()*1700+spice*700)
  const target=pick(l.count)
  const moves:Move[]=[]
  const slots=Array.from({length:l.count},(_,i)=>i)
  function swap(at:number,left:number,duration:number){
    moves.push({at,left,duration})
    ;[slots[left],slots[left+1]]=[slots[left+1],slots[left]]
  }
  const swaps=l.swaps===2?1+pick(2):l.swaps
  for(let i=0;i<swaps;i++)swap((ignite-400)*(i+1)/(swaps+1)-150,pick(2),250+110*random())
  const slot=slots.indexOf(target)
  const real=l.lights===l.count?slot:l.lights===2&&slot!==1?slot/2:pick(l.lights)
  const actions:Action[]=[]
  // Reserve room for a slow lid and a small pilot flame without moving ignition.
  const pause=l.n>1&&ignite>=2200&&random()<.3?160+pick(221):0
  const cueEnd=ignite-(pause?1220+pause:400)
  const beats=Math.max(1,Math.floor((cueEnd+20)/(750-spice*250)))
  let prev=''
  for(let i=0;i<beats;i++){
    const at=(i+1+(random()-.5)*.19)*cueEnd/(beats+.25)
    const chorus=l.lights>1&&((l.n===10&&first&&!i)||random()<.15+spice*.45)
    const id=pick(l.lights)
    const pool:Action['type'][]=l.n===1?['lean','dud','tease']:['lean','dud','tease','tease']
    if(l.count>1)pool.push('sweep')
    const options=pool.filter(x=>x!==prev)
    const type=l.n===2&&i===beats-1?'tease':options[pick(options.length)]
    prev=type
    for(let j=0;j<l.lights;j++)if(chorus||j===id)
      actions.push({at,id:j,slot:l.lights===l.count?j:chorus?j*2:pick(l.count),type:chorus?(i===0?'dud':'tease'):type})
  }
  if(l.count===2&&l.lights===1&&actions.length>=2)actions[1].slot=1-actions[0].slot
  actions.push({at:ignite,id:real,slot,type:'ignite',pause})
  if(l.swaps){
    const at=ignite+Math.max(120,burn*(.15+random()*.11))
    if(!(first&&l.n===5)&&random()<l.chase)
      swap(at,slot===1?pick(2):slot/2,190+random()*150)
    else if(slot!==1&&random()<l.decoy)swap(at,1-slot/2,260)
  }
  const guests:{at:number,side:number,id:number}[]=[]
  if(l.guests&&(first||random()<.55)){
    const side=pick(2)?1:-1,id=pick(3)
    guests.push({at:200,side,id})
    if(l.guests===2&&random()<.55)guests.push({at:650,side:-side,id:(id+1)%3})
  }
  return {seed,ignite,burn,target,moves,actions,guests}
}
export type Round=ReturnType<typeof plan>

// Query the same trajectory for input timestamps and rendered frames.
export function position(moves:Move[],id:number,t:number){
  let slot=id, depth=0
  for(const {at,left,duration} of moves){
    if(t<at-100)break
    if(slot!==left&&slot!==left+1)continue
    const dir=slot===left?1:-1
    if(t<at)return {slot:slot-dir*.05*Math.sin(Math.PI*(at-t)/100),depth}
    const p=smooth((t-at)/duration)
    slot+=dir*p
    if(p<1){depth=dir*Math.sin(Math.PI*p);break}
  }
  return {slot,depth}
}
