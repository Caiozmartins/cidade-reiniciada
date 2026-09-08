import * as T from '../vendor/three/three.module.min.js';
import {SIZE,BLOCKS,STATIONS,MISSIONS,key} from './engine.js';

const C={road:0x40575a,paving:0x6e8582,grass:0x416f62,soil:0x274d47,cream:0xc0c3a7,teal:0x45797a,dark:0x253d43,mint:0xb2eebf,amber:0xf2bc73,leaf:0x527e63};
export class World{
 constructor(container,onInspect){
  this.container=container;this.onInspect=onInspect;this.state=null;this.lastTime=0;this.angle=.79;this.targetAngle=.79;this.zoom=1;this.targetZoom=1;this.motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  this.scene=new T.Scene();this.scene.background=new T.Color(0x183238);this.scene.fog=new T.FogExp2(0x183238,.023);
  this.camera=new T.OrthographicCamera(-8,8,8,-8,.1,100);this.focus=new T.Vector3(0,0,0);
  this.renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.23;container.appendChild(this.renderer.domElement);
  this.scene.add(new T.HemisphereLight(0xbce2db,0x29404b,2.2));
  const sun=new T.DirectionalLight(0xffe4b1,3.2);sun.position.set(-7,14,8);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:.5,far:40});sun.shadow.normalBias=.04;this.scene.add(sun);
  this.fill=new T.DirectionalLight(0x7dceda,1.5);this.fill.position.set(8,5,-8);this.scene.add(this.fill);
  this.materials=new Map();this.boxGeo=new T.BoxGeometry(1,1,1);this.tiles=[];this.windows=[];this.lamps=[];this.wheels=[];this.scraps=new Map();this.treeTops=[];this.makeCity();this.makeRobot();
  this.cursor=new T.Mesh(new T.RingGeometry(.40,.46,4),new T.MeshBasicMaterial({color:C.mint,transparent:true,opacity:.8,side:T.DoubleSide}));this.cursor.rotation.x=-Math.PI/2;this.cursor.rotation.z=Math.PI/4;this.cursor.position.y=.062;this.cursor.visible=false;this.scene.add(this.cursor);
  this.ray=new T.Raycaster();this.pointer=new T.Vector2();let down=null,moved=false;
  const canvas=this.renderer.domElement;
  canvas.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY,angle:this.targetAngle};moved=false;canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(down){const dx=e.clientX-down.x;if(Math.abs(dx)>5||Math.abs(e.clientY-down.y)>5)moved=true;this.targetAngle=down.angle-dx*.006;canvas.style.cursor='grabbing';}else{const hit=this.pick(e);canvas.style.cursor=hit?'crosshair':'grab';if(hit){this.cursor.visible=true;this.cursor.position.x=hit.x-4;this.cursor.position.z=hit.z-4;}else this.cursor.visible=false;}});
  canvas.addEventListener('pointerup',e=>{if(!moved){const hit=this.pick(e);if(hit)this.onInspect(hit);}down=null;canvas.style.cursor='grab';});canvas.addEventListener('pointercancel',()=>{down=null;});canvas.addEventListener('pointerleave',()=>{this.cursor.visible=false;});
  canvas.addEventListener('wheel',e=>{e.preventDefault();this.changeZoom(e.deltaY>0?-.10:.10);},{passive:false});
  this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);this.resize();this.loop=this.loop.bind(this);requestAnimationFrame(this.loop);
 }
 mat(color,emissive=0,metalness=0){const k=`${color}-${emissive}-${metalness}`;if(!this.materials.has(k))this.materials.set(k,new T.MeshStandardMaterial({color,roughness:.78,metalness,emissive,emissiveIntensity:emissive?1:0}));return this.materials.get(k);}
 box(parent,x,y,z,w,h,d,color,extra={}){const mesh=new T.Mesh(this.boxGeo,this.mat(color,extra.emissive||0,extra.metalness||0));mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.castShadow=extra.shadow!==false;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
 cyl(parent,x,y,z,r1,r2,h,color,sides=12){const mesh=new T.Mesh(new T.CylinderGeometry(r1,r2,h,sides),this.mat(color));mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
 label(text,x,y,z,color='#cee8d2',scale=1){const canvas=document.createElement('canvas');let ctx=canvas.getContext('2d');ctx.font='500 30px monospace';canvas.width=Math.ceil(ctx.measureText(text).width+34);canvas.height=58;ctx=canvas.getContext('2d');ctx.fillStyle='#132a30dd';ctx.beginPath();ctx.roundRect(1,1,canvas.width-2,56,8);ctx.fill();ctx.font='500 30px monospace';ctx.textAlign='center';ctx.fillStyle=color;ctx.fillText(text,canvas.width/2,39);const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;const sprite=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));sprite.position.set(x,y,z);sprite.userData.labelRatio=canvas.width/58;sprite.userData.labelScale=Math.max(.85,scale);sprite.renderOrder=3;this.scene.add(sprite);(this.labels??=[]).push(sprite);return sprite;}

 makeCity(){
  const s=this.scene;
  this.box(s,0,-.48,0,10,.78,10,0x213e40);this.box(s,0,-.11,0,9.65,.18,9.65,0x62817b);this.box(s,0,-.67,0,10.08,.13,10.08,0x152f35);
  this.box(s,0,-1.03,0,200,.05,200,0x173138,{shadow:false});
  for(let x=0;x<SIZE;x++)for(let z=0;z<SIZE;z++){
   const sidewalk=BLOCKS.has(key(x,z))||x===0||x===8||z===0||z===8;const tile=this.box(s,x-4,sidewalk?.015:0,z-4,.97,sidewalk?.12:.06,.97,sidewalk?C.paving:((x+z)%3?C.road:0x435c5d),{shadow:false});tile.userData={x,z};this.tiles.push(tile);
   if(!sidewalk&&z===5&&x%2===0)this.box(s,x-4,.035,z-4,.35,.008,.035,0x9caa91,{shadow:false});
   if(!sidewalk&&x===6&&z%2===0)this.box(s,x-4,.035,z-4,.03,.008,.28,0x9caa91,{shadow:false});
  }
  for(let i=0;i<4;i++)this.box(s,2+i*.13,.05,2.35,.07,.008,.40,0xafb7a1,{shadow:false});
  this.building(-3.5,-3.5,1.75,1.7,2.4,C.cream,'oficina');
  this.building(3.5,-3.5,1.72,1.74,1.9,C.teal,'apto');
  this.building(-3.5,3.5,1.72,1.74,1.2,0xaaa885,'loja');
  this.building(3.5,3.5,1.72,1.74,2.15,0x899e93,'apto');
  // Workshop canopy, tools and entrance.
  this.box(s,-2.43,1.02,-3.25,.7,.10,1.4,0x497473);this.box(s,-2.18,.5,-2.65,.06,1,.06,C.dark);this.box(s,-2.18,.5,-3.85,.06,1,.06,C.dark);
  for(let i=0;i<5;i++)this.box(s,-2.45,1.08,-3.85+i*.28,.72,.04,.14,0xb9bd9a);
  this.box(s,-2.7,.2,-2.35,.65,.4,.35,0x485f5d);this.box(s,-2.7,.42,-2.35,.76,.06,.42,0xaeb3a1);
  this.label('OFICINA  /  01',-3.5,3.05,-3.5,'#d6dec0',.92);
  // Rooftop water tank and antenna.
  this.cyl(s,3.3,2.26,-3.65,.31,.31,.65,0xa3b4aa,16);this.cyl(s,3.3,2.6,-3.65,.34,.34,.06,C.dark,16);
  this.box(s,3.93,2.35,-3.1,.03,1,.03,C.dark);this.box(s,3.93,2.7,-3.1,.42,.02,.02,C.dark);
  // Urban gardens along the sides, with varying broadleaf trees.
  [[-4.22,-1.7,.80],[-4.22,1.4,.9],[-1.4,-4.2,.72],[1.35,-4.2,1.03],[4.25,-1.65,.7],[4.25,1.55,.9],[-1.6,4.22,.76],[1.1,4.22,.75]].forEach(([x,z,size],i)=>this.tree(x,z,size,i));
  this.tree(-2.6,1.82,.65,3);this.tree(1,-2.6,.7,6);
  [[-2,2],[1,-2],[-1,-3]].forEach(([x,z])=>{this.box(s,x,.1,z,.7,.2,.65,C.soil);this.box(s,x,.22,z,.76,.1,.72,0x6d8576);for(let i=0;i<5;i++)this.cyl(s,x-.22+i*.11,.34,z,.07,.10,.22,0x729968,5);});
  for(const [x,z]of [[-2.45,-1.3],[2.5,-1.3],[-2.4,2.4],[2.45,2.4]])this.lamp(x,z);
  // Cable crossing the district.
  for(const x of[-4.7,4.7]){this.cyl(s,x,.9,.85,.055,.075,1.8,0x52716c,8);this.box(s,x,1.76,.85,.45,.07,.07,0x354a47);}
  const curve=new T.QuadraticBezierCurve3(new T.Vector3(-4.7,1.8,.85),new T.Vector3(0,1.2,.85),new T.Vector3(4.7,1.8,.85));s.add(new T.Mesh(new T.TubeGeometry(curve,24,.012,4,false),this.mat(0x243d3d)));
  // Recharge pad.
  this.box(s,-3,.08,0,.77,.12,.77,0x324e4b);this.box(s,-3,.15,0,.59,.04,.59,0x6c9f8d);
  for(const x of[-3.29,-2.71])this.box(s,x,.19,0,.035,.03,.62,C.mint,{emissive:0x577950});
  this.box(s,-3.42,.48,-.27,.19,.85,.23,C.teal);this.box(s,-3.43,.71,-.14,.13,.16,.025,C.mint,{emissive:0x699977});this.label('RECARGA',-3,.82,.15,'#c3eac5',.63);
  // Deposit pad, workshop receiving crates behind the cell.
  this.box(s,-1,.08,2,.79,.11,.79,0x6c7c68);this.box(s,-1,.15,2,.57,.035,.57,0xb6b894);this.box(s,-1.43,.26,2.2,.3,.5,.38,0x8f9472);this.box(s,-1.43,.5,2.2,.34,.04,.4,0xced0a6);this.label('DEPÓSITO',-1,.78,2.15,'#e0d9ad',.63);
  // Generator: physical machinery beside its accessible service pad.
  this.generator=new T.Group();this.generator.position.set(3,0,0);s.add(this.generator);
  this.box(this.generator,0,.075,0,.84,.12,.82,0x73765e);this.box(this.generator,.26,.39,-.29,.58,.62,.42,C.dark);this.cyl(this.generator,.25,.82,-.3,.20,.23,.36,0x8fa498,12);this.cyl(this.generator,.25,1.02,-.3,.22,.22,.04,0xb5c7ae,12);
  this.generatorScreen=this.box(this.generator,.25,.49,-.066,.28,.18,.035,0xe9aa68,{emissive:0x432a0a});
  for(let i=0;i<3;i++)this.box(this.generator,.01+i*.16,.2,-.067,.06,.2,.02,0xb1b598);
  this.label('GERADOR',3,1.46,-.3,'#e9c995',.72);
  for(const child of this.generator.children){if(child.position.y>.1)child.position.x+=.5;}
  this.generatorLight=new T.PointLight(0xffd58f,0,6,2);this.generatorLight.position.set(3,1.4,0);s.add(this.generatorLight);
  // Central obstruction is removed only for the salvage tutorial.
  this.obstacle=new T.Group();s.add(this.obstacle);this.box(this.obstacle,0,.20,0,.72,.38,.5,0x77867b);const fallen=this.box(this.obstacle,.04,.44,.04,.8,.13,.18,0xa49e7b);fallen.rotation.y=.35;fallen.rotation.z=.16;
  // Sparse grass sprouts emerging through concrete.
  for(let i=0;i<24;i++){const x=Math.sin(i*17.33)*4.2,z=Math.cos(i*21.41)*4.2;if(Math.abs(x)<2.2&&Math.abs(z)<2)continue;this.box(s,x,.12,z,.025,.17,.025,0x799667);this.box(s,x+.045,.1,z+.025,.02,.13,.025,0x547c61);}
  // Goal ring and soft vertical locator.
  this.goalGroup=new T.Group();s.add(this.goalGroup);const ring=new T.Mesh(new T.RingGeometry(.31,.39,48),new T.MeshBasicMaterial({color:C.amber,transparent:true,opacity:.9,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.18;this.goalGroup.add(ring);this.goalRing=ring;
  const markerMat=new T.MeshBasicMaterial({color:C.amber,transparent:true,opacity:.28,side:T.DoubleSide,depthWrite:false});const marker=new T.Mesh(new T.CylinderGeometry(.34,.34,.8,32,1,true),markerMat);marker.position.y=.56;this.goalGroup.add(marker);this.goalMarker=marker;
  this.targetLabel=this.label('DESTINO',0,.95,0,'#f4ce8d',.58);
  this.particles=new T.BufferGeometry();const points=[];for(let i=0;i<45;i++)points.push(Math.sin(i*21.2)*6,Math.cos(i*15.6)*1.5+2,Math.cos(i*11.1)*6);this.particles.setAttribute('position',new T.Float32BufferAttribute(points,3));this.motes=new T.Points(this.particles,new T.PointsMaterial({color:0xe2d8a6,size:.025,transparent:true,opacity:.45}));s.add(this.motes);
 }
 building(x,z,w,d,h,color,type){const g=new T.Group();g.position.set(x,0,z);this.scene.add(g);this.box(g,0,h/2,0,w,h,d,color);this.box(g,0,.14,0,w+.09,.25,d+.09,C.dark);this.box(g,0,h+.05,0,w+.14,.15,d+.14,0x526c69);this.box(g,0,h+.14,0,w-.15,.1,d-.15,0x354f50);for(const dx of[-w/2,w/2])this.box(g,dx,h+.24,0,.06,.22,d+.14,0x95a995);for(const dz of[-d/2,d/2])this.box(g,0,h+.24,dz,w+.14,.22,.06,0x95a995);
  const levels=Math.max(1,Math.floor(h/.7));for(let level=0;level<levels;level++){const y=.55+level*.65;for(const dx of[-.43,.3]){this.box(g,dx,y,d/2+.012,.39,.43,.025,C.dark);const pane=this.box(g,dx,y,d/2+.03,.31,.34,.016,0x789591);pane.material=pane.material.clone();this.windows.push(pane);this.box(g,dx,y-.24,d/2+.07,.44,.045,.13,0x849c8c);}for(const dz of[-.42,.33]){this.box(g,w/2+.014,y,dz,.025,.43,.39,C.dark);const pane=this.box(g,w/2+.03,y,dz,.016,.34,.31,0x789591);pane.material=pane.material.clone();this.windows.push(pane);}}
  this.box(g,-.42,.43,d/2+.03,.36,.72,.05,0x355154);this.box(g,-.42,.65,d/2+.07,.28,.22,.025,0x89a39a);this.box(g,-.28,.4,d/2+.09,.025,.025,.02,C.amber);
  if(type==='loja'){this.box(g,.25,.71,d/2+.3,1.25,.10,.56,0x4c847e);for(let i=0;i<5;i++)this.box(g,-.25+i*.25,.77,d/2+.3,.12,.03,.56,0xc4c09c);this.box(g,.2,h+.33,0,.5,.33,.5,0x9aa88e);}
  else{this.box(g,-.25,h+.32,.24,.57,.31,.46,0x95a992);for(let i=0;i<4;i++)this.box(g,-.42+i*.11,h+.35,.49,.035,.17,.012,0x435e5c);}
 }
 tree(x,z,size,i){this.box(this.scene,x,.1,z,.58*size,.17,.58*size,0x3b5c52);this.cyl(this.scene,x,.55*size,z,.045,.073,.96*size,0x796d52,7);const top=new T.Group();top.position.set(x,1.12*size,z);this.scene.add(top);const geo=new T.IcosahedronGeometry(.45*size,1);const mesh=new T.Mesh(geo,this.mat([0x64896b,0x567f62,0x739477,0x507b68][i%4]));mesh.scale.set(1,1.28,1);mesh.castShadow=true;top.add(mesh);const side=new T.Mesh(geo,this.mat(0x789a70));side.scale.set(.66,.7,.7);side.position.set(.2*size,-.17*size,.13*size);side.castShadow=true;top.add(side);this.treeTops.push(top);}
 lamp(x,z){this.cyl(this.scene,x,.65,z,.025,.04,1.3,C.dark,8);this.box(this.scene,x+.16,1.28,z,.35,.04,.04,C.dark);const bulb=this.box(this.scene,x+.31,1.26,z,.14,.06,.15,0xd5c898);bulb.material=bulb.material.clone();this.lamps.push(bulb);}
 makeRobot(){const g=new T.Group();this.robot=g;this.scene.add(g);this.robotTarget=new T.Vector3(-3,0,0);g.position.copy(this.robotTarget);this.robotBody=new T.Group();g.add(this.robotBody);const b=this.robotBody;
  this.box(b,0,.28,0,.48,.26,.48,0x456d66);this.box(b,0,.47,0,.50,.24,.43,0xc7d4b4);this.box(b,0,.62,-.01,.45,.10,.4,0xd7dfc8);this.box(b,0,.48,.224,.38,.13,.035,0x143a3c);
  this.eyeL=this.box(b,-.095,.49,.246,.065,.044,.015,C.mint,{emissive:0x83b990});this.eyeR=this.box(b,.095,.49,.246,.065,.044,.015,C.mint,{emissive:0x83b990});
  this.box(b,0,.37,.25,.18,.035,.03,0x8ba992);this.box(b,0,.29,-.26,.27,.16,.1,0xe6b471);for(let i=0;i<3;i++)this.box(b,-.07+i*.07,.29,-.316,.025,.09,.012,0x695e42);
  for(const x of[-.29,.29]){this.box(b,x,.31,.04,.10,.21,.11,0x9dab99);for(const z of[-.16,.16]){const wheel=this.cyl(b,x,.17,z,.135,.135,.10,0x24393d,16);wheel.rotation.z=Math.PI/2;this.wheels.push(wheel);const hub=this.cyl(b,x*1.14,.17,z,.065,.065,.013,0xa7b7a1,10);hub.rotation.z=Math.PI/2;}}
  this.cyl(b,.14,.77,-.1,.012,.017,.27,0x516d61,6);const tip=new T.Mesh(new T.SphereGeometry(.035,8,6),this.mat(C.amber,0xa67c3a));tip.position.set(.14,.92,-.1);b.add(tip);
  const selection=new T.Mesh(new T.RingGeometry(.39,.415,40),new T.MeshBasicMaterial({color:C.mint,transparent:true,opacity:.7,side:T.DoubleSide}));selection.rotation.x=-Math.PI/2;selection.position.y=.085;g.add(selection);this.robotLabel=this.label('NILO',-3,1.35,0,'#c7f4ca',.50);
 }
 setState(state){this.state=state;const m=MISSIONS[state.mission];this.robotTarget.set(state.x-4,.035,state.z-4);const dx=this.robotTarget.x-this.robot.position.x,dz=this.robotTarget.z-this.robot.position.z;if(Math.abs(dx)+Math.abs(dz)>.05)this.robot.rotation.y=Math.atan2(dx,dz);
  this.goalGroup.position.set(m.target[0]-4,0,m.target[1]-4);this.targetLabel.position.set(m.target[0]-4,1.13,m.target[1]-4);this.obstacle.visible=state.mission!==1;this.targetLabel.visible=!(state.x===m.target[0]&&state.z===m.target[1]);
  for(const [k,mesh]of this.scraps){if(!state.scrap[k]){this.scene.remove(mesh);this.scraps.delete(k);}}
  for(const[k,count]of Object.entries(state.scrap)){if(!count)continue;let mesh=this.scraps.get(k);if(!mesh){mesh=new T.Group();const[x,z]=k.split(',').map(Number);mesh.position.set(x-4,0,z-4);this.scene.add(mesh);this.scraps.set(k,mesh);const a=this.box(mesh,0,.20,0,.37,.24,.28,0xb6a375);a.rotation.y=.25;const b=this.box(mesh,.09,.33,.02,.25,.12,.23,0xe2be77);b.rotation.y=-.3;this.box(mesh,-.10,.34,-.04,.09,.17,.13,0x6d8d83);const ring=new T.Mesh(new T.RingGeometry(.3,.32,28),new T.MeshBasicMaterial({color:C.amber,side:T.DoubleSide,transparent:true,opacity:.6}));ring.rotation.x=-Math.PI/2;ring.position.y=.07;mesh.add(ring);}mesh.scale.setScalar(count>1?1.12:1);}
  this.setPowered(state.powered);}
 snap(){this.robot.position.copy(this.robotTarget);}
 setPowered(powered){if(this.powered===powered)return;this.powered=powered;for(const w of this.windows){w.material.color.setHex(powered?0xf3d292:0x789591);w.material.emissive.setHex(powered?0xd09a49:0);w.material.emissiveIntensity=powered?.8:0;}for(const b of this.lamps){b.material.emissive.setHex(powered?0xffc56f:0);b.material.emissiveIntensity=powered?2:0;}this.generatorLight.intensity=powered?5:0;this.generatorScreen.material=this.mat(powered?C.mint:0xe9aa68,powered?0x80c183:0x432a0a);}
 pick(e){const rect=this.renderer.domElement.getBoundingClientRect();this.pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);this.ray.setFromCamera(this.pointer,this.camera);const hits=this.ray.intersectObjects(this.tiles);return hits[0]?.object.userData||null;}
 rotate(dir){this.targetAngle+=dir*Math.PI/4;}
 changeZoom(delta){this.targetZoom=Math.max(.7,Math.min(1.7,this.targetZoom+delta));}
 resetCamera(){this.targetAngle=.79;this.targetZoom=1;}
 resize(){this.width=this.container.clientWidth;this.height=this.container.clientHeight;this.renderer.setSize(this.width,this.height);this.updateCamera();}
 updateCamera(){const aspect=this.width/this.height;const extent=Math.max(6.6,7.0/aspect);this.camera.left=-extent*aspect;this.camera.right=extent*aspect;this.camera.top=extent;this.camera.bottom=-extent;this.camera.zoom=this.zoom;this.camera.position.set(Math.sin(this.angle)*14,14,Math.cos(this.angle)*14);this.camera.lookAt(0,.1,0);this.camera.setViewOffset(this.width,this.height,0,-this.height*.065,this.width,this.height);this.camera.updateProjectionMatrix();for(const label of this.labels||[]){const h=24*label.userData.labelScale*(extent*2)/(this.height*this.zoom);label.scale.set(h*label.userData.labelRatio,h,1);}}
 loop(time){requestAnimationFrame(this.loop);if(document.hidden)return;const dt=Math.min((time-this.lastTime)/1000,.05)||.016;this.lastTime=time;this.angle+=(this.targetAngle-this.angle)*Math.min(1,dt*7);this.zoom+=(this.targetZoom-this.zoom)*Math.min(1,dt*7);this.updateCamera();const moving=this.robot.position.distanceTo(this.robotTarget)>.025;this.robot.position.lerp(this.robotTarget,Math.min(1,dt*8));this.robotBody.position.y=this.motion?Math.sin(time*.004)*(moving?.025:.009):0;if(moving)this.wheels.forEach(w=>w.rotation.x+=dt*9);this.robotLabel.position.set(this.robot.position.x,this.robot.position.y+1.24,this.robot.position.z);if(this.motion){this.goalRing.scale.setScalar(1+Math.sin(time*.002)*.06);this.goalMarker.material.opacity=.15+Math.sin(time*.0016)*.06;this.motes.rotation.y=time*.000008;this.treeTops.forEach((t,i)=>t.rotation.z=Math.sin(time*.001+i)*.012);}this.renderer.render(this.scene,this.camera);}
}
