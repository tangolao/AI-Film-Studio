import { useEffect } from "react";
import { Copy, FileUp, Pencil, Plus, Trash2 } from "lucide-react";
import { askDelete, askRename, chooseProjectFile } from "../../project/files";
import {
  deleteProject,
  duplicateProject,
  openProject,
  refreshProjects,
  renameProject,
} from "../../project/session";
import type { ProjectInfo } from "../../project/types";
import { useProject } from "../../store/useProjectStore";
import { useUi } from "../../store/useUiStore";
import { formatDate, formatFullDate } from "../../utils/formatDate";
import Modal from "../overlays/Modal";

function ProjectRow({ project }: { project: ProjectInfo }) {
  const { id, name, modifiedAt, objectCount } = project;
  const isOpen = useProject((state) => state.id === id);
  const setDialog = useUi((state) => state.setProjectDialog);

  async function rename() {
    const next = await askRename(id);
    if (next) await renameProject(id, next);
  }

  async function remove() {
    if (await askDelete(name)) await deleteProject(id);
  }

  return (
    <li className="project-row" data-open={isOpen || undefined}>
      <button
        type="button"
        className="project-open"
        onClick={() => {
          setDialog(null);
          void openProject(id);
        }}
      >
        <strong>{name}</strong>
        <span>
          <time dateTime={modifiedAt} title={formatFullDate(modifiedAt)}>
            Changed {formatDate(modifiedAt)}
          </time>
          , {objectCount} {objectCount === 1 ? "object" : "objects"}
          {isOpen && ", open now"}
        </span>
      </button>
      <button
        type="button"
        className="button icon-button"
        aria-label={`Rename ${name}`}
        title="Rename"
        onClick={() => void rename()}
      >
        <Pencil size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="button icon-button"
        aria-label={`Duplicate ${name}`}
        title="Duplicate"
        onClick={() => void duplicateProject(id)}
      >
        <Copy size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="button icon-button"
        aria-label={`Delete ${name}`}
        title="Delete"
        onClick={() => void remove()}
      >
        <Trash2 size={15} aria-hidden="true" />
      </button>
    </li>
  );
}

export default function ProjectBrowser() {
  const projects = useProject((state) => state.projects);
  const problem = useProject((state) => state.problem);
  const setDialog = useUi((state) => state.setProjectDialog);

  useEffect(() => {
    // Another tab can add or remove projects.
    refreshProjects().catch(() => {});
  }, []);

  return (
    <Modal
      title="Projects"
      className="project-browser"
      onClose={() => setDialog(null)}
    >
      <div className="button-row">
        <button
          type="button"
          className="button primary"
          onClick={() => setDialog("new")}
        >
          <Plus size={16} aria-hidden="true" />
          New project
        </button>
        <button type="button" className="button" onClick={() => void chooseProjectFile()}>
          <FileUp size={16} aria-hidden="true" />
          Import project
        </button>
      </div>
      {projects.length > 0 ? (
        <ul className="project-list">
          {projects.map((project) => (
            <ProjectRow key={project.id} project={project} />
          ))}
        </ul>
      ) : (
        <p className="hint">
          {problem
            ? `Saved projects are not available. ${problem}`
            : "There are no saved projects yet."}
        </p>
      )}
      <p className="hint">
        Projects are saved in this browser on this computer. Export a project
        package to keep a copy or to move it with its models.
      </p>
    </Modal>
  );
}
