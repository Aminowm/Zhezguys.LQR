import { ExtrudeGeometry, Path, Shape } from "three";
import type { BentProfile } from "../../robot/bentBeams";

function axleHole(x: number, y: number, angle: number) {
  const path = new Path();
  const c = Math.cos(angle), s = Math.sin(angle);
  const a = 0.95, b = 2.45;
  const points = [[-a,-b],[a,-b],[a,-a],[b,-a],[b,a],[a,a],[a,b],[-a,b],[-a,a],[-b,a],[-b,-a],[-a,-a]];
  points.forEach(([u, v], i) => {
    const px = x + u * c - v * s, py = y + u * s + v * c;
    if (i === 0) path.moveTo(px, py);
    else path.lineTo(px, py);
  });
  path.closePath();
  return path;
}

// One continuous outline, so there is no seam or duplicate hole at the elbow.
export function bentGeometry({ holes, elbow, angle }: BentProfile, height: number) {
  const face = new Shape();
  const first = holes[0], last = holes[holes.length - 1];
  const r = 3.75, bevel = 0.15;
  face.moveTo(first.x - r, first.y);
  face.lineTo(elbow.x - r, elbow.y);
  face.absarc(elbow.x, elbow.y, r, Math.PI, Math.PI - angle, true);
  face.absarc(last.x, last.y, r, Math.PI - angle, -angle, true);
  face.lineTo(elbow.x + r, elbow.y - r * Math.tan(angle / 2));
  face.lineTo(first.x + r, first.y);
  face.absarc(first.x, first.y, r, 0, -Math.PI, true);
  for (const { x, y, angle, axle } of holes) {
    face.holes.push(axle ? axleHole(x, y, angle) : new Path().absarc(x, y, 2.5, 0, 2 * Math.PI, false));
  }
  const depth = height - 2 * bevel;
  const geometry = new ExtrudeGeometry(face, {
    depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 16,
  });
  geometry.translate(0, 0, -depth / 2).rotateX(Math.PI / 2);
  return { geometry, outline: face.getPoints(16) };
}
