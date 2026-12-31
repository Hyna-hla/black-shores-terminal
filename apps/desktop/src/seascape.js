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
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, powerPreference: 'low-power',
  });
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
    float water = smoothstep(0.48,0.75,uv.y);
    float mist = 1.0-smoothstep(0.0,0.24,abs(uv.y-0.565));
    float bright = smoothstep(0.49-0.19*evening,0.96-0.15*evening,lum);
    vec3 pearl = mix(vec3(1.0,0.973,0.868),vec3(0.757,0.897,1.0),evening);
    // Do not extinguish the lamps of an already moonlit painting with a second night filter.
    vec3 pigment = mix(vec3(lum),source,1.038);
    vec3 twilight = pigment*vec3(0.44,0.565,0.76)+vec3(0.016,0.042,0.081);
    pigment = mix(pigment,twilight,night*(1.0-moonlit)*(1.0-0.26*bright));
    pigment *= 1.0-0.12*night*moonlit*(1.0-bright);
    vec3 air = mix(vec3(0.796,0.901,0.972),vec3(0.139,0.251,0.439),evening);
    vGlint = 0.0;
    if (layer < 0.5) {
      // Overlapping colour blooms carry the wash. Leave the foreground saturated.
      vCol = mix(pigment,air,0.058+0.116*mist+0.10*(1.0-tide));
      vCol += vec3(0.009,0.023,0.031)*water*(1.0-bright);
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
        vCol = mix(pigment,glaze,0.047+0.25*edge+0.064*water);
        vAlpha = (0.33+0.46*edge+0.083*water)*(0.51+0.55*seed.z);
        gl_PointSize = max(1.15,spacing*(0.66+0.73*seed.z+edge*0.31));
        vBlur = 0.12+0.48*(1.0-edge);
      } else {
        // Follow the light side of each crest. Only the centre bead can diffract.
        float strand = float(gl_VertexID % 3)-1.0;
        uv += (tangent*strand*0.286+normal*(lit-0.5)*0.235)*spacing/resolution;
        vec3 marine = mix(vec3(0.056,0.206,0.331),vec3(0.029,0.072,0.159),evening);
        vCol = mix(pigment,mix(marine,pearl,lit),0.38+0.14*bright);
        vGlint = step(0.956-0.039*water,seed.z)*step(0.57,lit)*step(0.22,bright)*(1.0-abs(strand));
        vCol = mix(vCol,pearl,vGlint*0.82);
        vAlpha = edge*(0.44+0.37*seed.x)*(1.0-0.26*abs(strand))*(1.0-0.19*mist);
        gl_PointSize = max(1.0,(0.258+seed.x*0.173+vGlint*0.59)*spacing);
        vBlur = 0.09;
      }
      float drift = (1.0-tide)*(1.0-tide);
      uv += ((seed.xy-0.5)*vec2(0.046,0.074)+tangent*0.009)*drift;
      vAlpha *= tide*(1.0+vGlint*0.47*(1.0-abs(2.0*tide-1.0)));
    }
    gl_Position = vec4(uv*vec2(2.0,-2.0)+vec2(-1.0,1.0),0.0,1.0);
  }`;

  const uniforms = {};
  let program, texture, previous, current, loading, dirty = false;
  let moonlit = 0, previousMoonlit = 0;
  let key = '', frame = 0, timer = 0, start = null, draws = 0, failed = false;
  function init() {
    if (!gl) return;
    program = gl.createProgram();
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,window.ShorePointFragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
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
      !document.hidden && !root.matches('[data-game-paused],[data-window-hidden]') &&
      !root.matches('.v38-arcade-open,.atlas-visible,.journal-open') &&
      !app.classList.contains('v37-opening-hold') && root.dataset.planet !== 'off' && !gl?.isContextLost();
  }
  function render(now) {
    frame = 0;
    if (!active()) return;
    const ratio = Math.min(2,devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth*ratio), h = Math.round(canvas.clientHeight*ratio);
    if (!w || !h) return;
    const dense = root.dataset.planet !== 'standard';
    const night = root.dataset.theme === 'ink' || (root.dataset.theme === 'qinglan' && root.dataset.tone === 'low');
    const next = [w,h,dense,night].join('/');
    const still = reduced() || (window.ShoreOpening?.isPlaying?.() && window.ShoreOpening.time < 4);
    if (dirty) {
      upload(start != null && !still);
      key = '';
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
  function sync() {
    if (!active()) {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      frame = timer = 0;
      if (start != null) key = '';
      start = null;
      releasePrevious();
    } else if (!frame && !timer) frame = requestAnimationFrame(render);
  }
  function setup() {
    try {
      if (!gl) throw Error('WebGL2 unavailable');
      init();
      failed = false;
      texture = previous = null;
      dirty = !!current;
      app.dataset.coastFallback = 'true';
      key = '';
      sync();
    } catch (error) {
      console.warn('[coast]',error);
      failed = true;
      app.dataset.coastFallback = 'true';
    }
  }
  let minuteTimer;
  function watchTime(){
    clearTimeout(minuteTimer);
    if(document.hidden||root.hasAttribute('data-window-hidden')||app.dataset.active!=='home')return;
    const now=new Date(),label=now.toTimeString().slice(0,5);
    if(watch.textContent!==label)watch.textContent=label;
    minuteTimer=setTimeout(watchTime,60030-now.getSeconds()*1000-now.getMilliseconds());
  }
  watchTime();
  const watchVisibility=new MutationObserver(watchTime);
  watchVisibility.observe(app,{attributes:true,attributeFilter:['data-active']});
  watchVisibility.observe(root,{attributes:true,attributeFilter:['data-window-hidden']});
  document.addEventListener('visibilitychange',watchTime);
  const monitor = new MutationObserver(sync);
  monitor.observe(root,{attributes:true,attributeFilter:['class','data-window-hidden','data-game-paused','data-planet','data-motion','data-theme','data-tone']});
  monitor.observe(app,{attributes:true,attributeFilter:['class','data-active','data-land']});
  document.addEventListener('visibilitychange',sync);
  motion.addEventListener('change',sync);
  window.addEventListener('resize',sync);
  new ResizeObserver(sync).observe(canvas);
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();app.dataset.coastFallback='true';sync();});
  canvas.addEventListener('webglcontextrestored',setup);
  setup();
  return {
    scene(file) {
      loading = null;
      if (!file) {
        current = null;
        key = '';
        sync();
        if (texture) gl.deleteTexture(texture);
        texture = null;
        app.dataset.coastFallback = 'true';
        return;
      }
      const image = new Image();
      loading = image;
      sync();
      image.onload = () => {
        if (loading !== image) return;
        loading = null;
        current = image;
        dirty = true;
        start = reduced() ? null : performance.now();
        sync();
      };
      image.onerror = () => {
        if (loading !== image) return;
        loading = null;
        current = null;
        app.dataset.coastFallback = 'true';
        sync();
      };
      image.src = file;
    },
    getStats: () => ({ draws, settling: start != null, samples: Number(canvas.dataset.count) || 0, failed,
      pending: Boolean(frame || timer) }),
  };
})();
