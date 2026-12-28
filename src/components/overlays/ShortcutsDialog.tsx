import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import gsap from "gsap";
import { commands } from "../../commands/commands";
import { shortcutKeys } from "../../commands/shortcuts";
import type { CommandGroup } from "../../commands/types";
import { useUi } from "../../store/useUiStore";
import { prefersReducedMotion } from "../../utils/motion";
import Keys from "../controls/Keys";

const groups: CommandGroup[] = [
  "Tools",
  "Object",
  "Playback",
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
];

export default function ShortcutsDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const open = useUi((state) => state.shortcutsOpen);
  const setOpen = useUi((state) => state.setShortcutsOpen);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!open) {
      dialog.close();
      return;
    }

    dialog.showModal();
    if (prefersReducedMotion()) return;
    const animation = gsap.from(dialog, {
      opacity: 0,
      y: 12,
      duration: 0.22,
      ease: "power2.out",
      clearProps: "transform,opacity",
    });
    return () => {
      animation.revert();
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="shortcuts"
      aria-labelledby="shortcuts-title"
      onClose={() => setOpen(false)}
      onClick={(event) => {
        // A click on the dialog element itself is a click on the backdrop.
        if (event.target === event.currentTarget) setOpen(false);
      }}
    >
      <div className="shortcuts-body">
        <div className="shortcuts-header">
          <h2 id="shortcuts-title">Keyboard shortcuts</h2>
          <button
            type="button"
            className="button icon-button"
            aria-label="Close"
            onClick={() => setOpen(false)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="shortcuts-groups">
          {groups.map((group) => (
            <section key={group}>
              <h3>{group === "File" ? "File and help" : group}</h3>
              <dl>
                {[...commands]
                  .filter(([, item]) => item.group === group && item.shortcuts)
                  .map(([id, item]) => (
                    <div key={id}>
                      <dt>{item.label}</dt>
                      <dd>
                        {item.shortcuts?.map((shortcut) => (
                          <Keys
                            key={shortcut.key}
                            keys={shortcutKeys(shortcut)}
                          />
                        ))}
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
      </div>
    </dialog>
  );
}
