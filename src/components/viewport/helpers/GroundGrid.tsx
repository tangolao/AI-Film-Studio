import { Grid, Line } from "@react-three/drei";
import { DoubleSide, type Vector3Tuple } from "three";
import { useScene } from "../../../store/useSceneStore";
import { useEditor, type View } from "../../../store/useEditorStore";

/** Turns the grid toward the camera in the front and side views. */
function gridRotation(view: View): Vector3Tuple {
  if (view === "front" || view === "back") return [Math.PI / 2, 0, 0];
  if (view === "left" || view === "right") return [0, 0, Math.PI / 2];
  return [0, 0, 0];
}

export function GroundGrid() {
  const view = useEditor((state) => state.view);
  const distance = useEditor((state) => state.snap.distance);
  const isPerspective = view === "perspective";
  const hasSky = useScene((state) => state.environment.preset === "river");
  // The front and side views show the bright sky, so they need dark lines.
  const isOnSky = hasSky && !isPerspective && view !== "top";

  return (
    <Grid
      // The grid sits just above the water to avoid flickering.
      position={[0, isPerspective ? 0.005 : 0, 0]}
      rotation={gridRotation(view)}
      cellSize={Math.max(0.25, distance)}
      sectionSize={5}
      cellThickness={0.6}
      sectionThickness={1.1}
      cellColor={isOnSky ? "#a08468" : "#d9e6e4"}
      sectionColor={isOnSky ? "#6f5640" : "#ffffff"}
      fadeDistance={isPerspective ? 28 : 200}
      fadeStrength={1.5}
      side={DoubleSide}
      infiniteGrid
      followCamera
    />
  );
}

const LENGTH = 40;

/** Red is X, green is Y, and blue is Z, as in the transform gizmo. */
export function WorldAxes() {
  return (
    <group position={[0, 0.01, 0]}>
      <Line
        points={[
          [-LENGTH, 0, 0],
          [LENGTH, 0, 0],
        ]}
        color="#e5483a"
        lineWidth={1.5}
      />
      <Line
        points={[
          [0, 0, 0],
          [0, 4, 0],
        ]}
        color="#4fae3c"
        lineWidth={1.5}
      />
      <Line
        points={[
          [0, 0, -LENGTH],
          [0, 0, LENGTH],
        ]}
        color="#3b7fe0"
        lineWidth={1.5}
      />
    </group>
  );
}
