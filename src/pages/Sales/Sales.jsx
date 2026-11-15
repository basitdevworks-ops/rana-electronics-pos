import {
  CalendarDays,
  Eye,
  Pencil,
  Printer,
  RefreshCcw,
  Search,
} from "lucide-react";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import ReceiptPreviewModal from "../../components/ReceiptPreviewModal/ReceiptPreviewModal";

import "./Sales.css";

function formatCurrency(value) {
  return `PKR ${Number(value || 0).toLocaleString(
    "en-PK",
    {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    },
  )}`;
}

function parseDate(value) {
  if (!value) {
    return null;
  }

  const text = String(value);

  const parsed = new Date(
    text.includes("T")
      ? text
      : `${text.replace(" ", "T")}Z`,
  );

  return Number.isNaN(parsed.getTime())
    ? null
    : parsed;
}

function formatDate(value) {
  const parsed = parseDate(value);

  if (!parsed) {
    return "-";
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
  ).format(parsed);
}

function getStartOfWeek(date) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);

  const day = start.getDay();
  const difference =
    day === 0 ? -6 : 1 - day;

  start.setDate(
    start.getDate() + difference,
  );

  return start;
}

function isInPeriod(value, period) {
  if (period === "all") {
    return true;
  }

  const recordDate = parseDate(value);

  if (!recordDate) {
    return false;
  }

  const now = new Date();

  if (period === "today") {
    return (
      recordDate.getFullYear() ===
        now.getFullYear() &&
      recordDate.getMonth() ===
        now.getMonth() &&
      recordDate.getDate() ===
        now.getDate()
    );
  }

  if (period === "week") {
    const start =
      getStartOfWeek(now);

    const end = new Date(start);
    end.setDate(end.getDate() + 7);

    return (
      recordDate >= start &&
      recordDate < end
    );
  }

  return (
    recordDate.getFullYear() ===
      now.getFullYear() &&
    recordDate.getMonth() ===
      now.getMonth()
  );
}

function formatPaymentMethod(record) {
  const value =
    String(
      record.paymentMethod ||
      "cash",
    ).toLowerCase();

  if (value === "bank_transfer") {
    const selectedBank =
      String(
        record.paymentReference ||
        "",
      )
        .split("|")[0]
        .trim();

    return selectedBank ||
      "Bank Transfer";
  }

  const labels = {
    cash: "Cash",
    easypaisa: "Easypaisa",
    jazzcash: "JazzCash",
    mixed: "Mixed",
  };

  return labels[value] || value;
}

const PERIODS = [
  {
    id: "today",
    label: "Today",
  },
  {
    id: "week",
    label: "This Week",
  },
  {
    id: "month",
    label: "This Month",
  },
  {
    id: "all",
    label: "All Sales",
  },
];

function Sales({ onNavigate }) {
  const [receiptPreview, setReceiptPreview] =
    useState(null);

  const [previewAction, setPreviewAction] =
    useState("");

  const [sales, setSales] =
    useState([]);

  const [returnEvents, setReturnEvents] =
    useState([]);

  const [installmentReceipts, setInstallmentReceipts] =
    useState([]);

  const [search, setSearch] =
    useState("");

  const [period, setPeriod] =
    useState("today");

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [message, setMessage] =
    useState("");

  const [saleEdit, setSaleEdit] =
    useState(null);

  const [saleEditForm, setSaleEditForm] =
    useState(null);

  const [saleEditSaving, setSaleEditSaving] =
    useState(false);

  const loadSales = useCallback(
    async () => {
      setLoading(true);
      setError("");

      try {
        const result =
          await window.electronAPI.sales.list({
            search,
          });

        if (!result.success) {
          throw new Error(
            result.message,
          );
        }

        setSales(
          result.data.sales || [],
        );

        setReturnEvents(
          result.data.returnEvents || [],
        );

        setInstallmentReceipts(
          result.data.installmentReceipts || [],
        );
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load sales.",
        );
      } finally {
        setLoading(false);
      }
    },
    [search],
  );

  useEffect(() => {
    const timeout = setTimeout(
      loadSales,
      250,
    );

    return () =>
      clearTimeout(timeout);
  }, [loadSales]);

  const periodSales = useMemo(
    () =>
      sales.filter((sale) =>
        isInPeriod(
          sale.createdAt,
          period,
        ),
      ),
    [sales, period],
  );

  const visibleSales = useMemo(
    () =>
      periodSales.filter(
        (sale) =>
          ![
            "cancelled",
            "returned",
            "partially_returned",
          ].includes(sale.status),
      ),
    [periodSales],
  );

  const displaySales = useMemo(
    () =>
      periodSales.filter(
        (sale) =>
          sale.status !== "cancelled",
      ),
    [periodSales],
  );

  const periodReturns = useMemo(
    () =>
      returnEvents.filter(
        (record) =>
          isInPeriod(
            record.createdAt,
            period,
          ),
      ),
    [returnEvents, period],
  );

  const periodInstallmentReceipts = useMemo(
    () =>
      installmentReceipts.filter(
        (receipt) =>
          isInPeriod(
            receipt.createdAt,
            period,
          ),
      ),
    [installmentReceipts, period],
  );

  const directSummary = useMemo(
    () => {
      const grossSales =
        periodSales
          .filter(
            (sale) =>
              sale.status !==
              "cancelled",
          )
          .reduce(
            (sum, sale) =>
              sum +
              Number(
                sale.grandTotal || 0,
              ),
            0,
          );

      const returnedValue =
        periodReturns.reduce(
          (sum, record) =>
            sum +
            Number(
              record.returnTotal || 0,
            ),
          0,
        );

      const grossProfit =
        periodSales
          .filter(
            (sale) =>
              sale.status !==
              "cancelled",
          )
          .reduce(
            (sum, sale) =>
              sum +
              Number(
                sale.profit || 0,
              ),
            0,
          );

      const returnedProfit =
        periodReturns.reduce(
          (sum, record) =>
            sum +
            Number(
              record.returnedProfit ||
                0,
            ),
          0,
        );

      return {
        netSales:
          grossSales -
          returnedValue,

        netProfit:
          grossProfit -
          returnedProfit,

        bills:
          visibleSales.length,
      };
    },
    [
      periodSales,
      periodReturns,
      visibleSales,
    ],
  );

  const installmentSummary = useMemo(
    () => ({
      amountReceived:
        periodInstallmentReceipts.reduce(
          (sum, receipt) =>
            sum +
            Number(
              receipt.amount || 0,
            ),
          0,
        ),

      receipts:
        periodInstallmentReceipts.length,
    }),
    [periodInstallmentReceipts],
  );

  async function printSale(saleId) {
    setError("");

    try {
      const saleResult =
        await window.electronAPI.sales.get(
          saleId,
        );

      if (!saleResult.success) {
        throw new Error(
          saleResult.message,
        );
      }

      const previewResult =
        await window.electronAPI.sales.getReceiptPreview(
          saleResult.data,
        );

      if (!previewResult.success) {
        throw new Error(
          previewResult.message,
        );
      }

      setReceiptPreview({
        kind: "sale",
        id: saleId,
        receipt: saleResult.data,
        title: "Sale Receipt",
        referenceNumber:
          previewResult.data.invoiceNumber,
        html:
          previewResult.data.html,
      });
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to preview the sale receipt.",
      );
    }
  }

  async function printInstallmentReceipt(
    paymentId,
  ) {
    setError("");

    try {
      const result =
        await window.electronAPI.installments.getPaymentReceiptPreview(
          paymentId,
        );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setReceiptPreview({
        ...result.data,
        kind: "installment",
        id: paymentId,
        title:
          "Installment Payment Receipt",
      });
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to preview the installment receipt.",
      );
    }
  }

  async function printSalesPreview() {
    if (!receiptPreview) {
      return;
    }

    setPreviewAction("print");
    setError("");

    try {
      const result =
        receiptPreview.kind ===
        "installment"
          ? await window.electronAPI.installments.printPaymentReceipt(
              receiptPreview.id,
            )
          : await window.electronAPI.sales.printReceipt(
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

  async function saveSalesPreviewPdf() {
    if (!receiptPreview) {
      return;
    }

    setPreviewAction("pdf");
    setError("");

    try {
      const result =
        receiptPreview.kind ===
        "installment"
          ? await window.electronAPI.installments.savePaymentReceiptPdf(
              receiptPreview.id,
            )
          : await window.electronAPI.sales.saveReceiptPdf(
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


  async function openSaleCorrection(
    saleId,
  ) {
    setError("");
    setMessage("");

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

      const details =
        result.data;

      setSaleEdit(details);

      setSaleEditForm({
        customerName:
          details.sale.customerName || "",
        customerPhone:
          details.sale.customerPhone || "",
        discount:
          String(
            details.sale.discount ?? 0,
          ),
        amountReceived:
          String(
            details.sale.amountReceived ??
              details.sale.grandTotal ??
              0,
          ),
        paymentMethod:
          details.sale.paymentMethod ||
          "cash",
        paymentReference:
          details.sale.paymentReference ||
          "",
        notes:
          details.sale.notes || "",
        adminPassword: "",
        items:
          details.rawItems.map(
            (item) => ({
              id:
                item.id,
              productName:
                item.productName,
              productCode:
                item.productCode,
              serialNumber:
                item.serialNumber,
              returnedQuantity:
                item.returnedQuantity,
              quantity:
                String(
                  item.quantity ?? 1,
                ),
              unitPrice:
                String(
                  item.unitPrice ?? 0,
                ),
            }),
          ),
      });
    } catch (editError) {
      setError(
        editError instanceof Error
          ? editError.message
          : "Unable to open bill correction.",
      );
    }
  }

  function closeSaleCorrection() {
    if (saleEditSaving) {
      return;
    }

    setSaleEdit(null);
    setSaleEditForm(null);
  }

  function updateSaleEditItem(
    itemId,
    key,
    value,
  ) {
    setSaleEditForm(
      (current) => ({
        ...current,
        items:
          current.items.map(
            (item) =>
              Number(item.id) ===
              Number(itemId)
                ? {
                    ...item,
                    [key]: value,
                  }
                : item,
          ),
      }),
    );
  }

  async function saveSaleCorrection() {
    if (
      !saleEdit ||
      !saleEditForm
    ) {
      return;
    }

    setSaleEditSaving(true);
    setError("");
    setMessage("");

    try {
      const result =
        await window.electronAPI.sales.update({
          saleId:
            saleEdit.sale.id,
          customerName:
            saleEditForm.customerName,
          customerPhone:
            saleEditForm.customerPhone,
          discount:
            saleEditForm.discount,
          amountReceived:
            saleEditForm.amountReceived,
          paymentMethod:
            saleEditForm.paymentMethod,
          paymentReference:
            saleEditForm.paymentReference,
          notes:
            saleEditForm.notes,
          adminPassword:
            saleEditForm.adminPassword,
          items:
            saleEditForm.items.map(
              (item) => ({
                id:
                  item.id,
                quantity:
                  item.quantity,
                unitPrice:
                  item.unitPrice,
              }),
            ),
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setMessage(
        result.data.message ||
          "Bill corrected successfully.",
      );

      setSaleEdit(null);
      setSaleEditForm(null);

      await loadSales();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save bill correction.",
      );
    } finally {
      setSaleEditSaving(false);
    }
  }

  const periodLabel =
    PERIODS.find(
      (item) => item.id === period,
    )?.label || "Selected Period";

  return (
    <section className="sales-page">
      <header className="sales-header">
        <div>
          <p className="sales-eyebrow">
            SALES MANAGEMENT
          </p>

          <h1>Sales</h1>

          <span>
            Direct sales and installment payment receipts are kept separate.
          </span>
        </div>

        <button
          type="button"
          className="sales-refresh-button"
          onClick={loadSales}
        >
          <RefreshCcw size={17} />
          Refresh
        </button>
      </header>

      {message && (
        <div className="sales-message">
          {message}
        </div>
      )}

      {error && (
        <div className="sales-error">
          {error}
        </div>
      )}

      <div className="sales-period-tabs">
        {PERIODS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={
              period === item.id
                ? "active"
                : ""
            }
            onClick={() =>
              setPeriod(item.id)
            }
          >
            <CalendarDays size={15} />
            {item.label}
          </button>
        ))}
      </div>

      <div className="sales-summary-grid">
        <article>
          <span>
            {periodLabel} Direct Sales
          </span>

          <strong>
            {formatCurrency(
              directSummary.netSales,
            )}
          </strong>

          <small>
            Installment payments are not included in this amount.
          </small>
        </article>

        <article>
          <span>
            {periodLabel} Direct Profit
          </span>

          <strong>
            {formatCurrency(
              directSummary.netProfit,
            )}
          </strong>

          <small>
            Profit from direct sales only, after direct-sale returns.
          </small>
        </article>

        <article>
          <span>Direct Sale Bills</span>

          <strong>
            {directSummary.bills}
          </strong>

          <small>
            Installment accounts remain on the Installments page.
          </small>
        </article>
      </div>

      <section className="sales-panel">
        <header className="sales-panel-header">
          <div>
            <h2>Direct Sales</h2>

            <p>
              Cash, Easypaisa, JazzCash and bank sales only.
            </p>
          </div>

          <label className="sales-search">
            <Search size={18} />

            <input
              type="search"
              value={search}
              placeholder="Search invoice, customer, phone or product..."
              onChange={(event) =>
                setSearch(
                  event.target.value,
                )
              }
            />
          </label>
        </header>

        <div className="sales-table-shell">
          <table className="sales-table">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Total</th>
                <th>Profit</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan="9"
                    className="sales-empty"
                  >
                    Loading direct sales...
                  </td>
                </tr>
              ) : displaySales.length === 0 ? (
                <tr>
                  <td
                    colSpan="9"
                    className="sales-empty"
                  >
                    No direct sales found for {periodLabel.toLowerCase()}.
                  </td>
                </tr>
              ) : (
                displaySales.map(
                  (sale) => (
                    <tr key={sale.id}>
                      <td>
                        <strong>
                          {sale.invoiceNumber}
                        </strong>
                      </td>

                      <td>
                        {formatDate(
                          sale.createdAt,
                        )}
                      </td>

                      <td>
                        <strong>
                          {sale.customerName}
                        </strong>

                        <small>
                          {sale.customerPhone ||
                            "No phone"}
                        </small>
                      </td>

                      <td>
                        {sale.totalQuantity}
                      </td>

                      <td>
                        {formatCurrency(
                          sale.netGrandTotal ??
                            sale.grandTotal,
                        )}
                      </td>

                      <td>
                        {formatCurrency(
                          sale.netProfit ??
                            sale.profit,
                        )}
                      </td>

                      <td>
                        {formatPaymentMethod(
                          sale,
                        )}
                      </td>

                      <td>
                        <span
                          className={`sales-status ${sale.status}`}
                        >
                          {sale.status}
                        </span>
                      </td>

                      <td>
                        <div className="sales-actions">
                          <button
                            type="button"
                            title="View details"
                            onClick={() =>
                              onNavigate(
                                "saleDetails",
                                {
                                  saleId:
                                    sale.id,
                                },
                              )
                            }
                          >
                            <Eye size={16} />
                          </button>

                          <button
                            type="button"
                            title="Correct bill (Admin password required)"
                            onClick={() =>
                              openSaleCorrection(
                                sale.id,
                              )
                            }
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            type="button"
                            title="Preview receipt"
                            onClick={() =>
                              printSale(
                                sale.id,
                              )
                            }
                          >
                            <Printer size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ),
                )
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="sales-panel installment-receipts-panel">
        <header className="sales-panel-header installment-receipts-header">
          <div>
            <h2>Installment Payment Receipts</h2>

            <p>
              Down payments and later installments are shown as receipts, not direct sales.
            </p>
          </div>

          <div className="installment-receipt-summary">
            <span>
              {periodLabel} Received
            </span>

            <strong>
              {formatCurrency(
                installmentSummary.amountReceived,
              )}
            </strong>

            <small>
              {installmentSummary.receipts}
              {" receipt(s)"}
            </small>
          </div>
        </header>

        <div className="sales-table-shell">
          <table className="sales-table installment-receipts-table">
            <thead>
              <tr>
                <th>Receipt Type</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Product</th>
                <th>Amount Paid</th>
                <th>Remaining Balance</th>
                <th>Payment</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan="8"
                    className="sales-empty"
                  >
                    Loading installment receipts...
                  </td>
                </tr>
              ) : periodInstallmentReceipts.length === 0 ? (
                <tr>
                  <td
                    colSpan="8"
                    className="sales-empty"
                  >
                    No installment payment receipts found for {periodLabel.toLowerCase()}.
                  </td>
                </tr>
              ) : (
                periodInstallmentReceipts.map(
                  (receipt) => (
                    <tr key={receipt.paymentId}>
                      <td>
                        <span
                          className={`installment-receipt-type ${
                            receipt.isDownPayment
                              ? "down-payment"
                              : "regular-payment"
                          }`}
                        >
                          {receipt.isDownPayment
                            ? "Down Payment"
                            : "Installment Payment"}
                        </span>

                        <small>
                          {receipt.accountNumber}
                        </small>
                      </td>

                      <td>
                        {formatDate(
                          receipt.createdAt,
                        )}
                      </td>

                      <td>
                        <strong>
                          {receipt.customerName}
                        </strong>

                        <small>
                          {receipt.customerPhone ||
                            "No phone"}
                        </small>
                      </td>

                      <td>
                        <strong>
                          {receipt.products}
                        </strong>

                        <small>
                          {receipt.invoiceNumber}
                        </small>
                      </td>

                      <td>
                        <strong className="installment-paid-amount">
                          {formatCurrency(
                            receipt.amount,
                          )}
                        </strong>
                      </td>

                      <td>
                        <strong>
                          {formatCurrency(
                            receipt.remainingBalance,
                          )}
                        </strong>

                        <small>
                          Current account balance
                        </small>
                      </td>

                      <td>
                        {formatPaymentMethod(
                          receipt,
                        )}
                      </td>

                      <td>
                        <div className="sales-actions">
                          <button
                            type="button"
                            title="Open installment account"
                            onClick={() =>
                              onNavigate(
                                "installmentCustomerDetails",
                                {
                                  accountId:
                                    receipt.accountId,
                                },
                              )
                            }
                          >
                            <Eye size={16} />
                          </button>

                          <button
                            type="button"
                            title="Correct installment payment (Admin password required)"
                            onClick={() =>
                              onNavigate(
                                "installmentCustomerDetails",
                                {
                                  accountId:
                                    receipt.accountId,
                                },
                              )
                            }
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            type="button"
                            title="Preview payment receipt"
                            onClick={() =>
                              printInstallmentReceipt(
                                receipt.paymentId,
                              )
                            }
                          >
                            <Printer size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ),
                )
              )}
            </tbody>
          </table>
        </div>
      </section>
    

      {saleEdit && saleEditForm && (
        <div
          className="sales-edit-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              closeSaleCorrection();
            }
          }}
        >
          <section
            className="sales-edit-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Correct saved bill"
          >
            <header>
              <div>
                <p>ADMIN BILL CORRECTION</p>
                <h2>
                  {saleEdit.sale.invoiceNumber}
                </h2>
                <span>
                  Original bill ID and date are preserved.
                </span>
              </div>
            </header>

            {saleEdit.correctionMode
              ?.financialLocked && (
              <div className="sales-edit-lock-note">
                {saleEdit.correctionMode.reason}
              </div>
            )}

            <div className="sales-edit-grid">
              <label>
                <span>Customer Name</span>
                <input
                  value={
                    saleEditForm.customerName
                  }
                  onChange={(event) =>
                    setSaleEditForm(
                      (current) => ({
                        ...current,
                        customerName:
                          event.target.value,
                      }),
                    )
                  }
                />
              </label>

              <label>
                <span>Customer Phone</span>
                <input
                  value={
                    saleEditForm.customerPhone
                  }
                  onChange={(event) =>
                    setSaleEditForm(
                      (current) => ({
                        ...current,
                        customerPhone:
                          event.target.value,
                      }),
                    )
                  }
                />
              </label>

              {!saleEdit.correctionMode
                ?.financialLocked && (
                <>
                  <label>
                    <span>Discount</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={
                        saleEditForm.discount
                      }
                      onChange={(event) =>
                        setSaleEditForm(
                          (current) => ({
                            ...current,
                            discount:
                              event.target.value,
                          }),
                        )
                      }
                    />
                  </label>

                  <label>
                    <span>
                      Amount Received
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={
                        saleEditForm.amountReceived
                      }
                      onChange={(event) =>
                        setSaleEditForm(
                          (current) => ({
                            ...current,
                            amountReceived:
                              event.target.value,
                          }),
                        )
                      }
                    />
                  </label>

                  <label>
                    <span>
                      Payment Method
                    </span>
                    <select
                      value={
                        saleEditForm.paymentMethod
                      }
                      onChange={(event) =>
                        setSaleEditForm(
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
                </>
              )}

              <label>
                <span>
                  Payment Reference
                </span>
                <input
                  value={
                    saleEditForm.paymentReference
                  }
                  onChange={(event) =>
                    setSaleEditForm(
                      (current) => ({
                        ...current,
                        paymentReference:
                          event.target.value,
                      }),
                    )
                  }
                />
              </label>

              <label className="sales-edit-wide">
                <span>Notes</span>
                <textarea
                  value={
                    saleEditForm.notes
                  }
                  onChange={(event) =>
                    setSaleEditForm(
                      (current) => ({
                        ...current,
                        notes:
                          event.target.value,
                      }),
                    )
                  }
                />
              </label>
            </div>

            {!saleEdit.correctionMode
              ?.financialLocked && (
              <div className="sales-edit-items">
                <h3>
                  Bill Items
                </h3>

                <p>
                  Set quantity to 0 to remove a wrong line. Serial/IMEI lines can only stay 1 or be removed as 0.
                </p>

                <div className="sales-edit-items-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Serial / IMEI</th>
                        <th>Qty</th>
                        <th>Unit Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {saleEditForm.items.map(
                        (item) => (
                          <tr key={item.id}>
                            <td>
                              <strong>
                                {item.productName}
                              </strong>
                              <small>
                                {item.productCode}
                              </small>
                            </td>

                            <td>
                              {item.serialNumber ||
                                "-"}
                            </td>

                            <td>
                              <input
                                type="number"
                                min="0"
                                max={
                                  item.serialNumber
                                    ? "1"
                                    : undefined
                                }
                                step="1"
                                value={
                                  item.quantity
                                }
                                onChange={(event) =>
                                  updateSaleEditItem(
                                    item.id,
                                    "quantity",
                                    event.target.value,
                                  )
                                }
                              />
                            </td>

                            <td>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={
                                  item.unitPrice
                                }
                                onChange={(event) =>
                                  updateSaleEditItem(
                                    item.id,
                                    "unitPrice",
                                    event.target.value,
                                  )
                                }
                              />
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="sales-edit-admin">
              <label>
                <span>
                  Admin Password *
                </span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={
                    saleEditForm.adminPassword
                  }
                  onChange={(event) =>
                    setSaleEditForm(
                      (current) => ({
                        ...current,
                        adminPassword:
                          event.target.value,
                      }),
                    )
                  }
                  placeholder="Required to save any correction"
                />
              </label>
            </div>

            <footer>
              <button
                type="button"
                className="sales-edit-cancel"
                disabled={
                  saleEditSaving
                }
                onClick={
                  closeSaleCorrection
                }
              >
                Cancel
              </button>

              <button
                type="button"
                className="sales-edit-save"
                disabled={
                  saleEditSaving
                }
                onClick={
                  saveSaleCorrection
                }
              >
                {saleEditSaving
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
        onClose={() =>
          setReceiptPreview(null)
        }
        onPrint={printSalesPreview}
        onSavePdf={saveSalesPreviewPdf}
      />
      </section>
  );
}

export default Sales;
