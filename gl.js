const vs=`
attribute vec3 pos,nor;
varying vec3 N,P,Q;
uniform vec3 angle;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 turn(vec3 v){v.xz=rot(angle.x)*v.xz;v.yz=rot(angle.y)*v.yz;v.xy=rot(angle.z)*v.xy;return v;}
void main(){Q=pos;P=turn(pos);N=turn(nor);gl_Position=vec4(P.xy*.955,-P.z*.65,1.);}
`,fs=`
precision highp float;
varying vec3 N,P,Q;
float band(float x,float w){return exp(-abs(x)/w);}
float strip(float x,float w){return 1.-smoothstep(w*.72,w,abs(x));}
void main(){
 vec3 n=normalize(N),v=normalize(vec3(-P.xy*.24,1.)),r=reflect(-v,n);
 float a=length(Q.xy),b=length(P.xy),f=1.-abs(dot(v,n));
 float u=r.y-.36*r.x;
 float g=.35+.44*sin(P.y*4.+P.x*1.6)+.15*r.x;
 float rim=band(a-.95,.023)+.75*band(a-.994,.007)+.65*band(b-.98,.02);
 float hot=pow(max(0.,-P.y+.25*P.x),4.)+pow(max(0.,P.y-.42*P.x),6.);
 vec3 col=mix(vec3(.043,.009,.094),vec3(1.,.54,.79),g);
 col+=vec3(.38,.18,.66)*(hot+rim+.42*f);
 col+=vec3(.39,.235,.25)*band(u-.17,.25);
 col*=.6+.4*smoothstep(-.8,.3,r.y);
 col+=vec3(.88,.55,1.)*(.5*band(r.x+.7,.03)+.42*band(r.y+.65,.04)+.55*band(a-.91,.009));
 float spec=strip(u-.92,.022)*smoothstep(-.25,.25,-r.x)+.64*strip(u-1.,.008)+strip(r.x+.88,.009)+.95*strip(r.y+.91,.006)+strip(r.x-.96,.004);
 col+=vec3(1.,.9,1.)*(spec*(.19+.81*smoothstep(.55,.9,a))+.27*band(u-.81,.09)+.53*pow(f,4.)+1.4*band(b-.994,.004));
 col+=vec3(.11,.06,.22)*smoothstep(.24,.42,Q.z)*(.8+.55*n.y)+vec3(.25,.038,.16)*band(P.y+.38-.25*P.x,.26); col+=vec3(.62,.44,.33)*smoothstep(.23,.58,P.y-.3*P.x)*(1.-smoothstep(.64,.91,a));col+=.025*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
 gl_FragColor=vec4(col,1.);
}`;




const bearFS=`
precision highp float;
varying vec3 N,P,Q;
uniform sampler2D detailMap;
float tuft(vec3 p){
 vec3 a=floor(p),d=fract(p);d=d*d*(3.-2.*d);
 vec4 h=dot(a,vec3(1.,71.,179.))+vec4(0.,1.,71.,72.);
 vec4 w=mix(fract(sin(h)*43758.55),fract(sin(h+179.)*43758.55),d.z);
 return mix(mix(w.x,w.y,d.x),mix(w.z,w.w,d.x),d.y);
}
float dotAt(vec2 xy,vec2 c,vec2 size){return 1.-smoothstep(.95,1.,length((xy-c)/size));}
void main(){
 vec3 n=normalize(N);
 vec3 col=vec3(.11,.38,.77);
 vec2 p=vec2(abs(Q.x),Q.y);
 if(length(N)<.72)col=vec3(.9,.06,.17);
 if(Q.z>0.){
 col=mix(col,vec3(1.),dotAt(p,vec2(0.,.458),vec2(.17,.122)));
 col=mix(col,vec3(1.),dotAt(p,vec2(.124,.62),vec2(.042,.044)));
 col=mix(col,vec3(.034,.048,.12),max(dotAt(p,vec2(.124,.615),vec2(.021,.025)),dotAt(p,vec2(0.,.493),vec2(.06,.04))));
 if(abs(length((p-vec2(0.,.453))*vec2(.78,1.))-.045)<.006&&p.y<.446)col=vec3(.045,.044,.14);
 }
 vec2 coord=(Q.xy+vec2(0.,.098))/vec2(.51,.52)+.5;
 vec3 ink=texture2D(detailMap,clamp(coord,.001,.999)).rgb;
 float mark=1.-smoothstep(.72,.975,min(ink.r,min(ink.g,ink.b)));
 if(Q.z>.12&&max(abs(coord.x-.5),abs(coord.y-.5))<.5)col=mix(col,vec3(1.,.976,.92),mark);
 float detail=tuft(Q*245.)-.5;
 float fleece=tuft(Q*440.+17.)-.5;
 float mottling=tuft(Q*68.)-.5;
 vec3 lightDir=normalize(vec3(-.4,.72,.7));
 float light=.58+.49*dot(n,lightDir);
 float rim=pow(1.-clamp(n.z,0.,1.),2.);
 vec3 velvet=col*(light+.32*detail+.33*fleece+.085*mottling);
 velvet+=vec3(.39,.46,.58)*rim*(.95+.56*detail)+vec3(.064,.074,.095)*pow(max(0.,n.y),3.);
 gl_FragColor=vec4(velvet,1.);
}`;
