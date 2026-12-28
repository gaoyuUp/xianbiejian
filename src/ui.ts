import heart from '../sucai/svg/heart-on.svg?raw'
import sound from '../sucai/svg/sound-toggle.svg?raw'
import aim from '../sucai/svg/aim-control.svg?raw'
import mouse from '../sucai/svg/mouse-cue.svg?raw'
import touch from '../sucai/svg/touch-cue.svg?raw'
import flame from '../sucai/svg/flame.svg?raw'
import type {Game} from './game.ts'
import type {Level} from './levels.ts'

const strings={
  tutorial:['按住，等引线着火再松手','Hold until the fuse lights','導火線が燃えるまで長押し'],
  bluff:['打火机学会虚晃了','Watch for fake flames','ライターがフェイントするよ'],
  pair:['两颗炸弹，选一边','Two bombs. Pick a side!','爆弾は２つ、左右を選ぼう'],
  distract:['有客人来，别分心','Ignore the distractions','おじゃまキャラにご注意'],
  trio:['三个胆小鬼，会换位置','Three bombs swap places','３つの爆弾が入れ替わるよ'],
  chase:['着火了也会跑','Follow the moving flame','火がついても動くよ'],
  twins:['两只打火机，只有一根真着火','Two lighters, one live fuse','ライター２個、本物の火は１つ'],
  faster:['真假火苗，看准再剪','Spot the real spark','本物の火を見極めて'],
  crowd:['别跟丢着火的那根','Track the lit fuse','火のついた導火線を追おう'],
  showdown:['三只打火机，剪对三次','Three lighters, three rounds','ライター３個、３回成功しよう'],
  rushMode:['选好边，快手剪','Pick a side and cut fast','左右を選んですばやく切ろう'],
  endlessBoss:['三只打火机，过两轮','Three lighters, two rounds','ライター３個、２回成功しよう'],
  title:['先别剪！','Snip on Spark!','まだ切るな！'],
  mouse:['按住左键，引线着火再松！','Hold until the fuse lights','左ボタン長押し、火がついたら離す'],
  touch:['长按屏幕，引线着火再松！','Hold until the fuse lights','画面を長押し、火がついたら離す'],
  short:['要长按哦！','Hold a little longer!','もっと長く押して！'],
  wait:['继续按住，等引线着火……','Wait for the fuse to burn…','導火線に火がつくまで待って…'],
  fire:['着火了，松手！','Release now!','今だ、離して！'],
  pickMouse:['按住左键左右滑，选择引线','Hold and drag to choose a fuse','左ボタン長押しで左右を選ぶ'],
  chaseMouse:['按住左键滑动，追着火花剪','Hold and drag to follow the spark','左ボタン長押しで火花を追う'],
  switchFuse:['左右滑，换一根','Slide to change fuses','左右にスライドして選ぶ'],
  lastHeart:['最后一颗心！按住重试','Last heart! Hold to retry','最後のライフ！長押しで再挑戦'],
  more:['再剪断 # 次就过关','# more to clear','あと # 回でクリア'],
  aim2:['按住，左右滑动选线','Hold and slide left or right','長押しして左右にスライド'],
  aim3:['按住滑动，追着火花剪','Slide left, center or right','長押しで左・中央・右を選ぶ'],
  arrows:['按住，用方向键选线','Hold and aim with arrows','矢印キーで選ぶ'],
  select:['选中着火的线再松手！','Aim at the burning fuse!','火のついた導火線を選んで！'],
  early:['太早了','Too soon','早すぎ'],wrong:['剪错了','Wrong fuse','違うよ'],
  slow:['慢了','Late by','遅れ'],ms:['毫秒','ms','ミリ秒'],reaction:['反应','Time','反応'],
  trueFire:['等引线真着火再松','Wait for the fuse to light','導火線が燃えてから'],
  fake:['小心假动作，真着火再松！','Watch for fake flames!','フェイントに注意！'],
  watch:['等一根着了再松','Release when a fuse burns','火がついたら離す'],
  rush:['着火后要马上松手','Release as soon as it burns','すぐ離して！'],
  retryHold:['按住重试，放慢一点','Hold to retry','長押しで再挑戦'],
  chooseFire:['对准着火的那一根','Aim at the burning fuse','燃えた導火線を選ぼう'],
  none:['没选线','Pick a fuse','選んで'],late:['晚了','Too late!','遅すぎ！'],
  held:['忘松手','Time’s up!','時間切れ！'],cut:['剪得好！','Nice cut!','お見事！'],
  steady:['稳了','Nice catch!','成功！'],remaining:['还剩','Left','残り'],
  close:['好险！','So close!','ギリギリ！'],lucky:['神预判！','Lucky!','ラッキー！'],
  quick:['手真快！','Lightning fast!','速い！'],clear:['过关！','Cleared!','クリア！'],
  boss:['击败 BOSS！','Boss cleared!','ボス突破！'],
  safe:['不扣心，按住重试','Safe! Hold to retry','練習中・長押しで再挑戦'],
  next:['下一关','Next level','次のステージ'],again:['再来一次','Play again','もう一度'],
  best:['最高','Best','最高'],combo:['连剪','Streak','連続'],speed:['最快','Fastest','最速'],
  over:['游戏结束','Game over','ゲーム終了'],great:['剪刀高手！','Master snipper!','ハサミ名人！'],
  share:['分享成绩','Share','シェア'],copy:['复制链接','Copy link','リンクをコピー'],
  copied:['已复制','Copied!','コピー済み'],auto:['跟随系统','System','システム'],
  mute:['静音','Mute','消音'],unmute:['开启声音','Unmute','音をオン'],
  lang:['语言','Language','言語'],retry:['稍等，再按住','Wait, then hold again','少し待って長押し'],
  loading:['加载失败，点击重试','Load failed. Tap to retry','読み込み失敗・再試行']
}
export const el=(selector:string)=>document.querySelector<HTMLElement>(selector)!
export const lang=el('select') as HTMLSelectElement
const codes=['zh','en','ja'],labels=['中文','English','日本語']
const system=Math.max(0,codes.indexOf(navigator.language.slice(0,2)))
let locale=system
export const tr=(id:keyof typeof strings)=>strings[id][locale]
const level=(n:number)=>['第 <b>'+n+'</b> 关','Lv. <b>'+n+'</b>','第 <b>'+n+'</b> 面'][locale]
el('#sound').innerHTML=sound
el('#slider').innerHTML=aim
el('#lives').innerHTML=heart.repeat(3)
const fixedLessons=['tutorial','bluff','pair','distract','trio','chase','twins','faster','crowd','showdown'] as const
function lesson(l:Level){
  if(l.n<=10)return fixedLessons[l.n-1]
  switch(l.kind){
    case 'rush':return 'rushMode'
    case 'twins':return 'twins'
    case 'trio':return 'chase'
    case 'crowd':return 'crowd'
    default:return 'endlessBoss'
  }
}
const knob=el('#knob')
let previous=''
export function language(value:string){
  locale=value==='auto'?system:codes.indexOf(value)
  document.documentElement.lang=codes[locale]
  document.title=tr('title')
  lang.setAttribute('aria-label',tr('lang'))
  lang.replaceChildren(new Option(tr('auto')+' ('+labels[system]+')','auto'),...labels.map((l,i)=>new Option(l,codes[i])))
  lang.value=value
  el('#locale').textContent=labels[locale]
  const parts=locale===1?['Snip','on','Spark!']:Array.from(tr('title'))
  el('h1').classList.toggle('english',locale===1)
  el('h1').innerHTML=parts.map((s,i)=>'<span style="animation-delay:'+i*.085+'s">'+s+'</span>').join('')
  previous=''
}
export function update(g:Game,now:number,input:'mouse'|'touch'|'key',muted:boolean,hint:string,aim:number){
  const {round:r,level:l,result}=g
  const elapsed=r?g.time(now)-r.ignite:-Infinity
  const fire=elapsed>=0&&!result
  const settled=g.failed&&now-g.ended>=g.blastDelay+1200
  const demo=g.down===null&&l.count>1
  const highlight=demo?(aim<-.48?0:aim>.48?l.count-1:-1):g.selected
  const state=[highlight,settled,g.lateMs,g.retryAt,l.n,g.lives,g.score,g.selected,g.down,g.wins,result,g.over,fire,input,muted,hint,r?.seed].join()
  if(l.count>1&&!result)knob.style.transform='translateX('+(aim*33).toFixed(2)+'px)'
  if(state===previous)return
  previous=state
  el('main').classList.toggle('active',g.down!==null&&!settled)
  el('main').classList.toggle('settled',settled)
  el('main').classList.toggle('multi',l.count>1)
  el('main').classList.toggle('fire',fire)
  el('h1').hidden=l.n!==1||!!result
  el('#sound').classList.toggle('muted',muted)
  el('#sound').setAttribute('aria-label',tr(muted?'unmute':'mute'))
  el('#level').innerHTML=level(l.n)
  el('#dots').innerHTML=Array.from({length:l.need},(_,i)=>'<i class="'+(i<g.wins?'done':'')+'"></i>').join('')
  el('#time').innerHTML=r&&!settled?flame+(r.burn/1000).toFixed(2)+(locale===1?'s':'秒'):''
  el('#lives').classList.toggle('last',g.lives===1)
  Array.from(el('#lives').children).forEach((heart,i)=>heart.classList.toggle('lost',i>=g.lives))
  el('#score').textContent=g.score.toLocaleString('en-US')
  const stat=(label:'best'|'combo',value:number)=>value?'<span>'+tr(label)+' <b>'+value+'</b></span>':''
  el('#combo').innerHTML=g.combo>1?stat('combo',g.combo):''
  el('#stats').innerHTML=stat('best',g.records.best)+stat('combo',g.records.streak)
  el('#icon').innerHTML=input==='mouse'?mouse:input==='touch'?touch:''
  el('#slider').hidden=l.count===1||!!result
  el('#stops circle:nth-child(2)').style.display=l.count===2?'none':''
  for(const [i,id] of ['#al','#ar'].entries()){
    const selected=highlight===i*(l.count-1)
    el(id).style.stroke=selected?'#ffcf3a':'#fff4dc'
    el(id).style.opacity=selected||highlight<0?'1':'.45'
  }
  const choose=input==='key'?'arrows':input==='mouse'?
    (l.count===3?'chaseMouse':'pickMouse'):(l.count===3?'aim3':'aim2')
  const intro=el('#intro')
  intro.hidden=l.n===1||g.down!==null
  if(!intro.hidden&&intro.dataset.stage!==locale+'-'+l.n+'-'+l.kind){
    intro.dataset.stage=locale+'-'+l.n+'-'+l.kind
    const title=level(l.n).replace(/<\/?b>/g,'').replaceAll(' ','')
    el('#stageName').innerHTML=Array.from(title).map((ch,i)=>'<span style="animation-delay:'+i*.07+'s">'+ch+'</span>').join('')
    el('#lesson').textContent=tr(lesson(l))
  }
  const startTip=input==='key'?'tutorial':input
  const tip=fire?(l.count>1&&g.selected===-1?'select':'fire'):
    g.down===null?(l.count>1?choose:l.n===2?'fake':startTip):
    l.n===4&&g.selected<0?'distract':
    l.count===3?(input==='key'?'arrows':'switchFuse'):
    l.count===2?(g.selected<0?choose:'watch'):l.n===2?'fake':'wait'
  const message=el('section')
  message.hidden=!result
  message.classList.toggle('chase',!!g.chaseCut)
  el('#tip').textContent=hint||tr(tip)
  el('#actions').hidden=!g.over
  el('#award').hidden=result!=='cut'
  if(result&&r){
    const won=result==='cut',left=r.burn-elapsed
    const text=elapsed<140?'lucky':left<(l.count===1?110:130)?'close':elapsed<200?'quick':'cut'
    const label=won?(g.cleared?l.kind==='boss'?'boss':'clear':text):g.lateMs?'late':result
    const title=tr(g.chaseCut?(left<130?'close':'steady'):label)
    message.classList.toggle('long',locale===1||title.length>4)
    if(el('#feedback').textContent!==title)
      el('#feedback').innerHTML=Array.from(title).map((ch,i)=>'<span style="animation-delay:'+i*.065+'s">'+ch+'</span>').join('')
    const details=el('#details')
    if(won){
      const bonus=g.cleared?l.n*50:0
      el('#award').innerHTML='+'+(g.points-bonus)+(bonus?'<small>+'+bonus+'</small>':'')
      const reaction=Math.round(elapsed)
      const heading=g.chaseCut?tr('remaining')+' <b>'+(r.burn-reaction)+'</b> '+tr('ms')+'<br>':
        g.cleared?tr('next')+' <b>'+(l.n+1)+'</b><br>':''
      details.innerHTML=heading+tr('reaction')+' '+reaction+' '+tr('ms')
      el('#tip').textContent=g.cleared?tr(lesson(g.book(l.n+1))):tr('more').replace('#',String(l.need-g.wins))
    }else{
      details.innerHTML=g.lateMs?tr('slow')+'<br><b>'+g.lateMs+'</b> '+tr('ms'):
        tr(result==='early'?'trueFire':result==='held'?'rush':'chooseFire')
      el('#tip').textContent=g.lives?hint||tr(g.lives===1?'lastHeart':g.records.taught?'retryHold':'safe'):''
    }
    if(g.over){
      el('#again').textContent=tr('again')
      el('#share').textContent=tr('share')
      el('#copy').setAttribute('aria-label',tr('copy'))
      el('#copy').textContent='⧉'
      el('#tip').textContent=tr(l.n>9?'great':'over')+' · '+tr('combo')+' '+g.peak+(g.fastest?' · '+tr('speed')+' '+g.fastest+' ms':'')
    }
  }
}

export async function share(g:Game){
  const c=document.createElement('canvas')
  c.width=800;c.height=1000
  const ctx=c.getContext('2d')!
  const bg=ctx.createRadialGradient(400,450,15,400,450,720)
  bg.addColorStop(0,'#32baaa');bg.addColorStop(1,'#0a444e')
  ctx.fillStyle=bg;ctx.fillRect(0,0,800,1000)
  ctx.textAlign='center'
  ctx.shadowOffsetY=7;ctx.shadowColor='#0a3f43'
  const rows=[tr('title'),'✂',String(g.score),level(g.level.n).replace(/<\/?b>/g,'')+' · '+tr('combo')+' '+g.peak,tr('best')+' '+g.records.best]
  rows.forEach((s,i)=>{
    ctx.font='900 '+[85,145,154,48,42][i]+'px system-ui'
    ctx.fillStyle=i===2?'#ffcf3a':'#fff4dc'
    ctx.fillText(s,400,[185,390,600,744,825][i],760)
  })
  const blob=await new Promise<Blob>(resolve=>c.toBlob(b=>resolve(b!)))
  const file=new File([blob],'snip.png',{type:'image/png'})
  if(navigator.canShare?.({files:[file]})){
    try{await navigator.share({files:[file],title:document.title});return}
    catch(e){if((e as Error).name==='AbortError')return}
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download=file.name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
