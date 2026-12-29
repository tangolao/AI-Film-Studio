import { create } from "zustand";
import type { AssetRecord } from "../assets/types";
import type { ProjectInfo } from "../project/types";
import type { JsonValue } from "../scene/types";

export type SaveStatus = "saved" | "unsaved" | "saving" | "failed";

type ProjectStore = {
  id: string;
  name: string;
  createdAt: string;
  modifiedAt: string;
  /** Records from the project file. They describe models that are missing. */
  assets: AssetRecord[];
  metadata: Record<string, JsonValue>;
  status: SaveStatus;
  /** Explains a failed save. */
  problem: string | null;
  /** All stored projects, newest first. */
  projects: ProjectInfo[];
};

/** The open project without its scene, timeline, and camera. */
export const useProject = create<ProjectStore>(() => ({
  id: "",
  name: "",
  createdAt: "",
  modifiedAt: "",
  assets: [],
  metadata: {},
  status: "saved",
  problem: null,
  projects: [],
}));
