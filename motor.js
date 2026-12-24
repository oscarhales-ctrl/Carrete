// Motor de revelado (WebGL2). Sigue los pasos del cuarto oscuro de M-Film 0.3.0:
// exposición > halación > tabla de color 33x33x33 en Cineon > grano. GPL-2.0.
const Motor = (() => {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) return { ok: false };

  const VS = `#version 300 es
out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0,1); }`;
  const COMUN = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 uv; out vec4 o;
uniform sampler2D foto, curva; uniform vec3 mul; uniform float thr;
const vec3 Y=vec3(.2126729,.7151522,.0721750);
// una foto terminada (JPEG/HEIC) de vuelta a luz de escena: la curva "photo" de M-Film al revés
vec3 luz(vec2 p){ vec3 v=texture(foto,p).rgb*(1023./1024.)+.5/1024.;
  vec3 s=vec3(texture(curva,vec2(v.r,.5)).r,texture(curva,vec2(v.g,.5)).r,texture(curva,vec2(v.b,.5)).r);
  return min(.11*exp2(s),vec3(1.5))*mul; }
`;
  const BRILLO = COMUN + `void main(){ vec2 p=vec2(uv.x,1.-uv.y); o=vec4(max(dot(luz(p),Y)-thr,0.),0,0,1); }`;
  const BLUR = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D t; uniform vec2 paso; uniform float sg;
void main(){ float a=0.,w=0.; for(int i=-12;i<=12;i++){ float k=exp(-.5*float(i*i)/(sg*sg)); a+=k*texture(t,uv+paso*float(i)).r; w+=k; } o=vec4(a/w,0,0,1); }`;
  const FINAL = COMUN + `
uniform sampler2D tabla, halo, ruido; uniform float hal, grano, mezcla, mono; uniform vec3 tinte; uniform ivec2 off;
vec3 cineon(vec3 x){ const float B=.010797752; return clamp((685.+300.*log2(max(x,0.)*(1.-B)+B)*.30103)/1023.,0.,1.); }
vec3 capa(vec3 c,float b){ return texture(tabla,vec2((b*33.+c.r*32.+.5)/1089.,(c.g*32.+.5)/33.)).rgb; }
vec3 pelicula(vec3 c){ float b=c.b*32., i=min(floor(b),31.); return mix(capa(c,i),capa(c,i+1.),b-i); }
float peso(float l){ float w[9]=float[9](0.,.543,.871,.965,.988,.961,.793,.453,0.); float p=clamp(l,0.,1.)*255./32.; int i=min(int(p),7); return mix(w[i],w[i+1],p-float(i)); }
void main(){
  vec2 p=vec2(uv.x,1.-uv.y); vec3 x=luz(p);
  float g=texture(halo,uv).r; g=max(g-max(dot(x,Y)-thr,0.),0.);
  vec2 q=uv*2.-1.; float vig=1.-.06*dot(q,q);
  vec3 c=pelicula(cineon(x*vig+g*hal*tinte));
  c=mix(texture(foto,p).rgb,c,mezcla);
  if(grano>0.){ ivec2 t=ivec2(gl_FragCoord.xy)+off; vec4 n=(texelFetch(ruido,t&1023,0)*255.-128.)/32.;
    vec3 k=mono>.5?vec3(n.a):n.a*.866+n.rgb*.5; c+=k*grano*peso(dot(c,vec3(.211,.715,.074))); }
  o=vec4(clamp(c,0.,1.),1); }`;

  function programa(fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
      const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); }
    return { p, u };
  }
  const brillo = programa(BRILLO), blur = programa(BLUR), final = programa(FINAL);

  function textura(filtro = gl.LINEAR, borde = gl.CLAMP_TO_EDGE) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtro); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtro);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, borde); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, borde);
    return t;
  }
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const tFoto = textura(), tCurva = textura(), tRuido = textura(gl.NEAREST);
  gl.bindTexture(gl.TEXTURE_2D, tCurva);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 1024, 1, 0, gl.RED, gl.FLOAT, new Float32Array(STOPS));

  // el halo se junta en una copia de 720 px como máximo
  const flotante = gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float');
  const fbo = [0, 1].map(() => ({ t: textura(), f: gl.createFramebuffer(), w: 0, h: 0 }));
  function tamHalo(w, h) {
    for (const b of fbo) if (b.w !== w || b.h !== h) {
      gl.bindTexture(gl.TEXTURE_2D, b.t);
      if (flotante) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, b.t, 0);
      b.w = w; b.h = h;
    }
  }

  // --- grano: una placa de 1024 x 1024 con los grumos de M-Film (GRAIN_TAP, anchos de 0 a 1,5 px)
  const TAP = [
    [256,256,256,256,256,256,254,252,246,242,238,236,232,228,216,206,200,200,192,190,182,174,172,170,166,162,156,150,144,138,134,132,130,130,128,126,126,126,124,122,120,118,116,112,112,108,108,104,102],
    [0,0,0,0,0,0,1,2,5,7,9,10,12,13,19,24,25,25,27,29,32,36,37,37,39,42,44,45,46,47,48,48,50,50,50,49,49,48,48,47,46,45,45,45,45,45,45,46,47],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,3,3,4,4,4,5,5,5,5,5,6,7,9,10,11,12,11,11,12,13,13,14,14,15,16,17,18,19,19,20,20,21,21],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,1,0,0,1,1,0,0,1,1,2,2,2,2,2,2,3,3,3,4,5,6,7,7,8,8,9,9,9,9]];
  const P = 1024; let campo = null, placaK = -1;
  function placa(sigma) {
    const k = Math.max(0, Math.min(48, Math.round(sigma * 32)));
    if (k === placaK) return;
    if (!campo) {
      campo = new Float32Array(P * P * 4); let s = 0x9e3779b9;
      const r = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
      for (let i = 0; i < campo.length; i++) campo[i] = (r() + r() + r() - 1.5) * 2; // casi normal, desviación 1
    }
    const [a, b, c, d] = TAP.map(t => t[k] / 256), norma = 1 / (a * a + 2 * (b * b + c * c + d * d));
    const tmp = new Float32Array(campo.length), sal = new Uint8Array(campo.length), M = P - 1;
    for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
      const f = y * P, at = dx => (f + ((x + dx) & M)) * 4, i = (f + x) * 4;
      const m1 = at(-1), p1 = at(1), m2 = at(-2), p2 = at(2), m3 = at(-3), p3 = at(3);
      for (let q = 0; q < 4; q++) tmp[i + q] = a * campo[i + q] + b * (campo[m1 + q] + campo[p1 + q]) + c * (campo[m2 + q] + campo[p2 + q]) + d * (campo[m3 + q] + campo[p3 + q]);
    }
    const L = P * 4;
    for (let y = 0; y < P; y++) {
      const r0 = y * L, m1 = ((y - 1) & M) * L, p1 = ((y + 1) & M) * L, m2 = ((y - 2) & M) * L, p2 = ((y + 2) & M) * L, m3 = ((y - 3) & M) * L, p3 = ((y + 3) & M) * L;
      for (let x = 0; x < L; x++) {
        const v = norma * (a * tmp[r0 + x] + b * (tmp[m1 + x] + tmp[p1 + x]) + c * (tmp[m2 + x] + tmp[p2 + x]) + d * (tmp[m3 + x] + tmp[p3 + x]));
        sal[r0 + x] = Math.max(0, Math.min(255, Math.round(v * 32 + 128)));
      }
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tRuido);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, P, P, 0, gl.RGBA, gl.UNSIGNED_BYTE, sal);
    placaK = k;
  }

  // --- tablas de color, una textura por película
  const tablas = new Map();
  function tabla(film) {
    if (!tablas.has(film.k)) tablas.set(film.k, (async () => {
      const r = await fetch('luts/' + film.k + '.png');
      if (!r.ok) throw new Error('No se pudo cargar la película ' + film.n);
      const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const t = textura(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
      bmp.close(); return t;
    })().catch(e => { tablas.delete(film.k); throw e; }));
    return tablas.get(film.k);
  }

  // --- el escáner de M-Film: lleva el promedio de la foto a 0,11. Las diapositivas no pasan por él.
  // (M-Film sube hasta 3,5 pasos; aquí hasta 1, porque el iPhone ya expuso la foto.)
  const mini = document.createElement('canvas'); mini.width = 96; mini.height = 64;
  const mc = mini.getContext('2d', { willReadFrequently: true });
  function medir(fuente) {
    mc.drawImage(fuente, 0, 0, 96, 64);
    const d = mc.getImageData(0, 0, 96, 64).data; let s = 0;
    const lin = v => Math.min(.11 * 2 ** STOPS[Math.round(v * 1023 / 255)], 1);
    for (let i = 0; i < d.length; i += 4) s += Math.log(.2127 * lin(d[i]) + .7152 * lin(d[i + 1]) + .0722 * lin(d[i + 2]) + 1e-4);
    return Math.log2(.11 / Math.exp(s / (d.length / 4)));
  }

  function usar(u, t) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); }
  const NEUTRO = { ev: 0, cal: 0, tin: 0, grano: 1, halo: 0, mezcla: 1 };

  // Revela `fuente` (canvas, video o imagen) a w x h. `t` es la tabla ya cargada.
  function revelarCon(t, fuente, w, h, film, aj = {}, clave = 0, semilla = 1, sinGrano = false) {
    aj = { ...NEUTRO, ...aj };
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.disable(gl.BLEND);
    usar(0, tFoto); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, fuente);
    const auto = film.sl ? 0 : Math.max(-2, Math.min(1, clave)), k = 2 ** (auto + film.ev + aj.ev);
    const mul = [k * 2 ** (aj.cal * .35), k * 2 ** (-aj.tin * .25), k * 2 ** (-aj.cal * .35)];
    const umbral = film.ht - aj.halo * .55; // el halo extra empieza en luces más bajas
    const lado = Math.max(w, h), e = Math.min(1, 720 / lado), gw = Math.max(1, Math.round(w * e)), gh = Math.max(1, Math.round(h * e));
    tamHalo(gw, gh); gl.viewport(0, 0, gw, gh);
    gl.useProgram(brillo.p); usar(1, tCurva);
    gl.uniform1i(brillo.u.foto, 0); gl.uniform1i(brillo.u.curva, 1); gl.uniform3fv(brillo.u.mul, mul); gl.uniform1f(brillo.u.thr, umbral);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[0].f); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(blur.p); gl.uniform1i(blur.u.t, 2); gl.uniform1f(blur.u.sg, Math.max(.4, .006 * Math.max(gw, gh) * (1 + aj.halo)));
    usar(2, fbo[0].t); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[1].f); gl.uniform2f(blur.u.paso, 1 / gw, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    usar(2, fbo[1].t); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[0].f); gl.uniform2f(blur.u.paso, 0, 1 / gh); gl.drawArrays(gl.TRIANGLES, 0, 3);

    let g = 0;
    if (!sinGrano && aj.grano > 0 && aj.mezcla > 0) { placa(film.gs * lado / 3648); g = film.gr * aj.grano * Math.min(1, lado / 2736); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.useProgram(final.p); const u = final.u;
    usar(0, tFoto); usar(1, tCurva); usar(2, fbo[0].t); usar(3, t); usar(4, tRuido);
    gl.uniform1i(u.foto, 0); gl.uniform1i(u.curva, 1); gl.uniform1i(u.halo, 2); gl.uniform1i(u.tabla, 3); gl.uniform1i(u.ruido, 4);
    gl.uniform3fv(u.mul, mul); gl.uniform1f(u.thr, umbral);
    gl.uniform1f(u.hal, film.h + aj.halo * .45); gl.uniform3fv(u.tinte, film.hc);
    gl.uniform1f(u.grano, g); gl.uniform1f(u.mono, film.m); gl.uniform1f(u.mezcla, aj.mezcla);
    gl.uniform2i(u.off, (semilla * 7919) & 1023, (semilla * 104729) & 1023);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return canvas;
  }
  async function revelar(fuente, w, h, film, aj, clave, semilla) { return revelarCon(await tabla(film), fuente, w, h, film, aj, clave, semilla); }

  return { ok: true, canvas, tabla, medir, revelar, revelarCon, NEUTRO, maxLado: Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), perdido: () => gl.isContextLost() };
})();
