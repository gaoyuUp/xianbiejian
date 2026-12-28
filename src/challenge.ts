export function targetScore(search:string){
  const raw=new URLSearchParams(search).get('beat')
  return raw&&/^\d+$/.test(raw)&&Number.isSafeInteger(Number(raw))?Number(raw):null
}

export function challengeUrl(href:string,score:number){
  const url=new URL(href)
  url.search='?beat='+score
  url.hash=''
  return url.href
}

export function compareScore(score:number,goal:number){
  return score>goal?'beaten':score===goal?'tie':'behind'
}
