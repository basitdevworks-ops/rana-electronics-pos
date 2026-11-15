import {
  AlertTriangle,
  CalendarDays,
  CircleDollarSign,
  ReceiptText,
  TrendingUp,
  WalletCards,
} from "lucide-react";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import "./Reports.css";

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

  const date = new Date(`${value}T12:00:00`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(
    "en-PK",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    },
  ).format(date);
}

function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(
    date.getMonth() + 1,
  ).padStart(2, "0");
  const day = String(
    date.getDate(),
  ).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function presetDates(mode) {
  const today = new Date();
  const end = localDate(today);
  const start = new Date(today);

  if (mode === "today") {
    return {
      dateFrom: end,
      dateTo: end,
    };
  }

  if (mode === "week") {
    const day = start.getDay();
    const daysFromMonday =
      day === 0 ? 6 : day - 1;

    start.setDate(
      start.getDate() - daysFromMonday,
    );

    return {
      dateFrom: localDate(start),
      dateTo: end,
    };
  }

  start.setDate(1);

  return {
    dateFrom: localDate(start),
    dateTo: end,
  };
}

function Reports() {
  const initialRange = useMemo(
    () => presetDates("month"),
    [],
  );

  const [rangeMode, setRangeMode] =
    useState("month");

  const [dateFrom, setDateFrom] =
    useState(initialRange.dateFrom);

  const [dateTo, setDateTo] =
    useState(initialRange.dateTo);

  const [report, setReport] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  async function loadReport(
    nextFrom = dateFrom,
    nextTo = dateTo,
  ) {
    setLoading(true);
    setError("");

    try {
      const result =
        await window.electronAPI.reports.get({
          dateFrom: nextFrom,
          dateTo: nextTo,
        });

      if (!result.success) {
        throw new Error(result.message);
      }

      setReport(result.data);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load reports.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport(
      initialRange.dateFrom,
      initialRange.dateTo,
    );
  }, []);

  function selectPreset(mode) {
    setRangeMode(mode);

    if (mode === "custom") {
      return;
    }

    const range = presetDates(mode);
    setDateFrom(range.dateFrom);
    setDateTo(range.dateTo);
    loadReport(
      range.dateFrom,
      range.dateTo,
    );
  }

  const summary = report?.summary ?? {};

  const salesValue = Number(
    summary.netSales ??
      summary.grossSales ??
      0,
  );

  const profitBeforeExpenses = Number(
    summary.grossProfit ??
      summary.profit ??
      0,
  );

  const expenses = Number(
    summary.totalExpenses ?? 0,
  );

  const profitAfterExpenses = Number(
    summary.netProfit ??
      profitBeforeExpenses - expenses,
  );

  const salesDays = (
    report?.dailySales ?? []
  ).filter(
    (item) =>
      Number(item.sales || 0) > 0 ||
      Number(item.bills || 0) > 0,
  );

  if (loading && !report) {
    return (
      <section className="reports-loading">
        Loading reports...
      </section>
    );
  }

  return (
    <section className="reports-page">
      <header className="reports-header">
        <div>
          <p>BUSINESS REPORTS</p>
          <h1>Reports</h1>
          <span>
            Select a period and review the main business numbers.
          </span>
        </div>
      </header>

      <section className="reports-filter-card">
        <div className="reports-preset-buttons">
          <button
            type="button"
            className={
              rangeMode === "today"
                ? "active"
                : ""
            }
            onClick={() =>
              selectPreset("today")
            }
          >
            Today
          </button>

          <button
            type="button"
            className={
              rangeMode === "week"
                ? "active"
                : ""
            }
            onClick={() =>
              selectPreset("week")
            }
          >
            This Week
          </button>

          <button
            type="button"
            className={
              rangeMode === "month"
                ? "active"
                : ""
            }
            onClick={() =>
              selectPreset("month")
            }
          >
            This Month
          </button>

          <button
            type="button"
            className={
              rangeMode === "custom"
                ? "active"
                : ""
            }
            onClick={() =>
              selectPreset("custom")
            }
          >
            Custom Dates
          </button>
        </div>

        {rangeMode === "custom" && (
          <div className="reports-custom-dates">
            <label>
              <CalendarDays size={16} />
              <input
                type="date"
                value={dateFrom}
                onChange={(event) =>
                  setDateFrom(
                    event.target.value,
                  )
                }
              />
            </label>

            <span>to</span>

            <label>
              <CalendarDays size={16} />
              <input
                type="date"
                value={dateTo}
                onChange={(event) =>
                  setDateTo(
                    event.target.value,
                  )
                }
              />
            </label>

            <button
              type="button"
              onClick={() => loadReport()}
            >
              Apply Dates
            </button>
          </div>
        )}

        <div className="reports-selected-range">
          {report
            ? `${formatDate(
                report.range.dateFrom,
              )} to ${formatDate(
                report.range.dateTo,
              )}`
            : ""}
        </div>
      </section>

      {error && (
        <div className="reports-error">
          {error}
        </div>
      )}

      <div className="reports-main-cards">
        <article>
          <div className="reports-icon blue">
            <ReceiptText size={21} />
          </div>
          <div>
            <span>Total Sales</span>
            <strong>
              {formatCurrency(salesValue)}
            </strong>
            <small>
              {summary.totalBills || 0}
              {" bill(s)"}
            </small>
          </div>
        </article>

        <article>
          <div className="reports-icon green">
            <TrendingUp size={21} />
          </div>
          <div>
            <span>Total Profit</span>
            <strong>
              {formatCurrency(
                profitBeforeExpenses,
              )}
            </strong>
            <small>
              Before expenses
            </small>
          </div>
        </article>

        <article>
          <div className="reports-icon red">
            <WalletCards size={21} />
          </div>
          <div>
            <span>Total Expenses</span>
            <strong>
              {formatCurrency(expenses)}
            </strong>
            <small>
              {summary.expenseEntries || 0}
              {" expense(s)"}
            </small>
          </div>
        </article>

        <article
          className={
            profitAfterExpenses >= 0
              ? "net-profit"
              : "net-loss"
          }
        >
          <div className="reports-icon purple">
            <CircleDollarSign size={21} />
          </div>
          <div>
            <span>Profit After Expenses</span>
            <strong>
              {formatCurrency(
                profitAfterExpenses,
              )}
            </strong>
            <small>
              Profit minus expenses
            </small>
          </div>
        </article>
      </div>

      <div className="reports-small-cards">
        <article>
          <span>Remaining Installments</span>
          <strong>
            {formatCurrency(
              summary.outstandingInstallments,
            )}
          </strong>
        </article>

        <article>
          <span>Active Installment Accounts</span>
          <strong>
            {summary.activeAccounts || 0}
          </strong>
        </article>

        <article>
          <span>Late Accounts</span>
          <strong>
            {summary.overdueAccounts || 0}
          </strong>
        </article>

        <article>
          <span>Stock Value</span>
          <strong>
            {formatCurrency(
              summary.stockCostValue,
            )}
          </strong>
        </article>

        <article>
          <span>Low Stock Products</span>
          <strong>
            {summary.lowStockProducts || 0}
          </strong>
        </article>

        <article>
          <span>Out of Stock</span>
          <strong>
            {summary.outOfStockProducts || 0}
          </strong>
        </article>
      </div>

      <div className="reports-two-column-grid">
        <section className="reports-card">
          <header>
            <div>
              <h2>Sales by Day</h2>
              <p>
                Only days with sales are shown.
              </p>
            </div>
          </header>

          <div className="reports-table-shell">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Bills</th>
                  <th>Sales</th>
                </tr>
              </thead>

              <tbody>
                {salesDays.length === 0 ? (
                  <tr>
                    <td
                      className="reports-empty"
                      colSpan="3"
                    >
                      No sales in this period.
                    </td>
                  </tr>
                ) : (
                  salesDays.map((item) => (
                    <tr key={item.date}>
                      <td>
                        {formatDate(item.date)}
                      </td>
                      <td>{item.bills || 0}</td>
                      <td>
                        <strong>
                          {formatCurrency(
                            item.sales,
                          )}
                        </strong>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="reports-card">
          <header>
            <div>
              <h2>Expense Summary</h2>
              <p>
                Expenses grouped by category.
              </p>
            </div>
          </header>

          <div className="reports-simple-list">
            {(report?.categoryExpenses || [])
              .length === 0 ? (
              <div className="reports-empty-block">
                No expenses in this period.
              </div>
            ) : (
              report.categoryExpenses.map(
                (item) => (
                  <article key={item.category}>
                    <span>{item.category}</span>
                    <strong>
                      {formatCurrency(
                        item.amount,
                      )}
                    </strong>
                  </article>
                ),
              )
            )}
          </div>
        </section>
      </div>

      <div className="reports-two-column-grid">
        <section className="reports-card">
          <header>
            <div>
              <h2>Top Selling Products</h2>
              <p>
                Products with the highest sales value.
              </p>
            </div>
          </header>

          <div className="reports-table-shell">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Units</th>
                  <th>Sales</th>
                  <th>Profit</th>
                </tr>
              </thead>

              <tbody>
                {(report?.topProducts || [])
                  .length === 0 ? (
                  <tr>
                    <td
                      className="reports-empty"
                      colSpan="4"
                    >
                      No products sold in this period.
                    </td>
                  </tr>
                ) : (
                  report.topProducts.map(
                    (item) => (
                      <tr
                        key={`${item.productCode}-${item.productName}`}
                      >
                        <td>
                          <strong>
                            {item.productName}
                          </strong>
                          <small>
                            {item.productCode}
                          </small>
                        </td>
                        <td>
                          {item.unitsSold || 0}
                        </td>
                        <td>
                          {formatCurrency(
                            item.salesValue,
                          )}
                        </td>
                        <td>
                          {formatCurrency(
                            item.profit,
                          )}
                        </td>
                      </tr>
                    ),
                  )
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="reports-card">
          <header>
            <div>
              <h2>Low Stock</h2>
              <p>
                Products that need restocking.
              </p>
            </div>
            <AlertTriangle size={20} />
          </header>

          <div className="reports-table-shell">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Stock</th>
                  <th>Limit</th>
                </tr>
              </thead>

              <tbody>
                {(report?.lowStock || [])
                  .length === 0 ? (
                  <tr>
                    <td
                      className="reports-empty"
                      colSpan="3"
                    >
                      No low-stock products.
                    </td>
                  </tr>
                ) : (
                  report.lowStock.map(
                    (item) => (
                      <tr key={item.productCode}>
                        <td>
                          <strong>
                            {item.name}
                          </strong>
                          <small>
                            {item.productCode}
                          </small>
                        </td>
                        <td className="reports-low-value">
                          {item.stockQuantity}
                        </td>
                        <td>
                          {item.lowStockLimit}
                        </td>
                      </tr>
                    ),
                  )
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </section>
  );
}

export default Reports;
