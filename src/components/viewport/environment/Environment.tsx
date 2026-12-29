import { useEditor } from "../../../store/useEditorStore";
import { useScene } from "../../../store/useSceneStore";
import River from "./River";

const SKY = "#f6d5ae";
const FOG_ARGS: [string] = [SKY];
const STUDIO_GRAY = "#3c4044";

/** A plain gray space with even light, for new projects. */
function EmptyEnvironment() {
  const sunlight = useScene((state) => state.environment.sunlight);
  return (
    <>
      <color attach="background" args={[STUDIO_GRAY]} />
      <hemisphereLight intensity={1.6} color="#ffffff" groundColor="#8a8d90" />
      <directionalLight position={[4, 7, 3]} intensity={sunlight} />
    </>
  );
}

/** The sky, fog, light, and scenery of the River Run demo. */
function RiverEnvironment() {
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

/** Everything around the scene. Editable objects are in SceneObjects. */
export default function Environment() {
  const preset = useScene((state) => state.environment.preset);
  return preset === "river" ? <RiverEnvironment /> : <EmptyEnvironment />;
}
