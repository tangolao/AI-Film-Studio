import { createId } from "../scene/id";
import type { ObjectId, SceneData, Vector } from "../scene/types";
import { changeClips, copyTrack, insertTracks, removeTracks } from "./operations";
import type { MotionPose, SequenceData, Track } from "./types";

/* Keeps the tracks together with the objects that they belong to. */

export function tracksOf({ tracks }: SequenceData, id: ObjectId): Track[] {
  return tracks.filter((track) => track.objectId === id);
}

/** Removes the tracks of objects that are gone. Undo brings back both. */
export function releaseTracks(scene: SceneData): SceneData {
  const gone = scene.sequence.tracks
    .filter(({ objectId }) => objectId && !scene.objects[objectId])
    .map(({ id }) => id);
  return gone.length === 0
    ? scene
    : { ...scene, sequence: removeTracks(scene.sequence, gone) };
}

/** Gives the copies of objects their own copies of all tracks. */
export function copyTracks(
  scene: SceneData,
  copies: ReadonlyMap<ObjectId, ObjectId>,
): SceneData {
  const { sequence, objects } = scene;
  const added = sequence.tracks.flatMap((track) => {
    const newId = track.objectId ? copies.get(track.objectId) : undefined;
    if (!newId || !track.objectId) return [];
    const oldName = objects[track.objectId]?.name ?? "";
    const newName = objects[newId]?.name ?? "";
    // The name often starts with the name of the object.
    const name =
      oldName && track.name.startsWith(oldName)
        ? newName + track.name.slice(oldName.length)
        : `${track.name} copy`;
    return [{ ...copyTrack(track, name), objectId: newId }];
  });
  if (added.length === 0) return scene;

  // The copies of a group become a new group.
  const newGroups = new Map<string, { id: string; name: string }>();
  for (const { groupId } of added) {
    const group = sequence.groups.find(({ id }) => id === groupId);
    if (group && !newGroups.has(group.id)) {
      newGroups.set(group.id, { id: createId(), name: `${group.name} copy` });
    }
  }
  return {
    ...scene,
    sequence: insertTracks(
      { ...sequence, groups: [...sequence.groups, ...newGroups.values()] },
      added.map((track) => ({
        ...track,
        groupId: newGroups.get(track.groupId ?? "")?.id ?? null,
      })),
    ),
  };
}

/** Changes every place that the motion clips of an object use. */
export function changeMotionPoses(
  sequence: SequenceData,
  id: ObjectId,
  change: (pose: MotionPose) => MotionPose,
): SequenceData {
  const clips = tracksOf(sequence, id)
    .flatMap((track) => track.clips)
    .filter(({ kind }) => kind === "motion");
  if (clips.length === 0) return sequence;
  return changeClips(
    sequence,
    clips.map((clip) => clip.id),
    (clip) =>
      clip.kind === "motion"
        ? { ...clip, from: change(clip.from), to: change(clip.to) }
        : clip,
  );
}

export function shiftMotion(
  sequence: SequenceData,
  id: ObjectId,
  [x, y, z]: Vector,
): SequenceData {
  return changeMotionPoses(sequence, id, ({ position, rotation }) => ({
    position: [position[0] + x, position[1] + y, position[2] + z],
    rotation,
  }));
}
