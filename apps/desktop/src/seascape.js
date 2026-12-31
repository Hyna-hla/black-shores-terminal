'use strict';
// The only moving field after a scene settles is ShorePlanet. Build the entire
// view from point sprites once, with the same optical profile as its filaments.
window.SeaParticles = (() => {
  const canvas = document.getElementById('shorePoints');
  const root = document.documentElement;
  const app = document.querySelector('.app');
  const watch = document.getElementById('localWatch');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => motion.matches || root.dataset.motion === 'off' ||
    root.dataset.motion === 'reduced' || window.ShoreKinetics?.isReduced?.();
  const events = new AbortController(), {signal} = events;
  const vertex = `#version 300 es
  precision highp float;
  precision highp int;
  uniform sampler2D painting, previous;
  uniform vec2 grid, resolution, moonlight;
  uniform float spacing, layer, settle, night, transition;
  out vec3 vCol;
  out float vAlpha, vBlur, vGlint;

  // Integer noise is stable under resizing, pausing and compositing.
  vec3 grain(uvec3 x) {
    x = x * 1664525u + 1013904223u;
    x.x += x.y * x.z; x.y += x.z * x.x; x.z += x.x * x.y;
    x ^= x >> 16u;
    x.x += x.y * x.z; x.y += x.z * x.x; x.z += x.x * x.y;
    return vec3(x) * (1.0 / 4294967296.0);
  }
  float luma(vec3 c) { return dot(c, vec3(0.21, 0.72, 0.07)); }
  float sampleLight(vec2 uv) { return luma(textureLod(painting,uv,0.55).rgb); }
  // A centred 4x4 Bayer threshold per sample, not per overlapping fragment.
  // The jittered grid breaks up the lattice without temporal noise.
  float bayer2(ivec2 p) {
    return float(((p.x ^ p.y) & 1) * 2 + (p.y & 1));
  }
  float dither(ivec2 p) {
    return (4.0*bayer2(p)+bayer2(p >> 1)-7.5) * (1.5/(16.0*255.0));
  }

  void main() {
    // The three contour beads share a cell, tangent and pigment.
    float i = float(layer > 1.5 ? gl_VertexID / 3 : gl_VertexID);
    vec2 cell = vec2(mod(i,grid.x),floor(i/grid.x));
    vec3 seed = grain(uvec3(cell,layer+1.0));
    vec2 uv = (cell+0.5+(seed.xy-0.5)*(layer<0.5 ? 0.57 : 1.06))/grid;
    vec2 texel = 1.0 / vec2(textureSize(painting,0));
    vec3 source = textureLod(painting,uv,layer<0.5 ? 1.18 : 0.0).rgb;
    float moonlit = moonlight.x;
    float tide = smoothstep(0.0,0.80,settle-0.16*uv.x-0.035*seed.y);
    if(layer<0.5 && transition>0.0 && settle<0.62){
      float wet = smoothstep(0.0,0.49,settle-0.12*uv.x);
      source = mix(textureLod(previous,uv,1.18).rgb,source,wet);
      moonlit = mix(moonlight.y,moonlight.x,wet);
    }
    float lum = luma(source);
    float evening = max(night,moonlit);
    float horizon = abs(uv.y-0.565);
    float mist = 1.0-smoothstep(0.012,0.235,horizon);
    float veil = 1.0-smoothstep(0.0,0.072,horizon);
    float water = smoothstep(0.535,0.81,uv.y);
    float bright = smoothstep(0.49-0.19*evening,0.96-0.15*evening,lum);
    vec3 pearl = mix(vec3(1.0,0.958,0.849),vec3(0.729,0.871,0.993),evening);
    // Do not extinguish the lamps of an already moonlit painting with a second night filter.
    vec3 pigment = mix(vec3(lum),source,1.038);
    vec3 twilight = pigment*vec3(0.44,0.565,0.76)+vec3(0.016,0.042,0.081);
    pigment = mix(pigment,twilight,night*(1.0-moonlit)*(1.0-0.26*bright));
    pigment *= 1.0-0.12*night*moonlit*(1.0-bright);
    vec3 air = mix(vec3(0.796,0.901,0.972),vec3(0.139,0.251,0.439),evening);
    vGlint = 0.0;
    if (layer < 0.5) {
      // Overlapping colour blooms carry the wash. Leave the foreground saturated.
      vec3 scatter = mix(air,pearl,veil*(0.29-0.18*evening));
      vCol = mix(pigment,scatter,0.046+0.087*mist+0.052*veil+0.10*(1.0-tide));
      vCol += vec3(0.006,0.021,0.032)*water*(1.0-bright);
      vAlpha = 0.955;
      gl_PointSize = spacing * 3.38;
      vBlur = 0.89;
    } else {
      vec2 d = max(texel*1.26,vec2(1.28)/resolution);
      vec4 sides = vec4(sampleLight(uv+vec2(d.x,0.0)),sampleLight(uv-vec2(d.x,0.0)),
                        sampleLight(uv+vec2(0.0,d.y)),sampleLight(uv-vec2(0.0,d.y)));
      vec2 gradient = sides.xz-sides.yw;
      float mag = length(gradient);
      float edge = smoothstep(0.023,0.207,mag);
      vec2 normal = gradient / max(0.001,mag);
      vec2 tangent = vec2(-normal.y,normal.x);
      float ridge = lum-dot(sides,vec4(0.25));
      float lit = smoothstep(-0.046,0.055,ridge+0.022*(seed.z-0.5));
      if (layer < 1.5) {
        // Fine transparent granulation in open sky, crisp flocking at a change of value.
        uv += tangent*(seed.z-0.5)*spacing*0.46/resolution;
        vec3 glaze = mix(pigment*vec3(0.51,0.67,0.78),pearl,lit);
        vCol = mix(pigment,glaze,0.038+0.23*edge+0.072*water);
        vAlpha = (0.28+0.48*edge+0.095*water)*(0.51+0.55*seed.z)*(1.0-0.24*mist);
        gl_PointSize = max(1.15,spacing*(0.66+0.73*seed.z+edge*0.31));
        vBlur = 0.13+0.46*(1.0-edge)+0.17*mist;
      } else {
        // Follow the light side of each crest. Only the centre bead can diffract.
        float strand = float(gl_VertexID % 3)-1.0;
        uv += (tangent*strand*0.286+normal*(lit-0.5)*0.235)*spacing/resolution;
        vec3 marine = mix(vec3(0.056,0.206,0.331),vec3(0.029,0.072,0.159),evening);
        vCol = mix(pigment,mix(marine,pearl,lit),0.38+0.14*bright);
        vGlint = step(0.981-0.075*water,seed.z)*step(0.59,lit)*step(0.22,bright)*(1.0-abs(strand));
        vCol = mix(vCol,pearl,vGlint*0.68);
        vAlpha = edge*(0.44+0.37*seed.x)*(1.0-0.26*abs(strand))*(1.0-0.37*mist);
        gl_PointSize = max(1.0,(0.258+seed.x*0.173+vGlint*(0.31+0.24*water))*spacing);
        vBlur = 0.09+0.17*mist;
      }
      float drift = (1.0-tide)*(1.0-tide);
      uv += ((seed.xy-0.5)*vec2(0.046,0.074)+tangent*0.009)*drift;
      vAlpha *= tide*(1.0+vGlint*0.22*(1.0-abs(2.0*tide-1.0)));
    }
    // Roll all channels together so clouds retain their warmth and lamps
    // stay distinct from the haze. The shared sprite still owns coverage.
    float peak = max(max(vCol.r,vCol.g),vCol.b);
    float knee = max(0.0,peak-0.80);
    vCol = vCol*(1.0-knee*knee/(knee+0.91))+dither(ivec2(cell));
    gl_Position = vec4(uv*vec2(2.0,-2.0)+vec2(-1.0,1.0),0.0,1.0);
  }`;

  const uniforms = {};
  let gl, program, texture, previous, current, loading, dirty = false;
  let moonlit = 0, previousMoonlit = 0;
  let key = '', frame = 0, timer = 0, start = null, draws = 0, failed = false;
  let blurred = !document.hasFocus(), suspended = false;
  const paused = () => suspended || blurred || document.hidden ||
    root.matches('[data-game-paused],[data-window-hidden]');
  function init() {
    gl ??= canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, powerPreference: 'low-power',
    });
    if (!gl) throw Error('WebGL2 unavailable');
    program = gl.createProgram();
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,window.ShorePointFragment]]) {
      const shader = gl.createShader(type);
      try {
        gl.shaderSource(shader,source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program,shader);
      } finally { gl.deleteShader(shader); }
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    for (const name of ['grid','resolution','spacing','layer','settle','night','moonlight','transition']) {
      uniforms[name] = gl.getUniformLocation(program,name);
    }
    gl.uniform1i(gl.getUniformLocation(program,'previous'),1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  }
  function releasePrevious() {
    if (previous) gl.deleteTexture(previous);
    previous = null;
  }
  function releaseTextures() {
    releasePrevious();
    if (texture) gl.deleteTexture(texture);
    texture = null;
    key = '';
  }
  function releaseProgram() {
    releaseTextures();
    if (program) {
      gl.useProgram(null);
      gl.deleteProgram(program);
      program = null;
    }
  }
  function upload(animated) {
    releasePrevious();
    if (animated) previous = texture;
    else if (texture) gl.deleteTexture(texture);
    previousMoonlit = moonlit;
    moonlit = Number(/(?:haven-night|beacon)\.png(?:[?#]|$)/.test(current.src));
    texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,side,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,current);
    gl.generateMipmap(gl.TEXTURE_2D);
    dirty = false;
  }
  function draw(w,h,dense,night,settle) {
    if (settle >= 0.62) releasePrevious();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,previous || texture);
    gl.activeTexture(gl.TEXTURE0);
    gl.viewport(0,0,w,h);
    if (night || moonlit) gl.clearColor(0.064,0.126,0.237,1);
    else gl.clearColor(0.63,0.78,0.91,1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms.resolution,w,h);
    gl.uniform1f(uniforms.settle,settle);
    gl.uniform1f(uniforms.night,night ? 1 : 0);
    gl.uniform2f(uniforms.moonlight,moonlit,previousMoonlit);
    gl.uniform1f(uniforms.transition,previous ? 1 : 0);
    const grain = Math.max(dense ? 1.84 : 2.64,Math.sqrt(w*h/(dense ? 710000 : 320000)));
    let count = 0;
    for (const pass of [0,1,2]) {
      const step = grain * (pass === 0 ? 1.83 : pass === 1 ? 1 : 2.47);
      const cols = Math.ceil(w/step), rows = Math.ceil(h/step);
      gl.uniform2f(uniforms.grid,cols,rows);
      gl.uniform1f(uniforms.layer,pass);
      gl.uniform1f(uniforms.spacing,step);
      const points = cols*rows*(pass === 2 ? 3 : 1);
      gl.drawArrays(gl.POINTS,0,points);
      count += points;
    }
    if (Number(canvas.dataset.count) !== count) canvas.dataset.count = String(count);
    draws++;
  }
  function active() {
    return !failed && !loading && current?.naturalWidth && app.dataset.active === 'home' && app.dataset.land === 'points' &&
      !paused() &&
      !root.matches('.v38-arcade-open,.atlas-visible,.journal-open') &&
      !app.classList.contains('v37-opening-hold') && root.dataset.planet !== 'off' && !gl?.isContextLost();
  }
  function render(now) {
    frame = 0;
    if (!active()) return stop();
    const ratio = Math.min(2,devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth*ratio), h = Math.round(canvas.clientHeight*ratio);
    if (!w || !h) return stop();
    const dense = root.dataset.planet !== 'standard';
    const night = root.dataset.theme === 'ink' || (root.dataset.theme === 'qinglan' && root.dataset.tone === 'low');
    const next = [w,h,dense,night].join('/');
    const still = reduced() || (window.ShoreOpening?.isPlaying?.() && window.ShoreOpening.time < 4);
    try {
      if (!program) init();
      if (dirty) {
        upload(start != null && !still);
        key = '';
      }
    } catch (error) {
      stop();
      releaseProgram();
      failed = true;
      app.dataset.coastFallback = 'true';
      console.warn('[coast]',error);
      return;
    }
    const settle = start == null || still ? 1 : Math.max(0,Math.min(1,(now-start)/940));
    if (key !== next || start != null) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      draw(w,h,dense,night,settle);
      if (app.dataset.coastFallback) delete app.dataset.coastFallback;
      key = next;
    }
    // On fast displays, request the next paint just before the 60 Hz budget.
    // No timer or frame survives the final still.
    if (settle < 1) timer = setTimeout(() => {
      timer = 0;
      sync();
    },Math.max(0,now+14.5-performance.now()));
    else start = null;
  }
  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = timer = 0;
    if (start != null) key = '';
    start = null;
    releasePrevious();
  }
  function sync() {
    if (!active()) return stop();
    // Mid-transition preferences apply to the next still, not the next timer tick.
    if (reduced() && start != null) stop();
    if (!frame && !timer) frame = requestAnimationFrame(render);
  }
  let minuteTimer = 0;
  function watchTime(){
    clearTimeout(minuteTimer);minuteTimer=0;
    if(paused()||app.dataset.active!=='home')return;
    const now=new Date(),label=now.toTimeString().slice(0,5);
    if(watch.textContent!==label)watch.textContent=label;
    minuteTimer=setTimeout(watchTime,60030-now.getSeconds()*1000-now.getMilliseconds());
  }
  function visibility(){
    watchTime();
    sync();
  }
  const monitor = new MutationObserver(changes=>{
    if(changes.some(m=>['data-active','data-window-hidden','data-game-paused'].includes(m.attributeName)))watchTime();
    sync();
  });
  monitor.observe(root,{attributes:true,attributeFilter:['class','data-window-hidden','data-game-paused','data-planet','data-motion','data-theme','data-tone']});
  monitor.observe(app,{attributes:true,attributeFilter:['class','data-active','data-land']});
  const size = new ResizeObserver(sync);
  size.observe(canvas);
  document.addEventListener('visibilitychange',visibility,{signal});
  motion.addEventListener('change',sync,{signal});
  window.addEventListener('resize',sync,{signal});
  window.addEventListener('blur',()=>{blurred=true;visibility()},{signal});
  window.addEventListener('focus',()=>{blurred=false;visibility()},{signal});
  window.addEventListener('pageshow',()=>{
    suspended=false;blurred=!document.hasFocus();visibility();
  },{signal});
  window.addEventListener('pagehide',event=>{
    suspended=true;visibility();
    if(event.persisted)return;
    events.abort();monitor.disconnect();size.disconnect();
    forgetLoad();
    releaseProgram();
    current=null;
  },{signal});
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    // Lost handles are already invalid. Keep the decoded image for a single
    // lazy upload when the restored canvas is visible again.
    texture=previous=program=null;
    key='';
    stop();
    app.dataset.coastFallback='true';
  },{signal});
  canvas.addEventListener('webglcontextrestored',()=>{
    failed=false;
    dirty=!!current;
    sync();
  },{signal});
  function forgetLoad(){
    if(loading)loading.onload=loading.onerror=null;
    loading=null;
  }
  function clearScene(){
    current=null;
    dirty=false;
    stop();
    releaseTextures();
    app.dataset.coastFallback='true';
  }
  app.dataset.coastFallback='true';
  watchTime();
  return {
    scene(file) {
      forgetLoad();
      if (!file) return clearScene();
      const image = new Image();
      loading = image;
      sync();
      image.onload = () => {
        if (loading !== image) return;
        forgetLoad();
        current = image;
        dirty = true;
        start = reduced() ? null : performance.now();
        sync();
      };
      image.onerror = () => {
        if (loading !== image) return;
        forgetLoad();
        clearScene();
      };
      image.src = file;
    },
    getStats: () => ({ draws, settling: start != null, samples: Number(canvas.dataset.count) || 0, failed,
      pending: Boolean(frame || timer) }),
  };
})();
