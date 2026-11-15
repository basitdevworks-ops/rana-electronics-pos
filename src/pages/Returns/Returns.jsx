import {
  ArrowLeftRight,
  Box,
  CircleDollarSign,
  Plus,
  RefreshCcw,
  RotateCcw,
  Search,
  WalletCards,
} from "lucide-react";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import "./Returns.css";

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

  const parsed = new Date(`${value}Z`);

  if (Number.isNaN(parsed.getTime())) {
    return value;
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

function methodName(value) {
  const names = {
    cash: "Cash",
    easypaisa: "Easypaisa",
    jazzcash: "JazzCash",
    bank_transfer: "Bank",
    store_credit: "Exchange",
  };

  return names[value] || "Cash";
}

function settlementLabel(record) {
  if (record.returnType === "refund") {
    return {
      title: "Refunded",
      amount: record.refundAmount,
      detail: methodName(record.refundMethod),
      tone: "refund",
    };
  }

  if (!record.replacementInvoiceNumber) {
    return {
      title: "Exchange Pending",
      amount: record.returnTotal,
      detail: "No replacement sale",
      tone: "pending",
    };
  }

  const difference =
    Number(record.replacementTotal || 0) -
    Number(record.returnTotal || 0);

  if (difference > 0) {
    return {
      title: "Customer Paid Extra",
      amount: difference,
      detail: record.replacementInvoiceNumber,
      tone: "paid",
    };
  }

  if (difference < 0) {
    return {
      title: "Difference Refunded",
      amount: Math.abs(difference),
      detail: record.replacementInvoiceNumber,
      tone: "refund",
    };
  }

  return {
    title: "Even Exchange",
    amount: 0,
    detail: record.replacementInvoiceNumber,
    tone: "even",
  };
}

function Returns({
  onNavigate,
  pageContext,
}) {
  const [returns, setReturns] =
    useState([]);

  const [summary, setSummary] =
    useState({
      totalReturns: 0,
      todayReturns: 0,
      totalRefunded: 0,
      totalExchanges: 0,
      totalRestocked: 0,
    });

  const [search, setSearch] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [message] =
    useState(
      pageContext?.successMessage || "",
    );

  const [error, setError] =
    useState("");

  const loadReturns = useCallback(
    async () => {
      setLoading(true);
      setError("");

      try {
        const result =
          await window.electronAPI.returns.list({
            search,
          });

        if (!result.success) {
          throw new Error(
            result.message,
          );
        }

        setReturns(result.data.returns);
        setSummary(result.data.summary);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load returns.",
        );
      } finally {
        setLoading(false);
      }
    },
    [search],
  );

  useEffect(() => {
    const timeout = setTimeout(
      loadReturns,
      250,
    );

    return () => clearTimeout(timeout);
  }, [loadReturns]);

  return (
    <section className="returns-page">
      <header className="returns-header">
        <div>
          <p className="returns-eyebrow">
            Return Management
          </p>

          <h1>Returns & Exchanges</h1>

          <span>
            Refund or exchange a product from the same simple screen.
          </span>
        </div>

        <button
          type="button"
          className="returns-add-button"
          onClick={() => onNavigate("returnForm")}
        >
          <Plus size={18} />
          New Return / Exchange
        </button>
      </header>

      {message && (
        <div className="returns-message success">
          {message}
        </div>
      )}

      {error && (
        <div className="returns-message error">
          {error}
        </div>
      )}

      <div className="returns-summary-grid">
        <article>
          <div className="returns-summary-icon purple">
            <RotateCcw size={21} />
          </div>
          <div>
            <span>Total Returns</span>
            <strong>{summary.totalReturns || 0}</strong>
          </div>
        </article>

        <article>
          <div className="returns-summary-icon blue">
            <CircleDollarSign size={21} />
          </div>
          <div>
            <span>Returned Today</span>
            <strong>{formatCurrency(summary.todayReturns)}</strong>
          </div>
        </article>

        <article>
          <div className="returns-summary-icon red">
            <WalletCards size={21} />
          </div>
          <div>
            <span>Cash Refunded</span>
            <strong>{formatCurrency(summary.totalRefunded)}</strong>
          </div>
        </article>

        <article>
          <div className="returns-summary-icon green">
            <ArrowLeftRight size={21} />
          </div>
          <div>
            <span>Product Exchanges</span>
            <strong>{summary.totalExchanges || 0}</strong>
          </div>
        </article>
      </div>

      <section className="return-logic-guide">
        <article>
          <WalletCards size={19} />
          <div>
            <strong>Refund</strong>
            <span>Refunded money reduces Net Cash.</span>
          </div>
        </article>

        <article>
          <ArrowLeftRight size={19} />
          <div>
            <strong>Exchange</strong>
            <span>Choose the replacement here. Only the price difference changes Net Cash.</span>
          </div>
        </article>

        <article>
          <Box size={19} />
          <div>
            <strong>Stock</strong>
            <span>Good items restock. Damaged and warranty items do not.</span>
          </div>
        </article>
      </section>

      <section className="returns-panel">
        <header className="returns-panel-header">
          <label className="returns-search">
            <Search size={18} />
            <input
              type="search"
              value={search}
              placeholder="Search return, old invoice, customer or phone..."
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <button type="button" onClick={loadReturns}>
            <RefreshCcw size={17} />
            Refresh
          </button>
        </header>

        <div className="returns-table-shell">
          <table className="returns-table">
            <thead>
              <tr>
                <th>Return</th>
                <th>Date</th>
                <th>Old Invoice</th>
                <th>Customer</th>
                <th>Type</th>
                <th>Qty</th>
                <th>Stock Result</th>
                <th>Returned Value</th>
                <th>Replacement</th>
                <th>Settlement</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="10" className="returns-empty">
                    Loading returns...
                  </td>
                </tr>
              ) : returns.length === 0 ? (
                <tr>
                  <td colSpan="10" className="returns-empty">
                    No returns found.
                  </td>
                </tr>
              ) : (
                returns.map((record) => {
                  const settlement = settlementLabel(record);

                  return (
                    <tr key={record.id}>
                      <td>
                        <strong>{record.returnNumber}</strong>
                      </td>

                      <td>{formatDate(record.createdAt)}</td>

                      <td>
                        <button
                          type="button"
                          className="return-invoice-link"
                          onClick={() =>
                            onNavigate("saleDetails", {
                              saleId: record.saleId,
                            })
                          }
                        >
                          {record.invoiceNumber}
                        </button>
                      </td>

                      <td>
                        <strong>{record.customerName}</strong>
                        <small>{record.customerPhone || "No phone"}</small>
                      </td>

                      <td>
                        <span className={`return-type ${record.returnType}`}>
                          {record.returnType === "refund" ? "Refund" : "Exchange"}
                        </span>
                      </td>

                      <td>{record.totalQuantity}</td>

                      <td>
                        <div className="return-stock-result">
                          {record.restockedQuantity > 0 && (
                            <span className="restocked">{record.restockedQuantity} restocked</span>
                          )}
                          {record.damagedQuantity > 0 && (
                            <span className="damaged">{record.damagedQuantity} damaged</span>
                          )}
                          {record.warrantyQuantity > 0 && (
                            <span className="warranty">{record.warrantyQuantity} warranty</span>
                          )}
                        </div>
                      </td>

                      <td>{formatCurrency(record.returnTotal)}</td>

                      <td>
                        {record.replacementInvoiceNumber ? (
                          <button
                            type="button"
                            className="return-invoice-link"
                            onClick={() =>
                              onNavigate("saleDetails", {
                                saleId: record.replacementSaleId,
                              })
                            }
                          >
                            {record.replacementInvoiceNumber}
                            <small>{formatCurrency(record.replacementTotal)}</small>
                          </button>
                        ) : (
                          "-"
                        )}
                      </td>

                      <td>
                        <div className={`return-settlement ${settlement.tone}`}>
                          <strong>{settlement.title}</strong>
                          <span>{formatCurrency(settlement.amount)}</span>
                          <small>{settlement.detail}</small>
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
    </section>
  );
}

export default Returns;
