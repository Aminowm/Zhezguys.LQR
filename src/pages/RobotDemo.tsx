import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, RotateCcw } from "lucide-react";
import RobotBuilder from "../components/RobotBuilder";
import { useT } from "../i18n";
import { newPartFromCatalog, RobotBuild } from "../robot/build";
import { CATALOG_BY_ID } from "../robot/catalog";

// A standalone example, never loaded from or written to a team workspace.
function example(): RobotBuild {
  const part = (id: string, x: number, y: number, z: number, color?: string) =>
    ({ ...newPartFromCatalog(CATALOG_BY_ID[id], x, y, z), color });
  const yellow = "#F2CD37";
  const blue = "#078BC9";
  return {
    wheelDiameterMm: 88, wheelId: "wheel88", axleTrackMm: 112,
    driveMotor: "medium", caster: "ball", casterX: 92,
    parts: [
      part("frame711", 0, 0, 56),
      part("hub", 0, 0, 64),
      part("frame57", 76, 0, 24),
      part("distance", 92, 0, 32),
      ...[-1, 1].flatMap(side => [
        part("color", 80, side * 32, 8),
        part("motorM", 80, side * 36, 32),
        part("beam15", 28, side * 36, 56, blue),
      ]),
      { ...part("beam15", 100, 0, 56, yellow), len: 8, wid: 120 },
      part("bent7", 80, -26.4, 64, yellow),
      { ...part("bentL35", 84, 28, 64, yellow), quarterTurns: 2 },
    ],
  };
}

export default function RobotDemo() {
  const t = useT();
  const [build, setBuild] = useState(example);
  return (
    <main className="page stack">
      <div className="row spread wrap">
        <Link className="btn sm" to="/about"><ArrowLeft size={16} /> {t("common.back")}</Link>
        <button type="button" className="btn sm" onClick={() => setBuild(example())}>
          <RotateCcw size={16} /> {t("builder.restoreDemo")}
        </button>
      </div>
      <div>
        <h1 style={{ marginBottom: 6 }}>{t("builder.demo")}</h1>
        <p className="muted" style={{ margin: 0 }}>{t("builder.demoNote")}</p>
      </div>
      <RobotBuilder value={build} onChange={setBuild} />
    </main>
  );
}
