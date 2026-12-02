import type { FlowRegime } from '../types';

export interface FrictionFactorSolution {
  /** Darcy friction factor f (explicitly Darcy f = 4 * Fanning f_F). */
  darcyF: number;
  regime: FlowRegime;
  warning?: string;
}

const LAMINAR_UPPER_RE = 2300;
const TURBULENT_LOWER_RE = 4000;
const MAX_NEWTON_ITERATIONS = 30;
const RESIDUAL_TOLERANCE = 1e-14;

/**
 * Evaluates the implicit Colebrook-White residual:
 *   R(f) = 1/sqrt(f) + 2 * log10((eps/D)/3.7 + 2.51 / (Re * sqrt(f)))
 * An exact solution satisfies R(f) = 0.
 */
export function colebrookWhiteResidual(
  darcyF: number,
  reynolds: number,
  relativeRoughness: number,
): number {
  if (darcyF <= 0 || reynolds <= 0) return Number.NaN;
  const x = 1 / Math.sqrt(darcyF);
  const a = Math.max(0, relativeRoughness) / 3.7;
  const b = 2.51 / reynolds;
  return x + 2 * Math.log10(a + b * x);
}

/**
 * Solves the implicit Colebrook-White equation for turbulent Darcy friction factor f
 * using Haaland (1983) initial seed + Newton-Raphson iteration to residual < 1e-13.
 */
function solveColebrookWhite(reynolds: number, relativeRoughness: number): number {
  const epsOverD = Math.max(0, Number.isFinite(relativeRoughness) ? relativeRoughness : 0);
  const a = epsOverD / 3.7;
  const b = 2.51 / reynolds;

  // Haaland (1983) explicit seed for x = 1 / sqrt(f)
  const haalandArg = Math.pow(a, 1.11) + 6.9 / reynolds;
  let x = -1.8 * Math.log10(haalandArg);
  if (!Number.isFinite(x) || x <= 0) {
    x = 5.0;
  }

  for (let iter = 0; iter < MAX_NEWTON_ITERATIONS; iter += 1) {
    const arg = a + b * x;
    const gx = x + 2 * Math.log10(arg);
    if (Math.abs(gx) < RESIDUAL_TOLERANCE) {
      break;
    }
    const gpx = 1 + (2 * b) / (arg * Math.LN10);
    const step = gx / gpx;
    x -= step;
    if (Math.abs(step) < RESIDUAL_TOLERANCE * Math.max(1, Math.abs(x))) {
      break;
    }
  }

  return 1 / (x * x);
}

/**
 * Computes the Darcy friction factor f (NOT Fanning f/4!) across all flow regimes:
 * - Re <= 0: ZERO_FLOW (f = 0)
 * - 0 < Re < 2300: LAMINAR (exact Hagen-Poiseuille Darcy f = 64 / Re)
 * - 2300 <= Re <= 4000: TRANSITIONAL (C0 linear interpolation between 64/2300 and f_CW(4000, eps/D) + mandatory warning)
 * - Re > 4000: TURBULENT (Haaland seed + Newton-Raphson Colebrook-White to residual < 1e-13)
 */
export function solveDarcyFrictionFactor(
  reynolds: number,
  relativeRoughness: number,
): FrictionFactorSolution {
  if (!Number.isFinite(reynolds) || reynolds <= 0) {
    return {
      darcyF: 0,
      regime: 'ZERO_FLOW',
    };
  }

  if (reynolds < LAMINAR_UPPER_RE) {
    return {
      darcyF: 64 / reynolds,
      regime: 'LAMINAR',
    };
  }

  const epsOverD = Math.max(0, Number.isFinite(relativeRoughness) ? relativeRoughness : 0);

  if (reynolds > TURBULENT_LOWER_RE) {
    return {
      darcyF: solveColebrookWhite(reynolds, epsOverD),
      regime: 'TURBULENT',
    };
  }

  // Transitional regime: 2300 <= Re <= 4000
  const fLamBoundary = 64 / LAMINAR_UPPER_RE;
  const fTurbBoundary = solveColebrookWhite(TURBULENT_LOWER_RE, epsOverD);
  const frac = (reynolds - LAMINAR_UPPER_RE) / (TURBULENT_LOWER_RE - LAMINAR_UPPER_RE);
  const darcyF = fLamBoundary + frac * (fTurbBoundary - fLamBoundary);

  return {
    darcyF,
    regime: 'TRANSITIONAL',
    warning:
      'Transitional flow regime (2,300 ≤ Re ≤ 4,000): Darcy f is linearly interpolated between laminar (64/2300) and turbulent Colebrook-White (Re = 4,000) per ASHRAE Ch. 22 / Crane TP-410; flow is unstable and continuous operation in this band should be avoided.',
  };
}
