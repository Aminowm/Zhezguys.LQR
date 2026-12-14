import type { BentProfile } from "../../robot/bentBeams";

export function BentGlyph({ shape, rotation = 0, color, selected }: {
  shape: BentProfile;
  rotation?: number;
  color: string;
  selected?: boolean;
}) {
  const points = shape.holes.map(({ x, y }) => x + "," + y).join(" ");
  return (
    <g transform={`rotate(${rotation * 90})`} strokeLinejoin="round" strokeLinecap="round" fill="none">
      <polyline points={points} stroke={selected ? "var(--accent)" : "#53627a"} strokeWidth={selected ? 11 : 8.6} />
      <polyline points={points} stroke={color} strokeWidth={7.6} />
      {shape.holes.map(({ x, y, angle, axle }, i) => axle
        ? <path key={i} transform={`translate(${x},${y}) rotate(${angle * 180 / Math.PI})`} d="M-2.4 0h4.8M0 -2.4v4.8" stroke="#192335" strokeWidth={1.8} strokeLinecap="butt" />
        : <circle key={i} cx={x} cy={y} r={2.35} fill="#192335" />)}
    </g>
  );
}
