import { random } from "../../games/spl-t20-cricket/src/physics/match.ts";
export function tournament(
  home: number,
  away: number,
  mode: string,
  seed: number,
  outcomes: boolean[],
) {
  const teams = [
    home,
    away,
    ...Array.from({ length: 10 }, (_, i) => i).filter(
      (i) => i !== home && i !== away,
    ),
  ];
  let game = 0,
    played = 0;
  const points = Array(10).fill(0);
  let next: { opponent: number; round: string } | undefined;
  function fixture(a: number, b: number, round: string) {
    const sample = random(seed + game++);
    let firstWins = sample > 0.5;
    if (a === home || b === home) {
      if (played >= outcomes.length && !next)
        next = { opponent: a === home ? b : a, round };
      firstWins = (outcomes[played++] ?? true) === (a === home);
    }
    return firstWins ? [a, b] : [b, a];
  }
  let winner;
  if (mode.startsWith("5")) {
    const qualifier = fixture(home, away, "Play-in")[0];
    const a = fixture(qualifier, teams[2], "Semi-final")[0],
      b = fixture(teams[3], teams[4], "Semi-final")[0];
    winner = fixture(a, b, "Final")[0];
  } else {
    for (let i = 0; i < 10; i++)
      for (let j = i + 1; j < 10; j++)
        points[
          fixture(teams[i], teams[j], "League · Round " + (i === 0 ? j : i))[0]
        ] += 2;
    const [a, b, c, d] = teams.sort(
      (a, b) => points[b] - points[a] || random(seed + a) - random(seed + b),
    );
    const [finalist, loser] = fixture(a, b, "Qualifier 1");
    const survivor = fixture(c, d, "Eliminator")[0];
    winner = fixture(
      finalist,
      fixture(loser, survivor, "Qualifier 2")[0],
      "Grand final",
    )[0];
  }
  return { next, winner, points };
}
