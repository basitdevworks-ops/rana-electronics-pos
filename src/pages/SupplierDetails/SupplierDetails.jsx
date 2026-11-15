import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ArrowLeft,
  MapPin,
  Phone,
  WalletCards,
} from "lucide-react";

import "./SupplierDetails.css";

const paymentMethods = [
  ["cash", "Cash"],
  ["easypaisa", "Easypaisa"],
  ["jazzcash", "JazzCash"],
  ["bank_transfer", "Bank"],
];

function formatCurrency(value) {
  return `PKR ${Number(value || 0).toLocaleString(
    "en-PK",
    {
      maximumFractionDigits: 2,
    },
  )}`;
}

function formatDate(value) {
  if (!value) {
    return "-";
  }

  const date = new Date(
    String(value).endsWith("Z")
      ? value
      : `${value}Z`,
  );

  if (
    Number.isNaN(date.getTime())
  ) {
    return value;
  }

  return new Intl.DateTimeFormat(
    "en-PK",
    {
      dateStyle: "medium",
      timeStyle: "short",
    },
  ).format(date);
}

function SupplierDetails({
  onNavigate,
  pageContext,
}) {
  const supplierId =
    pageContext?.supplierId ?? null;

  const [details, setDetails] =
    useState(null);

  const [amount, setAmount] =
    useState("");

  const [paymentMethod, setPaymentMethod] =
    useState("cash");

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  async function loadSupplier() {
    if (!supplierId) {
      setError(
        "No supplier was selected.",
      );
      setLoading(false);
      return;
    }

    try {
      const result =
        await window.electronAPI.suppliers.get(
          supplierId,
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
          : "Unable to load supplier.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSupplier();
  }, [supplierId]);

  const financials = useMemo(
    () => {
      const supplier =
        details?.supplier;

      const purchases =
        details?.purchases || [];

      const purchaseTotal =
        purchases.reduce(
          (sum, purchase) =>
            sum +
            Number(
              purchase.grandTotal || 0,
            ),
          0,
        );

      const total = Math.max(
        0,
        Number(
          supplier?.openingBalance ||
            0,
        ) + purchaseTotal,
      );

      const remaining = Math.max(
        0,
        Number(
          supplier?.currentBalance ||
            0,
        ),
      );

      return {
        total: Math.max(
          total,
          remaining,
        ),
        paid: Math.max(
          0,
          total - remaining,
        ),
        remaining,
      };
    },
    [details],
  );

  async function addPayment() {
    const numericAmount =
      Number(amount);

    if (
      !Number.isFinite(
        numericAmount,
      ) ||
      numericAmount <= 0
    ) {
      setError(
        "Enter a valid payment amount.",
      );
      return;
    }

    if (
      numericAmount >
      financials.remaining + 0.009
    ) {
      setError(
        `Maximum payable amount is ${formatCurrency(
          financials.remaining,
        )}.`,
      );
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const result =
        await window.electronAPI.suppliers.recordPayment({
          supplierId,
          amount: numericAmount,
          paymentMethod,
          notes:
            "Supplier payment",
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setAmount("");
      setMessage(
        "Supplier payment added successfully.",
      );

      await loadSupplier();
    } catch (paymentError) {
      setError(
        paymentError instanceof Error
          ? paymentError.message
          : "Unable to add payment.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="simple-supplier-detail-state">
        Loading supplier...
      </section>
    );
  }

  if (!details) {
    return (
      <section className="simple-supplier-detail-state">
        <strong>
          {error ||
            "Supplier not found."}
        </strong>

        <button
          type="button"
          onClick={() =>
            onNavigate("suppliers")
          }
        >
          Back to Suppliers
        </button>
      </section>
    );
  }

  const {
    supplier,
    payments = [],
  } = details;

  return (
    <section className="simple-supplier-detail-page">
      <header>
        <div>
          <button
            type="button"
            className="simple-supplier-back"
            onClick={() =>
              onNavigate("suppliers")
            }
          >
            <ArrowLeft size={17} />
            Suppliers
          </button>

          <h1>{supplier.name}</h1>

          <div className="simple-supplier-contact-line">
            <span>
              <Phone size={15} />
              {supplier.phone ||
                "No phone"}
            </span>

            <span>
              <MapPin size={15} />
              {supplier.address ||
                "No address"}
            </span>
          </div>
        </div>
      </header>

      {message && (
        <div className="simple-supplier-detail-alert success">
          {message}
        </div>
      )}

      {error && (
        <div className="simple-supplier-detail-alert error">
          {error}
        </div>
      )}

      <div className="simple-supplier-financials">
        <article>
          <span>Total Amount</span>
          <strong>
            {formatCurrency(
              financials.total,
            )}
          </strong>
        </article>

        <article className="paid">
          <span>Paid</span>
          <strong>
            {formatCurrency(
              financials.paid,
            )}
          </strong>
        </article>

        <article className="remaining">
          <span>Remaining</span>
          <strong>
            {formatCurrency(
              financials.remaining,
            )}
          </strong>
        </article>
      </div>

      <div className="simple-supplier-detail-grid">
        <section className="simple-supplier-payment-card">
          <h2>Add Payment</h2>
          <p>
            Enter the amount paid to this supplier.
          </p>

          <label>
            <span>Payment Amount</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={amount}
              placeholder="Enter amount"
              onChange={(event) =>
                setAmount(
                  event.target.value,
                )
              }
            />
          </label>

          <label>
            <span>Payment Method</span>
            <select
              value={paymentMethod}
              onChange={(event) =>
                setPaymentMethod(
                  event.target.value,
                )
              }
            >
              {paymentMethods.map(
                ([value, label]) => (
                  <option
                    key={value}
                    value={value}
                  >
                    {label}
                  </option>
                ),
              )}
            </select>
          </label>

          <button
            type="button"
            disabled={
              saving ||
              financials.remaining <= 0
            }
            onClick={addPayment}
          >
            <WalletCards size={17} />
            {financials.remaining <= 0
              ? "Nothing Due"
              : saving
                ? "Saving..."
                : "Add Payment"}
          </button>
        </section>

        <section className="simple-supplier-history-card">
          <h2>Payment History</h2>

          {payments.length === 0 ? (
            <div className="simple-supplier-history-empty">
              No payments recorded yet.
            </div>
          ) : (
            <div className="simple-supplier-history-list">
              {payments.map(
                (payment) => (
                  <article
                    key={payment.id}
                  >
                    <div>
                      <strong>
                        {formatCurrency(
                          payment.amount,
                        )}
                      </strong>
                      <span>
                        {formatDate(
                          payment.createdAt,
                        )}
                      </span>
                    </div>

                    <small>
                      {String(
                        payment.paymentMethod ||
                          "cash",
                      )
                        .replace(
                          "_",
                          " ",
                        )
                        .toUpperCase()}
                    </small>
                  </article>
                ),
              )}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

export default SupplierDetails;
