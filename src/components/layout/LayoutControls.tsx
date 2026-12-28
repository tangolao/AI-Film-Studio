import CommandButton from "../controls/CommandButton";

export default function LayoutControls() {
  return (
    <div className="button-group" role="group" aria-label="Workspace layout">
      <CommandButton id="panel.scene" />
      <CommandButton id="panel.timeline" />
      <CommandButton id="panel.inspector" />
      <CommandButton id="layout.reset" />
    </div>
  );
}
