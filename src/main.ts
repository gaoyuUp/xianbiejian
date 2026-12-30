import {Game,defaults} from './game.ts'
import {Sound} from './audio.ts'
import {setup} from './scene.ts'
import {goal,share} from './results.ts'
import {load,required,library} from './models.ts'
import {el,tr,update} from './ui.ts'

document.documentElement.classList.toggle('wechat',/MicroMessenger/i.test(navigator.userAgent))
let game=new Game()
const sound=new Sound()
const canvas=el('canvas') as HTMLCanvasElement
const key='snip-on-spark'
try{
  const data=JSON.parse(localStorage.getItem(key)||'{}')
  game.records={...defaults,...data.records}
  sound.muted=!!data.muted
}catch{}
function save(){
  try{localStorage.setItem(key,JSON.stringify({records:game.records,muted:sound.muted}))}catch{}
}
let input:'mouse'|'touch'|'key'=matchMedia('(pointer: coarse)').matches?'touch':'mouse'
let owner:number|string|null=null,notice:'short'|'retry'='short',until=0
let lastTime=performance.now(),lost=0
function clock(time:number){
  // Preserve event times within a frame, discount the excess of long stalls.
  if(time-lastTime>250&&game.down!==null&&!game.result)lost+=(time-lastTime-250)*.8
  lastTime=Math.max(lastTime,time)
  return time-lost
}
function press(id:number|string,x:number,time:number){
  if(owner!==null||!el('#loading').hidden)return
  const now=clock(time)
  if(!game.press(now,x)){
    notice='retry';until=now+550;return
  }
  owner=id
  until=0
  void sound.unlock()
  sound.play('press')
}
function release(id:number|string,time:number){
  if(owner!==id)return
  owner=null
  const now=clock(time)
  const result=game.release(now)
  if(result==='short'){
    notice='short'
    until=now+1000
    sound.play('short')
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      el('#tip').animate([{transform:'translateY(0)'},{transform:'translateY(-8px) scale(1.06)'},{transform:'translateY(1px)'},{transform:'translateY(-3px)'},{transform:'translateY(0)'}],{duration:400,easing:'ease-out'})
    }
  }
  if(result)save()
}
function cancel(){
  owner=null
  sound.burn(false)
  game.cancel()
}
function listen(){
  canvas.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary||owner!==null)return
    input=e.pointerType==='mouse'?'mouse':'touch'
    press(e.pointerId,e.clientX,e.timeStamp)
    if(owner===e.pointerId)canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(owner!==e.pointerId)return
    game.slide(e.clientX,canvas.clientWidth,clock(e.timeStamp))
  }
  canvas.onpointerup=e=>release(e.pointerId,e.timeStamp)
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(owner===e.pointerId)cancel()}
  canvas.ontouchcancel=()=>{if(typeof owner==='number')cancel()}
  canvas.oncontextmenu=e=>e.preventDefault()
  window.onblur=cancel
  document.onvisibilitychange=()=>{if(document.hidden)cancel()}
  window.onkeydown=e=>{
    if(game.over||e.target instanceof HTMLButtonElement)return
    if(e.code==='Enter'||e.code==='Space'){
      e.preventDefault()
      if(!e.repeat&&owner===null){input='key';press(e.code,innerWidth/2,e.timeStamp)}
    }else if(owner!==null&&game.level.count>1&&!game.result){
      const count=game.level.count
      const slot=({ArrowLeft:0,KeyA:0,ArrowRight:count-1,KeyD:count-1,ArrowDown:1,ArrowUp:1,KeyS:1} as Record<string,number>)[e.code]
      if(slot===undefined||count===2&&slot===1&&!['ArrowRight','KeyD'].includes(e.code))return
      e.preventDefault()
      game.select(slot)
    }
  }
  window.onkeyup=e=>release(e.code,e.timeStamp)
  el('#sound').onclick=()=>{
    sound.muted=!sound.muted
    void sound.unlock()
    sound.play('slide')
    save()
    el('#sound').blur()
  }
  el('#again').onclick=()=>{
    const records=game.records
    game=new Game()
    game.records=records
    game.entry={at:clock(performance.now()),keep:0,regrow:-1,changed:true}
    owner=null
    until=0
    el('#again').blur()
    sound.play('press')
  }
}
const loading=el('#loading')
function progress(fraction:number){
  const percent=10+Math.round(85*fraction)
  el('#loading span').style.width=percent+'%'
  el('#loading small').textContent=percent+'%'
}
function failed(error:unknown,retry:()=>void){
  console.error(error)
  loading.hidden=false
  el('#loading small').textContent=tr('loading')
  loading.onclick=()=>{loading.onclick=null;retry()}
}
async function start(){
  progress(0)
  const render=await setup(canvas,sound,progress)
  render(game,performance.now(),true)
  el('#loading span').style.width='100%'
  loading.hidden=true
  el('main').hidden=false
  listen()
  el('#share').onclick=()=>share(game,render.portrait())
  let stage=0,summary=false,preparedFinal=false
  function frame(){
    const now=clock(performance.now())
    const result=game.result,over=game.over
    game.tick(now)
    if(!result&&game.result)save()
    if(!over&&game.over){save();sound.burn(false);sound.play(game.celebrates(goal)?'clear':'over')}
    if(stage!==game.level.n||summary!==game.over){
      const missing=required(game.level,game.over).filter(name=>!library.has(name))
      if(missing.length){
        loading.hidden=false
        progress(0)
        sound.burn(false)
        load(missing,progress).then(()=>{
          if(game.entry)game.entry.at=clock(performance.now())
          loading.hidden=true
          requestAnimationFrame(frame)
        }).catch(error=>failed(error,frame))
        return
      }
      stage=game.level.n
      summary=game.over
      if(!summary)load(required(game.book(stage+1))).catch(()=>{})
    }
    if(game.lives===1&&!library.has('bomb-purple')&&!preparedFinal){
      preparedFinal=true
      load(required(game.level,true)).catch(()=>{})
    }
    const aim=render(game,now)
    update(game,now,input,sound.muted,now<until?tr(notice):'',aim)
    requestAnimationFrame(frame)
  }
  frame()
}
start().catch(error=>failed(error,()=>location.reload()))
