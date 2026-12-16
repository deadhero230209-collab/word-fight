export const START_ELO = 1000;
export const MIN_ELO = 100;
export const ELO_K = 60;
export const ELO_K_CALIBRATION = 90;
export const CALIBRATION_MATCHES = 5;

export interface EloInput {
  ratingA: number;
  ratingB: number;
  scoreA: number;
  scoreB: number;
  maxScore: number;
  isCalibrationA?: boolean;
  isCalibrationB?: boolean;
  /**
   * Optional explicit margin ratio (0..1). Used when the match ended by HP or forfeit,
   * where the margin is not expressed by the point difference.
   */
  marginRatio?: number;
  /** Explicit winner. Defaults to scoreA > scoreB. */
  winner?: 'A' | 'B';
}

export interface EloBreakdown {
  /** Part of the delta that comes from the base formula (M = 1) */
  base: number;
  /** Extra (or reduced) delta caused by the margin multiplier */
  margin: number;
}

export interface EloResult {
  deltaA: number;
  deltaB: number;
  newRatingA: number;
  newRatingB: number;
  expectedA: number;
  expectedB: number;
  marginMultiplier: number;
  breakdownA: EloBreakdown;
  breakdownB: EloBreakdown;
}

export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

export function marginMultiplierFor(ratio: number): number {
  const r = Math.min(1, Math.max(0, ratio));
  return 0.8 + 0.6 * r;
}

export function calculateMatchElo(input: EloInput): EloResult {
  const { ratingA, ratingB, scoreA, scoreB, maxScore } = input;

  const expectedA = expectedScore(ratingA, ratingB);
  const expectedB = 1 - expectedA;

  const aWon = input.winner ? input.winner === 'A' : scoreA > scoreB;
  const actualA = aWon ? 1 : 0;
  const actualB = 1 - actualA;

  const marginRatio =
    input.marginRatio ?? Math.min(1, Math.abs(scoreA - scoreB) / Math.max(1, maxScore));
  const marginMultiplier = marginMultiplierFor(marginRatio);

  const kA = input.isCalibrationA ? ELO_K_CALIBRATION : ELO_K;
  const kB = input.isCalibrationB ? ELO_K_CALIBRATION : ELO_K;

  const rawDeltaA = Math.round(kA * marginMultiplier * (actualA - expectedA));
  const rawDeltaB = Math.round(kB * marginMultiplier * (actualB - expectedB));

  const newRatingA = Math.max(MIN_ELO, ratingA + rawDeltaA);
  const newRatingB = Math.max(MIN_ELO, ratingB + rawDeltaB);
  const deltaA = newRatingA - ratingA;
  const deltaB = newRatingB - ratingB;

  const baseA = Math.round(kA * (actualA - expectedA));
  const baseB = Math.round(kB * (actualB - expectedB));

  return {
    deltaA,
    deltaB,
    newRatingA,
    newRatingB,
    expectedA,
    expectedB,
    marginMultiplier: Number(marginMultiplier.toFixed(2)),
    breakdownA: { base: baseA, margin: deltaA - baseA },
    breakdownB: { base: baseB, margin: deltaB - baseB },
  };
}
