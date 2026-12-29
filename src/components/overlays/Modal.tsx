import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import gsap from "gsap";
import { prefersReducedMotion } from "../../utils/motion";

type Props = {
  title: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
};

/** The frame of every dialog. Mount it to open it, and unmount it to close. */
export default function Modal({ title, className, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    dialog.showModal();
    // The browser would choose the close button, because it comes first.
    dialog
      .querySelector<HTMLElement>("[data-autofocus]")
      ?.focus({ preventScroll: true });
    const animation = prefersReducedMotion()
      ? null
      : gsap.from(dialog, {
          opacity: 0,
          y: 12,
          duration: 0.2,
          ease: "power2.out",
          clearProps: "transform,opacity",
        });
    return () => {
      animation?.revert();
      // Closing also returns the focus to where it was.
      dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`modal ${className ?? ""}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // The Escape key. React removes the dialog.
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        // A press on the dialog element itself is a press on the backdrop.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-body">
        <div className="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="button icon-button"
            aria-label="Close"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
