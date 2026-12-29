import { useEffect, useMemo, useRef, useState } from "react";
import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import {
  BoxGeometry,
  CylinderGeometry,
  PlaneGeometry,
  PMREMGenerator,
  SphereGeometry,
  type Mesh,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { findTextureHash, reportTextureError } from "../../materials/binder";
import { LiveMaterial } from "../../materials/liveMaterial";
import { previewOriginal } from "../../materials/primitives";
import type { MaterialStyle } from "../../materials/types";
import { useAssets } from "../../store/useAssetStore";
import { previewLights, type PreviewLight } from "../assets/previewLights";
import {
  previewBackgrounds,
  previewShapes,
  REFLECTIONS,
  type PreviewBackground,
  type PreviewShape,
} from "./previewOptions";

type Light = PreviewLight | typeof REFLECTIONS;

/** Bump and displacement need enough points to show. */
function createShape(shape: PreviewShape) {
  if (shape === "cube") return new BoxGeometry(1.5, 1.5, 1.5, 48, 48, 48);
  if (shape === "plane") return new PlaneGeometry(2, 2, 128, 128);
  if (shape === "cylinder") return new CylinderGeometry(0.8, 0.8, 1.7, 64, 48);
  return new SphereGeometry(1, 96, 64);
}

function PreviewBody({
  style,
  shape,
}: {
  style: MaterialStyle;
  shape: PreviewShape;
}) {
  const mesh = useRef<Mesh>(null);
  const live = useRef<LiveMaterial | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  const problems = useAssets((state) => state.problems);
  const geometry = useMemo(() => createShape(shape), [shape]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  // This also runs again when a missing texture comes back.
  useEffect(() => {
    if (live.current) live.current.update(style);
    else {
      live.current = new LiveMaterial(style, {
        original: previewOriginal,
        startsAtBottom: true,
        findHash: findTextureHash,
        onTextureError: reportTextureError,
        onChange: invalidate,
      });
    }
    if (mesh.current) mesh.current.material = live.current.material;
    invalidate();
  }, [style, problems, invalidate]);

  useEffect(
    () => () => {
      live.current?.dispose();
      live.current = null;
    },
    [],
  );

  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      rotation={shape === "plane" ? [-0.35, 0, 0] : [0, 0.5, 0]}
      dispose={null}
    />
  );
}

/** A small neutral room that reflects in shiny materials. */
function Reflections() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    const generator = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = generator.fromScene(room, 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.7;
    invalidate();
    return () => {
      scene.environment = null;
      target.dispose();
      room.dispose();
      generator.dispose();
    };
  }, [gl, scene, invalidate]);
  return null;
}

/** Shows a material on a simple shape. It never touches the open scene. */
export default function MaterialPreview({ style }: { style: MaterialStyle }) {
  const [shape, setShape] = useState<PreviewShape>("sphere");
  const [light, setLight] = useState<Light>("studio");
  const [background, setBackground] = useState<PreviewBackground>("gray");
  const { sky, sun, place } =
    previewLights[light === REFLECTIONS ? "studio" : light];
  const strength = light === REFLECTIONS ? 0.2 : 1;

  return (
    <div className="asset-preview">
      <div className="asset-stage" data-background={background}>
        {/* It draws only after a change, so an open preview costs nothing. */}
        <Canvas
          aria-label="Material preview"
          dpr={[1, 1.5]}
          frameloop="demand"
          camera={{ fov: 30, position: [0, 0.9, 5], near: 0.1, far: 50 }}
        >
          <hemisphereLight
            args={["#ffffff", "#8a8d90"]}
            intensity={sky * strength}
          />
          <directionalLight
            position={[place[0], place[1], place[2]]}
            intensity={sun * strength}
          />
          {light === REFLECTIONS && <Reflections />}
          <PreviewBody style={style} shape={shape} />
          <OrbitControls minDistance={2.5} maxDistance={12} enablePan={false} />
        </Canvas>
      </div>
      <div className="asset-tools">
        <select
          aria-label="Preview shape"
          value={shape}
          onChange={(event) => setShape(event.target.value as PreviewShape)}
        >
          {Object.entries(previewShapes).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Preview light"
          value={light}
          onChange={(event) => setLight(event.target.value as Light)}
        >
          {Object.entries(previewLights).map(([id, { label }]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
          <option value={REFLECTIONS}>Room with reflections</option>
        </select>
        <select
          aria-label="Preview background"
          value={background}
          onChange={(event) =>
            setBackground(event.target.value as PreviewBackground)
          }
        >
          {Object.entries(previewBackgrounds).map(([id, name]) => (
            <option key={id} value={id}>
              {name} background
            </option>
          ))}
        </select>
      </div>
      {light === REFLECTIONS && (
        <p className="hint">
          The 3D scene has no reflections yet, so metal and glass look plainer
          there.
        </p>
      )}
    </div>
  );
}
