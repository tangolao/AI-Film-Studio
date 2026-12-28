import { useEffect, useRef, useState } from "react";
import Keys from "../controls/Keys";

const DELAY = 450;
const GAP = 8;

type Tip = { text: string; keys: string[]; anchor: Element };

/**
 * One tooltip for the whole studio. Any element with a data-tooltip attribute
 * can use it. Buttons already have an accessible name and aria-keyshortcuts,
 * so the tooltip is hidden from screen readers.
 */
export default function Tooltip() {
  const ref = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    let timer = 0;
    let anchor: Element | null = null;

    function findAnchor(event: Event) {
      return event.target instanceof Element
        ? event.target.closest("[data-tooltip]")
        : null;
    }

    function hide() {
      window.clearTimeout(timer);
      anchor = null;
      setTip(null);
    }

    function show(element: Element, delay: number) {
      window.clearTimeout(timer);
      anchor = element;
      timer = window.setTimeout(() => {
        if (!element.isConnected) return;
        setTip({
          anchor: element,
          text: element.getAttribute("data-tooltip") ?? "",
          keys: element.getAttribute("data-keys")?.split(" ") ?? [],
        });
      }, delay);
    }

    function handleOver(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      const element = findAnchor(event);
      if (element === anchor) return;
      hide();
      if (element) show(element, DELAY);
    }

    function handleFocus(event: FocusEvent) {
      const element = findAnchor(event);
      if (element?.matches(":focus-visible")) show(element, 0);
      else hide();
    }

    const events = ["pointerdown", "keydown", "focusout", "wheel"] as const;
    document.addEventListener("pointerover", handleOver);
    document.addEventListener("focusin", handleFocus);
    document.documentElement.addEventListener("pointerleave", hide);
    events.forEach((name) =>
      document.addEventListener(name, hide, { passive: true }),
    );
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerover", handleOver);
      document.removeEventListener("focusin", handleFocus);
      document.documentElement.removeEventListener("pointerleave", hide);
      events.forEach((name) => document.removeEventListener(name, hide));
    };
  }, []);

  useEffect(() => {
    const popup = ref.current;
    if (!popup || !tip) return;

    popup.showPopover();
    const box = tip.anchor.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = popup;
    const center = box.left + box.width / 2 - width / 2;
    const below = box.bottom + GAP;
    const fits = below + height < window.innerHeight;

    popup.style.left = `${Math.max(GAP, Math.min(center, window.innerWidth - width - GAP))}px`;
    popup.style.top = `${fits ? below : box.top - height - GAP}px`;
    return () => popup.hidePopover();
  }, [tip]);

  return (
    <div ref={ref} popover="manual" className="tooltip" aria-hidden="true">
      {tip?.text}
      {tip && tip.keys.length > 0 && <Keys keys={tip.keys} />}
    </div>
  );
}
