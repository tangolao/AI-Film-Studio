import { commands } from "../../commands/commands";
import { shortcutKeys } from "../../commands/shortcuts";
import type { CommandGroup } from "../../commands/types";
import { useUi } from "../../store/useUiStore";
import Keys from "../controls/Keys";
import Modal from "./Modal";

const groups: CommandGroup[] = [
  "Edit",
  "Tools",
  "Object",
  "Playback",
  "Timeline",
  "Camera",
  "View",
  "File",
];

const mouseActions = [
  ["Select an object", "Click"],
  ["Add to the selection", "Shift-click"],
  ["Orbit the camera", "Drag"],
  ["Zoom", "Scroll"],
  ["Pan the camera", "Right-drag"],
  ["Open a menu", "Right-click"],
  ["Reset a panel size", "Double-click its edge"],
  ["Zoom the timeline", "Ctrl or ⌘ and scroll"],
  ["Copy a clip while dragging", "Alt-drag"],
  ["Stop a drag", "Esc"],
];

function ShortcutsList() {
  return (
    <div className="shortcuts-groups">
      {groups.map((group) => (
        <section key={group}>
          <h3>{group === "File" ? "File and help" : group}</h3>
          <dl>
            {[...commands]
              .filter(
                ([, item]) =>
                  item.group === group && item.shortcuts && !item.isHidden?.(),
              )
              .map(([id, item]) => (
                <div key={id}>
                  <dt>{item.label}</dt>
                  <dd>
                    {item.shortcuts?.map((shortcut) => {
                      const keys = shortcutKeys(shortcut);
                      return <Keys key={keys.join()} keys={keys} />;
                    })}
                  </dd>
                </div>
              ))}
          </dl>
        </section>
      ))}
      <section>
        <h3>Mouse</h3>
        <dl>
          {mouseActions.map(([label, action]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

export default function ShortcutsDialog() {
  const open = useUi((state) => state.shortcutsOpen);
  const setOpen = useUi((state) => state.setShortcutsOpen);
  if (!open) return null;

  return (
    <Modal
      title="Keyboard shortcuts"
      className="shortcuts"
      onClose={() => setOpen(false)}
    >
      <ShortcutsList />
    </Modal>
  );
}
