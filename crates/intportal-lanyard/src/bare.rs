//! What the standard library would bring to the browser, without it: a fifth of the size.

// The compiler ships these for every target that has no maths library of its own.
extern "C" {
    fn sinf(x: f32) -> f32;
    fn cosf(x: f32) -> f32;
    fn tanf(x: f32) -> f32;
    fn expf(x: f32) -> f32;
    fn atan2f(y: f32, x: f32) -> f32;
    fn sqrtf(x: f32) -> f32;
    fn roundf(x: f32) -> f32;
}

/// The same names as on `f32` in the standard library, so the rest of the crate reads the same with and without it.
pub trait Math: Sized {
    fn sin(self) -> f32;
    fn cos(self) -> f32;
    fn sin_cos(self) -> (f32, f32);
    fn tan(self) -> f32;
    fn exp(self) -> f32;
    fn atan2(self, x: f32) -> f32;
    fn sqrt(self) -> f32;
    fn hypot(self, y: f32) -> f32;
    fn round(self) -> f32;
}
// SAFETY (all of them): plain functions of numbers.
impl Math for f32 {
    fn sin(self) -> f32 {
        unsafe { sinf(self) }
    }
    fn cos(self) -> f32 {
        unsafe { cosf(self) }
    }
    fn sin_cos(self) -> (f32, f32) {
        (self.sin(), self.cos())
    }
    fn tan(self) -> f32 {
        unsafe { tanf(self) }
    }
    fn exp(self) -> f32 {
        unsafe { expf(self) }
    }
    fn atan2(self, x: f32) -> f32 {
        unsafe { atan2f(self, x) }
    }
    fn sqrt(self) -> f32 {
        unsafe { sqrtf(self) }
    }
    fn hypot(self, y: f32) -> f32 {
        (self * self + y * y).sqrt()
    }
    fn round(self) -> f32 {
        unsafe { roundf(self) }
    }
}

/// A bug here stops the lanyard, not the page: the call throws, and the page puts the card away.
#[panic_handler]
fn stop(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}
