// 3D robot configurator view (three.js via react-three-fiber).
// Robot frame (x forward, y right, z up) → three.js (X = y, Y = z, Z = −x).
import { ReactElement, useMemo, useRef, useState } from "react";
import { Canvas, ThreeEvent, useFrame } from "@react-three/fiber";
import { Grid, Edges, Line, RoundedBox, Environment, Lightformer, ContactShadows } from "@react-three/drei";
import type { OrbitControls } from "three-stdlib";
import { Box, ChevronDown, Expand, Shrink, Rotate3D, Move, Plus, Minus, Scan, Focus, Crosshair, Undo2 } from "lucide-react";
import { useT } from "../../i18n";
import { bentProfile, BentProfile, turns, footprint } from "../../robot/bentBeams";
import { CATALOG_BY_ID } from "../../robot/catalog";
import { bentGeometry } from "./bentGeometry";
import RobotCamera, { Angle, directions, frame, zoom } from "./RobotCamera";
import * as THREE from "three";
import { partColor } from "../../robot/colors";
import { BallCaster, ColorSensor, DistanceSensor, ForceSensor, Liftarm, OpenFrame, Plastic, SpikeHub, SpikeMotor, TechnicBrick, Wheel } from "./parts3d";
import { buildStats, fixedParts, Part, partHeight, partZ, RobotBuild, wheelWidth } from "../../robot/build";

const snap = (v: number, s = 4) => Math.round(v / s) * s;

function BentBeam({ shape, height, rotation, color, selected }: {
  shape: BentProfile; height: number; rotation: number; color: string; selected: boolean;
}) {
  const { geometry, outline } = useMemo(() => bentGeometry(shape, height), [shape, height]);
  return (
    <group rotation={[0, -rotation * Math.PI / 2, 0]}>
      <mesh geometry={geometry} castShadow receiveShadow>
        <Plastic color={color} />
      </mesh>
      {selected && [-1, 1].map(side => (
        <Line key={side} points={outline.map(v => new THREE.Vector3(v.x, side * (height / 2 + 0.12), v.y))}
          color="#B2F601" lineWidth={2} raycast={() => null} />
      ))}
    </group>
  );
}

function PartMesh({ p, b, selected, onDown, onMove, onUp, onPick }: {
  onPick(e: ThreeEvent<MouseEvent>): void;
  p: Part;
  b: RobotBuild;
  selected: boolean;
  onDown(e: ThreeEvent<PointerEvent>, p: Part): void;
  onMove(e: ThreeEvent<PointerEvent>): void;
  onUp(e: ThreeEvent<PointerEvent>): void;
}) {
  const h = partHeight(p);
  const z = partZ(p, b);
  const pos: [number, number, number] = [p.y, z + h / 2, -p.x];
  const color = partColor(p);
  const shape = bentProfile(p);
  const handlers = { onClick: onPick, onPointerDown: (e: ThreeEvent<PointerEvent>) => onDown(e, p), onPointerMove: onMove, onPointerUp: onUp };
  const dims = { wid: p.wid, h, len: p.len };

  let body: ReactElement;
  switch (p.kind) {
    case "hub":
      body = <SpikeHub {...dims} />;
      break;
    case "motorL":
    case "motorM":
      body = <SpikeMotor {...dims} out={{ axis: "y", sign: 1 }} />;
      break;
    case "colorSensor":
      body = <ColorSensor {...dims} />;
      break;
    case "distanceSensor":
      body = <DistanceSensor {...dims} />;
      break;
    case "forceSensor":
      body = <ForceSensor {...dims} />;
      break;
    case "beam":
      body = shape
        ? <BentBeam shape={shape} height={h} color={color} rotation={turns(p)} selected={selected} />
        : <Liftarm {...dims} color={color} />;
      break;
    case "brick":
      body = <TechnicBrick {...dims} color={color} />;
      break;
    case "openFrame":
      body = <OpenFrame {...dims} color={color} />;
      break;
    default:
      // chassis estimate and custom attachments: a tinted see-through volume
      body = (
        <RoundedBox args={[p.wid, h, p.len]} radius={Math.min(3, h / 3)} smoothness={3}>
          <Plastic color={color} opacity={p.kind === "frame" ? 0.28 : 0.55} />
          <Edges threshold={20} color={color} />
        </RoundedBox>
      );
  }
  return (
    <group position={pos} {...handlers}>
      {body}
      {selected && !shape && (
        <mesh raycast={() => null}>
          <boxGeometry args={[p.wid + 1.5, h + 1.5, p.len + 1.5]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          <Edges threshold={15} color="#B2F601" lineWidth={2.5} />
        </mesh>
      )}
    </group>
  );
}

export interface Robot3DProps {
  value: RobotBuild;
  onChange(b: RobotBuild): void;
  selected: string | null;
  onSelect(id: string | null): void;
  dark: boolean;
  selectedName: string;
  moving: boolean;
  setMoving(value: boolean): void;
}

function Floor({ children }: { children: React.ReactNode }) {
  const floor = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    if (floor.current) floor.current.visible = camera.position.y > 0;
  });
  return <group ref={floor}>{children}</group>;
}

export default function Robot3D({ value: b, onChange, selected, onSelect, dark, selectedName, moving, setMoving }: Robot3DProps) {
  const t = useT();
  const controls = useRef<OrbitControls>(null);
  const model = useRef<THREE.Group>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [showCom, setShowCom] = useState(false);
  const [solo, setSolo] = useState(false);
  const angle = useRef<Angle | undefined>("overview");
  const [view, setView] = useState<Angle | undefined>("overview");
  const part = b.parts.find(p => p.id === selected);
  const fixedName = selected?.startsWith("wheel") ? t("builder.wheel") :
    selected?.startsWith("drive") ? t(b.driveMotor === "large" ? "robot.motorLarge" : "robot.motorMedium") :
    selected === "caster" ? t(b.caster === "ball" ? "robot.ball" : "robot.skid") : "";
  const label = selectedName || fixedName;
  if (solo && !label) setSolo(false);
  const focus = solo && label ? selected : null;
  const singleBeam = !!focus && part?.kind === "beam";
  const visible = (id: string) => !focus || id === focus;
  const number = part?.catalogId ? CATALOG_BY_ID[part.catalogId]?.num :
    selected?.startsWith("drive") ? CATALOG_BY_ID[b.driveMotor === "large" ? "motorL" : "motorM"].num : "";
  const changeAngle = (next?: Angle) => {
    angle.current = next;
    setView(next);
    if (controls.current && model.current) frame(controls.current, model.current, next, singleBeam);
  };
  const isolate = (value: boolean) => {
    setSolo(value);
    setMoving(false);
    angle.current = "overview";
    setView("overview");
  };
  const startBuilding = () => {
    setSolo(false);
    setMoving(true);
    if (controls.current && Math.abs(Math.cos(controls.current.getPolarAngle())) < 0.1) changeAngle("overview");
  };
  const toggleSize = () => {
    const el = viewer.current!;
    el.close();
    if (expanded) el.show();
    else el.showModal();
    setExpanded(!expanded);
  };
  const pick = (id: string) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta < 5 && !focus) onSelect(id);
  };
  const drag = useRef<null | { pointerId: number; id: string; plane: THREE.Plane; dx: number; dy: number }>(null);
  const f = fixedParts(b);
  const stats = buildStats(b);
  const r = b.wheelDiameterMm / 2;
  const ww = wheelWidth(b.wheelDiameterMm);
  const ms = { len: f.motors[0].len, wid: f.motors[0].wid, h: f.motors[0].h };

  const onDown = (e: ThreeEvent<PointerEvent>, p: Part) => {
    e.stopPropagation();
    if (!moving || focus || e.button !== 0 || !e.isPrimary) return;
    onSelect(p.id);
    // A horizontal drag plane is edge-on in the four side views.
    if (Math.abs(e.camera.getWorldDirection(new THREE.Vector3()).y) < 0.1) return;
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -e.point.y);
    drag.current = { pointerId: e.pointerId, id: p.id, plane, dx: -e.point.z - p.x, dy: e.point.x - p.y };
    (e.target as Element).setPointerCapture(e.pointerId);
    if (controls.current) controls.current.enabled = false;
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const hit = new THREE.Vector3();
    if (Math.abs(e.ray.direction.y) < 0.04 || !e.ray.intersectPlane(d.plane, hit)) return;
    const x = Math.max(-200, Math.min(240, snap(-hit.z - d.dx)));
    const y = Math.max(-200, Math.min(200, snap(hit.x - d.dy)));
    onChange({ ...b, parts: b.parts.map((q) => (q.id === d.id ? { ...q, x, y } : q)) });
  };
  const onUp = (e: ThreeEvent<PointerEvent>) => {
    if (drag.current?.pointerId !== e.pointerId) return;
    (e.target as Element).releasePointerCapture(e.pointerId);
    drag.current = null;
    if (controls.current) controls.current.enabled = true;
  };

  const dimension = part ? { ...footprint(part), h: partHeight(part) } :
    selected?.startsWith("drive") ? ms : null;
  const sizeLabel = expanded ? t("builder.collapse") : t("builder.expand");
  return (
    <dialog open ref={viewer} className="robot-viewer" aria-label={t("builder.title")}
      onCancel={e => { e.preventDefault(); toggleSize(); }}>
      <div className="viewer-tools">
        <div className="seg" role="group" aria-label={t("builder.mode")}>
          <button type="button" aria-pressed={!moving} onClick={() => setMoving(false)}>
            <Rotate3D size={16} /> {t("builder.inspect")}
          </button>
          <button type="button" aria-pressed={moving} onClick={startBuilding}>
            <Move size={15} /> {t("builder.edit")}
          </button>
        </div>
        <label className="viewer-angle">
          <Box size={15} />
          <select aria-label={t("builder.angle")} value={view ?? ""} onChange={e => changeAngle(e.target.value as Angle)}>
            <option value="" disabled>{t("builder.free")}</option>
            {(Object.keys(directions) as Angle[]).map(key => (
              <option key={key} value={key}>{t(`builder.angle.${key}`)}</option>
            ))}
          </select>
          <ChevronDown size={14} />
        </label>
        <button type="button" className="icon-btn" title={sizeLabel} aria-label={sizeLabel} onClick={toggleSize}>
          {expanded ? <Shrink size={18} /> : <Expand size={18} />}
        </button>
      </div>
      <div className="viewer-scene" data-moving={moving}
        onPointerCancel={() => { drag.current = null; if (controls.current) controls.current.enabled = true; }}>
        <Canvas
          frameloop="demand"
          shadows={{ type: THREE.PCFShadowMap }}
          dpr={[1, 2]}
          gl={{ alpha: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
          camera={{ position: [210, 190, 250], fov: 38, near: 1, far: 10000 }}
          onPointerMissed={() => { if (!focus) { setSolo(false); onSelect(null); } }}
          style={{ touchAction: "none", background: "transparent" }}
        >
          {/* studio lighting made on the fly (no downloads): soft boxes around the robot */}
          <Environment resolution={256} frames={1}>
            <Lightformer form="rect" intensity={2.2} position={[0, 6, 2]} scale={[10, 4, 1]} rotation={[Math.PI / 2.2, 0, 0]} />
            <Lightformer form="rect" intensity={1.4} position={[-6, 2, 4]} scale={[6, 3, 1]} rotation={[0, -Math.PI / 4, 0]} />
            <Lightformer form="rect" intensity={1.3} position={[6, 2, -4]} scale={[6, 3, 1]} rotation={[0, Math.PI * 0.75, 0]} color="#62C0F6" />
            <Lightformer form="ring" intensity={0.5} position={[0, 3, -8]} scale={4} color="#B2F601" />
          </Environment>
          <hemisphereLight args={["#ffffff", "#b8cef5", 0.68]} />
          <directionalLight position={[-160, 80, -220]} intensity={0.75} color="#d2eeff" />
          <directionalLight position={[220, 420, 160]} intensity={1.1} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-camera-left={-300} shadow-camera-right={300} shadow-camera-top={300} shadow-camera-bottom={-300} />
          {!focus && <Floor>
            <Grid
              args={[800, 800]}
              position={[0, -0.3, 0]}
              cellSize={8}
              cellThickness={0.5}
              cellColor={dark ? "#23384d" : "#d5dee8"}
              sectionSize={40}
              sectionThickness={0.9}
              sectionColor={dark ? "#2f6f95" : "#9ec3dd"}
              fadeDistance={900}
              fadeStrength={1.5}
              infiniteGrid
            />
            <ContactShadows position={[0, 0.05, 0]} frames={1} scale={700} resolution={512} blur={2.2} far={180} opacity={dark ? 0.75 : 0.4} color="#05070c" />

            {/* forward arrow on the floor */}
            <mesh position={[0, 0.5, -(stats.axleToFrontMm + 12)]} rotation={[-Math.PI / 2, 0, 0]}>
              <coneGeometry args={[9, 14, 3]} />
              <meshBasicMaterial color="#62C0F6" />
            </mesh>
          </Floor>}
          <group ref={model}>
            {/* drive wheels */}
            {f.wheels.map((w, i) => visible("wheel" + i) && (
              <group key={"w" + i} onClick={pick("wheel" + i)} position={[w.y, r, 0]} rotation={[0, i === 0 ? Math.PI : 0, 0]}>
                <Wheel d={b.wheelDiameterMm} w={ww} />
              </group>
            ))}
            {/* drive motors, output disc facing the wheel */}
            {f.motors.map((m, i) => visible("drive" + i) && (
              <group key={"m" + i} onClick={pick("drive" + i)} position={[m.y, m.z + ms.h / 2, -m.x]}>
                <SpikeMotor wid={ms.wid} h={ms.h} len={ms.len} out={{ axis: "x", sign: i === 0 ? -1 : 1 }} discZ={-ms.len / 2 + 14} />
              </group>
            ))}
            {/* caster */}
            {visible("caster") && <group onClick={pick("caster")} position={[0, 0, -b.casterX]}>
              <BallCaster kind={b.caster} />
            </group>}

            {/* user parts */}
            {b.parts.map((p) => visible(p.id) && (
              <PartMesh key={p.id} p={p} b={b} selected={!focus && p.id === selected} onPick={pick(p.id)} onDown={onDown} onMove={onMove} onUp={onUp} />
            ))}
          </group>
          {/* centre of mass */}
          {showCom && !focus && <group position={[stats.com.y, stats.com.z, -stats.com.x]}>
            <mesh>
              <sphereGeometry args={[6, 20, 14]} />
              <meshBasicMaterial color={dark ? "#B2F601" : "#161822"} depthTest={false} transparent opacity={0.95} />
            </mesh>
            <mesh position={[0, -stats.com.z / 2, 0]}>
              <cylinderGeometry args={[0.8, 0.8, stats.com.z, 6]} />
              <meshBasicMaterial color={dark ? "#B2F601" : "#161822"} depthTest={false} transparent opacity={0.5} />
            </mesh>
          </group>}
          <RobotCamera controls={controls} model={model} focus={focus ?? b.parts.map(p => p.id).join(",")} beam={singleBeam} angle={angle}
            onOrbit={() => { angle.current = undefined; setView(undefined); }} />
        </Canvas>
        <div className="viewer-zoom">
          <button type="button" className="icon-btn" title={t("builder.zoomIn")} aria-label={t("builder.zoomIn")} onClick={() => zoom(controls.current, 0.8)}><Plus size={18} /></button>
          <button type="button" className="icon-btn" title={t("builder.zoomOut")} aria-label={t("builder.zoomOut")} onClick={() => zoom(controls.current, 1.25)}><Minus size={18} /></button>
          <button type="button" className="icon-btn" title={t("builder.resetView")} aria-label={t("builder.resetView")} onClick={() => changeAngle("overview")}><Scan size={18} /></button>
          {!focus && <button type="button" className="icon-btn" title={t("builder.com")} aria-label={t("builder.com")} aria-pressed={showCom} onClick={() => setShowCom(!showCom)}><Crosshair size={17} /></button>}
        </div>
      </div>
      <div className="viewer-info">
        {label ? (
          <>
            <div>
              <strong>{label}</strong>
              <div className="tiny muted num">
                {number && `#${number} · `}
                {dimension ? `${dimension.len} × ${dimension.wid} × ${dimension.h} mm`
                  : selected?.startsWith("wheel") ? `Ø ${b.wheelDiameterMm} mm` : "24 × 24 mm"}
              </div>
            </div>
            <button type="button" className="btn sm" onClick={() => isolate(!focus)}>
              {focus ? <Undo2 size={16} /> : <Focus size={16} />}
              {focus ? t("builder.whole") : t("builder.solo")}
            </button>
          </>
        ) : (
          <span className="small">{moving ? t("builder.hintMove") : t("builder.hint3d")}</span>
        )}
      </div>
    </dialog>
  );
}
