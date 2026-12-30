import * as T from 'three'
import {clamp} from './levels.ts'
import {LooseFuse} from './looseFuse.ts'

// Exported strands contain the original world's offset and bend. Recover the
// center of each cross section before animating it in the current scene.
export function rope(source:T.Mesh){
  const geometry=source.geometry.clone()
  geometry.computeBoundingBox()
  const {min,max}=geometry.boundingBox!
  const pos=geometry.getAttribute('position')
  const slices=Array.from({length:60},()=>new T.Box3())
  const v=new T.Vector3()
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i)
    const u=(v.y-min.y)/(max.y-min.y)
    slices[Math.min(59,Math.floor(u*60))].expandByPoint(v)
  }
  const centers=slices.map(s=>s.getCenter(new T.Vector3()))
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i)
    const u=(v.y-min.y)/(max.y-min.y),k=clamp((u*60-.5)/59)*59
    const c=centers[Math.floor(k)].clone().lerp(centers[Math.ceil(k)],k%1)
    pos.setXYZ(i,v.x-c.x,u,v.z-c.z)
  }
  const loose=new LooseFuse()
  const uniform={bow:{value:0},ripple:{value:0},phase:{value:0},front:{value:1.2},bend:{value:0},tip:{value:1}}
  const fallen={path:{value:loose.points},split:{value:0},front:{value:1.2},fade:{value:0}}
  function strand(detached:boolean,standing=uniform){
    const material=(source.material as T.MeshStandardMaterial).clone()
    material.color.multiplyScalar(1.55)
    const mesh=new T.Mesh(geometry,material)
    mesh.castShadow=true
    mesh.frustumCulled=false
    mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
    for(const m of [material,mesh.customDepthMaterial]){
      m.customProgramCacheKey=()=>detached?'loose-fuse':'standing-fuse'
      m.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,detached?fallen:standing)
        const params=detached?'uniform vec3 path[25]; uniform float split,fade;':'uniform float bend,ripple,phase,bow,tip;'
        const common='varying float height; uniform float front;'+params+'\n'
        shader.vertexShader=common+shader.vertexShader.replace('#include <begin_vertex>',`
          vec3 transformed=position;
          height=position.y;
          float ash=smoothstep(0.,.42,height-front);
          transformed.xz*=1.-ash*.84;
          transformed.x+=ash*.017*sin(height*168.);
          ${detached?`
            float u=clamp((height-split)/(1.-split),0.,1.)*24.;
            int i=min(23,int(u));
            vec3 axis=normalize(path[i+1]-path[i]+vec3(.00001,0.,0.));
            vec3 across=normalize(vec3(axis.y,-axis.x,0.));
            vec3 center=mix(path[i],path[i+1],u-float(i));
            transformed=center+(across*transformed.x+cross(across,axis)*transformed.z)*.87*(1.-fade);
          `:`
            float u=height/max(.1,tip);
            transformed.x+=bend*height+bow*sin(3.141593*height)+.045*sin(7.*height)+ripple*u*sin(phase-8.*u);
          `}
        `)
        shader.fragmentShader=common+shader.fragmentShader.replace('void main() {',`
          void main() {
          if(${detached?'height<split':'height>tip'}||height>front+.46)discard;
        `).replace('#include <color_fragment>',`
          #include <color_fragment>
          float luma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
          diffuseColor.rgb=max(vec3(0.),mix(vec3(luma),diffuseColor.rgb,1.12));
          float d=height-front+.009*sin(height*310.);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.035+vec3(.012,.003,0.),smoothstep(-.01,.016,d));
        `).replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          float ember=height-front;
          totalEmissiveRadiance+=vec3(1.,.21,.012)*exp(-abs(ember)*(ember>0.?14.:45.));
        `)
      }
    }
    return mesh
  }
  const mesh=strand(false),piece=strand(true)
  piece.visible=false
  const tips=[],colors=[]
  for(let i=0;i<74;i++){
    const angle=i*2.4,r=.13*Math.sqrt(Math.random())
    const x=r*Math.cos(angle),z=r*Math.sin(angle)
    tips.push(x,-.05,z,x*1.35,.05+.14*Math.random(),z*1.35)
    const color=new T.Color(i%2?0xffe5b7:0xf99c67)
    colors.push(...color.toArray(),...color.toArray())
  }
  const ends=new T.BufferGeometry()
  ends.setAttribute('position',new T.Float32BufferAttribute(tips,3))
  ends.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const fibers=new T.LineSegments(ends,new T.LineBasicMaterial({vertexColors:true}))
  // Share geometry but keep the departing pair's cut lengths independent.
  function copyStanding(){
    const values=T.UniformsUtils.clone(uniform)
    return {mesh:strand(false,values),uniform:values,fibers:fibers.clone(),offset:new T.Vector3(),start:new T.Vector3()}
  }
  return {mesh,uniform,fibers,loose,piece,fallen,copyStanding}
}
