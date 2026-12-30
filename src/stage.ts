import * as T from 'three'
import {gradient} from './effects.ts'

export function stage(canvas:HTMLCanvasElement){
  const mobile=matchMedia('(pointer: coarse)').matches
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(25,1,.5,80)
  const key=new T.DirectionalLight(0xfff1dc,2.6)
  key.position.set(-5.2,9,11)
  key.target.position.set(0,-.6,0)
  key.castShadow=true
  key.shadow.mapSize.setScalar(mobile?1024:2048)
  Object.assign(key.shadow.camera,{left:-6,right:6,top:8,bottom:-5,near:2,far:32})
  key.shadow.bias=-.0004
  key.shadow.normalBias=.02
  key.shadow.radius=3
  const rim=new T.DirectionalLight(0xbffff4,1.5)
  rim.position.set(5,5,-7)
  const glow=new T.PointLight(0xff8b2e,0,4)
  scene.add(key,key.target,rim,glow,new T.HemisphereLight(0xfff8de,0x65b9b6,.76))

  // Studio softboxes reflected in the clear coat and metal.
  const studio=new T.Scene()
  studio.background=new T.Color(0x193941)
  for(const [x,y,z,w,h,power] of [[-3,6,2,3,1.5,3],[4,4,-3,3,1,7],[-5,0,1,.55,4,4],[1,0,6,2,2,.18],[0,-4,3,4,1,.17]]){
    const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(power,power,power)}))
    panel.position.set(x,y,z)
    panel.lookAt(0,0,0)
    studio.add(panel)
  }
  const pmrem=new T.PMREMGenerator(renderer)
  scene.environment=pmrem.fromScene(studio,.04).texture
  pmrem.dispose()

  const shape=new T.Shape()
  shape.moveTo(13,0)
  shape.lineTo(-1.5,0)
  shape.quadraticCurveTo(-4.10,0,-4.10,2.25)
  shape.lineTo(-4.10,22)
  const pts=shape.getPoints(32)
  const geometry=new T.PlaneGeometry(100,1,1,pts.length-1)
  pts.forEach(({x,y},i)=>{
    geometry.attributes.position.setXYZ(i*2,-50,y,x)
    geometry.attributes.position.setXYZ(i*2+1,50,y,x)
  })
  geometry.computeVertexNormals()
  const bg=new T.ShadowMaterial({transparent:false,side:T.DoubleSide})
  const resolution={value:new T.Vector2()},dim={value:1}
  bg.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{resolution,dim})
    shader.fragmentShader='uniform vec2 resolution; uniform float dim;\n'+shader.fragmentShader.replace(
      'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',`
      vec2 uv=gl_FragCoord.xy/resolution;
      vec2 q=(uv-vec2(.5,.54))*vec2(resolution.x/resolution.y, .70);
      float d=length(q);
      vec3 edge=mix(vec3(.14,.38,.40),vec3(.064,.30,.31),smoothstep(.0,.4,uv.y));
      vec3 teal=mix(vec3(.31,.79,.70),vec3(.09,.55,.51),smoothstep(0.,.34,d));
      vec3 c=mix(teal,edge,smoothstep(.20,.54,abs(q.x)));
      c=mix(c,vec3(.22,.55,.55),.58*(1.-smoothstep(.0,.22,uv.y)));
      c*=mix(vec3(.54,.76,.79),vec3(1.),getShadowMask())*dim;
      gl_FragColor=vec4(pow(c,vec3(2.2)),1.);
    `)
  }
  const wall=new T.Mesh(geometry,bg)
  wall.receiveShadow=true
  scene.add(wall)
  const map=gradient()
  let dpr=Math.min(mobile?1.75:2,devicePixelRatio)
  const viewport={bottom:0,height:0}
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    viewport.height=h
    viewport.bottom=(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom'))||0)/h
    if(resolution.value.x===Math.floor(w*dpr)&&resolution.value.y===Math.floor(h*dpr))return
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    renderer.setDrawingBufferSize(w,h,dpr)
    renderer.getDrawingBufferSize(resolution.value)
  }
  resize()
  window.addEventListener('resize',resize)
  window.visualViewport?.addEventListener('resize',resize)
  function lowerQuality(){
    if(dpr>1){dpr=Math.max(1,dpr-.25);resize()}
  }
  return {renderer,scene,camera,key,glow,dim,map,lowerQuality,resize,resolution,viewport}
}
