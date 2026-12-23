// Draws the cartoon city of the Map tab with WebGL. No library: the shaders and the camera
// are written out here. city-mesh.js makes the triangles and city-tour.js says where the
// camera and the pickup are; this file only paints one picture at a time.

/**
 * The camera: where it stands, and where a place on the map falls on the screen.
 */
export class Camera {
  /** How wide the camera sees, top to bottom, in radians. */
  static FOV = 35 * Math.PI / 180;

  constructor() {
    /** The matrix that turns a place on the map into a place on the screen. */
    this.vp = new Float32Array(16);
    /** Where the camera stands. */
    this.eye = [0, 0, 1000];
    this.w = 1;
    this.h = 1;
    this.dist = 1000;
  }

  /**
   * Place the camera.
   *
   * :param o: {x, y, z} the spot it looks at, dist how far away it stands, pitch how steeply it
   *     looks down in radians, turn which way it looks (0 is uptown), {ox, oy} where on the
   *     screen that spot is drawn (0 is the middle, 1 the right or top edge), and {w, h} the
   *     size of the picture in CSS pixels.
   */
  set(o) {
    const cp = Math.cos(o.pitch), sp = Math.sin(o.pitch), st = Math.sin(o.turn), ct = Math.cos(o.turn);
    const eye = [o.x - st * cp * o.dist, o.y - ct * cp * o.dist, o.z + sp * o.dist];
    const m = Camera.mul(Camera.perspective(Camera.FOV, o.w / o.h, Math.max(4, o.dist * 0.06), o.dist * 8 + 14000), Camera.lookAt(eye, [o.x, o.y, o.z]));
    for (let c = 0; c < 4; c++) {
      m[c * 4] += o.ox * m[c * 4 + 3];
      m[c * 4 + 1] += o.oy * m[c * 4 + 3];
    }
    this.vp.set(m);
    this.eye = eye;
    this.w = o.w;
    this.h = o.h;
    this.dist = o.dist;
  }

  /**
   * :return: [x, y, w]: where a place on the map falls in the picture, in CSS pixels from its
   *     top left corner. w is below zero when the place is behind the camera.
   */
  project(x, y, z) {
    const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    const cx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, cy = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
    return [(cx * 0.5 + 0.5) * this.w, (0.5 - cy * 0.5) * this.h, w];
  }

  /** :return: How many metres one CSS pixel covers at a place on the map. */
  metresPerPixel(x, y, z) {
    return 2 * Math.hypot(x - this.eye[0], y - this.eye[1], z - this.eye[2]) * Math.tan(Camera.FOV / 2) / this.h;
  }

  /**
   * :param box: [x0, y0, x1, y1, top] of a piece of the city.
   * :param pad: Metres to add around it.
   * :return: False only when the whole box is outside the picture.
   */
  sees(box, pad = 0) {
    const m = this.vp, out = [0, 0, 0, 0, 0];
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? box[2] + pad : box[0] - pad, y = i & 2 ? box[3] + pad : box[1] - pad, z = i & 4 ? box[4] + 2 : -4;
      const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
      out[0] += cx < -cw ? 1 : 0;
      out[1] += cx > cw ? 1 : 0;
      out[2] += cy < -cw ? 1 : 0;
      out[3] += cy > cw ? 1 : 0;
      out[4] += cw < 0 ? 1 : 0;
    }
    return !out.includes(8);
  }

  /**
   * :param box: [x0, y0, x1, y1, top] of a piece of the city.
   * :param reach: A distance in metres.
   * :return: True if the piece comes that near to the camera.
   */
  within(box, reach) {
    const e = this.eye, dx = Math.max(box[0] - e[0], 0, e[0] - box[2]), dy = Math.max(box[1] - e[1], 0, e[1] - box[3]);
    return Math.hypot(dx, dy, e[2]) < reach;
  }

  /** :return: The matrix of a camera lens, as 16 numbers. */
  static perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }

  /** :return: The matrix of a camera at eye that looks at a spot, with the sky up. */
  static lookAt(eye, at) {
    let zx = eye[0] - at[0], zy = eye[1] - at[1], zz = eye[2] - at[2];
    const zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl;
    zy /= zl;
    zz /= zl;
    let xx = -zy, xy = zx;
    const xl = Math.hypot(xx, xy) || 1;
    xx /= xl;
    xy /= xl;
    const yx = -zz * xy, yy = zz * xx, yz = zx * xy - zy * xx;
    return [
      xx, yx, zx, 0, xy, yy, zy, 0, 0, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1]), -(yx * eye[0] + yy * eye[1] + yz * eye[2]), -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1,
    ];
  }

  /** :return: The matrix a times b. */
  static mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  }

  /**
   * :return: The matrix that puts a model on the map: at a place, turned to face a way,
   *     tipped up a slope, and scaled.
   */
  static pose(x, y, z, heading, slope, scale) {
    const c = Math.cos(heading), s = Math.sin(heading), a = -Math.atan(slope), ca = Math.cos(a), sa = Math.sin(a);
    return new Float32Array([
      c * ca * scale, s * ca * scale, -sa * scale, 0, -s * scale, c * scale, 0, 0, c * sa * scale, s * sa * scale, ca * scale, 0, x, y, z, 1,
    ]);
  }
}

/**
 * The painter. It keeps the city's triangles on the graphics card and draws a picture when asked.
 */
export class CityGL {
  static PRECISION = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";

  // The city. A building between the camera and the pickup is cut down in the vertex shader,
  // so the pickup is never hidden. The same triangles, laid flat along the sun, are the shadows.
  // Each face also gets a number of its own. The last pass draws an ink line wherever two
  // numbers meet, which is what makes the city look drawn by hand.
  static CITY_VS = `
attribute vec3 a_pos;
attribute vec4 a_color;
attribute vec2 a_uv;
attribute vec2 a_mid;
uniform mat4 u_vp;
uniform vec3 u_eye;
uniform vec4 u_truck;
uniform vec4 u_sight;
uniform mediump vec3 u_shade;
varying vec3 v_color;
varying float v_mat;
varying vec2 v_uv;
varying float v_high;
varying vec3 v_rel;
varying float v_id;
void main() {
  vec3 p = a_pos;
  vec2 d = a_mid - u_truck.xy;
  float along = dot(d, u_sight.xy);
  float beside = abs(d.x * u_sight.y - d.y * u_sight.x);
  float cap = 100000.0;
  if (along > 0.0) {
    float open = 1.0 - smoothstep(u_sight.w, u_sight.w * 1.9, beside);
    // what is cut keeps its shop floor, so the street still has two sides
    cap = u_truck.z + max(4.6, (along - 26.0) * u_sight.z) + (1.0 - open) * 600.0;
  }
  float close = 1.0 - smoothstep(u_truck.w, u_truck.w * 1.6, length(d));
  cap = min(cap, u_truck.z + 1.5 + (1.0 - close) * 600.0);
  // a small thing of one piece, such as a water tank on a roof, leaves with what is cut
  if (a_uv.y < -1.5 && p.z > cap + 0.4) {
    p.xy = a_mid;
  }
  p.z = min(p.z, cap);
  if (u_shade.z > 0.5) {
    p.xy += u_shade.xy * p.z;
    p.z = 0.05;
  }
  // a_uv.y says what the face is: -1 a flat top, -2 a thing of one piece, otherwise a wall.
  // Each kind has its own range of numbers, so a roof always differs from the walls under it.
  float h1 = fract(dot(a_mid, vec2(0.0731, 0.1183)));
  float h2 = fract(h1 * 7.31 + dot(a_color.rgb, vec3(3.1, 5.3, 7.7)));
  v_id = a_uv.y < -1.5 ? 0.3 + 0.36 * h1 : (a_uv.y < -0.5 ? 0.74 + 0.26 * h2 : 0.08 + 0.52 * h2);
  v_color = a_color.rgb;
  v_mat = a_color.a * 255.0;
  v_uv = a_uv;
  v_high = p.z;
  v_rel = p - u_eye;
  gl_Position = u_vp * vec4(p, 1.0);
}`;

  static CITY_FS = CityGL.PRECISION + `
varying vec3 v_color;
varying float v_mat;
varying vec2 v_uv;
varying float v_high;
varying vec3 v_rel;
varying float v_id;
uniform vec3 u_haze;
uniform vec2 u_fog;
uniform vec2 u_fine;
uniform float u_time;
uniform float u_layer;
uniform mediump vec3 u_shade;
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
void main() {
  float v_far = length(v_rel) * 0.01;
  float fog = smoothstep(u_fog.x, u_fog.y, v_far) * 0.92;
  if (u_shade.z > 0.5) {
    // a shadow: what lies under it turns darker and violet
    gl_FragColor = vec4(mix(vec3(0.74, 0.71, 0.96), vec3(1.0), fog), 1.0);
    return;
  }
  // 16 is added to the material of a wall that the sun does not reach
  float dim = step(15.5, v_mat);
  float mat = v_mat - dim * 16.0;
  vec3 cool = mix(vec3(1.0), vec3(0.74, 0.72, 0.93), dim);
  vec3 col = v_color;
  float seen = 1.0;
  float fine = 1.0 - smoothstep(u_fine.x, u_fine.y, v_far);
  if (mat > 0.5 && mat < 1.5) {
    // a house: rows of big windows, a light band under the roof, a shop with an awning below
    float top = v_uv.y * 0.25;
    float along = v_uv.x * 0.25;
    vec2 cell = vec2(along / 6.0, (v_high - 4.6) / 5.0);
    vec2 f = fract(cell);
    float body = step(4.6, v_high) * step(v_high, top - 1.6) * fine;
    float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.2, f.y) * step(f.y, 0.76);
    vec3 pane = mix(vec3(0.58, 0.78, 0.93), vec3(0.9, 0.97, 1.0), smoothstep(0.2, 0.76, f.y));
    pane = mix(pane, vec3(1.0, 0.9, 0.6), step(0.9, hash(floor(cell) + v_id * 91.0))) * cool;
    vec3 wall = mix(col, pane, win * body);
    wall = mix(wall, min(col * 1.1 + 0.04, vec3(1.0)), step(top - 1.3, v_high) * fine);
    if (v_high < 4.6) {
      float bay = fract(along / 6.0);
      float pick = hash(vec2(floor(along / 12.0), v_id * 57.0));
      vec3 awning = pick < 0.28 ? vec3(0.86, 0.26, 0.22) : (pick < 0.52 ? vec3(0.2, 0.62, 0.6) : (pick < 0.74 ? vec3(0.98, 0.78, 0.3) : vec3(0.97, 0.94, 0.86)));
      vec3 front = mix(col * 0.8, vec3(0.34, 0.44, 0.56) * cool, step(0.12, bay) * step(bay, 0.88) * step(0.5, v_high) * step(v_high, 2.8));
      front = mix(front, awning * cool, step(2.8, v_high) * step(v_high, 4.3));
      wall = mix(col * 0.82, front, fine);
    }
    col = wall * mix(vec3(0.87, 0.85, 0.95), vec3(1.0), smoothstep(0.0, 8.0, v_high));
  } else if (mat > 3.5 && mat < 4.5) {
    // a glass tower: tall panes between thin bars, some of them a little lighter
    float top = v_uv.y * 0.25;
    vec2 cell = vec2(v_uv.x * 0.25 / 4.4, (v_high - 4.6) / 5.0);
    vec2 f = fract(cell);
    float win = step(0.07, f.x) * step(f.x, 0.93) * step(0.1, f.y) * step(f.y, 0.9) * step(4.6, v_high) * step(v_high, top - 1.0);
    vec3 pane = col * 1.06 + vec3(0.02, 0.04, 0.06) + 0.05 * step(0.78, hash(floor(cell) + v_id * 91.0));
    col = mix(col, mix(col * 0.8, min(pane, vec3(1.0)), win), fine);
    col *= mix(vec3(0.87, 0.85, 0.95), vec3(1.0), smoothstep(0.0, 8.0, v_high));
  } else if (mat > 1.5 && mat < 2.5) {
    // water: short light streaks that drift
    vec2 q = v_uv * 4.0;
    vec2 c = vec2(q.x / 96.0, q.y / 44.0 + u_time * 0.03);
    vec2 f = fract(c);
    float r = hash(floor(c));
    float streak = step(0.55, r) * step(abs(f.x - 0.5), 0.14 + 0.12 * r) * step(abs(f.y - 0.5), 0.045);
    col += streak * 0.11 * (1.0 - smoothstep(u_fine.y * 1.6, u_fine.y * 3.2, v_far));
  } else if (mat > 2.5 && mat < 3.5) {
    // the painted middle line of a road: only its dashes are drawn, over the road
    seen = step(fract(v_uv.x * 0.25 / 12.0), 0.5) * fine;
  } else if (mat > 4.5 && mat < 5.5) {
    // grass: soft patches
    col *= 1.0 + (hash(floor(v_uv / 11.0)) - 0.5) * 0.08 * fine;
  } else if (mat > 5.5 && mat < 6.5) {
    // a town outside Manhattan: a faint net of side streets
    vec2 c = vec2(290.0, 174.0);
    vec2 cc = v_uv * 2.0 / c;
    vec2 f = abs(fract(cc) - 0.5) * c;
    float line = 1.0 - smoothstep(5.0, 9.0, min(c.x * 0.5 - f.x, c.y * 0.5 - f.y));
    float net = 1.0 - smoothstep(u_fine.y * 2.0, u_fine.y * 5.0, v_far);
    col = mix(col * (0.975 + 0.05 * hash(floor(cc))), vec3(0.6, 0.58, 0.66), line * 0.5 * net);
  } else if (mat > 6.5) {
    // a crossing for people: broad white bars over the road
    seen = step(0.5, fract(v_uv.x * 0.25 / 3.0)) * fine;
  }
  col = mix(col, u_haze, fog);
  // the ground is laid on with its own strength; what stands up carries its face's number,
  // weaker with distance, so far buildings get no ink
  float ink = v_id * (1.0 - fog) * (1.0 - smoothstep(u_fine.x * 1.5, u_fine.y * 2.2, v_far));
  gl_FragColor = vec4(col, u_layer < 0.5 ? seen : ink);
}`;

  // The pickup and the ferry: small models that move, lit by the same sun in the same two tones.
  static MODEL_VS = `
attribute vec3 a_pos;
attribute vec3 a_normal;
attribute vec3 a_color;
uniform mat4 u_vp;
uniform mat4 u_model;
uniform vec3 u_sun;
uniform mediump vec4 u_shade;
varying vec3 v_color;
varying float v_id;
void main() {
  vec4 w = u_model * vec4(a_pos, 1.0);
  vec3 n = normalize((u_model * vec4(a_normal, 0.0)).xyz);
  float d = dot(n, u_sun);
  vec3 lit = vec3(min(1.14, 0.82 + max(0.0, d - 0.25) * 0.55));
  v_color = a_color * mix(vec3(0.71, 0.67, 0.86), lit, clamp(d / 0.25, 0.0, 1.0));
  v_id = 0.3 + 0.6 * fract(dot(a_color, vec3(1.37, 2.91, 4.73)));
  if (u_shade.z > 0.5) {
    w.xy += u_shade.xy * (w.z - u_shade.w);
    w.z = u_shade.w + 0.3;
  }
  gl_Position = u_vp * w;
}`;

  static MODEL_FS = `
precision mediump float;
varying vec3 v_color;
varying float v_id;
uniform mediump vec4 u_shade;
void main() {
  gl_FragColor = u_shade.z > 0.5 ? vec4(0.74, 0.71, 0.96, 1.0) : vec4(v_color, v_id);
}`;

  // The red line on the road that shows where the pickup goes next.
  static LINE_VS = `
attribute vec3 a_pos;
attribute vec2 a_side;
attribute float a_along;
attribute float a_edge;
uniform mat4 u_vp;
uniform mediump float u_wide;
varying float v_along;
varying float v_edge;
void main() {
  v_along = a_along;
  v_edge = a_edge;
  gl_Position = u_vp * vec4(a_pos.xy + a_side * u_wide, a_pos.z + 0.8, 1.0);
}`;

  static LINE_FS = CityGL.PRECISION + `
varying float v_along;
varying float v_edge;
uniform mediump float u_wide;
uniform float u_done;
uniform float u_time;
uniform float u_way;
void main() {
  // u_way is 1 on the way out and -1 on the way back: the bright part is the road ahead
  float ahead = step(0.0, (v_along - u_done) * u_way);
  float dash = step(0.5, fract((v_along - u_time * 26.0 * u_way) / (u_wide * 7.0)));
  float core = 1.0 - step(0.5, abs(v_edge));
  vec3 col = mix(vec3(0.796, 0.184, 0.149), vec3(0.98, 0.93, 0.86), dash * core);
  gl_FragColor = vec4(col, mix(0.2, 0.94, ahead));
}`;

  // The last pass. It takes the finished picture, draws a dark ink line wherever the numbers
  // of two faces meet, and softens what lies far above and below the pickup, the way a photo
  // of a small model looks.
  static POST_VS = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  static POST_FS = CityGL.PRECISION + `
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_px;
uniform vec2 u_edge;
uniform vec4 u_lens;
void main() {
  vec4 c = texture2D(u_tex, v_uv);
  vec3 col = c.rgb;
  float blur = smoothstep(u_lens.y, u_lens.y + 0.4, abs(v_uv.y - u_lens.x)) * u_lens.z;
  if (blur > 0.3) {
    vec2 r = u_px * blur;
    col = c.rgb * 0.2
      + (texture2D(u_tex, v_uv + vec2(r.x, 0.0) * 0.6).rgb + texture2D(u_tex, v_uv - vec2(r.x, 0.0) * 0.6).rgb
      + texture2D(u_tex, v_uv + vec2(0.0, r.y) * 0.6).rgb + texture2D(u_tex, v_uv - vec2(0.0, r.y) * 0.6).rgb) * 0.12
      + (texture2D(u_tex, v_uv + r * 0.71).rgb + texture2D(u_tex, v_uv - r * 0.71).rgb
      + texture2D(u_tex, v_uv + vec2(r.x, -r.y) * 0.71).rgb + texture2D(u_tex, v_uv + vec2(-r.x, r.y) * 0.71).rgb) * 0.08;
  }
  float a = c.a;
  float jump = max(
    max(abs(a - texture2D(u_tex, v_uv + vec2(u_edge.x, 0.0)).a), abs(a - texture2D(u_tex, v_uv - vec2(u_edge.x, 0.0)).a)),
    max(abs(a - texture2D(u_tex, v_uv + vec2(0.0, u_edge.y)).a), abs(a - texture2D(u_tex, v_uv - vec2(0.0, u_edge.y)).a)));
  float ink = smoothstep(0.02, 0.06, jump) * u_lens.w * (1.0 - smoothstep(0.4, 2.4, blur));
  gl_FragColor = vec4(mix(col, vec3(0.21, 0.16, 0.29), ink * 0.8), 1.0);
}`;

  /**
   * How far a shadow reaches for each metre of height: east, then north. city-mesh.js lights
   * the faces from the same sun.
   */
  static SUN = [0.5, 0.62];

  /**
   * :param canvas: The canvas to draw on.
   * :return: A painter, or null when this browser has no WebGL.
   */
  static create(canvas) {
    const options = {antialias: true, stencil: true, alpha: false, depth: true};
    const gl = canvas.getContext("webgl", options) || canvas.getContext("experimental-webgl", options);
    return gl ? new CityGL(canvas, gl) : null;
  }

  constructor(canvas, gl) {
    this.canvas = canvas;
    this.gl = gl;
    this.mesh = null;
    this.models = new Map();
    this.line = {data: null, count: 0, vbo: null};
    this.lost = false;
    /** The off-screen picture the city is drawn into before the ink pass, when one could be made. */
    this.off = null;
    /** True when this graphics card draws straight to the page, without ink lines and soft edges. */
    this.plain = false;
    /** How many points the off-screen picture may have. It is lowered when pictures take long. */
    this.budget = 5000000;
    /** How many pictures were drawn, and how many of the timed ones in a row took too long. */
    this.pace = {count: 0, slow: 0};
    this.pixel = new Uint8Array(4);
    /** Called after the graphics card came back from a failure and everything is loaded again. */
    this.onrestore = null;
    canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      this.lost = true;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.lost = false;
      this.start();
      if (this.onrestore) {
        this.onrestore();
      }
    });
    this.start();
  }

  /** Compile the shaders and send everything this painter holds to the graphics card. */
  start() {
    const gl = this.gl;
    this.city = this.program(CityGL.CITY_VS, CityGL.CITY_FS, ["a_pos", "a_color", "a_uv", "a_mid"]);
    this.model = this.program(CityGL.MODEL_VS, CityGL.MODEL_FS, ["a_pos", "a_normal", "a_color"]);
    this.liner = this.program(CityGL.LINE_VS, CityGL.LINE_FS, ["a_pos", "a_side", "a_along", "a_edge"]);
    // the ink pass is an extra: without it the city is still drawn, straight to the page
    this.off = null;
    try {
      this.post = this.program(CityGL.POST_VS, CityGL.POST_FS, ["a_pos"]);
      this.quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      this.most = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 2048);
    } catch (error) {
      this.plain = true;
    }
    if (this.mesh) {
      this.load(this.mesh);
    }
    for (const [name, model] of this.models) {
      this.setModel(name, model.data);
    }
    if (this.line.data) {
      this.line.vbo = null;
      this.setLine(this.line.data);
    }
  }

  /**
   * :return: {p, u}: a linked program and the places of its uniforms by name.
   * :raises Error: If a shader does not compile on this graphics card.
   */
  program(vertex, fragment, attributes) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        throw new Error("A shader of the map did not compile: " + gl.getShaderInfoLog(shader));
      }
      gl.attachShader(p, shader);
    }
    attributes.forEach((name, i) => gl.bindAttribLocation(p, i, name));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error("The shaders of the map did not link: " + gl.getProgramInfoLog(p));
    }
    const u = {};
    for (let i = 0; i < (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0); i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return {p, u};
  }

  /**
   * Send the city to the graphics card.
   *
   * :param mesh: {ground, solid, small} from CityMesh.build().
   */
  load(mesh) {
    const gl = this.gl;
    this.mesh = mesh;
    for (const piece of [...mesh.ground, ...mesh.solid, ...mesh.small]) {
      piece.vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, piece.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, piece.data, gl.STATIC_DRAW);
      piece.ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, piece.ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, piece.index, gl.STATIC_DRAW);
    }
  }

  /**
   * Send a model that moves to the graphics card, or replace it.
   *
   * :param name: "truck" or "ferry".
   * :param data: Its numbers from CityMesh, nine for each corner.
   */
  setModel(name, data) {
    const gl = this.gl, vbo = gl.createBuffer(), old = this.models.get(name);
    if (old) {
      gl.deleteBuffer(old.vbo);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.models.set(name, {data, vbo, count: data.length / 9});
  }

  /**
   * Set the red line of the road ahead.
   *
   * :param data: Seven numbers for each corner: place (3), sideways (2), metres along, edge.
   */
  setLine(data) {
    const gl = this.gl;
    this.line.vbo ??= gl.createBuffer();
    this.line.data = data;
    this.line.count = data.length / 7;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.line.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  }

  /**
   * Make the red line for one piece of the pickup's path.
   *
   * :param path: The path from Tour.plan(): x, y, z and cum of each point.
   * :param i0: The first point of the piece.
   * :param i1: Its last point.
   * :return: The numbers for setLine(). Metres along count from the piece's first point.
   */
  static line(path, i0, i1) {
    const out = new Float32Array(Math.max(0, i1 - i0) * 42), from = path.cum[i0];
    let o = 0;
    const put = (i, nx, ny, edge) => {
      out[o++] = path.x[i];
      out[o++] = path.y[i];
      out[o++] = path.z[i];
      out[o++] = nx * edge;
      out[o++] = ny * edge;
      out[o++] = path.cum[i] - from;
      out[o++] = edge;
    };
    for (let i = i0; i < i1; i++) {
      const dx = path.x[i + 1] - path.x[i], dy = path.y[i + 1] - path.y[i], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      put(i, nx, ny, -1);
      put(i + 1, nx, ny, -1);
      put(i + 1, nx, ny, 1);
      put(i, nx, ny, -1);
      put(i + 1, nx, ny, 1);
      put(i, nx, ny, 1);
    }
    return out;
  }

  /**
   * Fit the picture to its place on the page.
   *
   * :param w: Its width in CSS pixels.
   * :param h: Its height in CSS pixels.
   */
  size(w, h) {
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2600000 / Math.max(1, w * h)));
    const cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
  }

  /** Turn on the first n lists of corner data and turn the others off. */
  arrays(n) {
    for (let i = 0; i < 4; i++) {
      if (i < n) {
        this.gl.enableVertexAttribArray(i);
      } else {
        this.gl.disableVertexAttribArray(i);
      }
    }
  }

  /** Draw one piece of the city. */
  piece(piece) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, piece.vbo);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 24, 12);
    gl.vertexAttribPointer(2, 2, gl.SHORT, false, 24, 16);
    gl.vertexAttribPointer(3, 2, gl.SHORT, false, 24, 20);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, piece.ibo);
    gl.drawElements(gl.TRIANGLES, piece.count, gl.UNSIGNED_SHORT, 0);
  }

  /**
   * :return: The off-screen picture to draw the city into, fitted to the canvas: {fbo, tex,
   *     depth, w, h}. It has more points than the canvas, which smooths every edge. Null when
   *     this graphics card cannot make one: the city is then drawn straight to the page.
   */
  target() {
    const gl = this.gl, cw = this.canvas.width, ch = this.canvas.height;
    if (this.plain) {
      return null;
    }
    const scale = Math.max(1, Math.min(2, Math.sqrt(this.budget / (cw * ch)), this.most / cw, this.most / ch));
    const w = Math.round(cw * scale), h = Math.round(ch * scale);
    if (this.off && this.off.w === w && this.off.h === h) {
      return this.off;
    }
    this.drop();
    const off = this.off = {w, h, tex: gl.createTexture(), depth: gl.createRenderbuffer(), fbo: gl.createFramebuffer()};
    gl.bindTexture(gl.TEXTURE_2D, off.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) {
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, off.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_STENCIL, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, off.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, off.tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, off.depth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) {
      this.drop();
      this.plain = true;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return null;
    }
    return off;
  }

  /** Give the off-screen picture back to the graphics card. */
  drop() {
    const gl = this.gl, off = this.off;
    if (off) {
      gl.deleteTexture(off.tex);
      gl.deleteRenderbuffer(off.depth);
      gl.deleteFramebuffer(off.fbo);
      this.off = null;
    }
  }

  /**
   * Hear how long one whole picture took. After three slow ones in a row the off-screen
   * picture gets fewer points, and in the end the ink pass is left out, so the drive stays
   * smooth on a weak graphics card. The time between two pictures would be the wrong measure:
   * a browser that saves power draws fewer pictures however fast the card is.
   *
   * :param ms: The time in milliseconds, from the first command until the card was done.
   */
  judge(ms) {
    const pace = this.pace, full = this.canvas.width * this.canvas.height, fine = this.budget > full * 1.05;
    pace.slow = ms > (fine ? 15 : 34) ? pace.slow + 1 : 0;
    if (pace.slow < 3) {
      return;
    }
    pace.slow = 0;
    if (fine) {
      this.budget = Math.max(full, this.budget * 0.55);
    } else {
      this.plain = true;
      this.drop();
    }
  }

  /**
   * Draw one picture.
   *
   * :param s: The scene: cam (a Camera), time in seconds, haze [r, g, b] from 0 to 1,
   *     truck {x, y, z, radius} for the room kept around the pickup, sight [x, y, slope, width]
   *     for the line from the pickup to the camera, fine [from, to] the distance in metres at
   *     which small detail fades, models [{name, matrix, ground}], line {done, wide, back}, and lens
   *     {y, band, blur, ink}: the height in the picture that stays sharp (0 at the bottom, 1 at
   *     the top), how far from it the picture stays sharp, the most blur in CSS pixels, and how
   *     strong the ink lines are.
   */
  draw(s) {
    const gl = this.gl, mesh = this.mesh;
    if (this.lost || !mesh) {
      return;
    }
    // one picture in twenty is timed
    const timed = !this.plain && ++this.pace.count % 20 === 0, began = timed ? performance.now() : 0;
    const cam = s.cam, sun = CityGL.SUN, cw = this.canvas.width, ch = this.canvas.height, off = this.target();
    gl.bindFramebuffer(gl.FRAMEBUFFER, off ? off.fbo : null);
    gl.viewport(0, 0, off ? off.w : cw, off ? off.h : ch);
    gl.clearColor(s.haze[0], s.haze[1], s.haze[2], off ? 0 : 1);
    gl.clearStencil(0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);

    // 1. the flat ground, in order, with no depth test. Painted lines are laid over the road.
    //    The fourth number of every point in the picture stays 0 here: the ground gets no ink.
    const u = this.city.u;
    gl.useProgram(this.city.p);
    this.arrays(4);
    gl.uniformMatrix4fv(u.u_vp, false, cam.vp);
    gl.uniform3f(u.u_eye, cam.eye[0], cam.eye[1], cam.eye[2]);
    gl.uniform4f(u.u_truck, s.truck.x, s.truck.y, s.truck.z, s.truck.radius);
    gl.uniform4f(u.u_sight, s.sight[0], s.sight[1], s.sight[2], s.sight[3]);
    gl.uniform3f(u.u_haze, s.haze[0], s.haze[1], s.haze[2]);
    gl.uniform2f(u.u_fog, (cam.dist * 1.7 + 400) * 0.01, (cam.dist * 4.4 + 3500) * 0.01);
    gl.uniform2f(u.u_fine, s.fine[0] * 0.01, s.fine[1] * 0.01);
    gl.uniform1f(u.u_time, s.time);
    gl.uniform1f(u.u_layer, 0);
    gl.uniform3f(u.u_shade, sun[0], sun[1], 0);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    for (const piece of mesh.ground) {
      this.piece(piece);
    }

    // 2. the shadows: the buildings laid flat along the sun. Each spot is tinted once.
    //    Street trees, cars and roof huts are left out where they are too far away to be seen.
    const seen = mesh.solid.filter(piece => cam.sees(piece.box, 280)), reach = s.fine[1] * 2.2;
    for (const piece of mesh.small) {
      if (cam.within(piece.box, reach) && cam.sees(piece.box, 40)) {
        seen.push(piece);
      }
    }
    gl.blendFuncSeparate(gl.DST_COLOR, gl.ZERO, gl.ZERO, gl.ONE);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.EQUAL, 0, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    gl.uniform3f(u.u_shade, sun[0], sun[1], 1);
    for (const piece of seen) {
      this.piece(piece);
    }
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.BLEND);

    // 3. everything that stands up. Each face writes its own number beside its colour.
    gl.uniform3f(u.u_shade, sun[0], sun[1], 0);
    gl.uniform1f(u.u_layer, 1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    for (const piece of seen) {
      this.piece(piece);
    }
    gl.disable(gl.CULL_FACE);

    // 4. the red line of the road ahead
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.depthMask(false);
    if (this.line.count && s.line) {
      const v = this.liner.u;
      gl.useProgram(this.liner.p);
      this.arrays(4);
      gl.uniformMatrix4fv(v.u_vp, false, cam.vp);
      gl.uniform1f(v.u_wide, s.line.wide);
      gl.uniform1f(v.u_done, s.line.done);
      gl.uniform1f(v.u_way, s.line.back ? -1 : 1);
      gl.uniform1f(v.u_time, s.time);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.line.vbo);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 28, 12);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 20);
      gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 28, 24);
      gl.drawArrays(gl.TRIANGLES, 0, this.line.count);
    }

    // 5. the pickup and the ferries: first their shadows, then the models
    const w = this.model.u, high = Math.hypot(sun[0], sun[1], 1);
    gl.useProgram(this.model.p);
    this.arrays(3);
    gl.uniformMatrix4fv(w.u_vp, false, cam.vp);
    gl.uniform3f(w.u_sun, -sun[0] / high, -sun[1] / high, 1 / high);
    for (const pass of [1, 0]) {
      if (pass) {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.DST_COLOR, gl.ZERO, gl.ZERO, gl.ONE);
        gl.depthMask(false);
      } else {
        gl.disable(gl.BLEND);
        gl.depthMask(true);
      }
      for (const item of s.models) {
        const model = this.models.get(item.name);
        if (!model) {
          continue;
        }
        gl.uniformMatrix4fv(w.u_model, false, item.matrix);
        gl.uniform4f(w.u_shade, sun[0], sun[1], pass, item.ground);
        gl.bindBuffer(gl.ARRAY_BUFFER, model.vbo);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
        gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
        gl.drawArrays(gl.TRIANGLES, 0, model.count);
      }
    }

    // 6. the finished picture goes to the page, with its ink lines and its soft far edges
    if (off) {
      const p = this.post.u, lens = s.lens || {y: 0.5, band: 1, blur: 0, ink: 1};
      const ratio = cw / Math.max(1, cam.w), edge = Math.max(0.75, Math.min(1.5, 0.62 * ratio));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, cw, ch);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.useProgram(this.post.p);
      this.arrays(1);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, off.tex);
      gl.uniform1i(p.u_tex, 0);
      gl.uniform2f(p.u_px, 1 / cw, 1 / ch);
      gl.uniform2f(p.u_edge, edge / cw, edge / ch);
      gl.uniform4f(p.u_lens, lens.y, lens.band, lens.blur * ratio, lens.ink);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (timed && off) {
      // reading one point back waits until the graphics card has finished the picture
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pixel);
      this.judge(performance.now() - began);
    }
  }
}
