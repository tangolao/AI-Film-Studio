import { ChevronDown, Clapperboard, Download, Menu } from "lucide-react";
import { getCommand } from "../../commands/commands";
import {
  editMenu,
  fileMenu,
  mainMenu,
  snapMenu,
  themeMenu,
} from "../../commands/menus";
import { useTheme } from "../../store/useThemeStore";
import { useUi } from "../../store/useUiStore";
import { openMenuBelow } from "../../utils/contextMenu";
import AddButton from "../controls/AddButton";
import CommandButton from "../controls/CommandButton";
import ProjectTitle from "../project/ProjectTitle";
import LayoutControls from "./LayoutControls";

const menus = [
  { id: "file-menu", label: "File", entries: fileMenu },
  { id: "edit-menu", label: "Edit", entries: editMenu },
];

export default function Topbar() {
  const theme = useTheme((state) => state.theme);
  const fullscreen = useUi((state) => state.fullscreen);
  const openLabel = useUi((state) => state.menu?.label);
  const ThemeIcon = getCommand(`theme.${theme}`).Icon;

  return (
    <header className="studio-topbar" inert={fullscreen}>
      <h1 className="brand">
        <Clapperboard size={18} aria-hidden="true" />
        <span>AI Film Studio</span>
      </h1>

      <div className="button-group topbar-wide">
        {menus.map(({ id, label, entries }) => (
          <button
            key={id}
            id={id}
            type="button"
            className="button menu-button"
            aria-haspopup="menu"
            aria-expanded={openLabel === label}
            onClick={(event) =>
              openMenuBelow(event.currentTarget, label, entries)
            }
          >
            {label}
          </button>
        ))}
      </div>

      <div
        className="button-group topbar-wide"
        role="group"
        aria-label="History"
      >
        <CommandButton id="edit.undo" />
        <CommandButton id="edit.redo" />
      </div>

      <div
        className="button-group topbar-wide"
        role="group"
        aria-label="Object tools"
      >
        <AddButton text="Add" />
        <CommandButton id="tool.select" />
        <CommandButton id="tool.translate" />
        <CommandButton id="tool.rotate" />
        <CommandButton id="tool.scale" />
        <CommandButton id="tool.localSpace" />
        <CommandButton id="tool.snap" />
        <button
          type="button"
          className="button icon-button narrow-button"
          aria-label="Snapping settings"
          aria-haspopup="menu"
          aria-expanded={openLabel === "Snapping settings"}
          data-tooltip="Snapping settings"
          onClick={(event) =>
            openMenuBelow(event.currentTarget, "Snapping settings", snapMenu)
          }
        >
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      </div>

      <ProjectTitle />

      <div className="topbar-actions">
        <div className="topbar-wide layout-controls">
          <LayoutControls />
        </div>
        <div className="button-group topbar-wide">
          <button
            type="button"
            className="button icon-button"
            aria-label="Theme"
            aria-haspopup="menu"
            aria-expanded={openLabel === "Theme"}
            data-tooltip="Theme"
            onClick={(event) =>
              openMenuBelow(event.currentTarget, "Theme", themeMenu)
            }
          >
            <ThemeIcon size={16} aria-hidden="true" />
          </button>
          <CommandButton id="help.shortcuts" />
        </div>
        <button
          type="button"
          className="button icon-button topbar-narrow"
          aria-label="Main menu"
          aria-haspopup="menu"
          aria-expanded={openLabel === "Main menu"}
          onClick={(event) =>
            openMenuBelow(event.currentTarget, "Main menu", mainMenu)
          }
        >
          <Menu size={18} aria-hidden="true" />
        </button>
        <CommandButton
          id="file.exportImage"
          text="Export PNG"
          Icon={Download}
          className="primary"
        />
      </div>
    </header>
  );
}
