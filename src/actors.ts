import * as T from 'three'
import {smooth} from './levels.ts'

const mix=T.MathUtils.lerp
function arc(radius:number,start:number,end:number,thickness:number,color:number){
  const points=Array.from({length:15},(_,i)=>{
    const a=mix(start,end,i/14)*Math.PI
    return new T.Vector3(radius*Math.cos(a),radius*Math.sin(a),0)
  })
  return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),18,thickness,8),new T.MeshStandardMaterial({color}))
}

const glovePose=[[.69,-.24,.87],[.245,-.47,1.03],[.76,.49,.61]]

export function face(root:T.Object3D){
  const body=root.children[0],colored=root.children.length>1
  const shell=body.children[0] as T.Mesh<T.BufferGeometry,T.MeshPhysicalMaterial>
  shell.material=shell.material.clone()
  const paint=shell.material.color.clone().multiplyScalar(.8),coal=new T.Color(0x211c18)
  const roughness=shell.material.roughness
  const [leftHand,rightHand,teeth,open,grin]=body.children.slice(6,11)
  if(colored)grin.position.set(0,-.155,1.038)
  const smile=arc(.19,1.08,1.92,.036,0xffc58c)
  smile.position.set(0,-.06,1.036)
  body.add(smile)
  const eyes=body.children.slice(2,4).map((eye,i)=>{
    const [white,pupil,lid,,brow]=eye.children
    const happy=arc(.17,.13,.87,.039,colored?0x28172a:0xfff4dc)
    happy.position.set(0,-.08,.127)
    eye.add(happy)
    const drop=new T.Mesh(new T.SphereGeometry(1,10,8),new T.MeshStandardMaterial({color:0xb5f8fc,roughness:.2}))
    drop.position.set((i?1:-1)*.58,.58,.68)
    body.add(drop)
    return {eye,white,pupil,lid,brow,happy,drop}
  })
  return (sec:number,id:number,gaze:number,run:number,panic:number,joy:number,soot:number,selected:number,pair=false,flinch=0,relief=0,cut=false)=>{
    const stride=Math.sin(sec*39+id*Math.PI)
    const effort=Math.abs(run)
    const cheer=sec*(2.7+id*.24)+id*2.1
    const blink=Math.max(flinch,Math.pow(Math.max(0,Math.sin(sec*(2.14+.085*id)+id*2.75)),104))
    body.children[1].visible=soot===0
    shell.material.color.copy(paint).lerp(coal,soot)
    shell.material.roughness=mix(roughness,.92,soot)
    shell.material.clearcoat=(colored?1:pair?.79:.55)*(1-soot)
    smile.visible=joy>.16&&relief<.2
    smile.scale.set(joy*1.17,joy,1)
    eyes.forEach(({eye,white,pupil,lid,brow,happy,drop},i)=>{
      const side=i?1:-1
      const wide=panic*(1-soot)*(pair?.38:1)
      eye.position.x=side*((colored?.307:.347)+.037*wide)
      eye.scale.set((colored?1.1:1)+.3*wide+.05*selected*(1-relief),(colored?1.12:1)+.16*wide+.05*soot,1)
      happy.visible=joy>.44&&relief<.2
      white.visible=!happy.visible
      pupil.visible=!happy.visible&&blink<.38
      const shut=Math.max(blink,soot*.25)
      lid.visible=!happy.visible&&shut>.025
      lid.children[0].rotation.x=-1.55+3.08*shut
      // Keep the pupil on the convex eye surface. The inner eye converges
      // slightly; looking up stays visible even as the head leans inward.
      const focus=Math.tanh(gaze)
      const px=pair?.057*focus-.021*side:colored?.074*focus-.023*side:.044*focus
      const py=pair?.147-.022*Math.abs(focus)-.134*soot-.016*panic:.113-.111*panic
      const pz=pair?.11*Math.sqrt(1-(px/.225)**2-(py/.30)**2):.113
      pupil.position.set(px,py,pz)
      pupil.scale.setScalar(relief>.2?.85:pair?(.81-.42*panic)*(1-.62*soot):(colored?.81-.62*panic:.94-.73*panic)*(1-.36*soot))
      if(brow){
        brow.position.y=.442+.06*wide+.035*joy
        brow.rotation.z=side*(.36*joy-.33-.15*wide-.14*relief)
      }
      drop.visible=panic>.14&&soot===0&&joy<.1
      drop.scale.set(.035,.065,.035).multiplyScalar(panic)
      drop.position.y=.60-.12*((sec*1.6+i*.46+id)%1)
    })
    if(!colored)return
    const gasp=(id===2&&panic>.29)||(id===0&&panic>.73)
    teeth.visible=joy<.2&&relief<.2&&soot===0&&!gasp
    teeth.position.y=-.214-.053*panic
    open.visible=joy<.2&&relief<.2&&!teeth.visible
    open.scale.set(.076,.105+.027*Math.sin(sec*18),.06)
    open.position.z=1.01
    grin.visible=relief>=.2
    grin.scale.set(1.06,relief*(.94+.07*Math.sin(cheer)),1)
    const stroll=sec*3+id
    const worry=(1-joy)*(1-effort)*(1-soot)
    const [reach,restY,forward]=glovePose[id]
    for(let i=0;i<2;i++){
      const hand=i?rightHand:leftHand,shoe=root.children[i+1]
      const side=i?1:-1,phase=stride*side
      const lift=Math.max(0,Math.cos(sec*39+id*Math.PI)*side)
      shoe.position.set(side*.25+phase*.28*effort,.064+.21*lift*effort,.31+.12*phase*run)
      shoe.rotation.set(-.52*phase*run,side*.15+run*.6,.33*phase*effort)
      // Red cups its cheeks, blue clasps its gloves, purple shields its head.
      const height=restY+.058*Math.sin(stroll+i)+panic*.064
      hand.position.set(side*mix(.9,reach,worry)-.20*phase*effort,
        mix(-.22,height,worry)+.42*phase*run+joy*(.93+.13*Math.sin(sec*19+i)),
        mix(.48,forward,worry)+.29*effort)
      if(relief>0){
        const wave=Math.sin(cheer+i*1.1)
        hand.position.x=mix(hand.position.x,side*(cut?.39+.035*wave:.99),relief)
        hand.position.y=mix(hand.position.y,cut?-.54+.07*wave:-.25+.13*wave,relief)
        hand.position.z=mix(hand.position.z,cut?.94:.46,relief)
      }
      hand.rotation.z=-side*(worry*(id===2?1.13:.42)+joy*1.6*(1-relief))
    }
  }
}

// A critically damped spring preserves angular velocity through reversals.
export class ScissorMotion {
  x=0
  speed=0
  update(target:number,dt:number,rate=30){
    const delta=this.x-target
    const decay=Math.exp(-rate*dt)
    const offset=(this.speed+rate*delta)*dt
    this.x=target+(delta+offset)*decay
    this.speed=(this.speed-rate*offset)*decay
    return this.x
  }
}

// The pair shares a close-up. The trio needs room for its arms and running steps.
export function formation(count:number,width:number){
  if(count===2){
    const scale=Math.min(.965,width/4.55)
    return {scale,step:2.12*scale}
  }
  if(count===3){
    const scale=Math.min(.92,width/5.81)
    return {scale,step:1.67*scale}
  }
  return {scale:1,step:0}
}

// A short hesitation on the first side and a pause in the middle make the
// demonstration readable without committing a selection.
const pairBeats=[[0,0],[.3,0],[.7,1],[.91,1],[1.12,.73],[1.33,1],
  [1.48,1],[2.06,-1],[2.43,-1],[2.81,0],[2.84,0]]
const trioBeats=[[0,0],[.45,1],[1.23,1],[1.87,0],[2.67,0],[3.29,-1],
  [4.08,-1],[4.71,0],[5.68,0]]
export function demoAim(count:number,seconds:number){
  if(count===1)return 0
  const beats=count===2?pairBeats:trioBeats
  const time=seconds%beats[beats.length-1][0]
  for(let i=1;i<beats.length;i++){
    const [end,x]=beats[i]
    if(time>end)continue
    const [start,from]=beats[i-1]
    return mix(from,x,smooth((time-start)/(end-start)))
  }
  return 0
}

// Local time is measured from the instant a new actor touches the floor.
export function arrival(ms:number){
  const drop=1-Math.max(0,Math.min(1,1+ms/470))**2
  const t=Math.max(0,ms)
  const bounce=.51*Math.sin(Math.PI*Math.min(1,t/245))+.13*Math.sin(Math.PI*Math.max(0,Math.min(1,(t-245)/145)))
  const squash=.24*Math.cos(t*.032)*Math.exp(-t/145)*smooth(1+ms/50)
  return {drop,bounce,squash}
}
