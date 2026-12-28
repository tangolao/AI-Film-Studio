import { useEffect, useRef } from "react";
import { useUi } from "../../store/useUiStore";

const VISIBLE_TIME = 4000;

export default function StatusMessage() {
  const ref = useRef<HTMLDivElement>(null);
  const message = useUi((state) => state.message);
  const clearMessage = useUi((state) => state.clearMessage);

  useEffect(() => {
    const popup = ref.current;
    if (!message || !popup) return;

    // A popover stays visible above the fullscreen viewport.
    popup.showPopover();
    const timer = window.setTimeout(clearMessage, VISIBLE_TIME);
    return () => {
      window.clearTimeout(timer);
      popup.hidePopover();
    };
  }, [message, clearMessage]);

  return (
    <>
      <div ref={ref} popover="manual" className="status" aria-hidden="true">
        {message?.text}
      </div>
      {/* This stays on the page so screen readers notice each new message. */}
      <div className="visually-hidden" role="status">
        {message?.text}
      </div>
    </>
  );
}
