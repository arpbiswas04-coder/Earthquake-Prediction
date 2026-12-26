import * as T from 'three'

export function globe(el,pick,hover) {
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
 const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.01,10)
 camera.position.z=4
 const group=new T.Group()
 scene.add(group)
 const loader=new T.TextureLoader()
 const load=path=>loader.load('./maps/'+path,()=>dirty=true)
 const earth=new T.Mesh(new T.SphereGeometry(1,160,100),new T.ShaderMaterial({
   uniforms:{land:{value:load('earth.jpg')},cloud:{value:load('clouds.png')}},
   vertexShader:`varying vec2 v; varying vec3 n;
   void main(){v=uv;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 v; varying vec3 n; uniform sampler2D land,cloud;
   void main(){
    vec3 a=normalize(n);
    float light=.38+.67*max(0.,dot(a,normalize(vec3(-.45,.6,.86))));
    vec3 c=texture2D(land,v).rgb;
    c=c*vec3(.9,1.04,1.15)+vec3(.01,.045,.105);
    c=mix(c,vec3(.95,.98,1.),texture2D(cloud,v).a*.82);
    c=c*light+vec3(.10,.31,.58)*pow(1.-a.z,3.)+vec3(.32,.64,.95)*pow(1.-a.z,12.);
    gl_FragColor=vec4(c,1.);
   }`
 }))
 earth.rotation.y=-Math.PI/2
 group.add(earth)
 const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d')
 el.append(renderer.domElement,canvas)
 const rad=Math.PI/180
 let w,h,r,zoom=1,lon=131,lat=11,dirty=true,drag,focus,auto=false,points=[],active=[],lines,heat
 const pos=(lat,lon)=>new T.Vector3(Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad),Math.cos(lat*rad)*Math.cos(lon*rad))
 function resize(){
   w=el.clientWidth;h=el.clientHeight
   const d=Math.min(devicePixelRatio,2)
   r=Math.min(w*.46,(h-(innerWidth>960 && innerHeight>620?60:0))*.478)*zoom
   if(renderer.getPixelRatio()!==d)renderer.setPixelRatio(d);renderer.setSize(w,h)
   canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0)
   camera.left=-w/(2*r);camera.right=-camera.left;camera.top=h/(2*r);camera.bottom=-camera.top
   camera.updateProjectionMatrix()
   el.style.setProperty('--diameter',2*r+'px')
   dirty=true
 }
 new ResizeObserver(resize).observe(el)
 function draw(t){
   group.rotation.set(lat*rad,-lon*rad,0,'XYZ')
   renderer.render(scene,camera)
   markers(t)
 }
 function markers(t){
   ctx.clearRect(0,0,w,h)
   active=[]
   for(const p of points){
     const v=p.vec.clone().applyQuaternion(group.quaternion)
     if(v.z<0)continue
     const x=w/2+r*v.x,y=h/2-r*v.y
     if(x<0||y<0||x>w||y>h)continue
     const size=p.size
     active.push({...p,x,y})
     ctx.fillStyle=p.color
     ctx.globalAlpha=.2
     ctx.beginPath();ctx.arc(x,y,size*1.95,0,7);ctx.fill()
     ctx.globalAlpha=.94
     ctx.beginPath();ctx.arc(x,y,size,0,7);ctx.fill()
     if(size>=4||p.id===focus){
       ctx.strokeStyle=p.id===focus?'#fff':p.color
       ctx.lineWidth=p.id===focus?2:1
       ctx.beginPath();ctx.arc(x,y,size+4,0,7);ctx.stroke()
       if(motion){
         const phase=(t/2400+Math.abs(p.lon)/60)%1
         ctx.globalAlpha=(1-phase)*.8
         ctx.beginPath();ctx.arc(x,y,size+4+phase*12,0,7);ctx.stroke()
       }
     }
   }
   dirty=false
 }
 const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches
 let prev=0,lastPulse=0
 renderer.setAnimationLoop(t=>{
   if(auto&&!drag){lon+=Math.min(50,t-prev)*.003;dirty=true}
   if(dirty)draw(t)
   else if(motion&&points.length&&t-lastPulse>60){markers(t);lastPulse=t}
   prev=t
 })
 function hit(e){
   const box=canvas.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top
   let nearest,dist=11
   for(const p of active){
     const d=Math.hypot(p.x-x,p.y-y)
     if(d<dist){nearest=p;dist=d}
   }
   const dx=(x-w/2)/r,dy=(h/2-y)/r
   if(!nearest&&dx*dx+dy*dy<=1){
     const v=new T.Vector3(dx,dy,Math.sqrt(1-dx*dx-dy*dy)).applyQuaternion(group.quaternion.clone().invert())
     nearest={cell:Math.min(89,Math.floor((Math.asin(v.y)/rad+90)/2))*180+Math.floor((Math.atan2(v.x,v.z)/rad+180)/2)%180}
   }
   return nearest
 }
 const clamp=()=>{lat=Math.max(-89,Math.min(89,lat));dirty=true}
 canvas.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,lat,lon};canvas.setPointerCapture(e.pointerId);hover()}
 canvas.onpointermove=e=>{
   if(!drag){hover(hit(e),e);return}
   lon=drag.lon-(e.clientX-drag.x)*65/r;lat=drag.lat+(e.clientY-drag.y)*65/r;clamp()
 }
 canvas.onpointerleave=()=>hover()
 canvas.onpointerup=e=>{if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)pick(hit(e));drag=null}
 canvas.onpointercancel=()=>drag=null
 const scale=f=>{zoom=Math.min(6,Math.max(.65,zoom*f));resize()}
 canvas.onwheel=e=>{e.preventDefault();scale(e.deltaY<0?1.12:1/1.12)}
 el.onkeydown=e=>{
   if(!e.key.startsWith('Arrow'))return
   e.preventDefault()
   lon+=e.key==='ArrowRight'?8:e.key==='ArrowLeft'?-8:0
   lat+=e.key==='ArrowUp'?8:e.key==='ArrowDown'?-8:0;clamp()
 }
 function remove(mesh){
   if(!mesh)return
   group.remove(mesh);mesh.geometry.dispose();mesh.material.dispose()
 }
 return {
   scale,spin(v){auto=v},
   reset(){lon=131;lat=11;zoom=1;resize()},
   center(a,b,id){lat=a;lon=b;focus=id;dirty=true},
   markers(data){points=data.map(p=>({...p,vec:pos(p.lat,p.lon)}));dirty=true},
   boundaries(data){
     remove(lines);lines=null;dirty=true
     if(!data)return
     const vertices=[]
     for(const {geometry:g} of data.features){
       for(const path of g.type==='LineString'?[g.coordinates]:g.coordinates){
         let last
         for(const [x,y] of path){
           const v=pos(y,x).multiplyScalar(1.002)
           if(last)vertices.push(last,v)
           last=v
         }
       }
     }
     lines=new T.LineSegments(new T.BufferGeometry().setFromPoints(vertices),new T.LineBasicMaterial({color:0x49ebdf,transparent:true,opacity:.75}))
     group.add(lines)
   },
   risk(probs){
     remove(heat);heat=null;dirty=true
     if(!probs)return
     const vertices=[],colors=[]
     probs.forEach((p,i)=>{
       if(p<.005)return
       const x=i%180*2-180,y=Math.floor(i/180)*2-90
       const c=new T.Color(p<.05?'#26afd6':p<.15?'#27e6af':p<.3?'#ffcb50':p<.5?'#ff773d':'#ff385f')
       for(const [a,b] of [[0,0],[2,0],[2,2],[0,0],[2,2],[0,2]]){
         vertices.push(pos(y+b,x+a).multiplyScalar(1.001))
         colors.push(c.r,c.g,c.b,Math.min(.88,.12+Math.sqrt(p)*1.45))
       }
     })
     const geom=new T.BufferGeometry().setFromPoints(vertices)
     geom.setAttribute('color',new T.Float32BufferAttribute(colors,4))
     heat=new T.Mesh(geom,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}))
     group.add(heat)
   }
 }
}
