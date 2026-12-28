import { useEditor } from "../../../store/useEditorStore";
import { useScene } from "../../../store/useSceneStore";
import River from "./River";

const SKY = "#f6d5ae";
const FOG_ARGS: [string] = [SKY];

/** Sky, fog, light, and scenery. Editable objects are in SceneObjects. */
export default function Environment() {
  const sunlight = useScene((state) => state.environment.sunlight);
  const showEnvironment = useEditor((state) => state.showEnvironment);
  const view = useEditor((state) => state.view);
  const isPerspective = view === "perspective";
  // From the side, the river banks would cover the objects.
  const isSideView = view === "left" || view === "right";

  return (
    <>
      <color attach="background" args={[SKY]} />
      {/* Orthographic cameras are far away, so fog would hide everything. */}
      <fog
        attach="fog"
        args={FOG_ARGS}
        near={isPerspective ? 7 : 1000}
        far={isPerspective ? 31 : 2000}
      />
      <hemisphereLight intensity={1.6} color="#fff8ec" groundColor="#668f95" />
      <directionalLight
        position={[4, 7, 3]}
        intensity={sunlight}
        color="#ffdfad"
      />
      <group visible={showEnvironment && !isSideView}>
        <River />
      </group>
    </>
  );
}
