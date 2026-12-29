import { useCallback, useEffect, useRef } from "react";
import type { CameraPose } from "../../cinema/evaluate";
import { registerThumbnail } from "../../cinema/previews";

/** A small picture of a camera. The renderer of the 3D view fills it in. */
export default function FilmPicture({
  label,
  readPose,
  onOpen,
}: {
  label: string;
  readPose: () => CameraPose | null;
  onOpen: () => void;
}) {
  const latest = useRef(readPose);
  useEffect(() => {
    latest.current = readPose;
  }, [readPose]);
  const connect = useCallback((canvas: HTMLCanvasElement | null) => {
    if (canvas) return registerThumbnail(canvas, () => latest.current());
  }, []);

  return (
    <button
      type="button"
      className="film-picture"
      aria-label={label}
      data-tooltip={label}
      onClick={onOpen}
    >
      <canvas ref={connect} width={16} height={9} aria-hidden="true" />
    </button>
  );
}
