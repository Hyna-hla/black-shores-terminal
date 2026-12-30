'use strict';
// The only moving field after a scene settles is ShorePlanet. Build the entire
// view from point sprites once, with the same optical profile as its filaments.
window.SeaParticles = (() => {
  const canvas = document.getElementById('shorePoints');
  const root = document.documentElement;
  const app = document.querySelector('.app');
  const watch = document.getElementById('localWatch');
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, powerPreference: 'low-power',
  });
  const vertex = `#version 300 es
  precision highp float;
  precision highp int;
  uniform sampler2D painting;
  uniform vec2 grid, resolution;
  uniform float spacing, layer, settle, night;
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
    float i = float(gl_VertexID);
    vec2 cell = vec2(mod(i,grid.x),floor(i/grid.x));
    vec3 seed = grain(uvec3(cell, min(layer,2.0) + 1.0));
    vec2 uv = (cell + 0.5 + (seed.xy - 0.5) * (layer < 0.5 ? 0.60 : 1.18)) / grid;
    vec2 texel = 1.0 / vec2(textureSize(painting,0));
    vec3 source = textureLod(painting,uv,layer < 0.5 ? 1.05 : 0.0).rgb;
    float lum = luma(source);
    vec3 mist = mix(vec3(0.87,0.92,0.975),vec3(0.075,0.145,0.245),night);
    vec3 ink = mix(vec3(lum),source,0.97);
    vGlint = 0.0;
    if (layer < 0.5) {
      // Translucent defocused particles carry the broad colour washes. No photo quad.
      vCol = mix(ink,mist,0.205);
      vAlpha = 0.94;
      gl_PointSize = spacing * 3.52;
      vBlur = 0.94;
    } else {
      // Define the coastal linework with small clusters aligned to the local tangent.
      vec2 d = texel * 1.7;
      vec2 gradient = vec2(
        sampleLight(uv+vec2(d.x,0.0)) - sampleLight(uv-vec2(d.x,0.0)),
        sampleLight(uv+vec2(0.0,d.y)) - sampleLight(uv-vec2(0.0,d.y)));
      float mag = length(gradient);
      float edge = smoothstep(0.016,0.235,mag);
      vec2 tangent = vec2(-gradient.y,gradient.x) / max(0.001,mag);
      if (layer < 1.5) {
        float bright = smoothstep(0.68,0.95,lum);
        vec3 silver = mix(vec3(0.06,0.21,0.43),vec3(1.0,0.97,0.84),seed.z);
        vCol = mix(source,silver,0.26 + bright * 0.06);
        vAlpha = (0.48 + 0.34*edge + 0.10*bright) * (0.52 + 0.63*seed.z);
        gl_PointSize = max(1.15,spacing * (0.60 + 0.79*seed.z + edge*0.42));
        vBlur = 0.14 + 0.42 * (1.0-edge);
      } else {
        // Each ridge yields a short strand. Fine ivory and ink particles separate
        // the two sides of the same edge, so the horizon stays legible at 150%.
        float strand = layer - 3.0;
        uv += tangent * (strand * 1.55) / resolution;
        vec3 light = mix(source,vec3(1.0,0.97,0.83),0.58);
        vec3 dark = mix(source,vec3(0.06,0.22,0.37),0.67);
        vCol = seed.z > 0.47 ? light : dark;
        vGlint = step(0.93,seed.z);
        vAlpha = edge * (0.50 + seed.x * 0.36);
        gl_PointSize = (0.31 + seed.x*0.22 + vGlint * 0.73) * spacing;
        vBlur = 0.08;
      }
      // Only a scene selection may gather particles. No cursor or elapsed-time
      // inputs are bound to this program after the one-shot reveal.
      float reveal = smoothstep(0.0,0.72,settle-uv.x*0.26);
      uv += (seed.xy-0.5) * (1.0-reveal) * vec2(0.085,0.115);
      vAlpha *= reveal;
    }
    vCol = mix(vCol, vCol * vec3(0.48,0.56,0.69), night);
    gl_Position = vec4(uv*vec2(2.0,-2.0)+vec2(-1.0,1.0),0.0,1.0);
  }`;

  const uniforms = {};
  let program, texture, current, key = '', frame = 0, start = null, draws = 0, failed = false;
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
    for (const name of ['grid','resolution','spacing','layer','settle','night']) {
      uniforms[name] = gl.getUniformLocation(program,name);
    }
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,side,gl.CLAMP_TO_EDGE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  }
  function upload() {
    if (!gl || failed || !current?.naturalWidth) return;
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,current);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  function draw(w,h,dense,night,settle) {
    gl.viewport(0,0,w,h);
    gl.clearColor(0.63,0.78,0.91,1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms.resolution,w,h);
    gl.uniform1f(uniforms.settle,settle);
    gl.uniform1f(uniforms.night,night ? 1 : 0);
    const grain = Math.max(dense ? 1.95 : 2.85,Math.sqrt(w*h/(dense ? 710000 : 320000)));
    let count = 0;
    for (const pass of [0,1,2,3,4]) {
      const step = grain * (pass === 0 ? 1.96 : pass === 1 ? 1 : 2.44);
      const cols = Math.ceil(w/step), rows = Math.ceil(h/step);
      gl.uniform2f(uniforms.grid,cols,rows);
      gl.uniform1f(uniforms.layer,pass);
      gl.uniform1f(uniforms.spacing,step);
      gl.drawArrays(gl.POINTS,0,cols*rows);
      count += cols*rows;
    }
    canvas.dataset.count = String(count);
    draws++;
  }
  function active() {
    return !failed && current?.naturalWidth && app.dataset.active === 'home' &&
      !document.hidden && !root.matches('[data-game-paused],[data-window-hidden]') &&
      !root.matches('.v38-arcade-open,.atlas-visible,.journal-open') &&
      !app.classList.contains('v37-opening-hold') && root.dataset.planet !== 'off' && !gl?.isContextLost();
  }
  let previousDraw=-Infinity;
  function render(now) {
    frame = 0;
    if (!active()) return;
    if(start!=null&&now-previousDraw<15.8){frame=requestAnimationFrame(render);return}
    const ratio = Math.min(2,devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth*ratio), h = Math.round(canvas.clientHeight*ratio);
    if (!w || !h) return;
    const dense = root.dataset.planet !== 'standard';
    const night = root.dataset.theme === 'ink' || (root.dataset.theme === 'qinglan' && root.dataset.tone === 'low');
    const next = [w,h,dense,night].join('/');
    const reduced = window.ShoreKinetics?.isReduced?.() || matchMedia('(prefers-reduced-motion:reduce)').matches;
    const settle = start == null || reduced || window.ShoreOpening?.isPlaying?.() && window.ShoreOpening.time < 4 ? 1 : Math.min(1,(now-start)/880);
    if (key !== next || start != null) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      draw(w,h,dense,night,settle);
      previousDraw=now;
      key = next;
    }
    if (settle < 1) frame = requestAnimationFrame(render);
    else start = null;
  }
  function sync() {
    if (!active()) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else if (!frame) frame = requestAnimationFrame(render);
  }
  function setup() {
    try {
      if (!gl) throw Error('WebGL2 unavailable');
      init();
      failed = false;
      delete app.dataset.coastFallback;
      upload();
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
  monitor.observe(app,{attributes:true,attributeFilter:['class','data-active']});
  document.addEventListener('visibilitychange',sync);
  new ResizeObserver(sync).observe(canvas);
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();app.dataset.coastFallback='true';sync();});
  canvas.addEventListener('webglcontextrestored',setup);
  setup();
  return {
    scene(file) {
      current = null;
      key = '';
      start = null;
      sync();
      if (!file) return;
      const image = new Image();
      current = image;
      image.onload = () => {
        if (current !== image || failed) return;
        delete app.dataset.coastFallback;
        upload();
        start = performance.now();
        sync();
      };
      image.onerror = () => { if (current === image) app.dataset.coastFallback = 'true'; };
      image.src = file;
    },
    getStats: () => ({ draws, settling: start != null, samples: Number(canvas.dataset.count) || 0, failed }),
  };
})();
