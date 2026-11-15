import {
  Banknote,
  Boxes,
  CalendarCheck2,
  Eye,
  EyeOff,
  PackageSearch,
  ReceiptText,
  RefreshCw,
  TrendingUp,
  WalletCards,
} from "lucide-react";

import {
  useEffect,
  useState,
} from "react";

import "./Dashboard.css";

function money(value, hidden) {
  if (hidden) {
    return "......";
  }

  return `PKR ${Number(value || 0).toLocaleString(
    "en-PK",
    {
      maximumFractionDigits: 2,
    },
  )}`;
}

function formatDate(value) {
  if (!value) {
    return "No payment pending";
  }

  const text = String(value);
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(text)
      ? `${text}T12:00:00`
      : text,
  );

  if (Number.isNaN(date.getTime())) {
    return text;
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

function ordinal(value) {
  const number = Number(value || 0);

  if (number <= 0) {
    return "";
  }

  const mod100 = number % 100;

  if (mod100 >= 11 && mod100 <= 13) {
    return `${number}th`;
  }

  const suffixes = {
    1: "st",
    2: "nd",
    3: "rd",
  };

  return `${number}${suffixes[number % 10] || "th"}`;
}

function nextInstallmentLabel(customer) {
  if (customer.paymentStatus === "completed") {
    return "Account Completed";
  }

  const installmentNumber = Number(
    customer.nextInstallmentNumber ||
      customer.paidInstallments + 1,
  );

  const prefix =
    `${ordinal(installmentNumber)} Installment`;

  if (customer.paymentStatus === "due") {
    return `${prefix} Due Today`;
  }

  if (customer.paymentStatus === "late") {
    return `${prefix} Late`;
  }

  return `${prefix} Upcoming`;
}

function paidInstallmentLabel(customer) {
  const installmentNumber = Number(
    customer.lastPaidInstallmentNumber ||
      customer.paidInstallments ||
      0,
  );

  return installmentNumber > 0
    ? `${ordinal(installmentNumber)} Installment Paid`
    : "";
}

function Dashboard({ onNavigate }) {
  const [overview, setOverview] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [hideValues, setHideValues] =
    useState(false);

  const [error, setError] =
    useState("");

  async function loadDashboard(
    isRefresh = false,
  ) {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const result =
        await window.electronAPI.dashboard.getOverview();

      if (!result.success) {
        throw new Error(result.message);
      }

      setOverview(result.data);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load the dashboard.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <section className="dashboard-loading">
        Loading dashboard...
      </section>
    );
  }

  const cards = overview?.cards ?? {};
  const stats = overview?.stats ?? {};
  const cashFlow = overview?.cashFlow ?? {};
  const installmentCustomers =
    overview?.installmentCustomers ?? [];
  const lowStockProducts =
    overview?.lowStockProducts ?? [];

  const directSalesReceived = Number(
    cashFlow.directSalesReceived ??
      cashFlow.salesReceived ??
      cards.salesToday ??
      0,
  );

  const installmentReceipts = Number(
    cashFlow.installmentReceipts ??
      cashFlow.installmentPayments ??
      0,
  );

  const refunds = Number(
    cashFlow.refunds ?? 0,
  );

  const expenses = Number(
    cashFlow.expenses ?? 0,
  );

  const netCash = Number(
    cashFlow.netCash ??
      cards.netCash ??
      directSalesReceived +
        installmentReceipts -
        refunds -
        expenses,
  );

  const topCards = [
    {
      label: "Today Sales",
      value: money(
        cards.salesToday ?? directSalesReceived,
        hideValues,
      ),
      note: "Direct sales completed today",
      icon: ReceiptText,
      tone: "blue",
    },
    {
      label: "Today Net Cash",
      value: money(
        netCash,
        hideValues,
      ),
      note: "Money received minus refunds and expenses",
      icon: Banknote,
      tone: "green",
    },
    {
      label: "Today Profit",
      value: money(
        cards.profitToday,
        hideValues,
      ),
      note: "Profit recorded from today sales",
      icon: TrendingUp,
      tone: "green",
    },
    {
      label: "Today Bills",
      value: String(
        stats.billsToday ??
          stats.directBillsToday ??
          0,
      ),
      note: `${stats.directBillsToday ?? 0} direct bill(s) + ${stats.newInstallmentBillsToday ?? 0} new installment agreement(s)`,
      icon: CalendarCheck2,
      tone: "purple",
    },
    {
      label: "Stock Value",
      value: money(
        cards.stockValue,
        hideValues,
      ),
      note: "Current purchase value of stock",
      icon: Boxes,
      tone: "blue",
    },
    {
      label: "Low Stock",
      value: String(
        stats.lowStockItems ?? 0,
      ),
      note: "Products at or below their limit",
      icon: PackageSearch,
      tone: "orange",
    },
  ];

  const cashRows = [
    {
      label: "Direct sales received",
      value: directSalesReceived,
      sign: "+",
      tone: "positive",
    },
    {
      label: "Installment payments received",
      value: installmentReceipts,
      sign: "+",
      tone: "positive",
    },
    {
      label: "Refunds given",
      value: refunds,
      sign: "-",
      tone: "negative",
    },
    {
      label: "Expenses paid",
      value: expenses,
      sign: "-",
      tone: "negative",
    },
  ];

  return (
    <section className="dashboard-page">
      <header className="dashboard-header">
        <div>
          <p>BUSINESS OVERVIEW</p>
          <h1>Dashboard</h1>
          <span>
            Today sales, cash, profit and stock in one simple view.
          </span>
        </div>

        <div className="dashboard-actions">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadDashboard(true)}
          >
            <RefreshCw
              size={17}
              className={
                refreshing ? "spin" : ""
              }
            />
            {refreshing
              ? "Refreshing..."
              : "Refresh"}
          </button>

          <button
            type="button"
            onClick={() =>
              setHideValues(
                (current) => !current,
              )
            }
          >
            {hideValues ? (
              <Eye size={17} />
            ) : (
              <EyeOff size={17} />
            )}
            {hideValues
              ? "Show Values"
              : "Hide Values"}
          </button>
        </div>
      </header>

      {error && (
        <div className="dashboard-error">
          {error}
        </div>
      )}

      <div className="dashboard-top-cards">
        {topCards.map((card) => {
          const Icon = card.icon;

          return (
            <article
              key={card.label}
              className={`dashboard-top-card ${card.tone}`}
            >
              <div>
                <span>{card.label}</span>
                <strong>{card.value}</strong>
                <small>{card.note}</small>
              </div>

              <div className="dashboard-top-card-icon">
                <Icon size={22} />
              </div>
            </article>
          );
        })}
      </div>

      <section className="dashboard-cash-flow">
        <header>
          <div>
            <WalletCards size={21} />
            <div>
              <h2>Today Cash Flow</h2>
              <p>
                Simple plus and minus view for the shopkeeper.
              </p>
            </div>
          </div>
        </header>

        <div className="dashboard-cash-flow-list">
          {cashRows.map((row) => (
            <article key={row.label}>
              <span>{row.label}</span>
              <strong className={row.tone}>
                {row.sign}
                {" "}
                {money(
                  row.value,
                  hideValues,
                )}
              </strong>
            </article>
          ))}

          <article className="final-net-cash-row">
            <span>Final net cash</span>
            <strong>
              {money(
                netCash,
                hideValues,
              )}
            </strong>
          </article>
        </div>
      </section>

      <section className="dashboard-section-card">
        <header>
          <div>
            <h2>Installment Customers</h2>
            <p>
              Paid installments, next payment date and current status.
            </p>
          </div>

          <span className="dashboard-count-badge">
            {installmentCustomers.length}
            {" customer(s)"}
          </span>
        </header>

        {installmentCustomers.length === 0 ? (
          <div className="dashboard-empty-state">
            <CalendarCheck2 size={34} />
            <strong>
              No installment customers
            </strong>
            <span>
              Installment accounts will appear here.
            </span>
          </div>
        ) : (
          <div className="dashboard-installment-list">
            {installmentCustomers.map(
              (customer) => {
                const progress =
                  customer.totalInstallments > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (
                            customer.paidInstallments /
                            customer.totalInstallments
                          ) * 100,
                        ),
                      )
                    : 0;

                const paidLabel =
                  paidInstallmentLabel(
                    customer,
                  );

                return (
                  <article
                    key={customer.accountId}
                    className={`dashboard-installment-row ${customer.paymentStatus}`}
                  >
                    <div className="dashboard-customer-main">
                      <div className="dashboard-customer-avatar">
                        {customer.customerName
                          ?.charAt(0)
                          ?.toUpperCase() || "C"}
                      </div>

                      <div>
                        <strong>
                          {customer.customerName}
                        </strong>
                        <span>
                          {customer.productName}
                        </span>
                        <small>
                          {customer.accountNumber}
                          {customer.customerPhone
                            ? ` | ${customer.customerPhone}`
                            : ""}
                        </small>
                      </div>
                    </div>

                    <div className="dashboard-progress-cell">
                      <div>
                        <span>
                          Installments Paid
                        </span>
                        <strong>
                          {customer.paidInstallments}
                          {" of "}
                          {customer.totalInstallments}
                        </strong>
                      </div>

                      <div className="dashboard-progress-track">
                        <span
                          style={{
                            width: `${progress}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="dashboard-next-payment">
                      <span>Next Payment</span>
                      <strong>
                        {formatDate(
                          customer.nextPaymentDate,
                        )}
                      </strong>
                      {customer.paymentStatus !==
                        "completed" && (
                        <small>
                          {money(
                            customer.nextPaymentAmount,
                            hideValues,
                          )}
                        </small>
                      )}
                    </div>

                    <div className="dashboard-status-cell">
                      {paidLabel && (
                        <span className="dashboard-paid-badge">
                          {paidLabel}
                        </span>
                      )}

                      <span
                        className={`dashboard-installment-status ${customer.paymentStatus}`}
                      >
                        {nextInstallmentLabel(
                          customer,
                        )}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          onNavigate?.(
                            "installmentCustomerDetails",
                            {
                              accountId:
                                customer.accountId,
                            },
                          )
                        }
                      >
                        Open Account
                      </button>
                    </div>
                  </article>
                );
              },
            )}
          </div>
        )}
      </section>

      <section className="dashboard-section-card">
        <header>
          <div>
            <h2>Low Stock Products</h2>
            <p>
              Products that should be restocked soon.
            </p>
          </div>
          <PackageSearch size={22} />
        </header>

        {lowStockProducts.length === 0 ? (
          <div className="dashboard-empty-state compact">
            <Boxes size={34} />
            <strong>
              Stock levels are healthy
            </strong>
            <span>
              Low-stock products will appear here.
            </span>
          </div>
        ) : (
          <div className="dashboard-low-stock-grid">
            {lowStockProducts.map(
              (product) => (
                <article key={product.id}>
                  <div>
                    <strong>
                      {product.name}
                    </strong>
                    <span>
                      {product.productCode}
                    </span>
                  </div>

                  <div>
                    <strong>
                      {product.stockQuantity}
                      {" left"}
                    </strong>
                    <span>
                      Limit: {product.lowStockLimit}
                    </span>
                  </div>
                </article>
              ),
            )}
          </div>
        )}
      </section>
    </section>
  );
}

export default Dashboard;