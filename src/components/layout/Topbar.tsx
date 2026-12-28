import { ChevronDown, Clapperboard, Download, Menu } from "lucide-react";
import { getCommand } from "../../commands/commands";
import { mainMenu, snapMenu, themeMenu } from "../../commands/menus";
import { useTheme } from "../../store/useThemeStore";
import { useUi } from "../../store/useUiStore";
import { openMenuBelow } from "../../utils/contextMenu";
import AddButton from "../controls/AddButton";
import CommandButton from "../controls/CommandButton";
import LayoutControls from "./LayoutControls";

export default function Topbar() {
  const theme = useTheme((state) => state.theme);
  const fullscreen = useUi((state) => state.fullscreen);
  const openLabel = useUi((state) => state.menu?.label);
  const ThemeIcon = getCommand(`theme.${theme}`).Icon;

  return (
    <header className="studio-topbar" inert={fullscreen}>
      <h1 className="brand">
        <Clapperboard size={18} aria-hidden="true" />
        AI Film Studio
      </h1>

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

      <p className="project-name">
        <span>River Run</span> Sequence 01
      </p>

      <div className="topbar-actions">
        <div className="topbar-wide">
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
