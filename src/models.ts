import {gunzipSync} from 'three/addons/libs/fflate.module.js'
import {GLTFLoader,type GLTF} from 'three/addons/loaders/GLTFLoader.js'
import type {Level} from './levels.ts'

const urls=import.meta.glob('./assets/models/*.bin',{eager:true,query:'?url',import:'default'}) as Record<string,string>
const loader=new GLTFLoader()
const pending=new Map<string,Promise<GLTF>>()
export const library=new Map<string,GLTF>()
export const first=['cartoon-bomb','scissors','lighter','fuse']
const trio=['bomb-red','bomb-blue','bomb-purple']
export const guests=['guest-duck','guest-crab','guest-toast','sign','sign-left']

export function required(l:Level,over=false){
  if(over)return trio
  const names:string[]=[]
  if(l.count>=2)names.push('fuse-blue')
  if(l.count===3)names.push(...trio,'fuse-purple')
  if(l.guests)names.push(...guests)
  if(l.lights>=2)names.push('lighter-pink')
  if(l.lights===3)names.push('lighter-sky')
  return names
}

async function fetchModel(name:string){
  const response=await fetch(urls['./assets/models/'+name+'.bin'])
  if(!response.ok)throw new Error(name+' '+response.status)
  const bytes=gunzipSync(new Uint8Array(await response.arrayBuffer()))
  const gltf=await loader.parseAsync(bytes.buffer as ArrayBuffer,'')
  library.set(name,gltf)
  return gltf
}

export async function load(names:string[],progress?:(fraction:number)=>void){
  let done=0
  await Promise.all(names.map(async name=>{
    if(!pending.has(name))pending.set(name,fetchModel(name).catch(error=>{
      pending.delete(name)
      throw error
    }))
    await pending.get(name)
    progress?.(++done/names.length)
  }))
}
