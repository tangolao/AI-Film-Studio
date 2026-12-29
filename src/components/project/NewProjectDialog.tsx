import { useState } from "react";
import type { FormEvent } from "react";
import { Box, Clapperboard } from "lucide-react";
import { newProject } from "../../project/session";
import { templates, type TemplateId } from "../../project/templates";
import { useUi } from "../../store/useUiStore";
import Modal from "../overlays/Modal";

const options: { id: TemplateId; Icon: typeof Box }[] = [
  { id: "empty", Icon: Box },
  { id: "river", Icon: Clapperboard },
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
    <Modal title="New project" onClose={() => setDialog(null)}>
      <form onSubmit={submit}>
        <fieldset className="template-list">
          <legend>Start with</legend>
          {options.map(({ id, Icon }) => (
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
