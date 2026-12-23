(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0, y: 0, active: false };
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    pointer.x = e.clientX / innerWidth * 2 - 1;
    pointer.y = e.clientY / innerHeight * 2 - 1;
    pointer.active = true;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer.active = false; });

  function program(gl, vertex, fragment) {
    function shader(type, source) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      return s;
    }
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vertex));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    return p;
  }
  function setupLens() {
    const video = document.getElementById('landscape');
    const canvas = document.getElementById('lens');
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) return;
    const p = program(gl, `
      attribute vec2 a;
      varying vec2 uv;
      void main(){ uv=a*.5+.5; gl_Position=vec4(a,0.,1.); }`, `
      precision mediump float;
      uniform sampler2D tex;
      uniform vec2 scale;
      uniform vec2 mouse;
      uniform float time;
      uniform float strength;
      varying vec2 uv;
      void main(){
        vec2 d=uv-mouse;
        float dist=length(d);
        float fall=(1.-smoothstep(0.,.19,dist))*strength;
        vec2 off=normalize(d+vec2(.00001))*sin(dist*70.-time*5.)*.007*fall;
        vec2 st=(uv+off-.5)*scale+.5;
        float r=texture2D(tex,st+vec2(.003,0.)*fall).r;
        float g=texture2D(tex,st).g;
        float b=texture2D(tex,st-vec2(.003,0.)*fall).b;
        gl_FragColor=vec4(r,g,b,1.);
      }`);
    gl.useProgram(p);
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
    const a=gl.getAttribLocation(p,'a');
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    const scale=gl.getUniformLocation(p,'scale'), mouse=gl.getUniformLocation(p,'mouse');
    const clock=gl.getUniformLocation(p,'time'), strength=gl.getUniformLocation(p,'strength');
    let presence=0, previous=0, frame=-1;
    function draw(time) {
      const dt=Math.min(.05,(time-previous)/1000 || .016); previous=time;
      if(scrollY<innerHeight*1.1 && !reduced.matches && innerWidth>700 && !video.paused && video.readyState>=2) {
        const ratio=Math.min(devicePixelRatio||1,1.4), w=Math.round(innerWidth*ratio), h=Math.round(innerHeight*ratio);
        if(canvas.width!==w || canvas.height!==h) {canvas.width=w; canvas.height=h;}
        if(frame!==video.currentTime) {
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,video);
          frame=video.currentTime;
        }
        presence += ((pointer.active?1:0)-presence)*(1-Math.exp(-6*dt));
        const aspect=w/h, v=video.videoWidth/video.videoHeight;
        gl.viewport(0,0,w,h);
        gl.uniform2f(scale,aspect>v?1:aspect/v,aspect>v?v/aspect:1);
        gl.uniform2f(mouse,(pointer.x+1)/2,1-(pointer.y+1)/2);
        gl.uniform1f(clock,time/1000); gl.uniform1f(strength,presence);
        gl.drawArrays(gl.TRIANGLES,0,6);
        canvas.parentElement.classList.add('has-lens');
      } else canvas.parentElement.classList.remove('has-lens');
      if (!document.hidden) requestAnimationFrame(draw);
    }
    document.addEventListener('visibilitychange',()=>{if(!document.hidden) requestAnimationFrame(draw);});
    requestAnimationFrame(draw);
  }
  try { setupLens(); } catch (error) { console.warn('Video lens unavailable', error); }
})();
