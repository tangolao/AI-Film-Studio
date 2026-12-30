import { useScene } from "../../store/useSceneStore";
import { useSequenceView } from "../../store/useSequenceView";
import { findClips } from "../../sequence/operations";
import ShotEditor from "../scene/ShotEditor";
import ClipSection from "./timeline/ClipSection";
import FilmSection from "./timeline/FilmSection";
import ManyClipsSection from "./timeline/ManyClipsSection";
import MarkerSection from "./timeline/MarkerSection";
import TrackSection from "./timeline/TrackSection";

/** Settings of what is selected in the timeline, and then of the whole film. */
export default function TimelineTab() {
  const sequence = useScene((state) => state.sequence);
  const shots = useScene((state) => state.film.shots);
  const { clipIds, trackId, markerId, shotId } = useSequenceView();

  const clips = findClips(sequence, clipIds);
  const track = sequence.tracks.find(({ id }) => id === trackId);
  const marker = sequence.markers.find(({ id }) => id === markerId);
  const shot = shots.findIndex(({ id }) => id === shotId);

  return (
    <>
      {clips.length === 1 && (
        <ClipSection
          key={clips[0].clip.id}
          track={clips[0].track}
          clip={clips[0].clip}
        />
      )}
      {clips.length > 1 && <ManyClipsSection clips={clips} />}
      {track && <TrackSection key={track.id} track={track} />}
      {marker && <MarkerSection key={marker.id} marker={marker} />}
      {shot >= 0 && (
        <div className="inspector-section">
          <ShotEditor shot={shots[shot]} index={shot} />
        </div>
      )}
      {clips.length === 0 && !track && !marker && shot < 0 && (
        <section className="inspector-section" aria-label="Selection">
          <p className="hint">
            Select a clip, a track, a marker, or a shot in the timeline to change
            it here.
          </p>
        </section>
      )}
      <FilmSection />
    </>
  );
}
