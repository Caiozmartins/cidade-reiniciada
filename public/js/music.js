// Original instrumental scores. No recordings or samples from the reference video.
export const TRACKS=[
 {title:'Luzes da estação',mood:'R&B suave · piano elétrico',bpm:78,chords:[[53,60,64,67,72],[52,59,62,67,71],[50,57,60,64,69],[48,55,59,62,67]],melody:[76,-1,74,72,-1,71,67,-1,69,72,-1,74,71,-1,67,-1]},
 {title:'Entre ruas e estrelas',mood:'Neo-soul · groove noturno',bpm:84,chords:[[57,64,67,71,74],[55,62,65,69,72],[53,60,64,67,71],[52,59,62,67,69]],melody:[79,76,-1,74,71,-1,74,72,-1,69,67,69,-1,72,71,-1]},
 {title:'Depois da meia-noite',mood:'R&B instrumental · andamento leve',bpm:72,chords:[[50,57,60,64,67],[55,62,65,69,72],[48,55,59,62,66],[53,60,64,67,71]],melody:[74,-1,72,69,67,-1,64,-1,67,69,72,-1,71,67,-1,64]}
];
const hz=midi=>440*2**((midi-69)/12);
export class Soundtrack{
 constructor({track=0,volume=35,onChange=()=>{}}={}){this.track=track;this.volume=volume;this.onChange=onChange;this.playing=false;this.nodes=new Set();this.timer=null;this.hiddenPause=false;this.step=0;this.bar=0;this.started=false;this.enabled=true;document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.playing){this.pause();this.hiddenPause=true;}else if(!document.hidden&&this.hiddenPause){this.hiddenPause=false;this.play();}});}
 init(){if(this.ctx)return;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Áudio não é compatível com este navegador.');this.ctx=new AC();const c=this.ctx;this.master=c.createGain();this.master.gain.value=0;this.limiter=c.createDynamicsCompressor();this.limiter.threshold.value=-16;this.limiter.knee.value=12;this.limiter.ratio.value=4;this.limiter.attack.value=.01;this.limiter.release.value=.25;this.master.connect(this.limiter);this.limiter.connect(c.destination);
  this.reverb=c.createConvolver();const len=Math.floor(c.sampleRate*1.8),impulse=c.createBuffer(2,len,c.sampleRate);for(let channel=0;channel<2;channel++){const a=impulse.getChannelData(channel);for(let i=0;i<len;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.5)*.35;}this.reverb.buffer=impulse;this.reverbGain=c.createGain();this.reverbGain.gain.value=.24;this.reverb.connect(this.reverbGain);this.reverbGain.connect(this.master);
  this.noise=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const a=this.noise.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
 }
 setVolume(v){this.volume=Math.max(0,Math.min(100,Number(v)||0));if(this.ctx)this.master.gain.setTargetAtTime(this.playing?this.volume/100:0,this.ctx.currentTime,.1);this.notify();}
 async play(){try{this.init();await this.ctx.resume();if(this.playing)return;this.playing=true;this.started=true;this.nextTime=this.ctx.currentTime+.12;this.master.gain.cancelScheduledValues(this.ctx.currentTime);this.master.gain.setTargetAtTime(this.volume/100,this.ctx.currentTime,.25);this.tick();this.timer=setInterval(()=>this.tick(),60);this.notify();}catch(e){this.playing=false;this.notify(e.message);}}
 pause(){this.playing=false;this.hiddenPause=false;clearInterval(this.timer);this.timer=null;if(this.ctx){const now=this.ctx.currentTime;this.master.gain.cancelScheduledValues(now);this.master.gain.setTargetAtTime(0,now,.045);for(const n of this.nodes)try{n.stop(now+.18);}catch{}}this.notify();}
 next(){this.select((this.track+1)%TRACKS.length);}
 select(index){const resume=this.playing;this.pause();this.track=index;this.step=0;this.bar=0;if(resume)this.play();else this.notify();}
 notify(error=null){this.onChange({playing:this.playing,track:this.track,volume:this.volume,error});}
 own(node,end){this.nodes.add(node);node.onended=()=>{this.nodes.delete(node);node.disconnect();};node.start(end.start);node.stop(end.stop);}
 tone(note,time,duration,volume,type='keys',pan=0){const c=this.ctx;const gain=c.createGain();const stereo=c.createStereoPanner();stereo.pan.value=pan;const filter=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=type==='bass'?650:2400;gain.connect(filter);filter.connect(stereo);stereo.connect(this.master);if(type!=='bass')stereo.connect(this.reverb);
  gain.gain.setValueAtTime(0,time);gain.gain.linearRampToValueAtTime(volume,time+.016);gain.gain.exponentialRampToValueAtTime(Math.max(volume*.26,.0001),time+duration*.7);gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
  const voice=c.createOscillator();voice.type='sine';voice.frequency.value=hz(note);voice.connect(gain);this.own(voice,{start:time,stop:time+duration+.04});
  if(type==='keys'){const tine=c.createOscillator();tine.type='sine';tine.frequency.value=hz(note)*2.002;const tineGain=c.createGain();tineGain.gain.setValueAtTime(volume*.40,time);tineGain.gain.exponentialRampToValueAtTime(.0001,time+.45);tine.connect(tineGain);tineGain.connect(filter);this.own(tine,{start:time,stop:time+.5});}
 }
 kick(time,soft=false){const c=this.ctx,osc=c.createOscillator(),gain=c.createGain();osc.frequency.setValueAtTime(125,time);osc.frequency.exponentialRampToValueAtTime(43,time+.12);gain.gain.setValueAtTime(soft?.10:.19,time);gain.gain.exponentialRampToValueAtTime(.0001,time+.23);osc.connect(gain);gain.connect(this.master);this.own(osc,{start:time,stop:time+.25});}
 percussion(time,kind,soft=false){const c=this.ctx,source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();source.buffer=this.noise;filter.type=kind==='hat'?'highpass':'bandpass';filter.frequency.value=kind==='hat'?6800:1900;filter.Q.value=.8;const dur=kind==='hat'?.055:.14;gain.gain.setValueAtTime((kind==='hat'?.029:.08)*(soft?.55:1),time);gain.gain.exponentialRampToValueAtTime(.0001,time+dur);source.connect(filter);filter.connect(gain);gain.connect(this.master);this.own(source,{start:time,stop:time+dur+.01});if(kind==='snare')this.tone(51,time,.09,.03,'bass');}
 tick(){if(!this.playing)return;const c=this.ctx;if(this.nextTime<c.currentTime-.5)this.nextTime=c.currentTime+.08;while(this.nextTime<c.currentTime+.24){const track=TRACKS[this.track],sixteenth=60/track.bpm/4,step=this.step,bar=this.bar,chord=track.chords[Math.floor(bar/2)%track.chords.length];const t=this.nextTime+(step%2?sixteenth*.15:0);const intro=bar<4,breakdown=bar>=16&&bar<20;
   if(step===0){chord.forEach((n,i)=>this.tone(n,t+i*.012,60/track.bpm*3.7,.027,'keys',(i-2)*.12));if(bar%2===0)this.tone(chord[0]+12,t,60/track.bpm*7,.016,'pad',-.25);}
   if(step===10&&!breakdown)chord.slice(1,4).forEach((n,i)=>this.tone(n,t+i*.013,60/track.bpm,.019,'keys',.15));
   if([0,7,10].includes(step)&&!breakdown)this.kick(t,step===7);if([4,12].includes(step)&&!intro&&!breakdown)this.percussion(t,'snare');if(step%2===0&&!breakdown)this.percussion(t,'hat',step%4!==0);if(step===15&&bar%4===3&&!intro)this.percussion(t,'hat',true);
   if([0,6,10,14].includes(step)){const bass=chord[0]-12+(step===14?7:0);this.tone(bass,t,sixteenth*(step===0?5:2.4),.105,'bass');}
   if(!intro&&step%4===2){const n=track.melody[(bar*4+Math.floor(step/4))%track.melody.length];if(n>=0)this.tone(n,t,sixteenth*3.5,.027,'keys',.24);}
   this.nextTime+=sixteenth;this.step=(step+1)%16;if(!this.step){this.bar++;if(this.bar>=32){this.track=(this.track+1)%TRACKS.length;this.bar=0;this.notify();}}
  }}
}
