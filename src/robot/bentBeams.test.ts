import { describe, expect, it } from "vitest";
import { Mesh, Raycaster, Vector3 } from "three";
import { bentGeometry } from "../components/builder/bentGeometry";
import { BENT_BEAMS, bentProfile, footprint, rotatePart, turns } from "./bentBeams";
import { newPartFromCatalog } from "./build";
import { CATALOG_BY_ID } from "./catalog";

describe("angled Technic liftarms", () => {
  it.each([
    ["bentL24", 5, 90, 1], ["bentL35", 7, 90, 0], ["bent7", 7, 53.13, 2],
    ["bent9a", 9, 53.13, 2], ["bent9b", 9, 53.13, 2],
  ] as const)("%s has the correct pitch, bend and open holes", (id, count, degrees, axles) => {
    const p = newPartFromCatalog(CATALOG_BY_ID[id]);
    const shape = BENT_BEAMS[id];
    expect(bentProfile(p)).toBe(shape);
    expect(shape.angle * 180 / Math.PI).toBeCloseTo(degrees);
    expect(shape.holes).toHaveLength(count);
    expect(shape.holes.filter(h => h.axle)).toHaveLength(axles);
    const { geometry } = bentGeometry(shape, 8);
    const mesh = new Mesh(geometry);
    const hits = (x: number, z: number) =>
      new Raycaster(new Vector3(x, 20, z), new Vector3(0, -1, 0)).intersectObject(mesh).length > 0;
    for (const [i, hole] of shape.holes.entries()) {
      expect(hits(hole.x, hole.y)).toBe(false);
      if (i === 0) continue;
      const prev = shape.holes[i - 1];
      expect(Math.hypot(hole.x - prev.x, hole.y - prev.y)).toBeCloseTo(8);
      expect(hits((hole.x + prev.x) / 2, (hole.y + prev.y) / 2)).toBe(true);
    }
    const first = shape.holes[0], last = shape.holes[count - 1];
    expect(hits(last.x, first.y)).toBe(false);
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new Vector3());
    expect(size.x).toBeCloseTo(p.wid - 0.2, 1);
    expect(size.z).toBeCloseTo(p.len - 0.2, 1);
    expect(size.y).toBeCloseTo(8);
    geometry.dispose();
  });

  it("retains all four orientations and recognises a rotated legacy save", () => {
    let p = { ...newPartFromCatalog(CATALOG_BY_ID.bent7), len: 24, wid: 48 };
    expect(turns(p)).toBe(1);
    expect(footprint(p).wid).toBeCloseTo(46.4);
    for (const expected of [2, 3, 0, 1]) {
      p = { ...p, ...rotatePart(p) };
      expect(turns(p)).toBe(expected);
      expect(p.len).toBeCloseTo(expected % 2 ? 27.2 : 46.4);
    }
    expect(bentProfile(newPartFromCatalog(CATALOG_BY_ID.beam7))).toBeUndefined();
  });
});
