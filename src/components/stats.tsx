import {
  IndianRupee,
  MousePointerClick,
  Send,
  Users,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
export type Stat = {
  name: string;
  value: string;
  change?: number;
  points?: number[];
};
export function Stats({ stats }: { stats: Stat[] }) {
  return (
    <div className="stats">
      {stats.map(({ name, value, change, points }, i) => {
        const color = ["#0d9e8d", "#8261e6", "#3384ee", "#ed9224"][i % 4],
          Icon = [IndianRupee, Send, MousePointerClick, Users][i % 4],
          Up = change && change < 0 ? ArrowDownRight : ArrowUpRight;
        const data = points?.length ? points : [0, 0],
          min = Math.min(...data),
          range = Math.max(...data) - min || 1;
        const path = data
          .map(
            (v, j) =>
              `${(100 * j) / (data.length - 1 || 1)},${34 - ((v - min) * 30) / range}`,
          )
          .join(" ");
        return (
          <div className="panel stat" key={name}>
            <div className="row">
              <span style={{ background: color + "16", color }}>
                <Icon />
              </span>
              {name}
            </div>
            <strong>{value}</strong>
            {change != null && (
              <small style={{ color: change < 0 ? "#b91c1c" : "#08815e" }}>
                <Up />
                {Math.abs(change).toFixed(1)}%
              </small>
            )}
            {points && (
              <svg
                viewBox="0 0 100 40"
                preserveAspectRatio="none"
                className="spark"
              >
                <defs>
                  <linearGradient id={`fill${i}`} x2="0" y2="1">
                    <stop stopColor={color} stopOpacity=".24" />
                    <stop offset="1" stopColor={color} stopOpacity="0" />
                  </linearGradient>
                </defs>
                <polygon
                  points={`0,40 ${path} 100,40`}
                  fill={`url(#fill${i})`}
                />
                <polyline
                  points={path}
                  fill="none"
                  stroke={color}
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </div>
        );
      })}
    </div>
  );
}
