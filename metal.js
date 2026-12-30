const surfaceVS=`
in vec3 pos,nor;
in vec2 uv;
out vec3 N,P,Q;
out vec2 st;
uniform vec3 angle;
uniform float scale;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 turn(vec3 v){v.xz=rot(angle.x)*v.xz;v.yz=rot(angle.y)*v.yz;v.xy=rot(angle.z)*v.xy;return v;}
void main(){Q=pos;P=turn(pos);N=turn(nor);st=uv;gl_Position=vec4(P.xy*scale,-P.z*.65,1.-P.z*.12);}
`,surfaceFS=`
precision highp float;
in vec3 N,P,Q;
in vec2 st;
out vec4 outColor;
uniform vec3 tint;
uniform float metal,rough;
uniform sampler2D diffuse;
uniform int key,slot;
uniform sampler2D detailMap;
float satinNoise(vec2 p){
 vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
float satinBrush(vec2 uv){
 vec2 i=floor(uv), f=fract(uv);
 f=f*f*(3.-2.*f);
 return mix(mix(satinNoise(i),satinNoise(i+vec2(1.,0.)),f.x),
            mix(satinNoise(i+vec2(0.,1.)),satinNoise(i+1.),f.x),f.y)-.5;
}
// Elliptical specular lobe under a rectangular studio light.
float satinLight(vec3 ray,vec3 fibre,vec3 lamp,vec2 size){
 vec3 L=normalize(lamp);
 vec3 T=normalize(fibre-L*dot(fibre,L)+vec3(.0001));
 vec2 delta=vec2(dot(ray,T),dot(ray,cross(L,T)))/size;
 float d=1.+dot(delta,delta);
 return max(dot(ray,L),0.)/(d*d);
}
void main(){
 vec3 n=normalize(N);if(n.z<0.)n=-n;
 vec3 eye=normalize(vec3(-P.xy*.17,1.)),r=reflect(-eye,n);
 vec4 texel=texture(diffuse,st);
 if(key==280 && (slot==17||slot==18)&&texel.a<.45)discard;
 vec3 base=texel.rgb*tint;
 if(key==303)base=pow(base,vec3(.62))*vec3(.91,1.08,1.27)+vec3(.035,.06,.085);
 if(key==312){
  if(slot==4||slot==8||slot==13||slot==16||slot==17||slot==19){
   float h=Q.y-.176*Q.x;
   float mask=smoothstep(-.123,-.114,h);
   base=mix(vec3(.71,.79,.87),mix(vec3(.84,.018,.5),vec3(.69,.03,.69),smoothstep(-.12,.1,h)),mask);
   vec2 t=vec2((Q.x+.111)*sign(Q.z),h+.192)*10.;
   float logo=min(max(abs(t.x+.262)-.085,abs(t.y-.02)-.415),max(abs(t.x+.27)-.19,abs(t.y-.36)-.08));
   vec2 a=t-vec2(.169,.16);
   float two=max(abs(length(a)-.202)-.08,min(-a.y,-a.x));
   two=min(two,max(abs(t.y-t.x+.214)-.105,abs(t.x-.14)-.225));
   two=min(two,max(abs(t.y+.33)-.08,abs(t.x-.17)-.28));
   if(abs(Q.z)>.08)base=mix(base,vec3(.035,.045,.065),1.-smoothstep(-.012,.012,min(logo,two)));
  }
  if(slot==5)base=vec3(.06,.13,.22)+.13*max(0.,r.y);
 }
 float shine=(.48+.52*metal)*(1.-rough*.7);
 float lit=.72+.32*dot(n,normalize(vec3(-.5,.75,.55)))+.16*max(0.,n.x);
 float edge=pow(1.-clamp(dot(n,eye),0.,1.),2.);
 float soft=pow(max(0.,dot(r,normalize(vec3(.6,.5,.5)))),12.);
 float strip=exp(-abs(r.x+.68)*21.)+exp(-abs(r.y-.78)*19.);
 vec3 c=base*lit+(.13+.29*shine)*edge*vec3(.73,.85,1.)+shine*(.4*soft+.36*strip);
 if(key==167&&st.x<.5)base=vec3(.098,.098,.114);
 if(key==167)c=base*(.55+.52*lit)+vec3(.078,.08,.092)*edge+.018*soft;
 if(key==3||(key==200||key==501)){
  float horizon=smoothstep(-.22,.02,r.y);
  float reflection=mix(.14+.24*abs(r.y),.16+.6*r.y,horizon);
  float panels=smoothstep(.86,.95,cos(8.*atan(r.x,r.z)+1.2))*smoothstep(-.46,.08,r.y);
  float softbox=smoothstep(.45,.6,r.y)*(1.-smoothstep(.77,.87,r.y));
  float floorLight=exp(-abs(r.y+.32)*10.);
  if((key==200||key==501)){
   vec3 chrome=vec3(.9,.95,1.)*(reflection+.83*panels+.41*floorLight+.39*softbox+.16*edge);
   chrome+=vec3(.09,.061,.041)*(1.-horizon);
   if(key==501){
    float gleam=r.x-.57*r.y;
    chrome+=vec3(.82,.9,1.)*(.60*exp(-abs(gleam-.46)*21.)+.32*exp(-abs(gleam-.34)*30.)+.56*exp(-abs(gleam-.61)*27.));
   }
   c=chrome;
  }else{
   vec3 gold=vec3(1.,.72,.44);
   vec3 enamel=mix(vec3(.15,.26,.26),gold,smoothstep(.42,.91,base.r));
   c=enamel*(.39+.4*lit+.39*reflection+.13*floorLight)+vec3(1.,.84,.65)*(.12*edge+.24*softbox+.21*panels+.48*soft);
  }
 }
 if(key==339){
  // Blue satin metal. The finish stays fixed to the solid as the reflection moves.
  vec3 tangent=dFdy(Q.y)*dFdx(P)-dFdx(Q.y)*dFdy(P);
  tangent=normalize(tangent+vec3(1.e-10,0.,0.));
  vec2 uv=vec2(Q.x+.93*Q.z,Q.y+.04*Q.x);
  float grain=satinBrush(uv*vec2(17.,335.))*.038+satinBrush(uv*vec2(65.,585.))*.028;
  vec3 ray=normalize(r+P*vec3(.66,.62,0.)+grain*cross(n,tangent));
  float panel=satinLight(ray,tangent,vec3(.31,.28,1.),vec2(.34,.95));
  float fill=satinLight(ray,tangent,vec3(-.72,-.44,.81),vec2(.47,.81));
  float sideLight=satinLight(ray,tangent,vec3(.98,-.3,-.24),vec2(.31,.72));
  float ceiling=smoothstep(.15,.83,ray.y+.32*ray.x);
  float floorLight=exp(-pow(abs(ray.y+.6-.25*ray.x)*4.8,2.));
  float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),4.);
  vec3 cobalt=vec3(.035,.18,.64);
  vec3 refl=mix(cobalt,vec3(.87,.93,1.),fresnel);
  c=cobalt*(.16+.32*lit)+refl*(.24+.32*ceiling+.19*floorLight+.40*panel+.36*fill+.42*sideLight);
  c+=vec3(.56,.74,1.)*(.42*panel+.28*fill+.19*floorLight+.3*sideLight+.17*ceiling+.19*edge+.17*strip);
  float rimLight=exp(-pow(abs(ray.x+.29*ray.y+.36)*7.1,2.));
  float ribbon=exp(-pow(abs(ray.y-.28*ray.x+.14)*6.2,2.));
  c=c*(.94-.29*ribbon)+vec3(.31,.52,.79)*(.37*rimLight+.17*panel+.12*floorLight);
  c*=1.+grain*1.28;
 }
 if(key==136&&(slot==0||slot==3)){
  // Keep the white casing distinct from the light page without tinting the inserts.
  vec3 shell=mix(base,vec3(.93),.48);
  c=shell*(.13+.76*lit)+vec3(.82,.89,1.)*(.072*edge+.063*soft+.05*strip);
 }
 if(key==201){
  if(slot<2){
   // AgX studio reflections rendered from the original porcelain materials.
   // st.x is baked per-vertex visibility for the ribbon folds and box seams.
   vec3 facing=normalize(n+vec3(eye.xy*-.48,0.));
   vec2 lookup=.5+.494*facing.xy;
   float ao=smoothstep(0.,1.,clamp(st.x,0.,1.));
   c=texture(diffuse,lookup).rgb*(.29+.71*ao);
  }else{
   // Cycles colour and tangent-space normal bakes of the procedural hanger.
   vec3 dx=dFdx(P),dy=dFdy(P);
   vec2 du=dFdx(st),dv=dFdy(st);
   vec3 tx=cross(dy,n)*du.x+cross(n,dx)*dv.x;
   vec3 ty=cross(dy,n)*du.y+cross(n,dx)*dv.y;
   vec3 bump=texture(detailMap,st).xyz*2.-1.;
   vec3 micro=normalize(n+(.45*tx*bump.x+.45*ty*bump.y)*inversesqrt(max(1.e-16,max(dot(tx,tx),dot(ty,ty)))));
   vec3 ray=reflect(-eye,micro);
   float glint=pow(max(0.,dot(ray,normalize(vec3(.58,.68,.44)))),9.);
   float panel=exp(-abs(ray.x+.63)*12.)+exp(-abs(ray.y-.77)*14.);
   vec3 gold=mix(base,vec3(1.,.71,.19),.30);
   c=gold*(.39+.65*smoothstep(-.48,.46,ray.y)+.54*max(0.,ray.x))+
      vec3(1.,.85,.56)*(.88*glint+.68*panel+.12*edge);
  }
 }
 if(key==601){
  float horizon=smoothstep(-.06,.08,r.y+.26*r.x);
  float road=exp(-abs(r.y+.18*r.x+.19)*19.);
  vec3 skyline=mix(vec3(.64,.42,.3),vec3(.39,.58,.86),horizon);
  float sky=.04+.48*horizon+.51*road+.45*strip+.57*soft;
  c=base*lit+skyline*(sky*shine*.42+edge*.075);
  if(slot==4)c=skyline*(.25+.75*sky)+.09*strip;
  if(slot==3)c=vec3(.78,.86,.97)*(.27+.89*sky);
  if(slot==5)c=vec3(.91,.97,1.);
  if(slot==6||slot==7){
   if(texel.a<.1)discard;
   c=mix(vec3(.09,.1,.12)*lit+skyline*(sky*.23+edge*.075),vec3(.96,.96,.98),texel.a);
  }
 }
 if(key==602){
  vec3 lamp=vec3(1.,.91,.54);
  float panel=exp(-22.*abs(r.x-.53*r.y-.45));
  if(slot<3){
   float glow=.9+.07*texel.r+.04*strip+.08*Q.y;
   vec3 blush=mix(vec3(.86,.32,.6),vec3(1.,.75,.91),smoothstep(.31,1.08,lit+.13*Q.y));
   c=blush*(glow+.054)+vec3(1.,.83,.98)*(.09*edge+.11*panel);
  }
  if(slot==3){
   float bevel=pow(abs(dot(n,eye)),4.);
   vec3 candy=mix(vec3(.6,.063,.52),vec3(1.,.38,.73),sqrt(bevel));
   c=candy*(.62+.44*lit)+vec3(1.,.85,1.)*(.92*strip+.65*panel+.51*edge+.52*soft);
  }
  if(slot>=4&&slot<=6)c=base*(.55+.48*lit)+lamp*(.14*edge+.11*soft);
  if(slot==7){
   if(texel.a<.48)discard;
   c=base*(.73+.45*lit)+lamp*(.15*soft+.06*strip+.08*edge);
  }
  if(slot==4)c=base*(.4+.62*lit)+lamp*(.09*edge+.08*soft);
  if(slot==5)c=mix(vec3(.47,.19,.04),base,.63)*lit;
  if(slot==8)c=mix(vec3(.62,.04,.39),vec3(1.,.47,.79),clamp(.65*lit+.35*Q.y+.13*strip-.18,0.,1.));
 }
 if(key==603){
  // Crystal facets reflect warm strip lights and a cooler fill from the floor.
  vec3 behind=refract(-eye,n,.65);
  vec3 bounce=normalize(behind+vec3(.53*Q.x,.23*Q.z,.11*Q.y));
  float ray=r.x+.38*r.y;
  float panels=exp(-abs(ray-.45)*32.)+exp(-abs(ray+.89)*22.)+exp(-abs(r.y+.62)*29.);
  float refracted=pow(abs(cos(18.*bounce.x-9.*bounce.y+4.*Q.y)),18.);
  float facets=pow(abs(sin(9.*r.x+3.*r.y+5.*Q.y)),7.);
  float glint=pow(max(0.,dot(r,normalize(vec3(-.26,.68,.69)))),60.);
  float fire=.36*facets+.56*refracted+1.12*panels+.83*edge+.35*strip+1.9*glint;
  vec3 champagne=vec3(1.,.88,.59),silver=vec3(.77,.85,1.);
  c=vec3(.081,.075,.079)+mix(champagne,silver,smoothstep(-.45,.95,r.y))*(.12*lit+fire)+vec3(.30,.34,.39)*soft;
  c+=vec3(.48,.58,.79)*smoothstep(.72,1.35,fire);
 }

 if(key==604){
  // Studio strips and dark flags reflected in the rounded silver shank.
  float band=r.y+.22*r.x-.08*r.z;
  float box=smoothstep(.04,.11,band)*(1.-smoothstep(.62,.67,band));
  float floorLight=1.-smoothstep(.095,.135,abs(band+.48));
  float keyLight=smoothstep(.79,.87,cos(6.*atan(r.x,r.z)+.5*r.y));
  float rim=exp(-abs(band+.12)*38.);
  c=vec3(.043,.061,.079)+vec3(.80,.91,1.)*(.25*abs(band)+.61*box+.9*keyLight+.26*edge)
    +vec3(1.,.945,.84)*(.7*floorLight+rim+.49*strip);
  if(slot==1){
   // Pavilion reflections seen through each crown facet and the wide table.
   vec3 path=refract(-eye,n,1./2.42);
   vec2 xy=st+.12*path.xy+.06*r.xy;
   float sector=atan(xy.y,xy.x)*1.27324;
   float cut=abs(fract(sector)-.5);
   float radius=length(xy);
   float stepAngle=floor(sector)+(cut<.25?.5:0.);
   float fire=dot(r,vec3(5.,3.,1.))+stepAngle*1.72+3.*path.y;
   float ray=cos(fire+step(.29+cut*.44,radius)*2.9+step(.76-cut*.24,radius)*1.6);
   float flare=smoothstep(.43,.58,ray);
   float glint=pow(max(0.,dot(r,normalize(vec3(.32,.23,.92)))),22.);
   vec3 split=.5+.5*cos(vec3(.0,2.1,4.2)+fire*2.7+radius*2.);
   c=vec3(.91,.935,.97)*(.37+.38*lit+.21*ray+.17*flare+.13*edge)
    +split*(.035+.125*abs(ray))+.22*glint+.15*strip+.12*keyLight;
  }
 }
 if(key==605){
  // Preserve the luminous stained glass while shading masonry and returns.
  float light=dot(n,normalize(vec3(-.43,.58,.82)));
  float glow=smoothstep(.35,.91,max(base.r,base.b));
  c=base*(.56+.42*max(light,0.)+.12*glow)+vec3(.055,.042,.076)*(n.y*n.y);
 }
 outColor=vec4(c,1.);
}
`;
