// Keep challenge targets within a plausible score range.
export const maxBeat=9999999

export function targetScore(search:string){
  const values=new URLSearchParams(search).getAll('beat')
  if(values.length!==1||!/^\d{1,7}$/.test(values[0]))return null
  const score=Number(values[0])
  return Number.isSafeInteger(score)&&score<=maxBeat?score:null
}

export function challengeUrl(href:string,score:number){
  const url=new URL(href)
  url.search='?beat='+Math.min(maxBeat,Math.max(0,Math.floor(score)||0))
  url.hash=''
  return url.href
}

export function compareScore(score:number,goal:number){
  return score>goal?'beaten':score===goal?'tie':'behind'
}
