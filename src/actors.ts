import * as T from 'three'
import {clamp,smooth} from './levels.ts'

const mix=T.MathUtils.lerp
function arc(radius:number,start:number,end:number,thickness:number,color:number){
  const points=Array.from({length:15},(_,i)=>{
    const a=mix(start,end,i/14)*Math.PI
    return new T.Vector3(radius*Math.cos(a),radius*Math.sin(a),0)
  })
  return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),18,thickness,8),new T.MeshStandardMaterial({color}))
}

const glovePose=[[.69,-.24,.87],[.245,-.47,1.03],[.76,.49,.61]]

// Offset the gloves so the eyes stay clear as they move around each cheek.
export function idleHands(sec:number,color:number,scare:number){
  const phase=sec*(1.8+.19*color)+color*2.15
  const lift=(offset:number)=>mix(smooth(.5+.56*Math.sin(phase+offset)+.14*Math.sin(phase*1.8)),1,scare)
  return {left:lift(-.39),right:lift(.39)}
}

export function cheerPose(ms:number,cut:boolean,pair:boolean){
  const age=ms-(pair?(cut?105:315):205)
  const duration=pair?420:480
  const t=clamp(age/duration)
  const rise=(pair?(cut?.52:.46):.58)*4*t*(1-t)
  const land=Math.max(0,age-duration)
  const recoil=Math.sin(land*.023)*Math.exp(-land/135)*(1-smooth((land-190)/120))
  const windup=age<0?Math.sin(Math.PI*clamp(1+age/100)):0
  const roll=.49*rise-.105*windup-.135*recoil
  const blink=pair?0:smooth((ms-70)/60)*(1-smooth((ms-140)/60))
  // The short stub follows sooner. Landing sends the free end past vertical.
  let wick=0
  if(pair){
    const follow=clamp((age-(cut?52:82))/duration)
    const swing=(cut?.36:.245)*4*follow*(1-follow)
    const snap=Math.sin(land*.027)*Math.exp(-land/155)*(1-smooth((land-230)/170))
    wick=swing-(cut?.43:.34)*snap
  }
  return {rise,roll,blink,wick}
}

export function missPose(ms:number,cut:boolean){
  const t=ms-(cut?0:95)
  const cover=smooth((t-400)/215)*(1-smooth((t-1510)/330))
  const peek=smooth((t-1020)/235)
  const rub=smooth((ms-1250)/355)
  return {cover,peek,rub}
}

// Sample the same uneven bursts at the shell, middle and tip of the wick.
export function shudder(t:number,id:number){
  const beat=t*(5.8+.41*id)+id*2.2
  const strength=.18+.82*smooth(.48+.38*Math.sin(beat)+.29*Math.sin(t*9.1+id))
  const phase=t*(32+1.7*id)+.86*Math.sin(beat)+id*2.3
  return strength*(.78*Math.sin(phase)+.22*Math.sin(1.64*phase))
}

export function face(root:T.Object3D){
  const body=root.children[0],colored=root.children.length>1
  const shell=body.children[0] as T.Mesh<T.BufferGeometry,T.MeshPhysicalMaterial>
  shell.material=shell.material.clone()
  const paint=shell.material.color.clone(),coal=new T.Color(0x211c18)
  if(colored){
    paint.offsetHSL(0,.04,0).multiplyScalar(.72)
    shell.material.envMapIntensity=.56
  }
  const roughness=shell.material.roughness
  const handPose=new T.Vector3()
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
  return (sec:number,id:number,gaze:number,run:number,panic:number,joy:number,soot:number,selected:number,pair=false,flinch=0,relief=0,cut=false,up=0,gaspNow?:boolean,handsUp=0,handsHead=0,fear=0,fright=0,dazed=0,miss?:ReturnType<typeof missPose>,idle?:ReturnType<typeof idleHands>)=>{
    const stride=Math.sin(sec*39+id*Math.PI)
    const effort=Math.abs(run)
    const cheer=sec*(2.7+id*.24)+id*2.1
    const blink=Math.max(flinch,!colored&&joy>.7?0:Math.pow(Math.max(0,Math.sin(sec*(2.14+.085*id)+id*2.75)),104))
    const startled=idle?Math.min(idle.left,idle.right)*handsUp:0
    const cover=miss&&!soot?miss.cover:0
    const peek=miss?.peek??0
    const rub=dazed*(miss?.rub??0)
    body.children[1].visible=soot===0
    shell.material.color.copy(paint).lerp(coal,soot)
    shell.material.roughness=mix(roughness,.92,soot)
    shell.material.clearcoat=(colored?.78:.32)*(1-soot)
    smile.visible=colored&&joy>.16&&relief<.2
    smile.scale.set(joy*1.17,joy,1)
    eyes.forEach(({eye,white,pupil,lid,brow,happy,drop},i)=>{
      const side=i?1:-1
      const wide=panic*(1-soot)*(colored?1:.64)
      eye.position.x=side*((colored?.307:.347)+.037*wide)
      eye.scale.set((colored?1.1:1)+.3*wide+.05*selected*(1-relief),(colored?1.12:1)+.16*wide+.05*soot,1)
      happy.visible=colored&&joy>.44&&relief<.2
      white.visible=!happy.visible
      const hidden=cover*(side*gaze>0?1-peek:1)
      const shut=Math.max(blink,soot*.25,dazed*(i?.12:.22),hidden*.92)
      pupil.visible=!happy.visible&&shut<.48
      lid.visible=!happy.visible&&shut>.025
      lid.children[0].rotation.x=-1.55+3.08*shut
      // Keep the pupil on the convex eye surface. The inner eye converges
      // slightly; looking up stays visible even as the head leans inward.
      const focus=Math.tanh(gaze)
      const px=colored?(.074+.035*fright)*focus-.023*side:(pair?.068:.078)*focus-.015*side
      const py=colored?.113-.111*panic+up*(.026+.02*panic):.133-.025*Math.abs(focus)-.10*soot+.094*up
      const pz=colored?.113:.11*Math.sqrt(Math.max(0,1-(px/.225)**2-(py/.30)**2))
      if(!colored)pupil.rotation.set(-py*1.12,px*1.8,0)
      pupil.position.set(px+fear*.004*Math.sin(sec*25+id*1.3),py+fear*.006*Math.sin(sec*22+id*1.7),pz)
      pupil.scale.setScalar(colored?(relief>.2?.85:(.81-.62*panic)*(1-.36*soot)):
        ((pair?.84:.93)+.13*joy-.58*panic)*(1-.27*soot))
      if(brow){
        brow.position.y=.442+.06*wide+.035*joy+.055*startled+.055*fright*(Number(gaspNow===true)-hidden)
        brow.rotation.z=side*(.36*joy-.33-.15*wide-.14*relief+.2*startled)+fright*(.09*Math.sin(5*sec+id)+.13*dazed)
      }
      drop.visible=panic>.14&&soot===0&&joy<.1
      drop.scale.set(.035,.065,.035).multiplyScalar(panic)
      drop.position.y=.60-.12*((sec*1.6+i*.46+id)%1)
    })
    if(!colored)return
    const gasp=gaspNow??((id===2&&panic>.29)||(id===0&&panic>.73))
    teeth.visible=joy<.2&&relief<.2&&(soot===0||dazed>0)&&!gasp
    teeth.position.y=-.214-.053*panic+.013*fear*Math.sin(sec*39)
    open.visible=joy<.2&&relief<.2&&!teeth.visible
    open.scale.set(.076+.036*fright+.042*startled,.105+.044*fright+.038*startled+.027*Math.sin(sec*18),.06)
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
      if(idle){
        const lift=i?idle.right:idle.left
        const arc=Math.sin(Math.PI*lift)
        const weight=handsUp*(1-effort)
        handPose.set(side*(.21+.38*lift+.36*arc),-.48+1.17*lift,1.03-.42*lift-.17*arc)
        hand.position.lerp(handPose,weight)
        hand.rotation.z=mix(hand.rotation.z,-side*(.22+1.14*lift),weight)
      }else if(handsUp>0){
        hand.position.x=mix(hand.position.x,side*(.72+.15*fright+.09*relief),handsUp)
        hand.position.y=mix(hand.position.y,.34+.03*Math.sin(sec*29+i*2.2+id)+relief*(.22+.09*Math.sin(cheer*2+i)),handsUp)
        hand.position.z=mix(hand.position.z,.76,handsUp)
        hand.rotation.z=mix(hand.rotation.z,-side*.45,handsUp)
      }
      if(handsHead>0){
        hand.position.x=mix(hand.position.x,side*.34,handsHead)
        hand.position.y=mix(hand.position.y,.88+.025*Math.sin(sec*27+i*1.7+id),handsHead)
        hand.position.z=mix(hand.position.z,.46,handsHead)
        hand.rotation.z=mix(hand.rotation.z,-side*.9,handsHead)
      }
      if(fright>0){
        const clasp=fright*(1-handsUp)*(1-handsHead)*(1-dazed)
        hand.position.lerp(handPose.set(side*.18,-.47,1.02),clasp)
        if(cover){
          const lower=side*gaze>0?peek:0
          hand.position.lerp(handPose.set(side*.34,.12-.50*lower,1.16),cover)
        }
        if(dazed){
          const lift=i?rub:0
          hand.position.lerp(handPose.set(side*(.96-.5*lift),-.21+lift*(.78+.055*Math.sin(sec*9)),.37+.43*lift),dazed)
        }
      }
      if(fear>0){
        hand.position.x+=.012*Math.sin(sec*31+i*2.1+id)*fear
        hand.position.y+=.015*Math.sin(sec*37+i*1.4+id)*fear
      }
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
    const scale=Math.min(.995,width/4.42)
    return {scale,step:2.12*scale}
  }
  if(count===3){
    const scale=Math.min(.945,width/5.68)
    return {scale,step:1.67*scale}
  }
  return {scale:1.055,step:0}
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

// Stagger the takeoffs so the next group drops behind the departing group.
export function departure(ms:number,index:number){
  return clamp((ms-index*45)/425)**1.65
}

export function arrivalTime(index:number){
  return 375+index*60
}

// Local time is measured from the instant a new actor touches the floor.
export function arrival(ms:number){
  const drop=1-Math.max(0,Math.min(1,1+ms/470))**2
  const t=Math.max(0,ms)
  const bounce=.51*Math.sin(Math.PI*Math.min(1,t/245))+.13*Math.sin(Math.PI*Math.max(0,Math.min(1,(t-245)/145)))
  const squash=.24*Math.cos(t*.032)*Math.exp(-t/145)*smooth(1+ms/50)
  return {drop,bounce,squash}
}
