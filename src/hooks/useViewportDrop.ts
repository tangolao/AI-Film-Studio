import { useEffect, useState } from "react";
import type { DragEvent } from "react";
import { importAnyFiles } from "../assets/assetActions";
import { addAsset } from "../scene/actions";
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
        if (asset) {
          addAsset(asset, point);
          return;
        }
        void readDroppedFiles(dataTransfer).then((files) =>
          importAnyFiles(files, point),
        );
      },
    },
  };
}
