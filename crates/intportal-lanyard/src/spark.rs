//! What a snap sets off: a wave runs out from the clasp through the dots on the wall, and embers fly off the card.
//! Squares only, in the portal's own tones, and the wave thins out through the portal's own dither.

#[cfg(target_arch = "wasm32")]
use crate::bare::Math;
use crate::{v, V};

/// The wall's dots are this far apart, in px, the first at half of it.
pub const GRID: f32 = 18.0;
/// i16s in a square: x, y, size, tone (0 the brightest).
pub const SQUARE: usize = 4;
/// The most squares in one picture.
pub const MOST: usize = 2200;
pub const TONES: i16 = 5;
const WAVES: usize = 3;
const EMBERS: usize = 72;
/// How long a wave runs, in seconds.
const LASTS: f32 = 0.95;
const DITHER: [[u8; 4]; 4] = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

#[derive(Clone, Copy, Default)]
struct Wave {
    at: V,
    age: f32,
    force: f32,
}
#[derive(Clone, Copy, Default)]
struct Ember {
    at: V,
    speed: V,
    left: f32,
    life: f32,
    size: f32,
}
pub struct Sparks {
    waves: [Wave; WAVES],
    embers: [Ember; EMBERS],
    /// The card's height: everything is measured in it.
    unit: f32,
    seed: u32,
    next: usize,
}
impl Default for Sparks {
    fn default() -> Self {
        Sparks { waves: Default::default(), embers: [Ember::default(); EMBERS], unit: 1.0, seed: 0x5bd1_e995, next: 0 }
    }
}

impl Sparks {
    fn roll(&mut self) -> f32 {
        self.seed ^= self.seed << 13;
        self.seed ^= self.seed >> 17;
        self.seed ^= self.seed << 5;
        (self.seed >> 8) as f32 / (1 << 24) as f32
    }
    /// `force` from 0 to 1. The wave starts at `clasp`; the embers leave the edges of a card of size `card` around
    /// `middle` that leans by `lean`.
    pub fn snap(&mut self, force: f32, clasp: V, middle: V, card: V, lean: f32) {
        self.unit = card.y;
        let oldest = (0..WAVES).max_by(|a, b| self.waves[*a].age.total_cmp(&self.waves[*b].age)).unwrap_or(0);
        let free = (0..WAVES).find(|i| self.waves[*i].force == 0.0).unwrap_or(oldest);
        self.waves[free] = Wave { at: clasp, age: 0.0, force };
        for _ in 0..(12.0 + 34.0 * force) as usize {
            // A spot on the card's edge, and the way out from there.
            let (along, side) = (self.roll() * 2.0 - 1.0, self.roll());
            let (edge, out) = match side {
                s if s < 0.3 => (v(-1.0, along), v(-1.0, 0.0)),
                s if s < 0.6 => (v(1.0, along), v(1.0, 0.0)),
                s if s < 0.85 => (v(along, -1.0), v(0.0, -1.0)),
                _ => (v(along, 1.0), v(0.0, 1.0)),
            };
            let fast = card.y * (0.5 + 1.7 * self.roll()) * (0.55 + 0.6 * force);
            let aside = card.y * (self.roll() - 0.5) * 0.9;
            let speed = v(out.x * fast - out.y * aside, out.y * fast + out.x * aside - card.y * 0.7).turned(lean);
            let life = 0.45 + 0.75 * self.roll();
            let at = middle.add(v(edge.x * card.x / 2.0, edge.y * card.y / 2.0).turned(lean), 1.0);
            self.embers[self.next] = Ember { at, speed, left: life, life, size: 3.0 + 3.0 * (self.roll() * 2.4).round() };
            self.next = (self.next + 1) % EMBERS;
        }
    }

    /// Moves on by `dt` seconds. Says whether anything is left to paint.
    pub fn advance(&mut self, dt: f32) -> bool {
        let mut left = false;
        for w in self.waves.iter_mut().filter(|w| w.force > 0.0) {
            w.age += dt;
            if w.age > LASTS {
                w.force = 0.0;
            }
            left |= w.force > 0.0;
        }
        for e in self.embers.iter_mut().filter(|e| e.left > 0.0) {
            e.left -= dt;
            let slow = 1.0 - (2.2 * dt).min(0.5);
            e.speed = v(e.speed.x * slow, e.speed.y * slow + self.unit * 3.4 * dt);
            e.at = e.at.add(e.speed, dt);
            left |= e.left > 0.0;
        }
        left
    }

    /// Writes the squares of a wall of `w` by `h` px into `out`, and says how many.
    pub fn paint(&self, w: f32, h: f32, out: &mut [i16]) -> usize {
        let mut n = 0;
        let mut put = |x: f32, y: f32, size: f32, tone: f32| {
            if n < MOST {
                let half = size / 2.0;
                out[n * SQUARE..(n + 1) * SQUARE].copy_from_slice(&[(x - half) as i16, (y - half) as i16, size as i16, (tone as i16).clamp(0, TONES - 1)]);
                n += 1;
            }
        };
        for wave in self.waves.iter().filter(|w| w.force > 0.0) {
            let t = wave.age / LASTS;
            // Fast at first, then it runs out of breath.
            let front = self.unit * (0.7 + 1.5 * wave.force) * (1.0 - (1.0 - t) * (1.0 - t));
            let deep = self.unit * (0.16 + 0.14 * wave.force) * (1.0 + t * 0.6);
            let strong = (1.0 - t) * (0.55 + 0.75 * wave.force);
            let first = |a: f32| (((a - front) / GRID) as i32).max(0);
            let last = |a: f32, most: f32| (((a + front) / GRID) as i32).min((most / GRID) as i32);
            for j in first(wave.at.y)..=last(wave.at.y, h) {
                for i in first(wave.at.x)..=last(wave.at.x, w) {
                    let (x, y) = ((i as f32 + 0.5) * GRID, (j as f32 + 0.5) * GRID);
                    let behind = (front - (x - wave.at.x).hypot(y - wave.at.y)) / deep;
                    if !(0.0..1.0).contains(&behind) {
                        continue;
                    }
                    let level = strong * (1.0 - behind * 0.55);
                    if level * 16.0 <= DITHER[(j & 3) as usize][(i & 3) as usize] as f32 {
                        continue;
                    }
                    let tone = behind * 3.6 + t * 1.5;
                    put(x, y, (10.0 - tone * 1.7).max(3.0), tone);
                }
            }
        }
        for e in self.embers.iter().filter(|e| e.left > 0.0) {
            // On the page's 3 px squares, like everything pixelled here.
            let on = |a: f32| (a / 3.0).round() * 3.0;
            let gone = 1.0 - e.left / e.life;
            put(on(e.at.x), on(e.at.y), if gone > 0.7 { 3.0 } else { e.size }, gone * 4.6);
        }
        n
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const CARD: V = v(350.0, 497.0);
    fn snapped(force: f32) -> Sparks {
        let mut s = Sparks::default();
        s.snap(force, v(700.0, 200.0), v(700.0, 450.0), CARD, 0.0);
        s
    }
    fn squares(s: &Sparks) -> Vec<[i16; 4]> {
        let mut out = vec![0; MOST * SQUARE];
        let n = s.paint(1440.0, 860.0, &mut out);
        out[..n * SQUARE].chunks(SQUARE).map(|c| [c[0], c[1], c[2], c[3]]).collect()
    }
    /// The wave's squares sit on the wall's dots; embers don't have to.
    fn far(s: &Sparks) -> f32 {
        let mut waves_only = Sparks { embers: [Ember::default(); EMBERS], ..Default::default() };
        waves_only.waves = s.waves;
        waves_only.unit = s.unit;
        squares(&waves_only).iter().map(|q| {
            let (x, y) = (q[0] as f32 + q[2] as f32 / 2.0, q[1] as f32 + q[2] as f32 / 2.0);
            assert!(((x - 9.0).rem_euclid(18.0)).min(18.0 - (x - 9.0).rem_euclid(18.0)) <= 1.01, "{q:?} is off the dots");
            (x - 700.0).hypot(y - 200.0)
        }).fold(0.0, f32::max)
    }

    #[test]
    fn c12_a_snap_runs_out_through_the_dots_and_ends() {
        let mut s = snapped(1.0);
        let mut was = 0.0;
        for _ in 0..4 {
            assert!(s.advance(0.1));
            let now = far(&s);
            assert!(now > was, "{now} {was}");
            was = now;
        }
        assert!(was > 600.0, "{was}");
        for _ in 0..90 {
            s.advance(1.0 / 60.0);
        }
        assert!(!s.advance(1.0 / 60.0));
        assert!(squares(&s).is_empty());
    }

    #[test]
    fn c12_a_harder_snap_goes_further_and_throws_more() {
        let (mut soft, mut hard) = (snapped(0.2), snapped(1.0));
        soft.advance(0.4);
        hard.advance(0.4);
        assert!(far(&hard) > far(&soft) * 1.4);
        let flying = |s: &Sparks| s.embers.iter().filter(|e| e.left > 0.0).count();
        assert!(flying(&hard) > flying(&soft));
    }

    #[test]
    fn c12_the_picture_never_overflows() {
        let mut s = Sparks::default();
        for _ in 0..9 {
            s.snap(1.0, v(1280.0, 700.0), v(1280.0, 900.0), v(400.0, 568.0), 0.4);
            s.advance(0.12);
        }
        let mut out = vec![0; MOST * SQUARE];
        assert!(s.paint(2560.0, 1440.0, &mut out) <= MOST);
    }
}
