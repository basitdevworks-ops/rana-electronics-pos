import {
  ArrowLeft,
  Printer,
  Send,
} from "lucide-react";

import {
  useEffect,
  useState,
} from "react";

import ReceiptPreviewModal from "../../components/ReceiptPreviewModal/ReceiptPreviewModal";

import "./InstallmentPayment.css";

function money(value) {
  return `PKR ${Number(value || 0).toLocaleString(
    "en-PK",
    {
      maximumFractionDigits: 2,
    },
  )}`;
}

const BANKS = [
  "Al-Falah",
  "Habib Metro",
  "Meezan Bank",
];

function InstallmentPayment({
  onNavigate,
  pageContext,
}) {
  const accountId =
    pageContext?.accountId ?? null;

  const [details, setDetails] =
    useState(null);

  const [amount, setAmount] =
    useState("");

  const [
    paymentMethod,
    setPaymentMethod,
  ] = useState("cash");

  const [
    selectedBank,
    setSelectedBank,
  ] = useState("");

  const [
    referenceNumber,
    setReferenceNumber,
  ] = useState("");

  const [notes, setNotes] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [previewAction, setPreviewAction] =
    useState("");

  const [receiptPreview, setReceiptPreview] =
    useState(null);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  useEffect(() => {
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

        setAmount(
          String(
            Math.min(
              Number(
                result.data.account
                  .installmentAmount || 0,
              ),
              Number(
                result.data.account
                  .outstandingBalance || 0,
              ),
            ),
          ),
        );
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

    load();
  }, [accountId]);

  async function save(
    previewAfter = false,
  ) {
    setSaving(true);
    setMessage("");
    setError("");

    try {
      if (
        paymentMethod === "bank_transfer" &&
        !selectedBank
      ) {
        throw new Error(
          "Select the bank where the payment was received.",
        );
      }

      const result =
        await window.electronAPI.installments.recordPayment({
          accountId,
          amount,
          paymentMethod,
          bankName: selectedBank,
          referenceNumber,
          notes,
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      if (previewAfter) {
        const previewResult =
          await window.electronAPI.installments.getPaymentReceiptPreview(
            result.data.paymentId,
          );

        if (!previewResult.success) {
          throw new Error(
            `Payment was saved, but the receipt preview could not open: ${previewResult.message}`,
          );
        }

        setReceiptPreview({
          ...previewResult.data,
          kind: "payment",
          id: result.data.paymentId,
          title: "Installment Payment Receipt",
        });
      }

      const refreshed =
        await window.electronAPI.installments.get(
          accountId,
        );

      if (!refreshed.success) {
        throw new Error(
          refreshed.message,
        );
      }

      setDetails(
        refreshed.data,
      );

      const nextAmount =
        Math.min(
          Number(
            refreshed.data.account
              .installmentAmount || 0,
          ),
          Number(
            refreshed.data.account
              .outstandingBalance || 0,
          ),
        );

      setAmount(
        nextAmount > 0
          ? String(nextAmount)
          : "",
      );

      setReferenceNumber("");
      setSelectedBank("");
      setNotes("");

      setMessage(
        previewAfter
          ? "Payment recorded. Review the receipt before printing."
          : result.data.message,
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to add payment.",
      );
    } finally {
      setSaving(false);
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
        await window.electronAPI.installments.printPaymentReceipt(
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
          : "Unable to print the payment receipt.",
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
        await window.electronAPI.installments.savePaymentReceiptPdf(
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
          : "Unable to save the payment receipt PDF.",
      );
    } finally {
      setPreviewAction("");
    }
  }

  if (loading) {
    return (
      <section className="installment-payment-loading">
        Loading payment screen...
      </section>
    );
  }

  if (!details) {
    return (
      <section className="record-page">
        <div className="installment-payment-error">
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
  } = details;

  return (
    <section className="record-page installment-payment-page">
      <header className="record-header">
        <div>
          <p className="installment-payment-eyebrow">
            ADD PAYMENT
          </p>

          <h1>
            {account.accountNumber}
          </h1>

          <p>
            Add a payment, then review the receipt before printing.
          </p>
        </div>

        <button
          type="button"
          className="outline-button payment-back"
          onClick={() =>
            onNavigate(
              "installmentCustomerDetails",
              {
                accountId:
                  account.id,
              },
            )
          }
        >
          <ArrowLeft size={17} />
          Back to Account
        </button>
      </header>

      {message && (
        <div className="payment-message success">
          {message}
        </div>
      )}

      {error && (
        <div className="payment-message error">
          {error}
        </div>
      )}

      <div className="record-grid two-column">
        <section className="record-card">
          <header className="record-card-header">
            <h2>Payment Details</h2>
          </header>

          <div className="record-card-body payment-form">
            <label>
              <span>
                Payment Amount *
              </span>

              <input
                type="number"
                min="0.01"
                max={
                  account.outstandingBalance
                }
                value={amount}
                onChange={(event) =>
                  setAmount(
                    event.target.value,
                  )
                }
              />
            </label>

            <label>
              <span>
                Payment Method
              </span>

              <select
                value={paymentMethod}
                onChange={(event) => {
                  const nextMethod =
                    event.target.value;

                  setPaymentMethod(
                    nextMethod,
                  );

                  if (
                    nextMethod !==
                    "bank_transfer"
                  ) {
                    setSelectedBank("");
                  }
                }}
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

            {paymentMethod ===
              "bank_transfer" && (
              <div className="installment-bank-selector">
                <span>
                  Select Bank *
                </span>

                <div className="installment-bank-options">
                  {BANKS.map(
                    (bank) => (
                      <button
                        key={bank}
                        type="button"
                        className={
                          selectedBank ===
                          bank
                            ? "active"
                            : ""
                        }
                        onClick={() =>
                          setSelectedBank(
                            bank,
                          )
                        }
                      >
                        {bank}
                      </button>
                    ),
                  )}
                </div>
              </div>
            )}

            <label>
              <span>
                Transaction Reference
              </span>

              <input
                value={referenceNumber}
                onChange={(event) =>
                  setReferenceNumber(
                    event.target.value,
                  )
                }
              />
            </label>

            <label>
              <span>Notes</span>

              <textarea
                value={notes}
                onChange={(event) =>
                  setNotes(
                    event.target.value,
                  )
                }
              />
            </label>

            <div className="payment-action-buttons">
              <button
                type="button"
                className="payment-record-only"
                disabled={saving}
                onClick={() =>
                  save(false)
                }
              >
                <Send size={17} />

                {saving
                  ? "Recording..."
                  : "Add Payment"}
              </button>

              <button
                type="button"
                className="payment-record-print"
                disabled={saving || Boolean(previewAction)}
                onClick={() =>
                  save(true)
                }
              >
                <Printer size={17} />

                {saving
                  ? "Recording..."
                  : "Add & Preview Receipt"}
              </button>
            </div>
          </div>
        </section>

        <aside className="record-card">
          <header className="record-card-header">
            <h2>Account Summary</h2>
          </header>

          <div className="record-card-body">
            <div className="record-summary">
              <div className="summary-tile">
                <span>Customer</span>

                <strong>
                  {account.customerName}
                </strong>

                <small>
                  {account.customerPhone}
                </small>
              </div>

              <div className="summary-tile">
                <span>
                  Next Due Date
                </span>

                <strong>
                  {account.nextDueDate ||
                    "Completed"}
                </strong>
              </div>

              <div className="summary-tile">
                <span>
                  Regular Installment
                </span>

                <strong>
                  {money(
                    account.installmentAmount,
                  )}
                </strong>
              </div>

              <div className="summary-tile payment-outstanding">
                <span>
                  Remaining Balance
                </span>

                <strong>
                  {money(
                    account.outstandingBalance,
                  )}
                </strong>
              </div>
            </div>
          </div>
        </aside>
      </div>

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

export default InstallmentPayment;