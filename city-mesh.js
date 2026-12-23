// The shapes of the cartoon city on the Map tab: the ground, the blocks and buildings of
// Manhattan, the low buildings around it, the parks, bridges and piers, and the red pickup.
// It turns the facts in city-data.js and the roads from city-model.js into triangles that
// city-gl.js draws. Nothing here touches the page, so it also runs in Node.
import {CityData as D} from "./city-data.js";
import {Geo, Roads} from "./city-model.js";

/**
 * A seeded random number maker, so the city looks the same on every visit.
 */
class Dice {
  /**
   * :param seed: Any whole number. The same seed gives the same numbers.
   */
  constructor(seed) {
    this.s = seed >>> 0;
  }

  /** :return: The next number, from 0 up to but not 1. */
  next() {
    let t = (this.s += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** :return: One item of a list. */
  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }
}

/**
 * Collects corners and triangles for the graphics card. One corner takes 24 bytes: its place
 * (3 floats), its colour and what it is made of (4 bytes), two numbers the shader uses for
 * windows and patterns (2 shorts), and the middle of the building it belongs to (2 shorts).
 * A piece holds at most 65,536 corners; a full piece is closed and a new one opened.
 */
class Batch {
  static MAX = 65536;
  static BYTES = 24;

  constructor() {
    /** The closed pieces: {data, index, count, box}. box is [x0, y0, x1, y1, top]. */
    this.done = [];
    this.open();
  }

  /** Start an empty piece. */
  open() {
    this.cap = 512;
    this.n = 0;
    this.m = 0;
    this.buf = null;
    this.idx = null;
    this.box = [Infinity, Infinity, -Infinity, -Infinity, 0];
    this.alloc();
  }

  /** Make the piece's memory as big as cap says, keeping what it holds. */
  alloc() {
    const buf = new ArrayBuffer(this.cap * Batch.BYTES), idx = new Uint16Array(this.cap * 3);
    if (this.buf) {
      new Uint8Array(buf).set(new Uint8Array(this.buf, 0, this.n * Batch.BYTES));
      idx.set(this.idx.subarray(0, this.m));
    }
    this.buf = buf;
    this.idx = idx;
    this.f = new Float32Array(buf);
    this.b = new Uint8ClampedArray(buf);
    this.h = new Int16Array(buf);
  }

  /**
   * Make sure a shape fits in the open piece.
   *
   * :param verts: How many corners the shape adds.
   */
  room(verts) {
    if (this.n + verts > Batch.MAX) {
      this.close();
      this.open();
    }
    while (this.n + verts > this.cap) {
      this.cap = Math.min(Batch.MAX, this.cap * 2);
      this.alloc();
    }
  }

  /** Close the open piece, if it holds anything. */
  close() {
    if (this.m) {
      this.done.push({data: this.buf.slice(0, this.n * Batch.BYTES), index: this.idx.slice(0, this.m), count: this.m, box: this.box});
    }
    this.n = 0;
    this.m = 0;
  }

  /**
   * Add one corner.
   *
   * :return: Its number in the open piece.
   */
  vert(x, y, z, r, g, b, mat, u, v, cx, cy) {
    const i = this.n++, f = i * 6, c = i * 24 + 12, s = i * 12 + 8, box = this.box;
    this.f[f] = x;
    this.f[f + 1] = y;
    this.f[f + 2] = z;
    this.b[c] = r;
    this.b[c + 1] = g;
    this.b[c + 2] = b;
    this.b[c + 3] = mat;
    this.h[s] = u;
    this.h[s + 1] = v;
    this.h[s + 2] = cx;
    this.h[s + 3] = cy;
    if (x < box[0]) {
      box[0] = x;
    }
    if (y < box[1]) {
      box[1] = y;
    }
    if (x > box[2]) {
      box[2] = x;
    }
    if (y > box[3]) {
      box[3] = y;
    }
    if (z > box[4]) {
      box[4] = z;
    }
    return i;
  }

  /** Add one triangle between three corners. */
  tri(a, b, c) {
    const m = this.m;
    this.idx[m] = a;
    this.idx[m + 1] = b;
    this.idx[m + 2] = c;
    this.m = m + 3;
  }

  /** Add the two triangles of a four-sided face whose corners were added one after another. */
  face(a) {
    this.tri(a, a + 1, a + 2);
    this.tri(a, a + 2, a + 3);
  }
}

/** What a face is made of. The shader in city-gl.js draws each in its own way. */
export const Mat = {plain: 0, wall: 1, water: 2, dash: 3, glass: 4, grass: 5, town: 6, zebra: 7};

/**
 * The basic shapes: boxes, many-sided towers, beams, flat ground and strips of road.
 * The light on each face is worked out here once, so the graphics card only has to paint.
 */
class Shapes {
  /** Where the sun stands: in the south-west. A shadow is 0.8 times as long as its building is high. */
  static SUN = [-0.391, -0.485, 0.782];

  /** The middle given to shapes that never make way for the pickup, such as a bridge. */
  static FIXED = 32000;

  /** A face in the shade has its own colour times this: darker and a little violet. */
  static SHADE = [0.71, 0.67, 0.86];

  /** Written in place of a wall's height: this face is a flat top. The shader reads it. */
  static TOP = -1;

  /** Written in place of a wall's height: this face belongs to a thing with one ink outline. */
  static ONE = -2;

  /**
   * :return: The colour of a face that looks the way (nx, ny, nz): bright in the sun and
   *     violet in the shade, with a clear step between the two, as in a drawn picture.
   */
  static tone(rgb, nx, ny, nz) {
    const d = nx * Shapes.SUN[0] + ny * Shapes.SUN[1] + nz * Shapes.SUN[2], S = Shapes.SHADE;
    const w = d <= 0 ? 0 : d >= 0.25 ? 1 : d / 0.25, lit = Math.min(1.14, 0.82 + Math.max(0, d - 0.25) * 0.55);
    const east = 1 + 0.05 * (nx > 0 ? nx : 0) * (1 - Math.abs(nz));
    return [
      Math.min(255, rgb[0] * (S[0] * east + (lit - S[0] * east) * w)),
      Math.min(255, rgb[1] * (S[1] * east + (lit - S[1] * east) * w)),
      Math.min(255, rgb[2] * (S[2] * east + (lit * 0.98 - S[2] * east) * w)),
    ];
  }

  /** :return: A number that fits in 16 bits. */
  static i16(v) {
    return v < -32768 ? -32768 : v > 32767 ? 32767 : v;
  }

  /**
   * A box with four walls and a roof, turned by an angle.
   *
   * :param b: The Batch to add it to.
   * :param cx: The middle's x.
   * :param cy: The middle's y.
   * :param w: Its size along its own x.
   * :param d: Its size along its own y.
   * :param z0: The bottom.
   * :param z1: The top.
   * :param rot: The turn in radians.
   * :param wall: The walls' colour.
   * :param roof: The roof's colour.
   * :param mat: What the walls are made of.
   * :param one: True for a small thing, such as a car: it gets one ink outline, not one a face.
   * :param kx: The middle of the whole building, for making way for the pickup.
   * :param ky: The same, y.
   */
  static box(b, cx, cy, w, d, z0, z1, rot, wall, roof, mat, one, kx, ky) {
    const c = Math.cos(rot), s = Math.sin(rot), hw = w / 2, hd = d / 2;
    const X = [cx - hw * c + hd * s, cx + hw * c + hd * s, cx + hw * c - hd * s, cx - hw * c - hd * s];
    const Y = [cy - hw * s - hd * c, cy + hw * s - hd * c, cy + hw * s + hd * c, cy - hw * s + hd * c];
    Shapes.prism(b, X, Y, X, Y, z0, z1, wall, roof, mat, one, kx, ky);
  }

  /**
   * A box that gets narrower toward the top.
   */
  static taper(b, cx, cy, w0, d0, w1, d1, z0, z1, rot, wall, roof, mat, one, kx, ky) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const ring = (w, d) => {
      const hw = w / 2, hd = d / 2;
      return [
        [cx - hw * c + hd * s, cx + hw * c + hd * s, cx + hw * c - hd * s, cx - hw * c - hd * s],
        [cy - hw * s - hd * c, cy + hw * s - hd * c, cy + hw * s + hd * c, cy - hw * s + hd * c],
      ];
    };
    const [X0, Y0] = ring(w0, d0), [X1, Y1] = ring(w1, d1);
    Shapes.prism(b, X0, Y0, X1, Y1, z0, z1, wall, roof, mat, one, kx, ky);
  }

  /**
   * Walls between a bottom outline and a top outline, and a flat roof. The outlines run
   * counter-clockwise seen from above. Each wall carries the height of its top, so the shader
   * can paint a band under the roof, and 16 is added to the material of a wall in the shade.
   */
  static prism(b, X0, Y0, X1, Y1, z0, z1, wall, roof, mat, one, kx, ky) {
    const n = X0.length, ki = Shapes.i16(kx), kj = Shapes.i16(ky);
    const high = one ? Shapes.ONE : Shapes.i16(Math.max(0, Math.round(z1 * 4))), flat = one ? Shapes.ONE : Shapes.TOP;
    b.room(n * 4 + n);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, dx = X0[j] - X0[i], dy = Y0[j] - Y0[i], len = Math.hypot(dx, dy) || 1, nx = dy / len, ny = -dx / len;
      const [r, g, bl] = Shapes.tone(wall, nx, ny, 0), u = Math.min(32767, len * 4);
      const m = mat + (nx * Shapes.SUN[0] + ny * Shapes.SUN[1] <= 0.05 ? 16 : 0);
      const a = b.vert(X0[i], Y0[i], z0, r, g, bl, m, 0, high, ki, kj);
      b.vert(X0[j], Y0[j], z0, r, g, bl, m, u, high, ki, kj);
      b.vert(X1[j], Y1[j], z1, r, g, bl, m, u, high, ki, kj);
      b.vert(X1[i], Y1[i], z1, r, g, bl, m, 0, high, ki, kj);
      b.face(a);
    }
    const a = b.n;
    for (let i = 0; i < n; i++) {
      b.vert(X1[i], Y1[i], z1, roof[0], roof[1], roof[2], Mat.plain, 0, flat, ki, kj);
    }
    for (let i = 1; i < n - 1; i++) {
      b.tri(a, a + i, a + i + 1);
    }
  }

  /**
   * A round tower with many sides, in one piece. With a top radius of 0 it is a cone.
   *
   * :param sides: How many sides.
   * :param r0: The radius at the bottom.
   * :param r1: The radius at the top.
   * :param open: True to leave out the flat top, when another shape stands on it.
   */
  static gon(b, sides, cx, cy, r0, r1, z0, z1, rgb, rot, mat, kx, ky, open = false) {
    const ki = Shapes.i16(kx), kj = Shapes.i16(ky), cap = r1 > 0.7 && !open, hyp = Math.hypot(r0 - r1, z1 - z0) || 1;
    const flat = (z1 - z0) / hyp, up = (r0 - r1) / hyp, turn = Math.PI * 2 / sides, one = Shapes.ONE;
    b.room(sides * 4 + (cap ? sides : 0));
    for (let i = 0; i < sides; i++) {
      const a0 = rot + i * turn, a1 = a0 + turn, am = a0 + turn / 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const [r, g, bl] = Shapes.tone(rgb, Math.cos(am) * flat, Math.sin(am) * flat, up);
      const a = b.vert(cx + c0 * r0, cy + s0 * r0, z0, r, g, bl, mat, 0, one, ki, kj);
      b.vert(cx + c1 * r0, cy + s1 * r0, z0, r, g, bl, mat, 0, one, ki, kj);
      b.vert(cx + c1 * r1, cy + s1 * r1, z1, r, g, bl, mat, 0, one, ki, kj);
      b.vert(cx + c0 * r1, cy + s0 * r1, z1, r, g, bl, mat, 0, one, ki, kj);
      b.face(a);
    }
    if (cap) {
      const a = b.n, [r, g, bl] = Shapes.tone(rgb, 0, 0, 1);
      for (let i = 0; i < sides; i++) {
        b.vert(cx + Math.cos(rot + i * turn) * r1, cy + Math.sin(rot + i * turn) * r1, z1, r, g, bl, Mat.plain, 0, one, ki, kj);
      }
      for (let i = 1; i < sides - 1; i++) {
        b.tri(a, a + i, a + i + 1);
      }
    }
  }

  /**
   * A beam between two points in the air, such as a bridge deck or a cable: a top and two sides.
   *
   * :param p: One end as [x, y, z]. z is the top of the beam.
   * :param q: The other end.
   * :param half: Half its width.
   * :param thick: How far its sides hang down.
   * :param top: The top's colour.
   * :param side: The sides' colour.
   */
  static beam(b, p, q, half, thick, top, side) {
    const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len * half, ny = dx / len * half, F = Shapes.FIXED;
    const pr = [p[0] - nx, p[1] - ny], pl = [p[0] + nx, p[1] + ny], qr = [q[0] - nx, q[1] - ny], ql = [q[0] + nx, q[1] + ny];
    b.room(12);
    let a = b.vert(pr[0], pr[1], p[2], top[0], top[1], top[2], Mat.plain, 0, Shapes.TOP, F, F);
    b.vert(qr[0], qr[1], q[2], top[0], top[1], top[2], Mat.plain, 0, Shapes.TOP, F, F);
    b.vert(ql[0], ql[1], q[2], top[0], top[1], top[2], Mat.plain, 0, Shapes.TOP, F, F);
    b.vert(pl[0], pl[1], p[2], top[0], top[1], top[2], Mat.plain, 0, Shapes.TOP, F, F);
    b.face(a);
    let c = Shapes.tone(side, dy / len, -dx / len, 0);
    a = b.vert(pr[0], pr[1], p[2] - thick, c[0], c[1], c[2], Mat.plain, 0, 0, F, F);
    b.vert(qr[0], qr[1], q[2] - thick, c[0], c[1], c[2], Mat.plain, 0, 0, F, F);
    b.vert(qr[0], qr[1], q[2], c[0], c[1], c[2], Mat.plain, 0, 0, F, F);
    b.vert(pr[0], pr[1], p[2], c[0], c[1], c[2], Mat.plain, 0, 0, F, F);
    b.face(a);
    c = Shapes.tone(side, -dy / len, dx / len, 0);
    a = b.vert(ql[0], ql[1], q[2] - thick, c[0], c[1], c[2], Mat.plain, 0, 0, F, F);
    b.vert(pl[0], pl[1], p[2] - thick, c[0], c[1], c[2], Mat.plain, 0, 0, F, F);
    b.vert(pl[0], pl[1], p[2], c[0], c[1], c[2], Mat.plain, 0, 0, F, F);
    b.vert(ql[0], ql[1], q[2], c[0], c[1], c[2], Mat.plain, 0, 0, F, F);
    b.face(a);
  }

  /**
   * Cut a flat outline into triangles.
   *
   * :param pts: The outline as [x, y] points, in either direction.
   * :return: The corner numbers, three for each triangle.
   */
  static triangles(pts) {
    const n = pts.length, out = [];
    if (n < 3) {
      return out;
    }
    let area = 0;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      area += p[0] * q[1] - q[0] * p[1];
    }
    const idx = pts.map((_, i) => i);
    if (area < 0) {
      idx.reverse();
    }
    const turn = (a, b, c) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
    let guard = n * n;
    while (idx.length > 3 && guard-- > 0) {
      let cut = false;
      for (let i = 0; i < idx.length && !cut; i++) {
        const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
        if (turn(a, b, c) <= 0) {
          continue;
        }
        let ear = true;
        for (const p of idx) {
          if (p !== a && p !== b && p !== c && turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0) {
            ear = false;
            break;
          }
        }
        if (ear) {
          out.push(a, b, c);
          idx.splice(i, 1);
          cut = true;
        }
      }
      if (!cut) {
        break;
      }
    }
    if (idx.length === 3) {
      out.push(idx[0], idx[1], idx[2]);
    }
    return out;
  }

  /**
   * A flat piece of ground.
   *
   * :param pts: Its outline as [x, y] points.
   * :param rgb: Its colour.
   * :param mat: What it is made of.
   * :param uv: A function (x, y) -> [u, v] for the shader's pattern, or nothing.
   */
  static flat(b, pts, rgb, mat = Mat.plain, uv = null) {
    const tris = Shapes.triangles(pts);
    b.room(pts.length);
    const a = b.n;
    for (const [x, y] of pts) {
      const t = uv ? uv(x, y) : [0, 0];
      b.vert(x, y, 0, rgb[0], rgb[1], rgb[2], mat, Shapes.i16(t[0]), Shapes.i16(t[1]), Shapes.FIXED, Shapes.FIXED);
    }
    for (let i = 0; i < tris.length; i += 3) {
      b.tri(a + tris[i], a + tris[i + 1], a + tris[i + 2]);
    }
  }

  /**
   * A straight piece of road on the ground.
   *
   * :param half: Half its width.
   * :param u0: Where its painted dashes start, in quarter metres.
   */
  static strip(b, ax, ay, bx, by, half, rgb, mat = Mat.plain, u0 = 0, z = 0) {
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, nx = -dy / len * half, ny = dx / len * half, F = Shapes.FIXED;
    const u1 = Shapes.i16(u0 + len * 4);
    b.room(4);
    const a = b.vert(ax - nx, ay - ny, z, rgb[0], rgb[1], rgb[2], mat, u0, 0, F, F);
    b.vert(bx - nx, by - ny, z, rgb[0], rgb[1], rgb[2], mat, u1, 0, F, F);
    b.vert(bx + nx, by + ny, z, rgb[0], rgb[1], rgb[2], mat, u1, 0, F, F);
    b.vert(ax + nx, ay + ny, z, rgb[0], rgb[1], rgb[2], mat, u0, 0, F, F);
    b.face(a);
  }

  /** A flat round patch on the ground, such as a pond or the joint of two roads. */
  static disc(b, x, y, rx, ry, rgb, mat = Mat.plain, sides = 10) {
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2;
      pts.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry]);
    }
    Shapes.flat(b, pts, rgb, mat, (px, py) => [px / 2, py / 2]);
  }

  /** A flat four-sided patch with its sides along the map's axes. */
  static rect(b, x0, x1, y0, y1, rgb, mat = Mat.plain) {
    Shapes.flat(b, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], rgb, mat, mat === Mat.plain ? null : (x, y) => [x / 2, y / 2]);
  }

  /**
   * A round tree top, as a child draws it: widest in the middle, darker below, light on top.
   * It has no trunk: from above, the leaves hide it.
   *
   * :param sides: How many sides it has.
   * :param r: Its radius.
   * :param z0: Where its leaves start.
   * :param z1: Its top.
   */
  static blob(b, sides, x, y, r, z0, z1, rgb, rot) {
    const zm = z0 + (z1 - z0) * 0.46;
    Shapes.gon(b, sides, x, y, r * 0.6, r, z0, zm, rgb, rot, Mat.plain, x, y, true);
    Shapes.gon(b, sides, x, y, r, r * 0.52, zm, z1, rgb, rot, Mat.plain, x, y);
  }
}

/**
 * Finds how far a point is from the nearest of many road pieces, quickly: the pieces are
 * sorted into a grid of squares first.
 */
class Near {
  /**
   * :param segs: The pieces as [ax, ay, bx, by].
   * :param reach: The farthest distance anybody will ask about.
   */
  constructor(segs, reach) {
    this.cell = 500;
    this.reach = reach;
    this.grid = new Map();
    for (const seg of segs) {
      const x0 = Math.floor((Math.min(seg[0], seg[2]) - reach) / this.cell), x1 = Math.floor((Math.max(seg[0], seg[2]) + reach) / this.cell);
      const y0 = Math.floor((Math.min(seg[1], seg[3]) - reach) / this.cell), y1 = Math.floor((Math.max(seg[1], seg[3]) + reach) / this.cell);
      for (let i = x0; i <= x1; i++) {
        for (let j = y0; j <= y1; j++) {
          const key = i * 4096 + j;
          if (!this.grid.has(key)) {
            this.grid.set(key, []);
          }
          this.grid.get(key).push(seg);
        }
      }
    }
  }

  /** :return: The distance to the nearest piece, or Infinity when none is within reach. */
  dist(x, y) {
    const list = this.grid.get(Math.floor(x / this.cell) * 4096 + Math.floor(y / this.cell));
    let best = Infinity;
    if (list) {
      for (const [ax, ay, bx, by] of list) {
        const d = Geo.toSegment(x, y, ax, ay, bx, by)[0];
        if (d < best) {
          best = d;
        }
      }
    }
    return best;
  }
}

/**
 * Collects the faces of a small model that moves, such as the pickup: for each corner its
 * place, the way its face looks, and its colour.
 */
class Model {
  constructor() {
    this.out = [];
  }

  /**
   * Add a flat face with any number of corners.
   *
   * :param pts: The corners as [x, y, z].
   * :param rgb: The colour, 0 to 255.
   * :param lift: Move the face this far out, so a window sits on top of the body under it.
   * :param mid: A point inside the model. The face is made to look away from it.
   */
  poly(pts, rgb, lift = 0, mid = null) {
    let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      nx += (p[1] - q[1]) * (p[2] + q[2]);
      ny += (p[2] - q[2]) * (p[0] + q[0]);
      nz += (p[0] - q[0]) * (p[1] + q[1]);
      cx += p[0];
      cy += p[1];
      cz += p[2];
    }
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    if (mid && nx * (cx / pts.length - mid[0]) + ny * (cy / pts.length - mid[1]) + nz * (cz / pts.length - mid[2]) < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    for (let i = 1; i < pts.length - 1; i++) {
      for (const p of [pts[0], pts[i], pts[i + 1]]) {
        this.out.push(p[0] + nx * lift, p[1] + ny * lift, p[2] + nz * lift, nx, ny, nz, rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
      }
    }
  }

  /** Add a box with its sides along the model's axes. It has no bottom. */
  box(x0, x1, y0, y1, z0, z1, rgb, top = rgb) {
    const mid = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], top, 0, mid);
    this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], rgb, 0, mid);
    this.poly([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], rgb, 0, mid);
    this.poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], rgb, 0, mid);
    this.poly([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], rgb, 0, mid);
  }

  /**
   * Add a wheel: a short round drum.
   *
   * :param at: A function (angle, t) -> [x, y, z] that gives a point on the rim. t is 0 on the
   *     inner side and 1 on the outer side.
   * :param mid: A point inside the wheel.
   */
  drum(at, mid, rgb, hub) {
    const n = 12, ring = t => Array.from({length: n}, (_, i) => at(i / n * Math.PI * 2, t, 1));
    const a = ring(0), b = ring(1);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.poly([a[i], a[j], b[j], b[i]], rgb, 0, mid);
    }
    this.poly(b, rgb, 0, mid);
    this.poly(Array.from({length: n}, (_, i) => at(i / n * Math.PI * 2, 1, 0.46)), hub, 0.08, mid);
  }

  /** :return: The model as numbers for the graphics card, nine for each corner. */
  done() {
    return new Float32Array(this.out);
  }
}

/**
 * Builds the whole cartoon city, and the models that move in it.
 */
export class CityMesh {
  /** The buildings are sorted into squares of this size, so far ones need not be drawn. */
  static TILE = 1500;

  static COLOR = {
    water: [104, 190, 224], road: [158, 154, 166], walk: [246, 233, 204], kerb: [124, 114, 132], land: [240, 228, 200], rim: [234, 214, 172],
    park: [150, 206, 120], lawn: [182, 224, 134], marsh: [176, 204, 150], plaza: [240, 226, 206], paint: [255, 250, 240],
    pier: [226, 200, 158], shed: [232, 128, 104], red: [203, 47, 38], cream: [246, 240, 228],
  };

  // The walls: sweet-shop colours of one strength, with the brick reds and creams of New York
  // among them. The violet shadows hold them together.
  static WALLS = [
    [246, 160, 150], [244, 178, 136], [248, 208, 128], [250, 226, 170], [166, 214, 180], [120, 196, 186], [150, 198, 236],
    [184, 170, 232], [232, 168, 208], [226, 120, 100], [236, 142, 96], [252, 236, 208], [214, 104, 92], [158, 206, 150],
  ];

  static GLASS = [[128, 190, 226], [112, 200, 204], [160, 178, 236], [142, 208, 230], [186, 196, 240]];

  static TREES = [[88, 168, 92], [112, 186, 96], [76, 152, 100], [136, 196, 100]];

  /** The colours of parked cars. Three in eight are yellow cabs. */
  static CARS = [[248, 200, 60], [248, 200, 60], [248, 200, 60], [244, 240, 232], [102, 156, 222], [232, 110, 84], [90, 180, 166], [92, 92, 112]];

  /** The places with tall buildings, in the map's metres. Made on first use. */
  static peakList = null;

  /**
   * :return: How many metres taller the buildings are at a spot than in a plain street.
   */
  static extra(x, y) {
    CityMesh.peakList ??= D.PEAKS.map(([place, rx, ry, add]) => [...Geo.point(place), rx, ry, add]);
    let extra = 0;
    for (const [px, py, rx, ry, add] of CityMesh.peakList) {
      const u = (x - px) / rx, v = (y - py) / ry, q = 1 - u * u - v * v;
      if (q > 0) {
        extra += add * q;
      }
    }
    return extra;
  }

  /**
   * Build the city.
   *
   * :param roads: The Roads of the map. Stops made so far get their side streets drawn.
   * :return: {ground, solid, small}: three lists of pieces as Batch makes them. The ground is
   *     flat and drawn first, in order. The solid pieces stand up and hide each other. The
   *     small pieces are the street trees, parked cars and roof huts: the painter draws them
   *     only near the camera, where they can be seen.
   */
  static build(roads) {
    const ground = new Batch(), dice = new Dice(20261223), T = CityMesh.TILE;
    // pieces are sorted into squares, so the painter can leave out what is out of sight
    const sorter = () => {
      const tiles = new Map();
      const pick = (x, y) => {
        const key = Math.floor(x / T) * 4096 + Math.floor(y / T);
        if (!tiles.has(key)) {
          tiles.set(key, new Batch());
        }
        return tiles.get(key);
      };
      pick.done = () => {
        const out = [];
        for (const batch of tiles.values()) {
          batch.close();
          out.push(...batch.done);
        }
        return out;
      };
      return pick;
    };
    const pick = sorter(), keep = CityMesh.keepOut(roads);
    pick.small = sorter();
    CityMesh.land(ground, roads);
    CityMesh.manhattan(ground, pick, roads, dice, keep);
    CityMesh.towns(pick, roads, dice, keep);
    CityMesh.trees(pick, dice, keep);
    CityMesh.landmarks(pick);
    CityMesh.bridges(pick, roads);
    CityMesh.piers(pick, roads);
    ground.close();
    return {ground: ground.done, solid: pick.done(), small: pick.small.done()};
  }

  /**
   * :return: What ordinary buildings, trees and cars must stay off: {near, marks, stops}. near
   *     finds the distance to the roads outside the street grid, marks are the known buildings
   *     as [x, y, half width, half height], and stops are the kerbs where the pickup parks.
   */
  static keepOut(roads) {
    const segs = [];
    for (const link of roads.links) {
      if (link.kind === "rd" || link.kind === "spur" || link.kind === "bridge") {
        segs.push([roads.x[link.a], roads.y[link.a], roads.x[link.b], roads.y[link.b]]);
      }
    }
    const marks = D.LANDMARKS.map(mark => {
      const [x, y] = Geo.point(mark.at), off = mark.offset || [0, 0];
      return [x + off[0], y + off[1], mark.clear[0], mark.clear[1]];
    });
    return {near: new Near(segs, 900), marks, stops: roads.stops.map(stop => [roads.x[stop.node], roads.y[stop.node]])};
  }

  /** :return: True if a spot is inside the room kept for a known building. */
  static marked(keep, x, y, pad = 0) {
    for (const [mx, my, hw, hh] of keep.marks) {
      if (Math.abs(x - mx) < hw + pad && Math.abs(y - my) < hh + pad) {
        return true;
      }
    }
    return false;
  }

  /** Draw the water, the land around Manhattan, its green places and its main roads. */
  static land(g, roads) {
    const C = CityMesh.COLOR, far = D.FAR;
    Shapes.flat(g, [[-far, -far], [far, -far], [far, far], [-far, far]], C.water, Mat.water, (x, y) => [x / 4, y / 4]);
    for (const land of Geo.lands()) {
      const c = Math.cos(land.grid), s = Math.sin(land.grid);
      if (land.kind === "city") {
        Shapes.flat(g, land.pts, C.land, Mat.town, (x, y) => [(x * c + y * s) / 2, (-x * s + y * c) / 2]);
      } else {
        Shapes.flat(g, land.pts, C.park, Mat.grass, (x, y) => [x / 2, y / 2]);
      }
      CityMesh.rim(g, land.pts);
    }
    for (const green of Geo.greens()) {
      Shapes.flat(g, green.pts, green.kind === "marsh" ? C.marsh : C.park, Mat.grass, (x, y) => [x / 2, y / 2]);
    }
    const joints = new Set();
    for (const link of roads.links) {
      if (link.kind !== "rd" && link.kind !== "spur") {
        continue;
      }
      Shapes.strip(g, roads.x[link.a], roads.y[link.a], roads.x[link.b], roads.y[link.b], link.half, C.road);
      joints.add(link.a).add(link.b);
    }
    for (const i of joints) {
      if (i >= roads.outerFrom) {
        Shapes.disc(g, roads.x[i], roads.y[i], 12, 12, C.road, Mat.plain, 10);
      }
    }
    for (const link of roads.links) {
      if (link.kind === "rd") {
        Shapes.strip(g, roads.x[link.a], roads.y[link.a], roads.x[link.b], roads.y[link.b], 0.9, C.paint, Mat.dash);
      }
    }
  }

  /** Draw a thin sandy line along a shore. */
  static rim(g, pts) {
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 20000 && Math.abs(p[0]) < 20000 && Math.abs(q[0]) < 20000 && Math.abs(p[1]) < 20000 && Math.abs(q[1]) < 20000) {
        Shapes.strip(g, p[0], p[1], q[0], q[1], 4.5, CityMesh.COLOR.rim);
      }
    }
  }

  /** Draw Manhattan: its ground, parks, sidewalks, painted lines and every building. */
  static manhattan(g, pick, roads, dice, keep) {
    const C = CityMesh.COLOR, [first, last] = D.STREETS, wide = s => (D.MAJOR_STREETS.includes(s) ? 14 : 10);
    const shore = [];
    for (const [s, x] of D.WEST_SHORE) {
      shore.push([x, Geo.y(s)]);
    }
    for (let i = D.EAST_SHORE.length - 1; i >= 0; i--) {
      shore.push([D.EAST_SHORE[i][1], Geo.y(D.EAST_SHORE[i][0])]);
    }
    Shapes.flat(g, shore, C.road);
    // a walk along the water on both shores
    for (let s = D.WEST_SHORE[0][0]; s < 162; s++) {
      const y0 = Geo.y(s), y1 = Geo.y(s + 1), w0 = Geo.west(s), w1 = Geo.west(s + 1), e0 = Geo.east(s), e1 = Geo.east(s + 1);
      if (e0 - w0 > 120 && e1 - w1 > 120) {
        Shapes.flat(g, [[w0, y0], [w0 + 20, y0], [w1 + 20, y1], [w1, y1]], C.walk);
        Shapes.flat(g, [[e0 - 20, y0], [e0, y0], [e1, y1], [e1 - 20, y1]], C.walk);
      }
    }
    CityMesh.rim(g, shore);
    // parks and paved squares, cut to the shape of the shore
    for (const [, s0, s1, x0, x1, , kind] of D.PARKS) {
      for (let s = s0; s < s1; s++) {
        const a = Roads.parkSpan(x0, x1, s), b = Roads.parkSpan(x0, x1, s + 1);
        if (a[1] - a[0] < 8 || b[1] - b[0] < 8) {
          continue;
        }
        const y0 = Geo.y(s) + (s === s0 ? wide(s) : 0), y1 = Geo.y(s + 1) - (s + 1 === s1 ? wide(s + 1) : 0);
        Shapes.flat(g, [[a[0], y0], [a[1], y0], [b[1], y1], [b[0], y1]], kind === "park" ? C.park : C.plaza, kind === "park" ? Mat.grass : Mat.plain,
          kind === "park" ? (x, y) => [x / 2, y / 2] : null);
      }
    }
    for (const [x, s, rx, ry] of D.LAWNS) {
      Shapes.disc(g, x, Geo.y(s), rx, ry, C.lawn, Mat.grass, 14);
    }
    for (const [x, s, rx, ry] of D.PONDS) {
      Shapes.disc(g, x, Geo.y(s), rx, ry, C.water, Mat.water, 14);
    }
    // the streets that cross a park
    for (const link of roads.links) {
      if (link.land !== "Manhattan" || link.kind === "pier" || link.kind === "bridge") {
        continue;
      }
      const mx = (roads.x[link.a] + roads.x[link.b]) / 2, my = (roads.y[link.a] + roads.y[link.b]) / 2;
      if (link.kind === "spur" || Roads.parked(mx, Geo.street(my))) {
        Shapes.strip(g, roads.x[link.a], roads.y[link.a], roads.x[link.b], roads.y[link.b], link.half, C.road);
      }
    }
    // the blocks between the streets and avenues: a kerb, a sidewalk slab and a row of buildings
    const crossings = [];
    for (let s = first; s < last; s++) {
      const here = [];
      for (const line of roads.lines) {
        const a = line.nodes.get(s), b = line.nodes.get(s + 1);
        if (a !== undefined && b !== undefined) {
          here.push({lo: Math.min(roads.x[a], roads.x[b]), hi: Math.max(roads.x[a], roads.x[b]), half: line.half});
        }
      }
      here.sort((p, q) => p.lo + p.hi - q.lo - q.hi);
      const ya = Geo.y(s) + wide(s), yb = Geo.y(s + 1) - wide(s + 1), core = s >= -34 && s <= 100;
      for (let i = 1; i < here.length; i++) {
        let x0 = -Infinity, x1 = Infinity;
        for (let k = 0; k < i; k++) {
          x0 = Math.max(x0, here[k].hi + here[k].half);
        }
        for (let k = i; k < here.length; k++) {
          x1 = Math.min(x1, here[k].lo - here[k].half);
        }
        if (x1 - x0 < 14 || Roads.parked((x0 + x1) / 2, s + 0.5)) {
          continue;
        }
        Shapes.rect(g, x0 - 0.8, x1 + 0.8, ya - 0.8, yb + 0.8, C.kerb);
        Shapes.rect(g, x0, x1, ya, yb, C.walk);
        CityMesh.block(pick, dice, keep, x0 + 5, x1 - 5, ya + 5, yb - 5, core);
        // where people cross: over the street below this block, and over the avenue west of it
        const south = ya - 2 * wide(s), av = here[i - 1], west = av.lo - av.half;
        if (x1 - x0 > 30) {
          crossings.push([x0 + 3, south + 1, x0 + 3, ya - 1], [x1 - 3, south + 1, x1 - 3, ya - 1]);
        }
        if (av.hi - av.lo < 3 && x0 - west < 60 && yb - ya > 30) {
          crossings.push([west + 1, ya + 3, x0 - 1, ya + 3], [west + 1, yb - 3, x0 - 1, yb - 3]);
        }
      }
    }
    // the painted middle line of the avenues and the wide streets
    for (const link of roads.links) {
      if (link.land !== "Manhattan" || (link.kind !== "av" && link.kind !== "main" && link.kind !== "shore")) {
        continue;
      }
      const ax = roads.x[link.a], ay = roads.y[link.a], bx = roads.x[link.b], by = roads.y[link.b];
      const along = Math.abs(bx - ax) > Math.abs(by - ay) ? Math.min(ax, bx) : Math.min(ay, by);
      const flip = Math.abs(bx - ax) > Math.abs(by - ay) ? ax > bx : ay > by;
      Shapes.strip(g, flip ? bx : ax, flip ? by : ay, flip ? ax : bx, flip ? ay : by, 0.9, C.paint, Mat.dash, (((along % 12) + 12) % 12) * 4);
    }
    // the crossings go on last, so their white bars lie over the middle lines
    for (const [ax, ay, bx, by] of crossings) {
      Shapes.strip(g, ax, ay, bx, by, 2.4, C.paint, Mat.zebra);
    }
  }

  /**
   * Fill one block with buildings, in one or two rows of lots that stand wall to wall, and
   * bring its sidewalks to life.
   *
   * :param core: True in the busy middle of the island, where lots are smaller.
   */
  static block(pick, dice, keep, x0, x1, y0, y1, core) {
    const W = x1 - x0, H = y1 - y0;
    if (W < 8 || H < 8) {
      return;
    }
    const rows = H > 44 ? 2 : 1, depth = H / rows, least = core ? 30 : 48, most = core ? 64 : 110;
    for (let r = 0; r < rows; r++) {
      const ya = y0 + r * depth, yc = ya + depth / 2;
      let x = x0;
      while (x < x1 - 4) {
        let w = least + dice.next() * (most - least);
        if (x1 - (x + w) < least * 0.7) {
          w = x1 - x;
        }
        const xc = x + w / 2, end = x === x0 || x + w >= x1 - 0.5;
        x += w;
        if (CityMesh.marked(keep, xc, yc, Math.min(w, depth) / 2 - 4) || keep.near.dist(xc, yc) < 14 + Math.max(w, depth) / 2) {
          continue;
        }
        const up = CityMesh.extra(xc, yc);
        let h = 10 + dice.next() * 15 + up * (0.3 + dice.next());
        if (end) {
          h *= 1.2;
        }
        if (up > 55 && dice.next() < 0.1) {
          h += 70 + dice.next() * 120;
        }
        CityMesh.building(pick(xc, yc), dice, xc, yc, w, depth, Math.min(330, h), 0, core ? pick.small(xc, yc) : null);
      }
    }
    CityMesh.street(pick, dice, keep, x0, x1, y0, y1, core);
  }

  /**
   * The life of the street around one block: round trees on the sidewalk, and cars parked at
   * the kerb, many of them yellow cabs.
   *
   * :param core: True in the busy middle of the island: more trees, and cars.
   */
  static street(pick, dice, keep, x0, x1, y0, y1, core) {
    const trees = core ? 0.2 : 0.05, cars = core ? 0.07 : 0;
    const free = (x, y, pad) => !CityMesh.marked(keep, x, y, pad) && keep.near.dist(x, y) > 10 + pad;
    const calm = (x, y) => keep.stops.every(([sx, sy]) => Math.hypot(sx - x, sy - y) > 30);
    const tree = (x, y) => {
      const r = 3.3 + dice.next() * 1.5, top = 9 + dice.next() * 3.5, rgb = dice.pick(CityMesh.TREES), rot = dice.next() * 6;
      if (free(x, y, 4)) {
        Shapes.blob(pick.small(x, y), 5, x, y, r, 2.4, top, rgb, rot);
      }
    };
    // along the two streets, then along the two avenues
    for (const [y, out] of [[y0, -1], [y1, 1]]) {
      for (let x = x0 + 8; x < x1 - 6; x += 22) {
        const at = x + dice.next() * 8;
        if (dice.next() < trees) {
          tree(at, y + out * 2.7);
        }
      }
      for (let x = x0 + 12; x < x1 - 10; x += 15) {
        const at = x + dice.next() * 6;
        if (dice.next() < cars && free(at, y + out * 7.3, 3) && calm(at, y + out * 7.3)) {
          CityMesh.car(pick.small(at, y + out * 7.3), dice, at, y + out * 7.3, 0);
        }
      }
    }
    for (const [x, out] of [[x0, -1], [x1, 1]]) {
      for (let y = y0 + 10; y < y1 - 8; y += 22) {
        const at = y + dice.next() * 8;
        if (dice.next() < trees) {
          tree(x + out * 2.7, at);
        }
      }
      for (let y = y0 + 12; y < y1 - 10; y += 15) {
        const at = y + dice.next() * 6;
        if (dice.next() < cars && free(x + out * 7.3, at, 3) && calm(x + out * 7.3, at)) {
          CityMesh.car(pick.small(x + out * 7.3, at), dice, x + out * 7.3, at, Math.PI / 2);
        }
      }
    }
  }

  /**
   * One parked car, as a child draws it: a body, and a cabin with windows all round. Like the
   * pickup, it is a toy: a third bigger than a real car, and still far smaller than a house.
   */
  static car(b, dice, x, y, rot) {
    const body = dice.pick(CityMesh.CARS), long = 6.6 + dice.next(), c = Math.cos(rot), s = Math.sin(rot);
    Shapes.box(b, x, y, long, 3, 0.4, 1.9, rot, body, body, Mat.plain, true, x, y);
    Shapes.box(b, x - c * 0.4, y - s * 0.4, long * 0.5, 2.6, 1.9, 2.9, rot, [150, 196, 224], CityMesh.tint(body, 0.3), Mat.plain, true, x, y);
  }

  /** :return: A colour made lighter: t of the way to white. */
  static tint(rgb, t) {
    return [rgb[0] + (255 - rgb[0]) * t, rgb[1] + (255 - rgb[1]) * t, rgb[2] + (255 - rgb[2]) * t];
  }

  /**
   * One ordinary building, in one colour with a lighter roof. A tall one steps back toward the
   * top, as New York towers do.
   *
   * :param small: The Batch for a stair hut or a water tank on a low roof, or nothing for a bare roof.
   */
  static building(b, dice, x, y, w, d, h, rot, small = null) {
    const glass = (h > 95 && dice.next() < 0.6) || (h > 45 && dice.next() < 0.12);
    const wall = dice.pick(glass ? CityMesh.GLASS : CityMesh.WALLS), roof = CityMesh.tint(wall, glass ? 0.34 : 0.42);
    const mat = glass ? Mat.glass : Mat.wall;
    if (h <= 70) {
      Shapes.box(b, x, y, w, d, 0, h, rot, wall, roof, mat, false, x, y);
      if (small) {
        CityMesh.rooftop(small, dice, x, y, w, d, h, wall);
      }
      return;
    }
    const steps = h > 120 ? [[0, 0.62, 1], [0.62, 0.86, 0.7], [0.86, 1, 0.42]] : [[0, 0.7, 1], [0.7, 1, 0.62]];
    for (const [from, to, size] of steps) {
      Shapes.box(b, x, y, w * size, d * size, h * from, h * to, rot, wall, roof, mat, false, x, y);
    }
  }

  /**
   * Put on a low roof the small things that say New York: a stair hut, and here and there a
   * wooden water tank on its stand.
   */
  static rooftop(b, dice, x, y, w, d, h, wall) {
    const what = dice.next(), ox = (dice.next() - 0.5) * (w - 14), oy = (dice.next() - 0.5) * (d - 14);
    if (Math.min(w, d) < 18 || what > 0.5) {
      return;
    }
    if (what < 0.13) {
      Shapes.box(b, x + ox, y + oy, 4.6, 4.6, h, h + 2.6, 0, [116, 108, 128], [116, 108, 128], Mat.plain, true, x, y);
      Shapes.gon(b, 7, x + ox, y + oy, 3.2, 3.2, h + 2.6, h + 7.4, [190, 124, 86], what * 40, Mat.plain, x, y, true);
      Shapes.gon(b, 7, x + ox, y + oy, 3.7, 0, h + 7.4, h + 9.8, [232, 186, 136], what * 40, Mat.plain, x, y);
    } else {
      Shapes.box(b, x + ox, y + oy, 5 + what * 9, 4 + what * 6, h, h + 3.2, 0, CityMesh.tint(wall, 0.16), CityMesh.tint(wall, 0.58), Mat.plain, true, x, y);
    }
  }

  /** Draw the low buildings outside Manhattan: thick near a stop, thinner along the main roads. */
  static towns(pick, roads, dice, keep) {
    const stops = roads.stops.filter(stop => stop.land !== "Manhattan"), cell = 58, B = D.BOUNDS, greens = Geo.greens();
    for (const land of Geo.lands()) {
      if (land.kind !== "city") {
        continue;
      }
      const c = Math.cos(land.grid), s = Math.sin(land.grid);
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const [px, py] of land.pts) {
        const x = Math.max(B.x0, Math.min(B.x1, px)), y = Math.max(B.y0, Math.min(B.y1, py)), u = x * c + y * s, v = -x * s + y * c;
        u0 = Math.min(u0, u);
        u1 = Math.max(u1, u);
        v0 = Math.min(v0, v);
        v1 = Math.max(v1, v);
      }
      for (let i = Math.ceil(u0 / cell); i <= u1 / cell; i++) {
        if (i % 5 === 0) {
          continue;
        }
        for (let j = Math.ceil(v0 / cell); j <= v1 / cell; j++) {
          if (j % 3 === 0) {
            continue;
          }
          const x = i * cell * c - j * cell * s, y = i * cell * s + j * cell * c, pass = dice.next(), tall = dice.next(), size = dice.next();
          if (x < B.x0 || x > B.x1 || y < B.y0 || y > B.y1) {
            continue;
          }
          const road = keep.near.dist(x, y);
          let stop = Infinity;
          for (const st of stops) {
            const d = Math.hypot(st.x - x, st.y - y);
            if (d < stop) {
              stop = d;
            }
          }
          if (road < 44 || stop < 30 || (road > 860 && stop > 1400)) {
            continue;
          }
          const byRoad = road < 260 ? 0.5 : 0.5 * (1 - (road - 260) / 600) ** 2;
          const byStop = stop < 700 ? 0.92 : stop < 1400 ? 0.92 * (1 - (stop - 700) / 700) ** 2 : 0;
          if (pass > Math.max(road < 860 ? byRoad : 0, byStop) || CityMesh.marked(keep, x, y, 30)) {
            continue;
          }
          if (!Geo.inPolygon(x, y, land.pts) || greens.some(green => Geo.inPolygon(x, y, green.pts))) {
            continue;
          }
          const up = CityMesh.extra(x, y), h = 8 + tall * 12 + up * (0.25 + tall), w = 40 + size * 10;
          CityMesh.building(pick(x, y), dice, x, y, w, 90 - w, Math.min(240, h), land.grid);
        }
      }
    }
  }

  /** Plant the trees of the parks. */
  static trees(pick, dice, keep) {
    const tree = (x, y, big) => {
      const r = (6.5 + dice.next() * 4) * big, top = (13 + dice.next() * 8) * big;
      Shapes.blob(pick(x, y), 7, x, y, r, 2.6 * big, top, dice.pick(CityMesh.TREES), dice.next() * 6);
    };
    const wet = (x, y) => [...D.PONDS, ...D.LAWNS].some(([px, s, rx, ry]) => ((x - px) / rx) ** 2 + ((y - Geo.y(s)) / ry) ** 2 < 1.12);
    for (const [, s0, s1, x0, x1, through, kind] of D.PARKS) {
      if (kind !== "park") {
        continue;
      }
      const step = (s1 - s0) * D.BLOCK * (x1 - x0) > 900000 ? 50 : 34;
      for (let y = Geo.y(s0) + 26; y < Geo.y(s1) - 22; y += step) {
        if (through.some(t => Math.abs(y - Geo.y(t)) < 24)) {
          continue;
        }
        const [lo, hi] = Roads.parkSpan(x0, x1, Geo.street(y));
        for (let x = lo + 14; x < hi - 14; x += step) {
          const px = x + (dice.next() - 0.5) * step * 0.7, py = y + (dice.next() - 0.5) * step * 0.5;
          if (dice.next() < 0.76 && !wet(px, py) && px > lo + 10 && px < hi - 10) {
            tree(px, py, 1);
          }
        }
      }
    }
    const fields = [...Geo.greens(), ...Geo.lands().filter(land => land.kind === "park")];
    for (const field of fields) {
      const xs = field.pts.map(p => p[0]), ys = field.pts.map(p => p[1]), marsh = field.kind === "marsh";
      for (let y = Math.min(...ys) + 20; y < Math.max(...ys); y += 56) {
        for (let x = Math.min(...xs) + 20; x < Math.max(...xs); x += 56) {
          const px = x + (dice.next() - 0.5) * 36, py = y + (dice.next() - 0.5) * 36;
          if (dice.next() < (marsh ? 0.1 : 0.58) && Geo.inPolygon(px, py, field.pts) && keep.near.dist(px, py) > 30 && !CityMesh.marked(keep, px, py, 20)) {
            tree(px, py, marsh ? 0.7 : 1);
          }
        }
      }
    }
  }

  /** Build the buildings people know, from their parts in city-data.js. */
  static landmarks(pick) {
    for (const mark of D.LANDMARKS) {
      const [ax, ay] = Geo.point(mark.at), off = mark.offset || [0, 0], x = ax + off[0], y = ay + off[1], b = pick(x, y);
      for (const part of mark.parts) {
        if (part[0] === "box") {
          const [, dx, dy, w, d, z0, z1, rot, rgb, mat] = part;
          Shapes.box(b, x + dx, y + dy, w, d, z0, z1, rot, rgb, CityMesh.tint(rgb, 0.3), mat ?? Mat.wall, false, x, y);
        } else if (part[0] === "taper") {
          const [, dx, dy, w0, d0, w1, d1, z0, z1, rot, rgb] = part;
          Shapes.taper(b, x + dx, y + dy, w0, d0, w1, d1, z0, z1, rot, rgb, CityMesh.tint(rgb, 0.3), Mat.glass, false, x, y);
        } else {
          const [, sides, dx, dy, r0, r1, z0, z1, rgb, rot] = part;
          Shapes.gon(b, sides, x + dx, y + dy, r0, r1, z0, z1, rgb, rot ?? 0, Mat.plain, x, y);
        }
      }
    }
  }

  /** Build the bridges: a deck the pickup drives on, towers, and cables or a frame above. */
  static bridges(pick, roads) {
    const C = CityMesh.COLOR, F = Shapes.FIXED;
    for (const bridge of roads.bridges) {
      const P = bridge.nodes.map(i => [roads.x[i], roads.y[i], roads.z[i]]), b = pick(P[0][0], P[0][1]), rgb = bridge.color;
      const cum = [0];
      for (let i = 1; i < P.length; i++) {
        Shapes.beam(b, P[i - 1], P[i], 11, 3, C.road, rgb);
        Shapes.beam(b, [P[i - 1][0], P[i - 1][1], P[i - 1][2] + 0.25], [P[i][0], P[i][1], P[i][2] + 0.25], 0.7, 0.2, C.paint, C.paint);
        cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      }
      const towers = bridge.towers.map((t, i) => (t ? i : -1)).filter(i => i >= 0);
      if (bridge.kind === "plain" || towers.length < 2) {
        continue;
      }
      const hang = bridge.kind === "hang", rise = hang ? 46 : 36, dip = hang ? 7 : 15, [t1, t2] = towers, total = cum[cum.length - 1];
      // a point on the deck, a number of metres from the start, and the way the deck runs there
      const along = u => {
        let i = 1;
        while (i < cum.length - 1 && cum[i] < u) {
          i++;
        }
        const f = (u - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), p = P[i - 1], q = P[i], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        return {x: p[0] + (q[0] - p[0]) * f, y: p[1] + (q[1] - p[1]) * f, z: p[2] + (q[2] - p[2]) * f, nx: -(q[1] - p[1]) / len, ny: (q[0] - p[0]) / len};
      };
      // how high the cable, or the top of the frame, is above the water there
      const high = u => {
        const top = P[t1][2] + rise;
        if (u <= cum[t1]) {
          return 2 + (top - 2) * (u / cum[t1]) ** 1.5;
        }
        if (u >= cum[t2]) {
          return 2 + (top - 2) * ((total - u) / (total - cum[t2])) ** 1.5;
        }
        const f = (u - cum[t1]) / (cum[t2] - cum[t1]);
        return top - (top - P[t1][2] - dip) * 4 * f * (1 - f);
      };
      for (const t of towers) {
        const o = along(cum[t]), top = P[t][2] + rise + 4, w = hang ? 9 : 6;
        for (const side of [-1, 1]) {
          Shapes.box(b, o.x + o.nx * side * 13, o.y + o.ny * side * 13, w, w, -2, top, Math.atan2(o.ny, o.nx), rgb, rgb, Mat.plain, 0, F, F);
        }
        Shapes.beam(b, [o.x - o.nx * 13, o.y - o.ny * 13, top - 3], [o.x + o.nx * 13, o.y + o.ny * 13, top - 3], w / 2, 6, rgb, rgb);
      }
      const steps = Math.max(8, Math.round(total / 45)), cable = hang ? [118, 112, 108] : rgb;
      for (const side of [-1, 1]) {
        let prev = null;
        for (let k = 0; k <= steps; k++) {
          const u = total * k / steps, o = along(u), here = [o.x + o.nx * side * 12, o.y + o.ny * side * 12, Math.max(o.z + 1.5, high(u))];
          if (prev) {
            Shapes.beam(b, prev, here, hang ? 1.2 : 1.7, hang ? 2.4 : 3.4, cable, cable);
          }
          if (k > 0 && k < steps && here[2] - o.z > 6 && (hang ? k % 2 === 0 : true)) {
            Shapes.box(b, here[0], here[1], hang ? 1.1 : 2, hang ? 1.1 : 2, o.z, here[2] - 1, 0, cable, cable, Mat.plain, 0, F, F);
          }
          prev = here;
        }
      }
    }
  }

  /** Build the piers on Manhattan's shores, the ferry landings, and the circle where the pickup waits. */
  static piers(pick, roads) {
    const C = CityMesh.COLOR, F = Shapes.FIXED;
    for (const [side, street, length, shed] of D.PIERS) {
      const y = Geo.y(street), out = side === "west" ? -1 : 1, shore = side === "west" ? Geo.west(street) : Geo.east(street);
      const x = shore + out * (length / 2 - 6), b = pick(x, y);
      Shapes.box(b, x, y, length + 12, 30, -1.5, 0.4, 0, C.pier, C.pier, Mat.plain, 0, F, F);
      if (shed) {
        Shapes.box(b, x + out * 14, y, length - 50, 20, 0.4, 10, 0, C.shed, CityMesh.tint(C.shed, 0.5), Mat.wall, false, x + out * 14, y);
      }
    }
    for (const link of roads.links) {
      if (link.kind === "pier" && !Geo.inManhattan(roads.x[link.a], roads.y[link.a], -200)) {
        const ax = roads.x[link.a], ay = roads.y[link.a], bx = roads.x[link.b], by = roads.y[link.b];
        Shapes.beam(pick(ax, ay), [ax, ay, 0.4], [bx, by, 0.4], 13, 1.9, C.pier, C.pier);
      }
    }
    // a red and cream circle painted on the road in town, where the pickup waits
    const hx = roads.x[roads.home], hy = roads.y[roads.home], b = pick(hx, hy);
    Shapes.gon(b, 28, hx, hy, 8.4, 8.4, 0.05, 0.16, C.red, 0, Mat.plain, F, F);
    Shapes.gon(b, 28, hx, hy, 6.8, 6.8, 0.16, 0.24, C.cream, 0, Mat.plain, F, F);
  }

  /**
   * Build the red pickup from the same shapes the Events tab draws.
   *
   * :param m: The pickup's parts and colours from app.js: BODY, CAB, PANES, NOSE, REAR, RED,
   *     GLASS, TYRE, PLATE, LAMP, TAIL, PAPER. It is 20 long, its nose looks along x.
   * :param cargo: How many saved cards lie in its bed, 0 to 6.
   * :return: Numbers for the graphics card, nine for each corner.
   */
  static truck(m, cargo) {
    const model = new Model(), body = [0, 0, 4], cab = [4, 0, 9], hub = [198, 194, 188];
    for (const face of m.BODY) {
      model.poly(face, m.RED, 0, body);
    }
    for (const face of m.CAB) {
      model.poly(face, m.RED, 0, cab);
    }
    for (const pane of m.PANES) {
      model.poly(pane, m.GLASS, 0.12, cab);
    }
    for (const [quad, rgb] of [...m.NOSE, ...m.REAR]) {
      model.poly(quad, rgb, 0.12, body);
    }
    // the open bed, and the saved cards stacked in it
    model.poly([[-8.7, -4.6, 6.3], [-1, -4.6, 6.3], [-1, 4.6, 6.3], [-8.7, 4.6, 6.3]], [128, 36, 30], 0, body);
    for (let i = 0; i < Math.min(6, cargo); i++) {
      const z = 6.34 + i * 1.05, tint = i % 2 ? 0.9 : 1;
      model.box(-7.9, -1.9, -3.7, 3.7, z, z + 1, m.PAPER.map(v => v * 0.82 * tint), m.PAPER.map(v => v * tint));
    }
    for (const x of [6, -6.2]) {
      for (const side of [-1, 1]) {
        model.drum((a, t, k) => [x + Math.cos(a) * 2.8 * k, side * (5.5 + 1.5 * t), 2.8 + Math.sin(a) * 2.8 * k], [x, side * 6, 2.8], m.TYRE, hub);
      }
    }
    model.drum((a, t, k) => [-10 - 1.5 * t, -1.6 + Math.cos(a) * 2.5 * k, 6.6 + Math.sin(a) * 2.5 * k], [-10.5, -1.6, 6.6], m.TYRE, hub);
    return model.done();
  }

  /**
   * Build the flat ferry that carries the pickup over the water. It is 38 long and 20 wide.
   *
   * :return: Numbers for the graphics card, nine for each corner.
   */
  static ferry() {
    const model = new Model(), C = CityMesh.COLOR, mid = [0, 0, -1];
    const deck = [[-17, -10], [13, -10], [21, 0], [13, 10], [-17, 10]];
    model.poly(deck.map(([x, y]) => [x, y, 0]), [226, 214, 196], 0, [0, 0, -5]);
    for (let i = 0; i < deck.length; i++) {
      const p = deck[i], q = deck[(i + 1) % deck.length];
      model.poly([[p[0], p[1], -1.6], [q[0], q[1], -1.6], [q[0], q[1], 0], [p[0], p[1], 0]], C.cream, 0, mid);
      model.poly([[p[0] * 1.02, p[1] * 1.03, -0.7], [q[0] * 1.02, q[1] * 1.03, -0.7], [q[0] * 1.02, q[1] * 1.03, -0.25], [p[0] * 1.02, p[1] * 1.03, -0.25]], C.red, 0, mid);
    }
    for (const y of [-9.4, 8.6]) {
      model.box(-16, 12, y, y + 0.8, 0, 1.6, C.cream);
    }
    return model.done();
  }
}
