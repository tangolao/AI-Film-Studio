import { useLayoutEffect, useRef } from "react";
import { getNode } from "../scene/runtime";
import type { ObjectId, SceneData } from "../scene/types";
import { useScene } from "../store/useSceneStore";
import { drivenIds, objectMotion, ownVisibleAt } from "./evaluate";

/*
 * Puts the live Three.js objects into the state of a time. The scene data is
 * only read here. Nothing is saved, so playback never changes a project.
 */

type Update = (scene: SceneData, time: number) => void;

const updates = new Set<Update>();
/** Objects that the timeline moved or hid, so they can go back later. */
const driven = new Set<ObjectId>();

/** Runs a function every time the scene shows another moment. */
export function useFrameUpdate(update: Update) {
  const latest = useRef(update);
  useLayoutEffect(() => {
    latest.current = update;
  });
  useLayoutEffect(() => {
    const run: Update = (scene, time) => latest.current(scene, time);
    updates.add(run);
    return () => {
      updates.delete(run);
    };
  }, []);
}

function placeNode(scene: SceneData, id: ObjectId, time: number) {
  const node = getNode(id);
  const object = scene.objects[id];
  if (!node || !object) return;
  const motion = objectMotion(scene, id, time);
  if (motion) {
    node.position.copy(motion.position);
    node.quaternion.copy(motion.quaternion);
  } else {
    node.position.set(...object.transform.position);
    node.rotation.set(...object.transform.rotation);
  }
  node.visible = ownVisibleAt(scene, id, time);
}

/** Shows the scene at a time: places, visibility, poses, and lights. */
export function applyFrame(time: number) {
  const scene = useScene.getState();
  const current = new Set(drivenIds(scene));
  for (const id of driven) {
    if (current.has(id)) continue;
    // The last clip of this object is gone, so its own place counts again.
    placeNode(scene, id, time);
    driven.delete(id);
  }
  for (const id of current) {
    driven.add(id);
    placeNode(scene, id, time);
  }
  for (const update of updates) update(scene, time);
}
