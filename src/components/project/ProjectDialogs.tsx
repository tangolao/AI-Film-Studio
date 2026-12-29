import { useUi } from "../../store/useUiStore";
import NewProjectDialog from "./NewProjectDialog";
import ProjectBrowser from "./ProjectBrowser";

export default function ProjectDialogs() {
  const dialog = useUi((state) => state.projectDialog);
  if (dialog === "browser") return <ProjectBrowser />;
  if (dialog === "new") return <NewProjectDialog />;
  return null;
}
