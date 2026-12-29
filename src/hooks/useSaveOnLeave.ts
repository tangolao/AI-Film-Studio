import { useEffect } from "react";
import { refreshLibrary } from "../assets/library";
import { flushChanges, hasUnsavedChanges } from "../project/session";

/** Saves when the page is hidden, and warns when changes could be lost. */
export function useSaveOnLeave() {
  useEffect(() => {
    function handleHidden() {
      if (document.visibilityState === "hidden") flushChanges();
      // Another tab can change the library.
      else void refreshLibrary().catch(() => {});
    }

    function handleLeave(event: BeforeUnloadEvent) {
      if (!hasUnsavedChanges()) return;
      // Start to save now. The browser asks the user to wait or to leave.
      flushChanges();
      event.preventDefault();
    }

    document.addEventListener("visibilitychange", handleHidden);
    window.addEventListener("beforeunload", handleLeave);
    return () => {
      document.removeEventListener("visibilitychange", handleHidden);
      window.removeEventListener("beforeunload", handleLeave);
    };
  }, []);
}
