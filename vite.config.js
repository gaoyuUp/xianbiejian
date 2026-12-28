import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'

// Keep source GLBs intact. Shared geometry is stored once per model, with
// sub-pixel precision for positions and normals. Leave animation data intact.
function pack(bytes){
  const end=20+bytes.readUInt32LE(12)
  const gltf=JSON.parse(bytes.toString('utf8',20,end))
  const parts=[],offsets=new Map()
  let length=0
  for(const [i,view] of gltf.bufferViews.entries()){
    const start=end+8+(view.byteOffset||0)
    const data=bytes.subarray(start,start+view.byteLength)
    if(view.target===34962&&gltf.accessors.some(a=>a.bufferView===i&&a.componentType===5126)){
      const values=new Float32Array(data.buffer,data.byteOffset,data.length/4)
      for(let j=0;j<values.length;j++)values[j]=Math.round(values[j]*65536)/65536
    }
    const key=data.toString('base64')
    if(!offsets.has(key)){
      offsets.set(key,length)
      const pad=Buffer.alloc((4-data.length%4)%4)
      parts.push(data,pad)
      length+=data.length+pad.length
    }
    view.byteOffset=offsets.get(key)
  }
  gltf.buffers[0].byteLength=length
  const json=Buffer.from(JSON.stringify(gltf))
  const pad=Buffer.alloc((4-json.length%4)%4,32)
  const header=bytes.subarray(0,20),chunk=bytes.subarray(end,end+8)
  header.writeUInt32LE(28+json.length+pad.length+length,8)
  header.writeUInt32LE(json.length+pad.length,12)
  chunk.writeUInt32LE(length,0)
  return gzipSync(Buffer.concat([header,json,pad,chunk,...parts]),{level:9})
}

mkdirSync('src/packed',{recursive:true})
for(const name of readdirSync('sucai/models').filter(f=>f.endsWith('.glb'))){
  const output='src/packed/'+name.replace('.glb','.bin')
  const data=pack(readFileSync('sucai/models/'+name))
  if(!existsSync(output)||!readFileSync(output).equals(data))writeFileSync(output,data)
}
export default {base:'./',assetsInclude:['**/*.bin']}
