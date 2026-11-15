import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  CalendarDays,
  CircleDollarSign,
  History,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  WalletCards,
  X,
} from "lucide-react";

import "./Suppliers.css";

const emptySupplier = {
  id: null,
  name: "",
  phone: "",
  address: "",
};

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

function formatPaymentDate(value) {
  if (!value) {
    return "-";
  }

  const raw = String(value);
  const normalized =
    raw.endsWith("Z") ||
    raw.includes("+")
      ? raw
      : `${raw}Z`;

  const date = new Date(normalized);

  if (Number.isNaN(date.getTime())) {
    return raw;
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
  ).format(date);
}

function paymentMethodLabel(value) {
  return (
    paymentMethods.find(
      ([method]) => method === value,
    )?.[1] ||
    String(value || "-")
  );
}

function supplierAmounts(supplier) {
  const remaining = Math.max(
    0,
    Number(
      supplier.remainingAmount ??
        supplier.currentBalance ??
        0,
    ),
  );

  const paid = Math.max(
    0,
    Number(supplier.paidAmount || 0),
  );

  const reportedTotal = Math.max(
    0,
    Number(supplier.totalAmount || 0),
  );

  const total = Math.max(
    reportedTotal,
    paid + remaining,
  );

  return {
    total,
    paid: Math.max(
      0,
      total - remaining,
    ),
    remaining,
  };
}

function Suppliers() {
  const [suppliers, setSuppliers] =
    useState([]);

  const [search, setSearch] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  const [supplierModal, setSupplierModal] =
    useState(null);

  const [supplierForm, setSupplierForm] =
    useState(emptySupplier);

  const [amountSupplier, setAmountSupplier] =
    useState(null);

  const [supplierAmount, setSupplierAmount] =
    useState("");

  const [paymentSupplier, setPaymentSupplier] =
    useState(null);

  const [paymentAmount, setPaymentAmount] =
    useState("");

  const [paymentMethod, setPaymentMethod] =
    useState("cash");

  const [historySupplier, setHistorySupplier] =
    useState(null);

  const [historyPayments, setHistoryPayments] =
    useState([]);

  const [historyLoading, setHistoryLoading] =
    useState(false);

  async function loadSuppliers(query = "") {
    setLoading(true);
    setError("");

    try {
      const result =
        await window.electronAPI.suppliers.list({
          search: query,
          status: "all",
        });

      if (!result.success) {
        throw new Error(result.message);
      }

      setSuppliers(
        result.data?.suppliers || [],
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load suppliers.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        loadSuppliers(search.trim());
      },
      180,
    );

    return () =>
      window.clearTimeout(timer);
  }, [search]);

  const totals = useMemo(
    () =>
      suppliers.reduce(
        (result, supplier) => {
          const amounts =
            supplierAmounts(supplier);

          return {
            total:
              result.total +
              amounts.total,
            paid:
              result.paid +
              amounts.paid,
            remaining:
              result.remaining +
              amounts.remaining,
          };
        },
        {
          total: 0,
          paid: 0,
          remaining: 0,
        },
      ),
    [suppliers],
  );

  function openNewSupplier() {
    setSupplierForm(emptySupplier);
    setSupplierModal("new");
    setError("");
    setMessage("");
  }

  function openEditSupplier(supplier) {
    setSupplierForm({
      id: supplier.id,
      name: supplier.name || "",
      phone: supplier.phone || "",
      address: supplier.address || "",
    });

    setSupplierModal("edit");
    setError("");
    setMessage("");
  }

  async function saveSupplier() {
    const name = supplierForm.name.trim();
    const phone = supplierForm.phone.trim();
    const address =
      supplierForm.address.trim();

    if (!name) {
      setError(
        "Enter the supplier name.",
      );
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const payload = {
        name,
        phone,
        address,
      };

      const result =
        supplierModal === "edit"
          ? await window.electronAPI.suppliers.update({
              id: supplierForm.id,
              ...payload,
            })
          : await window.electronAPI.suppliers.create(
              payload,
            );

      if (!result.success) {
        throw new Error(result.message);
      }

      setSupplierModal(null);
      setSupplierForm(emptySupplier);
      setMessage(
        supplierModal === "edit"
          ? "Supplier updated successfully."
          : "Supplier added successfully.",
      );

      await loadSuppliers(search.trim());
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save supplier.",
      );
    } finally {
      setSaving(false);
    }
  }

  function openSupplierAmount(supplier) {
    setAmountSupplier(supplier);
    setSupplierAmount("");
    setError("");
    setMessage("");
  }

  async function addSupplierAmount() {
    if (!amountSupplier) {
      return;
    }

    const amount =
      Number(supplierAmount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      setError(
        "Enter a valid supplier amount.",
      );
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const result =
        await window.electronAPI.suppliers.addAmount({
          supplierId:
            amountSupplier.id,
          amount,
        });

      if (!result.success) {
        throw new Error(result.message);
      }

      setMessage(
        `Amount added for ${amountSupplier.name}.`,
      );

      setAmountSupplier(null);
      setSupplierAmount("");

      await loadSuppliers(search.trim());
    } catch (amountError) {
      setError(
        amountError instanceof Error
          ? amountError.message
          : "Unable to add supplier amount.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function openHistory(supplier) {
    setHistorySupplier(supplier);
    setHistoryPayments([]);
    setHistoryLoading(true);
    setError("");
    setMessage("");

    try {
      const result =
        await window.electronAPI.suppliers.get(
          supplier.id,
        );

      if (!result.success) {
        throw new Error(result.message);
      }

      setHistoryPayments(
        result.data?.payments || [],
      );
    } catch (historyError) {
      setError(
        historyError instanceof Error
          ? historyError.message
          : "Unable to load supplier payment history.",
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  function openPayment(supplier) {
    const amounts =
      supplierAmounts(supplier);

    if (amounts.remaining <= 0) {
      setMessage(
        `${supplier.name} has no remaining balance.`,
      );
      return;
    }

    setPaymentSupplier({
      ...supplier,
      amounts,
    });

    setPaymentAmount("");
    setPaymentMethod("cash");
    setError("");
    setMessage("");
  }

  async function addPayment() {
    if (!paymentSupplier) {
      return;
    }

    const amount =
      Number(paymentAmount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      setError(
        "Enter a valid payment amount.",
      );
      return;
    }

    if (
      amount >
      paymentSupplier.amounts.remaining +
        0.009
    ) {
      setError(
        `Maximum payable amount is ${formatCurrency(
          paymentSupplier.amounts.remaining,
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
          supplierId:
            paymentSupplier.id,
          amount,
          paymentMethod,
          notes:
            "Supplier payment",
        });

      if (!result.success) {
        throw new Error(result.message);
      }

      setMessage(
        `Payment added for ${paymentSupplier.name}.`,
      );

      setPaymentSupplier(null);
      setPaymentAmount("");

      await loadSuppliers(search.trim());
    } catch (paymentError) {
      setError(
        paymentError instanceof Error
          ? paymentError.message
          : "Unable to add supplier payment.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="simple-suppliers-page">
      <header className="simple-suppliers-header">
        <div>
          <p>SUPPLIERS</p>
          <h1>Suppliers</h1>
          <span>
            Supplier name, phone, address and payment balance in one simple screen.
          </span>
        </div>

        <button
          type="button"
          className="supplier-primary-button"
          onClick={openNewSupplier}
        >
          <Plus size={18} />
          Add Supplier
        </button>
      </header>

      {message && (
        <div className="supplier-alert success">
          {message}
        </div>
      )}

      {error && (
        <div className="supplier-alert error">
          {error}
        </div>
      )}

      <div className="supplier-money-summary">
        <article>
          <CircleDollarSign size={22} />
          <div>
            <span>Total Amount</span>
            <strong>
              {formatCurrency(
                totals.total,
              )}
            </strong>
          </div>
        </article>

        <article className="paid">
          <WalletCards size={22} />
          <div>
            <span>Total Paid</span>
            <strong>
              {formatCurrency(
                totals.paid,
              )}
            </strong>
          </div>
        </article>

        <article
          className={
            totals.remaining > 0
              ? "remaining"
              : "clear"
          }
        >
          <CircleDollarSign size={22} />
          <div>
            <span>Total Remaining</span>
            <strong>
              {formatCurrency(
                totals.remaining,
              )}
            </strong>
          </div>
        </article>
      </div>

      <section className="simple-suppliers-card">
        <div className="supplier-list-toolbar">
          <label>
            <Search size={19} />

            <input
              value={search}
              placeholder="Search supplier name, phone or address..."
              onChange={(event) =>
                setSearch(
                  event.target.value,
                )
              }
            />
          </label>

          <strong>
            {suppliers.length} supplier(s)
          </strong>
        </div>

        <div className="simple-supplier-table-wrap">
          <table className="simple-supplier-table">
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Phone</th>
                <th>Address</th>
                <th>Total</th>
                <th>Paid</th>
                <th>Remaining</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7">
                    <div className="supplier-empty">
                      Loading suppliers...
                    </div>
                  </td>
                </tr>
              ) : suppliers.length === 0 ? (
                <tr>
                  <td colSpan="7">
                    <div className="supplier-empty">
                      No suppliers found.
                    </div>
                  </td>
                </tr>
              ) : (
                suppliers.map((supplier) => {
                  const amounts =
                    supplierAmounts(
                      supplier,
                    );

                  return (
                    <tr key={supplier.id}>
                      <td>
                        <div className="supplier-name-cell">
                          <strong>
                            {supplier.name}
                          </strong>

                          <button
                            type="button"
                            title="Edit supplier"
                            onClick={() =>
                              openEditSupplier(
                                supplier,
                              )
                            }
                          >
                            <Pencil size={15} />
                          </button>
                        </div>
                      </td>

                      <td>
                        <div className="supplier-contact">
                          <Phone size={15} />
                          <span>
                            {supplier.phone ||
                              "-"}
                          </span>
                        </div>
                      </td>

                      <td>
                        <div className="supplier-contact address">
                          <MapPin size={15} />
                          <span>
                            {supplier.address ||
                              "-"}
                          </span>
                        </div>
                      </td>

                      <td>
                        <strong>
                          {formatCurrency(
                            amounts.total,
                          )}
                        </strong>
                      </td>

                      <td className="supplier-paid-value">
                        {formatCurrency(
                          amounts.paid,
                        )}
                      </td>

                      <td
                        className={
                          amounts.remaining > 0
                            ? "supplier-due-value"
                            : "supplier-clear-value"
                        }
                      >
                        {formatCurrency(
                          amounts.remaining,
                        )}
                      </td>

                      <td>
                        <div className="supplier-row-actions">
                          <button
                            type="button"
                            className="supplier-amount-button"
                            onClick={() =>
                              openSupplierAmount(
                                supplier,
                              )
                            }
                          >
                            <CircleDollarSign
                              size={16}
                            />
                            Add Amount
                          </button>

                          <button
                            type="button"
                            className="supplier-history-button"
                            onClick={() =>
                              openHistory(
                                supplier,
                              )
                            }
                          >
                            <History
                              size={16}
                            />
                            History
                          </button>

                          <button
                            type="button"
                            className="supplier-pay-button"
                            disabled={
                              amounts.remaining <=
                              0
                            }
                            onClick={() =>
                              openPayment(
                                supplier,
                              )
                            }
                          >
                            <WalletCards
                              size={16}
                            />
                            {amounts.remaining > 0
                              ? "Add Payment"
                              : "Paid"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {supplierModal && (
        <div className="supplier-modal-backdrop">
          <section
            className="supplier-modal"
            role="dialog"
            aria-modal="true"
          >
            <header>
              <div>
                <h2>
                  {supplierModal === "edit"
                    ? "Edit Supplier"
                    : "Add Supplier"}
                </h2>
                <p>
                  Only the details needed at the shop.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setSupplierModal(
                    null,
                  )
                }
              >
                <X size={20} />
              </button>
            </header>

            <div className="supplier-modal-body">
              <label>
                <span>Supplier Name *</span>
                <input
                  autoFocus
                  value={
                    supplierForm.name
                  }
                  placeholder="Supplier name"
                  onChange={(event) =>
                    setSupplierForm(
                      (current) => ({
                        ...current,
                        name:
                          event.target
                            .value,
                      }),
                    )
                  }
                />
              </label>

              <label>
                <span>Phone Number</span>
                <input
                  value={
                    supplierForm.phone
                  }
                  placeholder="Phone number"
                  onChange={(event) =>
                    setSupplierForm(
                      (current) => ({
                        ...current,
                        phone:
                          event.target
                            .value,
                      }),
                    )
                  }
                />
              </label>

              <label>
                <span>Address</span>
                <textarea
                  rows="3"
                  value={
                    supplierForm.address
                  }
                  placeholder="Supplier address"
                  onChange={(event) =>
                    setSupplierForm(
                      (current) => ({
                        ...current,
                        address:
                          event.target
                            .value,
                      }),
                    )
                  }
                />
              </label>
            </div>

            <footer>
              <button
                type="button"
                className="supplier-secondary-button"
                onClick={() =>
                  setSupplierModal(
                    null,
                  )
                }
              >
                Cancel
              </button>

              <button
                type="button"
                className="supplier-primary-button"
                disabled={saving}
                onClick={saveSupplier}
              >
                {saving
                  ? "Saving..."
                  : supplierModal ===
                      "edit"
                    ? "Save Changes"
                    : "Add Supplier"}
              </button>
            </footer>
          </section>
        </div>
      )}

      {amountSupplier && (
        <div className="supplier-modal-backdrop">
          <section
            className="supplier-modal supplier-payment-modal"
            role="dialog"
            aria-modal="true"
          >
            <header>
              <div>
                <h2>Add Amount</h2>
                <p>{amountSupplier.name}</p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setAmountSupplier(
                    null,
                  )
                }
              >
                <X size={20} />
              </button>
            </header>

            <div className="supplier-modal-body">
              <label>
                <span>Amount *</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  autoFocus
                  value={supplierAmount}
                  placeholder="Enter supplier amount"
                  onChange={(event) =>
                    setSupplierAmount(
                      event.target.value,
                    )
                  }
                />
              </label>

              <p className="supplier-balance-help">
                This increases Total and Remaining for this supplier only.
              </p>
            </div>

            <footer>
              <button
                type="button"
                className="supplier-secondary-button"
                onClick={() =>
                  setAmountSupplier(
                    null,
                  )
                }
              >
                Cancel
              </button>

              <button
                type="button"
                className="supplier-primary-button"
                disabled={saving}
                onClick={addSupplierAmount}
              >
                <CircleDollarSign size={17} />
                {saving
                  ? "Saving..."
                  : "Add Amount"}
              </button>
            </footer>
          </section>
        </div>
      )}

      {historySupplier && (
        <div className="supplier-modal-backdrop">
          <section
            className="supplier-modal supplier-history-modal"
            role="dialog"
            aria-modal="true"
          >
            <header>
              <div>
                <h2>Payment History</h2>
                <p>
                  {historySupplier.name}
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setHistorySupplier(
                    null,
                  )
                }
              >
                <X size={20} />
              </button>
            </header>

            <div className="supplier-history-body">
              {historyLoading ? (
                <div className="supplier-history-empty">
                  Loading payment history...
                </div>
              ) : historyPayments.length === 0 ? (
                <div className="supplier-history-empty">
                  No payment has been recorded for this supplier yet.
                </div>
              ) : (
                <div className="supplier-history-table-wrap">
                  <table className="supplier-history-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Amount Paid</th>
                        <th>Method</th>
                      </tr>
                    </thead>

                    <tbody>
                      {historyPayments.map(
                        (payment) => (
                          <tr key={payment.id}>
                            <td>
                              <div className="supplier-history-date">
                                <CalendarDays size={15} />
                                <span>
                                  {formatPaymentDate(
                                    payment.createdAt,
                                  )}
                                </span>
                              </div>
                            </td>

                            <td>
                              <strong>
                                {formatCurrency(
                                  payment.amount,
                                )}
                              </strong>
                            </td>

                            <td>
                              {paymentMethodLabel(
                                payment.paymentMethod,
                              )}
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <footer>
              <button
                type="button"
                className="supplier-secondary-button"
                onClick={() =>
                  setHistorySupplier(
                    null,
                  )
                }
              >
                Close
              </button>
            </footer>
          </section>
        </div>
      )}

      {paymentSupplier && (
        <div className="supplier-modal-backdrop">
          <section
            className="supplier-modal supplier-payment-modal"
            role="dialog"
            aria-modal="true"
          >
            <header>
              <div>
                <h2>Add Payment</h2>
                <p>
                  {paymentSupplier.name}
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setPaymentSupplier(
                    null,
                  )
                }
              >
                <X size={20} />
              </button>
            </header>

            <div className="supplier-payment-balance">
              <span>Remaining</span>
              <strong>
                {formatCurrency(
                  paymentSupplier
                    .amounts
                    .remaining,
                )}
              </strong>
            </div>

            <div className="supplier-modal-body">
              <label>
                <span>Payment Amount *</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  autoFocus
                  value={paymentAmount}
                  placeholder="Enter amount"
                  onChange={(event) =>
                    setPaymentAmount(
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
            </div>

            <footer>
              <button
                type="button"
                className="supplier-secondary-button"
                onClick={() =>
                  setPaymentSupplier(
                    null,
                  )
                }
              >
                Cancel
              </button>

              <button
                type="button"
                className="supplier-primary-button"
                disabled={saving}
                onClick={addPayment}
              >
                <WalletCards size={17} />
                {saving
                  ? "Saving..."
                  : "Add Payment"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}

export default Suppliers;
