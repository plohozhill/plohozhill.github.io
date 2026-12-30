(()=>{
 const surface=document.createElement('canvas');
 let gl;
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
 async function material([start,n,col,m,r,data,slot]){
  let img;
  if(data){
   img=new Image();
   img.src=URL.createObjectURL(data);
   try{await img.decode()}finally{URL.revokeObjectURL(img.src)}
  }
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  if(img)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
  else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  return {start,n,col,m,r,slot,tex}
 }
 // Restore the original 16-bit vertex attributes and 16/32-bit indices.
 // Each channel stores consecutive differences, least significant byte plane first.
 function unpack(data,n,legacy){
  const stride=legacy?6:8,base=n*stride*2;
  const result=new ArrayBuffer(data.length);
  const vertices=new Uint16Array(result,0,n*stride);
  for(let c=0;c<stride;c++){
   const offset=2*c*n;
   let value=0;
   for(let i=0;i<n;i++){
    value+=data[offset+i]|data[offset+n+i]<<8;
    vertices[i*stride+c]=value
   }
  }
  const indices=legacy?new Uint16Array(result,base):new Uint32Array(result,base);
  const count=indices.length;
  let index=0;
  for(let i=0;i<count;i++){
   const j=base+i;
   index+=data[j]|data[j+count]<<8;
   if(!legacy)index+=data[j+2*count]<<16|data[j+3*count]<<24;
   indices[i]=index
  }
  return new Uint8Array(result)
 }
 // One binary request per model. The JSON header points into the compressed
 // geometry and the original texture files, with no Base64 or script evaluation.
 async function loadModel(state){
  if(state.paint||state.pending)return;
  const key=state.canvas.dataset.model;
  const id=Number(key)||key;
  state.pending=true;
  try{
   gl??=surface.getContext('webgl2',{alpha:true,antialias:true});
   if(!gl||gl.isContextLost())return;
   const response=await fetch('models/'+key+'.bin');
   if(!response.ok)throw Error('HTTP '+response.status);
   const blob=await response.blob();
   const start=4+new DataView(await blob.slice(0,4).arrayBuffer()).getUint32(0,true);
   const meta=JSON.parse(await blob.slice(4,start).text());
   const part=([offset,size],type='')=>blob.slice(start+offset,start+offset+size,type);
   const texture=span=>span?part(span,key==='bear'?'image/jpeg':'image/webp'):null;
   for(const mat of meta.parts||[])mat[5]=texture(mat[5]);
   const stream=part(meta.mesh).stream().pipeThrough(new DecompressionStream('gzip'));
   const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
   await installAsset(id,meta.angle,meta.n,meta.parts,unpack(bytes,meta.n,!meta.parts),texture(meta.detail));
  }catch(error){
   console.warn('Model '+key+' unavailable, retaining poster',error);
  }finally{state.pending=false}
 }
 async function installAsset(id,angle,len,mats,bytes,extra){
  const old=!mats,stride=old?12:16,{p,u}=program(old?id:'mesh');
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
 const fine=matchMedia('(hover:hover) and (pointer:fine)');
 window.modelHover=(id,on)=>{
  const state=states.get(String(id));
  if(!state||reduced)return;
  if(fine.matches)state.warm(on);
  state.aim(on?.32:0,on?.08:0)
 };
 function watchModel(canvas){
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
  let delay;
  function warm(on){
   clearTimeout(delay);
   if(on&&!state.paint&&!state.pending)delay=setTimeout(request,180)
  }
  const state={canvas,aim,schedule,warm};states.set(canvas.dataset.model,state);
  const request=()=>loadModel(state);
  canvas.onfocus=request;
  zone.onpointerenter=()=>warm(true);
  zone.onpointerdown=e=>{if(e.pointerType!=='touch')request()};
  zone.onpointermove=e=>{
   if(e.pointerType==='mouse'&&!e.movementX&&!e.movementY)return;
   if(e.pointerType==='touch'&&Math.abs(e.movementY)>Math.abs(e.movementX))return;
   if(!state.pending&&!state.paint&&performance.now()>(state.retryAfter||0)){
    state.retryAfter=performance.now()+4000;request()
   }
   const b=zone.getBoundingClientRect();
   const u=Math.max(-1,Math.min(1,1-2*(e.clientX-b.left)/b.width));
   aim(3.18*u*(.4+.6*u*u),(.5-(e.clientY-b.top)/b.height)*1.15)
  };
  zone.onpointerleave=zone.onpointercancel=canvas.onblur=()=>{warm(false);aim(0,0)};
  canvas.onkeydown=e=>{
   if(!e.key.startsWith('Arrow'))return;e.preventDefault();
   request();
   aim(tx+.28*((e.key==='ArrowLeft')-(e.key==='ArrowRight')),ty+.23*((e.key==='ArrowUp')-(e.key==='ArrowDown')))
  };
  if(zone.matches(':hover')&&fine.matches)warm(true)
 }
 document.querySelectorAll('canvas[data-model]').forEach(watchModel);
 new MutationObserver(()=>states.forEach(state=>state.tint?.())).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 surface.onwebglcontextlost=()=>states.forEach(({canvas})=>{canvas.previousElementSibling.hidden=false;canvas.closest('.model').querySelector('.hint').hidden=true})
})();
