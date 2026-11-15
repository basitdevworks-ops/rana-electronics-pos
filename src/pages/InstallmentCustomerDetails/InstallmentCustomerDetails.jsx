import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Pencil,
  Printer,
  ReceiptText,
  WalletCards,
} from "lucide-react";

import {
  useEffect,
  useState,
} from "react";

import ReceiptPreviewModal from "../../components/ReceiptPreviewModal/ReceiptPreviewModal";

import "./InstallmentCustomerDetails.css";

function money(value) {
  return `PKR ${Number(value || 0).toLocaleString(
    "en-PK",
    {
      maximumFractionDigits: 2,
    },
  )}`;
}

function date(value) {
  if (!value) {
    return "-";
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Intl.DateTimeFormat(
      "en-PK",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      },
    ).format(
      new Date(
        `${value}T12:00:00`,
      ),
    );
  }

  return new Intl.DateTimeFormat(
    "en-PK",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    },
  ).format(
    new Date(`${value}Z`),
  );
}

function paymentMethodLabel(value) {
  const labels = {
    cash: "Cash",
    easypaisa: "Easypaisa",
    jazzcash: "JazzCash",
    bank_transfer: "Bank Transfer",
  };

  return labels[value] ||
    String(value || "Cash")
      .replaceAll("_", " ");
}

function InstallmentCustomerDetails({
  onNavigate,
  pageContext,
}) {
  const accountId =
    pageContext?.accountId ?? null;

  const [details, setDetails] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [previewAction, setPreviewAction] =
    useState("");

  const [receiptPreview, setReceiptPreview] =
    useState(null);

  const [message, setMessage] =
    useState(
      pageContext?.successMessage ||
      "",
    );

  const [error, setError] =
    useState("");

  const [editingPayment, setEditingPayment] =
    useState(null);

  const [paymentEditForm, setPaymentEditForm] =
    useState({
      amount: "",
      paymentMethod: "cash",
      referenceNumber: "",
      notes: "",
      adminPassword: "",
    });

  const [paymentEditSaving, setPaymentEditSaving] =
    useState(false);

  async function load() {
    if (!accountId) {
      setError(
        "No installment account was selected.",
      );

      setLoading(false);
      return;
    }

    try {
      const result =
        await window.electronAPI.installments.get(
          accountId,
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
          : "Unable to load installment account.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [accountId]);


  function openPaymentEdit(payment) {
    setEditingPayment(payment);

    setPaymentEditForm({
      amount:
        String(payment.amount ?? ""),
      paymentMethod:
        payment.paymentMethod || "cash",
      referenceNumber:
        payment.referenceNumber || "",
      notes:
        payment.notes || "",
      adminPassword: "",
    });

    setMessage("");
    setError("");
  }

  function closePaymentEdit() {
    if (paymentEditSaving) {
      return;
    }

    setEditingPayment(null);

    setPaymentEditForm({
      amount: "",
      paymentMethod: "cash",
      referenceNumber: "",
      notes: "",
      adminPassword: "",
    });
  }

  async function savePaymentCorrection() {
    if (!editingPayment) {
      return;
    }

    setPaymentEditSaving(true);
    setMessage("");
    setError("");

    try {
      const result =
        await window.electronAPI.installments.updatePayment({
          paymentId:
            editingPayment.id,
          amount:
            paymentEditForm.amount,
          paymentMethod:
            paymentEditForm.paymentMethod,
          referenceNumber:
            paymentEditForm.referenceNumber,
          notes:
            paymentEditForm.notes,
          adminPassword:
            paymentEditForm.adminPassword,
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setDetails(
        result.data.details,
      );

      setMessage(
        result.data.message ||
          "Payment corrected successfully.",
      );

      setEditingPayment(null);
      setPaymentEditForm({
        amount: "",
        paymentMethod: "cash",
        referenceNumber: "",
        notes: "",
        adminPassword: "",
      });
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to correct the installment payment.",
      );
    } finally {
      setPaymentEditSaving(false);
    }
  }

  async function openAccountPreview() {
    setPreviewAction("loading");
    setMessage("");
    setError("");

    try {
      const result =
        await window.electronAPI.installments.getAccountReceiptPreview(
          accountId,
        );

      if (!result.success) {
        throw new Error(result.message);
      }

      setReceiptPreview({
        ...result.data,
        kind: "account",
        id: accountId,
        title: "Installment Agreement",
      });
    } catch (previewError) {
      setError(
        previewError instanceof Error
          ? previewError.message
          : "Unable to preview the installment agreement.",
      );
    } finally {
      setPreviewAction("");
    }
  }

  async function openPaymentPreview(paymentId) {
    setPreviewAction("loading");
    setMessage("");
    setError("");

    try {
      const result =
        await window.electronAPI.installments.getPaymentReceiptPreview(
          paymentId,
        );

      if (!result.success) {
        throw new Error(result.message);
      }

      setReceiptPreview({
        ...result.data,
        kind: "payment",
        id: paymentId,
        title: "Installment Payment Receipt",
      });
    } catch (previewError) {
      setError(
        previewError instanceof Error
          ? previewError.message
          : "Unable to preview the payment receipt.",
      );
    } finally {
      setPreviewAction("");
    }
  }

  async function printPreview() {
    if (!receiptPreview) {
      return;
    }

    setPreviewAction("print");
    setError("");

    try {
      const result =
        receiptPreview.kind === "account"
          ? await window.electronAPI.installments.printAccountReceipt(
              receiptPreview.id,
            )
          : await window.electronAPI.installments.printPaymentReceipt(
              receiptPreview.id,
            );

      if (!result.success) {
        throw new Error(result.message);
      }

      setMessage(result.data.message);
    } catch (printError) {
      setError(
        printError instanceof Error
          ? printError.message
          : "Unable to print the document.",
      );
    } finally {
      setPreviewAction("");
    }
  }

  async function savePreviewPdf() {
    if (!receiptPreview) {
      return;
    }

    setPreviewAction("pdf");
    setError("");

    try {
      const result =
        receiptPreview.kind === "account"
          ? await window.electronAPI.installments.saveAccountReceiptPdf(
              receiptPreview.id,
            )
          : await window.electronAPI.installments.savePaymentReceiptPdf(
              receiptPreview.id,
            );

      if (!result.success) {
        throw new Error(result.message);
      }

      if (!result.data.canceled) {
        setMessage(result.data.message);
      }
    } catch (pdfError) {
      setError(
        pdfError instanceof Error
          ? pdfError.message
          : "Unable to save the PDF.",
      );
    } finally {
      setPreviewAction("");
    }
  }

  if (loading) {
    return (
      <section className="installment-details-loading">
        Loading installment account...
      </section>
    );
  }

  if (!details) {
    return (
      <section className="record-page">
        <div className="installment-details-error">
          {error ||
            "Account not found."}
        </div>

        <button
          type="button"
          className="outline-button"
          onClick={() =>
            onNavigate("installments")
          }
        >
          <ArrowLeft size={17} />
          Back
        </button>
      </section>
    );
  }

  const {
    account,
    items,
    schedule,
    payments,
  } = details;

  const installmentPaid =
    payments
      .filter(
        (payment) =>
          !payment.isDownPayment,
      )
      .reduce(
        (sum, payment) =>
          sum +
          Number(
            payment.amount || 0,
          ),
        0,
      );

  return (
    <section className="record-page installment-details-page">
      <header className="record-header">
        <div>
          <p className="installment-details-eyebrow">
            INSTALLMENT ACCOUNT
          </p>

          <h1>
            {account.accountNumber}
          </h1>

          <p>
            Customer details, due schedule
            and payment history.
          </p>
        </div>

        <div className="installment-detail-actions">
          <button
            type="button"
            className="outline-button"
            onClick={() =>
              onNavigate(
                "installments",
              )
            }
          >
            <ArrowLeft size={17} />
            Back
          </button>

          <button
            type="button"
            className="outline-button installment-print-button"
            disabled={Boolean(previewAction)}
            onClick={openAccountPreview}
          >
            <Printer size={17} />

            {previewAction === "loading"
              ? "Opening Preview..."
              : "Preview Agreement"}
          </button>

          {account.status !==
            "completed" && (
            <button
              type="button"
              className="primary-button"
              onClick={() =>
                onNavigate(
                  "installmentPayment",
                  {
                    accountId:
                      account.id,
                  },
                )
              }
            >
              <WalletCards size={17} />
              Add Payment
            </button>
          )}
        </div>
      </header>

      {message && (
        <div className="installment-details-message">
          {message}
        </div>
      )}

      {error && (
        <div className="installment-details-error">
          {error}
        </div>
      )}

      <div className="record-summary four-column installment-summary-row">
        <article className="summary-tile">
          <ReceiptText size={20} />
          <span>Total Price</span>
          <strong>
            {money(
              account.totalPrice,
            )}
          </strong>
        </article>

        <article className="summary-tile">
          <CheckCircle2 size={20} />
          <span>Total Paid</span>
          <strong>
            {money(
              Number(
                account.downPayment || 0,
              ) +
              installmentPaid,
            )}
          </strong>
        </article>

        <article className="summary-tile installment-remaining">
          <WalletCards size={20} />
          <span>Remaining Balance</span>
          <strong>
            {money(
              account.outstandingBalance,
            )}
          </strong>
        </article>

        <article className="summary-tile">
          <CalendarDays size={20} />
          <span>Next Due Date</span>
          <strong>
            {account.nextDueDate
              ? date(
                  account.nextDueDate,
                )
              : "Completed"}
          </strong>
        </article>
      </div>

      <div className="record-grid two-column">
        <div className="record-grid">
          <section className="record-card">
            <header className="record-card-header">
              <h2>
                Customer Information
              </h2>
            </header>

            <div className="record-card-body">
              <div className="detail-grid">
                <div className="detail-item">
                  <span>Name</span>
                  <strong>
                    {account.customerName}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>Phone</span>
                  <strong>
                    {account.customerPhone}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>CNIC</span>
                  <strong>
                    {account.customerCnic}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>Status</span>

                  <strong
                    className={`installment-detail-status ${account.status}`}
                  >
                    {account.status}
                  </strong>
                </div>

                <div className="detail-item detail-wide">
                  <span>Address</span>
                  <strong>
                    {account.customerAddress}
                  </strong>
                </div>

                <div className="detail-item detail-wide">
                  <span>Guarantor</span>
                  <strong>
                    {account.guarantorName ||
                      "-"}
                  </strong>
                </div>
              </div>
            </div>
          </section>

          <section className="record-card">
            <header className="record-card-header">
              <h2>Products</h2>
            </header>

            <div className="record-table-shell">
              <table className="record-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Code</th>
                    <th>
                      Serial / IMEI
                    </th>
                    <th>Qty</th>
                    <th>Price</th>
                    <th>Total</th>
                  </tr>
                </thead>

                <tbody>
                  {items.map(
                    (item) => (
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
                          {money(
                            item.unitPrice,
                          )}
                        </td>

                        <td>
                          {money(
                            item.total,
                          )}
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="record-card">
            <header className="record-card-header">
              <h2>
                Installment Schedule
              </h2>
            </header>

            <div className="record-table-shell">
              <table className="record-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Due Date</th>
                    <th>Amount</th>
                    <th>Paid</th>
                    <th>Remaining</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {schedule.map(
                    (entry) => (
                      <tr
                        key={entry.id}
                        className={
                          entry.status ===
                          "overdue"
                            ? "schedule-overdue"
                            : ""
                        }
                      >
                        <td>
                          {entry.installmentNumber}
                        </td>

                        <td>
                          {date(
                            entry.dueDate,
                          )}
                        </td>

                        <td>
                          {money(
                            entry.amount,
                          )}
                        </td>

                        <td>
                          {money(
                            entry.paidAmount,
                          )}
                        </td>

                        <td>
                          {money(
                            Number(
                              entry.amount,
                            ) -
                            Number(
                              entry.paidAmount,
                            ),
                          )}
                        </td>

                        <td>
                          <span
                            className={`schedule-status ${entry.status}`}
                          >
                            {entry.status}
                          </span>
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="record-card">
          <header className="record-card-header">
            <h2>Payment History</h2>
          </header>

          <div className="record-card-body payment-history">
            {payments.length === 0 ? (
              <div className="record-empty-state">
                No payments recorded.
              </div>
            ) : (
              payments.map(
                (payment) => (
                  <article key={payment.id}>
                    <div>
                      <strong>
                        {money(
                          payment.amount,
                        )}
                      </strong>

                      <span>
                        {payment.isDownPayment
                          ? "Down Payment"
                          : "Installment Payment"}
                      </span>
                    </div>

                    <div>
                      <strong>
                        {date(
                          payment.createdAt,
                        )}
                      </strong>

                      <span>
                        {paymentMethodLabel(
                          payment.paymentMethod,
                        )}
                        {" | "}
                        {payment.receivedBy ||
                          "Administrator"}
                      </span>

                      {payment.referenceNumber && (
                        <small>
                          Reference:
                          {" "}
                          {payment.referenceNumber}
                        </small>
                      )}

                      <div className="payment-history-actions">
                        <button
                          type="button"
                          className="payment-edit-button"
                          onClick={() =>
                            openPaymentEdit(
                              payment,
                            )
                          }
                        >
                          <Pencil size={14} />
                          Edit
                        </button>

                        <button
                          type="button"
                          disabled={Boolean(previewAction)}
                          onClick={() =>
                            openPaymentPreview(
                              payment.id,
                            )
                          }
                        >
                          <Printer size={14} />
                          Preview
                        </button>
                      </div>
                    </div>
                  </article>
                ),
              )
            )}
          </div>
        </aside>
      </div>


      {editingPayment && (
        <div
          className="installment-edit-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              closePaymentEdit();
            }
          }}
        >
          <section
            className="installment-edit-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Correct installment payment"
          >
            <header>
              <div>
                <p>ADMIN CORRECTION</p>
                <h2>
                  Edit Installment Payment
                </h2>
                <span>
                  {editingPayment.isDownPayment
                    ? "Down Payment"
                    : "Installment Payment"}
                  {" • "}
                  {date(
                    editingPayment.createdAt,
                  )}
                </span>
              </div>
            </header>

            <div className="installment-edit-warning">
              Saving a correction recalculates the installment balance,
              schedule progress and dashboard totals. The original payment
              record ID and date are preserved.
            </div>

            <div className="installment-edit-grid">
              <label>
                <span>Payment Amount *</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={
                    paymentEditForm.amount
                  }
                  onChange={(event) =>
                    setPaymentEditForm(
                      (current) => ({
                        ...current,
                        amount:
                          event.target.value,
                      }),
                    )
                  }
                />
              </label>

              <label>
                <span>Payment Method</span>
                <select
                  value={
                    paymentEditForm.paymentMethod
                  }
                  onChange={(event) =>
                    setPaymentEditForm(
                      (current) => ({
                        ...current,
                        paymentMethod:
                          event.target.value,
                      }),
                    )
                  }
                >
                  <option value="cash">
                    Cash
                  </option>
                  <option value="easypaisa">
                    Easypaisa
                  </option>
                  <option value="jazzcash">
                    JazzCash
                  </option>
                  <option value="bank_transfer">
                    Bank Transfer
                  </option>
                </select>
              </label>

              <label className="installment-edit-wide">
                <span>
                  Transaction Reference
                </span>
                <input
                  value={
                    paymentEditForm.referenceNumber
                  }
                  onChange={(event) =>
                    setPaymentEditForm(
                      (current) => ({
                        ...current,
                        referenceNumber:
                          event.target.value,
                      }),
                    )
                  }
                />
              </label>

              <label className="installment-edit-wide">
                <span>Notes</span>
                <textarea
                  value={
                    paymentEditForm.notes
                  }
                  onChange={(event) =>
                    setPaymentEditForm(
                      (current) => ({
                        ...current,
                        notes:
                          event.target.value,
                      }),
                    )
                  }
                />
              </label>

              <label className="installment-edit-wide admin-password-field">
                <span>
                  Admin Password *
                </span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={
                    paymentEditForm.adminPassword
                  }
                  onChange={(event) =>
                    setPaymentEditForm(
                      (current) => ({
                        ...current,
                        adminPassword:
                          event.target.value,
                      }),
                    )
                  }
                  placeholder="Required to save correction"
                />
              </label>
            </div>

            <footer>
              <button
                type="button"
                className="outline-button"
                disabled={
                  paymentEditSaving
                }
                onClick={
                  closePaymentEdit
                }
              >
                Cancel
              </button>

              <button
                type="button"
                className="primary-button"
                disabled={
                  paymentEditSaving
                }
                onClick={
                  savePaymentCorrection
                }
              >
                {paymentEditSaving
                  ? "Saving..."
                  : "Save Correction"}
              </button>
            </footer>
          </section>
        </div>
      )}

      <ReceiptPreviewModal
        preview={receiptPreview}
        busyAction={previewAction}
        onClose={() => setReceiptPreview(null)}
        onPrint={printPreview}
        onSavePdf={savePreviewPdf}
      />
    </section>
  );
}

export default InstallmentCustomerDetails;