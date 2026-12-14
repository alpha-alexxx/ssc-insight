#version 300 es
precision highp float;
out vec4 pixel;
uniform vec2 size;
uniform float angle;
uniform float travel;
uniform float phase;
uniform vec3 blue;
uniform sampler2D grain;

float noiseAt(vec2 point){return texture(grain,point/256.).r-.5;}
float storms(vec2 point){
 float value=0.;
 float weight=.55;
 for(int octave=0;octave<5;octave++){
  value+=noiseAt(point)*weight;
  point=mat2(1.8,1.2,-1.2,1.8)*point;
  weight*=.52;
 }
 return value;
}
vec3 litSphere(vec2 point,float strength){
 float depth=sqrt(max(0.,1.-dot(point,point)));
 vec3 normal=vec3(point,depth);
 vec3 sun=normalize(vec3(-.88,.76,.06));
 float facing=dot(normal,sun);
 float latitude=dot(normal,vec3(0.,.974,.226));
 vec2 surface=vec2(atan(normal.x,normal.z)+travel,latitude*3.);
 float folds=storms(surface*3.);
 surface.y+=.15*folds+.065*storms(surface*8.)+.013*noiseAt(surface*26.);
 float bands=storms(surface*vec2(7.,47.))+.46*noiseAt(vec2(surface.y*230.,4.));
 float detail=storms(surface*vec2(35.,155.));
 float weather=(folds*.13+bands*.23+detail*.18)*strength;
 float diffuse=pow(clamp(.26+.79*facing,0.,1.),1.55);
 vec3 color=vec3(.004,.012,.044)+mix(blue*vec3(.28,.44,.97),blue,diffuse)*diffuse*(1.05+weather);
 color+=vec3(.3,.34,.26)*pow(diffuse,4.)*(1.+weather);
 float edge=1.-depth;
 color+=vec3(.34,.68,1.)*pow(edge,3.)*(.22+max(facing,0.));
 color+=vec3(.68,.89,1.)*pow(edge,12.)*(.26+max(facing,0.));
 color+=blue*.37*pow(max(0.,dot(normal,normalize(vec3(.5,-.94,-.18)))),6.);
 float stripe=abs(latitude-.065);
 color*=1.-strength*.52*(1.-smoothstep(.022,.063,stripe))*smoothstep(-.5,.15,point.x);
 return color;
}
void main(){
 vec2 coord=(gl_FragCoord.xy-size*.5)*4.6/size.x;
 float tilt=angle+travel*.12;
 vec2 point=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*coord;
 float distanceToCore=length(point);
 float feather=4.6/size.x;
 float pitch=.213+.026*sin(travel*2.);
 float radius=length(point/vec2(1.,pitch));
 float delta=abs(distanceToCore-1.);
 float light=clamp(.5+.5*dot(point,vec2(-.77,.62)),0.,1.);
 float halo=(.38*exp(-delta*4.)+.8*exp(-delta*45.))*(.2+light);
 halo*=1.-smoothstep(.38,.5,abs(coord.y*size.x/(4.6*size.y)));
 vec4 layer=vec4(blue,halo);
 if(distanceToCore<=1.+feather){
  vec3 planet=litSphere(point,1.);
  float strength=1.-smoothstep(1.-feather,1.+feather,distanceToCore);
  layer=mix(layer,vec4(planet,1.),strength);
 }
 float width=max(fwidth(radius),.001);
 if((point.y<0.||distanceToCore>1.)&&radius>1.15&&radius<2.32){
  float ribbon=smoothstep(1.32,1.55,radius)*(1.-smoothstep(1.59,1.7,radius));
  float flecks=noiseAt(vec2(radius*226.,2.));
  float shadow=smoothstep(-1.3,-.35,-point.x+point.y*.3);
  float ice=ribbon*(.51+flecks*.46)+.06*exp(-abs(radius-1.73)*7.);
  for(int index=0;index<8;index++){
   float orbit=float[8](1.22,1.34,1.5,1.62,1.71,1.745,1.99,2.24)[index];
   float band=float[8](.002,.004,.012,.005,.016,.004,.003,.002)[index];
   ice+=min(1.,band/width)*exp(-abs(radius-orbit)/max(width*.56,band*.52));
  }
  float daylight=.28+.72*shadow;
  float lit=clamp(ice*daylight,0.,1.);
  vec3 ink=mix(blue,vec3(.91,.985,1.),min(1.,lit+.18));
  float glow=.22*exp(-abs(radius-1.71)*30.);
  layer.rgb=mix(layer.rgb,ink,lit)+glow*blue;
  layer.a=max(layer.a,min(1.,lit+glow));
 }
 float spin=phase+travel*1.35;
 vec2 moonPos=vec2(1.99*cos(spin),-pitch*1.99*sin(spin));
 vec2 moon=(point-moonPos)/.145;
 if(length(moon)<1.04 && (sin(spin)>0.||distanceToCore>1.)){
  layer=mix(layer,vec4(litSphere(moon,.08)*1.3,1.),1.-smoothstep(.973,1.025,length(moon)));
 }
 vec2 spark=abs(point-vec2(-1.71,0.));
 float flare=exp(-length(spark)*15.)+.56*exp(-spark.x*5.-spark.y*190.);
 layer+=vec4(.82,.95,1.,1.)*flare;
 layer.rgb+=noiseAt(gl_FragCoord.xy)*.021;
 pixel=layer;
}
