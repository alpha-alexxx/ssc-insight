export const earthShader = `#version 300 es
precision highp float;
uniform vec2 viewport;
uniform float radius;
uniform float horizon;
uniform float seconds;
uniform sampler2D day;
uniform sampler2D clouds;
uniform sampler2D night;
uniform sampler2D ocean;
out vec4 pixel;

vec3 ground(vec3 normal, float light) {
  vec3 axis = vec3(normal.x, .76604*normal.y-.64279*normal.z, .64279*normal.y+.76604*normal.z);
  vec2 location = vec2(.682+atan(axis.x,axis.z)*.159155+seconds*.0024,.5-asin(axis.y)*.31831);
  float water = texture(ocean,location).r;
  vec3 land = texture(day,location).rgb;
  vec3 lights = texture(night,location).rgb;
  vec2 weather = location + vec2(.025+seconds*.00077,.0);
  float shadow = texture(clouds,weather+vec2(-.002,-.0015)).r;
  float mist = smoothstep(.065,.99,texture(clouds,weather).r);
  float glint = pow(max(dot(normal,normalize(vec3(-.28,.84,.49))),0.),68.);
  float sun = smoothstep(-.13,.19,light);
  vec3 surface = mix(land*vec3(1.03,1.04,1.11),vec3(.037,.22,.48)+land*.49,water);
  surface += vec3(.45,.71,.99)*water*glint;
  surface *= 1.-.51*shadow;
  surface = mix(surface,vec3(.97,.985,1.),mist*.93);
  vec3 cities = max(lights-vec3(.026,.031,.047),0.)*vec3(1.8,1.45,1.15);
  vec3 dark = vec3(.008,.029,.077)+land*.075+cities*(1.-mist*.63)+mist*vec3(.05,.10,.18);
  return mix(dark,surface*(.37+.95*max(0.,light)),sun);
}

void main(){
  vec2 position=vec2(gl_FragCoord.x-viewport.x*.5,gl_FragCoord.y-viewport.y+horizon+radius)/radius;
  float altitude=length(position)-1.;
  vec3 normal=vec3(position,sqrt(max(0.,1.-dot(position,position))));
  float light=dot(normal,normalize(vec3(-.77,.41,-.59)));
  float blueLight=clamp(.65+light,.1,1.);
  vec3 atmosphere=vec3(.055,.38,1.);
  float sunlight=exp(-abs(position.x+.315)*7.);
  float falloff = max(0.,altitude);
  float air = (.41*exp(-falloff*11.)+.84*exp(-falloff*69.))*blueLight;
  vec4 scene=vec4(atmosphere+vec3(.18,.35,0.)*exp(-falloff*50.),air);
  if(altitude<=0.) {
    vec3 land=ground(normal,light);
    float haze=pow(1.-normal.z,3.2)*blueLight;
    scene=vec4(mix(land,vec3(.14,.56,1.),haze*.85)+atmosphere*haze*.6,1.);
  }
  float edge=exp(-abs(altitude)*230.)*blueLight;
  float bloom=sunlight*exp(-abs(altitude)*48.);
  scene.rgb+=vec3(.74,.93,1.)*(edge*.85+bloom*.74);
  scene.a=min(1.,scene.a+edge+bloom);
  float tilt=.105+.034*sin(.09*seconds);
  vec2 orbit=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*position;
  vec2 axes=vec2(1.19,.902+.021*sin(.078*seconds));
  vec2 track=orbit/axes;
  float depth=track.y*sqrt(axes.x*axes.x-axes.y*axes.y);
  float offset=(length(track)-1.)*radius;
  float angle=atan(track.x,track.y);
  float glimmer=pow(.5+.5*cos(5.*angle-seconds*.47+1.),32.);
  float visibility=depth < normal.z && altitude < 0. ? 0. : smoothstep(-.81,-.25,orbit.x+.36);
  float rim = exp(-abs(offset)*1.55)+.31*exp(-abs(offset)*.18)+.46*exp(-abs(offset-5.)*1.45);
  float ring = (.6+.67*glimmer)*rim*visibility;
  scene.rgb=mix(scene.rgb,vec3(.44,.78,1.)+glimmer*.54,clamp(ring,0.,1.));
  scene.a=max(scene.a,ring);
  scene.a*=smoothstep(0.,.14,1.-gl_FragCoord.y/viewport.y);
  pixel=scene;
}`;
