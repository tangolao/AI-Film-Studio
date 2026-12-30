import { useState } from "react";
import type { FormEvent } from "react";
import {
  Aperture,
  Box,
  Cat,
  Clapperboard,
  Flower2,
  Footprints,
  LampFloor,
  MessageCircle,
  MessagesSquare,
  MoonStar,
  PawPrint,
  PersonStanding,
  Sofa,
  Sunset,
  Trees,
} from "lucide-react";
import { newProject } from "../../project/session";
import { templates, type TemplateId } from "../../project/templates";
import { useUi } from "../../store/useUiStore";
import Modal from "../overlays/Modal";

const options: { id: TemplateId; Icon: typeof Box }[] = [
  { id: "empty", Icon: Box },
  { id: "river", Icon: Clapperboard },
  { id: "cozy-room", Icon: Sofa },
  { id: "night-room", Icon: MoonStar },
  { id: "character-studio", Icon: PersonStanding },
  { id: "garden", Icon: Flower2 },
  { id: "golden-garden", Icon: Sunset },
];

const films: typeof options = [
  { id: "conversation", Icon: MessagesSquare },
  { id: "cat-film", Icon: Cat },
  { id: "portrait-film", Icon: Aperture },
  { id: "garden-film", Icon: Trees },
];

const sequences: typeof options = [
  { id: "talk-sequence", Icon: MessageCircle },
  { id: "cats-sequence", Icon: PawPrint },
  { id: "walk-sequence", Icon: Footprints },
  { id: "light-sequence", Icon: LampFloor },
];

export default function NewProjectDialog() {
  const setDialog = useUi((state) => state.setProjectDialog);
  const [template, setTemplate] = useState<TemplateId>("empty");
  const [name, setName] = useState("Untitled project");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (name.trim() === "") return;
    setDialog(null);
    void newProject(template, name.trim());
  }

  return (
    <Modal
      title="New project"
      className="new-project"
      onClose={() => setDialog(null)}
    >
      <form onSubmit={submit}>
        {(
          [
            ["Start with a scene", options],
            ["Start with a film, with cameras and shots", films],
            ["Start with a timeline, with tracks and clips", sequences],
          ] as const
        ).map(([title, items]) => (
          <fieldset key={title} className="template-list is-wide">
            <legend>{title}</legend>
            {items.map(({ id, Icon }) => (
              <label key={id} className="template">
                <input
                  type="radio"
                  name="template"
                  className="visually-hidden"
                  checked={template === id}
                  onChange={() => setTemplate(id)}
                />
                <Icon size={20} aria-hidden="true" />
                <span>
                  <strong>{templates[id].label}</strong>
                  {templates[id].description}
                </span>
              </label>
            ))}
          </fieldset>
        ))}
        <label className="form-field">
          Project name
          <input
            className="text-field"
            type="text"
            autoComplete="off"
            maxLength={200}
            data-autofocus
            value={name}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className="modal-actions">
          <button
            type="button"
            className="button"
            onClick={() => setDialog(null)}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="button primary"
            disabled={name.trim() === ""}
          >
            Create project
          </button>
        </div>
      </form>
    </Modal>
  );
}
