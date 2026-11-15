import {
  ArrowLeft,
  Printer,
  RotateCcw,
} from "lucide-react";
import {
  useEffect,
  useState,
} from "react";
import ReceiptPreviewModal from "../../components/ReceiptPreviewModal/ReceiptPreviewModal";

import "./SaleDetails.css";

function formatCurrency(value) {
  return `PKR ${Number(value || 0).toLocaleString(
    "en-PK",
    {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    },
  )}`;
}

function formatDate(value) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(`${value}Z`));
}

function formatPaymentMethod(value) {
  const labels = {
    cash: "Cash",
    easypaisa: "Easypaisa",
    jazzcash: "JazzCash",
    bank_transfer: "Bank Transfer",
    mixed: "Mixed",
    installment: "Installment",
  };

  return labels[value] || value;
}

function SaleDetails({
  onNavigate,
  pageContext,
}) {
  const [receiptPreview, setReceiptPreview] =
    useState(null);

  const [previewAction, setPreviewAction] =
    useState("");

  const saleId =
    pageContext?.saleId ?? null;

  const [details, setDetails] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  useEffect(() => {
    async function loadSale() {
      if (!saleId) {
        setError(
          "No sale was selected.",
        );
        setLoading(false);
        return;
      }

      try {
        const result =
          await window.electronAPI.sales.get(
            saleId,
          );

        if (!result.success) {
          throw new Error(
            result.message,
          );
        }

        setDetails(result.data);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load sale.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadSale();
  }, [saleId]);

  async function printReceipt() {
    if (!details) {
      return;
    }

    setError("");

    try {
      const result =
        await window.electronAPI.sales.getReceiptPreview(
          details,
        );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setReceiptPreview({
        receipt: details,
        title: "Sale Receipt",
        referenceNumber:
          result.data.invoiceNumber,
        html:
          result.data.html,
      });
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to preview the receipt.",
      );
    }
  }

  async function printDetailsPreview() {
    if (!receiptPreview?.receipt) {
      return;
    }

    setPreviewAction("print");
    setError("");

    try {
      const result =
        await window.electronAPI.sales.printReceipt(
          receiptPreview.receipt,
        );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to print the receipt.",
      );
    } finally {
      setPreviewAction("");
    }
  }

  async function saveDetailsPreviewPdf() {
    if (!receiptPreview?.receipt) {
      return;
    }

    setPreviewAction("pdf");
    setError("");

    try {
      const result =
        await window.electronAPI.sales.saveReceiptPdf(
          receiptPreview.receipt,
        );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to save the receipt PDF.",
      );
    } finally {
      setPreviewAction("");
    }
  }

  if (loading) {
    return (
      <section className="sale-details-loading">
        Loading sale details...
      </section>
    );
  }

  if (error || !details) {
    return (
      <section className="record-page">
        <div className="sale-details-error">
          {error || "Sale not found."}
        </div>

        <button
          type="button"
          className="outline-button"
          onClick={() =>
            onNavigate("sales")
          }
        >
          <ArrowLeft size={17} />
          Back to Sales
        </button>
      </section>
    );
  }

  const { sale, items } = details;

  return (
    <section className="record-page sale-details-page">
      <header className="record-header">
        <div>
          <p className="sale-details-eyebrow">
            Invoice Details
          </p>

          <h1>{sale.invoiceNumber}</h1>

          <p>
            Complete products, payment and customer information.
          </p>
        </div>

        <div className="sale-details-header-actions">
          <button
            type="button"
            className="outline-button"
            onClick={() =>
              onNavigate("sales")
            }
          >
            <ArrowLeft size={17} />
            Back
          </button>

          <button
            type="button"
            className="primary-button"
            onClick={printReceipt}
          >
            <Printer size={17} />
            Preview Receipt
          </button>
        </div>
      </header>

      <div className="record-grid two-column">
        <div className="record-grid">
          <section className="record-card">
            <header className="record-card-header">
              <h2>
                Invoice Information
              </h2>
            </header>

            <div className="record-card-body">
              <div className="detail-grid">
                <div className="detail-item">
                  <span>Invoice</span>
                  <strong>
                    {sale.invoiceNumber}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>Date</span>
                  <strong>
                    {formatDate(
                      sale.createdAt,
                    )}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>Sale Type</span>
                  <strong>
                    {sale.saleType}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>Customer</span>
                  <strong>
                    {sale.customerName}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>Phone</span>
                  <strong>
                    {sale.customerPhone ||
                      "Not provided"}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>Payment</span>
                  <strong>
                    {formatPaymentMethod(
                      sale.paymentMethod,
                    )}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>Cashier</span>
                  <strong>
                    {sale.createdBy ||
                      "Administrator"}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>Status</span>
                  <strong className="status-badge status-active">
                    {sale.status}
                  </strong>
                </div>
              </div>
            </div>
          </section>

          <section className="record-card">
            <header className="record-card-header">
              <h2>Sold Products</h2>
            </header>

            <div className="record-table-shell">
              <table className="record-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Code</th>
                    <th>Serial / IMEI</th>
                    <th>Quantity</th>
                    <th>Unit Price</th>
                    <th>Total</th>
                  </tr>
                </thead>

                <tbody>
                  {items.map((item) => (
                    <tr
                      key={`${item.productId}-${item.serialNumbers || ""}`}
                    >
                      <td>
                        <strong>
                          {item.productName}
                        </strong>
                      </td>

                      <td>
                        {item.productCode}
                      </td>

                      <td>
                        {item.serialNumbers ||
                          "-"}
                      </td>

                      <td>
                        {item.quantity}
                      </td>

                      <td>
                        {formatCurrency(
                          item.unitPrice,
                        )}
                      </td>

                      <td>
                        {formatCurrency(
                          item.total,
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="record-card">
          <header className="record-card-header">
            <h2>Invoice Summary</h2>
          </header>

          <div className="record-card-body">
            <div className="record-summary">
              <div className="summary-tile">
                <span>Subtotal</span>
                <strong>
                  {formatCurrency(
                    sale.subtotal,
                  )}
                </strong>
              </div>

              <div className="summary-tile">
                <span>Discount</span>
                <strong>
                  {formatCurrency(
                    sale.discount,
                  )}
                </strong>
              </div>

              <div className="summary-tile sale-detail-grand">
                <span>Grand Total</span>
                <strong>
                  {formatCurrency(
                    sale.grandTotal,
                  )}
                </strong>
              </div>

              <div className="summary-tile">
                <span>
                  Amount Received
                </span>
                <strong>
                  {formatCurrency(
                    sale.amountReceived,
                  )}
                </strong>
              </div>

              <div className="summary-tile">
                <span>Change Due</span>
                <strong>
                  {formatCurrency(
                    sale.changeDue,
                  )}
                </strong>
              </div>
            </div>

            <div className="record-actions sale-detail-actions">
              <button
                type="button"
                className="outline-button"
                onClick={() =>
                  onNavigate(
                    "returnForm",
                    {
                      saleId:
                        sale.id,
                    },
                  )
                }
              >
                <RotateCcw size={17} />
                Create Return
              </button>

              <button
                type="button"
                className="primary-button"
                onClick={printReceipt}
              >
                <Printer size={17} />
                Preview Receipt
              </button>
            </div>
          </div>
        </aside>
      </div>
    
      <ReceiptPreviewModal
        preview={receiptPreview}
        busyAction={previewAction}
        onClose={() =>
          setReceiptPreview(null)
        }
        onPrint={printDetailsPreview}
        onSavePdf={saveDetailsPreviewPdf}
      />
      </section>
  );
}

export default SaleDetails;
