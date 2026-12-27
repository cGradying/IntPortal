//! A card on a lanyard (spec 077 C12): two straps come down from behind a neck and meet in a clasp, and a steel hook on
//! a swivel holds the card. [`Lanyard`] is the physics, [`ribbon`] turns the straps into slices to paint, and the
//! exports at the end are what the page calls.
//!
//! Position-based, in small steps of a fixed size, so a slow screen swings the same as a fast one. Every length and
//! force follows the card's size, so it feels the same on a phone. Px, seconds, y down, angles clockwise in radians.

#![cfg_attr(target_arch = "wasm32", no_std)]

#[cfg(target_arch = "wasm32")]
mod bare;
pub mod ribbon;
pub mod spark;

#[cfg(target_arch = "wasm32")]
use bare::Math;
use core::f32::consts::{FRAC_PI_2, PI};

/// Links in one strap.
pub const LINKS: usize = 10;
const H: f32 = 1.0 / 600.0;
/// The card weighs 1. The clasp and hook weigh this; the straps weigh nothing next to them.
const CLASP: f32 = 0.35;
/// The straps are elastic: this is how far they give before they give no more.
pub const GIVE: f32 = 1.42;
/// How stiff they are until then, and how fast that bounce dies, both per second.
const STIFF: f32 = 20.0;
const HUSH: f32 = 2.6;
/// It never flies faster than this, in cards a second, so a hard snap keeps it in the picture.
const FASTEST: f32 = 3.5;
/// A strap that comes back from more than this much stretch snaps, and not again for a moment.
const SNAP: f32 = 0.125;
const HOARSE: f32 = 0.45;
/// How the swing dies away, per second.
const AIR: f32 = 0.8;
const SWIVEL: f32 = 3.4;
/// Steel on steel: the last small swings stop, radians a second, per second.
const DRY: f32 = 0.28;
const DRY_SWAY: f32 = 0.09;
/// It counts as still below these: px a second, radians a second. After `DOZE` seconds of that it sleeps.
const SLOW: (f32, f32) = (5.0, 0.03);
const DOZE: f32 = 0.35;
/// It is lowered in from this many cards above, at this many cards a second.
const LOWER: (f32, f32) = (1.06, 3.4);

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct V {
    pub x: f32,
    pub y: f32,
}
pub const fn v(x: f32, y: f32) -> V {
    V { x, y }
}
impl V {
    fn add(self, o: V, k: f32) -> V {
        v(self.x + o.x * k, self.y + o.y * k)
    }
    fn to(self, o: V) -> V {
        v(o.x - self.x, o.y - self.y)
    }
    fn dot(self, o: V) -> f32 {
        self.x * o.x + self.y * o.y
    }
    fn cross(self, o: V) -> f32 {
        self.x * o.y - self.y * o.x
    }
    fn len(self) -> f32 {
        self.x.hypot(self.y)
    }
    fn turned(self, a: f32) -> V {
        let (s, c) = a.sin_cos();
        v(c * self.x - s * self.y, s * self.x + c * self.y)
    }
    fn at_most(self, most: f32) -> V {
        let l = self.len();
        if l > most {
            v(self.x * most / l, self.y * most / l)
        } else {
            self
        }
    }
}

#[derive(Clone, Copy, Debug, Default)]
struct Bead {
    at: V,
    was: V,
    speed: V,
}

/// Where it hangs and how big it is.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Hung {
    /// Halfway between the two places the straps come from.
    pub neck: V,
    /// How far each of them is from there.
    pub spread: f32,
    /// The length of one strap.
    pub strap: f32,
    pub card: V,
    /// The card's hole, below its top edge.
    pub hole: f32,
    /// From the clasp to the card's hole.
    pub hook: f32,
}
impl Hung {
    /// Straps of the right length for the clasp to come to rest `down` px below the neck, with the card on them.
    pub fn resting(mut self, down: f32) -> Self {
        let sag = |h: &Hung| {
            let level = h.spread / h.strap;
            h.gravity() / (2.0 * (1.0 - level * level) * STIFF * STIFF)
        };
        self.strap = down.hypot(self.spread);
        for _ in 0..4 {
            self.strap = (down - sag(&self)).max(down * 0.4).hypot(self.spread);
        }
        self
    }
    pub fn end(&self, side: usize) -> V {
        v(self.neck.x + if side == 0 { -self.spread } else { self.spread }, self.neck.y)
    }
    /// Straight down from the neck, both straps taut.
    fn apex(&self) -> V {
        v(self.neck.x, self.neck.y + (self.strap * self.strap - self.spread * self.spread).max(1.0).sqrt())
    }
    fn gravity(&self) -> f32 {
        self.card.y * 15.0
    }
}

pub struct Lanyard {
    pub hung: Hung,
    straps: [[Bead; LINKS - 1]; 2],
    clasp: Bead,
    /// The card's middle.
    card: Bead,
    pub lean: f32,
    lean_was: f32,
    swing: f32,
    /// The turn about the hook's swivel, and the face it wants to rest on: 0 the front, every PI the other one.
    pub turn: f32,
    spin: f32,
    side: f32,
    flipping: bool,
    /// Its foot toward whoever looks, and away.
    pub tip: f32,
    tipping: f32,
    /// The finger, and the spot of the card it has, from the card's middle.
    held: Option<(V, V)>,
    scrolled: f32,
    owed: f32,
    /// How far above its place the neck still is, while the whole thing is lowered in.
    above: f32,
    age: f32,
    quiet: f32,
    pub awake: bool,
    /// How far the straps were stretched since they last hung loose, and when they last snapped.
    drawn: f32,
    since: f32,
    snapped: Option<f32>,
}

impl Lanyard {
    /// Hangs still.
    pub fn new(hung: Hung) -> Self {
        let mut l = Lanyard {
            hung,
            straps: Default::default(),
            clasp: Bead::default(),
            card: Bead::default(),
            lean: 0.0,
            lean_was: 0.0,
            swing: 0.0,
            turn: 0.0,
            spin: 0.0,
            side: 0.0,
            flipping: false,
            tip: 0.0,
            tipping: 0.0,
            held: None,
            scrolled: 0.0,
            owed: 0.0,
            above: 0.0,
            age: 9.0,
            quiet: 0.0,
            awake: false,
            drawn: 0.0,
            since: 9.0,
            snapped: None,
        };
        l.still();
        l
    }

    fn end(&self, side: usize) -> V {
        self.hung.end(side).add(v(0.0, self.above), -1.0)
    }

    /// Lays everything out from a clasp at `at` and a card that leans by `lean`, at no speed.
    fn lay(&mut self, at: V, lean: f32) {
        let put = |at: V| Bead { at, was: at, speed: V::default() };
        self.clasp = put(at);
        self.lean = lean;
        self.lean_was = lean;
        self.swing = 0.0;
        self.card = put(at.add(self.arm(), -1.0).add(v(0.0, self.hung.hook).turned(lean), 1.0));
        for side in 0..2 {
            let end = self.end(side);
            for (i, b) in self.straps[side].iter_mut().enumerate() {
                *b = put(end.add(end.to(at), (i + 1) as f32 / LINKS as f32));
            }
        }
    }

    /// Puts it to rest at once, on the face it was going to.
    pub fn still(&mut self) {
        self.held = None;
        self.above = 0.0;
        self.lay(self.hung.apex(), 0.0);
        // The webbing gives a little under the weight: let it.
        for _ in 0..2400 {
            self.step();
            // Straight down: only the bounce has to die, and quickly.
            for b in [&mut self.clasp, &mut self.card] {
                b.speed.y *= 0.98;
            }
        }
        (self.drawn, self.snapped) = (0.0, None);
        self.turn = self.side * PI;
        (self.spin, self.tip, self.tipping, self.scrolled, self.owed) = (0.0, 0.0, 0.0, 0.0, 0.0);
        self.flipping = false;
        self.awake = false;
    }

    /// Starts it out of sight, a little askew and with its straps folded. It is lowered in until the neck is in place,
    /// and the straps catch the card.
    pub fn drop_in(&mut self) {
        let h = self.hung;
        self.above = h.card.y * LOWER.0;
        self.lay(v(h.neck.x + h.card.x * 0.02, h.neck.y - self.above), -0.03);
        for b in self.straps.iter_mut().flatten().chain([&mut self.clasp, &mut self.card]) {
            b.speed.y = h.card.y * LOWER.1;
        }
        (self.turn, self.spin) = (self.side * PI - 0.6, 1.2);
        self.age = 0.0;
        self.wake();
    }

    /// Hangs it somewhere else, or on a longer strap, without shaking it.
    pub fn hang(&mut self, to: Hung) {
        let by = self.hung.apex().to(to.apex());
        let same = self.hung.card == to.card;
        self.hung = to;
        if !same || self.held.is_some() || !self.awake {
            return self.still();
        }
        for b in self.straps.iter_mut().flatten().chain([&mut self.clasp, &mut self.card]) {
            b.at = b.at.add(by, 1.0);
            b.was = b.was.add(by, 1.0);
        }
    }

    fn wake(&mut self) {
        self.awake = true;
        self.quiet = 0.0;
    }

    /// From the card's middle to its hole.
    fn arm(&self) -> V {
        v(0.0, self.hung.hole - self.hung.card.y / 2.0).turned(self.lean)
    }
    pub fn hole(&self) -> V {
        self.card.at.add(self.arm(), 1.0)
    }
    pub fn middle(&self) -> V {
        self.card.at
    }
    pub fn clasp(&self) -> V {
        self.clasp.at
    }
    /// From one end to the clasp, `LINKS` + 1 points.
    pub fn strap(&self, side: usize) -> [V; LINKS + 1] {
        let mut out = [self.end(side); LINKS + 1];
        for (o, b) in out[1..].iter_mut().zip(&self.straps[side]) {
            *o = b.at;
        }
        out[LINKS] = self.clasp.at;
        out
    }
    pub fn back(&self) -> bool {
        self.turn.cos() < 0.0
    }
    /// How much is going on, in px a second at the card's foot.
    pub fn stir(&self) -> f32 {
        self.card.speed.len() + self.swing.abs() * self.hung.card.y / 2.0 + self.spin.abs() * self.hung.card.x / 4.0
    }

    pub fn grab(&mut self, at: V) {
        self.held = Some((at, self.card.at.to(at).turned(-self.lean)));
        self.wake();
    }
    pub fn drag(&mut self, to: V) {
        if let Some((at, _)) = &mut self.held {
            *at = to;
            self.wake();
        }
    }
    /// Lets go. It keeps its speed, and a throw sideways sends it spinning.
    pub fn let_go(&mut self) {
        if self.held.take().is_some() {
            let most = self.hung.card.y * 6.0;
            self.card.speed = self.card.speed.at_most(most);
            self.swing = self.swing.clamp(-14.0, 14.0);
            let fast = self.card.speed.x / self.hung.card.x;
            if fast.abs() > 1.4 {
                self.spin += fast.clamp(-4.0, 4.0) * 2.4;
                self.flipping = false;
            }
        }
    }
    /// How far a strap is stretched, as a share of its length.
    pub fn stretch(&self, side: usize) -> f32 {
        (self.end(side).to(self.clasp.at).len() / self.hung.strap - 1.0).max(0.0)
    }
    /// How hard the straps just snapped back, from 0 to 1, once each time they do.
    pub fn snapped(&mut self) -> Option<f32> {
        self.snapped.take()
    }

    /// Turns it over, with a hop.
    pub fn flip(&mut self, way: f32) {
        self.card.speed.y -= self.hung.card.y * 1.5;
        self.side = (self.turn / PI).round() + way;
        self.spin += way * 5.0;
        self.flipping = true;
        self.wake();
    }
    /// A knock at a spot of the card, in cards a second.
    pub fn knock(&mut self, at: V, by: V) {
        let r = self.card.at.to(at);
        let by = v(by.x * self.hung.card.x, by.y * self.hung.card.x);
        self.card.speed = self.card.speed.add(by, 1.0);
        self.swing += r.cross(by) / self.heft() * 0.6;
        self.spin += by.x * r.y.signum() * 0.0012;
        self.wake();
    }
    /// A knock at its foot.
    pub fn push(&mut self, by: V) {
        let foot = self.card.at.add(v(0.0, self.hung.card.y / 2.0).turned(self.lean), 1.0);
        self.knock(foot, by);
    }
    /// Something comes down the straps into the card: it dips and nods, too little for the straps to snap.
    pub fn strike(&mut self) {
        self.card.speed.y += self.hung.card.y * 0.75;
        self.tipping += 2.2;
        self.wake();
    }
    /// The page moved by `d` px in `dt` seconds. What hangs in it keeps its own speed: it presses into the straps when
    /// the page sets off, and hops when the page stops.
    pub fn scroll(&mut self, d: f32, dt: f32) {
        let now = if d == 0.0 { 0.0 } else { (d / dt.max(0.004)).clamp(-4000.0, 4000.0) };
        let by = now - self.scrolled;
        self.scrolled = now;
        // Not while it drops in: that is a show of its own.
        if by == 0.0 || self.age < 1.0 || self.held.is_some() {
            return;
        }
        let most = self.hung.card.y * 0.95;
        let hop = (by * 0.16).clamp(-most, most);
        self.card.speed.y = (self.card.speed.y + hop).clamp(-most, most);
        self.swing += hop / self.hung.card.y * if self.swing < 0.0 { -0.35 } else { 0.35 };
        self.tipping += hop / self.hung.card.y * 1.6;
        self.wake();
    }

    /// The card's stubbornness against turning, for a weight of 1.
    fn heft(&self) -> f32 {
        let c = self.hung.card;
        (c.x * c.x + c.y * c.y) / 12.0
    }

    /// Moves on by `dt` seconds. Says whether anything still moves.
    pub fn advance(&mut self, dt: f32) -> bool {
        if !self.awake {
            return false;
        }
        self.owed = (self.owed + dt).min(0.1);
        while self.owed >= H {
            self.owed -= H;
            self.step();
        }
        self.age += dt;
        let still = self.held.is_none()
            && self.card.speed.len() < SLOW.0
            && self.swing.abs() < SLOW.1
            && self.spin.abs() < SLOW.1
            && self.tipping.abs() < SLOW.1
            && (self.turn - self.side * PI).abs() < 0.01
            && self.lean.sin().abs() < 0.02;
        self.quiet = if still { self.quiet + dt } else { 0.0 };
        if self.quiet > DOZE {
            self.awake = false;
        }
        self.awake
    }

    /// Moves the card's spot at `r` from its middle along `n` by a share of `by`, against something of weight `1 / other`
    /// that gives `soft`. Returns how much of it the other side has to move.
    fn nudge(&mut self, r: V, n: V, by: f32, other: f32, soft: f32) -> f32 {
        let turn = r.cross(n);
        let mine = 1.0 + turn * turn / self.heft();
        let pull = by / (mine + other + soft);
        self.card.at = self.card.at.add(n, pull);
        self.lean += turn * pull / self.heft();
        pull * other
    }

    fn step(&mut self) {
        let h = self.hung;
        let g = h.gravity();
        let slow = |k: f32| (-k * H).exp();
        let (air, strap_air) = (slow(AIR), slow(3.0));
        for (b, air) in self.straps.iter_mut().flatten().map(|b| (b, strap_air)).chain([(&mut self.clasp, air), (&mut self.card, air)]) {
            b.speed = v(b.speed.x * air, (b.speed.y + g * H) * air);
            b.was = b.at;
            b.at = b.at.add(b.speed, H);
        }
        self.lean_was = self.lean;
        self.lean += self.swing * H;

        self.above = (self.above - h.card.y * LOWER.1 * H).max(0.0);
        let mut borne = [0.0f32; 2];
        for _ in 0..3 {
            if let Some((finger, spot)) = self.held {
                let r = spot.turned(self.lean);
                let off = self.card.at.add(r, 1.0).to(finger).at_most(h.card.x * 0.3);
                let d = off.len();
                if d > 1e-4 {
                    // A finger holds on like a stiff spring, so out of reach it slips ahead of the strap.
                    self.nudge(r, v(off.x / d, off.y / d), d, 0.0, 1.0 / (80.0 * 80.0 * H * H));
                }
            }
            // The hook: a rigid link from the clasp to the hole.
            let r = self.arm();
            let off = self.card.at.add(r, 1.0).to(self.clasp.at);
            let d = off.len().max(1e-4);
            let n = v(off.x / d, off.y / d);
            let rest = self.nudge(r, n, d - h.hook, 1.0 / CLASP, 0.0);
            self.clasp.at = self.clasp.at.add(n, -rest);
            // Each strap holds the clasp, and through it the card. It can only pull.
            for (side, borne) in borne.iter_mut().enumerate() {
                let end = self.end(side);
                let off = self.clasp.at.to(end);
                let d = off.len();
                if d > h.strap {
                    let n = v(off.x / d, off.y / d);
                    let soft = 1.0 / ((1.0 + CLASP) * STIFF * STIFF * H * H);
                    let by = ((d - h.strap) - soft * *borne) / (1.0 / CLASP + soft);
                    *borne += by;
                    self.clasp.at = self.clasp.at.add(n, by / CLASP);
                }
                let off = self.clasp.at.to(end);
                let (d, most) = (off.len(), h.strap * GIVE);
                if d > most {
                    self.clasp.at = self.clasp.at.add(off, (d - most) / d);
                }
                // The card's weight is too much for one small clasp to stop: the card feels the end of the strap too.
                let r = self.arm();
                let off = self.card.at.add(r, 1.0).to(end);
                let (d, most) = (off.len(), h.strap * GIVE + h.hook);
                if d > most {
                    self.nudge(r, v(off.x / d, off.y / d), d - most, 0.0, 0.0);
                }
            }
        }
        for side in 0..2 {
            self.hang_strap(side);
        }

        for b in self.straps.iter_mut().flatten().chain([&mut self.clasp, &mut self.card]) {
            let gone = b.was.to(b.at);
            b.speed = v(gone.x / H, gone.y / H);
        }
        self.swing = (self.lean - self.lean_was) / H * slow(if self.held.is_some() { 6.0 } else { SWIVEL });
        self.swing -= self.swing.clamp(-DRY * H, DRY * H);
        // The same for a sway too small to see, or it would never rest. In card heights a second, per second.
        let dry = h.card.y * DRY_SWAY * H;
        self.card.speed.x -= self.card.speed.x.clamp(-dry, dry);
        // Webbing eats its own bounce, along itself and at the hole: the swing around it is left alone.
        let r = self.arm();
        for side in 0..2 {
            let off = self.clasp.at.to(self.end(side));
            let d = off.len();
            if d > h.strap * 0.999 {
                let n = v(off.x / d, off.y / d);
                let turn = r.cross(n);
                let by = -(self.card.speed.dot(n) + self.swing * turn) * (1.0 - slow(HUSH)) / (1.0 + turn * turn / self.heft());
                self.card.speed = self.card.speed.add(n, by);
                self.swing += turn * by / self.heft();
            }
        }
        let most = h.card.y * FASTEST;
        if self.held.is_none() && self.age > 1.0 {
            self.card.speed = self.card.speed.at_most(most);
        }
        // Back from a long stretch, the straps snap.
        let drawn = self.stretch(0).max(self.stretch(1));
        self.since += H;
        if self.held.is_some() || drawn > 0.02 {
            self.drawn = self.drawn.max(drawn);
        } else {
            if self.drawn > SNAP && self.since > HOARSE {
                self.snapped = Some(((self.drawn - SNAP) / (0.36 - SNAP)).clamp(0.12, 1.0));
                self.since = 0.0;
            }
            self.drawn = 0.0;
        }
        // The clasp doesn't rattle on the hook.
        let hole = v(self.card.speed.x - r.y * self.swing, self.card.speed.y + r.x * self.swing);
        self.clasp.speed = self.clasp.speed.add(self.clasp.speed.to(hole), 1.0 - slow(18.0));

        self.turn_over();
    }

    /// One strap's beads between its end and the clasp. Pulled tight they lie on the line, slack they hang.
    fn hang_strap(&mut self, side: usize) {
        let (end, clasp) = (self.end(side), self.clasp.at);
        let far = end.to(clasp).len();
        let link = self.hung.strap.max(far) / LINKS as f32;
        let beads = &mut self.straps[side];
        if far > self.hung.strap * 0.998 {
            for (i, b) in beads.iter_mut().enumerate() {
                let line = end.add(end.to(clasp), (i + 1) as f32 / LINKS as f32);
                b.at = b.at.add(b.at.to(line), 0.12);
            }
        }
        let within = |b: &mut Bead, of: V, most: f32| {
            let off = of.to(b.at);
            let d = off.len();
            if d > most {
                b.at = of.add(off, most / d);
            }
        };
        for _ in 0..2 {
            for i in 0..beads.len() {
                let before = if i == 0 { end } else { beads[i - 1].at };
                within(&mut beads[i], before, link);
                within(&mut beads[i], clasp, (LINKS - 1 - i) as f32 * link);
            }
            for i in (0..beads.len()).rev() {
                let after = if i + 1 == beads.len() { clasp } else { beads[i + 1].at };
                within(&mut beads[i], after, link);
            }
        }
        // Webbing doesn't fold flat: it keeps some distance from the bead after next.
        for i in 0..beads.len() {
            let two = if i + 2 < beads.len() { beads[i + 2].at } else if i + 2 == beads.len() { clasp } else { continue };
            let off = two.to(beads[i].at);
            let d = off.len();
            if d < link * 1.5 && d > 1e-3 {
                beads[i].at = beads[i].at.add(off, (link * 1.5 - d) / d * 0.08);
            }
        }
    }

    fn turn_over(&mut self) {
        let sideways = (self.card.speed.x / self.hung.card.x).clamp(-8.0, 8.0);
        if self.flipping {
            // Until it has slowed down there, or it would swing on to the next side.
            self.flipping = (self.turn - self.side * PI).abs() > 0.5 || self.spin.abs() > 3.0;
        } else if (self.turn - self.side * PI).abs() > FRAC_PI_2 {
            self.side = (self.turn / PI).round();
        }
        let lean_in = if self.held.is_some() { sideways * 0.12 } else { 0.0 };
        self.spin += (-34.0 * (self.turn - self.side * PI - lean_in) - 2.4 * self.spin + sideways * 1.1) * H;
        self.spin -= self.spin.clamp(-DRY * H, DRY * H);
        self.turn += self.spin * H;
        let up = (self.card.speed.y / self.hung.card.y).clamp(-5.0, 5.0);
        self.tipping += (-120.0 * self.tip - 9.0 * self.tipping + up * 7.0) * H;
        self.tip = (self.tip + self.tipping * H).clamp(-0.32, 0.32);
    }
}

/// The ink on the blank card: where the words will be, cells that haven't settled. They stir when the card does.
pub struct Ink {
    /// Red, green, blue and strength for each cell, field after field, row after row.
    pub cells: [u8; INK * 4],
    seed: u32,
    waited: f32,
}
/// A name of 26 cells, then an ID of 11, a level of 5, a streak of 9 and badges of 12, two rows each.
pub const INK: usize = (26 + 11 + 5 + 9 + 12) * 2;
impl Ink {
    pub fn new() -> Self {
        let mut ink = Ink { cells: [0; INK * 4], seed: 0x9e37_79b9, waited: 0.0 };
        for i in 0..INK {
            ink.cells[i * 4..i * 4 + 3].copy_from_slice(&[0x1d, 0x0f, 0x21]);
            ink.cells[i * 4 + 3] = ink.shade();
        }
        ink
    }
    fn roll(&mut self) -> f32 {
        self.seed ^= self.seed << 13;
        self.seed ^= self.seed >> 17;
        self.seed ^= self.seed << 5;
        (self.seed >> 8) as f32 / (1 << 24) as f32
    }
    fn shade(&mut self) -> u8 {
        (20.0 + self.roll() * 140.0) as u8
    }
    /// Some cells change, a dozen times a second while `stir` is high. Says whether any did.
    pub fn stir(&mut self, dt: f32, stir: f32) -> bool {
        self.waited += dt;
        if stir < 1.0 || self.waited < 0.08 {
            return false;
        }
        self.waited = 0.0;
        for i in 0..INK {
            if self.roll() < 0.3 {
                self.cells[i * 4 + 3] = self.shade();
            }
        }
        true
    }
}
impl Default for Ink {
    fn default() -> Self {
        Self::new()
    }
}

/// What the page calls. One lanyard, no allocation after the first call, so the views the page keeps stay good.
#[cfg(target_arch = "wasm32")]
mod wasm {
    use crate::{bare::Math, ribbon::*, spark, v, Hung, Ink, Lanyard, GIVE};
    use core::cell::UnsafeCell;

    /// The card's hole (x, y), its lean, turn and tip, the clasp (x, y), the hook's lean, where the light is, how many
    /// slices each strap took, how hot each strap is, how hard it snapped, how many squares the snap paints, then the
    /// slices.
    const HEAD: usize = 15;
    struct World {
        lanyard: Lanyard,
        ink: Ink,
        sparks: spark::Sparks,
        wide: f32,
        scale: f32,
        wall: (f32, f32),
    }
    struct Only<T>(UnsafeCell<T>);
    // SAFETY: the page runs this on one thread, and no export calls another, so there is never a second borrow.
    unsafe impl<T> Sync for Only<T> {}
    static WORLD: Only<Option<World>> = Only(UnsafeCell::new(None));
    /// What the page reads. On their own, and not in the world: that is made on a small stack first.
    static OUT: Only<[f32; HEAD + 2 * MOST * SLICE]> = Only(UnsafeCell::new([0.0; HEAD + 2 * MOST * SLICE]));
    static SQUARES: Only<[i16; spark::MOST * spark::SQUARE]> = Only(UnsafeCell::new([0; spark::MOST * spark::SQUARE]));
    fn with<T>(f: impl FnOnce(&mut World) -> T) -> T {
        // SAFETY: as above.
        f(unsafe { &mut *WORLD.0.get() }.get_or_insert_with(|| World {
            lanyard: Lanyard::new(Hung { neck: v(0.0, 0.0), spread: 60.0, strap: 200.0, card: v(200.0, 284.0), hole: 18.0, hook: 20.0 }),
            ink: Ink::new(),
            sparks: spark::Sparks::default(),
            wide: 20.0,
            scale: 1.0,
            wall: (0.0, 0.0),
        }))
    }

    #[no_mangle]
    pub extern "C" fn out() -> *const f32 {
        OUT.0.get().cast()
    }
    #[no_mangle]
    pub extern "C" fn ink() -> *const u8 {
        with(|w| w.ink.cells.as_ptr())
    }
    #[no_mangle]
    pub extern "C" fn squares() -> *const i16 {
        SQUARES.0.get().cast()
    }
    /// The clasp comes to rest `down` below the neck. Says how far from an end a strap can reach.
    #[no_mangle]
    pub extern "C" fn hang(x: f32, y: f32, spread: f32, down: f32, card_w: f32, card_h: f32, hole: f32, hook: f32, wide: f32, scale: f32) -> f32 {
        with(|w| {
            (w.wide, w.scale) = (wide, scale);
            let hung = Hung { neck: v(x, y), spread, strap: down, card: v(card_w, card_h), hole, hook }.resting(down);
            w.lanyard.hang(hung);
            hung.strap * GIVE
        })
    }
    /// The wall the sparks are painted on.
    #[no_mangle]
    pub extern "C" fn wall(w: f32, h: f32) {
        with(|o| o.wall = (w, h));
    }
    #[no_mangle]
    pub extern "C" fn still() {
        with(|w| w.lanyard.still());
    }
    #[no_mangle]
    pub extern "C" fn drop_in() {
        with(|w| w.lanyard.drop_in());
    }
    #[no_mangle]
    pub extern "C" fn grab(x: f32, y: f32) {
        with(|w| w.lanyard.grab(v(x, y)));
    }
    #[no_mangle]
    pub extern "C" fn drag(x: f32, y: f32) {
        with(|w| w.lanyard.drag(v(x, y)));
    }
    #[no_mangle]
    pub extern "C" fn let_go() {
        with(|w| w.lanyard.let_go());
    }
    #[no_mangle]
    pub extern "C" fn flip(way: f32) {
        with(|w| w.lanyard.flip(way));
    }
    #[no_mangle]
    pub extern "C" fn push(x: f32, y: f32) {
        with(|w| w.lanyard.push(v(x, y)));
    }
    #[no_mangle]
    pub extern "C" fn knock(x: f32, y: f32, by_x: f32, by_y: f32) {
        with(|w| w.lanyard.knock(v(x, y), v(by_x, by_y)));
    }
    /// Shakes the card, and sends a wave through the wall as a snap of that `force` would.
    #[no_mangle]
    pub extern "C" fn strike(force: f32) {
        with(|w| {
            let l = &mut w.lanyard;
            l.strike();
            w.sparks.snap(force, l.clasp(), l.middle(), l.hung.card, l.lean);
        });
    }
    #[no_mangle]
    pub extern "C" fn scroll(d: f32, dt: f32) {
        with(|w| w.lanyard.scroll(d, dt));
    }

    /// A strap heats up as it is stretched, from the bounce of its own weight on.
    fn hot(l: &Lanyard, side: usize) -> f32 {
        ((l.stretch(side) - 0.1) / 0.28).clamp(0.0, 1.0)
    }

    /// Moves on by `dt` seconds and writes the picture down. 1: something still moves. 2: the back is in front. 4: the
    /// ink changed. 8: its edge can be seen. 16: the clasp has fallen over the front of the card, and the straps with it. 32: the
    /// straps just snapped back. 64: there are squares to paint on the wall.
    #[no_mangle]
    pub extern "C" fn advance(dt: f32) -> u32 {
        // SAFETY: as above.
        let (out, painted) = unsafe { (&mut *OUT.0.get(), &mut *SQUARES.0.get()) };
        with(|w| {
            let l = &mut w.lanyard;
            let moves = l.advance(dt);
            let snap = l.snapped();
            if let Some(force) = snap {
                w.sparks.snap(force, l.clasp(), l.middle(), l.hung.card, l.lean);
            }
            let sparks = w.sparks.advance(dt);
            let squares = if sparks { w.sparks.paint(w.wall.0, w.wall.1, painted) } else { 0 };
            let (hole, clasp) = (l.hole(), l.clasp());
            let hook = (clasp.x - hole.x).atan2(hole.y - clasp.y);
            let light = l.turn.sin() * 0.7 + l.lean.sin() * 1.3 + l.tip;
            let slots = &mut out[HEAD..];
            let left = ribbon(&l.strap(0), w.wide, w.scale, 1.0 + l.stretch(0), slots);
            let right = ribbon(&l.strap(1), w.wide, w.scale, 1.0 + l.stretch(1), &mut slots[left * SLICE..]);
            out[..HEAD].copy_from_slice(&[hole.x, hole.y, l.lean, l.turn, l.tip, clasp.x, clasp.y, hook, light, left as f32, right as f32, hot(l, 0), hot(l, 1), snap.unwrap_or(0.0), squares as f32]);
            let inked = moves && w.ink.stir(dt, l.stir() / l.hung.card.y);
            (moves || sparks) as u32 | (l.back() as u32) << 1 | (inked as u32) << 2 | ((l.turn.sin().abs() > 0.02) as u32) << 3 | ((hook - l.lean).cos().lt(&0.1) as u32) << 4 | (snap.is_some() as u32) << 5 | (sparks as u32) << 6
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const HUNG: Hung = Hung { neck: v(500.0, -12.0), spread: 100.0, strap: 260.0, card: v(350.0, 497.0), hole: 31.0, hook: 35.0 };
    /// How high the clasp hangs when both straps are taut: a triangle of 260 and 100.
    const APEX: f32 = -12.0 + 240.0;
    const FRAME: f32 = 1.0 / 60.0;

    fn run(l: &mut Lanyard, seconds: f32) {
        for _ in 0..(seconds / FRAME) as usize {
            l.advance(FRAME);
        }
    }
    fn near(a: f32, b: f32, by: f32) -> bool {
        (a - b).abs() < by
    }

    #[test]
    fn c12_two_straps_meet_under_the_neck() {
        let l = Lanyard::new(HUNG);
        assert_eq!(l.strap(0)[0], v(400.0, -12.0));
        assert_eq!(l.strap(1)[0], v(600.0, -12.0));
        assert!(near(l.clasp().x, 500.0, 0.3), "{:?}", l.clasp());
        // They give a little under the weight.
        assert!(l.clasp().y > APEX + 5.0 && l.clasp().y < APEX + 25.0, "{:?}", l.clasp());
        assert!(near(l.hole().y - l.clasp().y, 35.0, 0.5));
        assert!(near(l.lean, 0.0, 0.002));
        assert!(!l.awake);
        // Taut, both straps are straight lines.
        for side in 0..2 {
            let p = l.strap(side);
            for (i, at) in p.iter().enumerate() {
                let t = i as f32 / LINKS as f32;
                assert!(near(at.x, p[0].x + (p[LINKS].x - p[0].x) * t, 0.6) && near(at.y, p[0].y + (p[LINKS].y - p[0].y) * t, 0.6), "{side} {i} {at:?}");
            }
        }
    }

    #[test]
    fn c12_drops_in_is_caught_and_falls_asleep() {
        let mut l = Lanyard::new(HUNG);
        l.drop_in();
        // Out of sight at first: its foot is above the top of the part.
        assert!(l.hole().y + 466.0 < 0.0, "{:?}", l.hole());
        let mut lowest = 0.0f32;
        let mut slept = 0.0;
        for i in 0..900 {
            if !l.advance(FRAME) {
                slept = i as f32 * FRAME;
                break;
            }
            lowest = lowest.max(l.hole().y);
        }
        // The straps catch it, stretch, and throw it back up.
        assert!(lowest > APEX + 35.0 + 50.0 && lowest < APEX + 35.0 + 260.0 * (GIVE - 1.0), "{lowest}");
        assert!(slept > 2.0 && slept < 8.0, "{slept}");
        assert!(near(l.lean, 0.0, 0.03) && near(l.clasp().x, 500.0, 3.0));
        // Asleep it costs nothing and doesn't creep.
        let at = l.hole();
        run(&mut l, 5.0);
        assert_eq!(l.hole(), at);
    }

    #[test]
    fn c12_swings_past_the_middle_less_each_time() {
        let mut l = Lanyard::new(HUNG);
        l.push(v(3.0, 0.0));
        let (mut tops, mut best, mut side) = (vec![], 0.0f32, 0.0f32);
        for _ in 0..600 {
            l.advance(FRAME);
            if l.lean.abs() > 0.004 && l.lean.signum() != side {
                if side != 0.0 {
                    tops.push(best.to_degrees());
                }
                (side, best) = (l.lean.signum(), 0.0);
            }
            best = best.max(l.lean.abs());
        }
        assert!(tops.len() >= 4, "{tops:?}");
        assert!(tops[0] > 12.0, "{tops:?}");
        assert!(tops[3] < tops[0] * 0.5, "{tops:?}");
    }

    #[test]
    fn c12_pulled_aside_one_strap_is_tight_and_the_other_slack() {
        let mut l = Lanyard::new(HUNG);
        let at = l.hole();
        l.grab(v(at.x, at.y + 200.0));
        l.drag(v(at.x + 260.0, at.y + 60.0));
        run(&mut l, 1.5);
        let long = |p: [V; LINKS + 1]| p[0].to(p[LINKS]).len();
        assert!(long(l.strap(0)) > 258.0, "{}", long(l.strap(0)));
        assert!(long(l.strap(1)) < 235.0, "{}", long(l.strap(1)));
        // The slack one hangs below the straight line, and is as long as it was.
        let p = l.strap(1);
        let mid = v((p[0].x + p[LINKS].x) / 2.0, (p[0].y + p[LINKS].y) / 2.0);
        assert!(p[LINKS / 2].to(mid).len() > 15.0, "{:?} {mid:?}", p[LINKS / 2]);
        let real: f32 = p.windows(2).map(|w| w[0].to(w[1]).len()).sum();
        assert!(real < 262.0, "{real}");
    }

    #[test]
    fn c12_follows_the_finger_and_never_flies_apart() {
        let mut l = Lanyard::new(HUNG);
        let at = l.hole();
        l.grab(v(at.x, at.y + 200.0));
        l.drag(v(at.x - 90.0, at.y + 100.0));
        run(&mut l, 1.0);
        let spot = l.card.at.add(l.held.unwrap().1.turned(l.lean), 1.0);
        assert!(spot.to(v(at.x - 90.0, at.y + 100.0)).len() < 6.0, "{spot:?}");
        // Out of reach, then shaken as hard as a hand can.
        for i in 0..600 {
            l.drag(if i < 200 { v(4000.0, 3000.0) } else { v(500.0 + if i % 2 == 0 { 900.0 } else { -900.0 }, 300.0) });
            l.advance(FRAME);
            for side in 0..2 {
                assert!(l.hung.end(side).to(l.clasp()).len() < 260.0 * GIVE + 6.0, "{i} {:?}", l.clasp());
            }
            assert!(near(l.hole().to(l.clasp()).len(), 35.0, 6.0), "{i}");
        }
        l.let_go();
        run(&mut l, 14.0);
        assert!(!l.awake && near(l.clasp().x, 500.0, 3.0));
    }

    #[test]
    fn c12_turns_over_a_little_too_far_and_rests_on_its_back() {
        let mut l = Lanyard::new(HUNG);
        l.flip(1.0);
        let mut most = 0.0f32;
        for _ in 0..600 {
            l.advance(FRAME);
            most = most.max(l.turn);
        }
        assert!(most > PI + 0.1, "{most}");
        assert!(l.back() && near(l.turn, PI, 0.03) && !l.awake);
        // Straps never wind: the hook is on a swivel.
        assert!(near(l.strap(0)[LINKS - 1].x, 500.0 - 10.0, 2.0), "{:?}", l.strap(0)[LINKS - 1]);
        l.flip(-1.0);
        run(&mut l, 8.0);
        assert!(!l.back());
        // From any state it is in, a tap always shows the other side.
        for i in 0..12 {
            let was = l.side as i32;
            l.push(v(if i % 2 == 0 { 2.0 } else { -2.0 }, -0.5));
            run(&mut l, i as f32 * 0.11);
            let side = l.side as i32;
            l.flip(if i % 3 == 0 { -1.0 } else { 1.0 });
            run(&mut l, 9.0);
            assert_eq!((l.side as i32 - side).abs(), 1, "{i} from {was}");
        }
    }

    #[test]
    fn c12_a_scroll_makes_it_hop_and_settles() {
        let mut l = Lanyard::new(HUNG);
        let rest = l.hole().y;
        let mut highest = rest;
        for i in 0..240 {
            // A second of scrolling, then a dead stop.
            l.scroll(if i < 60 { 40.0 } else { 0.0 }, FRAME);
            l.advance(FRAME);
            highest = highest.min(l.hole().y);
        }
        assert_eq!(l.snapped(), None, "a scroll alone sets nothing off");
        assert!(rest - highest > 8.0 && rest - highest < 130.0, "{}", rest - highest);
        assert!(l.lean.abs().to_degrees() < 6.0, "{}", l.lean.to_degrees());
    }

    #[test]
    fn c12_springs_back_and_snaps_once() {
        let mut l = Lanyard::new(HUNG);
        let at = l.hole();
        l.grab(v(at.x, at.y + 200.0));
        l.drag(v(at.x, at.y + 290.0));
        run(&mut l, 0.8);
        assert!(l.stretch(0) > 0.25 && l.stretch(1) > 0.25, "{} {}", l.stretch(0), l.stretch(1));
        assert_eq!(l.snapped(), None);
        l.let_go();
        let (mut highest, mut snaps) = (at.y, vec![]);
        for _ in 0..600 {
            l.advance(FRAME);
            highest = highest.min(l.hole().y);
            snaps.extend(l.snapped());
        }
        // Up past where it hung, but still in the picture, and back to rest.
        assert!(at.y - highest > 60.0 && at.y - highest < 330.0, "{}", at.y - highest);
        assert!(!snaps.is_empty() && snaps.len() < 4 && snaps[0] > 0.6, "{snaps:?}");
        assert!(snaps.windows(2).all(|w| w[1] < w[0]), "{snaps:?}");
        assert!(near(l.hole().y, at.y, 2.0));
    }

    #[test]
    fn c12_a_strike_shakes_it_and_is_not_a_snap() {
        let mut l = Lanyard::new(HUNG);
        let rest = l.hole().y;
        l.strike();
        let (mut low, mut nod) = (rest, 0.0f32);
        for _ in 0..600 {
            l.advance(FRAME);
            low = low.max(l.hole().y);
            nod = nod.max(l.tip.abs());
            assert_eq!(l.snapped(), None);
        }
        assert!(low - rest > 5.0 && low - rest < 32.0, "{}", low - rest);
        assert!(nod > 0.05 && !l.awake, "{nod}");
    }

    #[test]
    fn c12_falls_asleep_after_whatever_was_done_to_it() {
        // The real sizes on a desktop and on a phone.
        for (down, card) in [(318.0, v(360.0, 511.0)), (190.0, v(250.0, 355.0))] {
            let mut l = Lanyard::new(Hung { neck: v(700.0, card.y * -0.25), spread: card.x * 0.33, strap: 1.0, card, hole: card.y * 0.062, hook: card.x * 0.202 }.resting(down));
            for round in 0..12 {
                match round % 4 {
                    0 => l.drop_in(),
                    1 | 2 => l.strike(),
                    _ => l.flip(1.0),
                }
                run(&mut l, 3.2);
                if round % 3 == 2 {
                    run(&mut l, 9.0);
                    assert!(!l.awake, "{round}: speed {} swing {} spin {} tipping {} turn {} lean {}", l.card.speed.len(), l.swing, l.spin, l.tipping, l.turn - l.side * PI, l.lean);
                }
            }
        }
    }

    #[test]
    fn c12_rests_where_the_page_wants_it() {
        for (down, card) in [(322.0, v(357.0, 507.0)), (185.0, v(240.0, 341.0)), (110.0, v(200.0, 284.0))] {
            let h = Hung { neck: v(300.0, -80.0), spread: card.x * 0.33, strap: 1.0, card, hole: card.y * 0.062, hook: card.x * 0.1 }.resting(down);
            let l = Lanyard::new(h);
            assert!(near(l.clasp().y, down - 80.0, 3.0), "{down} {:?}", l.clasp());
        }
    }

    #[test]
    fn c12_swings_the_same_on_every_screen() {
        let at = |frame: f32| {
            let mut l = Lanyard::new(HUNG);
            l.push(v(2.5, -1.0));
            for _ in 0..(2.0 / frame).round() as usize {
                l.advance(frame);
            }
            l.hole()
        };
        let (slow, fast) = (at(1.0 / 30.0), at(1.0 / 120.0));
        assert!(slow.to(fast).len() < 2.0, "{slow:?} {fast:?}");
    }

    #[test]
    fn c12_feels_the_same_on_a_small_screen() {
        let half = Hung { neck: v(250.0, -6.0), spread: 50.0, strap: 130.0, card: v(175.0, 248.5), hole: 15.5, hook: 17.5 };
        let (mut a, mut b) = (Lanyard::new(HUNG), Lanyard::new(half));
        for l in [&mut a, &mut b] {
            l.push(v(2.0, 0.0));
            run(l, 0.6);
        }
        assert!(near(a.lean, b.lean, 0.03), "{} {}", a.lean, b.lean);
    }

    #[test]
    fn c12_can_be_hung_elsewhere_without_a_jolt() {
        let mut l = Lanyard::new(HUNG);
        l.push(v(1.0, 0.0));
        run(&mut l, 0.3);
        let (lean, stir) = (l.lean, l.stir());
        l.hang(Hung { neck: v(700.0, -12.0), ..HUNG });
        assert!(near(l.lean, lean, 1e-4) && near(l.stir(), stir, 1.0));
        assert!(near(l.clasp().x, 700.0, 60.0));
    }

    #[test]
    #[ignore = "prints how it feels, for tuning"]
    fn feel() {
        let show = |name: &str, l: &mut Lanyard, seconds: f32| {
            print!("{name:9}");
            for half in 0..(seconds * 2.0) as usize {
                let (mut lean, mut y, mut x) = (0.0f32, (1e9f32, -1e9f32), 0.0f32);
                for _ in 0..30 {
                    l.advance(FRAME);
                    lean = lean.max(l.lean.abs());
                    y = (y.0.min(l.hole().y), y.1.max(l.hole().y));
                    x = x.max((l.hole().x - 500.0).abs());
                }
                print!(" {:.1}s {:.0}° x{x:.0} y{:.0}..{:.0}{}", half as f32 / 2.0 + 0.5, lean.to_degrees(), y.0, y.1, if l.awake { "" } else { " zz" });
            }
            println!();
        };
        for (name, hook, down) in [("old hook", 36.4, 354.0), ("hook", 72.7, 318.0)] {
            let mut l = Lanyard::new(Hung { neck: v(500.0, -128.0), spread: 119.0, strap: 1.0, card: v(360.0, 511.0), hole: 31.7, hook }.resting(down));
            l.drop_in();
            show(name, &mut l, 6.0);
        }
        let mut l = Lanyard::new(HUNG);
        l.push(v(3.0, 0.0));
        show("push", &mut l, 6.0);
        let at = l.hole();
        l.grab(v(at.x, at.y + 200.0));
        l.drag(v(at.x + 320.0, at.y - 60.0));
        show("held", &mut l, 1.0);
        l.let_go();
        show("let go", &mut l, 7.0);
    }

    #[test]
    fn c12_the_ink_stirs_only_while_the_card_does() {
        let mut ink = Ink::new();
        let before = ink.cells;
        assert!(!ink.stir(1.0, 0.0));
        assert_eq!(ink.cells, before);
        assert!(ink.stir(1.0, 3.0));
        let changed = (0..INK).filter(|i| ink.cells[i * 4 + 3] != before[i * 4 + 3]).count();
        assert!(changed > 15 && changed < 70, "{changed}");
    }
}
