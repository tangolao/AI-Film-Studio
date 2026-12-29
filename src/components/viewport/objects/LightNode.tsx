import { useEffect, useLayoutEffect, useMemo } from "react";
import {
  applyLight,
  createLightTarget,
  createThreeLight,
  registerShadowLight,
  removeShadowLight,
} from "../../../lighting/runtime";
import type { LightSettings } from "../../../lighting/types";

/** The Three.js light of a scene object. It moves with the object. */
export default function LightNode({ settings }: { settings: LightSettings }) {
  const { type } = settings;
  const [light, target] = useMemo(() => {
    const next = createThreeLight(type);
    return [next, createLightTarget(next)];
  }, [type]);

  useLayoutEffect(() => {
    applyLight(light, settings);
    registerShadowLight(light, settings);
  }, [light, settings]);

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
