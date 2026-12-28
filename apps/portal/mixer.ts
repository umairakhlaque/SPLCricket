export const levels = { SFX: 65, Crowd: 35, Commentary: 55 };
let crowd: AudioBuffer | undefined, cheer: AudioBufferSourceNode | undefined;
let context: AudioContext,
  bed: GainNode,
  previous = "",
  last = -Infinity;
const impacts = import.meta.glob("../../games/spl-t20-cricket/assets/*.mp3", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const hits = new Map<string, AudioBuffer>();
const SAMPLE: Record<string, string> = { Bat: "bat", Edge: "edge", Bounce: "bounce", Bowled: "stumps", "Run out": "stumps", Caught: "catch" };
const LINES: Record<string, string[]> = {
  Six: ["That is massive! Six!", "Into the crowd! What a strike!", "He has launched that one!"],
  Four: ["Four runs, beautifully struck.", "Races away to the rope.", "That will be four."],
  Bowled: ["Bowled him! Timber!", "Through the gate, and the stumps are lit up!"],
  Caught: ["In the air, and taken!", "Safe hands. That is out."],
  LBW: ["Up goes the finger! L B W."],
  "Run out": ["Direct hit! He is short of his ground."],
  Dot: ["No run.", "Good ball."],
};
let spoken = 0;
const voices = new Map<string, string>();
export function setVoice(event: string, url: string) {
  voices.set(event, url);
}
export function sound(event: string) {
  if (!window.AudioContext) return;
  if (!context) {
    context = new AudioContext();
    bed = context.createGain();
    bed.connect(context.destination);
    bed.gain.value = 0;
    for (const [path, url] of Object.entries(impacts))
      fetch(url).then((r) => r.arrayBuffer()).then((b) => context.decodeAudioData(b)).then((b) => hits.set(path.split("/").at(-1)!.replace(".mp3", ""), b));
    fetch(new URL("./stands.mp3", import.meta.url))
      .then((r) => r.arrayBuffer())
      .then((bytes) => context.decodeAudioData(bytes))
      .then((data) => {
        crowd = data;
        const loop = context.createBufferSource();
        loop.buffer = data;
        loop.loop = true;
        loop.loopStart = 9;
        loop.loopEnd = 14;
        loop.connect(bed);
        loop.start(0, 9);
      });
  }
  context.resume();
  const t = context.currentTime;
  bed.gain.cancelScheduledValues(t);
  bed.gain.setTargetAtTime(
    ["Exit", "Review"].includes(event) ? 0 : levels.Crowd * (["Six", "Bowled", "Caught", "LBW", "Run out"].includes(event) ? 0.05 : event === "Four" ? 0.042 : 0.028),
    t,
    0.14,
  );
  if (
    cheer &&
    [
      "Exit",
      "Review",
      "Six",
      "Four",
      "Caught",
      "Bowled",
      "Run out",
      "LBW",
    ].includes(event)
  ) {
    cheer.stop();
    cheer = undefined;
  }
  if (
    crowd &&
    ["Six", "Four", "Caught", "Bowled", "Run out", "LBW"].includes(event)
  ) {
    cheer = context.createBufferSource();
    cheer.buffer = crowd;
    cheer.connect(bed);
    cheer.start(t, 4.45, 4.3);
  }
  if (event === "Exit") {
    window.speechSynthesis?.cancel();
    return;
  }

  const pitches: Record<string, number[]> = {
    Release: [930],
    Bounce: [133],
    Bat: [410, 190],
    Edge: [1420],
    Bowled: [520, 310, 700, 1600],
    Caught: [130],
    Dive: [75, 57],
    Start: [440, 660],
    Review: [700, 810],
  };
  const sample = hits.get(SAMPLE[event]);
  if (sample) {
    const source = context.createBufferSource(), volume = context.createGain();
    source.buffer = sample;
    source.playbackRate.value = 0.96 + Math.random() * 0.08;
    volume.gain.value = levels.SFX * (event === "Bounce" ? 0.005 : 0.012);
    source.connect(volume).connect(context.destination);
    source.start(t);
  }
  for (const [i, hz] of (sample || event === "Release" ? [] : (pitches[event] ?? [])).entries()) {
    const o = context.createOscillator(),
      g = context.createGain(),
      start = t + i * 0.043;
    o.type = event === "Release" ? "sine" : "triangle";
    o.frequency.setValueAtTime(hz, start);
    o.frequency.exponentialRampToValueAtTime(hz * 0.35, start + 0.11);
    g.gain.setValueAtTime(levels.SFX * 0.003, start);
    g.gain.exponentialRampToValueAtTime(0.00001, start + 0.16);
    o.connect(g);
    g.connect(context.destination);
    o.start(start);
    o.stop(start + 0.17);
  }
  if (!pitches[event] || ["Bowled", "Caught"].includes(event)) {
    if (
      levels.Commentary &&
      "speechSynthesis" in window &&
      t - last > 2 &&
      (previous !== event || t - last > 9)
    ) {
      const clip = voices.get(event);
      if (clip) {
        const audio = new Audio(clip);
        audio.volume = levels.Commentary / 100;
        last = t;
        previous = event;
        audio.play();
        return;
      }
      const phrase = new SpeechSynthesisUtterance(
        LINES[event]?.[spoken++ % LINES[event].length] ?? event,
      );
      phrase.volume = levels.Commentary / 100;
      phrase.lang = "en-GB";
      speechSynthesis.speak(phrase);
      previous = event;
      last = t;
    }
  }
}
