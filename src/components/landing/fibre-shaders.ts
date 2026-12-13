/** Procedural WebGL2 geometry and optical composition. */
export const FIBRE_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec2 aStrip;
layout(location=1) in vec4 aSeed;
layout(location=2) in vec4 aSeed2;
uniform vec2 uResolution,uHalf,uOrigin;
uniform float uTime,uMode,uReveal,uSpread,uLength,uDroop,uWave,uCurl;
uniform float uDolly,uYaw,uWidth,uDpr,uFocus,uDof,uAlpha,uWall,uCut,uGlow;
uniform float uRoll,uRadius,uTwist,uHourglass,uTube,uScale,uPush,uPortrait;
uniform float uInner,uOuter,uDensity,uBeads,uJourney;
uniform vec3 uPath[16];
out float vAcross,vAlong,vLight,vAlpha,vKind;
const float PI=3.14159265359;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 origin(){return vec3((uOrigin.x-.5)*2.*uHalf.x,(.5-uOrigin.y)*2.*uHalf.y,0.);}
vec3 fan(float t){
 float layer=mix(aSeed.x,floor(aSeed.x*7.)/6.,step(aSeed2.x,.55));
 float angle=sign(layer-.5)*pow(abs(layer-.5)*2.,.7)*uSpread*.64;
 float len=uLength*(.78+.32*aSeed.y),ds=t*len/20.;
 vec3 p=origin();float az=(aSeed2.y-.5)*1.4;
 for(int i=0;i<20;i++){
  float s=(float(i)+.5)*ds,k=s/max(len,.001);
  float bend=mix(1.-exp(-s/.48),1.-exp(-pow(s/.65,2.)),aSeed2.z);
  float wave=sin(s*mix(1.6,3.6,aSeed.z)+aSeed.w*6.28-uTime*mix(.7,1.6,aSeed2.w)*1.4);
  float heading=angle*bend+wave*uWave*smoothstep(0.,.35,k);
  heading+=angle*uCurl*k*k*aSeed2.w*(1.-aSeed2.z);
  heading=clamp(heading-uDroop*k*k,-1.62,1.52);
  p+=vec3(-cos(heading),sin(heading),sin(az)*.23*k)*ds;
 }
 p.z+=step(.965,aSeed2.w)*aSeed2.x*2.8*t;return p;
}
vec3 spline(float t){
 float f=clamp(t,0.,.99999)*15.;int i=int(f);float v=fract(f);
 vec3 a=uPath[max(0,i-1)],b=uPath[i],c=uPath[min(15,i+1)],d=uPath[min(15,i+2)];
 return .5*((2.*b)+(-a+c)*v+(2.*a-5.*b+4.*c-d)*v*v+(-a+3.*b-3.*c+d)*v*v*v);
}
vec3 curve(float t){
 if(uMode>2.5){
  float strand=(aSeed.x-.5), phase=uJourney;
  float x=(t-.5)*2.6*uHalf.x;
  float branch=sin(t*PI)*sign(strand)*(.72+abs(strand)*.6)*uHalf.y;
  float y=branch+sin(t*PI*3.+phase*.6+aSeed.y)*.08*uHalf.y;
  float weave=sin(t*PI*2.+aSeed.x*PI*2.+phase)*.2*uHalf.y;
  y=mix(y,weave,smoothstep(7.,9.,phase));
  float perimeter=sign(strand)*(.75+abs(strand)*.4)*uHalf.y;
  y=mix(y,perimeter,smoothstep(10.,12.,phase));
  float closing=smoothstep(14.,18.,phase);
  float markX=(t-.5)*.7*uHalf.x+sin(t*PI*2.)*.12*uHalf.x;
  float markY=(t-.5)*1.6*uHalf.y+strand*.11*uHalf.y;
  return vec3(mix(x,markX,closing),mix(y,markY,closing),0.);
 }
 if(uMode<-.5)return origin()+vec3(-t*uLength,sin(t*3.+uTime)*.006,0.);
 if(uMode<.5)return fan(t);
 float ph=mix(aSeed.x*2.*PI,floor(aSeed.x*72.)/72.*2.*PI,uHourglass);
 if(uMode>1.5){
  float r=mix(uInner,uOuter,t)*mix(.86,1.1,aSeed.y)*uHalf.y;
  vec3 p=vec3(cos(ph)*r,sin(ph)*r,.22*r);
  p.yz=rot(mix(.8,.5,clamp((uOuter-.05)/.9,0.,1.)))*p.yz;
  p.y+=mix(0.,.2,clamp(uOuter,0.,1.))*uHalf.y+uPortrait*.55;return p;
 }
 float radius=uRadius*mix(.78,1.05,aSeed.y)*mix(1.,.55,uHourglass),hornR=radius*(.035+pow(t,1.8));
 vec3 horn=origin()+vec3(-t*uLength,cos(ph)*hornR,sin(ph)*hornR);
 horn.y+=sin(t*3.+uTime*.4)*.025;
 vec3 left=vec3(-uLength*.5,cos(ph+uTwist)*radius,sin(ph+uTwist)*radius);
 vec3 right=vec3(uLength*.5,cos(ph)*radius,sin(ph)*radius);
 vec3 hour=mix(right,left,t);
 vec3 p=mix(horn,hour,uHourglass);p.xy=rot(uRoll)*p.xy;
 p.y+=uHourglass*mix(.62,.85,uPortrait);
 vec3 path=spline(t),tangent=normalize(spline(min(1.,t+.003))-spline(max(0.,t-.003)));
 vec3 normal=normalize(cross(tangent,vec3(0.,0.,1.))),binormal=normalize(cross(tangent,normal));
 vec3 tube=path+(normal*cos(ph)+binormal*sin(ph))*mix(.045,.05,aSeed2.y);
 tube*=uScale;tube.yz=rot(clamp(uPush/4.4,0.,1.)*.9)*tube.yz;
 tube.x-=uPush*.16;tube.y-=uPush*.08;tube.z+=uPush;
 if(uPortrait>.5){tube.xy*=.65;tube.y+=.7;}
 return mix(p,tube,uTube);
}
vec4 project(vec3 p){
 p.xz=rot(uYaw)*p.xz;p.z+=uDolly;float w=max(.15,6.-p.z);
 return vec4(p.x/(uHalf.x/6.),p.y/(uHalf.y/6.),0.,w);
}
void main(){
 float t=aStrip.x*uReveal,kind=uBeads;
 if(kind>.5&&kind<1.5){
  float wall=(uWall-.508)*2.*uHalf.x+(aSeed2.x-.5)*.07*uHalf.x;
  float crossing=1.,previous=curve(0.).x;
  for(int i=1;i<=28;i++){float along=float(i)/28.,x=curve(along).x;
   if(previous>=wall&&x<=wall){crossing=(float(i-1)+clamp((previous-wall)/max(.00001,previous-x),0.,1.))/28.;break;}previous=x;}
  t=mix(max(0.,crossing-(.02+.14*aSeed.y)),crossing,step(aSeed.z,.62));
 }
 vec3 p=curve(t);
 if(kind>1.5&&kind<2.5)p=vec3((aSeed.x-.5)*uHalf.x*2.-mod(uTime*.07+aSeed.z,1.)*.25,
  (aSeed.y-.5)*uHalf.y*2.+sin(uTime*.3+aSeed.w*6.)*.1,2.+aSeed2.y);
 if(kind>2.5)p=origin();
 vec4 clip=project(p);
 float base=uWidth*uDpr*(6./clip.w)*(.55+.9*aSeed2.x),blur=abs(clip.w-uFocus)*uDof*uDpr,width=base+blur;
 vAlpha=uAlpha*base/max(width,.01)*step(aSeed2.z,uDensity);
 float edge=uWall+(aSeed2.x-.5)*.035,screenX=p.x/(2.*uHalf.x)+.5;
 vAlpha*=mix(1.,mix(.3,1.,smoothstep(edge-.035,edge+.025,screenX)),uCut);
 vAcross=aStrip.y;vAlong=t;vKind=kind;vLight=mix(.7,1.9,aSeed.w);
 if(uMode>.5&&uMode<1.5)vLight*=mix(1.,mix(1.5,.12,pow(abs(cos(aSeed.x*2.*PI)),2.)),uTube);
 if(kind>.5){
  vec2 corner=aStrip;float size=min(13.,(3.+aSeed.w*aSeed.w*10.)*(6./clip.w))*uDpr*mix(1.,.8,uPortrait);
  float large=step(.93,aSeed2.x);size=mix(size,min(110.*uDpr,size*7.),large);
  if(kind>1.5&&kind<2.5){size=(10.+aSeed.w*aSeed.w*150.)*uDpr;vAlpha=uAlpha*.42;}
  else if(kind>2.5){size=42.*uDpr;vAlpha=uAlpha*.8;}
  else vAlpha=uAlpha*uGlow*mix(1.,.16,large)*(.85+.15*sin(uTime*1.6+aSeed.y*6.28))*step(aSeed2.z,uDensity);
  clip.xy+=corner*size/uResolution*clip.w;vAcross=corner.x;vAlong=corner.y;
  if(t>uReveal&&kind<1.5)vAlpha=0.;
 }else{
  vec4 prev=project(curve(max(0.,t-.005))),next=project(curve(min(1.,t+.005)));
  vec2 dir=(next.xy/next.w-prev.xy/prev.w)*uResolution;
  vec2 normal=normalize(vec2(-dir.y,dir.x)+vec2(.000001));
  clip.xy+=normal*aStrip.y*width/uResolution*clip.w;vAlpha*=1.-smoothstep(.94,1.,aStrip.x);
 }
 gl_Position=clip;
}`;
export const SCREEN_VERTEX = `#version 300 es
precision highp float;
out vec2 vUv;
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));vUv=p;gl_Position=vec4(p*2.-1.,0.,1.);}
`;
export const FIBRE_FRAGMENT = `#version 300 es
precision highp float;
in float vAcross,vAlong,vLight,vAlpha,vKind;
uniform vec3 uGold,uHot,uDeep;out vec4 frag;
void main(){
 float body=exp(-vAcross*vAcross*2.4),core=exp(-vAcross*vAcross*14.);
 vec3 color=mix(uHot,uGold,smoothstep(.04,.48,vAlong));
 color=mix(color,uDeep,smoothstep(.5,1.,vAlong)*.75);
 float intensity=(body*.38+core*.8)*vLight*vAlpha;
 if(vKind>.5){float r=vAcross*vAcross+vAlong*vAlong;intensity=exp(-r*4.5)*vAlpha*vLight;color=uHot;}
 frag=vec4(color*intensity,0.);
}`;
export const BLUR_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;uniform sampler2D uImage;uniform vec2 uStep;out vec4 frag;
void main(){
 vec3 c=texture(uImage,vUv).rgb*.227027;
 c+=(texture(uImage,vUv+uStep).rgb+texture(uImage,vUv-uStep).rgb)*.1945946;
 c+=(texture(uImage,vUv+uStep*2.).rgb+texture(uImage,vUv-uStep*2.).rgb)*.1216216;
 c+=(texture(uImage,vUv+uStep*3.).rgb+texture(uImage,vUv-uStep*3.).rgb)*.054054;
 c+=(texture(uImage,vUv+uStep*4.).rgb+texture(uImage,vUv-uStep*4.).rgb)*.016216;frag=vec4(c,1.);
}`;
export const COMPOSITE_FRAGMENT = `#version 300 es
precision highp float;in vec2 vUv;
uniform sampler2D uSharp,uQuarter,uEighth;uniform vec3 uBackground,uInk;uniform float uLight;out vec4 frag;
void main(){
 vec3 c=texture(uSharp,vUv).rgb+texture(uQuarter,vUv).rgb*.26+texture(uEighth,vUv).rgb*.34;
 float center=1.-smoothstep(.15,.53,length((vUv-.5)*vec2(1.,1.25)));
 c*=mix(1.,.12,center);
 vec3 tone=1.-exp(-c*.95);vec3 dark=sqrt(uBackground+(1.-uBackground)*tone);
 float amount=clamp(max(tone.r,max(tone.g,tone.b)),0.,.88);
 vec3 light=mix(sqrt(uBackground),mix(sqrt(uInk),sqrt(tone/max(.01,max(tone.r,max(tone.g,tone.b)))),.65),amount);frag=vec4(mix(dark,light,uLight),1.);
}`;
