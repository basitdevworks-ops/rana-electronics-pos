import {
  FileDown,
  Printer,
  X,
} from "lucide-react";

import "./ReceiptPreviewModal.css";

function ReceiptPreviewModal({
  preview,
  busyAction,
  onClose,
  onPrint,
  onSavePdf,
}) {
  if (!preview) {
    return null;
  }

  return (
    <div
      className="shared-receipt-preview-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (
          event.target ===
          event.currentTarget &&
          !busyAction
        ) {
          onClose();
        }
      }}
    >
      <section
        className="shared-receipt-preview-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`${preview.title || "Receipt"} preview`}
      >
        <header>
          <div>
            <span>PREVIEW BEFORE PRINT</span>
            <h2>
              {preview.title ||
                "Receipt Preview"}
            </h2>
            <p>
              {preview.referenceNumber ||
                "Review the document before printing."}
            </p>
          </div>

          <button
            type="button"
            aria-label="Close preview"
            disabled={Boolean(busyAction)}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>

        <div className="shared-receipt-preview-frame">
          <iframe
            title={preview.title || "Receipt preview"}
            srcDoc={preview.html}
          />
        </div>

        <footer>
          <button
            type="button"
            className="shared-preview-close"
            disabled={Boolean(busyAction)}
            onClick={onClose}
          >
            Close Preview
          </button>

          {onSavePdf && (
            <button
              type="button"
              className="shared-preview-pdf"
              disabled={Boolean(busyAction)}
              onClick={onSavePdf}
            >
              <FileDown size={18} />
              {busyAction === "pdf"
                ? "Saving PDF..."
                : "Save PDF"}
            </button>
          )}

          <button
            type="button"
            className="shared-preview-print"
            disabled={Boolean(busyAction)}
            onClick={onPrint}
          >
            <Printer size={18} />
            {busyAction === "print"
              ? "Opening Printer..."
              : "Print Now"}
          </button>
        </footer>
      </section>
    </div>
  );
}

export default ReceiptPreviewModal;
