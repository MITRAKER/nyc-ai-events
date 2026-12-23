// The Map tab: a cartoon New York that the red pickup drives through. Scrolling moves the
// pickup from one event's address to the next; at each stop the event's own flash card opens.
// app.js loads this file the first time the tab is opened and hands it the list on show.

import {CityData as D} from "./city-data.js";
import {Geo, Roads, Tour} from "./city-model.js";
import {CityMesh} from "./city-mesh.js";
import {Camera, CityGL} from "./city-gl.js";

/**
 * The drive on the Map tab: it reads the scroll position, places the pickup and the camera,
 * and keeps the pins, the names on the map and the popup in step with them.
 */
export class CityTour {
  /**
   * The pickup's size: one unit of its model in metres. The model is 20 long, so the pickup is
   * under 10 metres: a big toy next to the parked cars, and smaller than every building. It
   * keeps this size wherever the camera stands.
   */
  static SIZE = 0.48;

  /** How long the pickup looks at a stop, in CSS pixels: on a small map and on a large one. */
  static LOOK = [28, 38];

  /** During a drive the camera never stands farther from the pickup than this, in metres. */
  static HIGH = 2400;

  /** When the pickup is shorter than this in the picture, in CSS pixels, a badge marks it. */
  static SMALL = 13;

  /** The size of a ferry: one unit of its model in metres. */
  static FERRY = 1.1;

  /** The first view: Midtown from high in the south-west, over the pickup's start in town. */
  static HERO = {dist: 5600, pitch: 0.6};

  /** The popup is open while the pickup is this close to a stop, counted in stops. */
  static HOLD = 0.22;

  /** The part of each drive, at both ends, where the pickup stands at the curb. */
  static REST = 0.1;

  /**
   * :param leg: One drive between two stops, from the plan.
   * :return: The seconds the pickup takes for it when a button sends it: long enough for the
   *     eye to follow it through the city, and longer for a longer way.
   */
  static time(leg) {
    return Math.max(5, Math.min(12, 4 + leg.len / 700));
  }

  /** The camera looks from the south-west, so the two sunny sides of every building show. */
  static TURN = 0.42;

  /** The colour of the far haze and of the page behind the map. */
  static HAZE = [0.93, 0.89, 0.83];

  static PIN = '<svg viewBox="0 0 18 22" aria-hidden="true"><path d="M9 0a8 8 0 0 0-8 8c0 5.6 8 14 8 14s8-8.4 8-14a8 8 0 0 0-8-8zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6z"/></svg>';

  /**
   * :param hooks: What app.js shares: view (the tab's section), list() the coming events on
   *     show, all() every event, filtered() whether a search or filter is on, clear(), to(tab),
   *     card(event, options), paint(), has(id), when(event), esc(text), calm (less motion),
   *     cargo (saved events in the pickup's bed) and truck (the pickup's shapes and colours).
   * :return: The drive. Its ready promise resolves when the city is built.
   */
  static start(hooks) {
    return new CityTour(hooks);
  }

  constructor(hooks) {
    this.h = hooks;
    this.view = hooks.view;
    const el = id => this.view.querySelector("#" + id);
    this.el = {
      track: el("mtrack"), stage: el("mstage"), map: el("mmap"), canvas: el("mcv"), flat: el("mflat"),
      labels: el("mlabels"), pins: el("mpins"), pop: el("mpop"), nav: el("mnav"), prev: el("mprev"), next: el("mnext"),
      now: el("mnow"), note: el("mnote"), bar: el("mbar"), car: el("mcar"),
    };
    this.cam = new Camera();
    this.roads = null;
    this.tour = null;
    this.gl = null;
    this.built = false;
    /** The number of stops, and the size of one stop on the scroll track in pixels. */
    this.n = 0;
    this.step = 480;
    this.w = 1;
    this.hgt = 1;
    /** Where the pickup is and where the scroll wants it, counted in stops from the start. */
    this.pNow = 0;
    this.pGoal = 0;
    this.aim = 0;
    this.aimUntil = 0;
    /** A drive that a button started: {from, to, t0, ms, top}. The pickup takes its time for it. */
    this.trip = null;
    /** Which way the pickup's nose points, whether it is driving back, and where it was last. */
    this.face = null;
    this.back = false;
    this.pWas = 0;
    /** What the visitor changed with a drag or the zoom buttons. */
    this.turn = 0;
    this.tilt = 0;
    this.zoom = 1;
    this.drag = null;
    /** Where on the screen the camera's spot is drawn, so the popup does not cover the pickup. */
    this.focus = [0, 0];
    this.slot = -1;
    this.page = 0;
    this.shown = null;
    this.leg = -1;
    this.pinOn = -1;
    this.pinOpen = false;
    this.cargoNow = -1;
    this.hopAt = -1e9;
    this.liveUntil = 0;
    this.raf = 0;
    this.last = 0;
    this.truckAt = {x: 0, y: 0, z: 0, scale: CityTour.SIZE};
    /** Whether the badge over the pickup shows. */
    this.badge = false;
    this.pinEls = [];
    this.labelEls = [];
    this.island = [...D.WEST_SHORE.map(([s, x]) => [x, Geo.y(s)]), ...[...D.EAST_SHORE].reverse().map(([s, x]) => [x, Geo.y(s)])];
    this.ready = new Promise(resolve => {
      this.done = resolve;
    });
    this.el.note.hidden = false;
    this.el.note.textContent = "Drawing the city…";
    this.listen();
    setTimeout(() => this.build(), 30);
  }

  /** Build the roads, the city and the first plan. It runs once. */
  build() {
    this.roads = new Roads();
    // Every place gets its stop now, so its side street is part of the city that is drawn.
    for (const e of this.h.all()) {
      this.roads.place(e.w);
    }
    try {
      this.gl = CityGL.create(this.el.canvas);
      if (this.gl) {
        this.gl.load(CityMesh.build(this.roads));
        this.gl.setModel("ferry", CityMesh.ferry());
        this.gl.onrestore = () => this.wake();
      }
    } catch (error) {
      console.warn("The 3D map could not start:", error);
      this.gl = null;
    }
    this.el.map.classList.toggle("flat", !this.gl);
    this.el.note.hidden = !!this.gl;
    this.el.note.classList.toggle("low", !this.gl);
    this.el.note.textContent = this.gl ? "" : "This browser cannot draw the 3D city, so the map is flat. The drive and every stop still work.";
    this.labelEls = D.LABELS.map(([name, place, near, far]) => {
      const span = document.createElement("span"), [x, y] = Geo.point(place);
      span.className = "mlab" + (/River|Bay|Harbor/.test(name) ? " wet" : far > 20000 ? " big" : "");
      span.textContent = name;
      span.hidden = true;
      this.el.labels.append(span);
      return {span, x, y, near, far, half: name.length * (far > 20000 ? 6.2 : 4.6) + 8};
    });
    this.built = true;
    this.refresh(true);
    this.resize();
    this.cargo();
    this.live();
    this.frame(performance.now());
    this.done(this);
  }

  /** Listen to the scroll, the buttons, the keys and the pointer. */
  listen() {
    const map = this.el.map;
    this.view.addEventListener("scroll", () => {
      // a scroll that is not the drive's own is the visitor's: the hand takes over
      if (this.trip && Math.abs(this.view.scrollTop - this.trip.top) > 3) {
        this.halt();
      }
      if (!this.trip) {
        this.pGoal = this.clamp(this.view.scrollTop / this.step);
      }
      if (performance.now() > this.aimUntil) {
        this.aim = Math.round(this.pGoal);
      }
      this.live();
    }, {passive: true});
    this.view.addEventListener("wheel", event => {
      if (!event.ctrlKey) {
        this.halt();
      }
    }, {passive: true});
    new ResizeObserver(() => this.resize()).observe(this.view);
    this.view.addEventListener("click", event => {
      const pin = event.target.closest(".mpin"), button = event.target.closest("[data-m]");
      if (pin) {
        this.goTo(+pin.dataset.k);
      } else if (button) {
        this.act(button.dataset.m);
      }
    });
    this.view.addEventListener("keydown", event => {
      if (event.target.closest("input, textarea, select") || event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        this.act(event.key === "ArrowRight" ? "next" : "prev");
      } else if ([" ", "PageDown", "PageUp", "Home", "End", "ArrowDown", "ArrowUp"].includes(event.key)) {
        this.halt();
      }
    });
    map.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button || event.target.closest("button, a, .mside")) {
        return;
      }
      this.drag = {id: event.pointerId, x: event.clientX, y: event.clientY, turn: this.turn, tilt: this.tilt, moved: false};
    });
    map.addEventListener("pointermove", event => {
      const g = this.drag;
      if (!g || g.id !== event.pointerId) {
        return;
      }
      const dx = event.clientX - g.x, dy = event.clientY - g.y;
      if (!g.moved && Math.hypot(dx, dy) < 6) {
        return;
      }
      if (!g.moved) {
        g.moved = true;
        map.classList.add("drag");
        try {
          map.setPointerCapture(g.id);
        } catch (_) {
          // a pointer that is already gone needs no capture
        }
      }
      this.turn = g.turn + dx * 0.006;
      if (event.pointerType === "mouse") {
        this.tilt = Math.max(-0.42, Math.min(0.5, g.tilt + dy * 0.004));
      }
      this.live();
    });
    const drop = () => {
      this.drag = null;
      map.classList.remove("drag");
    };
    map.addEventListener("pointerup", drop);
    map.addEventListener("pointercancel", drop);
    map.addEventListener("wheel", event => {
      if (!event.ctrlKey) {
        return;
      }
      event.preventDefault();
      this.zoom = Math.max(0.4, Math.min(3.2, this.zoom * Math.exp(event.deltaY * 0.01)));
      this.live();
    }, {passive: false});
  }

  /** :return: A place on the scroll track, kept between the start of the drive and its end. */
  clamp(p) {
    return Math.max(0, Math.min(this.n ? this.n + 1 : 0, p));
  }

  /**
   * Do what a button of the map asks.
   *
   * :param what: "next", "prev", "more", "less" (events at one stop), "in", "out", "reset",
   *     "clear" (the search and filters) or "events" (open the Events tab).
   */
  act(what) {
    const stop = this.tour.stops[this.slot - 1];
    if (what === "next") {
      const to = this.target(1);
      if (to > this.n + 1) {
        this.goTo(0, {instant: true});
      } else {
        this.goTo(to);
      }
    } else if (what === "prev") {
      this.goTo(this.target(-1));
    } else if ((what === "more" || what === "less") && stop) {
      this.page = (this.page + (what === "more" ? 1 : stop.events.length - 1)) % stop.events.length;
      this.fill();
    } else if (what === "in" || what === "out") {
      this.zoom = Math.max(0.4, Math.min(3.2, this.zoom * (what === "in" ? 0.72 : 1.39)));
    } else if (what === "reset") {
      this.turn = this.tilt = 0;
      this.zoom = 1;
    } else if (what === "clear") {
      this.h.clear();
      this.refresh();
    } else if (what === "events") {
      this.h.to("events");
    }
    this.live();
  }

  /**
   * Say where a button drives to. Between two stops, Next is the stop ahead and Back is the
   * stop behind, so no stop is passed without its card.
   *
   * :param way: 1 for the Next button, -1 for the Back button.
   * :return: The place that button drives to: 0 is the start, one past the last stop is the end.
   */
  target(way) {
    const p = this.pGoal, between = !this.trip && Math.abs(p - Math.round(p)) >= CityTour.HOLD;
    return between ? (way > 0 ? Math.ceil(p) : Math.floor(p)) : this.aim + way;
  }

  /** The tab was opened: plan again if the list changed, and start drawing. */
  open() {
    if (!this.built) {
      return;
    }
    this.refresh();
    this.resize();
    this.cargo();
    this.live();
  }

  /**
   * Plan the drive for the list on show.
   *
   * :param force: Plan even if the list is the same as before.
   * :return: True if a new plan was made. The drive then begins again at its start.
   */
  refresh(force = false) {
    const list = this.h.list();
    if (!force && this.tour && this.tour.key === list.map(e => e.id).join(" ")) {
      return false;
    }
    this.tour = Tour.plan(list, this.roads);
    this.n = this.tour.stops.length;
    this.onMap = this.tour.stops.reduce((sum, stop) => sum + stop.events.length, 0);
    this.leg = this.slot = this.pinOn = -1;
    this.page = 0;
    this.pNow = this.pGoal = this.aim = 0;
    this.trip = this.face = null;
    this.el.pins.innerHTML = this.tour.stops.map((stop, i) => {
      const lines = stop.events.map(e => e.l).join(""), kind = lines.includes("a") && lines.includes("b") ? "ab" : lines.includes("b") ? "b" : "a";
      const many = stop.events.length, name = this.h.esc(stop.events[0].w);
      return `<button class="mpin ${kind}" data-k="${i + 1}" aria-label="Stop ${i + 1}: ${name}, ${many} ${many === 1 ? "event" : "events"}"><b><i>${i + 1}</i></b><span>${name}</span></button>`;
    }).join("");
    this.pinEls = [...this.el.pins.children];
    this.marks();
    this.measure();
    this.view.scrollTop = 0;
    return true;
  }

  /** Mark the pins of the stops that hold a saved event. */
  marks() {
    this.tour.stops.forEach((stop, i) => this.pinEls[i].classList.toggle("sv", stop.events.some(e => this.h.has(e.id))));
  }

  /** Size the stage, the scroll track and the picture to the tab. */
  measure() {
    const high = this.view.clientHeight;
    if (!high) {
      return;
    }
    const slots = this.n ? this.n + 1 : 0;
    this.el.stage.style.height = high + "px";
    this.step = Math.round(Math.max(380, Math.min(620, high * 0.72)));
    this.el.track.style.height = high + slots * this.step + "px";
    this.w = Math.max(1, this.el.map.clientWidth);
    this.hgt = Math.max(1, this.el.map.clientHeight);
    this.wide = this.w >= 720;
    this.el.map.style.setProperty("--mh", this.hgt + "px");
    // a low map has no room for the name of the place beside its pin: the card says the address
    this.el.pins.classList.toggle("tight", this.hgt < 500);
    if (this.gl) {
      this.gl.size(this.w, this.hgt);
    } else {
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      this.el.flat.width = Math.round(this.w * scale);
      this.el.flat.height = Math.round(this.hgt * scale);
    }
  }

  /** The tab changed size: keep the pickup where it is. */
  resize() {
    if (!this.built || this.view.hidden) {
      return;
    }
    const p = this.pGoal;
    this.measure();
    this.view.scrollTop = p * this.step;
    if (this.trip) {
      this.trip.top = this.view.scrollTop;
    }
    this.live();
  }

  /**
   * Drive to a stop. The pickup takes a few seconds for it, so the eye can follow it through
   * the city, and the scroll position goes along with it.
   *
   * :param k: 0 for the start, 1 for the first stop, one past the last stop for the end.
   * :param options: {instant: true} to be there at once, with no drive.
   */
  goTo(k, options = {}) {
    const to = this.clamp(Math.round(k)), now = performance.now();
    this.trip = null;
    if (options.instant) {
      this.pNow = to;
    } else if (Math.abs(to - this.pNow) > 1.05) {
      // A long jump skips the city in between: the pickup drives only the last piece.
      this.pNow = to - Math.sign(to - this.pNow);
    }
    this.aim = to;
    const piece = Math.abs(to - this.pNow);
    if (options.instant || this.h.calm || piece < 0.001) {
      this.pGoal = to;
      this.aimUntil = now + 900;
      this.view.scrollTo({top: to * this.step, behavior: "auto"});
    } else {
      const leg = this.tour.legs[Math.min(this.n, Math.floor(Math.min(to, this.pNow) + 0.001))];
      const ms = 1000 * CityTour.time(leg) * Math.max(0.4, piece);
      this.trip = {from: this.pNow, to, t0: now, ms, top: this.view.scrollTop};
      this.pGoal = this.pNow;
      this.aimUntil = now + ms + 400;
    }
    this.live();
    if (options.instant) {
      this.frame(now);
    }
  }

  /** The visitor took over the scroll: a drive that a button started ends where it is. */
  halt() {
    if (this.trip) {
      this.trip = null;
      this.aimUntil = 0;
      this.aim = Math.round(this.pNow);
    }
  }

  /** The saved events changed: load the pickup's bed again and mark the pins. */
  cargo() {
    if (!this.built) {
      return;
    }
    if (this.gl && this.h.cargo !== this.cargoNow) {
      this.cargoNow = this.h.cargo;
      this.gl.setModel("truck", CityMesh.truck(this.h.truck, this.cargoNow));
    }
    this.marks();
    this.wake();
  }

  /** A saved card landed in the pickup: it hops. */
  hop() {
    this.hopAt = performance.now();
    this.live();
  }

  /** :return: {x, y}: where on the page a saved card flies to, which is the pickup's bed. */
  where() {
    const box = this.el.map.getBoundingClientRect(), t = this.truckAt, [x, y] = this.cam.project(t.x, t.y, t.z + 8 * t.scale);
    return {x: box.x + x - 17, y: box.y + y - 12};
  }

  /** Keep the water and the red line moving for a while after the visitor did something. */
  live() {
    this.liveUntil = performance.now() + 12000;
    this.wake();
  }

  /** Ask for one more picture. */
  wake() {
    if (!this.raf && this.built && !this.view.hidden) {
      this.raf = requestAnimationFrame(time => this.frame(time));
    }
  }

  /**
   * Move everything one step and draw it.
   *
   * :param time: The clock in milliseconds.
   */
  frame(time) {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (!this.built || this.view.hidden || !this.view.clientHeight) {
      return;
    }
    const dt = Math.max(0.001, Math.min(0.1, (time - this.last) / 1000)), calm = this.h.calm;
    this.last = time;
    let busy = !!this.drag;
    const trip = this.trip, gap = this.pGoal - this.pNow;
    if (trip && !calm) {
      // a drive that a button started: the scroll position goes along with the pickup
      const part = Math.max(0, Math.min(1, (time - trip.t0) / trip.ms));
      this.pNow = this.pGoal = trip.from + (trip.to - trip.from) * part;
      this.view.scrollTop = this.pNow * this.step;
      trip.top = this.view.scrollTop;
      if (part >= 1) {
        this.trip = null;
      }
      busy = true;
    } else if (calm || Math.abs(gap) < 0.0008) {
      this.trip = null;
      this.pNow = this.pGoal;
    } else {
      if (Math.abs(gap) > 1.6) {
        this.pNow = this.pGoal - Math.sign(gap);
      }
      // the pickup follows the scroll, but never faster than the eye can follow
      const leg = this.tour.legs[Math.min(this.n, Math.floor(this.pNow))], most = leg ? dt / (0.25 * CityTour.time(leg)) : 1;
      const move = (this.pGoal - this.pNow) * (1 - Math.exp(-dt * 4.6));
      this.pNow += Math.max(-most, Math.min(most, move));
      busy = true;
    }
    this.popup();
    busy = this.scene(time, dt) || busy;
    if (busy || (!calm && this.gl && time < this.liveUntil) || time - this.hopAt < 420) {
      this.wake();
    }
  }

  /** Open or close the popup for where the pickup is, and name the place in the bar. */
  popup() {
    // A drive that a button started leaves at once: the card of the place it leaves closes, and
    // the card of the place it goes to opens when the pickup comes near.
    const n = this.n, p = this.pNow, slot = Math.round(p), open = !n || Math.abs(p - (this.trip ? this.trip.to : slot)) < CityTour.HOLD;
    if (open && slot !== this.slot) {
      this.slot = slot;
      this.page = 0;
      this.fill();
    }
    if (open !== this.shown) {
      this.shown = open;
      this.el.pop.classList.toggle("on", open);
    }
    const ahead = this.trip ? this.trip.to >= p : this.pGoal >= p, to = Math.min(n + 1, Math.floor(p) + (ahead ? 1 : 0));
    const text = !n ? "No stop on the map" : open
      ? (slot === 0 ? D.HOME.name : slot > n ? `Back at ${D.HOME.name}` : `Stop ${slot} of ${n}`)
      : (to > n ? `Driving back to ${D.HOME.name}` : to === 0 ? `Driving to ${D.HOME.name}` : `Driving to stop ${to} of ${n}`);
    if (text !== this.el.now.textContent) {
      this.el.now.textContent = text;
    }
    const at = this.trip ? this.trip.to : Math.round(this.pGoal), after = this.target(1), next = !n ? "" : at === 0 ? "Start the drive" : after > n + 1 ? "Drive again" : after > n ? "Finish" : "Next stop";
    if (next !== this.el.next.textContent) {
      this.el.next.textContent = next;
    }
    if (this.el.next.hidden !== !n) {
      this.el.next.hidden = this.el.prev.hidden = !n;
    }
    if (this.el.prev.disabled !== (at === 0)) {
      this.el.prev.disabled = at === 0;
    }
    this.el.bar.style.width = (n ? p / (n + 1) * 100 : 0).toFixed(2) + "%";
    const pin = open && slot >= 1 && slot <= n ? slot : !open && to >= 1 && to <= n ? to : -1;
    if (pin !== this.pinOn || open !== this.pinOpen) {
      this.pinEls[this.pinOn - 1]?.classList.remove("on", "to");
      this.pinEls[pin - 1]?.classList.add(open ? "on" : "to");
      this.pinOn = pin;
      this.pinOpen = open;
    }
  }

  /** Write the popup for the stop the pickup is at. */
  fill() {
    const {esc} = this.h, tour = this.tour, n = this.n, off = tour.off.length, slot = this.slot;
    const lists = () => [["city", "In New York, address not posted yet"], ["online", "Online"], ["away", "Not on this map"]].map(([why, title], i) => {
      const rows = tour.off.filter(o => o.why === why);
      return rows.length ? `<details class="moff"${i ? "" : " open"}><summary>${title} <b>${rows.length}</b></summary><ul>`
        + rows.map(o => `<li><a href="${esc(o.e.u)}">${esc(o.e.n)}</a><span>${esc(this.h.when(o.e))} · ${esc(o.e.w)}</span></li>`).join("") + "</ul></details>" : "";
    }).join("");
    const filtered = this.h.filtered() ? '<p class="mhint">Only the events that match your search and filters on the Events tab. <button class="plain" data-m="clear">Show all events</button></p>' : "";
    let html;
    if (!n) {
      html = `<p class="mk">The map</p><h2>No event to drive to</h2><p>None of the events on show has an address on this map.</p>${filtered}${lists()}`;
    } else if (slot === 0) {
      html = `<p class="mk">The drive</p><h2>${n} ${n === 1 ? "place" : "places"}, ${this.onMap} ${this.onMap === 1 ? "event" : "events"}</h2>`
        + `<p>The pickup starts at ${D.HOME.name} and drives to every address, in date order. Press Start the drive, or scroll down. Drag the map to turn it.</p>` + filtered
        + (off ? `<p class="mhint">${off} more ${off === 1 ? "event has" : "events have"} no address on this map. ${off === 1 ? "It is" : "They are"} listed at the end of the drive.</p>` : "");
    } else if (slot > n) {
      html = `<p class="mk">Back at ${D.HOME.name}</p><h2>${off ? `${off} ${off === 1 ? "event is" : "events are"} not on the map` : "That was every event"}</h2>`
        + (off ? "<p>They are online, the host has not posted an address yet, or they are in another city.</p>" : "") + lists()
        + '<p class="mrow"><button data-m="events">Open the Events tab</button></p>';
    } else {
      const stop = tour.stops[slot - 1], many = stop.events.length, e = stop.events[this.page] || stop.events[0];
      const exact = stop.texts.get(String(e.w ?? "").trim()) !== false;
      html = `<p class="mk">${many === 1 ? "1 event at this stop" : many + " events at this stop"}</p>`
        + `<p class="mwhere">${CityTour.PIN}<span>${esc(e.w)}</span></p>`
        + (exact ? "" : '<p class="mhint">The host has not posted the exact door. The pin shows the area.</p>')
        + `<div class="mcard">${this.h.card(e, {date: true})}</div>`
        + (many > 1 ? `<div class="mpager"><button data-m="less" aria-label="The event before, at this stop">‹</button><span>Event ${this.page + 1} of ${many}</span><button data-m="more" aria-label="The next event at this stop">›</button></div>` : "");
      const label = this.pinEls[slot - 1]?.lastChild;
      if (label) {
        label.textContent = e.w;
      }
    }
    this.el.pop.innerHTML = html;
    this.el.pop.scrollTop = 0;
    // app.js sets "Save" or "Saved" on the new card
    this.h.paint();
  }

  /**
   * Place the pickup and the camera for where the drive is, and draw.
   *
   * :return: True while something is still moving.
   */
  scene(time, dt) {
    const tour = this.tour, n = this.n, p = this.pNow, C = CityTour, aspect = this.w / this.hgt;
    // where the pickup is on its path
    let k = 0, f = 0, e = 0, leg = null, d = 0;
    if (n) {
      k = Math.min(n, Math.floor(p));
      f = Math.min(1, p - k);
      leg = tour.legs[k];
      const t = Math.max(0, Math.min(1, (f - C.REST) / (1 - 2 * C.REST)));
      e = t * t * (3 - 2 * t);
      d = leg.from + leg.len * e;
    }
    const at = n ? Tour.pose(tour, d) : {x: this.roads.x[this.roads.home], y: this.roads.y[this.roads.home], z: 0, heading: Math.PI / 2, slope: 0, kind: "av"};
    // The pickup has one true size on the map, so the camera does the work. At a stop it stands
    // as close as it takes for the pickup to be easy to see. On the way it rises, but only as
    // far as it must for the city to pass by at a speed the eye can follow.
    const look = Math.max(C.LOOK[0], Math.min(C.LOOK[1], Math.min(this.w, this.hgt) * 0.075));
    // the flat map has no buildings to show, so at a stop it stays far enough to show the roads around
    const near = this.gl ? Math.max(190, Math.min(460, 20 * C.SIZE * this.hgt / (2 * Math.tan(Camera.FOV / 2) * look))) : 1500;
    const bump = leg ? Math.sin(Math.PI * e) ** 2 : 0, far = leg ? Math.max(near, Math.min(C.HIGH, 2.2 * leg.len / C.time(leg))) : near;
    let dist = near + (far - near) * bump, pitch = 0.9 + 0.2 * bump * Math.min(1, (far - near) / 1500), x = at.x, y = at.y, z = at.z;
    // the first and the last drive fly between the wide first view and the pickup
    const ease = v => v * v * (3 - 2 * v);
    const hero = !n ? 1 : k === 0 ? 1 - ease(Math.min(1, f / 0.5)) : k === n ? ease(Math.max(0, (f - 0.5) / 0.5)) : 0;
    const turn = C.TURN + this.turn;
    // the popup covers a side of the map, so the camera's spot moves to the middle of the rest
    const side = this.el.pop.parentElement, nav = this.el.nav.offsetHeight;
    const goal = this.wide
      ? [this.shown ? Math.min(0.5, (side.offsetWidth + 14) / this.w) : 0, 0]
      : [0, Math.min(0.62, ((this.shown ? this.el.pop.offsetHeight + 10 : 0) + nav + 8) / this.hgt)];
    const rate = this.h.calm ? 1 : 1 - Math.exp(-dt * 6);
    let moving = false;
    for (const i of [0, 1]) {
      const gap = goal[i] - this.focus[i];
      if (Math.abs(gap) > 0.002) {
        this.focus[i] += gap * rate;
        moving = true;
      } else {
        this.focus[i] = goal[i];
      }
    }
    if (hero > 0) {
      // the wide view looks at the town around the pickup, which stands a little below the middle
      const wide = C.HERO.dist * (aspect < 0.8 ? 1.3 : 1), reach = wide * Math.tan(Camera.FOV / 2);
      const up = 0.12 * reach * (1 - Math.abs(this.focus[1])) / Math.sin(C.HERO.pitch);
      const hx = at.x + Math.sin(turn) * up, hy = at.y + Math.cos(turn) * up;
      x += (hx - x) * hero;
      y += (hy - y) * hero;
      z *= 1 - hero;
      dist = Math.exp(Math.log(dist) + (Math.log(wide) - Math.log(dist)) * hero);
      pitch += (C.HERO.pitch - pitch) * hero;
    }
    dist *= this.zoom;
    pitch = Math.max(0.3, Math.min(1.5, pitch + this.tilt));
    if (!this.gl) {
      pitch = 1.5;
    }
    this.cam.set({x, y, z, dist, pitch, turn, ox: this.focus[0], oy: this.focus[1], w: this.w, h: this.hgt});
    // the pickup keeps its true size; from far away a badge shows where it is, as on any map
    const mpp = this.cam.metresPerPixel(at.x, at.y, at.z), scale = C.SIZE, half = 5;
    // a pier and a ferry's deck lie a little above the water
    const deck = at.kind === "pier" || at.kind === "ferry" ? 0.4 : 0;
    let heading = at.heading;
    if (n) {
      const a = Tour.pose(tour, Math.max(leg.from, d - half)), b = Tour.pose(tour, Math.min(leg.to, d + half));
      if (Math.hypot(b.x - a.x, b.y - a.y) > 0.5) {
        heading = Math.atan2(b.y - a.y, b.x - a.x);
      }
    }
    // going back, the pickup turns round and drives nose first. It turns by the shorter way.
    if (p < this.pWas - 1e-6) {
      this.back = true;
    } else if (p > this.pWas + 1e-6) {
      this.back = false;
    }
    this.pWas = p;
    const want = heading + (this.back ? Math.PI : 0), off = this.face === null ? 0 : Math.atan2(Math.sin(want - this.face), Math.cos(want - this.face));
    if (this.face === null || this.h.calm || Math.abs(off) < 0.004) {
      this.face = want;
    } else {
      this.face += off * (1 - Math.exp(-dt * 9));
      moving = true;
    }
    const since = (time - this.hopAt) / 420, lift = since > 0 && since < 1 ? Math.sin(Math.PI * since) * 3.2 * scale : 0;
    this.truckAt = {x: at.x, y: at.y, z: at.z + deck, scale};
    if (this.gl) {
      if (leg && k !== this.leg) {
        this.leg = k;
        this.gl.setLine(CityGL.line(tour.path, leg.i0, leg.i1));
      }
      const models = [];
      for (const ferry of this.roads.ferries) {
        const R = this.roads, ax = R.x[ferry.a2], ay = R.y[ferry.a2], bx = R.x[ferry.b2], by = R.y[ferry.b2];
        const [away, t] = Geo.toSegment(at.x, at.y, ax, ay, bx, by);
        if (at.kind === "ferry" && away < 40) {
          models.push({name: "ferry", matrix: Camera.pose(at.x, at.y, 0.4, heading, 0, C.FERRY), ground: 0});
        } else {
          const end = t < 0.5 ? 0.04 : 0.96;
          models.push({name: "ferry", matrix: Camera.pose(ax + (bx - ax) * end, ay + (by - ay) * end, 0.4, Math.atan2(by - ay, bx - ax), 0, C.FERRY), ground: 0});
        }
      }
      models.push({name: "truck", matrix: Camera.pose(at.x, at.y, at.z + deck + lift, this.face, at.slope * Math.cos(this.face - heading), scale), ground: at.z + deck});
      // the picture is sharp around the pickup and soft far above and below it, like a photo of a model
      const fine = this.hgt / 700, spot = this.cam.project(at.x, at.y, at.z)[1] / this.hgt;
      const lens = {y: 1 - Math.max(0.2, Math.min(0.8, spot)), band: 0.2 + 0.08 * hero, blur: 2.6 - 0.6 * hero, ink: 1};
      this.gl.draw({
        cam: this.cam, time: this.h.calm ? 0 : time / 1000, haze: C.HAZE, models,
        truck: {x: at.x, y: at.y, z: at.z, radius: 9 * scale},
        sight: [-Math.sin(turn), -Math.cos(turn), 0.9 * Math.tan(pitch), 28],
        fine: [900 * fine, 1700 * fine],
        line: leg && hero < 0.98 ? {done: leg.len * e, wide: Math.max(1.3, 3.4 * mpp), back: this.back} : null,
        lens,
      });
    } else {
      this.flat(at);
    }
    this.place(dist, mpp);
    return moving;
  }

  /**
   * Put the pins, the names and the pickup's badge where their places are in the picture.
   *
   * :param dist: How far the camera stands, which decides the names that show.
   * :param mpp: How many metres one CSS pixel covers where the pickup is.
   */
  place(dist, mpp) {
    const cam = this.cam, w = this.w, h = this.hgt, C = CityTour;
    // The badge shows while the pickup is small in the picture. It goes when the camera is close.
    const t = this.truckAt, long = 20 * t.scale / mpp, [bx, by, deep] = cam.project(t.x, t.y, t.z + 6 * t.scale);
    this.badge = !!this.gl && deep > 0 && long < C.SMALL + (this.badge ? 3 : 0);
    if (this.el.car.classList.contains("on") !== this.badge) {
      this.el.car.classList.toggle("on", this.badge);
    }
    if (this.badge) {
      this.el.car.style.transform = `translate(${bx.toFixed(1)}px,${by.toFixed(1)}px)`;
    }
    this.tour.stops.forEach((stop, i) => {
      const pin = this.pinEls[i], [x, y, depth] = cam.project(stop.x, stop.y, 0), seen = depth > 0 && x > -30 && x < w + 30 && y > -10 && y < h + 70;
      if (pin.hidden === seen) {
        pin.hidden = !seen;
      }
      if (seen) {
        pin.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        pin.style.zIndex = String(Math.round(y) + (i + 1 === this.pinOn ? 9000 : 0));
        // the place's name stands on the side of its pin where the pickup is not
        if (i + 1 === this.pinOn && pin.classList.contains("low") !== (by < y)) {
          pin.classList.toggle("low", by < y);
        }
      }
    });
    this.el.pins.classList.toggle("far", dist > 3000);
    const placed = [];
    for (const label of this.labelEls) {
      const [x, y, depth] = cam.project(label.x, label.y, 0);
      // a name that would stand on a name already placed is left out
      const seen = dist >= label.near && dist <= label.far && depth > 0 && x > 30 && x < w - 30 && y > 16 && y < h - 16
        && !placed.some(([px, py, half]) => Math.abs(y - py) < 20 && Math.abs(x - px) < half + label.half);
      if (label.span.hidden === seen) {
        label.span.hidden = !seen;
      }
      if (seen) {
        placed.push([x, y, label.half]);
        label.span.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      }
    }
  }

  /**
   * Draw the flat map, for a browser with no WebGL: the land, the drive and the pickup.
   *
   * :param at: Where the pickup is.
   */
  flat(at) {
    const c = this.el.flat.getContext("2d"), cam = this.cam, scale = this.el.flat.width / this.w, path = this.tour.path;
    const trace = pts => {
      c.beginPath();
      pts.forEach(([x, y], i) => {
        const [px, py] = cam.project(x, y, 0);
        if (i) {
          c.lineTo(px, py);
        } else {
          c.moveTo(px, py);
        }
      });
    };
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.fillStyle = "#68bee0";
    c.fillRect(0, 0, this.w, this.hgt);
    c.fillStyle = "#f0e4c8";
    for (const outline of [...Geo.lands().map(land => land.pts), this.island]) {
      trace(outline);
      c.closePath();
      c.fill();
    }
    if (path.cum.length > 1) {
      trace(Array.from(path.x, (x, i) => [x, path.y[i]]));
      c.lineWidth = 3;
      c.lineJoin = "round";
      c.strokeStyle = "#cb2f26";
      c.stroke();
    }
    const [px, py] = cam.project(at.x, at.y, 0);
    c.beginPath();
    c.arc(px, py, 9, 0, Math.PI * 2);
    c.fillStyle = "#cb2f26";
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = "#fff";
    c.stroke();
  }

  /** :return: What the map shows now, for the page checks. */
  state() {
    const card = this.el.pop.querySelector(".card");
    return {
      built: this.built, webgl: !!this.gl, stops: this.n, onMap: this.onMap || 0, off: this.tour ? this.tour.off.length : 0,
      slot: this.slot, at: this.pNow, open: !!this.shown, driving: !!this.trip, bar: this.el.now.textContent,
      place: this.el.pop.querySelector(".mwhere span")?.textContent || "", event: card ? card.dataset.e : "",
      truck: [this.truckAt.x, this.truckAt.y],
    };
  }
}
