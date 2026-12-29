import { Check, CircleDot, LoaderCircle, TriangleAlert } from "lucide-react";
import { runCommand } from "../../commands/commands";
import { exportProject } from "../../project/files";
import { saveProject } from "../../project/session";
import { useProject, type SaveStatus } from "../../store/useProjectStore";
import { useUi } from "../../store/useUiStore";

const statusView: Record<SaveStatus, { label: string; Icon: typeof Check }> = {
  saved: { label: "Saved", Icon: Check },
  unsaved: { label: "Unsaved", Icon: CircleDot },
  saving: { label: "Saving", Icon: LoaderCircle },
  failed: { label: "Save failed", Icon: TriangleAlert },
};

async function explainFailure() {
  const { name, problem } = useProject.getState();
  const answer = await useUi.getState().ask({
    title: `${name} is not saved`,
    text: `${problem ?? "The browser could not save the project."} Your changes are still open here. Export the project if you want to be safe.`,
    actions: [
      { id: "export", label: "Export project" },
      { id: "retry", label: "Try again", isPrimary: true },
    ],
    cancelLabel: "Close",
  });
  if (answer?.action === "export") exportProject();
  if (answer?.action === "retry") await saveProject();
}

export default function ProjectTitle() {
  const name = useProject((state) => state.name);
  const status = useProject((state) => state.status);
  const { label, Icon } = statusView[status];
  const content = (
    <>
      <Icon size={13} aria-hidden="true" />
      <span>{label}</span>
    </>
  );

  return (
    <div className="project-title">
      <button
        type="button"
        className="project-name"
        aria-label={`Rename project ${name}`}
        data-tooltip="Rename project"
        onClick={() => runCommand("file.rename")}
      >
        {name}
      </button>
      {status === "failed" ? (
        <button
          type="button"
          className="save-status"
          data-status={status}
          data-tooltip="Show the problem"
          onClick={() => void explainFailure()}
        >
          {content}
        </button>
      ) : (
        <span className="save-status" data-status={status}>
          {content}
        </span>
      )}
      {/* Only problems are worth an interruption. */}
      <span className="visually-hidden" role="alert">
        {status === "failed" ? "The project could not be saved." : ""}
      </span>
    </div>
  );
}
