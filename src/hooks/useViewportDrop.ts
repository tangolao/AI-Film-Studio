import { useEffect, useState } from "react";
import type { DragEvent } from "react";
import {
  applyLibraryMaterial,
  applyLibraryTexture,
  importAnyFiles,
} from "../assets/assetActions";
import { applyLighting, setWorldImage } from "../lighting/actions";
import { addAsset, select } from "../scene/actions";
import { viewportRuntime } from "../scene/runtime";
import { useAssets } from "../store/useAssetStore";
import { ASSET_DRAG_TYPE, readDroppedFiles } from "../utils/droppedFiles";

/** Lets the user drop library assets and model files into the 3D view. */
export function useViewportDrop() {
  const [isDropping, setDropping] = useState(false);

  useEffect(() => {
    // A file that misses the studio panels must not replace the page.
    function stop(event: globalThis.DragEvent) {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    }
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  return {
    isDropping,
    dropEvents: {
      onDragOver(event: DragEvent) {
        const { types } = event.dataTransfer;
        if (!types.includes(ASSET_DRAG_TYPE) && !types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        setDropping(true);
      },
      onDragLeave: () => setDropping(false),
      onDrop(event: DragEvent) {
        event.preventDefault();
        setDropping(false);
        const { dataTransfer, clientX, clientY } = event;
        const place =
          viewportRuntime.api?.groundPoint(clientX, clientY) ??
          viewportRuntime.api?.getTarget() ??
          [0, 0, 0];
        const point: [number, number, number] = [place[0], 0, place[2]];

        const asset =
          useAssets.getState().records[dataTransfer.getData(ASSET_DRAG_TYPE)];
        if (asset?.type === "model") {
          addAsset(asset, point);
          return;
        }
        if (asset?.type === "hdri") {
          setWorldImage(asset.id);
          return;
        }
        if (asset?.type === "lighting") {
          void applyLighting(asset.setup, asset.name);
          return;
        }
        if (asset) {
          // Materials and images go to the part under the pointer.
          const target = viewportRuntime.api?.pickPart(clientX, clientY);
          const targets = target ? [target] : [];
          if (target) select([target.objectId]);
          if (asset.type === "material") applyLibraryMaterial(asset.id, targets);
          else void applyLibraryTexture(asset, targets);
          return;
        }
        void readDroppedFiles(dataTransfer).then((files) =>
          importAnyFiles(files, point),
        );
      },
    },
  };
}
