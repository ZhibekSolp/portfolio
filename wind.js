// A curved, translucent leaf surface. All motion is time based; scroll changes
// the path through a damped transition, so fast scrolling cannot teleport it.
(() => {
  const layer = document.querySelector('.wind-petals');
  const mark = document.querySelector('header .brand-mark');
  if (!layer || !mark) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  layer.append(canvas);
  let gl = null, program, locations, indexCount, fallback = [];
  const leaves = [
    { size: 53, alpha: .86, turn: 0 },
    { size: 39, alpha: .74, turn: 1.7 },
    { size: 29, alpha: .66, turn: 3.1 },
    { size: 23, alpha: .58, turn: 4.6 },
    { size: 17, alpha: .50, turn: 5.5 }
  ];
  const vertex = `
    precision highp float;
    attribute vec2 uv;
    uniform vec2 viewport;
    uniform vec2 center;
    uniform float size;
    uniform float time;
    uniform vec3 angles;
    varying vec2 leafUV;
    varying vec3 normalView;
    varying float depth;
    const float PI = 3.14159265;
    vec3 surface(float u, float v) {
      float s = max(0.0, sin(PI * u));
      float width = .32 * pow(s, .78) * (1.0 + .20 * cos(PI*u));
      float bend = .12*s - .035*sin(2.0*PI*u);
      float ridge = .105*s*(1.0-v*v);
      float curl = .055*v*v*sin(2.0*PI*u);
      float flutter = .024*s*u*u*sin(time*4.0 - u*5.0 + v*1.2);
      return vec3((u-.5)*1.8, bend+v*width, .075*s+ridge+curl+flutter);
    }
    vec3 rotateLeaf(vec3 p) {
      float cx=cos(angles.x), sx=sin(angles.x);
      float cy=cos(angles.y), sy=sin(angles.y);
      float cz=cos(angles.z), sz=sin(angles.z);
      p=vec3(p.x, cx*p.y-sx*p.z, sx*p.y+cx*p.z);
      p=vec3(cy*p.x+sy*p.z, p.y, -sy*p.x+cy*p.z);
      return vec3(cz*p.x-sz*p.y, sz*p.x+cz*p.y, p.z);
    }
    void main() {
      float u=uv.x, v=uv.y;
      float a=clamp(u,.001,.999);
      vec3 p=surface(u,v);
      vec3 du=surface(min(.9999,a+.0005),v)-surface(max(.0001,a-.0005),v);
      vec3 dv=surface(a,min(1.,v+.001))-surface(a,max(-1.,v-.001));
      vec3 n=normalize(cross(du,dv)+vec3(0.,0.,.000000001));
      p=rotateLeaf(p);
      normalView=normalize(rotateLeaf(n));
      depth=p.z;
      leafUV=uv;
      float perspective=1.0/(1.0-p.z*.34);
      vec2 pixel=vec2(p.x,p.y)*(size/1.8)*perspective;
      vec2 clip=vec2((center.x+pixel.x)*2.0/viewport.x-1.0,
                     1.0-(center.y-pixel.y)*2.0/viewport.y);
      gl_Position=vec4(clip,0.,1.);
    }`;
  const fragment = `
    precision mediump float;
    uniform float opacity;
    varying vec2 leafUV;
    varying vec3 normalView;
    varying float depth;
    void main() {
      float u=leafUV.x, v=leafUV.y;
      vec3 n=normalize(normalView);
      if (n.z<0.) n=-n;
      float fres=pow(1.-clamp(n.z,0.,1.),2.5);
      vec3 reflected=reflect(vec3(0.,0.,-1.),n);
      float strip=exp(-pow(abs(reflected.y-.34)*5.3,2.));
      float soft=pow(max(dot(n,normalize(vec3(-.45,.75,1.))),0.),28.);
      float glint=pow(max(dot(n,normalize(vec3(.65,-.2,1.))),0.),60.);
      float edge=smoothstep(.82,1.,abs(v));
      float mid=exp(-abs(v)*72.)*(1.-smoothstep(.87,1.,u));
      float line=abs(fract((u-.18*abs(v))*8.5+.5)-.5);
      float veins=(1.-smoothstep(.012,.045,line))*(1.-smoothstep(.78,1.,abs(v)));
      veins*=smoothstep(.035,.14,abs(v))*(1.-smoothstep(.90,1.,u));
      vec3 jade=vec3(.42,.70,.55), cream=vec3(.95,.93,.84);
      vec3 color=mix(jade,cream,clamp(.27+strip*.32+soft*.55+glint*.6+edge*.45,0.,1.));
      color+=vec3(.15,.19,.15)*(mid*.7+veins*.45);
      float alpha=clamp(.26+fres*.28+edge*.33+strip*.16+soft*.19+glint*.2+mid*.24+veins*.12,0.,.95);
      gl_FragColor=vec4(color,alpha*opacity);
    }`;
  function shader(type, source) {
    const s=gl.createShader(type);
    gl.shaderSource(s,source); gl.compileShader(s);
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  function initialize() {
    gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true});
    if (!gl) throw Error('WebGL unavailable');
    program=gl.createProgram();
    gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));
    gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const vertices=[], indices=[], rows=48, columns=12;
    for(let i=0;i<=rows;i++) for(let j=0;j<=columns;j++) vertices.push(i/rows,j/columns*2-1);
    for(let i=0;i<rows;i++) for(let j=0;j<columns;j++) {
      const a=i*(columns+1)+j, b=a+columns+1;
      indices.push(a,b,a+1,b,b+1,a+1);
    }
    const vb=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,vb);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    const a=gl.getAttribLocation(program,'uv');
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
    const ib=gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    indexCount=indices.length;
    locations=Object.fromEntries(['viewport','center','size','time','angles','opacity'].map(
      name=>[name,gl.getUniformLocation(program,name)]));
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0,0,0,0);
  }
  function useFallback() {
    gl=null; canvas.hidden=true;
    if (fallback.length) return;
    fallback=leaves.map(()=>{
      const img=document.createElement('img');
      img.className='leaf-fallback'; img.src='assets/petal-glass.png'; img.alt='';
      layer.append(img); return img;
    });
  }
  try { initialize(); } catch (error) { console.warn('Using static leaf artwork',error); useFallback(); }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault(); useFallback();});
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
  // Each flight ends offscreen, followed by an invisible pause.
  const routes = [
    { from: [-.06,.14], to: [1.08,.56], bend: -.13, duration: 12 },
    { from: [.92,-.08], to: [.73,1.10], bend: .13, duration: 15 },
    { from: [1.07,.24], to: [-.08,.83], bend: -.18, duration: 17 },
    { from: [.13,-.10], to: [.04,1.10], bend: .13, duration: 12 },
    { from: [1.08,.57], to: [.35,1.10], bend: .22, duration: 11 }
  ];
  const randomBend = () => (Math.random() - .5) * .17;
  const flights = routes.map((route, index) => ({
    age: index < 2 ? route.duration * (.18 + index * .22) : -index * 2.2,
    duration: route.duration,
    bend: randomBend()
  }));
  function point(route, flight, t, w, h) {
    const [startX, startY] = route.from;
    const [endX, endY] = route.to;
    const curve = Math.sin(Math.PI * t);
    return [
      w * (startX + (endX - startX) * t + curve * flight.bend),
      h * (startY + (endY - startY) * t + curve * route.bend)
    ];
  }
  let previous = 0, frame = 0, scrollBlend = 0;
  function schedule() { if (!frame && !document.hidden) frame=requestAnimationFrame(draw); }
  function draw(now) {
    frame=0;
    if (reduced.matches) { layer.style.visibility='hidden'; previous=0; return; }
    layer.style.visibility='';
    const paused=document.documentElement.classList.contains('motion-paused');
    const dt=previous?Math.min(.05,(now-previous)/1000):0;
    previous=now;
    const w=Math.max(1,innerWidth), h=Math.max(1,innerHeight), mobile=w<=700;
    if (!paused) {
      const target = smooth(scrollY / (h * .85));
      scrollBlend += (target - scrollBlend) * (1 - Math.exp(-3.2 * dt));
    }
    if(gl) {
      const ratio=Math.min(devicePixelRatio||1,1.5);
      const cw=Math.round(w*ratio), ch=Math.round(h*ratio);
      if(canvas.width!==cw||canvas.height!==ch) {canvas.width=cw;canvas.height=ch;}
      gl.viewport(0,0,cw,ch); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program); gl.uniform2f(locations.viewport,w,h);
    }
    leaves.forEach((leaf,i)=>{
      const route = routes[i];
      const flight = flights[i];
      if (!paused) flight.age += dt * .83;
      if (flight.age >= flight.duration) {
        flight.age = -4 - Math.random() * 6;
        flight.duration = route.duration * (.8 + Math.random() * .4);
        flight.bend = randomBend();
      }
      const t = clamp(flight.age / flight.duration);
      const p = point(route, flight, t, w, h);
      const next = point(route, flight, t + .001, w, h);
      const prev = point(route, flight, t - .001, w, h);
      const angle = Math.atan2(-(next[1] - prev[1]), next[0] - prev[0]);
      const wave = flight.age * (.65 + i * .09) + leaf.turn;
      const size = leaf.size * (mobile ? .72 : 1) * (1 + .08 * Math.sin(wave * 2));
      const opacity = leaf.alpha * smooth(t / .13) * smooth((1 - t) / .15) *
        (.61 - scrollBlend * .45);
      const roll=.62*Math.sin(wave*2+i*.3);
      const tilt=.67*Math.cos(wave*2+i*.7);
      const heading=angle+.13*Math.sin(wave*3);
      if(gl) {
        gl.uniform2f(locations.center,p[0],p[1]);
        gl.uniform1f(locations.size,size); gl.uniform1f(locations.time,wave);
        gl.uniform3f(locations.angles,roll,tilt,heading);
        gl.uniform1f(locations.opacity,opacity);
        gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_SHORT,0);
      } else if(fallback[i]) {
        const img=fallback[i];
        img.style.width=size+'px'; img.style.opacity=String(opacity*.8);
        img.style.transform=`translate3d(${p[0]-size/2}px,${p[1]-size/3}px,0) perspective(180px) rotate(${-heading}rad) rotateY(${tilt}rad) rotateX(${roll}rad)`;
      }
    });
    if(!paused) schedule(); else previous=0;
  }
  reduced.addEventListener('change',schedule);
  document.getElementById('motion-control')?.addEventListener('click',schedule);
  addEventListener('resize',schedule,{passive:true});
  addEventListener('scroll',schedule,{passive:true});
  document.addEventListener('visibilitychange',()=>{previous=0;if(!document.hidden)schedule();});
  schedule();
})();
