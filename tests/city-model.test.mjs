// Tests for the Map tab's model: where a place is on the cartoon map, which roads the
// pickup takes, and what shapes the city is built from.
// Run from the site folder:  node --test tests/city-model.test.mjs
// These run in Node with no browser: the model touches no document and no graphics card.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ev } from "../events-core.js";
import { CityData } from "../city-data.js";
import { Geo, Places, Roads, Tour } from "../city-model.js";
import { CityMesh } from "../city-mesh.js";

// A fixed "now" in New York time, so the answers do not change with the clock.
const NOW = "2026-12-23T12:00";

// One set of roads for every test, with a stop for every place on the list, as the page does.
const roads = new Roads();
for (const event of ev) {
  roads.place(event.w);
}
const coming = ev.filter(event => event.e >= NOW);
const tour = Tour.plan(coming, roads);

test("the map's measure starts at Fifth Avenue and 42nd Street", () => {
  const [x, y] = Geo.toWorld(CityData.ORIGIN.lat, CityData.ORIGIN.lon);
  assert.ok(Math.hypot(x, y) < 0.001);
  assert.equal(Geo.y(42), 0);
  assert.ok(Math.abs(Geo.street(Geo.y(57)) - 57) < 1e-9);
  // Columbus Circle is where Eighth Avenue meets 59th Street.
  const [cx, cy] = Geo.toWorld(40.7681, -73.9819);
  assert.ok(Math.abs(Geo.street(cy) - 59) < 1.5, `Columbus Circle is at street ${Geo.street(cy)}`);
  assert.ok(cx < -600 && cx > -1100, `Columbus Circle is ${cx} m from Fifth Avenue`);
  // Times Square is uptown and west of the start.
  const [tx, ty] = Geo.toWorld(40.758, -73.9855);
  assert.ok(tx < 0 && ty > 0 && Math.hypot(tx, ty) < 900);
});

test("an address on a numbered street lands on that street, on its own side of Fifth Avenue", () => {
  const west = Places.resolve("518 W 27th St");
  assert.equal(west.kind, "road");
  assert.equal(west.exact, true);
  assert.ok(west.x < 0, "a West address is west of Fifth Avenue");
  assert.ok(Math.abs(Geo.street(west.y) - 27) < 0.6);
  const east = Places.resolve("Corgi Cafe, 121 E 27th St");
  assert.ok(east.x > 0, "an East address is east of Fifth Avenue");
  assert.ok(Math.abs(Geo.street(east.y) - 27) < 0.6);
  // The name of the venue in front of the address changes nothing.
  assert.deepEqual(Places.resolve("The Lobby Bar & Garden, 518 W 27th St"), west);
  // A higher house number is farther from Fifth Avenue.
  assert.ok(Places.resolve("620 W 27th St").x < west.x);
});

test("a street corner and a named street downtown give an area, not an exact door", () => {
  const corner = Places.resolve("Chef Yu, 8th Ave near 36th St");
  assert.equal(corner.kind, "road");
  assert.equal(corner.exact, false);
  assert.ok(Math.abs(Geo.street(corner.y) - 36) < 0.6);
  const soho = Places.resolve("166 Crosby St");
  assert.equal(soho.kind, "road");
  assert.equal(soho.exact, false);
  assert.ok(Geo.inManhattan(soho.x, soho.y) && Geo.street(soho.y) < 4, "Crosby Street is downtown");
});

test("a place with no address is never given a made-up spot", () => {
  assert.equal(Places.resolve("Online").kind, "online");
  assert.equal(Places.resolve("Online, or Santa Clara, California").kind, "online");
  assert.equal(Places.resolve("New York").kind, "city");
  assert.equal(Places.resolve("New York, address after approval").kind, "city");
  assert.equal(Places.resolve("Veris AI, address after approval").kind, "city");
  assert.equal(Places.resolve("MIT, Cambridge, Massachusetts").kind, "away");
  assert.equal(Places.resolve("Colorado Convention Center, Denver").kind, "away");
  assert.notEqual(Places.resolve("").kind, "road");
  for (const text of ["Online", "New York", "MIT, Cambridge, Massachusetts"]) {
    assert.equal(roads.place(text), null, text);
  }
});

test("every place on the list resolves, and every stop stands on land beside a road", () => {
  const kinds = new Set(["road", "online", "city", "away"]);
  for (const event of ev) {
    assert.ok(kinds.has(Places.resolve(event.w).kind), event.w);
  }
  assert.ok(roads.stops.length > 20);
  for (const stop of roads.stops) {
    assert.ok(stop.land, `the stop for ${[...stop.texts.keys()][0]} is in the water`);
    const away = Math.hypot(stop.x - roads.x[stop.node], stop.y - roads.y[stop.node]);
    assert.ok(away < 60, `the pin for ${[...stop.texts.keys()][0]} is ${Math.round(away)} m from its curb`);
    assert.ok(stop.x > CityData.BOUNDS.x0 && stop.x < CityData.BOUNDS.x1 && stop.y > CityData.BOUNDS.y0 && stop.y < CityData.BOUNDS.y1);
  }
});

test("two names for one door share one stop", () => {
  const a = roads.place("Hall A, 124 E 14th St"), b = roads.place("Market B, 124 E 14th St");
  assert.ok(a && a === b);
  assert.equal(a.texts.size >= 2, true);
});

test("every coming event is at a stop or listed as not on the map, and none is lost", () => {
  const atStops = tour.stops.reduce((sum, stop) => sum + stop.events.length, 0);
  assert.equal(atStops + tour.off.length, coming.length);
  const seen = new Set();
  for (const event of [...tour.stops.flatMap(stop => stop.events), ...tour.off.map(o => o.e)]) {
    assert.ok(!seen.has(event.id), `${event.n} is planned twice`);
    seen.add(event.id);
  }
  for (const {e, why} of tour.off) {
    assert.ok(["online", "city", "away"].includes(why), e.w);
    assert.equal(roads.place(e.w), null);
  }
  assert.ok(tour.stops.length > 10 && tour.off.length > 0);
});

test("the stops are in the order of each place's first event", () => {
  for (let i = 1; i < tour.stops.length; i++) {
    assert.ok(tour.stops[i - 1].events[0].s <= tour.stops[i].events[0].s);
  }
  for (const stop of tour.stops) {
    for (let i = 1; i < stop.events.length; i++) {
      assert.ok(stop.events[i - 1].s <= stop.events[i].s);
    }
  }
});

test("the drive starts and ends in town, at a street corner far from both rivers", () => {
  const home = CityData.HOME, x = roads.x[roads.home], y = roads.y[roads.home];
  assert.equal(Geo.landOf(x, y), "Manhattan");
  assert.ok(Math.abs(Geo.street(y) - home.street) < 0.01, `the start is at street ${Geo.street(y)}`);
  assert.ok(x - Geo.west(home.street) > 500 && Geo.east(home.street) - x > 500, "the start is near the water");
  // more than one road leaves the corner, so the pickup can drive off any way
  assert.ok(roads.links.filter(link => link.a === roads.home || link.b === roads.home).length >= 3);
});

test("the pickup reaches every stop on real roads, and comes back to its start", () => {
  const corners = [roads.home, ...tour.stops.map(stop => stop.node), roads.home];
  for (let i = 1; i < corners.length; i++) {
    assert.ok(roads.route(corners[i - 1], corners[i]), `no road from stop ${i - 1} to stop ${i}`);
  }
  assert.equal(tour.legs.length, tour.stops.length + 1);
  const {x, y, cum} = tour.path, last = cum.length - 1;
  for (let i = 1; i <= last; i++) {
    assert.ok(cum[i] > cum[i - 1], "the path stands still");
  }
  assert.ok(Math.abs(tour.length - cum[last]) < 0.01);
  assert.ok(Math.hypot(x[0] - roads.x[roads.home], y[0] - roads.y[roads.home]) < 0.01);
  assert.ok(Math.hypot(x[last] - roads.x[roads.home], y[last] - roads.y[roads.home]) < 0.01);
  tour.legs.forEach((leg, i) => {
    assert.ok(leg.len > 0 && leg.len >= leg.span - 0.5, `leg ${i} is shorter than a straight line`);
    if (i < tour.stops.length) {
      // the end of each drive is the curb of the next stop
      const at = Tour.pose(tour, leg.to), node = tour.stops[i].node;
      assert.ok(Math.hypot(at.x - roads.x[node], at.y - roads.y[node]) < 0.5, `leg ${i} does not end at its stop`);
    }
  });
});

test("the pickup's place on the path is always a real spot", () => {
  for (const d of [-50, 0, 1, tour.length / 3, tour.length / 2, tour.length - 1, tour.length, tour.length + 50]) {
    const at = Tour.pose(tour, d);
    for (const value of [at.x, at.y, at.z, at.heading, at.slope]) {
      assert.ok(Number.isFinite(value), `at ${d} m`);
    }
    assert.ok(Roads.KINDS.includes(at.kind));
  }
  const none = Tour.plan([], roads);
  assert.equal(none.stops.length, 0);
  assert.equal(none.legs.length, 0);
  assert.equal(Tour.pose(none, 100).kind, "av");
});

test("the city is built from whole triangles with real numbers", () => {
  const mesh = CityMesh.build(roads);
  let corners = 0, triangles = 0;
  for (const piece of [...mesh.ground, ...mesh.solid, ...mesh.small]) {
    const floats = new Float32Array(piece.data), count = piece.data.byteLength / 24;
    assert.equal(piece.count % 3, 0);
    assert.ok(count <= 65536, "a piece holds more corners than its 16-bit numbers can name");
    for (let i = 0; i < count; i++) {
      assert.ok(Number.isFinite(floats[i * 6]) && Number.isFinite(floats[i * 6 + 1]) && Number.isFinite(floats[i * 6 + 2]));
    }
    for (let i = 0; i < piece.count; i++) {
      assert.ok(piece.index[i] < count);
    }
    corners += count;
    triangles += piece.count / 3;
  }
  assert.ok(triangles > 100000 && corners < 1500000, `${triangles} triangles, ${corners} corners`);
  // the two models that move
  const ferry = CityMesh.ferry();
  assert.equal(ferry.length % 27, 0);
  assert.ok(ferry.every(Number.isFinite));
});
