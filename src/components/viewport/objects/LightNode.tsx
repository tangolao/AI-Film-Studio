import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  applyLight,
  createLightTarget,
  createThreeLight,
  registerShadowLight,
  removeShadowLight,
} from "../../../lighting/runtime";
import type { LightSettings } from "../../../lighting/types";
import type { ObjectId } from "../../../scene/types";
import { lightAt, switchesLight } from "../../../sequence/evaluate";
import { useFrameUpdate } from "../../../sequence/runtime";

/** The Three.js light of a scene object. It moves with the object. */
export default function LightNode({
  id,
  settings,
}: {
  id: ObjectId;
  settings: LightSettings;
}) {
  const { type } = settings;
  const [light, target] = useMemo(() => {
    const next = createThreeLight(type);
    return [next, createLightTarget(next)];
  }, [type]);

  /** The settings that the light shows now. */
  const shown = useRef<unknown>(null);

  useLayoutEffect(() => {
    applyLight(light, settings);
    registerShadowLight(light, settings);
    shown.current = settings;
  }, [light, settings]);

  useFrameUpdate((scene, time) => {
    const next = lightAt(scene, id, time);
    if (!next || next === shown.current) return;
    shown.current = next;
    // Three.js builds all materials again when the number of lights changes.
    // A light that a clip turns off stays there without any brightness.
    applyLight(
      light,
      switchesLight(scene, id) && !next.enabled
        ? { ...next, enabled: true, intensity: 0 }
        : next,
    );
  });

  useEffect(() => {
    return () => {
      removeShadowLight(light);
      light.dispose();
    };
  }, [light]);

  return (
    <>
      <primitive object={light} dispose={null} />
      {target && <primitive object={target} dispose={null} />}
    </>
  );
}
