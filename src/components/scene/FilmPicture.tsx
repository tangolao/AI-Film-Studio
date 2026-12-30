import { useCallback, useEffect, useRef } from "react";
import type { CameraPose } from "../../cinema/evaluate";
import { registerThumbnail } from "../../cinema/previews";

/** A small picture of a camera. The renderer of the 3D view fills it in. */
export default function FilmPicture({
  label,
  readPose,
  readTime,
  onOpen,
}: {
  label: string;
  readPose: () => CameraPose | null;
  /** The moment of the picture. Without it, the picture shows the playhead. */
  readTime?: () => number;
  onOpen: () => void;
}) {
  const latest = useRef({ readPose, readTime });
  useEffect(() => {
    latest.current = { readPose, readTime };
  }, [readPose, readTime]);
  const connect = useCallback((canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    return registerThumbnail(
      canvas,
      () => latest.current.readPose(),
      () => latest.current.readTime?.() ?? null,
    );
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
