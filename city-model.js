// The rules of the Map tab that need no page: where a place is on the cartoon map, which roads
// exist, and the route the pickup drives from one event's place to the next.
// Nothing here touches the document or WebGL, so tests/city-model.test.mjs runs it in Node.
import {CityData as D} from "./city-data.js";

/**
 * Turns places into the map's own metres, and answers what is land and what is water.
 * The map's x axis runs east from Fifth Avenue and its y axis runs uptown from 42nd Street.
 */
export class Geo {
  /** The shore road's middle is this far in from the shore. */
  static SHORE_IN = 34;

  /** The land around Manhattan with its outline in metres, made on first use. */
  static landList = null;

  /** The green places outside Manhattan with their outline in metres, made on first use. */
  static greenList = null;

  /**
   * Turn a latitude and longitude into the map's metres.
   *
   * :param lat: Degrees north.
   * :param lon: Degrees east (negative in New York).
   * :return: [x, y] in metres.
   */
  static toWorld(lat, lon) {
    const north = (lat - D.ORIGIN.lat) * D.M_LAT, east = (lon - D.ORIGIN.lon) * D.M_LON;
    return [east * D.COS - north * D.SIN, east * D.SIN + north * D.COS];
  }

  /**
   * :param street: A street number. 42 is 42nd Street and 0 is Houston Street.
   * :return: The y of that street in metres.
   */
  static y(street) {
    return (street - 42) * D.BLOCK;
  }

  /**
   * :param y: Metres uptown of 42nd Street.
   * :return: The street number there, with a fraction between two streets.
   */
  static street(y) {
    return y / D.BLOCK + 42;
  }

  /**
   * Read a value from a list of [street, value] rows, on a straight line between two rows.
   *
   * :param rows: The rows, sorted by street.
   * :param s: The street number.
   * :return: The value at that street. Past either end it is the end's value.
   */
  static table(rows, s) {
    if (s <= rows[0][0]) {
      return rows[0][1];
    }
    for (let i = 1; i < rows.length; i++) {
      if (s <= rows[i][0]) {
        const [a, va] = rows[i - 1], [b, vb] = rows[i];
        return va + (vb - va) * (s - a) / (b - a);
      }
    }
    return rows[rows.length - 1][1];
  }

  /** :return: The x of Manhattan's Hudson shore at a street. */
  static west(s) {
    return Geo.table(D.WEST_SHORE, s);
  }

  /** :return: The x of Manhattan's East River shore at a street. */
  static east(s) {
    return Geo.table(D.EAST_SHORE, s);
  }

  /** :return: The x of Broadway at a street. */
  static broadway(s) {
    return Geo.table(D.BROADWAY, s);
  }

  /**
   * Read a place written in any of the three ways city-data.js allows.
   *
   * :param p: [lat, lon], ["g", x or "west" or "east", street] or ["w", x, y].
   * :return: [x, y] in metres.
   */
  static point(p) {
    if (p[0] === "w") {
      return [p[1], p[2]];
    }
    if (p[0] === "g") {
      const s = p[2];
      const x = p[1] === "west" ? Geo.west(s) + Geo.SHORE_IN : p[1] === "east" ? Geo.east(s) - Geo.SHORE_IN : p[1];
      return [x, Geo.y(s)];
    }
    return Geo.toWorld(p[0], p[1]);
  }

  /**
   * :param x: Metres east of Fifth Avenue.
   * :param y: Metres uptown of 42nd Street.
   * :param margin: Metres the point must be in from the shore. Negative allows the water's edge.
   * :return: True if the point is on Manhattan.
   */
  static inManhattan(x, y, margin = 0) {
    const s = Geo.street(y);
    if (s < D.WEST_SHORE[0][0] || s > D.WEST_SHORE[D.WEST_SHORE.length - 1][0]) {
      return false;
    }
    return x > Geo.west(s) + margin && x < Geo.east(s) - margin;
  }

  /**
   * :param x: The point's x.
   * :param y: The point's y.
   * :param pts: The outline as [x, y] points.
   * :return: True if the point is inside the outline.
   */
  static inPolygon(x, y, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  }

  /** :return: The land around Manhattan, each with pts, its outline in metres. */
  static lands() {
    Geo.landList ??= D.LANDS.map(land => ({...land, pts: land.points.map(Geo.point)}));
    return Geo.landList;
  }

  /** :return: The green places outside Manhattan, each with pts, its outline in metres. */
  static greens() {
    Geo.greenList ??= D.GREENS.map(green => ({...green, pts: green.points.map(Geo.point)}));
    return Geo.greenList;
  }

  /**
   * :param x: The point's x.
   * :param y: The point's y.
   * :return: The name of the land the point is on, "Manhattan" included, or "" for water.
   */
  static landOf(x, y) {
    if (Geo.inManhattan(x, y)) {
      return "Manhattan";
    }
    for (const land of Geo.lands()) {
      if (Geo.inPolygon(x, y, land.pts)) {
        return land.name;
      }
    }
    // A pier or a waterfront door can sit a few steps past the hand-drawn shore.
    return Geo.inManhattan(x, y, -160) ? "Manhattan" : "";
  }

  /**
   * The nearest point of a road piece to a point.
   *
   * :return: [distance, how far along the piece from 0 to 1].
   */
  static toSegment(x, y, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    return [Math.hypot(x - ax - dx * t, y - ay - dy * t), t];
  }
}

/**
 * Reads the place an event gives, as the host wrote it, and says where that is on the map.
 * A place can be on the map ("road"), online, in New York with no address posted ("city"),
 * or somewhere this map does not show ("away"). It never guesses a door it does not know.
 */
export class Places {
  /** Answers already worked out, by the place text. */
  static memo = new Map();

  /** A place that names one of these is not read as a Manhattan street address. */
  static OUTER = /brooklyn|queens|bronx|staten island|jersey|hoboken|long island city|astoria|\bnj\b/;

  static ONLINE = /^(online|virtual|remote|zoom|livestream|webinar)\b/;

  static CITY = /^(all over |around |across )?(new york city|new york|nyc|manhattan)\b|^(tba|tbd|to be announced|address|place|location)\b|\baddress (after|upon|on|is|shared|sent|shown|given)\b|\bafter (you |your )?(register|registration|approval|rsvp|sign)|\bnot posted\b/;

  /** The avenue names of AVENUES, to find anywhere in a text. Made on first use. */
  static anywhere = null;

  /** How good an answer is, when a place gives a choice such as "online, or 368 9th Ave". */
  static RANK = {away: 1, online: 2, city: 3, area: 4, door: 5};

  /**
   * Avenue addresses: [the avenue's name, its x, how the house number gives the cross street].
   * These are the old "Manhattan address" rules that New Yorkers used before phones had maps.
   */
  static AVENUES = [
    [/^(avenue|ave) a\b/, 1284, n => n / 20 + 3],
    [/^(avenue|ave) b\b/, 1505, n => n / 20 + 3],
    [/^(avenue|ave) c\b/, 1726, n => n / 20 + 3],
    [/^(avenue|ave) d\b/, 1947, n => n / 20 + 3],
    [/^(1st|first) ave/, 1067, n => n / 20 + 3],
    [/^(2nd|second) ave/, 838, n => n / 20 + 3],
    [/^(3rd|third) ave/, 622, n => n / 20 + 10],
    [/^(4th|fourth) ave/, 311, n => n / 20 + 8],
    [/^(5th|fifth) ave/, 0, n => (n < 200 ? n / 20 + 13 : n < 400 ? n / 20 + 16 : n < 600 ? n / 20 + 18
      : n < 775 ? n / 20 + 20 : n < 1286 ? n / 10 - 18 : n < 1500 ? n / 20 + 45 : n / 20 + 24)],
    [/^(6th|sixth) ave|^(avenue|ave) of the americas/, -311, n => n / 20 - 12],
    [/^(7th|seventh) ave/, -585, n => (n > 1800 ? n / 20 + 20 : n / 20 + 12)],
    [/^(8th|eighth) ave/, -859, n => n / 20 + 10],
    [/^(9th|ninth) ave/, -1133, n => n / 20 + 13],
    [/^(10th|tenth) ave/, -1407, n => n / 20 + 14],
    [/^(11th|eleventh) ave/, -1681, n => n / 20 + 15],
    [/^park ave(nue)? (s|south)\b/, 311, n => n / 20 + 8],
    [/^park ave/, 311, n => n / 20 + 35],
    [/^madison ave/, 155, n => n / 20 + 26],
    [/^lex(ington)? ave/, 467, n => n / 20 + 22],
    [/^york ave/, 1284, n => n / 20 + 4],
    [/^amsterdam ave/, -1407, n => n / 20 + 60],
    [/^columbus ave/, -1133, n => n / 20 + 60],
    [/^west end ave/, -1681, n => n / 20 + 60],
    [/^central park w(est)?\b/, -859, n => n / 10 + 60],
    [/^(lenox ave|malcolm x)/, -311, n => n / 20 + 110],
    [/^broadway\b/, null, n => (n < 754 ? -34 + n / 754 * 42 : n < 858 ? n / 20 - 29 : n < 958 ? n / 20 - 25 : n / 20 - 31)],
  ];

  /**
   * Say where a place is.
   *
   * :param text: The place as the event gives it, for example "Civic Hall, 124 E 14th St".
   * :return: {kind: "road", x, y, exact} for a place on the map (exact is false when only the
   *     part of town is known), or {kind: "online"}, {kind: "city"} or {kind: "away"}.
   */
  static resolve(text) {
    const key = String(text ?? "").trim();
    if (!Places.memo.has(key)) {
      // "A, or B" offers a choice: take the answer that puts the event on the map, if any does.
      const answers = [key, ...key.split(/,?\s+or\s+/i)].map(Places.one);
      let best = answers[0];
      for (const answer of answers) {
        if (Places.rank(answer) > Places.rank(best)) {
          best = answer;
        }
      }
      Places.memo.set(key, best);
    }
    return Places.memo.get(key);
  }

  /** :return: How good an answer is, as a number. */
  static rank(answer) {
    return Places.RANK[answer.kind === "road" ? answer.exact ? "door" : "area" : answer.kind];
  }

  /**
   * Read one place with no "or" in it.
   *
   * :param part: The place text.
   * :return: The answer, as resolve() gives it.
   */
  static one(part) {
    const t = String(part).toLowerCase().replace(/[’`]/g, "'").replace(/\./g, "").replace(/\s+/g, " ").trim();
    if (!t) {
      return {kind: "city"};
    }
    if (Places.ONLINE.test(t)) {
      return {kind: "online"};
    }
    for (const [words, place] of D.SPOTS) {
      if (words.test(t)) {
        const [x, y] = Geo.point(place);
        return {kind: "road", x, y, exact: true};
      }
    }
    if (D.ELSEWHERE.test(t)) {
      return {kind: "away"};
    }
    if (!Places.OUTER.test(t)) {
      const at = Places.street(t) || Places.avenue(t);
      if (at) {
        return {kind: "road", x: at[0], y: at[1], exact: true};
      }
      const corner = Places.corner(t);
      if (corner) {
        return {kind: "road", x: corner[0], y: corner[1], exact: !/\b(near|around|by|off)\b/.test(t)};
      }
    }
    for (const [words, place] of D.AREAS) {
      if (words.test(t)) {
        const [x, y] = Geo.point(place);
        return {kind: "road", x, y, exact: false};
      }
    }
    return {kind: Places.CITY.test(t) ? "city" : "away"};
  }

  /**
   * Read an address on a numbered Manhattan street, such as "121 e 27th st".
   *
   * :param t: The place in small letters.
   * :return: [x, y], or null if the text holds no such address.
   */
  static street(t) {
    const m = /(\d+) ?-? ?[a-z]? (e|w|east|west) (\d+)(?:st|nd|rd|th)? (?:st|street)\b/.exec(t);
    if (!m) {
      return null;
    }
    const n = +m[1], st = +m[3], mix = (a, b, f) => a + (b - a) * Math.max(0, Math.min(1, f));
    let x;
    if (m[2][0] === "e") {
      if (st < 8) {
        // Below 8th Street the east side counts from Third Avenue.
        x = n < 60 ? mix(622, 838, n / 60) : n < 100 ? mix(838, 1067, (n - 60) / 40) : n < 150 ? mix(1067, 1284, (n - 100) / 50)
          : n < 200 ? mix(1284, 1505, (n - 150) / 50) : mix(1505, 1726, (n - 200) / 100);
      } else {
        x = n < 50 ? mix(0, 155, n / 50) : n < 100 ? mix(155, 311, (n - 50) / 50) : n < 140 ? mix(311, 467, (n - 100) / 40)
          : n < 200 ? mix(467, 622, (n - 140) / 60) : n < 300 ? mix(622, 838, (n - 200) / 100)
            : n < 400 ? mix(838, 1067, (n - 300) / 100) : n < 500 ? mix(1067, 1284, (n - 400) / 100) : mix(1284, 1505, (n - 500) / 100);
      }
    } else {
      // West of Central Park the numbers start at Central Park West, not at Fifth Avenue.
      const lines = st >= 60 ? [-859, -1133, -1407, -1681, -1955] : [0, -311, -585, -859, -1133, -1407, -1681, -1955];
      const i = Math.min(lines.length - 2, Math.floor(n / 100));
      x = mix(lines[i], lines[i + 1], (n - i * 100) / 100);
    }
    const y = Geo.y(st) + (n % 2 ? 14 : -14);
    return Geo.inManhattan(x, y, 20) ? [x, y] : null;
  }

  /**
   * Read a street corner in Manhattan, such as "8th ave near 36th st".
   *
   * :param t: The place in small letters.
   * :return: [x, y], or null if the text names no avenue and numbered street.
   */
  static corner(t) {
    const st = /\b(\d+)(?:st|nd|rd|th) (?:st|street)\b/.exec(t);
    if (!st) {
      return null;
    }
    Places.anywhere ??= Places.AVENUES.map(([name, line]) => [new RegExp(name.source.replace(/\^/g, "\\b")), line]);
    for (const [name, line] of Places.anywhere) {
      if (name.test(t)) {
        const s = +st[1], x = (line ?? Geo.broadway(s)) + 22, y = Geo.y(s) + 16;
        return Geo.inManhattan(x, y, 20) ? [x, y] : null;
      }
    }
    return null;
  }

  /**
   * Read an address on a Manhattan avenue, such as "1250 broadway" or "215 park ave s".
   *
   * :param t: The place in small letters.
   * :return: [x, y], or null if the text holds no such address.
   */
  static avenue(t) {
    for (const m of t.matchAll(/(\d+) ([a-z0-9 ']+)/g)) {
      const n = +m[1];
      for (const [name, line, cross] of Places.AVENUES) {
        if (!name.test(m[2])) {
          continue;
        }
        const st = Math.floor(cross(n)), x = (line ?? Geo.broadway(st)) + (n % 2 ? 22 : -22), y = Geo.y(st) + 30;
        if (Geo.inManhattan(x, y, 20)) {
          return [x, y];
        }
      }
    }
    return null;
  }
}

/**
 * A small binary heap: the cheapest entry comes out first.
 */
class Heap {
  constructor() {
    this.keys = [];
    this.values = [];
  }

  get size() {
    return this.keys.length;
  }

  /**
   * :param key: The entry's cost.
   * :param value: The entry.
   */
  push(key, value) {
    const {keys, values} = this;
    let i = keys.length;
    keys.push(key);
    values.push(value);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (keys[up] <= key) {
        break;
      }
      keys[i] = keys[up];
      values[i] = values[up];
      i = up;
    }
    keys[i] = key;
    values[i] = value;
  }

  /**
   * Take the cheapest entry out.
   *
   * :return: [its cost, the entry].
   */
  pop() {
    const {keys, values} = this, top = [keys[0], values[0]], key = keys.pop(), value = values.pop(), n = keys.length;
    if (n) {
      let i = 0;
      for (;;) {
        let down = 2 * i + 1;
        if (down >= n) {
          break;
        }
        if (down + 1 < n && keys[down + 1] < keys[down]) {
          down++;
        }
        if (keys[down] >= key) {
          break;
        }
        keys[i] = keys[down];
        values[i] = values[down];
        i = down;
      }
      keys[i] = key;
      values[i] = value;
    }
    return top;
  }
}

/**
 * The roads of the cartoon map: Manhattan's street grid, the main roads around it, the bridges
 * and the ferries. It gives every place a stop at the curb and finds the way between stops.
 */
export class Roads {
  /** How slow each kind of road is. A route prefers avenues and the wide streets. */
  static WEIGHT = {st: 1.5, main: 1, av: 1, shore: 1.15, rd: 1, spur: 1.7, bridge: 1.05, pier: 2, ferry: 2.4};

  /** The kinds in a fixed order, so a kind can be kept as a small number. */
  static KINDS = Object.keys(Roads.WEIGHT);

  /** A stop can be put on these kinds of road. */
  static DRIVE = new Set(["st", "main", "av", "shore", "rd"]);

  /** What one turn costs, in metres. It keeps a route from zigzagging across the grid. */
  static TURN = 140;

  constructor() {
    /** The corners: x, y and height of each. */
    this.x = [];
    this.y = [];
    this.z = [];
    /** How many road pieces meet at each corner. */
    this.deg = [];
    /** The road pieces: {a, b, kind, half, name, land, doors}. half is half the road's width. */
    this.links = [];
    /** Manhattan's avenues: {name, kind, from, to, half, at(street), nodes}. */
    this.lines = [];
    /** Manhattan's corners on each street, west to east: street -> [{x, node, lines}]. */
    this.rows = new Map();
    this.bridges = [];
    this.ferries = [];
    /** The stops made so far, and the stop of each place text (null when it has none). */
    this.stops = [];
    this.spots = new Map();
    this.arcs = null;
    this.manhattan();
    /** Corners from this number on are outside Manhattan's grid. */
    this.outerFrom = this.x.length;
    this.outer();
    this.crossings();
  }

  /** Add a corner. :return: Its number. */
  node(x, y, z = 0) {
    this.x.push(x);
    this.y.push(y);
    this.z.push(z);
    this.deg.push(0);
    return this.x.length - 1;
  }

  /**
   * Add a road piece between two corners.
   *
   * :param kind: One of Roads.KINDS.
   * :param half: Half the road's width in metres.
   * :param land: The land it is on. Worked out from its middle when left out.
   * :return: The road piece, or null when both ends are the same corner.
   */
  link(a, b, kind, half, name = "", land = undefined) {
    if (a === b) {
      return null;
    }
    const mx = (this.x[a] + this.x[b]) / 2, my = (this.y[a] + this.y[b]) / 2;
    const link = {a, b, kind, half, name, land: land ?? Geo.landOf(mx, my), doors: []};
    this.links.push(link);
    this.deg[a]++;
    this.deg[b]++;
    this.arcs = null;
    return link;
  }

  /**
   * :param x: Metres east of Fifth Avenue.
   * :param s: The street number, with a fraction between streets.
   * :param street: The street an east-west road piece runs on, if it is one. The streets that
   *     cross a park are let through.
   * :return: True if a park or a big single lot covers that spot.
   */
  static parked(x, s, street = undefined) {
    for (const [, s0, s1, x0, x1, through] of D.PARKS) {
      if (s <= s0 + 0.05 || s >= s1 - 0.05 || (street !== undefined && through.includes(street))) {
        continue;
      }
      const [lo, hi] = Roads.parkSpan(x0, x1, s);
      if (x > lo + 5 && x < hi - 5) {
        return true;
      }
    }
    return false;
  }

  /** :return: [west x, east x] of a park at a street, cut at the shore roads. */
  static parkSpan(x0, x1, s) {
    return [Math.max(x0, Geo.west(s) + 52), Math.min(x1, Geo.east(s) - 52)];
  }

  /** Build Manhattan: a corner where each avenue meets each street, and the pieces between. */
  manhattan() {
    const [first, last] = D.STREETS, lines = this.lines;
    lines.push({name: "West Side Highway", kind: "west", from: first, to: last, half: 13, at: s => Geo.west(s) + Geo.SHORE_IN});
    for (const [name, x, from, to] of D.AVENUES) {
      lines.push({name, kind: "ave", from, to, half: 15, at: () => x});
    }
    lines.push({name: "Broadway", kind: "bway", from: -35, to: last, half: 13, at: Geo.broadway});
    lines.push({name: "FDR Drive", kind: "east", from: first, to: last, half: 13, at: s => Geo.east(s) - Geo.SHORE_IN});
    for (const line of lines) {
      line.nodes = new Map();
    }
    for (let s = first; s <= last; s++) {
      const y = Geo.y(s), lo = Geo.west(s), hi = Geo.east(s), here = [];
      lines.forEach((line, i) => {
        if (s < line.from || s > line.to) {
          return;
        }
        const x = line.at(s), shore = line.kind === "west" || line.kind === "east";
        if ((!shore && (x < lo + 110 || x > hi - 110)) || (line.kind === "east" && hi - lo < 160)) {
          return;
        }
        here.push({x, i});
      });
      here.sort((a, b) => a.x - b.x);
      const row = [];
      for (const item of here) {
        const prev = row[row.length - 1];
        if (prev && item.x - prev.x < 14) {
          // Two avenues cross here, for example Broadway and Fifth Avenue at 23rd Street.
          lines[item.i].nodes.set(s, prev.node);
          prev.lines.push(item.i);
          continue;
        }
        const node = this.node(item.x, y, 0);
        lines[item.i].nodes.set(s, node);
        row.push({x: item.x, node, lines: [item.i]});
      }
      this.rows.set(s, row);
      const major = D.MAJOR_STREETS.includes(s);
      for (let i = 1; i < row.length; i++) {
        const a = row[i - 1], b = row[i];
        if (Roads.parked(a.x, s, s) || Roads.parked(b.x, s, s) || Roads.parked((a.x + b.x) / 2, s, s)) {
          continue;
        }
        this.link(a.node, b.node, major ? "main" : "st", major ? 14 : 10, "", "Manhattan");
      }
    }
    for (const line of lines) {
      for (let s = Math.max(first, line.from); s < Math.min(last, line.to); s++) {
        const a = line.nodes.get(s), b = line.nodes.get(s + 1);
        if (a === undefined || b === undefined || a === b) {
          continue;
        }
        const xa = this.x[a], xb = this.x[b];
        if (Roads.parked(xa, s) || Roads.parked(xb, s + 1) || Roads.parked((xa + xb) / 2, s + 0.5)) {
          continue;
        }
        this.link(a, b, line.kind === "ave" || line.kind === "bway" ? "av" : "shore", line.half, line.name, "Manhattan");
      }
    }
    // The two shore roads meet at the tip of the island.
    const tip = this.rows.get(first);
    this.link(tip[0].node, tip[tip.length - 1].node, "shore", 13, "Battery Place", "Manhattan");
    this.manhattanTo = this.x.length;
  }

  /**
   * :return: The nearest corner at most tol metres away among the corners from a number on,
   *     or undefined.
   */
  near(x, y, tol, from) {
    let best, bestD = tol;
    for (let i = from; i < this.x.length; i++) {
      const d = Math.hypot(this.x[i] - x, this.y[i] - y);
      if (d <= bestD) {
        best = i;
        bestD = d;
      }
    }
    return best;
  }

  /** Build the main roads outside Manhattan. Roads that share a point meet there. */
  outer() {
    for (const road of D.ROADS) {
      let prev = -1;
      for (const p of road.points) {
        const [x, y] = Geo.point(p), node = this.near(x, y, 25, this.outerFrom) ?? this.node(x, y, 0);
        if (prev >= 0) {
          this.link(prev, node, "rd", 12, road.name);
        }
        prev = node;
      }
    }
  }

  /**
   * :return: The corner where a bridge or a ferry meets the roads: the nearest Manhattan corner
   *     with a road, or the corner of a main road outside Manhattan, made if there is none.
   */
  anchor(x, y) {
    if (Geo.inManhattan(x, y, -40)) {
      let best = 0, bestD = Infinity;
      for (let i = 0; i < this.manhattanTo; i++) {
        const d = Math.hypot(this.x[i] - x, this.y[i] - y);
        if (d < bestD && this.deg[i] > 1) {
          best = i;
          bestD = d;
        }
      }
      return best;
    }
    return this.near(x, y, 30, this.outerFrom) ?? this.node(x, y, 0);
  }

  /** Build the bridges and the ferries, and find the corner in town where the pickup waits. */
  crossings() {
    for (const bridge of D.BRIDGES) {
      const pts = bridge.points.map(p => {
        const own = p[0] === "w", [x, y] = Geo.point(own ? p : [p[0], p[1]]);
        return {x, y, z: p[own ? 3 : 2], tower: !!p[own ? 4 : 3]};
      });
      const nodes = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? this.anchor(p.x, p.y) : this.node(p.x, p.y, p.z)));
      for (let i = 1; i < nodes.length; i++) {
        this.link(nodes[i - 1], nodes[i], "bridge", 11, bridge.name, "");
      }
      this.bridges.push({name: bridge.name, kind: bridge.kind, color: bridge.color, nodes, towers: pts.map(p => p.tower)});
    }
    for (const ferry of D.FERRIES) {
      const side = ferry.from[1], a = this.lines.find(line => line.kind === side).nodes.get(ferry.from[2]);
      const a2 = this.node(this.x[a] + (side === "west" ? -120 : 120), this.y[a], 0);
      const [bx, by] = Geo.point(ferry.to), b = this.anchor(bx, by);
      const reach = 90 / Math.hypot(this.x[a2] - bx, this.y[a2] - by);
      const b2 = this.node(bx + (this.x[a2] - bx) * reach, by + (this.y[a2] - by) * reach, 0);
      this.link(a, a2, "pier", 9, ferry.name, "");
      this.link(a2, b2, "ferry", 9, ferry.name, "");
      this.link(b2, b, "pier", 9, ferry.name, "");
      this.ferries.push({name: ferry.name, a, a2, b2, b});
    }
    /** The street corner in town where the pickup waits. Every drive starts and ends here. */
    this.home = this.lines.find(line => line.name === D.HOME.avenue).nodes.get(D.HOME.street);
  }

  /**
   * The stop for a place, made the first time the place is asked for.
   *
   * :param text: The place as the event gives it.
   * :return: The stop {id, node, x, y, land, spur, texts}, or null when the place is not on
   *     the map or no road goes there. node is where the pickup parks; x and y are where the
   *     pin stands; texts maps each place text at this stop to whether its door is known.
   */
  place(text) {
    const key = String(text ?? "").trim();
    if (!this.spots.has(key)) {
      const where = Places.resolve(key);
      let stop = null;
      if (where.kind === "road") {
        // Two names for one door, such as two venues at 124 E 14th St, share a stop.
        stop = this.stops.find(s => Math.hypot(s.rx - where.x, s.ry - where.y) < 45) || this.door(where.x, where.y);
        if (stop) {
          stop.texts.set(key, where.exact);
        }
      }
      this.spots.set(key, stop);
    }
    return this.spots.get(key);
  }

  /**
   * Make a stop at the curb nearest to a point.
   *
   * :param x: The place's x.
   * :param y: The place's y.
   * :return: The stop, or null when the point is in the water or no road is on its land.
   */
  door(x, y) {
    const land = Geo.landOf(x, y);
    if (!land) {
      return null;
    }
    let best = null;
    for (const link of this.links) {
      if (!Roads.DRIVE.has(link.kind) || link.land !== land) {
        continue;
      }
      const [d, t] = Geo.toSegment(x, y, this.x[link.a], this.y[link.a], this.x[link.b], this.y[link.b]);
      if (!best || d < best.d) {
        best = {d, t, link};
      }
    }
    let node, half = 8, ux = 1, uy = 0;
    if (best && best.d < 2500) {
      const {link} = best, ax = this.x[link.a], ay = this.y[link.a], dx = this.x[link.b] - ax, dy = this.y[link.b] - ay;
      const len = Math.hypot(dx, dy), edge = len > 70 ? 28 / len : 0.5;
      // The door is kept clear of the street corners at both ends of the block.
      const t = Math.max(edge, Math.min(1 - edge, best.t));
      node = this.node(ax + dx * t, ay + dy * t, 0);
      link.doors.push({t, node});
      this.arcs = null;
      half = link.half;
      ux = dx / len;
      uy = dy / len;
    } else {
      // An island with no road of its own: the stop hangs on the ferry landing.
      let bestD = 2500;
      for (let i = this.outerFrom; i < this.x.length; i++) {
        const d = Math.hypot(this.x[i] - x, this.y[i] - y);
        if (d < bestD && Geo.landOf(this.x[i], this.y[i]) === land) {
          node = i;
          bestD = d;
        }
      }
      if (node === undefined) {
        return null;
      }
    }
    const qx = this.x[node], qy = this.y[node], dx = x - qx, dy = y - qy, off = Math.hypot(dx, dy);
    const stop = {id: this.stops.length + 1, node, x, y, rx: x, ry: y, land, spur: false, texts: new Map()};
    if (off > 75) {
      // Far from the road: a side street leads to the door, and the pickup stops just short of it.
      stop.node = this.node(x - dx / off * 18, y - dy / off * 18, 0);
      this.link(node, stop.node, "spur", 8, "", land);
      stop.spur = true;
    } else {
      // On the sidewalk beside the road, on the side where the place is.
      const side = (ux * dy - uy * dx) >= 0 ? 1 : -1;
      stop.x = qx - uy * side * (half + 3);
      stop.y = qy + ux * side * (half + 3);
    }
    this.stops.push(stop);
    return stop;
  }

  /** Turn the road pieces into one-way steps for the route search. A door splits its piece. */
  seal() {
    const to = [], from = [], len = [], cost = [], dir = [], kind = [], out = this.x.map(() => []);
    const arc = (a, b, link) => {
      const dx = this.x[b] - this.x[a], dy = this.y[b] - this.y[a], l = Math.hypot(dx, dy);
      out[a].push(to.length);
      to.push(b);
      from.push(a);
      len.push(l);
      cost.push(l * Roads.WEIGHT[link.kind] + (link.kind === "ferry" ? 500 : 0));
      dir.push(Math.atan2(dy, dx));
      kind.push(Roads.KINDS.indexOf(link.kind));
    };
    for (const link of this.links) {
      const chain = [link.a, ...link.doors.sort((p, q) => p.t - q.t).map(door => door.node), link.b];
      for (let i = 1; i < chain.length; i++) {
        arc(chain[i - 1], chain[i], link);
        arc(chain[i], chain[i - 1], link);
      }
    }
    this.arcs = {to, from, len, cost, dir, kind, out};
  }

  /**
   * Find the way between two corners. A turn costs extra, so the way runs straight where it can.
   *
   * :param a: The corner to start at.
   * :param b: The corner to reach.
   * :return: {pts, kinds}: the corners on the way as [x, y, z], and the kind of road between
   *     each two. null when no road joins the two corners.
   */
  route(a, b) {
    if (!this.arcs) {
      this.seal();
    }
    const {to, from, cost, dir, kind, out} = this.arcs, n = to.length;
    const at = i => [this.x[i], this.y[i], this.z[i]];
    if (a === b) {
      return {pts: [at(a)], kinds: []};
    }
    const dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), heap = new Heap();
    const tx = this.x[b], ty = this.y[b], left = i => Math.hypot(this.x[i] - tx, this.y[i] - ty);
    for (const e of out[a]) {
      dist[e] = cost[e];
      heap.push(dist[e] + left(to[e]), e);
    }
    let end = -1;
    while (heap.size) {
      const [key, e] = heap.pop(), v = to[e];
      if (key > dist[e] + left(v) + 1e-6) {
        continue;
      }
      if (v === b) {
        end = e;
        break;
      }
      const next = out[v];
      for (const g of next) {
        if (to[g] === from[e] && next.length > 1) {
          continue;
        }
        let turn = Math.abs(dir[g] - dir[e]);
        if (turn > Math.PI) {
          turn = 2 * Math.PI - turn;
        }
        const d = dist[e] + cost[g] + (turn > 0.6 ? Roads.TURN : 0);
        if (d < dist[g]) {
          dist[g] = d;
          prev[g] = e;
          heap.push(d + left(to[g]), g);
        }
      }
    }
    if (end < 0) {
      return null;
    }
    const steps = [];
    for (let e = end; e >= 0; e = prev[e]) {
      steps.push(e);
    }
    steps.reverse();
    return {pts: [at(a), ...steps.map(e => at(to[e]))], kinds: steps.map(e => kind[e])};
  }
}

/**
 * The drive: which stops the pickup makes for a list of events, in what order, and the path
 * it follows on the roads from its start in town to every stop and back.
 */
export class Tour {
  /** A corner of the path is rounded with at most this radius, in metres. */
  static CURVE = 18;

  /**
   * Plan the drive for a list of events.
   *
   * :param events: The events to show. Each has id, w (the place), s and e (start and end).
   * :param roads: The Roads of the map.
   * :return: {stops, off, path, legs, length, key}. stops are in the order of each place's
   *     first event: {id, node, x, y, land, texts, events}. off holds the events with no place
   *     on the map as {e, why}, why being "online", "city" or "away". path is the line the
   *     pickup follows: x, y, z, cum (metres from the start) and kind of each point. legs[i] is
   *     the piece from stop i to stop i + 1, counting the start as stop 0 and as the last stop:
   *     {from, to, len} in metres along the path, {i0, i1} its first and last point of the
   *     path, and span, the straight distance between its two ends.
   */
  static plan(events, roads) {
    const found = new Map(), off = [], order = (a, b) => (a.s < b.s ? -1 : a.s > b.s ? 1 : a.n < b.n ? -1 : a.n > b.n ? 1 : 0);
    for (const e of [...events].sort(order)) {
      const stop = roads.place(e.w);
      if (!stop) {
        const kind = Places.resolve(e.w).kind;
        off.push({e, why: kind === "road" ? "away" : kind});
        continue;
      }
      if (!found.has(stop)) {
        found.set(stop, []);
      }
      found.get(stop).push(e);
    }
    const rank = {city: 0, online: 1, away: 2};
    off.sort((a, b) => rank[a.why] - rank[b.why] || order(a.e, b.e));
    const stops = [...found].map(([stop, list]) => ({...stop, events: list})).sort((a, b) => order(a.events[0], b.events[0]));
    const corners = [roads.home, ...stops.map(stop => stop.node), roads.home];
    const x = [], y = [], z = [], kind = [], marks = [0];
    const add = (p, k) => {
      const n = x.length;
      if (n && Math.hypot(p[0] - x[n - 1], p[1] - y[n - 1]) < 0.01) {
        return;
      }
      x.push(p[0]);
      y.push(p[1]);
      z.push(p[2]);
      if (n) {
        kind.push(k);
      }
    };
    add([roads.x[roads.home], roads.y[roads.home], roads.z[roads.home]], 0);
    for (let i = 1; i < corners.length && stops.length; i++) {
      const way = roads.route(corners[i - 1], corners[i]) || Tour.straight(roads, corners[i - 1], corners[i]);
      const [pts, kinds] = Tour.smooth(way.pts, way.kinds);
      for (let j = 1; j < pts.length; j++) {
        add(pts[j], kinds[j - 1]);
      }
      marks.push(x.length - 1);
    }
    const cum = new Float32Array(x.length);
    for (let i = 1; i < x.length; i++) {
      cum[i] = cum[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
    }
    const legs = [];
    for (let i = 1; i < marks.length; i++) {
      const a = marks[i - 1], b = marks[i];
      legs.push({from: cum[a], to: cum[b], len: cum[b] - cum[a], i0: a, i1: b, span: Math.hypot(x[b] - x[a], y[b] - y[a])});
    }
    return {
      stops, off, legs,
      path: {x: Float32Array.from(x), y: Float32Array.from(y), z: Float32Array.from(z), cum, kind: Uint8Array.from(kind)},
      length: cum.length ? cum[cum.length - 1] : 0,
      key: events.map(e => e.id).join(" "),
    };
  }

  /** :return: A straight way between two corners, for the case that no road joins them. */
  static straight(roads, a, b) {
    return {pts: [a, b].map(i => [roads.x[i], roads.y[i], roads.z[i]]), kinds: [Roads.KINDS.indexOf("spur")]};
  }

  /**
   * Round the corners of a way, so the pickup turns instead of jumping.
   *
   * :param pts: The corners as [x, y, z].
   * :param kinds: The kind of road between each two corners.
   * :return: [points, kinds] of the rounded way.
   */
  static smooth(pts, kinds) {
    const out = [pts[0]], outK = [];
    for (let i = 1; i < pts.length - 1; i++) {
      const p0 = pts[i - 1], p = pts[i], p1 = pts[i + 1], k = kinds[i - 1];
      const la = Math.hypot(p[0] - p0[0], p[1] - p0[1]), lb = Math.hypot(p1[0] - p[0], p1[1] - p[1]);
      const ux = (p[0] - p0[0]) / (la || 1), uy = (p[1] - p0[1]) / (la || 1);
      const vx = (p1[0] - p[0]) / (lb || 1), vy = (p1[1] - p[1]) / (lb || 1);
      const r = Math.min(Tour.CURVE, la * 0.45, lb * 0.45);
      if (r < 3 || ux * vx + uy * vy > 0.985) {
        out.push(p);
        outK.push(k);
        continue;
      }
      const a = [p[0] - ux * r, p[1] - uy * r, p[2]], b = [p[0] + vx * r, p[1] + vy * r, p[2]];
      out.push(a);
      outK.push(k);
      for (const t of [0.25, 0.5, 0.75]) {
        const m = 1 - t;
        out.push([m * m * a[0] + 2 * m * t * p[0] + t * t * b[0], m * m * a[1] + 2 * m * t * p[1] + t * t * b[1], p[2]]);
        outK.push(k);
      }
      out.push(b);
      outK.push(k);
    }
    if (pts.length > 1) {
      out.push(pts[pts.length - 1]);
      outK.push(kinds[kinds.length - 1]);
    }
    return [out, outK];
  }

  /**
   * Where the pickup is after a number of metres along the path.
   *
   * :param tour: The plan from Tour.plan().
   * :param d: Metres from the start of the path.
   * :return: {x, y, z, heading, slope, kind}: the spot, the way it faces as an angle from the x
   *     axis, how steeply the road climbs, and the kind of road as a name from Roads.KINDS.
   */
  static pose(tour, d) {
    const {x, y, z, cum, kind} = tour.path, n = cum.length;
    if (n < 2) {
      return {x: x[0], y: y[0], z: z[0], heading: 0, slope: 0, kind: "av"};
    }
    const at = Math.max(0, Math.min(cum[n - 1], d));
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= at) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    const span = cum[lo + 1] - cum[lo] || 1, t = (at - cum[lo]) / span;
    return {
      x: x[lo] + (x[lo + 1] - x[lo]) * t, y: y[lo] + (y[lo + 1] - y[lo]) * t, z: z[lo] + (z[lo + 1] - z[lo]) * t,
      heading: Math.atan2(y[lo + 1] - y[lo], x[lo + 1] - x[lo]), slope: (z[lo + 1] - z[lo]) / span, kind: Roads.KINDS[kind[lo]],
    };
  }
}
