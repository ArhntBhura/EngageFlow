// Illustrative series for the public product tour. Workspace reports use the event ledger.
const series = [
  [2, 5, 4, 10, 6, 8, 13, 11, 10, 16, 14, 18, 15, 20, 22, 19, 23, 30],
  [4, 8, 6, 11, 13, 7, 9, 14, 12, 10, 17, 15, 21, 18, 19, 27, 23, 29],
  [2, 7, 10, 6, 8, 16, 12, 14, 9, 12, 17, 14, 20, 21, 17, 24, 22, 28],
  [5, 6, 10, 8, 14, 12, 17, 15, 13, 19, 15, 21, 18, 24, 21, 23, 29, 28],
];
export function tourStats(days: number) {
  const format = (v: number) =>
    Math.round((v * days) / 30).toLocaleString("en-IN");
  return [
    "Total revenue",
    "Messages sent",
    "Conversion rate",
    "Active customers",
  ].map((name, i) => ({
    name,
    value: [
      "₹" + format(1284650),
      format(24860),
      "4.82%",
      Math.round(1842 * Math.min(1, Math.sqrt(days / 30))).toLocaleString(
        "en-IN",
      ),
    ][i],
    change: [18.6, 12.4, 8.2, 14.2][i],
    points: series[i].slice(-Math.min(18, days + 3)),
  }));
}
