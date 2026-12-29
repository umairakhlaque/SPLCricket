/** Every gameplay number worth adjusting, in one place. Lengths in metres, times in seconds. */
export type Difficulty = "Beginner" | "Amateur" | "Professional" | "International" | "Legend";
export const difficulties: Difficulty[] = ["Beginner", "Amateur", "Professional", "International", "Legend"];
export const tuning = {
  /** How long the pitch marker shows before the bowler starts running. */
  anticipation: { Beginner: 2, Amateur: 1.75, Professional: 1.5, International: 1, Legend: 0.5 } as Record<Difficulty, number>,
  /** Difficulties that also see the direction of turn. */
  turnArrows: ["Beginner", "Amateur"] as Difficulty[],
  /** Aim and stroke lock this long before contact, when the downswing starts. */
  commit: 0.125,
  /** Share of pace the ball loses to the air between hand and bat, each side of the average. */
  airDrag: 0.055,
  pace: { yellow: 125, red: 140 },
  /** Degrees of turn off the pitch. */
  turn: { moderate: 2.4, sharp: 4.4, full: 7.5 },
  grip: { Hard: 1.3, Green: 1.2, Dry: 2.7, Damp: 1.45 } as Record<string, number>,
  spin: { baseRpm: 1450, perRating: 11, dew: 0.4, wear: 0.22, moisture: 0.12, perKmh: 0.006, neutralKmh: 88 },
  /** Execution quality. Weights are normalised, so they need not add up to one. */
  weights: { timing: 0.3, suitability: 0.2, footwork: 0.15, ability: 0.15, confidence: 0.1, delivery: 0.1 },
  /** Lift in difficulty for harder strokes. */
  effort: { B: -0.12, A: -0.03, J: 0, S: 0.02, L: 0.05, D: 0.12, K: 0.12 } as Record<string, number>,
  loftEffort: 0.035,
  /** Bat-speed contribution to the ball, m/s, off the middle. */
  exit: { B: 7.5, A: 17, J: 22, S: 24.8, L: 22, D: 28.4, K: 26.6 } as Record<string, number>,
  bat: { half: 0.054, ball: 0.036, clean: 0.037, scatterWorst: 0.128, mismatch: 0.026, scatterBest: 0.036, lengthwise: 2.6 },
  /** Slowing of a rolling ball, m/s². */
  /** Share of the ball's pace a thin edge keeps. */
  edgePace: 0.72,
  outfield: 4.7,
  timing: { window: 0.112, drift: 0.32, auto: 0.085 },
  direction: { worst: 0.38, best: 0.035 },
  reach: 0.56,
  /** How far the batter steps toward the aim, in metres. */
  stride: 0.26,
  confidence: {
    start: { elite: 48, aggressive: 46, technical: 43, anchor: 40, finisher: 45, battingAll: 36, bowlingAll: 31, bowler: 22 },
    event: { defence: 2, single: 3, twos: 4, four: 6, six: 8, firstMilestone: 5, secondMilestone: 8, beaten: -5, edge: -4, dropped: -8, narrowLbw: -5, partnerOut: -3 },
    /** Benefits at full confidence. Low confidence costs the same amounts. */
    cap: { timing: 0.12, direction: 0.1, power: 0.05 },
    /** Well-played balls needed for each milestone, by overs per side. */
    milestones: { 1: [2, 4], 3: [2, 4], 5: [3, 5], 10: [4, 7], 20: [5, 10] } as Record<number, [number, number]>,
    /** Contact quality at or above this counts as controlled. */
    controlled: 0.5,
  },
  balance: { batting: 0.46, bowling: 0.4, fielding: 0.14, tolerance: 0.02, identity: 3.5 },
  ai: { memory: 8, adapt: 0.55, repeat: 2, big: 0.69, whim: 0.9 },
};
export type ConfidenceState = "Struggling" | "Settling" | "Comfortable" | "Established" | "Dominant" | "In the zone";
export function confidenceState(v: number): ConfidenceState {
  return v <= 20 ? "Struggling" : v <= 40 ? "Settling" : v <= 60 ? "Comfortable" : v <= 80 ? "Established" : v <= 95 ? "Dominant" : "In the zone";
}
