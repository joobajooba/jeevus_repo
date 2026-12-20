import { useEffect, useId, useRef, type ReactNode } from "react";
import Icon from "@/components/Icon";

/**
 * Side window that slides over the page from the right (Filters, plan notes).
 * Built on <dialog>: focus is trapped, Esc and a click outside close it.
 */
export default function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet glass glass--strong"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sheet__body">
        <div className="card__header">
          <h2 id={titleId} className="card__title">
            {title}
          </h2>
          <button className="btn btn--icon" type="button" aria-label={`Close ${title}`} onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
