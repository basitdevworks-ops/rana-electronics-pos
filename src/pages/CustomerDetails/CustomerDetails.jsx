import {
  ArrowLeft,
  ReceiptText,
  RotateCcw,
  ShoppingBag,
} from "lucide-react";
import {
  useEffect,
  useState,
} from "react";
import "./CustomerDetails.css";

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

function CustomerDetails({
  onNavigate,
  pageContext,
}) {
  const customerId =
    pageContext?.customerId ?? null;

  const [details, setDetails] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  useEffect(() => {
    async function loadCustomer() {
      if (!customerId) {
        setError(
          "No customer was selected.",
        );
        setLoading(false);
        return;
      }

      try {
        const result =
          await window.electronAPI.customers.get(
            customerId,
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
            : "Unable to load customer.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadCustomer();
  }, [customerId]);

  if (loading) {
    return (
      <section className="customer-details-loading">
        Loading customer details...
      </section>
    );
  }

  if (error || !details) {
    return (
      <section className="record-page">
        <div className="customer-details-error">
          {error || "Customer not found."}
        </div>

        <button
          type="button"
          className="outline-button"
          onClick={() =>
            onNavigate("customers")
          }
        >
          <ArrowLeft size={17} />
          Back to Customers
        </button>
      </section>
    );
  }

  const {
    customer,
    sales,
    returns,
    summary,
  } = details;

  return (
    <section className="record-page customer-details-page">
      <header className="record-header">
        <div>
          <p className="customer-details-eyebrow">
            Customer Profile
          </p>

          <h1>{customer.fullName}</h1>

          <p>
            Purchase history, returns and contact details.
          </p>
        </div>

        <button
          type="button"
          className="outline-button customer-back-button"
          onClick={() =>
            onNavigate("customers")
          }
        >
          <ArrowLeft size={17} />
          Back to Customers
        </button>
      </header>

      <div className="record-summary four-column">
        <article className="summary-tile">
          <ReceiptText size={20} />
          <span>Total Sales</span>
          <strong>
            {summary.totalSales}
          </strong>
        </article>

        <article className="summary-tile">
          <ShoppingBag size={20} />
          <span>Total Spent</span>
          <strong>
            {formatCurrency(
              summary.totalSpent,
            )}
          </strong>
        </article>

        <article className="summary-tile">
          <RotateCcw size={20} />
          <span>Total Returns</span>
          <strong>
            {summary.totalReturns}
          </strong>
        </article>

        <article className="summary-tile">
          <span>Returned Value</span>
          <strong>
            {formatCurrency(
              summary.totalReturned,
            )}
          </strong>
        </article>
      </div>

      <div className="record-grid two-column">
        <div className="record-grid">
          <section className="record-card">
            <header className="record-card-header">
              <h2>Customer Information</h2>
            </header>

            <div className="record-card-body">
              <div className="detail-grid">
                <div className="detail-item">
                  <span>Name</span>
                  <strong>
                    {customer.fullName}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>Phone</span>
                  <strong>
                    {customer.phone ||
                      "Not provided"}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>CNIC</span>
                  <strong>
                    {customer.cnic ||
                      "Not provided"}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>Status</span>
                  <strong
                    className={
                      customer.isActive
                        ? "status-badge status-active"
                        : "status-badge status-inactive"
                    }
                  >
                    {customer.isActive
                      ? "Active"
                      : "Inactive"}
                  </strong>
                </div>

                <div className="detail-item detail-wide">
                  <span>Address</span>
                  <strong>
                    {customer.address ||
                      "Not provided"}
                  </strong>
                </div>

                <div className="detail-item detail-wide">
                  <span>Notes</span>
                  <strong>
                    {customer.notes ||
                      "No notes"}
                  </strong>
                </div>
              </div>
            </div>
          </section>

          <section className="record-card">
            <header className="record-card-header">
              <h2>Sales History</h2>
            </header>

            <div className="record-table-shell">
              <table className="record-table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Date</th>
                    <th>Total</th>
                    <th>Payment</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {sales.length === 0 ? (
                    <tr>
                      <td
                        colSpan="5"
                        className="record-empty-cell"
                      >
                        No sales history.
                      </td>
                    </tr>
                  ) : (
                    sales.map((sale) => (
                      <tr key={sale.id}>
                        <td>
                          <button
                            type="button"
                            className="customer-detail-link"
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
                            {sale.invoiceNumber}
                          </button>
                        </td>

                        <td>
                          {formatDate(
                            sale.createdAt,
                          )}
                        </td>

                        <td>
                          {formatCurrency(
                            sale.grandTotal,
                          )}
                        </td>

                        <td>
                          {sale.paymentMethod}
                        </td>

                        <td>
                          {sale.status}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="record-card">
          <header className="record-card-header">
            <h2>Return History</h2>
          </header>

          <div className="record-card-body customer-return-list">
            {returns.length === 0 ? (
              <div className="record-empty-state">
                <RotateCcw size={26} />
                <strong>
                  No customer returns
                </strong>
                <span>
                  Completed returns will appear here.
                </span>
              </div>
            ) : (
              returns.map((record) => (
                <article key={record.id}>
                  <div>
                    <strong>
                      {record.returnNumber}
                    </strong>

                    <span>
                      {record.invoiceNumber}
                      {" Ã¢â‚¬Â¢ "}
                      {formatDate(
                        record.createdAt,
                      )}
                    </span>
                  </div>

                  <div>
                    <span>
                      {record.returnType}
                    </span>

                    <strong>
                      {formatCurrency(
                        record.returnTotal,
                      )}
                    </strong>
                  </div>
                </article>
              ))
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}

export default CustomerDetails;
