export function aim(keys: Set<string>) {
  const x = Number(keys.has("arrowright")) - Number(keys.has("arrowleft"));
  const y = Number(keys.has("arrowup")) - Number(keys.has("arrowdown"));
  return x || y ? Math.atan2(x, y) : undefined;
}
export const sectors = [
  "Straight",
  "Cover",
  "Square right",
  "Behind square right",
  "Behind",
  "Behind square left",
  "Square left",
  "Midwicket",
];
export function releaseGauge(seconds: number) {
  const needle = 1 - Math.abs(1 - (seconds % 2));
  const miss = needle - 0.5;
  return {
    needle,
    error: miss * 0.8,
    power: Math.round(100 - 170 * Math.max(0, Math.abs(miss) - 0.08)),
    noBall: Math.abs(miss) > 0.4,
  };
}
export type RunLeg = { start: number; from: number; to: number };
export function runPosition(legs: RunLeg[], time: number, seconds: number) {
  const leg = legs
    .slice()
    .reverse()
    .find((item) => item.start <= time);
  if (!leg) return 0;
  const delta = leg.to - leg.from;
  return (
    leg.from +
    Math.sign(delta) * Math.min(Math.abs(delta), (time - leg.start) / seconds)
  );
}
export function runCall(
  legs: RunLeg[],
  time: number,
  seconds: number,
  recall = false,
) {
  const from = runPosition(legs, time, seconds),
    last = legs.at(-1);
  const moving = last && Math.abs(from - last.to) > 0.0001;
  if (moving && last.to > from && from > last.to - 0.5) return;
  const to =
    recall || (moving && last.to > from)
      ? Math.floor(from)
      : Math.min(3, Math.floor(from) + 1);
  legs.push({ start: time, from, to });
}
export function steer(angle: number, key: string) {
  return (
    ((key === "arrowup"
      ? 0
      : key === "arrowdown"
        ? 180
        : (Math.round((angle * 180) / Math.PI) +
            (key === "arrowleft" ? 3 : -3) +
            360) %
          360) *
      Math.PI) /
    180
  );
}

// The button begins a 30-tick downswing. Offset is relative to ideal contact.
export function swingOffset(elapsed:number,arrival:number){
 return (Math.round(elapsed*240)+30-Math.round(arrival*240))/240
}
export function timingCue(offset:number){
 const ms=Math.round(offset*1000)
 return {ms,label:Math.abs(ms)<=32?"On time":ms<0?"Early":"Late",position:Math.min(98,Math.max(2,50+ms/3.2))}
}
