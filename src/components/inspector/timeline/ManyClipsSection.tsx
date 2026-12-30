import { formatLength } from "../../../sequence/time";
import { clipEnd } from "../../../sequence/evaluate";
import type { FoundClip } from "../../../sequence/operations";
import { useScene } from "../../../store/useSceneStore";
import CommandButton from "../../controls/CommandButton";

export default function ManyClipsSection({ clips }: { clips: FoundClip[] }) {
  const fps = useScene((state) => state.sequence.fps);
  const start = Math.min(...clips.map(({ clip }) => clip.start));
  const end = Math.max(...clips.map(({ clip }) => clipEnd(clip)));
  const tracks = new Set(clips.map(({ track }) => track.id)).size;

  return (
    <section className="inspector-section" aria-labelledby="clips-title">
      <h3 id="clips-title">{clips.length} clips</h3>
      <p className="object-type">
        On {tracks} {tracks === 1 ? "track" : "tracks"}, together{" "}
        {formatLength(end - start, fps)}
      </p>
      <div className="button-row">
        <CommandButton id="clip.duplicate" text="Duplicate" />
        <CommandButton id="clip.delete" text="Delete" />
        <CommandButton id="clip.enabled" text="On" />
        <CommandButton id="clip.blend" text="Blend" />
        <CommandButton id="timeline.zoomSelection" text="Zoom" />
      </div>
    </section>
  );
}
