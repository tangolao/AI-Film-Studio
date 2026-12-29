import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { saveMaterialStyle } from "../../assets/assetActions";
import type { MaterialAsset } from "../../assets/types";
import {
  withoutValue,
  withTexture,
  withValues,
} from "../../materials/actions";
import { previewOriginal } from "../../materials/primitives";
import { describeMaterial } from "../../materials/runtime";
import { resolveStyle } from "../../materials/style";
import type { MaterialStyle } from "../../materials/types";
import AssetDetails from "../assets/AssetDetails";
import MaterialFields from "./MaterialFields";
import MaterialPreview from "./MaterialPreview";

const SAVE_DELAY = 700;

/**
 * Edits a material of the library. The preview follows every change, and the
 * database gets one write after a short pause. Objects that already use the
 * material have their own copy, so they do not change.
 */
export default function MaterialAssetEditor({
  asset,
  children,
}: {
  asset: MaterialAsset;
  children: ReactNode;
}) {
  const [style, setStyle] = useState(asset.style);
  // The first look. Reset goes back to it.
  const [start] = useState(asset.style);
  const [original] = useState(() => describeMaterial(previewOriginal));
  const saved = useRef(asset.style);
  const latest = useRef(style);

  useEffect(() => {
    latest.current = style;
    if (style === saved.current) return;
    const timer = setTimeout(() => {
      saved.current = style;
      void saveMaterialStyle(asset.id, style);
    }, SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [style, asset.id]);

  useEffect(
    () => () => {
      // Closing the dialog must not lose the last change.
      if (latest.current !== saved.current) {
        saved.current = latest.current;
        void saveMaterialStyle(asset.id, latest.current);
      }
    },
    [asset.id],
  );

  const change = (update: (style: MaterialStyle) => MaterialStyle) =>
    setStyle(update);

  return (
    <div className="asset-columns">
      <div className="material-preview-column">
        <MaterialPreview style={style} />
        <AssetDetails asset={asset} />
      </div>
      <div className="asset-details">
        <MaterialFields
          editor={{
            style,
            start,
            original,
            disabled: false,
            setValues: (patch) => change((old) => withValues(old, patch)),
            resetValue: (key) => change((old) => withoutValue(old, start, key)),
            setTexture: (slot, settings) =>
              change((old) =>
                withTexture(
                  old,
                  slot,
                  settings,
                  resolveStyle(old, original).values,
                ),
              ),
            setType: (type) => change((old) => ({ ...old, type })),
          }}
        />
        {children}
      </div>
    </div>
  );
}
