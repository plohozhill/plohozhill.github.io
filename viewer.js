(()=>{
 const surface=document.createElement('canvas'),gl=surface.getContext('webgl2',{alpha:true,antialias:true});
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const states=new Map(),programs=new Map();
 function program(kind){
  if(programs.has(kind))return programs.get(kind);
  const old=kind!=='mesh',p=gl.createProgram();
  const vertex=old?vs.replace('attribute ','in ').replace('varying ','out '):surfaceVS;
  const frag=old?(kind==='pill'?fs:bearFS).replace('varying ','in ').replace('precision highp float;','precision highp float;out vec4 pixel;').replaceAll('gl_FragColor','pixel').replaceAll('texture2D','texture'):surfaceFS;
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,frag]]){
   const shader=gl.createShader(type);gl.shaderSource(shader,'#version 300 es\n'+src);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(p,shader);gl.deleteShader(shader)
  }
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const u={};for(const name of ['angle','key','scale','tint','metal','rough','slot'])u[name]=gl.getUniformLocation(p,name);
  programs.set(kind,{p,u});return {p,u}
 }
 function decode(s){
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s);
  const raw=atob(s),a=new Uint8Array(raw.length);for(let i=0;i<a.length;i++)a[i]=raw.charCodeAt(i);return a
 }
 async function material([start,n,col,m,r,data,slot]){
  let img;
  if(data){img=new Image();img.src=data.startsWith('data:')?data:'data:image/webp;base64,'+data;await img.decode()}
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  if(img)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
  else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  return {start,n,col,m,r,slot,tex}
 }
 window.installAsset=async ([id,angle,len,mats,data,extra])=>{
  const old=!mats,stride=old?12:16,{p,u}=program(old?id:'mesh');
  let bytes=decode(data);
  if(!old)bytes=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const parts=old?[]:await Promise.all(mats.map(material)),total=(bytes.length-len*stride)/2;
  const stamp=extra?await material([0,0,null,0,0,extra,0]):null;
  const unit=gl.getUniformLocation(p,'detailMap');
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  function put(type,a){gl.bindBuffer(type,gl.createBuffer());gl.bufferData(type,a,gl.STATIC_DRAW)}
  put(gl.ARRAY_BUFFER,bytes.subarray(0,len*stride));put(gl.ELEMENT_ARRAY_BUFFER,bytes.subarray(len*stride));
  for(const [i,name] of (old?['pos','nor']:['pos','nor','uv']).entries()){
   const loc=gl.getAttribLocation(p,name);gl.enableVertexAttribArray(loc);
   gl.vertexAttribPointer(loc,i===2?2:3,i===2?gl.HALF_FLOAT:gl.SHORT,i!==2,stride,6*i)
  }
  const state=states.get(String(id)),canvas=state.canvas,ctx=canvas.getContext('2d');
  // Keep the ornament outside the live silhouette even while the model fades.
  const matte=document.createElement('canvas'),ink=matte.getContext('2d');
  matte.className='silhouette';matte.setAttribute('aria-hidden','true');
  canvas.parentNode.prepend(matte);
  let fill=getComputedStyle(document.body).backgroundColor;
  state.tint=()=>{
   fill=getComputedStyle(document.body).backgroundColor;
   ink.globalCompositeOperation='source-in';ink.fillStyle=fill;
   ink.fillRect(0,0,matte.width,matte.height)
  };
  state.paint=(x,y)=>{
   const s=Math.min(1100,Math.round(canvas.clientWidth*Math.max(1.35,devicePixelRatio)));
   if(!s||gl.isContextLost())return;
   if(canvas.width!==s)canvas.width=canvas.height=s;
   if(surface.width!==s)surface.width=surface.height=s;
   gl.viewport(0,0,s,s);gl.enable(gl.DEPTH_TEST);gl.useProgram(p);gl.bindVertexArray(vao);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniform3fv(u.angle,[angle[0]+x,angle[1]+y,angle[2]]);
   if(unit!==null){
    gl.uniform1i(unit,1);gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,stamp?.tex||parts[0]?.tex);gl.activeTexture(gl.TEXTURE0)
   }
   if(old)gl.drawElements(gl.TRIANGLES,total,gl.UNSIGNED_SHORT,0);
   else{
    // At an oblique angle the hoop extends well past the butterfly setting.
    const ringFit=id===604?1-.23*Math.min(1,Math.hypot(Math.sin(x),Math.sin(y))*1.55):1;
    gl.uniform1i(u.key,id);gl.uniform1f(u.scale,.954*ringFit);
    for(const part of parts){
     gl.bindTexture(gl.TEXTURE_2D,part.tex);gl.uniform3fv(u.tint,part.col);gl.uniform1f(u.metal,part.m);
     gl.uniform1f(u.rough,part.r);gl.uniform1i(u.slot,part.slot);gl.drawElements(gl.TRIANGLES,part.n,gl.UNSIGNED_INT,4*part.start)
    }
   }
   ctx.clearRect(0,0,s,s);ctx.drawImage(surface,0,0);
   const edge=Math.min(680,s);
   if(matte.width!==edge)matte.width=matte.height=edge;
   ink.globalCompositeOperation='copy';ink.drawImage(canvas,0,0,edge,edge);
   ink.globalCompositeOperation='source-in';ink.fillStyle=fill;ink.fillRect(0,0,edge,edge);
   canvas.previousElementSibling.hidden=true;canvas.closest('.model').querySelector('.hint').hidden=false
  };
  new ResizeObserver(state.schedule).observe(canvas);state.schedule()
 };
 const observer=new IntersectionObserver(entries=>entries.forEach(({target,isIntersecting})=>{
  if(!isIntersecting||!gl)return;
  observer.unobserve(target);
  const id=target.dataset.model,s=document.createElement('script');
  s.src=id==='pill'?'object.js':id==='bear'?'bear.js?v=16':'geo'+id+'.js?v='+(id==='603'?31:id==='602'?30:id==='201'?28:16);
  if(id==='pill')s.onload=()=>installAsset([id,[.59,-.34,.25],count,null,geometry]);
  if(id==='bear')s.onload=()=>installAsset([id,[-.27,.07,-.09],bearCount,null,bearGeometry,bearInsignia]);
  document.body.append(s)
 }),{rootMargin:'780px'});
 window.modelHover=(id,on)=>{if(!reduced)states.get(String(id))?.aim(on?.32:0,on?.08:0)};
 window.watchModel=canvas=>{
  const zone=canvas.closest('.model');
  let x=0,y=0,tx=0,ty=0,raf=0,last=0;
  function tick(now){
   raf=0;
   const a=reduced?1:1-Math.exp(-Math.min(now-last,45)/85);last=now;
   x+=(tx-x)*a;y+=(ty-y)*a;
   if(Math.abs(x-tx)+Math.abs(y-ty)>.003)schedule();else{x=tx;y=ty}
   state.paint(x,y)
  }
  function schedule(){if(state.paint&&!raf)raf=requestAnimationFrame(tick)}
  function aim(h,v){tx=h;ty=v;schedule()}
  const state={canvas,aim,schedule};states.set(canvas.dataset.model,state);
  zone.onpointermove=e=>{
   if(e.pointerType==='mouse'&&!e.movementX&&!e.movementY)return;
   const b=zone.getBoundingClientRect();
   const u=Math.max(-1,Math.min(1,1-2*(e.clientX-b.left)/b.width));
   aim(3.18*u*(.4+.6*u*u),(.5-(e.clientY-b.top)/b.height)*1.15)
  };
  zone.onpointerleave=zone.onpointercancel=canvas.onblur=()=>aim(0,0);
  canvas.onkeydown=e=>{
   if(!e.key.startsWith('Arrow'))return;e.preventDefault();
   aim(tx+.28*((e.key==='ArrowLeft')-(e.key==='ArrowRight')),ty+.23*((e.key==='ArrowUp')-(e.key==='ArrowDown')))
  };
  observer.observe(canvas)
 };
 new MutationObserver(()=>states.forEach(state=>state.tint?.())).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 surface.onwebglcontextlost=()=>states.forEach(({canvas})=>{canvas.previousElementSibling.hidden=false;canvas.closest('.model').querySelector('.hint').hidden=true})
})();
