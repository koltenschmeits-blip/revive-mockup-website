precision highp float;
varying vec2 v;                       // 0..1 over the canvas, y down
uniform sampler2D photo, mA, mB;
uniform vec2 off, span, res;          // crop of the photo shown, canvas px
uniform float day, seed;
uniform vec4 lvl;                     // trees, facade, entry, path (0..1.3)
uniform vec3 cT, cF, cE, cP;          // light colours
uniform float beamT, beamF;           // half beam angle, radians
const vec2 S = vec2(1800., 954.);
const float M = 90.;                  // pixels per metre at the house

float gauss(float a, float b){ return exp(-1.4*(a*a)/(b*b)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }

// spotlight standing h metres off the wall, aimed up along it
float graze(vec2 q, vec2 f, float b, float h){
  vec3 r = vec3((q.x-f.x)/M, (f.y-q.y)/M, h);
  if (r.y < 0.) return 0.;
  float d = length(r);
  float a = acos(clamp(dot(r/d, normalize(vec3(0.,1.,.12))), -1., 1.));
  return gauss(a, b) * (h+.25)/pow(d*d+.05, .72) * pow(.55/b, .8) * smoothstep(0.,.25,r.y);
}
float uptree(vec2 q, vec2 f, float b, float reach){
  vec2 r = vec2(q.x-f.x, f.y+48.-q.y)/M;
  float d = length(r), a = atan(abs(r.x), max(r.y,.001));
  if (r.y < -.1) return 0.;
  return gauss(a, b) * smoothstep(.5,1.1,d) / (1. + d*d/(reach*reach)) * pow(.6/b,.7);
}
// path light on perspective ground (horizon y=683, eye 1.6 m)
vec2 gnd(vec2 p){ float k = 1.6/max(p.y-683., 4.); return vec2((p.x-900.)*k, 1800.*k); }
float pool(vec2 q, vec2 f){
  vec2 r = gnd(q)-gnd(f); float h=.5, d2 = dot(r,r)+h*h;
  // bright under the hat, then a wide soft skirt about 2.5 m across
  return .17*h/pow(d2, 1.2) + .125*exp(-dot(r,r)/3.6);
}
float glow(vec2 q, vec2 p, float r){ float d=length(q-p)/r; return exp(-d*2.2)/(1.+d*d*3.); }

void main(){
  vec2 uv = off + v*span, q = uv*S;
  vec3 ph = texture2D(photo, uv).rgb, alb = lin(ph);
  vec3 A = texture2D(mA, uv).rgb, B = texture2D(mB, uv).rgb;
  float tree=A.r, wall=A.g, ground=A.b, porch=B.r, sky=B.g, glass=B.b;

  // daylight sky shows through at leaf and post edges: take the blue out
  float bl = smoothstep(.02,.22, alb.b-alb.r)*clamp(tree+porch,0.,1.);
  alb = mix(alb, vec3(.9,1.,.72)*min(alb.g,.16)*.55, bl);

  // light raking up the wall catches the lower edge of each brick
  float up = dot(texture2D(photo, uv-vec2(0.,1.6)/S).rgb, vec3(.33));
  float dn = dot(texture2D(photo, uv+vec2(0.,1.6)/S).rgb, vec3(.33));
  float rake = clamp(1. + 1.5*(up-dn), .55, 1.6);
  // soften daytime sun and shadow on the lawn and in the leaves
  float l = dot(alb, vec3(.3,.6,.1));
  vec3 g = alb * mix(1., .16/(l+.07), .8*ground);
  // blue spruce and sunlit needle tips read as frost at night: hold the tips
  // back and turn the blue-grey needles to the green a warm lamp would show
  float lf = 1.5*l*pow(l/.13,.3)/(1.+4.5*l);
  float frost = smoothstep(.42,.80, alb.b/max(alb.g,.004));
  vec3 leaf = mix(alb*(lf/max(l,.004)), lf*vec3(.90,1.02,.34), frost*.9);
  leaf *= vec3(1.,.86,.72);

  float hi = step(q.y, 489.);
  float F = 0.;
  if (lvl.y > .001 && wall > .01) {
    float lo = 1.-hi;
    F += lo*(graze(q,vec2(806.,836.),beamF,.3)+graze(q,vec2(1069.,836.),beamF,.3)+graze(q,vec2(1337.,836.),beamF,.3));
    F += hi*.9*(graze(q,vec2(664.,490.),beamF,.3)+graze(q,vec2(856.,466.),beamF,.3)+graze(q,vec2(1043.,466.),beamF,.3)+graze(q,vec2(1230.,462.),beamF,.3));
  }
  float T = 0.;
  T += uptree(q,vec2(112.,850.),beamT,2.6);
  T += uptree(q,vec2(212.,770.),beamT*.9,2.1)*.8;
  T += uptree(q,vec2(318.,822.),beamT,2.4);
  T += uptree(q,vec2(586.,812.),beamT*.75,2.2);
  T += uptree(q,vec2(1602.,850.),beamT*.85,2.6);

  float E = 0.;
  vec2 c1=vec2(478.,585.), c2=vec2(668.,585.), c3=vec2(742.,585.);
  vec2 d1=(q-c1)/M, d2=(q-c2)/M, d3=(q-c3)/M;
  E = porch*(.55/(.35+dot(d1,d1)) + .4/(.35+dot(d2,d2)) + .5/(.35+dot(d3,d3)));
  vec2 s1=(q-vec2(829.,578.))/M, s2=(q-vec2(1317.,578.))/M;
  E += wall*(1.-hi)*.13*(1./(.06+dot(s1,s1)) + 1./(.06+dot(s2,s2)));

  float P = 0., halo = 0., pg = 0.; float ink = 0.;
  vec2 pf[6];
  pf[0]=vec2(727.,846.); pf[1]=vec2(690.,872.); pf[2]=vec2(642.,906.);
  pf[3]=vec2(1398.,840.); pf[4]=vec2(1448.,862.); pf[5]=vec2(1512.,888.);
  for (int i=0;i<6;i++){
    float s = (pf[i].y-683.)/1.6;                     // px per metre there
    vec2 top = pf[i]-vec2(0., .42*s);
    P += pool(q, pf[i]);
    pg += exp(-dot(q-top,q-top)/(s*s*.5));
    vec2 k = (q-top)/s;
    float cap = smoothstep(.012,-.012, max(abs(k.x)-.10+max(0.,-k.y)*1.5, abs(k.y+.02)-.03));
    float stem = smoothstep(.012,-.004, max(abs(k.x)-.014, abs(k.y-.21)-.21));
    float bulb = smoothstep(.012,-.012, max(abs(k.x)-.035, abs(k.y-.03)-.02));
    ink = max(ink, max(cap, stem));
    halo += bulb*6. + .3*glow(q, top+vec2(0.,.03*s), .28*s);
  }

  // ---- night ----
  float moon = .011 + .004*(1.-uv.y);
  vec3 cool = vec3(.55,.75,1.25);
  float grey = l;
  vec3 n = mix(vec3(grey), alb, .55) * cool * moon;
  float sg = clamp(uv.y/.74, 0., 1.);
  vec3 sk = mix(vec3(.0022,.0042,.0115), vec3(.0115,.0165,.031), pow(sg,1.7));
  vec2 cell = floor(q/3.); float st = hash(cell);
  sk += step(.9988, st)*(1.-sg)*.12*fract(st*9137.)*smoothstep(1.5,.2,length(mod(q,3.)-1.5));
  n = mix(n, sk, sky);

  float kT=lvl.x, kF=lvl.y, kE=lvl.z, kP=lvl.w;
  n += cT*kT*T*(tree*leaf*1.25 + porch*alb*.10);
  n += cF*kF*F*wall*(1.-glass*.7)*alb*rake*.62;
  n += cE*kE*E*alb*(1.-glass*.5)*.62;
  // light that lands on the ground
  float dt = 0.;
  dt += exp(-pow((q.x-112.)/70.,2.)-pow((q.y-872.)/14.,2.));
  dt += exp(-pow((q.x-318.)/60.,2.)-pow((q.y-846.)/12.,2.));
  dt += exp(-pow((q.x-590.)/45.,2.)-pow((q.y-838.)/10.,2.));
  dt += exp(-pow((q.x-1602.)/60.,2.)-pow((q.y-858.)/12.,2.));
  n += ground*g*cT*kT*dt*.22;
  float fg = exp(-(q.y-828.)/34.)*step(800.,q.y);
  n += ground*g*cF*kF*fg*.16*(exp(-pow((q.x-806.)/85.,2.))+exp(-pow((q.x-1069.)/85.,2.))+exp(-pow((q.x-1337.)/85.,2.)));
  n += ground*g*cF*kF*exp(-(q.y-828.)/90.)*.02*smoothstep(700.,850.,q.x)*smoothstep(1460.,1300.,q.x);
  n += ground*g*cE*kE*exp(-(q.y-826.)/38.)*(.20*exp(-pow((q.x-725.)/75.,2.))+.06*exp(-pow((q.x-829.)/90.,2.))+.06*exp(-pow((q.x-1317.)/90.,2.)));
  n += ground*g*cP*kP*P*5.;
  n += (tree*leaf*.5+wall*alb*.35+porch*alb*.35)*cP*kP*pg*.45;
  // soft bounce onto eaves and roof edges
  float other = clamp(1.-tree-wall-ground-porch-sky,0.,1.);
  n += other*alb*(cF*kF*.025+cE*kE*.01)*smoothstep(1420.,1300.,q.x);

  // someone is home
  vec3 inside = vec3(1.,.62,.30);
  float w1 = step(900.,q.x)*step(q.x,1000.)*step(q.y,440.);
  float w2 = step(700.,q.x)*step(q.x,795.)*step(q.y,470.);
  float dr = step(685.,q.x)*step(q.x,792.)*step(575.,q.y);
  n += glass*inside*(.17*w1+.10*w2)*(.35+1.1*grey)*2.;
  n += glass*inside*dr*(.05+.55*grey);

  // fixtures and lens glow
  n = mix(n, n*.25+vec3(.002), ink*(1.-day)*.9);
  n += cP*kP*halo*.5*(1.-ink*.85);
  n += cE*kE*(1.6*glow(q,vec2(829.,577.),13.)+1.6*glow(q,vec2(1317.,577.),13.));
  n += cE*kE*.035*(glow(q,c1,230.)+glow(q,c3,190.));
  n += cF*kF*.02*(glow(q,vec2(806.,760.),260.)+glow(q,vec2(1069.,760.),260.)+glow(q,vec2(1337.,760.),260.));

  vec3 x = n*3.8;                                    // exposure, then film curve
  x = clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.);
  vec3 night = pow(x, vec3(1./2.2));
  night += (hash(gl_FragCoord.xy+seed)-.5)/110.;
  vec2 e = v-.5; night *= 1.-.35*dot(e,e);
  gl_FragColor = vec4(mix(night, ph, day), 1.);
}
