import type { Part } from "./build";

// Coordinates in the builder's top view, in mm (right, back). Both arms
// count the elbow. The 53.13° liftarms follow a 3:4:5 triangle.
const pitch = 8;
function profile(long: number, short: number, square: boolean, axleEnds: number) {
  const dx = square ? 1 : 0.8;
  const dy = square ? 0 : 0.6;
  const across = Math.round((short - 1) * pitch * dx * 10) / 10;
  const along = Math.round(((long - 1) + (short - 1) * dy) * pitch * 10) / 10;
  const angle = Math.atan2(dx, dy);
  const holes = Array.from({ length: long + short - 1 }, (_, i) => {
    const step = Math.max(0, i - long + 1);
    return {
      x: step * pitch * dx - across / 2,
      y: (Math.min(i, long - 1) + step * dy) * pitch - along / 2,
      axle: (i === 0 && axleEnds >= 1) || (step === short - 1 && axleEnds === 2),
      angle: step ? -angle : 0,
    };
  });
  return { len: along + pitch, wid: across + pitch, angle, holes, elbow: holes[long - 1] };
}

export const BENT_BEAMS = {
  bentL24: profile(4, 2, true, 1),
  bentL35: profile(5, 3, true, 0),
  bent7: profile(4, 4, false, 2),
  bent9a: profile(6, 4, false, 2),
  bent9b: profile(7, 3, false, 2),
};
export type BentProfile = typeof BENT_BEAMS.bent7;

export function bentProfile(p: Pick<Part, "kind" | "catalogId">) {
  const id = p.catalogId;
  if (p.kind === "beam" && id && Object.hasOwn(BENT_BEAMS, id)) return BENT_BEAMS[id as keyof typeof BENT_BEAMS];
}

// Older saves recorded rotation only by swapping the two dimensions.
export function turns(p: Part) {
  return p.quarterTurns ?? (p.wid > p.len ? 1 : 0);
}

export function rotatePart(p: Part): Partial<Part> {
  const shape = bentProfile(p);
  if (!shape) return { len: p.wid, wid: p.len };
  const quarterTurns = (turns(p) + 1) % 4;
  return { quarterTurns, ...footprint(p, shape, quarterTurns) };
}

export function footprint(p: Part, shape = bentProfile(p), rotation = turns(p)) {
  if (!shape) return { len: p.len, wid: p.wid };
  return rotation % 2 ? { len: shape.wid, wid: shape.len } : { len: shape.len, wid: shape.wid };
}
