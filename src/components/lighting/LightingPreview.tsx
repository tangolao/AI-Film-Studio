import { useEffect, useRef } from "react";
import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { LightingStage } from "../../lighting/stage";
import type { LightingSetup } from "../../lighting/types";
import { useAssets } from "../../store/useAssetStore";

function Stage({ setup }: { setup: LightingSetup }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  const problems = useAssets((state) => state.problems);
  const stage = useRef<LightingStage | null>(null);

  useEffect(() => {
    const next = new LightingStage(gl, scene, invalidate);
    stage.current = next;
    return () => {
      stage.current = null;
      next.dispose();
    };
  }, [gl, scene, invalidate]);

  // This also runs again when a missing HDR image comes back.
  useEffect(() => {
    stage.current?.show(setup);
    invalidate();
  }, [setup, problems, gl, scene, invalidate]);

  return null;
}

/** Shows a lighting on example objects. It never touches the open project. */
export default function LightingPreview({ setup }: { setup: LightingSetup }) {
  return (
    <div className="asset-stage">
      {/* It draws only after a change, so an open preview costs nothing. */}
      <Canvas
        aria-label="Lighting preview with a character and three balls"
        dpr={[1, 1.5]}
        frameloop="demand"
        shadows="percentage"
        camera={{ fov: 30, position: [0, 1.5, 6.4], near: 0.1, far: 100 }}
      >
        <Stage setup={setup} />
        <OrbitControls
          target={[0, 0.75, 0]}
          minDistance={2.5}
          maxDistance={14}
          maxPolarAngle={Math.PI * 0.49}
          enablePan={false}
        />
      </Canvas>
    </div>
  );
}
