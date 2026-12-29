import { useLayoutEffect, useRef } from "react";
import type { KeyboardEvent } from "react";
import { Check } from "lucide-react";
import gsap from "gsap";
import { getCommand } from "../../commands/commands";
import { ariaShortcuts, shortcutKeys } from "../../commands/shortcuts";
import type { Command, MenuEntry } from "../../commands/types";
import { useUi, type OpenMenu } from "../../store/useUiStore";
import { prefersReducedMotion } from "../../utils/motion";
import Keys from "../controls/Keys";

const EDGE = 8;

function readEntry(entry: Exclude<MenuEntry, "separator">): Partial<Command> &
  Pick<Command, "label" | "Icon" | "run"> {
  return typeof entry === "string" ? getCommand(entry) : entry;
}

function MenuPopup({ menu }: { menu: OpenMenu }) {
  const ref = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(null);
  const closeMenu = useUi((state) => state.closeMenu);

  function items() {
    return [
      ...(ref.current?.querySelectorAll<HTMLElement>("[data-item]") ?? []),
    ];
  }

  function close() {
    closeMenu();
    if (returnFocus.current instanceof HTMLElement) {
      returnFocus.current.focus({ preventScroll: true });
    }
  }

  useLayoutEffect(() => {
    const popup = ref.current;
    if (!popup) return;

    returnFocus.current ??= document.activeElement;
    // A popover shows above dialogs and above the fullscreen viewport.
    popup.showPopover();
    const { offsetWidth: width, offsetHeight: height } = popup;
    const left = Math.min(menu.x, window.innerWidth - width - EDGE);
    const top = Math.min(menu.y, window.innerHeight - height - EDGE);
    popup.style.left = `${Math.max(EDGE, left)}px`;
    popup.style.top = `${Math.max(EDGE, top)}px`;
    popup.querySelector<HTMLElement>("[data-item]")?.focus();

    const animation = prefersReducedMotion()
      ? null
      : gsap.from(popup, {
          opacity: 0,
          y: -4,
          duration: 0.12,
          ease: "power2.out",
          clearProps: "transform,opacity",
        });

    function closeOutside(event: Event) {
      if (event.target instanceof Node && popup?.contains(event.target)) return;
      closeMenu();
    }

    window.addEventListener("pointerdown", closeOutside, true);
    window.addEventListener("resize", closeMenu);
    window.addEventListener("blur", closeMenu);
    return () => {
      animation?.revert();
      window.removeEventListener("pointerdown", closeOutside, true);
      window.removeEventListener("resize", closeMenu);
      window.removeEventListener("blur", closeMenu);
    };
  }, [menu, closeMenu]);

  function handleKeys(event: KeyboardEvent) {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const next: Record<string, number> = {
      ArrowDown: (index + 1) % list.length,
      ArrowUp: (index - 1 + list.length) % list.length,
      Home: 0,
      End: list.length - 1,
    };

    if (event.key in next) {
      event.preventDefault();
      list[next[event.key]].focus();
    } else if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }

  return (
    <div
      ref={ref}
      popover="manual"
      className="menu"
      role="menu"
      aria-label={menu.label}
      onKeyDown={handleKeys}
      onContextMenu={(event) => event.preventDefault()}
    >
      {menu.entries.map((entry, index) => {
        if (entry === "separator") {
          return <hr key={index} />;
        }

        const command = readEntry(entry);
        if (command.isHidden?.()) return null;
        const checked = command.isActive?.();
        const disabled = command.isDisabled?.() ?? false;
        const shortcut = command.shortcuts?.[0];
        const role =
          checked === undefined
            ? "menuitem"
            : command.isChoice
              ? "menuitemradio"
              : "menuitemcheckbox";

        return (
          <button
            key={index}
            type="button"
            data-item
            role={role}
            tabIndex={-1}
            aria-checked={checked}
            aria-disabled={disabled || undefined}
            aria-keyshortcuts={
              command.shortcuts && ariaShortcuts(command as Command)
            }
            onPointerMove={(event) =>
              event.currentTarget.focus({ preventScroll: true })
            }
            onClick={() => {
              if (disabled) return;
              close();
              void command.run();
            }}
          >
            <command.Icon size={15} aria-hidden="true" />
            <span>{command.label}</span>
            {checked && <Check size={14} aria-hidden="true" />}
            {shortcut && <Keys keys={shortcutKeys(shortcut)} />}
          </button>
        );
      })}
    </div>
  );
}

export default function Menu() {
  const menu = useUi((state) => state.menu);
  return menu && <MenuPopup menu={menu} />;
}
