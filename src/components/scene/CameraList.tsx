import { useState } from "react";
import type { MouseEvent } from "react";
import {
  Copy,
  EllipsisVertical,
  Eye,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import {
  addCameraFromView,
  deleteWithCameras,
  duplicateCamera,
  setActiveCamera,
  viewThrough,
} from "../../cinema/actions";
import { shotsOfCamera } from "../../cinema/changes";
import { cameraPose } from "../../cinema/evaluate";
import { openPresetMenu } from "../../commands/addMenu";
import type { MenuEntry } from "../../commands/types";
import { renameObject, select } from "../../scene/actions";
import { useEditor } from "../../store/useEditorStore";
import { usePlayback } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import { contextMenu, openMenuBelow } from "../../utils/contextMenu";
import { useUi } from "../../store/useUiStore";
import CommandButton from "../controls/CommandButton";
import FilmPicture from "./FilmPicture";

function cameraMenu(id: string, name: string): MenuEntry[] {
  return [
    { label: "Look through", Icon: Eye, run: () => viewThrough(id) },
    { label: "Make main camera", Icon: Star, run: () => setActiveCamera(id) },
    "separator",
    {
      label: "Rename",
      Icon: Pencil,
      run: async () => {
        const answer = await useUi.getState().ask({
          title: "Rename camera",
          text: "",
          input: { label: "Camera name", value: name },
          actions: [{ id: "save", label: "Rename", isPrimary: true }],
        });
        if (answer) renameObject(id, answer.text);
      },
    },
    { label: "Duplicate", Icon: Copy, run: () => duplicateCamera(id) },
    "separator",
    { label: "Delete", Icon: Trash2, run: () => deleteWithCameras([id]) },
  ];
}

function shotText(count: number) {
  if (count === 0) return "unused";
  return count === 1 ? "1 shot" : `${count} shots`;
}

/** All cinematic cameras of the project. */
export default function CameraList() {
  const scene = useScene();
  const selectedIds = useEditor((state) => state.selectedIds);
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const cameras = Object.values(scene.objects).filter(({ camera }) => camera);
  const shown = cameras.filter(({ name }) => name.toLowerCase().includes(query));

  return (
    <>
      <div className="film-actions">
        <button
          type="button"
          className="button"
          data-tooltip="Add a camera that sees what you see now"
          onClick={() => addCameraFromView()}
        >
          <Plus size={14} aria-hidden="true" />
          From view
        </button>
        <button
          type="button"
          className="button"
          aria-haspopup="menu"
          data-tooltip="Add a camera that frames the selected objects"
          onClick={(event) => openPresetMenu(event.currentTarget)}
        >
          <Plus size={14} aria-hidden="true" />
          Shot preset
        </button>
        <CommandButton id="cinema.preview" text="Preview" />
      </div>
      {cameras.length > 4 && (
        <div className="search-row">
          <label className="search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search cameras"
              aria-label="Search cameras"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
      )}
      {cameras.length === 0 && (
        <p className="hint">
          Cinematic cameras stay in the scene. Move the 3D view to a good place,
          then add a camera from the view.
        </p>
      )}
      {cameras.length > 0 && shown.length === 0 && (
        <p className="hint">No camera has this name.</p>
      )}
      <ul className="film-list" aria-label="Cameras">
        {shown.map(({ id, name, camera }) => {
          const isMain = scene.film.activeCameraId === id;
          const menu = cameraMenu(id, name);
          return (
            <li
              key={id}
              className="film-row"
              data-current={selectedIds.includes(id) || undefined}
              onContextMenu={contextMenu(name, menu)}
            >
              <FilmPicture
                label={`Look through ${name}`}
                readPose={() =>
                  cameraPose(
                    useScene.getState(),
                    id,
                    usePlayback.getState().time,
                  )
                }
                onOpen={() => viewThrough(id)}
              />
              <button
                type="button"
                className="film-text"
                aria-pressed={selectedIds.includes(id)}
                onClick={() => select([id])}
              >
                <strong>
                  {isMain && (
                    <Star size={11} aria-label="Main camera" role="img" />
                  )}{" "}
                  {name}
                </strong>
                <small>
                  {camera?.projection === "orthographic"
                    ? "Orthographic"
                    : `${Math.round(camera?.focalLength ?? 0)} mm`}
                  , {shotText(shotsOfCamera(scene, id).length)}
                </small>
              </button>
              <button
                type="button"
                className="row-button"
                aria-label={`More actions for ${name}`}
                aria-haspopup="menu"
                data-tooltip="More actions"
                onClick={(event: MouseEvent<HTMLButtonElement>) =>
                  openMenuBelow(event.currentTarget, name, menu)
                }
              >
                <EllipsisVertical size={14} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
