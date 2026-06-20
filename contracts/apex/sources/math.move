/// Fixed-point math helpers.
/// sqrt_floor algorithm sourced from OpenZeppelin Contracts for Sui (MIT licence).
module apex::apex_math;

const SCALE: u256 = 1_000_000_000;

/// Fixed-point square root.
/// Input/output: u64 values scaled by 1e9  (value = actual × 1e9).
/// Uses u256 internally so intermediate products never overflow.
public(package) fun sqrt_fp(x: u64): u64 {
    // sqrt(x / SCALE) × SCALE  =  sqrt(x × SCALE)
    (sqrt_floor((x as u256) * SCALE) as u64)
}

/// Integer floor-sqrt on u256 — Newton-Raphson from OpenZeppelin Contracts for Sui.
fun sqrt_floor(a: u256): u256 {
    if (a <= 1) return a;

    let mut aa = a;
    let mut xn: u256 = 1;

    if (aa >= (1 << 128)) { aa = aa >> 128; xn = xn << 64; };
    if (aa >= (1 << 64))  { aa = aa >> 64;  xn = xn << 32; };
    if (aa >= (1 << 32))  { aa = aa >> 32;  xn = xn << 16; };
    if (aa >= (1 << 16))  { aa = aa >> 16;  xn = xn << 8;  };
    if (aa >= (1 << 8))   { aa = aa >> 8;   xn = xn << 4;  };
    if (aa >= (1 << 4))   { aa = aa >> 4;   xn = xn << 2;  };
    if (aa >= (1 << 2))   {                 xn = xn << 1;  };

    xn = (3 * xn) >> 1;
    xn = (xn + a / xn) >> 1;
    xn = (xn + a / xn) >> 1;
    xn = (xn + a / xn) >> 1;
    xn = (xn + a / xn) >> 1;
    xn = (xn + a / xn) >> 1;
    xn = (xn + a / xn) >> 1;

    if (xn > a / xn) { xn - 1 } else { xn }
}
