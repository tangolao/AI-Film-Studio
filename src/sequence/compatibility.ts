import type { ModelAsset } from "../assets/types";

/*
 * Decides if an animation from one model can play on another one. Three.js
 * finds bones by their name. The studio does not retarget, so it does not
 * correct other bone lengths or other rest poses.
 */

/** With fewer bones than this, the pose would be broken. */
const MIN_SHARE = 0.6;

const bonesOf = ({ model }: ModelAsset) =>
  new Set(model.skeletons.flatMap(({ bones }) => bones));

/** The part of the bones of the source that the target also has. */
export function sharedBones(source: ModelAsset, target: ModelAsset) {
  const wanted = bonesOf(source);
  if (wanted.size === 0) return 0;
  const own = bonesOf(target);
  return [...wanted].filter((bone) => own.has(bone)).length / wanted.size;
}

export function canPlay(source: ModelAsset, target: ModelAsset) {
  // Copies of one file always fit, also when they have no bones.
  return (
    source.id === target.id ||
    source.fileHash === target.fileHash ||
    sharedBones(source, target) >= MIN_SHARE
  );
}
