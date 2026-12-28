type Player = (typeof import("./players_150.json"))[number];
export const squadRole = (p: Player) =>
  p.role === "Finisher"
    ? "All-rounder · medium"
    : p.role === "All-rounder"
      ? "All-rounder · medium"
      : p.role;
export const canBowl = (p: Player) =>
  /Fast|spin|All-rounder/.test(squadRole(p));
export function validXI(players: Player[]) {
  const count = (r: RegExp) =>
    players.filter((p) => r.test(squadRole(p))).length;
  return (
    players.length === 11 &&
    new Set(players).size === 11 &&
    count(/Keeper/) === 1 &&
    count(/All-rounder/) === 2 &&
    count(/Fast/) === 2 &&
    count(/spin/) === 1
  );
}
export function bestXI(list: Player[]) {
  const merit = (i: number) => {
    const p = list[i],
      r = p.ratings;
    return (
      (p.role.includes("spin") ? r.spinRating : r.paceRating) +
      r.controlRating +
      r.stamina * 0.5
    );
  };
  const take = (pattern: RegExp, n: number) =>
    list
      .map((_, i) => i)
      .filter((i) => pattern.test(squadRole(list[i])))
      .sort((a, b) => merit(b) - merit(a))
      .slice(0, n);
  return [0, 1, 2, 3, 4, 14, 5, 6, ...take(/Fast/, 2), ...take(/spin/, 1)];
}
export function choices(list: Player[], history: number[], overs: number) {
  const used = new Set(history),
    extra = history.length > used.size;
  return list.flatMap((p, i) => {
    if (!canBowl(p)) return [];
    const done = history.filter((v) => v === i).length;
    const cap =
      overs === 5 ? (!extra || done === 2 ? 2 : 1) : Math.ceil(overs / 5);
    let reason =
      history.at(-1) === i
        ? "Previous over"
        : done >= cap
          ? "Quota used"
          : overs === 5 && used.size === 4 && !done
            ? "Four bowlers only"
            : "";
    // Leave sufficient intervening overs for every remaining spell.
    if (!reason && (overs === 20 || overs === 10)) {
      const left = overs - history.length - 1;
      if (
        list.some(
          (q, j) =>
            canBowl(q) &&
            cap - history.filter((v) => v === j).length - Number(i === j) >
              (j === i ? Math.floor(left / 2) : Math.ceil(left / 2)),
        )
      )
        reason = "Save for later";
    }
    return [
      {
        i,
        name: p.name,
        role: squadRole(p),
        done,
        cap,
        reason,
        rating: p.role.includes("spin")
          ? p.ratings.spinRating
          : p.ratings.paceRating,
      },
    ];
  });
}
