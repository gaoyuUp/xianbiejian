import type {Game} from './game.ts'
import {targetScore,compareScore,challengeUrl} from './challenge.ts'

const get=(id:string)=>document.getElementById(id)!
const text=(cn:string,en:string,jp:string)=>({en,ja:jp}[document.documentElement.lang]??cn)
export const goal=targetScore(location.search)
const format=(v:number)=>v.toLocaleString('en-US')
const stage=(n:number)=>text('第 '+n+' 关','Level '+n,'第 '+n+' 面')
const combo=(n:number)=>text(n+' 连',n+'×',n+' 連')
const scoreLabel=()=>text('本局得分','Score','スコア')
const reach=()=>text('到达','Reached','到達')
const streak=()=>text('最长连剪','Best streak','最高連続')
const copyLabel=()=>text('复制文字和链接','Copy text & link','文章とリンクをコピー')

function comparison(g:Game){
  if(goal===null){
    if(g.celebrates(goal))return text('新纪录！','New personal best!','自己ベスト更新！')
    if(g.score===g.previousBest)return g.score?text('追平个人纪录！','Matched your best!','自己ベストタイ！'):text('再试一次吧！','Try again!','もう一度！')
    const diff=format(g.previousBest-g.score)
    return text('离个人最高分还差 '+diff,diff+' below your best','自己ベストまであと '+diff)
  }
  const d=format(Math.abs(g.score-goal))
  switch(compareScore(g.score,goal)){
    case 'beaten':return text('挑战成功！超过好友 '+d+' 分','You won by '+d+'!',d+' 点差で勝利！')
    case 'tie':return text('打平了！再多一分就赢','Tied! One more point to win','同点！あと1点で勝ち')
    case 'behind':return text('还差 '+d+' 分追平好友',d+' points to tie','同点まであと '+d+' 点')
  }
}
export function showTarget(g:Game){
  const badge=get('challenge')
  badge.hidden=goal===null||g.over
  if(goal===null||g.over)return
  const won=g.score>goal
  badge.textContent=won?text('已超越好友！','Challenge beaten!','挑戦成功！'):
    text('挑战 ','Beat ','目標 ')+format(goal)
  badge.classList.toggle('won',won)
}

function verdict(g:Game){
  if(g.earlyCount===3)return [text('比打火机还急','Too quick!','せっかちさん'),text('三次都是火没点就剪','Three cuts before the spark','3回とも火がつく前にカット')]
  if(g.level.n>10)return [text('火线高手','Fuse master','達人！'),text('连最后一关都拦不住你','You made it to endless mode','エンドレスに突入！')]
  if(g.result==='wrong'||g.result==='none')return [text('被它晃了一下','Tricked you!','だまされた！'),text('下次跟紧那颗火花','Follow the spark next time','次は火花を追ってね')]
  if(g.result==='early')return [text('手比火快','Quick hands','早すぎた！'),text('等火花爬上引线再剪','Wait for the fuse to catch','導火線に火がつくまで待とう')]
  return [text('晚了一拍','Just too late','惜しい！'),text('火花可不会等人','The spark won’t wait','火花は待ってくれないよ')]
}
export function showResults(g:Game){
  const [headline,reason]=verdict(g)
  get('summary').querySelector('h2')!.innerHTML=Array.from(headline,ch=>'<span>'+ch+'</span>').join('')
  get('reason').textContent=reason
  get('scoreLabel').textContent=scoreLabel()
  get('total').textContent=format(g.score)
  get('total').classList.toggle('large',format(g.score).length>5)
  get('record').textContent=comparison(g)
  get('record').classList.toggle('new',g.celebrates(goal))
  get('metrics').innerHTML='<div>'+reach()+'<strong>'+stage(g.level.n)+'</strong></div><div>'+streak()+'<strong>'+combo(g.peak)+'</strong></div>'
  get('extra').textContent=[text('剪对','Cuts','成功')+' '+g.correct,text('最快反应','Fastest','最速')+' '+(g.fastest?g.fastest+text(' 毫秒',' ms',' ミリ秒'):'—'),text('历史最高','Best','最高')+' '+stage(g.records.level)].join('　')
}
function poster(canvas:HTMLCanvasElement,g:Game,url:URL){
  const c=canvas.getContext('2d')!
  const [headline,reason]=verdict(g)
  const draw=(value:string,x:number,y:number,size:number,color='#fff4dc',width=860)=>{
    c.fillStyle=color
    c.shadowColor='#07393e'
    c.shadowOffsetY=size*.062
    c.font='900 '+size+'px system-ui, sans-serif'
    c.fillText(value,x,y,width)
  }
  c.textAlign='left'
  draw(document.title,54,73,36)
  c.textAlign='right'
  draw(scoreLabel(),904,73,32)
  c.textAlign='center'
  draw(headline,480,184,72)
  draw(reason,480,238,32)
  draw(format(g.score),480,436,216,'#ffcf3a',804)
  draw(comparison(g),480,514,40)
  draw(reach(),285,587,29)
  draw(streak(),675,587,29)
  draw(stage(g.level.n),285,650,55)
  draw(combo(g.peak),675,650,55)
  c.fillStyle='#07393e'
  c.beginPath()
  c.roundRect(48,1098,864,78,22)
  c.fill()
  c.textAlign='left'
  draw(text('你能超过我吗？','Can you beat me?','挑戦してみる？'),76,1149,31,'#fff4dc',320)
  c.textAlign='right'
  draw(url.host,880,1149,37,'#ffcf3a',460)
  return canvas.toDataURL('image/png')
}
export function share(g:Game,canvas:HTMLCanvasElement){
  const modal=get('sharing') as HTMLDialogElement
  const url=new URL(challengeUrl(location.href,g.score))
  const message=text('《'+document.title+'》我拿了 '+g.score+' 分，到了第 '+g.level.n+' 关，最长 '+g.peak+' 连剪。来超过我：',
    document.title+' · '+g.score+' points, level '+g.level.n+', streak '+g.peak+'. Beat me! ',
    '『'+document.title+'』'+g.score+'点、'+stage(g.level.n)+'、最高'+combo(g.peak)+'。挑戦してね！')
  const image=get('poster') as HTMLImageElement
  image.src=poster(canvas,g,url)
  const link=get('link') as HTMLAnchorElement
  link.href=url.href
  link.textContent=url.host+url.pathname+url.search
  get('shareTitle').textContent=text('分享成绩','Share score','結果をシェア')
  get('send').textContent=text('发给朋友','Send','友達に送る')
  get('download').textContent=text('保存图片','Save image','画像保存')
  get('copy').textContent=copyLabel()
  get('close').textContent=text('关闭','Close','閉じる')
  const hint=get('shareHint')
  hint.textContent=text('长按上图或右键保存原图','Hold or right-click to save the image','長押しまたは右クリックで保存')
  const filename=document.title+'-'+g.score+'.png'
  const copy=async()=>{
    try{
      await navigator.clipboard.writeText(message+url.href)
      hint.textContent=text('已复制成绩和挑战链接','Score and link copied','コピーしました')
    }catch{window.prompt(copyLabel(),message+url.href)}
  }
  const bytes=Uint8Array.from(atob(image.src.split(',')[1]),ch=>ch.charCodeAt(0))
  const files=[new File([bytes],filename,{type:'image/png'})]
  get('send').onclick=async()=>{
    if(!navigator.share)return copy()
    const data:ShareData={title:document.title,text:message,url:url.href}
    try{
      if(navigator.canShare?.({...data,files}))data.files=files
      await navigator.share(data)
    }catch(e){if((e as Error).name!=='AbortError')await copy()}
  }
  get('copy').onclick=copy
  get('download').onclick=()=>{
    const a=document.createElement('a')
    a.href=image.src;a.download=filename;a.click()
  }
  get('close').onclick=()=>modal.close()
  modal.showModal()
}
