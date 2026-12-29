import * as T from 'three'
import {library,load,first} from './models.ts'
import {arrival,demoAim,face,formation,ScissorMotion} from './actors.ts'
import {stage} from './stage.ts'
import {Effects,flame,explosion,fuelWindow} from './effects.ts'
import {rope} from './rope.ts'
import {FuelMotion,gesture,idleCue} from './lighter.ts'
import {capPauseMs,clamp,fuseHeight,fuseTailMs,position,smooth,type Round,type Action} from './levels.ts'
import type {Game} from './game.ts'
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
      shell.color.set(0x001416)
      shell.specularIntensity=.28
      shell.clearcoat=.55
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
  function makeLight(name:string){
    const a=actor(name)
    const fire=flame()
    const fuel=fuelWindow()
    a.model.add(fuel)
    fire.position.set(-.1,0,0)
    const aura=new T.Sprite(new T.SpriteMaterial({map,color:0xff962b,blending:T.AdditiveBlending,depthWrite:false}))
    aura.position.set(-.1,.26,0)
    a.model.add(fire,aura)
    return {...a,fire,aura,fuel,liquid:new FuelMotion(),wheel:a.root.children.find(o=>o.children.length===3&&o.position.x>.2)!,lid:a.root.children.find(o=>o.children.length===1&&o.position.x>.4)!}
  }
  const lights=[makeLight('lighter')]
  function prepare(g:Game){
    const l=g.level
    if(g.over||l.count===3)bombs[4]??=makeBomb('bomb-purple')
    if(l.count===3){
      bombs[2]??=makeBomb('bomb-red')
      bombs[3]??=makeBomb('bomb-blue')
      ropes[2]??=makeRope('fuse-purple')
    }
    if(l.count>=2)ropes[1]??=makeRope('fuse-blue')
    if(l.lights>=2)lights[1]??=makeLight('lighter-pink')
    if(l.lights===3)lights[2]??=makeLight('lighter-sky')
    if(l.guests&&!guests.length){
      guests.push(...names.map(n=>actor('guest-'+n)))
      signs.push(actor('sign'),actor('sign-left'))
    }
  }
  const fx=new Effects(scene,map)
  const rays=new T.Shape()
  for(let i=0;i<20;i++){
    const a=i*Math.PI/10,r=i%2?.114:i%4?.34:.51
    rays.lineTo(r*Math.cos(a),r*Math.sin(a))
  }
  const spark=new T.Mesh(new T.ShapeGeometry(rays),new T.MeshBasicMaterial({
    color:0xffed94,blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide
  }))
  const halo=new T.Sprite(new T.SpriteMaterial({map,color:0xffac30,blending:T.AdditiveBlending,depthWrite:false}))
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
  let startle=-10000,force=0,source=0,focusX=0
  // Use the live models for both the result screen and the 4:5 score card.
  let overSince=0
  function lineup(time:number,poster=false){
    const sec=reduced.matches?1:time/1000
    const size=Math.min(1.13,camera.aspect*1.68)
    const compact=!poster&&canvas.clientHeight<480
    camera.position.set(0,6,5/Math.tan(Math.PI*25/360))
    camera.lookAt(0,poster?3.48:compact?3.18:3.72,0)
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
    fx.mesh.visible=false
    fx.smoke.forEach(s=>s.visible=false)
    for(const [i,index] of [0,4,1].entries()){
      const {model,body,animate,shadow}=bombs[index]
      model.visible=shadow.visible=true
      const middle=i===1
      const x=(i-1)*size*1.84+(middle?.22*Math.sin(sec*2.6):0)
      const z=middle?-1.06:.2
      const bounce=arrival(sec*1000-310-75*i)
      const drop=poster?0:bounce.drop*3+bounce.bounce
      const squash=poster?0:bounce.squash
      const s=size*(middle?1.35:1)
      model.scale.set(s*(1+squash),s*(1-squash),s)
      model.position.set(x,drop,z)
      const gaze=Math.sin(sec*2.3+i*1.4)
      body.rotation.set(-.07,.12*gaze,(i-1)*.13+.095*Math.sin(sec*2+i))
      animate(sec,i===1?2:0,gaze,0,middle?.24:i===0?.94:.56,0,0,0,!middle,i===2?.34:0)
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
      renderer.setPixelRatio(1)
      renderer.setSize(card.width,card.height,false)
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
  function render(g:Game,now:number){
    prepare(g)
    if(g.over){
      if(!overSince)overSince=now
      lineup(now-overSince)
      return 0
    }
    overSince=0
    fx.mesh.visible=scissors.model.visible=true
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
    const charred=boom?smooth(blastTime/210):0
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
    const manualAim=n===3?g.aimAt(now):n===2&&g.selected>=0?g.selected*2-1:0
    const aimTarget=waiting&&!still?demoAim(n,demoTime):manualAim
    const align=g.cutId<0?0:smooth(end/42)
    const aim=T.MathUtils.lerp(spring.update(aimTarget,dt,n===3?40:30),aimTarget,align)
    if(g.selected!==oldSelection&&g.down!==null&&!g.result&&n>1)sound.play('slide')
    oldSelection=g.selected
    const motion=still?0:1
    const retryFade=g.retryAt===null?0:smooth((now-g.retryAt-100)/200)*motion
    const entry=g.entry
    if(entry!==lastEntry){lastEntry=entry;previousAge=-Infinity}
    const age=entry?now-entry.at:Infinity
    const passed=(ms:number)=>previousAge<ms&&age>=ms&&age-ms<180
    const dropping=entry&&entry.keep<n
    const chase=g.chaseCut!==null
    const settling=won?smooth((end-g.settleAt)/310):0
    const trioWin=n===3&&won
    const celebrate=trioWin?smooth((end-90)/310)*(1-settling):0
    const pose=chase?smooth((end-42)/175)*(1-settling):0
    const exit=g.replaceCast?motion*smooth((end-g.cutDuration+270)/294):0
    const compact=canvas.clientHeight<480
    const room=g.failed?smooth((blastTime-600)/560):0
    const distance=n===3?1.14:n===2?.5:0
    framing+=(distance+room*(compact?.6:.4)-framing)*(1-Math.exp(-dt*10))
    // Reserve the phone inset at the bottom without pushing the lighter into the HUD.
    const height=Math.max(((n===1?10.85:10.68)+framing)/(1-viewport.bottom),3.98/camera.aspect)
    const width=height*camera.aspect
    const {scale,step}=formation(n,width)
    const xAt=(slot:number)=>(slot-(n-1)/2)*step
    // Move the camera along its viewing axis from the press to ignition.
    const push=g.down===null?0:smooth((t+300)/((r?.ignite??2200)+300))
    const goal=g.result&&(!burning||early)?.975:1+push*(n===1?.085:.07)
    zoom+=((still?1:goal)-zoom)*(1-Math.exp(-dt*(g.result?5:10)))
    const shake=(flash*.19+bright*.045)*motion
    const focusY=3.87+.2*Math.max(0,framing-.5)-.36*room-height*viewport.bottom*.5
    const distanceZ=height/2/Math.tan(Math.PI*25/360)
    camera.position.set(sway*.11+shake*Math.sin(now),focusY+(6-focusY)/zoom+shake*Math.cos(now),distanceZ/zoom)
    camera.lookAt(.035*sway,focusY,0)
    camera.updateProjectionMatrix()
    key.intensity=burning?1.17:2.6-charred*1.82
    scene.environmentIntensity=burning?.34:.92-.71*charred
    dim.value=(burning?.52:1)+motion*(flash*.53+bright*.12)
    // Make room for the lighters beside the wicks without stretching them on press.
    const fullRow=n>1&&l.lights===n
    const top=n===1?7.26:fullRow?(n===2?6.72:6.58):n===2?7:7.06
    const bladeSize=n===1?.91:Math.min(n===3?.633:.72,width/(n===3?8.35:7.2))
    // Clear the cap even with both handles pointing straight down.
    const cutY=n===1?3.02:n===2?2.77:1.61*scale+2.12*bladeSize+.14
    const demo=g.demoSwaps(now,!still)
    const moves=demo.length?demo:r?.moves??[]
    const roundTime=g.motionTime(now)
    const moveTime=demo.length?now:roundTime
    const movingTarget=r?position(r.moves,r.target,roundTime):null
    const targetSlot=movingTarget?.slot??0
    const frontSign=elapsed>=0&&movingTarget&&movingTarget.depth<0?-1:1
    const at=(ms:number)=>previous<ms&&t>=ms
    const after=(ms:number)=>previousEnd<ms&&end>=ms
    const moveAt=demo.length?(ms:number)=>previousIdle<ms&&now>=ms&&now-ms<100:at
    for(const m of moves){
      if(moveAt(m.at-100))sound.play('swap')
      for(let step=0;step<3;step++)if(moveAt(m.at+step*m.duration/3))sound.play('step')
      if(moveAt(m.at+m.duration))sound.play('land')
    }
    if(r){
      if(at(r.ignite)||early&&after(g.blastDelay-r.burn))sound.play('ignite')
      if(boom&&after(explodeAt))sound.play('boom')
      if(after(explodeAt+390))sound.play('hiss')
      if(after(0)){
        if(!boom&&g.result!=='none')sound.play(early?'empty':'snip')
        if(!won&&!early)sound.play('fail')
      }
      if(won&&after(55)){
        sound.play(g.cleared?l.kind==='boss'?'boss':'clear':'win')
        if(g.cleared)for(const side of [-1,1])
          fx.burst(vec(side*Math.min(width*.46,3),1.1,1.6),'paper',l.kind==='boss'?86:48)
      }
      if(g.lives===1&&!g.result&&now-lastBeat>820){lastBeat=now;sound.play('beat')}
    }
    let sizzling=(burning&&!atCap)||(won&&end<42)
    if(entry&&entry.regrow>=0&&passed(90))sound.play('grow')
    const singlePair=n===2&&l.lights===1
    const lampScale=n===1?1:Math.min(singlePair?.96:.76,width/(l.lights*2.95))
    if(r){
      idle=null
    }else if(g.down===null&&(!idle||now>idle.at+580)){
      idle=idleCue(l,now,turn++)
    }
    const cueTime=r?t:now
    const cues=r?r.actions:idle?[idle]:[]
    const fade=r?1:g.down===null?1:1-smooth((now-g.down)/275)
    const cueAt=(ms:number)=>r?!g.result&&at(ms):g.down===null&&previousIdle<ms&&now>=ms&&now-ms<180
    let gaze=0,attention=-1
    lights.forEach(({model,lid,fire,aura,wheel,fuel,liquid},i)=>{
      model.visible=i<l.lights
      if(!model.visible)return
      const phase=sec*2.3+i*1.63
      const mirror=l.lights===1?n===2:i===l.lights-1
      const rest=l.lights===1?(n===1?1.55:n===3?step*.48:0):
        fullRow?xAt(i)+(mirror?1:-1)*lampScale*1.12:(i-.5)*step
      let x=rest+motion*.056*Math.cos(phase*.81)
      let y=(n===1?7.55:7.65)+motion*.082*Math.sin(phase)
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
        const offset=l.lights===3?.24:singlePair&&!real?Math.max(.68,m.offset):m.offset
        const sweep=a.type==='sweep'?Math.sin((cueTime-a.at)/136)*step*(l.lights===3?.12:.52):0
        const nozzle=mirror?.1:-.1
        const goal=xAt(a.slot)+dir*(offset*lampScale+sweep)-nozzle*lampScale
        x+=(goal-x)*reach+motion*dir*m.recoil*fade
        y+=((real?top-.36*lampScale:top+.08)-y)*reach+motion*m.lift*fade
        angle+=(dir*m.tilt-angle*reach)*fade
        open+=fade*(-1.84*m.shut+motion*(.51*m.spring-.17*m.snap))
        spin+=m.snap*fade
        weight=Math.max(weight,reach)
        flick=Math.max(flick,m.flame*fade)
        if(cueAt(leadAt-(a.pause?190:340)))sound.play('lid')
        if(cueAt(leadAt-105)){
          if(!real){startle=now;force=m.shock;source=a.slot}
          strike=a.type!=='lean'
          if(strike)sound.play(real||a.type==='tease'?'strike':'dud')
        }
        if(real||a.type==='tease'){
          if(cueAt(a.at-(a.pause?48:89)))sound.play('flame')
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
        x=Math.min(x,width*.47/zoom-span)
      }
      const withdraw=smooth(end/300)
      if(g.result){
        x=T.MathUtils.lerp(x,rest,withdraw)
        open=T.MathUtils.lerp(open,1.86,withdraw)
        flick*=1-smooth(end/85)
        spin*=1-withdraw
        y=T.MathUtils.lerp(y,7.65,withdraw)
        angle*=1-withdraw
      }
      if(n>1){
        const limit=width*.46/zoom
        x=T.MathUtils.clamp(x,-limit+(mirror?1.56:.62)*lampScale,limit-(mirror?.62:1.56)*lampScale)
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
      if(entry?.changed||dropping)y+=motion*(entry?.keep===n?2.6:5)*(1-smooth((age-75)/460))
      if(g.cleared&&!g.replaceCast)y+=motion*2.6*smooth((end-g.cutDuration+340)/340)
      if(chase)y+=motion*5.6*smooth(end/300)*(1-smooth((end-g.settleAt)/455))
      y+=exit*6
      y+=motion*kick*2.2
      angle+=motion*kick*1.3
      model.position.set(x,y,.17+i*.14)
      model.rotation.set(-.04+.09*spin,-.13+motion*.14*Math.sin(phase*.67),angle)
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
      fire.rotation.z=-angle*.28+motion*.09*Math.sin(phase*13)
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
    for(let id=0;id<n;id++){
      const color=g.cast[id]
      const {mesh,uniform,fibers,loose,piece,fallen}=ropes[color]
      fibers.visible=false
      mesh.visible=true
      const {model,body,animate,shadow}=bombs[(n===3?2:0)+color]
      const {slot,depth}=position(moves,id,moveTime)
      const lane=depth*frontSign
      const stagger=pose*lane*(g.chaseCut?.left===0?1:-1)
      const x=xAt(slot)+.085*step*stagger,z=standingZ+lane*(.91+.25*pose)*scale
      const target=r?.target===id,cut=g.cutId===id
      const run=motion*depth*(1-pose)
      const lag=now-startle-29*Math.abs(slot-source)
      const reaction=lag<0||g.result?0:force*clamp(1-lag/550)**2
      const tremor=motion*reaction*Math.sin(lag*.063+id)
      const flinch=motion*reaction*Math.sin(Math.PI*clamp(lag/178))
      const stepLift=Math.abs(run*Math.sin(sec*39))*.14
      const joy=won?smooth((end-85-id*26)/180)*(1-settling):0
      const bounce=won?joy*Math.abs(Math.sin((end-id*40)*.009))*(1-pose)*(1-smooth((end-510)/425)):0
      const fresh=entry&&id>=entry.keep
      const regrow=entry?.regrow===id
      const impact=470+id*82
      const since=age-impact
      const land=arrival(fresh?since:1000)
      const descent=fresh?motion*land.drop:0
      const landing=fresh?motion*land.squash:0
      const flight=descent*height*.95+exit*(height+1.5)-retryFade*2.8
      const jump=flight+(fresh?motion*land.bounce:0)+.23*flinch+
        motion*(stepLift+.31*bounce+.13*Math.max(0,depth))
      if(fresh&&passed(impact)){
        sound.play('land')
        fx.burst(vec(x,.08,z),'smoke',4)
      }
      const selected=n>1&&(g.selected>=0||waiting)?clamp(1-Math.abs((slot-mid)-aim*mid)*2.4):0
      const panic=boom?1:won?0:burning?(target?.86:.56)+.07*sway:early?.93:Math.max(r?.31+.09*sway:0,reaction)
      model.visible=shadow.visible=true
      const breath=motion*Math.sin(sec*(2.68+id*.16)+id*2.25)
      const slide=entry?.keep===1&&n===2&&id===0?1-smooth(age/360):0
      model.position.set(x*(1-slide)+.055*tremor+.24*descent*(id%2?1:-1),jump,z)
      // A landing compresses the shell briefly. Waiting for input must not hold that squash.
      const squish=won&&n===2?0:trioWin
        ?motion*.065*Math.sin(end*.019)*Math.exp(-end/160)*(cut?1:.48)
        :landing+.062*tremor-.075*flinch+.012*breath+motion*(.075*Math.abs(run)+.1*joy*(1-bounce)+.023*selected+
          (cut?.12*Math.sin(12*end/1000)*Math.exp(-end/310):0))
      const size=scale*(1-retryFade*.85)*(target?1+swell:1)
      model.scale.set(size*(1+squish),size*(1-squish),size)
      const inward=n===2?1-2*id:0
      const lean=-inward*(.192+.032*breath)*(1-.55*joy)
      const glanceAtScissors=play*(.14+.32*Math.max(0,Math.sin(sec*2.8+id*.34)))
      const attentionX=T.MathUtils.lerp(focusX,aim*mid*step,glanceAtScissors)
      const look=boom?0:T.MathUtils.lerp(attentionX-x,.32*Math.sin(sec*1.6+color)-.28*x,celebrate)
      const glance=motion*(.03*Math.sin(sec*1.71+id*2.1)+.019*breath)
      body.rotation.set(-.05,run*.51+.074*Math.tanh(look),lean+glance+.26*descent*(id%2?-1:1)-.22*run+.12*joy*sway*(1-celebrate)+.105*tremor)
      animate(sec,color,look,run,panic,joy,target?charred:0,selected,n===2,Math.min(1,flinch*1.65),celebrate,cut)
      shadow.position.set(model.position.x,.008,z)
      shadow.scale.setScalar(scale*(1-.63*clamp(flight/5))+.15*Math.min(1,jump))
      shadow.material.opacity=(.9-.64*clamp(jump/2))*(1-retryFade)
      const cap=body.localToWorld(vec(0,1.09,0))
      const length=top+flight-cap.y
      mesh.position.copy(cap)
      mesh.scale.set(n===1?1:n===2?.96:.91,length,1)
      const detached=cut&&end>=42
      const growth=fresh?smooth((since+95)/460):regrow?smooth((age-60)/510):1
      const rebound=motion*Math.sin(Math.PI*growth)
      const ripple=motion*reaction*(n>1?.32:.185)+.32*rebound+.38*Math.abs(landing)
      uniform.ripple.value=ripple
      uniform.phase.value=rebound>.001?growth*16:reaction?lag*.051:0
      const bow=inward*(.105+.035*breath)
      uniform.bow.value=bow
      const bend=-.145*inward+.05*sway-run*.54+motion*(n>1?.065*Math.sin(sec*3+id*2):0)+(g.result==='early'?.33*Math.sin(clamp(end/490)*Math.PI):0)
      uniform.bend.value=bend
      const split=clamp((cutY-cap.y+flight)/length)
      const burn=target&&r&&elapsed>=0?clamp(elapsed/r.burn):0
      const front=target&&r?(contact?0:fuseHeight(elapsed,r.burn,split)):1
      if(target&&r&&g.failed&&!contact){
        // Use the moving cap, then latch the actual arrival frame while the shell swells.
        contact=front<=0
        g.tailMs=contact?end-g.blastDelay:fuseTailMs(r.burn,split)
      }
      uniform.front.value=burn&&!detached?front:1.2
      const tip=detached?split*(1-.49*celebrate):fresh||regrow?T.MathUtils.lerp(fresh?.115:split,1,growth):1
      uniform.tip.value=tip
      fibers.visible=(!burn||detached)&&!(target&&boom)
      const ropeX=(h:number)=>cap.x+mesh.scale.x*(bend*h+bow*Math.sin(Math.PI*h)+.045*Math.sin(7*h)+ripple*h/Math.max(.1,tip)*Math.sin(uniform.phase.value-8*h/Math.max(.1,tip)))
      cutPositions[id]=ropeX(split)
      cutDepth[id]=cap.z
      fibers.position.set(ropeX(tip),cap.y+tip*length,cap.z)
      fibers.scale.x=mesh.scale.x
      if(cut&&after(42)){
        fx.burst(vec(cutPositions[id],cutY,z),'fiber',20)
        loose.release(g.ended+42,split,front,won?r!.burn:0,h=>vec(ropeX(h),cap.y+h*length,cap.z))
        fallen.split.value=split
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
      spark.scale.setScalar(atCap?.41:.89+bright*.55+motion*Math.sin(sec*40)*.09)
      halo.position.copy(p)
      halo.scale.setScalar(atCap?.95:1.72+bright*1.7)
      glow.position.copy(p).z+=.38
      glow.intensity=atCap?1.2:2+bright*5
      if(at(r!.ignite)||early&&after(g.blastDelay-r!.burn))fx.burst(p,'spark',46)
      if(!atCap)fx.burst(p,'spark',Math.ceil(dt*83))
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
    const trioAngle=.81+1.52*smooth(-aim)
    const finishAngle=g.chaseCut?.left===0?.76:Math.PI-.76
    const finishTurn=pose*clamp(3*(1-Math.abs(targetSlot-1)))
    const tilt=n===1?0:n===2?Math.PI/2*(1+aim):T.MathUtils.lerp(trioAngle,finishAngle,finishTurn)
    const wiggle=play*(n===1?1:.52)*(.11*Math.sin(3.7*demoTime)+.052*Math.sin(6.8*demoTime))
    const twitch=motion*force*clamp(1-(now-startle)/370)*Math.sin((now-startle)*.042)
    const rotation=tilt+wiggle+.08*twitch+(n===1?-.045:0)+.025*sway+motion*(kick*.61-(n===3?.003:.013)*speed)+charred*.24
    // Fit the open jaws to the same curved 3D point used to sever the strand.
    // Between slots, keep following the drag instead of snapping to a passing actor.
    const slot=mid+aim*mid
    let aimedX=xAt(slot),aimedZ=standingZ
    for(let id=0;id<n;id++){
      const here=position(moves,id,moveTime).slot
      const weight=smooth(1-Math.abs(here-slot)*2)
      aimedX+=weight*(cutPositions[id]-xAt(here))
      aimedZ+=weight*(cutDepth[id]-standingZ)
    }
    const actual=g.cutId>=0?T.MathUtils.lerp(aimedX,cutPositions[g.cutId],align):aimedX
    const depth=g.cutId>=0?T.MathUtils.lerp(aimedZ,cutDepth[g.cutId],align):aimedZ
    const retreat=early?smooth(end/125)*(1-smooth((blastTime+100)/660)):0
    const pivot=bladeScale*((n===3?.78:n===2?.76:.72)+(n===1?play*.108*Math.sin(demoTime*2.7):0)+retreat*(n===1?1.15:.38))
    // Turn the outside handle away from the camera as the cut zooms in.
    const margin=width*.445/zoom-Math.abs(actual)
    const fit=Math.acos(clamp(margin/(pivot+1.82*bladeScale)))
    const yaw=n===2?aim*Math.max(fit,clamp((6-width)*.36))+.38*play*travel:0
    // Keep the open handles in front of both caps, just above the pupils.
    const front=n===2?centerPose:0
    const startleLift=motion*force*clamp(1-(now-startle)/270)
    const y=cutY-.15*pose+(n===3&&!burning?.31*startleLift:0)+front*(.66+.45*startleLift)
      +(.025*sway+play*(.063*Math.sin(3*demoTime)+(n===1?.13:0))+.05*twitch)*(1-align)*(burning?0:1)
    scissors.model.position.set(actual-Math.cos(rotation)*pivot*Math.cos(yaw),
      y-Math.sin(rotation)*pivot+motion*((n===2?.28:.16)*travel+kick*1.52),
      depth+Math.cos(rotation)*pivot*Math.sin(yaw)+front*1.45+.28*travel+.2*pose)
    scissors.model.rotation.set(0,yaw,rotation)
    const reveal=dropping&&motion?smooth((age-340)/350):1
    scissors.model.scale.setScalar(bladeScale*(1+motion*.045*travel+.06*front)*reveal*(1-exit)*(1-retryFade))
    blades.rotation.x=n===3?-.77:T.MathUtils.lerp(n===2?-.73:restPitch,-.25,front)
    const close=g.result&&(g.result!=='held'||g.lateMs>0)&&g.result!=='none'?smooth(end/42)*(1-settling):0
    const releaseBlades=trioWin&&!chase?smooth((end-130)/260)*(1-settling):0
    const flutter=play*(.066*Math.sin(4.3*demoTime)-.135*Math.pow(Math.max(0,Math.sin(2.7*demoTime)),8))
    const spread=.39+flutter+.08*twitch+.023*sway+.05*travel+(burning?.045+.018*Math.sin(now*.06):0)
    const angle=T.MathUtils.lerp(spread,n===2?.227+.23*flutter+.01*sway:.34,centerPose)*(1-close)+.07*pose+.09*releaseBlades+.04*Math.sin(Math.PI*clamp((end-42)/100))
    blades.children[0].rotation.z=angle
    blades.children[1].rotation.z=-angle
    previous=t
    previousEnd=end
    fx.update(won&&end<230?dt*.34:dt)
    renderer.render(scene,camera)
    return aim
  }
  return Object.assign(render,{portrait})
}
