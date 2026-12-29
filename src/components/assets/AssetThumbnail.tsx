import { useEffect, useState } from "react";
import { loadThumbnail } from "../../assets/library";
import type { AssetRecord } from "../../assets/types";
import { categoryIcons } from "./categories";

/** The preview picture of an asset, or an icon when there is none. */
export default function AssetThumbnail({ asset }: { asset: AssetRecord }) {
  const { id, hasThumbnail, modifiedAt, category } = asset;
  const [url, setUrl] = useState<string | null>(null);
  const Icon = categoryIcons[category];

  useEffect(() => {
    if (!hasThumbnail) return;
    let isActive = true;
    let address: string | null = null;
    loadThumbnail(id).then(
      (image) => {
        if (!isActive || !image) return;
        address = URL.createObjectURL(image);
        setUrl(address);
      },
      () => {},
    );
    return () => {
      isActive = false;
      setUrl(null);
      if (address) URL.revokeObjectURL(address);
    };
    // A new picture also changes the date.
  }, [id, hasThumbnail, modifiedAt]);

  return url ? (
    <img src={url} alt="" draggable={false} />
  ) : (
    <Icon size={24} aria-hidden="true" />
  );
}
