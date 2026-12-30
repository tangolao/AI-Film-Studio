import {
  AnimationClip,
  AnimationMixer,
  LoopRepeat,
  type AnimationAction,
  type Object3D,
} from "three";
import { sourceTime, type PoseLayer } from "./evaluate";

type FindClip = (layer: PoseLayer) => AnimationClip | null;

/**
 * Puts a model into the pose of its layers. Every call sets the exact time and
 * weight of each animation, so the pose never depends on the calls before.
 */
export class PosePlayer {
  private mixer: AnimationMixer;
  private actions = new Map<string, AnimationAction>();
  /** The animations that play now, in their order. */
  private playing: AnimationAction[] = [];
  private root: Object3D;

  constructor(root: Object3D) {
    this.root = root;
    this.mixer = new AnimationMixer(root);
  }

  /** Two layers can use the same clip at different times. */
  private actionOf(clip: AnimationClip, copy: number) {
    const key = `${clip.uuid}/${copy}`;
    let action = this.actions.get(key);
    if (!action) {
      // Three.js has one action for each clip, so a second use needs another
      // clip. It shares the key values of the first one.
      action = this.mixer.clipAction(
        copy === 0
          ? clip
          : new AnimationClip(clip.name, clip.duration, clip.tracks),
      );
      action.setLoop(LoopRepeat, Infinity);
      this.actions.set(key, action);
    }
    return action;
  }

  apply(layers: PoseLayer[], findClip: FindClip) {
    const uses = new Map<AnimationClip, number>();
    const found = layers.flatMap((layer) => {
      const clip = findClip(layer);
      if (!clip) return [];
      const copy = uses.get(clip) ?? 0;
      uses.set(clip, copy + 1);
      return [{ layer, clip, action: this.actionOf(clip, copy) }];
    });
    const actions = found.map(({ action }) => action);
    const isSame =
      actions.length === this.playing.length &&
      actions.every((action, index) => action === this.playing[index]);
    if (!isSame) {
      // Three.js mixes in the order in which actions started. Starting again
      // makes that order depend only on the layers.
      this.mixer.stopAllAction();
      for (const action of actions) action.play();
      this.playing = actions;
    }

    // Layers without a clip leave their part to the others.
    const total = found.reduce((sum, { layer }) => sum + layer.weight, 0);
    for (const { layer, clip, action } of found) {
      action.enabled = true;
      action.paused = false;
      action.setEffectiveWeight(layer.weight / total);
      action.time = sourceTime(layer, clip.duration);
    }
    this.mixer.update(0);
  }

  /** Brings back the pose without any animation. */
  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.actions.clear();
    this.playing = [];
  }
}
