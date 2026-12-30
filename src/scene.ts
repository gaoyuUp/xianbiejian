import * as T from 'three'
import {library,load,first} from './models.ts'
import {arrival,demoAim,face,idleHands,formation,missPose,cheerPose,shudder,ScissorMotion,departure,arrivalTime} from './actors.ts'
import {stage} from './stage.ts'
import {Effects,flame,explosion,fuelWindow,fuseSpark} from './effects.ts'
import {rope} from './rope.ts'
import {FuelMotion,gesture,idleCue,pairYaw} from './lighter.ts'
import {capPauseMs,clamp,fuseHeight,fuseTailMs,position,smooth,type Round,type Action} from './levels.ts'
import {settleMs,type Game} from './game.ts'
import {goal as challengeGoal} from './results.ts'
import type {Sound} from './audio.ts'

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const standingZ=.4
const names=['duck','crab','toast']
export async function setup(canvas:HTMLCanvasElement,sound:Sound,progress:(fraction:number)=>void){
  const startup=load(first,progress)
  const {scene,camera,renderer,key,dim,map,glow,lowerQuality,resize,resolution,viewport}=stage(canvas)
  await startup
  function actor(name:string){
    const gltf=library.get(name)!
    const model=gltf.scene.clone()
    model.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=true})
    scene.add(model)
    const mixer=new T.AnimationMixer(model)
    if(gltf.animations.length)mixer.clipAction(gltf.animations[0]).play()
    return {model,root:model.children[0],mixer}
  }
  const scissors=actor('scissors')
  const blades=scissors.root.children[0]
  const restPitch=blades.rotation.x
  const guests:ReturnType<typeof actor>[]=[]
  const signs:ReturnType<typeof actor>[]=[]
  function makeBomb(name:string){
    const a=actor(name)
    const body=a.root.children[0]
    if(name==='cartoon-bomb'){
      const shell=(body.children[0] as T.Mesh<T.BufferGeometry,T.MeshPhysicalMaterial>).material
      shell.color.set(0x000f12)
      shell.specularIntensity=.16
    }
    const animate=face(a.root)
    const shadow=new T.Mesh(new T.PlaneGeometry(4.4,4.4),new T.MeshBasicMaterial({
      color:0x001b23,map,transparent:true,depthWrite:false
    }))
    shadow.rotation.x=-Math.PI/2
    scene.add(shadow)
    return {...a,body,animate,shadow}
  }
  const bombs=[makeBomb('cartoon-bomb'),makeBomb('cartoon-bomb')]
  function makeRope(name:string){
    const a=rope(library.get(name)!.scene.children[0].children[0] as T.Mesh)
    scene.add(a.mesh,a.fibers,a.piece)
    return a
  }
  const ropes=[makeRope('fuse')]
  const departing:ReturnType<typeof ropes[number]['copyStanding']>[]=[]
  function rememberCast(count:number){
    for(let i=0;i<count;i++){
      const rope=ropes[i]
      if(!departing[i]){
        departing[i]=rope.copyStanding()
        scene.add(departing[i].mesh,departing[i].fibers)
      }
      const out=departing[i]
      for(const key of Object.keys(rope.uniform) as (keyof typeof rope.uniform)[]){
        out.uniform[key].value=rope.uniform[key].value
      }
      out.start.copy(bombs[(count===3?2:0)+i].model.position)
      out.mesh.scale.copy(rope.mesh.scale)
      out.fibers.scale.copy(rope.fibers.scale)
      out.offset.copy(rope.fibers.position).sub(rope.mesh.position)
    }
  }
  function makeLight(name:string){
    const a=actor(name)
    const fire=flame()
    const fuel=fuelWindow()
    a.model.add(fuel)
    // The GLB has a front-only gauge and vents. Fit the reverse face for the half-turn.
    const back=new T.Group()
    if(name==='lighter'){
      const gauge=fuel.clone()
      gauge.position.z*=-1
      gauge.rotation.y=Math.PI
      back.add(gauge)
      for(const part of a.root.children){
        if(!(part instanceof T.Mesh)||part.position.z<=.15)continue
        const detail=part.clone()
        detail.position.z*=-1
        detail.rotation.y=Math.PI
        back.add(detail)
      }
      a.model.add(back)
    }
    fire.position.set(-.1,0,0)
    const aura=new T.Sprite(new T.SpriteMaterial({map,color:0xff962b,blending:T.AdditiveBlending,depthWrite:false}))
    aura.position.set(-.1,.26,0)
    a.model.add(fire,aura)
    return {...a,fire,aura,fuel,back,liquid:new FuelMotion(),wheel:a.root.children.find(o=>o.children.length===3&&o.position.x>.2)!,lid:a.root.children.find(o=>o.children.length===1&&o.position.x>.4)!}
  }
  const lights=[makeLight('lighter')]
  function prepare(g:Game){
    const l=g.level
    if(g.over||l.count===3){
      bombs[4]??=makeBomb('bomb-purple')
      bombs[2]??=makeBomb('bomb-red')
      bombs[3]??=makeBomb('bomb-blue')
    }
    if(g.over)return
    if(l.count===3)ropes[2]??=makeRope('fuse-purple')
    if(l.count>=2)ropes[1]??=makeRope('fuse-blue')
    if(l.lights>=2)lights[1]??=makeLight('lighter-pink')
    if(l.lights===3)lights[2]??=makeLight('lighter-sky')
    if(l.guests&&!guests.length){
      guests.push(...names.map(n=>actor('guest-'+n)))
      signs.push(actor('sign'),actor('sign-left'))
    }
  }
  const fx=new Effects(scene,map)
  const spark=fuseSpark()
  const halo=new T.Sprite(new T.SpriteMaterial({map,color:0xff9520,opacity:.55,blending:T.AdditiveBlending,depthWrite:false}))
  scene.add(spark,halo)
  const ember=spark.clone(),coalGlow=halo.clone()
  const emberLight=new T.PointLight(0xff8225,0,2.8)
  scene.add(ember,coalGlow,emberLight)
  const blast=explosion(scene)
  const spring=new ScissorMotion()
  const center=vec()
  const cutPositions=[0,0,0]
  const cutDepth=[0,0,0]
  let last=performance.now(),slow=0,zoom=1,framing=0,lastBeat=0,oldSelection=-1
  let lastRound:Round|null=null,previous=-Infinity,previousEnd=-Infinity,contact=false
  let lastEntry:Game['entry']=null,previousAge=-Infinity
  let idleSince=0,demoLevel=0
  let idle:Action|null=null,turn=0,previousIdle=0
  let lampYaw=0,startYaw=0,firstCue:Action|undefined
  let trioGlancePair:number[]|null=null,trioGlanceStart=0,trioGlanceUntil=0,trioNextGlance=0
  const lampX=[0,0,0]
  let startle=-10000,force=0,source=0,focusX=0
  // Use the live models for both the result screen and the 4:5 score card.
  let overSince=0,record=false
  function lineup(time:number,poster=false){
    const sec=reduced.matches?1:time/1000
    const compact=viewport.height<540
    const inset=poster?0:viewport.bottom
    const size=(record?Math.min(1.34,camera.aspect*1.86):Math.min(1.1,camera.aspect*1.68))*(1-inset)
    camera.position.set(0,6,5/Math.tan(Math.PI*25/360))
    camera.lookAt(0,poster?3.48:(compact?3.06:camera.aspect<.52?3.08:3.28)-inset*8,0)
    camera.zoom=1
    camera.updateProjectionMatrix()
    dim.value=.84
    key.intensity=2.15
    scene.environmentIntensity=.7
    glow.intensity=emberLight.intensity=0
    blast(-1,center,1,true)
    scissors.model.visible=ember.visible=coalGlow.visible=spark.visible=halo.visible=false
    for(const a of [...lights,...guests,...signs])a.model.visible=false
    for(const a of ropes)a.mesh.visible=a.fibers.visible=a.piece.visible=false
    bombs.forEach(b=>b.model.visible=b.shadow.visible=false)
    fx.mesh.visible=fx.sparks.visible=false
    fx.smoke.forEach(s=>s.visible=false)
    const order=record?[4,2,3]:[0,4,1]
    for(const [i,index] of order.entries()){
      const {model,body,animate,shadow}=bombs[index]
      model.visible=shadow.visible=true
      const middle=i===1
      const x=record?(i-1)*size*1.61:(i-1)*size*1.84+(middle?.22*Math.sin(sec*2.6):0)
      const z=record?(middle?.3:0):middle?-1.06:.2
      const moving=!poster&&!reduced.matches
      const bounce=arrival(time-310-75*i)
      const beat=clamp(((time-920-i*140)%2450)/395)
      const jump=record&&moving?1.34*beat*(1-beat):0
      const drop=moving?bounce.drop*3+bounce.bounce+jump:0
      const squash=moving?bounce.squash:0
      const s=size*(record?(middle?1.04:1):(middle?1.35:1))
      model.scale.set(s*(1+squash),s*(1-squash),s)
      model.position.set(x,drop,z)
      const gaze=Math.sin(sec*2.3+i*1.4)
      if(record){
        body.rotation.set(-.06,.05*gaze,.06*Math.sin(sec*3+i*2)+(i-1)*jump*.27)
        animate(sec,index-2,gaze*.35,0,0,1,0,0,false,0,1,false,0,false,1)
      }else{
        body.rotation.set(-.07,.12*gaze,(i-1)*.13+.095*Math.sin(sec*2+i))
        animate(sec,i===1?2:0,gaze,0,middle?.24:i===0?.94:.56,0,0,0,!middle,i===2?.34:0)
      }
      shadow.position.set(x,.008,z)
      shadow.scale.setScalar(size*1.1)
      shadow.material.opacity=.8/(1+drop)
    }
    renderer.render(scene,camera)
  }
  function portrait(){
    const card=document.createElement('canvas')
    card.width=960
    card.height=1200
    try{
      renderer.setDrawingBufferSize(card.width,card.height,1)
      renderer.getDrawingBufferSize(resolution.value)
      camera.aspect=card.width/card.height
      lineup(1180,true)
      card.getContext('2d')!.drawImage(canvas,0,0)
    }finally{
      resize()
      lineup(1180)
    }
    return card
  }
  function render(g:Game,now:number,warmup=false){
    prepare(g)
    if(g.over){
      if(!overSince){overSince=now;record=g.celebrates(challengeGoal)}
      lineup(now-overSince)
      return 0
    }
    overSince=0
    fx.mesh.visible=fx.sparks.visible=scissors.model.visible=true
    const dt=Math.max(0,Math.min(.06,(now-last)/1000))
    last=now
    if(dt>.039)slow++
    else slow=Math.max(0,slow-1)
    if(slow>45){lowerQuality();slow=0}
    const still=fx.reduced=reduced.matches
    const sec=now/1000, sway=still?0:Math.sin(sec*2.1)
    const l=g.level,r=g.round,n=l.count
    const t=g.time(now),end=g.result?Math.max(0,now-g.ended):-Infinity
    if(r!==lastRound){lastRound=r;previous=-Infinity;previousEnd=-Infinity;contact=false}
    const won=g.result==='cut',early=g.result==='early'
    const pairEmpty=n===2&&(early||g.result==='none')
    const explodeAt=g.explodeAt
    const blastTime=end-explodeAt
    const boom=contact&&blastTime>=0
    const elapsed=r?(g.failed?r.burn+end-g.blastDelay:t-r.ignite):-Infinity
    const burning=elapsed>=0&&!boom&&!won
    const atCap=contact&&!boom
    const swell=still?0:burning?smooth(elapsed/165)*.045+(atCap?.048*smooth(1+blastTime/capPauseMs):0):
      boom?.093*(1-smooth(blastTime/210)):won?.045*smooth(elapsed/165)*(1-smooth(end/145)):0
    const flash=boom?1-clamp(blastTime/310):0
    const kick=boom?Math.sin(Math.PI*clamp(blastTime/670)):0
    const bright=burning?1-clamp(elapsed/170):0
    const wrongTrio=n===3&&g.failed&&g.cutId>=0
    const snipDelay=g.result==='held'?(g.lateMs||Infinity):0
    const snipAge=end-snipDelay
    const charred=boom?smooth(blastTime/210)*(wrongTrio?.18:1):0
    const mid=(n-1)/2
    const waiting=g.down===null
    if(waiting&&demoLevel!==l.n){
      idleSince=now
      idle=null
    }
    demoLevel=waiting?l.n:0
    const demoTime=(now-idleSince)/1000
    const idleMix=g.down===null?1:1-smooth((now-g.down)/225)
    const play=still?0:idleMix
    const manualAim=n===3?g.aimAt(now):n===2&&g.selected>=0?g.selected*2-1:pairEmpty?-smooth(end/125):0
    const aimTarget=waiting&&!still?demoAim(n,demoTime):manualAim
    const align=g.cutId<0?0:smooth(snipAge/42)
    const aim=T.MathUtils.lerp(spring.update(aimTarget,dt,n===3?40:30),aimTarget,align)
    if(g.selected!==oldSelection&&g.down!==null&&!g.result&&n>1)sound.play('slide')
    oldSelection=g.selected
    const motion=still?0:1
    const retryFade=g.retryAt===null?0:smooth((now-g.retryAt-100)/200)*motion
    const entry=g.entry
    const outgoing=still?0:entry?.outgoing??0
    if(entry!==lastEntry){
      if(outgoing)rememberCast(outgoing)
      lastEntry=entry
      previousAge=-Infinity
    }
    const age=entry?now-entry.at:Infinity
    const passed=(ms:number)=>previousAge<ms&&age>=ms&&age-ms<180
    const dropping=entry&&entry.keep<n
    const chase=g.chaseCut!==null
    const settling=won?smooth((end-g.settleAt)/settleMs):0
    const regrowth=g.regrowth(now)
    const blackWin=n<3&&won,trioWin=n===3&&won
    const celebrate=trioWin?smooth((end-90)/310)*(1-settling):0
    const pose=chase?smooth((end-42)/175)*(1-settling):0
    const exit=g.replaceCast?motion*smooth((end-g.cutDuration+270)/294):0
    const compact=viewport.height<480
    const room=g.failed?smooth((blastTime-600)/560):0
    const distance=n===3?1.14:n===2?.5:0
    framing+=(distance+room*(compact?.6:.4)-framing)*(1-Math.exp(-dt*10))
    // Reserve the phone inset at the bottom without pushing the lighter into the HUD.
    const height=Math.max(((n===1?10.85:10.68)+framing)/(1-viewport.bottom),3.98/camera.aspect)
    const width=height*camera.aspect
    const {scale,step}=formation(n,width)
    const xAt=(slot:number)=>(slot-(n-1)/2)*step
    const stance=n===3?1.48:standingZ
    // Move the camera along its viewing axis from the press to ignition.
    const push=g.down===null?0:smooth((t+300)/((r?.ignite??2200)+300))
    const goal=g.result&&(!burning||early)?.975:1+push*(n===1?.085:.07)
    zoom+=((still?1:goal)-zoom)*(1-Math.exp(-dt*(g.result?5:10)))
    const shake=(flash*.19+bright*.045)*motion
    const focusY=(n===1?4.22:3.97)+.2*Math.max(0,framing-.5)-.36*room-height*viewport.bottom*.5
    const distanceZ=height/2/Math.tan(Math.PI*25/360)
    camera.position.set(sway*.11+shake*Math.sin(now),focusY+(6-focusY)/zoom+shake*Math.cos(now),distanceZ/zoom)
    camera.lookAt(.035*sway,focusY,0)
    camera.updateProjectionMatrix()
    key.intensity=burning?.91:2.6-charred*1.82
    scene.environmentIntensity=burning?.20:.92-.71*charred
    dim.value=(burning?.36:1)+motion*(flash*.53+bright*.12)
    // Make room for the lighters beside the wicks without stretching them on press.
    const fullRow=n>1&&l.lights===n
    const top=n===1?7.26:fullRow?(n===2?6.72:6.08):n===2?7:6.56
    const bladeSize=n===1?.91:Math.min(n===3?.633:.72,width/(n===3?8.35:7.2))
    // Clear the cap even with both handles pointing straight down.
    const cutY=n===1?3.02:n===2?2.77:1.61*scale+2.12*bladeSize+.14
    const demo=g.demoSwaps(now,!still)
    const moves=demo.length?demo:r?.moves??[]
    const roundTime=g.motionTime(now)
    const moveTime=demo.length?now:roundTime
    const movingTarget=r?position(r.moves,r.target,roundTime):null
    const targetSlot=movingTarget?.slot??0
    const blastX=r?xAt(targetSlot):0
    const frontSign=elapsed>=0&&movingTarget&&movingTarget.depth<0?-1:1
    const at=(ms:number)=>previous<ms&&t>=ms
    const after=(ms:number)=>previousEnd<ms&&end>=ms
    const moveAt=demo.length?(ms:number)=>previousIdle<ms&&now>=ms&&now-ms<100:at
    for(const m of moves){
      // Demo shuffles ride on the lighter's own scare sound instead of a whoosh.
      if(!demo.length&&moveAt(m.at-100))sound.play('swap')
      for(let step=0;step<3;step++)if(moveAt(m.at+step*m.duration/3))sound.play('step')
      if(moveAt(m.at+m.duration))sound.play('land')
    }
    if(r){
      if(at(r.ignite)||early&&after(g.blastDelay-r.burn))sound.play('ignite')
      if(boom&&after(explodeAt))sound.play('boom')
      if(after(explodeAt+390))sound.play('hiss')
      if(after(snipDelay)&&!boom)sound.play(early||pairEmpty?'empty':'snip')
      if(after(0)&&!won&&!early)sound.play('fail')
      if(won&&after(55)){
        sound.play(g.cleared?l.kind==='boss'?'boss':'clear':'win')
        if(g.cleared)for(const side of [-1,1])
          fx.burst(vec(side*Math.min(width*.46,3),1.1,1.6),'paper',l.kind==='boss'?86:48)
      }
      if(g.lives===1&&!g.result&&now-lastBeat>820){lastBeat=now;sound.play('beat')}
    }
    let sizzling=(burning&&!atCap)||(won&&end<42)
    if((g.waitingForHold&&after(g.settleAt))||(entry?.changed&&entry.regrow>=0&&passed(90)))sound.play('grow')
    const singlePair=n===2&&l.lights===1
    const lampScale=n===1?1:Math.min(singlePair?.96:.76,width/(l.lights*2.95))
    if(r){
      idle=null
    }else if(g.down===null&&(!idle||now>idle.at+580)){
      idle=idleCue(l,now,turn++)
    }
    const cueTime=r?t:now
    const cues=r?r.actions:idle?[idle]:[]
    if(singlePair){
      if(firstCue!==cues[0]){firstCue=cues[0];startYaw=lampYaw}
      lampYaw=pairYaw(cues,cueTime,startYaw)
      if(early)lampYaw=T.MathUtils.lerp(lampYaw,-Math.PI*targetSlot,smooth((end-310)/230))
    }else{lampYaw=startYaw=0;firstCue=undefined}
    const fade=r?1:g.down===null?1:1-smooth((now-g.down)/275)
    const cueAt=(ms:number)=>r?!g.result&&at(ms):g.down===null&&previousIdle<ms&&now>=ms&&now-ms<180
    let gaze=0,attention=-1
    lights.forEach(({model,lid,fire,aura,wheel,fuel,back,liquid},i)=>{
      model.visible=i<l.lights
      if(!model.visible)return
      const phase=sec*2.3+i*1.63
      const mirror=l.lights>1&&i===l.lights-1
      const facing=singlePair?Math.cos(lampYaw):mirror?-1:1
      back.visible=singlePair
      const rest=l.lights===1?(n===1?1.55:n===3?step*.48:0):
        fullRow?xAt(i)+(mirror?1:-1)*lampScale*1.12:(i-.5)*step
      let x=rest+motion*.056*Math.cos(phase*.81)
      let y=(n===1?7.55:7.65)-(n===3 ? .5 : 0)+motion*.082*Math.sin(phase)
      let angle=motion*(.095*Math.sin(phase*.86)+.055*Math.sin(phase*1.6))
      if(n>1){
        if(singlePair){
          y=top+.32-.52*idleMix+.055*motion*Math.cos(phase)
          angle+=motion*(.29*Math.sin(phase*.68)-.12*Math.cos(phase*.39))
          x-=.77*Math.sin(angle)
        }else{
          y-=fullRow?.1+.64*idleMix:.94
          if(l.lights===1)angle-=play*(.25+.13*Math.sin(phase*.66))
        }
      }
      let open=1.86+motion*.085*Math.sin(phase+.5),flick=0,spin=0,weight=0
      let strike=false,puff=false
      for(const a of cues){
        const leadAt=a.at-(a.pause??0)
        if(i!==a.id||cueTime<leadAt-(a.pause?750:515)||cueTime>a.at+470)continue
        const m=gesture(a,cueTime)
        const real=a.type==='ignite'
        const dir=xAt(a.slot)>0?-1:1
        const reach=m.reach*fade
        const feint=singlePair&&!real
        const offset=l.lights===3?.24:feint?.62:m.offset
        const sweep=a.type==='sweep'?Math.sin((cueTime-a.at)/136)*step*(l.lights===3||singlePair?.12:.52):0
        const nozzle=-.1*facing
        const goal=xAt(a.slot)+dir*(offset*lampScale+sweep)-nozzle*lampScale
        x+=(goal-x)*reach+motion*dir*m.recoil*fade
        y+=((real?top-.36*lampScale:top+.08)-y)*reach+motion*m.lift*fade
        angle+=(dir*m.tilt*(feint?.63:1)-angle*reach)*fade
        const keepOpen=singlePair&&!a.pause
        open+=fade*(keepOpen?motion*(.12*m.spring-.1*m.snap):-1.84*m.shut+motion*(.51*m.spring-.17*m.snap))
        spin+=m.snap*fade
        weight=Math.max(weight,reach)
        flick=Math.max(flick,m.flame*fade)
        if(!keepOpen&&cueAt(leadAt-(a.pause?190:340)))sound.play('lid')
        if(cueAt(leadAt-105)){
          if(!real){startle=now;force=m.shock;source=a.slot}
          strike=a.type!=='lean'
          if(strike)sound.play(real||a.type==='tease'?'strike':'dud')
          if(!r&&!still)g.scareSwap(now)
        }
        if(real||a.type==='tease'){
          if(cueAt(leadAt-(a.pause?91:89)))sound.play('flame')
          if(cueAt(a.at+m.off))puff=true
        }
      }
      if(n>1){
        const reveal=singlePair?smooth((demoTime%5.68-1.08)/.32)*(1-smooth((demoTime%5.68-4.86)/.36)):Number(l.lights!==n)
        open*=1-idleMix*(1-Math.max(reveal,smooth(weight*1.8)))
      }
      if(n===1){
        // Keep the lower corner of the case in frame as it swings out.
        const span=1.66*Math.sin(Math.max(0,angle))+.47*Math.cos(angle)
        const lidAngle=angle-open
        const lidEdge=.44*Math.cos(angle)+.36*Math.sin(angle)+.88*Math.max(0,-Math.cos(lidAngle))+.49*Math.abs(Math.sin(lidAngle))
        x=Math.min(x,width*.47/zoom-Math.max(span,lidEdge))
      }
      const withdraw=smooth(end/300)
      if(g.result){
        x=T.MathUtils.lerp(x,rest,withdraw)
        open=T.MathUtils.lerp(open,1.86,withdraw)
        flick*=1-smooth(end/85)
        spin*=1-withdraw
        y=T.MathUtils.lerp(y,7.65-(n===3 ? .5 : 0),withdraw)
        angle*=1-withdraw
      }
      if(n>1){
        const limit=width*.46/zoom
        const edge=limit-.62*lampScale
        x=T.MathUtils.clamp(x,-edge+.94*lampScale*Math.max(0,-facing),edge-.94*lampScale*Math.max(0,facing))
      }
      if(early&&r&&i===r.actions.at(-1)!.id){
        const dir=targetSlot>mid?-1:1
        const beat=end<261?96:end<427?261:427
        const knock=Math.sin(Math.PI*clamp((end-beat)/112))*motion
        spin+=knock
        angle+=dir*.105*knock
        y+=.115*knock
        open-=.38*knock
        const reach=smooth((end-468)/400)*(1-smooth((end-970)/310))
        x=T.MathUtils.lerp(x,xAt(targetSlot)+dir*.17,reach)
        y=T.MathUtils.lerp(y,top-.34*lampScale,reach)
        angle+=dir*reach*.47
        flick=smooth((end-805)/52)*(1-smooth((end-950)/80))
        if(after(805)){sound.play('strike');sound.play('flame');strike=true}
      }
      if(won)open*=1-smooth((end-310)/310)*(1-settling)
      if(entry?.changed||dropping)y+=motion*(entry?.keep===n?2.6:5)*(1-smooth((age-(outgoing?235:75))/460))
      if(g.cleared&&!g.replaceCast)y+=motion*2.6*smooth((end-g.cutDuration+340)/340)
      if(chase)y+=motion*5.6*smooth(end/300)*(1-smooth((end-g.settleAt)/455))
      y+=exit*6
      y+=motion*kick*2.2
      angle+=motion*kick*1.3
      lampX[i]=x
      model.position.set(x,y,.17+i*.14)
      const drift=-.13+motion*.14*Math.sin(phase*.67)
      model.rotation.set(-.04+.09*spin,lampYaw+drift,angle,singlePair?'ZXY':'XYZ')
      model.scale.set(mirror?-lampScale:lampScale,lampScale,lampScale)
      const sign=mirror?-1:1
      const wave=liquid.update(x+.8*lampScale*Math.sin(angle),dt)
      fuel.material.uniforms.tilt.value=angle*sign
      fuel.material.uniforms.wave.value=still?0:wave*sign
      fuel.material.uniforms.light.value=1-.39*charred-.14*Number(burning)
      lid.rotation.z=-Math.max(0,open)
      wheel.rotation.z=-spin*2.6
      fire.visible=aura.visible=flick>.01
      aura.scale.setScalar(1.12+.15*Math.sin(phase*14))
      aura.material.opacity=flick*.59
      fire.scale.x=.65+.35*flick
      fire.rotation.z=-angle*.28*(singlePair?facing:1)+motion*.09*Math.sin(phase*13)
      fire.material.uniforms.clock.value=sec+i
      fire.scale.y=flick*(1.10+motion*Math.sin(now*.034)*.13)
      if(strike){
        const p=fire.getWorldPosition(vec())
        fx.burst(p,'spark',9)
        fx.burst(p,'smoke',2)
      }
      if(puff)fx.burst(fire.getWorldPosition(vec()),'smoke',3)
      if(weight>attention){gaze=x;attention=weight}
    })
    if(n>1&&l.lights>1&&attention<.05)gaze=0
    const follow=burning?xAt(targetSlot):gaze
    focusX+=(follow-focusX)*(1-Math.exp(-dt*14))
    // Idle trio: mostly peeking up at the lighters, with quick side glances at each other.
    const idleTrio=play>0&&n===3&&g.down===null&&!r&&!g.result&&!g.over
    if(idleTrio&&now>=trioNextGlance){
      trioNextGlance=now+900+Math.random()*1000
      const pairs=[[0,1],[1,2],[0,2]]
      trioGlancePair=pairs[Math.floor(Math.random()*pairs.length)]
      trioGlanceStart=now
      trioGlanceUntil=now+340+Math.random()*210
    }
    if(!idleTrio||now>=trioGlanceUntil)trioGlancePair=null
    const trioFail=g.failed&&n===3
    previousIdle=now
    guests.forEach(a=>a.model.visible=false)
    signs.forEach(a=>a.model.visible=false)
    for(const a of r?.guests??[]){
      const age=t-a.at+Math.max(0,end)
      if(age<0||age>1550)continue
      const guest=guests[a.id],sign=signs[a.side===1?1:0]
      const p=smooth(age/360)*(1-smooth((age-1120)/430))
      const x=a.side*(Math.min(width/2,4.4)+1-2.05*p)
      guest.model.visible=true
      guest.model.position.set(x,4.5+.18*Math.sin(age*.009),.75)
      guest.model.scale.setScalar(.68)
      guest.mixer.setTime(age/1000)
      sign.model.visible=age>260
      sign.model.position.set(x,guest.model.position.y+.95,.6)
      sign.model.scale.setScalar(.63*smooth((age-260)/200))
      sign.model.rotation.z=.17*Math.sin(age*.01)
      if(at(a.at+260)){sound.play(names[a.id]);fx.burst(guest.model.position,'fiber',6)}
      if(at(a.at+370))sound.play('land')
    }
    spark.visible=halo.visible=false
    glow.intensity=0
    bombs.forEach(b=>b.model.visible=b.shadow.visible=false)
    for(const {mesh,fibers} of ropes)mesh.visible=fibers.visible=false
    for(const [i,out] of departing.entries()){
      const lift=i<outgoing?departure(age,i):1
      out.mesh.visible=out.fibers.visible=lift<1
      if(lift>=1)continue
      const trio=outgoing===3
      const {model,body,animate,shadow}=bombs[(trio?2:0)+i]
      const side=Math.abs(out.start.x)<.5?0:Math.sign(out.start.x)
      const forward=smooth(lift*2)
      model.visible=shadow.visible=true
      model.position.set(out.start.x+side*(trio?-.12:.28)*lift,height*lift,out.start.z+(trio?1.6:3.1)*forward)
      body.rotation.set(-.05-.14*forward,-side*.07,side*((trio?0:.19)+.38*lift))
      animate(sec,i,-side,0,0,.85,0,0,!trio,0,trio?1:0,false,0,false,forward)
      const cap=body.localToWorld(vec(0,1.09,0))
      out.mesh.position.copy(cap)
      out.mesh.rotation.z=side*.38*lift
      out.fibers.rotation.copy(out.mesh.rotation)
      out.fibers.position.copy(out.offset).applyQuaternion(out.mesh.quaternion).add(cap)
      shadow.position.set(model.position.x,.008,model.position.z)
      shadow.material.opacity=.9*(1-smooth(lift*3))
      shadow.scale.setScalar(model.scale.x*(1-.7*forward))
    }
    for(let id=0;id<n;id++){
      const color=g.cast[id]
      const {mesh,uniform,fibers,loose,piece,fallen}=ropes[color]
      fibers.visible=false
      mesh.visible=true
      const {model,body,animate,shadow}=bombs[(n===3?2:0)+color]
      const {slot,depth}=position(moves,id,moveTime)
      const lane=depth*frontSign
      const stagger=pose*lane*(g.chaseCut?.left===0?1:-1)
      const x=xAt(slot)+.085*step*stagger,z=stance+lane*(.91+.25*pose)*scale
      const target=r?.target===id,cut=g.cutId===id
      const run=motion*depth*(1-pose)
      const lag=now-startle-29*Math.abs(slot-source)
      const reaction=lag<0||g.result?0:force*clamp(1-lag/550)**2
      const tremor=motion*reaction*(n===3?Math.sin(lag*.041)*.75:Math.sin(lag*.063+id))
      const flinch=motion*reaction*Math.sin(Math.PI*clamp(lag/178))
      const stepLift=Math.abs(run*Math.sin(sec*39))*.14
      const cheer=blackWin?cheerPose(end,cut,n===2):null
      const joy=won?(cheer?smooth((end-42)/72)*(1-.4*smooth((end-790)/260)):smooth((end-85-id*26)/180))*(1-settling):0
      const leap=cheer?motion*cheer.rise:0
      const bounce=trioWin?joy*Math.abs(Math.sin((end-id*40)*.009))*(1-pose)*(1-smooth((end-510)/425)):0
      const fresh=entry&&id>=entry.keep
      const regrow=entry?.regrow===id
      const impact=outgoing?arrivalTime(id):470+id*82
      const since=age-impact
      const land=arrival(fresh?since:1000)
      const descent=fresh?motion*land.drop:0
      const landing=fresh?motion*land.squash*(outgoing?.52:1):0
      const flight=descent*height*.95-retryFade*2.8
      const jump=flight+leap+(fresh?motion*land.bounce:0)+.23*flinch+
        motion*(stepLift+.31*bounce+.13*Math.max(0,depth))
      if(fresh&&passed(impact)){
        sound.play('land')
        fx.burst(vec(x,.08,z),'smoke',4)
      }
      const selected=n>1&&(g.selected>=0||waiting)?clamp(1-Math.abs((slot-mid)-aim*mid)*2.4):0
      // Trio failure: the doomed bomb crouches with hands on its head, while the
      // others stare, jump and cower trembling after the blast.
      let duck=0,handsUp=0,handsHead=0,fear=0,hop=0,knock=0,cowerBlink=0,actGasp:boolean|undefined=undefined
      // The clipped bomb reacts first. Its neighbor ducks a beat later.
      const fright=wrongTrio?smooth((end-(cut?42:target?85:155))/170):0
      const miss=wrongTrio&&boom?missPose(blastTime,cut):undefined
      const dazed=miss&&target?smooth(blastTime/310):0
      if(wrongTrio){
        if(target){
          if(boom){
            duck=.48*(1-smooth(blastTime/320))
            handsHead=1-smooth(blastTime/220)
            fear=.35*(1-smooth(blastTime/420))+dazed*(.16+.35*(1-smooth(blastTime/1050)))
          }else{
            const tuck=smooth((elapsed/r.burn-.65)/.45)
            handsHead=tuck
            handsUp=fright*(1-tuck)
            duck=.48*tuck
            fear=.65+.55*smooth(elapsed/r.burn)
          }
          actGasp=!boom||blastTime<470
        }else if(miss){
          const recoil=blastTime-(cut?0:75)
          const airborne=clamp(recoil/470)
          const landing=Math.max(0,recoil-470)
          hop=motion*(cut?.46:.58)*4*airborne*(1-airborne)
          knock=motion*Math.sign(x-blastX)*smooth(recoil/100)*(1-smooth((recoil-155)/455))
          handsUp=smooth(recoil/110)*(1-smooth((recoil-365)/235))
          duck=.24*smooth((recoil-405)/95)+.21*motion*Math.sin(landing*.024)*Math.exp(-landing/155)
          fear=.38+.62*miss.cover+.26*Math.exp(-landing/520)
          actGasp=recoil<960
        }else{
          handsUp=cut?fright*(1-smooth((end-490)/360)):0
          duck=cut?.38*Math.sin(Math.PI*clamp((end-42)/310)):0
          fear=.4+.35*smooth(end/500)
          actGasp=true
        }
      }else if(n<3&&boom){
        const recoil=clamp((blastTime-35)/445)
        hop=motion*(target?.21:.48)*4*recoil*(1-recoil)
        knock=motion*(target?.18:Math.sign(x-blastX)*.63)*Math.sin(Math.PI*recoil)
        cowerBlink=smooth(blastTime/65)*(1-smooth((blastTime-(target?295:145))/130))
      }else if(trioFail){
        const away=Math.sign(x-blastX)||(x>=0?1:-1)
        if(boom){
          if(target){
            duck=.42*(1-smooth(blastTime/320))
            handsHead=1-smooth(blastTime/220)
            fear=.35*(1-smooth(blastTime/420))
            actGasp=blastTime<600
          }else{
            hop=.72*Math.sin(Math.PI*clamp(blastTime/520))*smooth(blastTime/45)
            knock=away*smooth(blastTime/70)*(1-smooth((blastTime-130)/520))
            handsUp=smooth(blastTime/90)*(1-smooth((blastTime-640)/260))
            duck=.36*smooth((blastTime-200)/240)*(1-smooth((blastTime-1150)/400))
            cowerBlink=.3*smooth((blastTime-230)/130)*(1-smooth((blastTime-640)/170))
            fear=(.7+.5*smooth(blastTime/260))*(1-.45*smooth((blastTime-1250)/500))
            actGasp=blastTime<380
          }
        }else if(burning){
          if(target){
            duck=.42*smooth(end/260)
            handsHead=smooth((end-40)/240)
            fear=.65+.55*smooth(elapsed/r.burn)
            actGasp=false
          }else{
            fear=.4+.35*smooth(end/500)
            actGasp=false
          }
        }else if(g.result==='early'){
          handsUp=.55*smooth(end/160)*(1-smooth((end-820)/200))
          fear=.5+.3*smooth(end/400)
          actGasp=end<450
        }
      }
      // The trio waits more anxiously, each color with its own nervous rhythm.
      const calm=r ? .31+.09*sway : 0
      const worryColor=color===0 ? .1 : color===2 ? .05 : 0
      const hands=n===3&&play>0&&!r?idleHands(sec,color,force*smooth(lag/95)*(1-smooth((lag-245)/340))):undefined
      const raised=hands?(hands.left+hands.right)*.5:0
      const idlePanic=n===3?.24+.4*raised+.065*sway+worryColor:calm
      const watchFire=n<3&&burning?smooth(elapsed/110):0
      let panic=0
      if(n<3){
        if(boom)panic=target?.9:.58
        else if(burning)panic=.23+(target?.64:.31)*watchFire
        else if(!won)panic=early?.84:Math.max(reaction,attention*.35,r?.14:0)
      }else if(wrongTrio)panic=.95+.045*Math.sin(sec*4.4+color*2)-.07*dazed
      else if(boom)panic=1
      else if(trioFail)panic=(target?(burning?.93:.95):.9)+.04*sway
      else if(burning)panic=(target?.86:.56)+.07*sway
      else if(!won)panic=Math.max(r?calm:idlePanic,reaction)
      model.visible=shadow.visible=true
      const breath=motion*Math.sin(sec*(2.68+id*.16)+id*2.25)
      const slide=entry?.keep===1&&n===2&&id===0?1-smooth(age/360):0
      const nerves=watchFire*(target?.65:.32)+(n<3?reaction*.64:0)
      const shake=motion*(nerves+fear+(n===3&&!g.result?(burning?(target?.68:.34):.16)+reaction:0))
      const shiver=shake?shake*shudder(sec,color):0
      model.position.set(x*(1-slide)+.055*tremor+.24*descent*(id%2?1:-1)+.16*knock+.022*shiver,jump+hop,z+.49*dazed)
      // A landing compresses the shell briefly. Waiting for input must not hold that squash.
      const squish=blackWin?0:trioWin
        ?motion*.065*Math.sin(end*.019)*Math.exp(-end/160)*(cut?1:.48)
        :landing+.062*tremor-.075*flinch+.012*breath+motion*(.075*Math.abs(run)+.1*joy*(1-bounce)+.023*selected+
          (cut?.12*Math.sin(12*end/1000)*Math.exp(-end/310):0))
      const size=scale*(1-retryFade*.85)*(target?1+swell:1)
      model.scale.set(size*(1+squish+.14*duck),size*(1-squish-.24*duck),size*(1+.05*duck))
      const inward=n===2?1-2*id:0
      const roll=motion*(inward||1)*(cheer?.roll??0)
      const lean=-inward*(.192+.032*breath)-roll
      // Idle trio: quick mutual glances, otherwise peeking up at their lighters.
      const seat=Math.max(0,Math.min(2,Math.round(slot)))
      let gazeX=x,gazeUp=0,peerW=0
      if(idleTrio){
        const other=trioGlancePair?(trioGlancePair[0]===seat?trioGlancePair[1]:trioGlancePair[1]===seat?trioGlancePair[0]:-1):-1
        if(other>=0){
          gazeX=xAt(other)
        }else{
          const lamp=Math.min(l.lights-1,Math.round(seat*(l.lights-1)/2))
          gazeX=attention>.05?gaze:lampX[lamp]
          gazeUp=1
        }
        peerW=1
      }
      const glanceAtScissors=play*(.14+.32*Math.max(0,Math.sin(sec*2.8+id*.34)))
      const attentionX=T.MathUtils.lerp(focusX,aim*mid*step,glanceAtScissors)
      const gazeTarget=trioFail?(target?x:blastX):peerW>0?T.MathUtils.lerp(attentionX,gazeX,peerW):attentionX
      let look=dazed?dazed*(.65*Math.sin(sec*2.4)-x*.72):boom&&(!trioFail||target)?0:T.MathUtils.lerp(gazeTarget-x,.32*Math.sin(sec*1.6+color)-.28*x,celebrate)
      let glanceUp=wrongTrio&&r&&!boom?1-smooth(elapsed/r.burn):idleTrio?gazeUp:0
      if(n<3){
        // Eyes lead the head. Look back at the lighter after checking the cut or the other bomb.
        const check=motion*smooth((Math.sin(sec*2.32+id*.87)-.54)/.4)
        const interest=1-Math.min(1,attention*2)
        look=T.MathUtils.lerp(gaze-x,n===2?-x*1.6:-1.1,interest*check)
        glanceUp=.12+attention*.15-interest*check*(n===2?1.25:.7)
        if(cheer){
          const peak=smooth((end-125)/180)*(1-smooth((end-675)/275))
          const turn=smooth((end-35)/125)*(1-settling)
          const glance=n===2?inward*(1.55-.9*peak):T.MathUtils.lerp(-.84,1.25,peak)
          look=T.MathUtils.lerp(look,glance,turn)
          glanceUp=T.MathUtils.lerp(glanceUp,.14*peak-(n===2?.89:.34)*(1-peak)*(1-check),turn)
        }else if(burning&&r){
          look=blastX-x
          glanceUp=.3-.87*smooth(elapsed/r.burn)
        }else if(boom){
          look=target?Math.sin(blastTime*.006)*1.1:blastX-x
          glanceUp=target?-.35:-1.22
        }
      }
      const glance=motion*(.03*Math.sin(sec*1.71+id*2.1)+.019*breath)
      const idleShake=idleTrio ? .028*Math.sin(sec*6.1+color*1.9) : 0
      const headTurn=peerW*.06*Math.tanh(look)
      const tiltBack=n<3?motion*(.08*Math.tanh(focusX-x)*(1-joy)+.13*flinch*(inward||1)):0
      const cheerTilt=blackWin?.035*joy*sway:.12*joy*sway*(1-celebrate)
      body.rotation.set(-.05-.13*leap,run*.51+.074*Math.tanh(look)+headTurn,lean+glance+.26*descent*(id%2?-1:1)-.22*run+cheerTilt+.105*tremor-tiltBack+idleShake+.32*knock)
      body.rotation.z+=-.059*shiver+.09*dazed*Math.sin(sec*3.8)+.085*(miss?.cover??0)*Math.sign(x-blastX)
      const cap=body.localToWorld(vec(0,1.09,0))
      const blinkPhase=((sec+color*.9)%2.6+2.6)%2.6
      const glanceBlink=idleTrio&&trioGlancePair&&trioGlancePair.includes(seat)
        ? Math.max(0,Math.sin(Math.PI*clamp((now-trioGlanceStart)/150))) : 0
      const idleBlink=Math.max(glanceBlink,idleTrio&&blinkPhase<.14 ? Math.sin(Math.PI*blinkPhase/.14) : 0)
      const idleGasp=idleTrio ? (reaction>.35||raised>.84||attention>.65) : undefined
      const openMouth=idleTrio?idleGasp:trioFail?actGasp:undefined
      animate(sec,color,look,run,panic,joy,target?charred:0,selected,n===2,Math.min(1,flinch*1.65+idleBlink+cowerBlink+(cheer?.blink??0)),celebrate,cut,glanceUp,openMouth,hands?play:handsUp,handsHead,Math.abs(shiver),fright,dazed,miss,hands)
      shadow.position.set(model.position.x,.008,model.position.z)
      shadow.scale.setScalar(scale*(1-.63*clamp(flight/5))+.15*Math.min(1,jump))
      shadow.material.opacity=(.9-.64*clamp(jump/2))*(1-retryFade)
      const length=top+flight+hop+leap-cap.y
      const swing=motion*inward*(cheer?.wick??0)
      mesh.position.copy(cap)
      mesh.rotation.z=-swing
      mesh.scale.set(n===1?1:n===2?.96:.91,length,1)
      const detached=cut&&snipAge>=42
      const extending=regrowth>0&&(g.waitingForHold?cut:regrow)
      const growth=extending?regrowth:fresh&&!outgoing?smooth((since+95)/460):regrow?smooth((age-60)/510):1
      const rebound=motion*Math.sin(Math.PI*growth)
      const ripple=motion*reaction*(n===3?.10:n===2?.32:.185)+.32*rebound+.38*Math.abs(landing)
      uniform.ripple.value=ripple
      uniform.phase.value=rebound>.001?growth*16:reaction?lag*.051:0
      // Follow the cap at the root and lag behind it toward the loose tip.
      const tipLag=shake?shake*shudder(sec-.092,color):0
      const midLag=shake?shake*shudder(sec-.044,color):0
      const flex=n===2&&!cut?.85*(roll-swing):0
      const bow=inward*(.105+.035*breath)+.085*midLag-.04*shiver-.10*tipLag+flex
      uniform.bow.value=bow
      const bend=-.145*inward+.05*sway-run*.54+motion*(n>1?.065*Math.sin(sec*3+id*2):0)+(g.result==='early'?.33*Math.sin(clamp(end/490)*Math.PI):0)
      uniform.bend.value=bend+.20*tipLag-.08*shiver-.21*knock+(n===1?1.25*roll:0)
      const split=clamp((cutY-cap.y+flight+leap)/length)
      const burn=target&&r&&elapsed>=0?clamp(elapsed/r.burn):0
      const front=target&&r?(contact?0:fuseHeight(elapsed,r.burn,split)):1
      if(target&&r&&g.failed&&!contact){
        // Use the moving cap, then latch the actual arrival frame while the shell swells.
        contact=front<=0
        g.tailMs=contact?end-g.blastDelay:fuseTailMs(r.burn,split)
      }
      uniform.front.value=burn&&!detached?front:1.2
      // A wrong cut only nips the fuse near the cap, leaving a short frayed stub.
      const cutFrac=wrongTrio&&cut?Math.min(split,.9/Math.max(.5,length)):split
      const tip=extending?T.MathUtils.lerp(n===3?.51*split:split,1,growth)
        :detached?cutFrac*(1-.49*celebrate):fresh||regrow?T.MathUtils.lerp(fresh?.115:split,1,growth):1
      uniform.tip.value=tip
      fibers.visible=(!burn||detached)&&!(target&&boom)
      const ropeX=(h:number)=>cap.x+mesh.scale.x*(uniform.bend.value*h+bow*Math.sin(Math.PI*h)+.045*Math.sin(7*h)+ripple*h/Math.max(.1,tip)*Math.sin(uniform.phase.value-8*h/Math.max(.1,tip)))
      cutPositions[id]=ropeX(split)
      cutDepth[id]=cap.z
      fibers.rotation.z=mesh.rotation.z
      mesh.localToWorld(fibers.position.set((ropeX(tip)-cap.x)/mesh.scale.x,tip,0))
      fibers.scale.x=mesh.scale.x
      if(cut&&after(snipDelay+42)){
        fx.burst(vec(ropeX(cutFrac),cap.y+cutFrac*length,z),'fiber',20)
        loose.groundZ=stance+.98
        // Toss the cut end past the larger shells so it clears their faces during the leap.
        loose.release(g.ended+snipDelay+42,cutFrac,front,won?r!.burn:0,h=>vec(ropeX(h),cap.y+h*length,cap.z),blackWin?4.6:undefined)
        fallen.split.value=cutFrac
        piece.visible=true
      }
      if(target&&boom){
        center.set(x,1.13*size,z)
        if(after(explodeAt)){
          fx.burst(center,'debris',57)
          fx.burst(center,'smoke',18)
          fx.burst(center,'spark',72)
        }
        if(blastTime<5100&&Math.random()<dt*6)fx.burst(vec(x,2*size,z),'smoke',1)
        mesh.visible=false
      }
      if(!target||elapsed<0||boom||detached)continue
      const h=front
      const p=vec(ropeX(h),cap.y+h*length,cap.z+.19)
      halo.visible=spark.visible=true
      spark.position.copy(p)
      spark.rotation.z=motion*sec*3.8
      spark.scale.setScalar(atCap?.44:1.05+bright*.35+motion*Math.sin(sec*40)*.09)
      halo.position.copy(p)
      halo.scale.setScalar(atCap?.95:2.05+bright*.75)
      glow.position.copy(p).z+=.38
      glow.intensity=atCap?1.3:3.35+bright*3.65
      if(at(r!.ignite)||early&&after(g.blastDelay-r!.burn))fx.burst(p,'spark',46)
      if(!atCap)fx.burst(p,'spark',Math.floor(dt*170+Math.random()))
      if(Math.random()<dt*18)fx.burst(p,'smoke',1)
    }
    ember.visible=coalGlow.visible=false
    emberLight.intensity=0
    for(const {loose,piece,fallen} of ropes){
      if(!piece.visible)continue
      const landed=loose.landed
      const {front,fade,alight}=loose.update(now,width)
      fallen.front.value=front
      fallen.fade.value=fade
      piece.visible=fade<1
      if(loose.landed&&!landed)sound.play('tap')
      if(alight){
        sizzling=true
        const p=loose.ember
        ember.visible=coalGlow.visible=true
        ember.position.copy(p).z+=.14
        ember.rotation.z=motion*sec*4
        ember.scale.setScalar((loose.landed?.51:.8)+.07*sway)
        coalGlow.position.copy(ember.position)
        coalGlow.scale.setScalar(loose.landed?1:1.38)
        emberLight.position.copy(p).y+=.28
        emberLight.intensity=.85
        fx.burst(p,'spark',Math.ceil(dt*40))
        if(Math.random()<dt*14)fx.burst(p,'smoke',1)
      }else if(loose.lit&&!loose.spent){
        loose.spent=true
        sound.play('out')
        fx.burst(loose.ember,'smoke',5)
      }
    }
    sound.burn(sizzling&&!document.hidden)
    previousAge=age
    blast(boom?blastTime:-1,center,scale,still)
    const bladeScale=n===1?bladeSize:bladeSize/zoom
    const speed=spring.speed*(1-align)
    const travel=n===3?speed**2/(speed**2+15**2):clamp(Math.abs(speed)/14)
    const centerPose=n>1?1-aim*aim:0
    // Spread the turn across the center instead of rotating only on the left.
    const trioAngle=.81+1.52*smooth((.4-aim)/1.4)
    const finishAngle=g.chaseCut?.left===0?.76:Math.PI-.76
    const finishTurn=pose*clamp(3*(1-Math.abs(targetSlot-1)))
    const tilt=n===1?0:n===2?Math.PI/2*(1+aim):T.MathUtils.lerp(trioAngle,finishAngle,finishTurn)
    const wiggle=play*(n===1?1:.52)*(.11*Math.sin(3.7*demoTime)+.052*Math.sin(6.8*demoTime))
    const twitch=motion*force*clamp(1-(now-startle)/370)*Math.sin((now-startle)*.042)
    const rotation=tilt+wiggle+.08*twitch+(n===1?-.045:0)+.025*sway+motion*(kick*.61-(n===3?.003:.013)*speed)+charred*.24
    // Fit the open jaws to the same curved 3D point used to sever the strand.
    // Between slots, keep following the drag instead of snapping to a passing actor.
    const slot=mid+aim*mid
    let aimedX=xAt(slot),aimedZ=stance
    for(let id=0;id<n;id++){
      const here=position(moves,id,moveTime).slot
      const weight=smooth(1-Math.abs(here-slot)*2)
      aimedX+=weight*(cutPositions[id]-xAt(here))
      aimedZ+=weight*(cutDepth[id]-stance)
    }
    const actual=g.cutId>=0?T.MathUtils.lerp(aimedX,cutPositions[g.cutId],align):aimedX
    const depth=g.cutId>=0?T.MathUtils.lerp(aimedZ,cutDepth[g.cutId],align):aimedZ
    const retreat=early&&n===1||pairEmpty?smooth(end/125)*(1-smooth((blastTime+100)/660)):0
    const pivot=bladeScale*((n===3?.78:n===2?.76:.72)+(n===1?play*.108*Math.sin(demoTime*2.7):0)+retreat*1.15)
    // Turn the outside handle away from the camera as the cut zooms in.
    const margin=width*.445/zoom-Math.abs(actual)
    const fit=Math.acos(clamp(margin/(pivot+1.82*bladeScale)))
    const yaw=n===2?aim*Math.max(fit,clamp((6-width)*.36))+.38*play*travel:0
    // Keep the open handles in front of both caps, just above the pupils.
    const front=n===2?centerPose:0
    const startleLift=motion*force*clamp(1-(now-startle)/270)
    const missLift=wrongTrio?.56*smooth((snipAge-60)/240):0
    const cheerLift=blackWin?.76*smooth((end-42)/200)*(1-settling):0
    const y=cutY+missLift+cheerLift-.15*pose+(n===3&&!burning?.31*startleLift:0)+front*(.66+.45*startleLift)
      +(.025*sway+play*(.063*Math.sin(3*demoTime)+(n===1?.13:0))+.05*twitch)*(1-align)*(burning?0:1)
    scissors.model.position.set(actual-Math.cos(rotation)*pivot*Math.cos(yaw)+(pairEmpty?.24*aim*retreat:0),
      y-Math.sin(rotation)*pivot+motion*((n===2?.28:.16)*travel+kick*1.52),
      depth+Math.cos(rotation)*pivot*Math.sin(yaw)+front*1.45+.28*travel+.2*pose)
    // Pull clear of every strand before closing on an early release.
    const empty=early&&n===3
    const pull=empty?smooth(end/80):0
    if(empty){
      const gap=(g.selected===0?-.5:.5)*step
      const p=scissors.model.position
      p.x=T.MathUtils.lerp(p.x,gap,pull)
      p.y=T.MathUtils.lerp(p.y,cutY+.24+kick,pull)
      p.z+=1.3*pull
    }
    scissors.model.rotation.set(0,yaw*(1-pull),T.MathUtils.lerp(rotation,Math.PI/2+.045*sway,pull))
    const reveal=dropping&&motion?smooth((age-340)/350):1
    scissors.model.scale.setScalar(bladeScale*(1+motion*.045*travel+.06*front)*reveal*(1-exit)*(1-retryFade))
    blades.rotation.x=n===3?-.77:T.MathUtils.lerp(n===2?-.73:restPitch,-.25,front)
    const closing=snipAge-(empty?55:0)
    const close=g.result?smooth(closing/42)*(1-settling):0
    const releaseBlades=trioWin&&!chase?smooth((end-130)/260)*(1-settling):0
    const flutter=play*(.066*Math.sin(4.3*demoTime)-.135*Math.pow(Math.max(0,Math.sin(2.7*demoTime)),8))
    const spread=.39+flutter+.08*twitch+.023*sway+.05*travel+(burning?.045+.018*Math.sin(now*.06):0)
    const angle=T.MathUtils.lerp(spread,n===2?.227+.23*flutter+.01*sway:.34,centerPose)*(1-close)+.07*pose+.09*releaseBlades+.04*Math.sin(Math.PI*clamp((closing-42)/100))
    blades.children[0].rotation.z=angle
    blades.children[1].rotation.z=-angle
    previous=t
    previousEnd=end
    fx.update(won&&end<230?dt*.34:dt)
    // Prime the cut strand's shadow pass and the first flame draw under the loader.
    if(warmup)ropes[0].piece.visible=lights[0].fire.visible=lights[0].aura.visible=true
    renderer.render(scene,camera)
    if(warmup)ropes[0].piece.visible=lights[0].fire.visible=lights[0].aura.visible=false
    return aim
  }
  // Include hidden fire, debris and the cut strand before the first interaction.
  await renderer.compileAsync(scene,camera)
  return Object.assign(render,{portrait})
}
