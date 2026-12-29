import { useRef } from "react";
import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import {
  Box3,
  Matrix4,
  SkinnedMesh,
  Vector3,
  type Group,
  type Mesh,
  type Object3D,
} from "three";
import { isVisible } from "../../../scene/hierarchy";
import { getNode } from "../../../scene/runtime";
import type { ObjectId } from "../../../scene/types";
import { activeIdOf, useEditor } from "../../../store/useEditorStore";
import { useScene } from "../../../store/useSceneStore";

/** Short lines at each corner of a box, like the frame marks in a camera. */
const corners = [-0.5, 0.5].flatMap((x) =>
  [-0.5, 0.5].flatMap((y) =>
    [-0.5, 0.5].flatMap((z) => {
      const corner = new Vector3(x, y, z);
      return [
        corner,
        new Vector3(x * 0.5, y, z),
        corner,
        new Vector3(x, y * 0.5, z),
        corner,
        new Vector3(x, y, z * 0.5),
      ];
    }),
  ),
);

const bounds = new Box3();
const part = new Box3();
const toNode = new Matrix4();
const center = new Vector3();
const size = new Vector3();

/** Measures an object along its own axes. */
function measure(node: Object3D, withChildren: boolean) {
  bounds.makeEmpty();
  const inverse = toNode.copy(node.matrixWorld).invert();

  function add(object: Object3D) {
    const isOtherObject = object !== node && object.userData.objectId;
    if (isOtherObject && !withChildren) return;

    const { isMesh, geometry } = object as Mesh;
    if (isMesh) {
      if (object instanceof SkinnedMesh) {
        // The bones decide the size, not the shape in the file.
        if (!object.boundingBox) object.computeBoundingBox();
        part.copy(object.boundingBox as Box3);
      } else {
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        part.copy(geometry.boundingBox as Box3);
      }
      part.applyMatrix4(object.matrixWorld);
      // Two steps are less exact for rotated parts, but they are fast.
      bounds.union(part.applyMatrix4(inverse));
    }
    object.children.forEach(add);
  }

  add(node);
  // An empty group still needs a visible marker.
  if (bounds.isEmpty()) bounds.setFromCenterAndSize(center.set(0, 0, 0), size.setScalar(0.5));
  return bounds;
}

function Highlight({ id, active }: { id: ObjectId; active: boolean }) {
  const ref = useRef<Group>(null);
  const isGroup = useScene((state) => state.objects[id]?.type === "group");
  // Lights and cameras show their selection in their icon.
  const visible = useScene(
    (state) => isVisible(state, id) && !state.objects[id]?.light &&
      !state.objects[id]?.camera,
  );

  useFrame(() => {
    const node = getNode(id);
    const group = ref.current;
    if (!node || !group) return;

    const box = measure(node, isGroup);
    box.getCenter(center);
    // A small margin keeps the marks away from the surface.
    box.getSize(size).multiplyScalar(1.06).addScalar(0.04);
    group.matrix
      .makeScale(size.x, size.y, size.z)
      .setPosition(center)
      .premultiply(node.matrixWorld);
    group.matrixWorldNeedsUpdate = true;
  });

  if (!visible) return null;
  // The dark line behind keeps the marks clear on bright backgrounds.
  return (
    <group ref={ref} matrixAutoUpdate={false}>
      <Line
        points={corners}
        segments
        color="#141415"
        lineWidth={5}
        depthTest={false}
        transparent
        opacity={0.75}
        renderOrder={10}
        fog={false}
      />
      <Line
        points={corners}
        segments
        color={active ? "#ffb062" : "#ffffff"}
        lineWidth={2.5}
        depthTest={false}
        transparent
        renderOrder={11}
        fog={false}
      />
    </group>
  );
}

export default function SelectionHighlight() {
  const selectedIds = useEditor((state) => state.selectedIds);
  const activeId = useEditor(activeIdOf);

  return selectedIds.map((id) => (
    <Highlight key={id} id={id} active={id === activeId} />
  ));
}
