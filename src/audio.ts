export class Sound {
  muted=false
  ctx?:AudioContext
  bus!:GainNode
  buffer!:AudioBuffer
  loop?:AudioBufferSourceNode
  async unlock(){
    if(!window.AudioContext)return
    if(!this.ctx){
      const c=this.ctx=new AudioContext()
      this.bus=c.createGain()
      this.bus.connect(c.createDynamicsCompressor()).connect(c.destination)
      this.buffer=c.createBuffer(1,c.sampleRate,c.sampleRate)
      const data=this.buffer.getChannelData(0)
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    }
    this.bus.gain.value=this.muted?0:.54
    if(this.ctx.state!=='running')await this.ctx.resume()
  }
  burn(on:boolean){
    if(!on){this.loop?.stop();this.loop=undefined}
    if(!on||!this.ctx||this.loop)return
    const s=this.loop=this.ctx.createBufferSource()
    s.buffer=this.buffer
    s.loop=true
    const filter=this.ctx.createBiquadFilter()
    filter.type='bandpass'
    filter.frequency.value=3200
    const gain=this.ctx.createGain()
    gain.gain.value=.18
    s.connect(filter).connect(gain).connect(this.bus)
    s.start()
  }
  play(key:string){
    const c=this.ctx
    if(!c||this.muted||document.hidden)return
    const sound=(hz:number,end:number,duration:number,volume:number,delay=0,
      attack=.004,filterType:BiquadFilterType='bandpass',q=1,from=end)=>{
      const start=c.currentTime+delay
      const gain=c.createGain()
      gain.gain.setValueAtTime(.0001,start)
      gain.gain.exponentialRampToValueAtTime(volume,start+attack)
      gain.gain.exponentialRampToValueAtTime(.0001,start+duration)
      gain.connect(this.bus)
      if(hz){
        const osc=c.createOscillator()
        osc.frequency.setValueAtTime(hz,start)
        osc.frequency.exponentialRampToValueAtTime(end,start+duration)
        osc.connect(gain)
        osc.start(start)
        osc.stop(start+duration)
      }else{
        const src=c.createBufferSource(),filter=c.createBiquadFilter()
        filter.type=filterType
        filter.Q.value=q
        filter.frequency.setValueAtTime(from,start)
        if(from!==end)filter.frequency.exponentialRampToValueAtTime(end,start+duration)
        src.buffer=this.buffer
        src.connect(filter).connect(gain)
        src.start(start,Math.random()*(1-duration),duration)
      }
    }
    const metal=(base:number,duration:number,volume:number,delay=0)=>{
      for(const [ratio,decay,gain] of [[1,1,1],[2.76,.625,.526],[5.4,.456,.357],[8.93,.36,.27]]){
        const hz=base*ratio
        if(hz<c.sampleRate/2)sound(hz,hz,decay*duration,gain*volume,delay,.001)
      }
    }
    switch(key){
      case 'press':
        metal(1980,.09,.09)
        sound(0,3600,.05,.3,0,.012,'bandpass',1.4,1900)
        break
      case 'short':
        metal(1480,.07,.1)
        sound(0,2700,.028,.42,0,.002,'bandpass',1.4)
        sound(210,120,.08,.3,.045,.001)
        metal(980,.09,.07,.05)
        break
      case 'slide': sound(0,2600,.115,.26);sound(460,960,.112,.16);sound(1250,860,.058,.12,.074);break
      case 'step': sound(230,94,.075,.16);sound(0,850,.063,.18);break
      case 'hiss': sound(0,3900,.72,.24);sound(0,2400,.53,.21,.23);break
      case 'lid':
        sound(0,3400,.12,.6,0,.03,'bandpass',5,1500)
        metal(2350,.08,.05,.10)
        break
      case 'strike': case 'dud': {
        const power=key==='strike'?1:.8
        for(let i=0;i<6;i++)sound(0,2600+520*i,.022,1.5*power*(1-.07*i),.011*i,.002,'bandpass',1.1)
        sound(0,7600,.09,.42*power,.05,.002,'highpass',.6,5200)
        metal(1240,.05,.09*power)
        break
      }
      case 'flame':sound(0,900,.22,.7,0,.03,'lowpass',.8,380);break
      case 'ignite':sound(0,5200,.09,.75,0,.002,'highpass',.5,1800);sound(420,130,.07,.32,0,.001);break
      case 'out':sound(0,6800,.06,.15);break
      case 'snip':
        sound(0,6100,.045,.84);sound(0,3600,.03,.72,.035)
        sound(2850,1550,.19,.21,.036);sound(200,72,.1,.31);break
      case 'empty':
        sound(0,7800,.045,1.3,0,.004,'bandpass',1.6,2400)
        sound(0,3000,.03,1.3,.036,.002,'highpass',.7)
        metal(2140,.4,.34,.036)
        sound(260,90,.07,.35,.036,.001)
        for(const delay of [.096,.261,.427]){
          metal(1320,.08,.22,delay)
          sound(0,2300,.03,.6,delay,.002,'bandpass',2)
        }
        break
      case 'fail': sound(0,3800,.077,.6);sound(0,1850,.09,.58,.083);sound(340,90,.42,.37,.11);break
      case 'boom':
        sound(0,2900,.15,.85);sound(0,540,.92,1.15);sound(136,29,.78,.92)
        sound(0,180,1,.87,.086);sound(0,900,.46,.38,.22);break
      case 'beat': sound(91,45,.19,.34);sound(84,42,.16,.3,.17);break
      case 'tap':sound(0,1300,.09,.22);sound(205,78,.07,.13);break
      case 'grow':sound(0,3100,.38,.24,0,.08,'bandpass',2,410);sound(245,740,.24,.072);break
      case 'land':sound(160,51,.12,.3);sound(0,500,.12,.36);break
      case 'swap':sound(0,1150,.36,.52);break
      case 'duck':sound(630,285,.16,.29);sound(650,290,.14,.26,.13);break
      case 'crab':sound(0,4100,.08,.64);sound(0,3600,.08,.64,.1);break
      case 'toast':sound(250,990,.24,.24);break
      case 'over': sound(450,350,.32,.24);sound(300,140,.51,.33,.23);break
      case 'win': case 'clear': case 'boss': {
        // Dry, crisp applause: short band-passed claps in overlapping streams.
        const between=(min:number,max:number)=>min+Math.random()*(max-min)
        const rounds=key==='boss'?9:7
        for(let stream=0;stream<6;stream++){
          let at=.17+stream*.038
          const pitch=between(1190,1750),gap=between(.12,.15)
          for(let hit=0;hit<rounds;hit++){
            sound(0,pitch*between(.92,1.08),.028,.59*(1-.8*hit/(rounds-1))*between(.68,1),at,.002,'bandpass',1.5)
            at+=gap*between(.9,1.12)
          }
        }
        for(let i=0;i<(key==='win'?2:key==='clear'?3:5);i++){
          const hz=[523,659,784,1047,1319][i]
          sound(hz,hz,.31,.17,.1+i*.075)
          sound(0,6800,.11,.09,.3+i*.085)
        }
        break
      }
    }
  }
}
