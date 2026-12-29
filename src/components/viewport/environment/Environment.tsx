import { useLayoutEffect, useRef } from "react";
import type { Group } from "three";
import { applyShadowFlags, meshesIn } from "../../../lighting/shadows";
import { useEditor } from "../../../store/useEditorStore";
import { useScene } from "../../../store/useSceneStore";
import River from "./River";

/**
 * The generated scenery. The sky, the sun, and the fog are in lighting/world.ts,
 * and the objects that the user can edit are in SceneObjects.
 */
export default function Environment() {
  const ref = useRef<Group>(null);
  const preset = useScene((state) => state.environment.preset);
  const showEnvironment = useEditor((state) => state.showEnvironment);
  const view = useEditor((state) => state.view);
  // From the side, the river banks would cover the objects.
  const isSideView = view === "left" || view === "right";

  useLayoutEffect(() => {
    if (ref.current) applyShadowFlags(meshesIn(ref.current), true, true);
  }, [preset]);

  if (preset !== "river") return null;
  return (
    <group ref={ref} visible={showEnvironment && !isSideView}>
      <River />
    </group>
  );
}
