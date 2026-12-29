import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Camera, FileSearch, Grid3x3, RotateCcw, Ruler } from "lucide-react";
import { askRelinkAsset, saveDetails } from "../../assets/assetActions";
import { loadCheckedFile } from "../../assets/modelCache";
import {
  disposeModel,
  loadModel,
  type LoadedModel,
} from "../../assets/modelLoader";
import { AssetFileError } from "../../assets/storage";
import type { AssetRecord } from "../../assets/types";
import { storageMessage } from "../../storage/database";
import { useAssets, useFileProblem } from "../../store/useAssetStore";
import { useUi } from "../../store/useUiStore";
import ClipControls from "./ClipControls";
import PreviewScene, {
  type PreviewApi,
  type PreviewPlayback,
} from "./PreviewScene";
import { previewLights, type PreviewLight } from "./previewLights";

/** Loads a separate copy, so the preview cannot change models in the scene. */
function usePreviewModel({ fileHash }: AssetRecord, hasProblem: boolean) {
  const [model, setModel] = useState<LoadedModel | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (hasProblem) return;
    let isActive = true;
    let loaded: LoadedModel | null = null;
    loadCheckedFile(fileHash)
      .then(loadModel)
      .then(
        (next) => {
          if (!isActive) return disposeModel(next);
          loaded = next;
          setModel(next);
        },
        (reason: unknown) => {
          if (!isActive) return;
          if (reason instanceof AssetFileError) {
            useAssets.getState().setProblem(fileHash, reason.reason);
          } else setError(storageMessage(reason));
        },
      );
    return () => {
      isActive = false;
      setModel(null);
      setError(null);
      if (loaded) disposeModel(loaded);
    };
  }, [fileHash, hasProblem]);

  return { model, error };
}

export default function AssetPreview({ asset }: { asset: AssetRecord }) {
  const { clips } = asset.model;
  const problem = useFileProblem(asset);
  const { model, error } = usePreviewModel(asset, problem !== undefined);
  const [clipName, setClipName] = useState<string | null>(
    clips[0]?.name ?? null,
  );
  const [light, setLight] = useState<PreviewLight>("studio");
  const [showGrid, setShowGrid] = useState(true);
  const [showSize, setShowSize] = useState(false);
  const playback = useRef<PreviewPlayback>({
    time: 0,
    playing: clips.length > 0,
  });
  const api = useRef<PreviewApi | null>(null);

  async function savePicture() {
    const picture = await api.current?.capture();
    if (!picture) return;
    await saveDetails(asset.id, {}, picture);
    useUi.getState().notify("Saved this view as the library picture");
  }

  if (problem || error) {
    return (
      <div className="asset-stage asset-stage-problem" role="alert">
        <p>
          {error ??
            (problem === "missing"
              ? "The file of this model is not in this browser."
              : "The stored file of this model is damaged.")}
        </p>
        <button
          type="button"
          className="button"
          onClick={() => void askRelinkAsset(asset.id, asset.name)}
        >
          <FileSearch size={16} aria-hidden="true" />
          Find file
        </button>
      </div>
    );
  }

  return (
    <div className="asset-preview">
      <div className="asset-stage">
        {model ? (
          <Canvas
            aria-label={`3D preview of ${asset.name}`}
            dpr={[1, 1.5]}
            camera={{ fov: 30 }}
          >
            <PreviewScene
              model={model}
              clipName={clipName}
              playback={playback}
              light={light}
              showGrid={showGrid}
              showSize={showSize}
              api={api}
            />
          </Canvas>
        ) : (
          <p role="status">Loading the model</p>
        )}
      </div>
      <div className="asset-tools">
        <button
          type="button"
          className="button icon-button"
          aria-label="Reset preview camera"
          title="Reset camera"
          onClick={() => api.current?.resetCamera()}
        >
          <RotateCcw size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="button icon-button"
          aria-label="Grid"
          title="Grid"
          aria-pressed={showGrid}
          onClick={() => setShowGrid(!showGrid)}
        >
          <Grid3x3 size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="button icon-button"
          aria-label="Size box"
          title="Size box"
          aria-pressed={showSize}
          onClick={() => setShowSize(!showSize)}
        >
          <Ruler size={15} aria-hidden="true" />
        </button>
        <select
          aria-label="Preview light"
          value={light}
          onChange={(event) => setLight(event.target.value as PreviewLight)}
        >
          {Object.entries(previewLights).map(([id, { label }]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="button"
          disabled={!model}
          onClick={() => void savePicture()}
        >
          <Camera size={15} aria-hidden="true" />
          Use as picture
        </button>
      </div>
      {clips.length > 0 && (
        <ClipControls
          clips={clips}
          clipName={clipName}
          playback={playback}
          onSelect={setClipName}
        />
      )}
    </div>
  );
}
