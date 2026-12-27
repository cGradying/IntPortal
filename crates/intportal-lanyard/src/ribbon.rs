//! Turns a strap's points into slices of cloth to paint: where it is straight one slice does, however long.

#[cfg(target_arch = "wasm32")]
use crate::bare::Math;
use crate::{LINKS, V};

/// f32s in a slice: the six numbers of its transform, where in the cloth it starts, how long it is there, and how much
/// of the light it has lost.
pub const SLICE: usize = 9;
/// Points per link, on a smooth line through all of them.
const FINE: usize = 4;
/// The most slices one strap can take.
pub const MOST: usize = LINKS * FINE;
/// Turns smaller than this stay in one slice.
const STRAIGHT: f32 = 0.018;

fn spot(p: &[V; LINKS + 1], k: usize) -> V {
    let (i, t) = ((k / FINE).min(LINKS - 1), (k - (k / FINE).min(LINKS - 1) * FINE) as f32 / FINE as f32);
    let (a, b, c, d) = (p[i.saturating_sub(1)], p[i], p[i + 1], p[(i + 2).min(LINKS)]);
    let f = |a: f32, b: f32, c: f32, d: f32| 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t);
    V { x: f(a.x, b.x, c.x, d.x), y: f(a.y, b.y, c.y, d.y) }
}
fn apart(a: f32, b: f32) -> f32 {
    let d = a - b;
    d.sin().atan2(d.cos())
}

/// Fills `out` and says how many slices it took. `wide` is the strap's width and `scale` the screen's, both for paint in
/// device pixels. A strap `drawn` to more than its length gets thinner, and its weave longer.
pub fn ribbon(points: &[V; LINKS + 1], wide: f32, scale: f32, drawn: f32, out: &mut [f32]) -> usize {
    let thin = 1.0 / (1.0 + 0.85 * (drawn - 1.0));
    let half = wide / 2.0 * thin;
    let (mut n, mut run, mut k, mut last) = (0, 0.0f32, 0, None);
    while k < MOST {
        let from = spot(points, k);
        let way = |a: V, b: V| (b.y - a.y).atan2(b.x - a.x);
        let first = way(from, spot(points, k + 1));
        let mut end = k + 1;
        while end < MOST && apart(way(spot(points, end), spot(points, end + 1)), first).abs() < STRAIGHT {
            end += 1;
        }
        k = end;
        let to = spot(points, end);
        let long = (to.x - from.x).hypot(to.y - from.y);
        if long < 0.01 {
            continue;
        }
        // The cloth's own down goes along the strap. Its corners reach a little into the next slice, so a bend has no gap.
        let along = way(from, to);
        let bend = last.map_or(0.0, |l| apart(along, l).abs());
        let over = 0.6 + (half * (bend / 2.0).min(0.8).tan());
        let (s, c) = (along - core::f32::consts::FRAC_PI_2).sin_cos();
        let start = run - over;
        let slice = [
            c * thin,
            s * thin,
            -s * drawn,
            c * drawn,
            (from.x - c * half + s * run) * scale,
            (from.y - s * half - c * run) * scale,
            start / drawn * scale,
            (long + over * 2.0) / drawn * scale,
            (bend * 0.5).min(0.35),
        ];
        out[n * SLICE..(n + 1) * SLICE].copy_from_slice(&slice);
        n += 1;
        run += long;
        last = Some(along);
    }
    n
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::v;

    #[test]
    fn a_taut_strap_is_one_slice_and_lands_where_it_should() {
        let mut p = [v(0.0, 0.0); LINKS + 1];
        for (i, p) in p.iter_mut().enumerate() {
            *p = v(100.0, i as f32 * 20.0);
        }
        let mut out = [0.0; MOST * SLICE];
        assert_eq!(ribbon(&p, 30.0, 2.0, 1.0, &mut out), 1);
        let [a, b, _, _, e, f, from, long, _] = out[..SLICE] else { panic!() };
        // Its left edge is at 85 px, twice that in device pixels, and it is 200 px long with a hair on each end.
        assert!((a - 1.0).abs() < 1e-3 && b.abs() < 1e-3);
        assert!((e - 170.0).abs() < 0.1 && (f + from + 1.2).abs() < 0.1);
        assert!((long - 402.4).abs() < 0.2);
    }

    #[test]
    fn a_stretched_strap_is_thinner_and_as_long_as_its_ends_are_apart() {
        let mut p = [v(0.0, 0.0); LINKS + 1];
        for (i, p) in p.iter_mut().enumerate() {
            *p = v(100.0, i as f32 * 26.0);
        }
        let mut out = [0.0; MOST * SLICE];
        assert_eq!(ribbon(&p, 30.0, 1.0, 1.3, &mut out), 1);
        let corner = |x: f32, y: f32| (out[0] * x + out[2] * y + out[4], out[1] * x + out[3] * y + out[5]);
        let (from, to) = (corner(0.0, out[6]), corner(30.0, out[6] + out[7]));
        assert!((to.0 - from.0 - 23.9).abs() < 0.2, "{from:?} {to:?}");
        assert!((to.1 - from.1 - 261.2).abs() < 0.2, "{from:?} {to:?}");
    }

    #[test]
    fn a_bent_strap_is_cut_and_its_slices_meet() {
        let mut p = [v(0.0, 0.0); LINKS + 1];
        for (i, p) in p.iter_mut().enumerate() {
            let t = i as f32 / LINKS as f32 * 3.0;
            *p = v(100.0 * t.sin(), 100.0 * t.cos());
        }
        let mut out = [0.0; MOST * SLICE];
        let n = ribbon(&p, 20.0, 1.0, 1.0, &mut out);
        assert!(n > 12, "{n}");
        // The middle of each slice's far end is the middle of the next one's near end.
        let mid = |s: &[f32], y: f32| (s[0] * 10.0 + s[2] * y + s[4], s[1] * 10.0 + s[3] * y + s[5]);
        for i in 0..n - 1 {
            let (a, b) = (&out[i * SLICE..], &out[(i + 1) * SLICE..]);
            let over = |s: &[f32]| 0.6 + s[8].tan() * 10.0;
            let (far, near) = (mid(a, a[6] + a[7] - over(a)), mid(b, b[6] + over(b)));
            assert!((far.0 - near.0).hypot(far.1 - near.1) < 0.05, "{i} {far:?} {near:?}");
        }
    }
}
