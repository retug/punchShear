import type { Section } from "./engine";
export const colors = [
  "#265be0",
  "#009be5",
  "#00c8bd",
  "#9fd64c",
  "#ffce38",
  "#fb792a",
  "#e32949",
];
export function scale(s: Section, v: number) {
  return s.max.v === s.min.v
    ? 0.34
    : Math.max(0, Math.min(1, (v - s.min.v) / (s.max.v - s.min.v)));
}
export function color(s: Section, v: number) {
  const n = scale(s, v) * (colors.length - 1),
    i = Math.min(Math.floor(n), colors.length - 2);
  const rgb = (j: number) =>
    [1, 3, 5].map((k) => parseInt(colors[j].slice(k, k + 2), 16));
  const b = rgb(i + 1);
  return (
    "#" +
    rgb(i)
      .map((a, k) =>
        Math.round(a + (b[k] - a) * (n - i))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
