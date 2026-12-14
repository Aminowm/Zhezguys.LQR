import { RefObject, useLayoutEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as Controls } from "three-stdlib";
import { Box3, Group, PerspectiveCamera, Quaternion, Vector3 } from "three";

export const directions = {
  overview: [1, 1.14, -1.28],
  front: [0, 0, -1],
  back: [0, 0, 1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  top: [0, 1, 0.0001],
  bottom: [0, -1, 0.0001],
} as const;
export type Angle = keyof typeof directions;

export function zoom(controls: Controls | null, factor: number) {
  if (!controls) return;
  const pos = controls.object.position;
  pos.sub(controls.target).multiplyScalar(factor).add(controls.target);
  controls.update();
}

// Fit all eight corners of each part, allowing for perspective and the
// available aspect ratio. Empty space between parts doesn't need padding.
export function frame(controls: Controls, model: Group, angle?: Angle, beam = false) {
  const camera = controls.object as PerspectiveCamera;
  const dir = beam && angle === "overview" ? new Vector3(-1, 1.8, 0.1)
    : angle ? new Vector3(...directions[angle]) : camera.position.clone().sub(controls.target);
  dir.normalize();
  const right = new Vector3().crossVectors(camera.up, dir).normalize();
  const up = new Vector3().crossVectors(dir, right);
  const bounds = new Box3();
  model.updateWorldMatrix(true, true);
  const boxes = model.children.map(part => new Box3().setFromObject(part));
  for (const box of boxes) bounds.union(box);
  if (bounds.isEmpty()) return;
  const center = bounds.getCenter(controls.target);
  const slope = Math.tan(camera.fov * Math.PI / 360);
  let distance = controls.minDistance;
  for (const { min, max } of boxes) {
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
      const v = new Vector3(x, y, z).sub(center);
      const extent = Math.max(Math.abs(v.dot(right)) / camera.aspect, Math.abs(v.dot(up)));
      distance = Math.max(distance, v.dot(dir) + 1.12 * extent / slope);
    }
  }
  camera.position.copy(center).addScaledVector(dir, distance);
  controls.update();
}

export default function RobotCamera({ controls, model, focus, beam, angle, onOrbit }: {
  controls: RefObject<Controls | null>;
  model: RefObject<Group | null>;
  focus: string;
  beam: boolean;
  angle: RefObject<Angle | undefined>;
  onOrbit(): void;
}) {
  const { width, height } = useThree(s => s.size);
  useLayoutEffect(() => {
    if (controls.current && model.current) frame(controls.current, model.current, angle.current, beam);
  }, [width, height, focus, beam, controls, model, angle]);
  const start = useRef<Quaternion | null>(null);
  return (
    <OrbitControls ref={controls} makeDefault minDistance={15} maxDistance={5000}
      enableDamping={false}
      onStart={() => { start.current = controls.current?.object.quaternion.clone() ?? null; }}
      onEnd={() => { start.current = null; }}
      onChange={() => {
        if (start.current && controls.current && start.current.angleTo(controls.current.object.quaternion) > 0.001) {
          start.current = null;
          onOrbit();
        }
      }}
    />
  );
}
