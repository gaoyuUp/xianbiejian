import * as T from 'three'
import {clamp} from './levels.ts'

export function gradient(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d')!
  const g=ctx.createRadialGradient(64,64,0,64,64,64)
  for(const [offset,alpha] of [[0,1],[.2,.73],[.5,.22],[1,0]])
    g.addColorStop(offset,'rgba(255,255,255,'+alpha+')')
  ctx.fillStyle=g
  ctx.fillRect(0,0,128,128)
  return new T.CanvasTexture(canvas)
}

export function flame(){
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{clock:{value:0}},
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float clock;
      void main(){
        float y=v.y;
        float x=v.x-.5+.12*sin(y*7.-clock*18.)*y+.045*sin(y*14.-clock*26.)*y;
        float width=.37*pow(max(.0,1.-y),.73)*smoothstep(.0,.15,y);
        float d=abs(x)/max(.001,width);
        vec3 c=mix(vec3(1.,.94,.46),vec3(1.,.18,.01),smoothstep(.18,.93,d+.4*y));
        c=mix(vec3(.18,.69,1.),c,smoothstep(.04,.23,y));
        gl_FragColor=vec4(c,1.-smoothstep(.72,1.,d));
      }`
  })
  const mesh=new T.Mesh(new T.PlaneGeometry(.51,.78).translate(0,.39,0),mat)
  mesh.visible=false
  return mesh
}

export function fuseSpark(){
  return new T.Mesh(new T.PlaneGeometry(1.5,1.5),new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`varying vec2 p;
      void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
      void main(){
        float r=length(p),a=atan(p.y,p.x);
        float rays=pow(.5+.5*cos(9.*a+.8*sin(5.*a)),11.);
        float heat=exp(-r*r*10.);
        float core=1.-smoothstep(.12,.27,r+.018*sin(7.*a));
        vec3 color=vec3(1.,.39,.055)*heat+vec3(1.,.94,.78)*core;
        color+=vec3(1.,.71,.24)*rays*(1.-smoothstep(.13,.91,r));
        gl_FragColor=vec4(color,1.);
      }`
  }))
}

type Kind='spark'|'smoke'|'paper'|'fiber'|'debris'
export class Effects{
  mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),320)
  sparks:T.InstancedMesh
  smoke:T.Sprite[]=[]
  particles=Array.from({length:320},()=>({
    p:new T.Vector3(),v:new T.Vector3(),color:new T.Color(),life:0,max:0,size:0,kind:'spark' as Kind
  }))
  cursor=0
  dummy=new T.Object3D()
  private tint=new T.Color()
  reduced=false
  constructor(scene:T.Scene,map:T.Texture){
    this.mesh.frustumCulled=false
    this.sparks=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
      map,transparent:true,opacity:1.85,blending:T.AdditiveBlending,depthWrite:false
    }),this.particles.length)
    this.sparks.frustumCulled=false
    // Create the instanced color buffers before compiling the particle shaders.
    this.mesh.setColorAt(0,this.tint)
    this.sparks.setColorAt(0,this.tint)
    scene.add(this.mesh,this.sparks)
    for(let i=0;i<22;i++){
      const s=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false}))
      s.visible=false
      this.smoke.push(s)
      scene.add(s)
    }
  }
  burst(p:T.Vector3,kind:Kind,n:number){
    if(this.reduced)n=Math.ceil(n*.22)
    for(let i=0;i<n;i++){
      const a=this.particles[this.cursor++%this.particles.length]
      a.kind=kind
      a.p.copy(p)
      const r=Math.random
      a.v.set(r()-.5,r()-.23,r()-.35).multiplyScalar(kind==='smoke'?1.6:kind==='paper'?11:kind==='debris'?14:6)
      if(kind==='paper'){a.v.x=-Math.sign(p.x)*r()*5;a.v.y=4+r()*6}
      a.life=a.max=kind==='paper'?1.6:kind==='smoke'?.85:.23+r()*.27
      a.size=.014+r()*.026
      if(kind!=='spark')a.color.set(kind==='paper'?[0xff5271,0xffcb24,0x8dffb4,0xfff4dc,0x93a7ff][i%5]:
        kind==='fiber'?0xffe2ae:kind==='debris'?0x262331:0xccc7ba)
    }
  }
  update(dt:number){
    const d=this.dummy
    let count=0,clouds=0,sparks=0
    const tint=this.tint
    for(const a of this.particles){
      if(a.life<=0)continue
      a.life-=dt
      const f=clamp(a.life/a.max)
      a.p.addScaledVector(a.v,dt)
      if(a.kind==='smoke'){
        const s=this.smoke[clouds]
        if(!s)continue
        clouds++
        s.visible=true
        s.position.copy(a.p)
        s.scale.setScalar(.22+1.3*(1-f))
        s.material.opacity=.42*f
        s.material.color.copy(a.color)
        a.v.y+=dt
        continue
      }
      a.v.y-=dt*10
      if(a.p.y<0){a.p.y=0;a.v.y*=-.25}
      d.position.copy(a.p)
      const size=a.size*Math.sqrt(f)
      if(a.kind==='spark'){
        d.scale.set(.021+size,.115+size*(2+a.v.length()),1)
        d.rotation.set(0,0,-Math.atan2(a.v.x,a.v.y))
        d.updateMatrix()
        this.sparks.setMatrixAt(sparks,d.matrix)
        tint.setRGB(1,.12+.78*f*f,.015+.48*f*f).multiplyScalar(Math.min(1.5,4*f))
        this.sparks.setColorAt(sparks++,tint)
        continue
      }
      d.scale.set(size*3,size*(a.kind==='fiber'?1:5),size)
      d.rotation.set(f*15,f*9,a.p.x+f*14)
      d.updateMatrix()
      this.mesh.setMatrixAt(count,d.matrix)
      this.mesh.setColorAt(count++,a.color)
    }
    for(let i=clouds;i<this.smoke.length;i++)this.smoke[i].visible=false
    this.mesh.count=count
    this.sparks.count=sparks
    if(sparks)this.sparks.instanceMatrix.needsUpdate=this.sparks.instanceColor!.needsUpdate=true
    if(count)this.mesh.instanceMatrix.needsUpdate=this.mesh.instanceColor!.needsUpdate=true
  }
}

// Layered impact rays and a rolling cloud of hot gas, then drifting ash.
export function explosion(scene:T.Scene){
  const group=new T.Group()
  scene.add(group)
  const outline=new T.Shape()
  for(let i=0;i<40;i++){
    const a=i*Math.PI/20,r=i%2?.39:.73+.27*Math.random()
    const x=r*Math.cos(a),y=r*Math.sin(a)
    if(i===0)outline.moveTo(x,y)
    else outline.lineTo(x,y)
  }
  const shape=new T.ShapeGeometry(outline)
  const rays=[0xff753a,0xffd94f,0xfffbd1].map((color,i)=>{
    const m=new T.Mesh(shape,new T.MeshBasicMaterial({color,transparent:true,depthWrite:false}))
    m.position.z=-.4+i*.02
    m.renderOrder=i+1
    group.add(m)
    return m
  })
  const cloud=new T.InstancedMesh(new T.SphereGeometry(1,22,14),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{age:{value:0}},
    vertexShader:`varying vec3 v; varying vec3 normalV;
    void main(){
      v=position+instanceMatrix[3].xyz;
      normalV=normalMatrix*normal;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec3 v; varying vec3 normalV; uniform float age;
    void main(){
      vec3 p=v*5.+age*vec3(0.,-2.,3.);
      float n=sin(p.x+sin(p.z))*cos(p.y)+.46*sin(p.y*2.4+p.z)*cos(p.x*2.2);
      float k=n*.12+dot(normalize(normalV),vec3(-.35,.45,.61))*.33;
      float heat=1.-smoothstep(.09,.55,age-k*.46);
      vec3 c=mix(vec3(.33,.32,.36),vec3(.98,.94,.85),clamp(.45+k*1.65,0.,1.));
      c=mix(c,vec3(1.,.37,.07),smoothstep(.03,.37,heat));
      c=mix(c,vec3(1.,.85,.34),smoothstep(.4,.73,heat));
      c=mix(c,vec3(1.,1.,.9),smoothstep(.74,1.1,heat+k));
      gl_FragColor=vec4(c,1.-smoothstep(.49,1.,age-k*.34));
    }`
  }),24)
  cloud.frustumCulled=false
  cloud.renderOrder=5
  group.add(cloud)
  const dummy=new T.Object3D()
  return (ms:number,center:T.Vector3,size:number,reduced:boolean)=>{
    group.visible=ms>=0&&ms<1180
    if(!group.visible)return
    group.position.copy(center)
    group.scale.setScalar(size*(reduced?.68:1))
    const age=ms/1000
    rays.forEach((m,i)=>{
      m.scale.setScalar((4.3-i*.66)*Math.min(1,.3+age*8))
      m.material.opacity=clamp((.38-age)*7)
    })
    cloud.material.uniforms.age.value=age
    const spread=1-Math.exp(-age*11)
    for(let i=0;i<cloud.count;i++){
      const a=i*2.4,r=Math.sqrt(i/cloud.count)*spread*(1.18+age)
      dummy.position.set(Math.cos(a)*r+age*age*.68,Math.sin(a)*r+.37+age*age*2.3,1.1+Math.sin(i*5)*.4)
      dummy.scale.setScalar((.42+spread*.57)*(1-i/56)*(1-clamp((age-.54)*2)))
      dummy.updateMatrix()
      cloud.setMatrixAt(i,dummy.matrix)
    }
    cloud.instanceMatrix.needsUpdate=true
  }
}

export function fuelWindow(){
  const material=new T.ShaderMaterial({
    uniforms:{tilt:{value:0},wave:{value:0},light:{value:1}},
    vertexShader:`varying vec2 p;
      void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
      uniform float tilt,wave,light;
      void main(){
        float c=cos(tilt),s=sin(tilt);
        vec2 q=mat2(c,s,-s,c)*p;
        float d=q.y+wave*(q.x+.22*sin(4.*q.x))-.07*q.x*q.x;
        vec3 glass=mix(vec3(.25,.15,.10),vec3(.62,.44,.32),.5-.5*q.y);
        vec3 fuel=mix(vec3(.97,.41,.08),vec3(1.,.72,.32),smoothstep(-.83,.03,d));
        vec3 rgb=mix(fuel,glass,smoothstep(-.018,.018,d));
        rgb+=vec3(.42,.31,.18)*(1.-smoothstep(.0,.045,abs(d)));
        rgb*=1.-.46*smoothstep(.67,1.,length(p));
        float reflection=length((p-vec2(-.37,.31))*vec2(1.,1.18));
        rgb=mix(rgb,vec3(1.,.97,.92),.43*(1.-smoothstep(.26,.36,reflection)));
        gl_FragColor=vec4(rgb*light,1.);
      }`
  })
  const mesh=new T.Mesh(new T.CircleGeometry(.196,48),material)
  mesh.position.set(0,-.8,.282)
  return mesh
}
