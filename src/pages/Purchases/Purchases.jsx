import {
  Eye,
  PackagePlus,
  Search,
  ShoppingCart,
  WalletCards,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useState,
} from "react";
import "./Purchases.css";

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

  return new Intl.DateTimeFormat(
    "en-PK",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    },
  ).format(
    new Date(`${value}T12:00:00`),
  );
}

function Purchases({
  onNavigate,
  pageContext,
}) {
  const [purchases, setPurchases] =
    useState([]);

  const [summary, setSummary] =
    useState({});

  const [suppliers, setSuppliers] =
    useState([]);

  const [search, setSearch] =
    useState("");

  const [supplierId, setSupplierId] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [message] =
    useState(
      pageContext?.successMessage || "",
    );

  const [error, setError] =
    useState("");

  const loadPurchases = useCallback(
    async () => {
      setLoading(true);
      setError("");

      try {
        const [
          purchaseResult,
          supplierResult,
        ] = await Promise.all([
          window.electronAPI.purchases.list({
            search,
            supplierId,
          }),

          window.electronAPI.suppliers.list({
            status: "active",
          }),
        ]);

        if (!purchaseResult.success) {
          throw new Error(
            purchaseResult.message,
          );
        }

        setPurchases(
          purchaseResult.data.purchases,
        );

        setSummary(
          purchaseResult.data.summary,
        );

        if (supplierResult.success) {
          setSuppliers(
            supplierResult.data.suppliers,
          );
        }
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load purchases.",
        );
      } finally {
        setLoading(false);
      }
    },
    [search, supplierId],
  );

  useEffect(() => {
    const timeout = setTimeout(
      loadPurchases,
      250,
    );

    return () => clearTimeout(timeout);
  }, [loadPurchases]);

  return (
    <section className="purchases-page">
      <header className="purchases-header">
        <div>
          <p>PURCHASE MANAGEMENT</p>
          <h1>Purchases</h1>
          <span>
            Review supplier purchases, stock additions and payable balances.
          </span>
        </div>

        <button
          type="button"
          onClick={() =>
            onNavigate("purchaseForm")
          }
        >
          <PackagePlus size={18} />
          New Purchase
        </button>
      </header>

      {message && (
        <div className="purchases-message success">
          {message}
        </div>
      )}

      {error && (
        <div className="purchases-message error">
          {error}
        </div>
      )}

      <div className="purchases-summary">
        <article>
          <ShoppingCart size={22} />

          <div>
            <span>Total Purchases</span>
            <strong>
              {summary.totalPurchases || 0}
            </strong>
          </div>
        </article>

        <article>
          <div>
            <span>Purchase Value</span>
            <strong>
              {formatCurrency(
                summary.purchaseValue,
              )}
            </strong>
          </div>
        </article>

        <article>
          <div>
            <span>Total Paid</span>
            <strong>
              {formatCurrency(
                summary.totalPaid,
              )}
            </strong>
          </div>
        </article>

        <article className="payable">
          <WalletCards size={22} />

          <div>
            <span>
              Outstanding Payable
            </span>

            <strong>
              {formatCurrency(
                summary.outstandingPayable,
              )}
            </strong>
          </div>
        </article>
      </div>

      <section className="purchases-panel">
        <header>
          <label>
            <Search size={18} />

            <input
              value={search}
              placeholder="Search purchase number, supplier invoice or supplier..."
              onChange={(event) =>
                setSearch(
                  event.target.value,
                )
              }
            />
          </label>

          <select
            value={supplierId}
            onChange={(event) =>
              setSupplierId(
                event.target.value,
              )
            }
          >
            <option value="">
              All Suppliers
            </option>

            {suppliers.map(
              (supplier) => (
                <option
                  key={supplier.id}
                  value={supplier.id}
                >
                  {supplier.name}
                </option>
              ),
            )}
          </select>
        </header>

        <div className="purchases-table-shell">
          <table>
            <thead>
              <tr>
                <th>Purchase</th>
                <th>Date</th>
                <th>Supplier</th>
                <th>Items / Units</th>
                <th>Grand Total</th>
                <th>Paid</th>
                <th>Balance</th>
                <th>Payment</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan="9"
                    className="empty"
                  >
                    Loading purchases...
                  </td>
                </tr>
              ) : purchases.length === 0 ? (
                <tr>
                  <td
                    colSpan="9"
                    className="empty"
                  >
                    No purchases found.
                  </td>
                </tr>
              ) : (
                purchases.map(
                  (purchase) => (
                    <tr key={purchase.id}>
                      <td>
                        <strong>
                          {purchase.purchaseNumber}
                        </strong>

                        <small>
                          {purchase.supplierInvoiceNumber ||
                            ""}
                        </small>
                      </td>

                      <td>
                        {formatDate(
                          purchase.purchaseDate,
                        )}
                      </td>

                      <td>
                        <strong>
                          {purchase.supplierName}
                        </strong>

                        <small>
                          {purchase.supplierPhone ||
                            ""}
                        </small>
                      </td>

                      <td>
                        {purchase.lineItems}
                        {" / "}
                        {purchase.totalUnits}
                      </td>

                      <td>
                        {formatCurrency(
                          purchase.grandTotal,
                        )}
                      </td>

                      <td>
                        {formatCurrency(
                          purchase.amountPaid,
                        )}
                      </td>

                      <td>
                        <strong
                          className={
                            purchase.balanceDue > 0
                              ? "purchase-balance-due"
                              : ""
                          }
                        >
                          {formatCurrency(
                            purchase.balanceDue,
                          )}
                        </strong>
                      </td>

                      <td className="payment-method">
                        {purchase.paymentMethod}
                      </td>

                      <td>
                        <button
                          type="button"
                          className="purchase-view-button"
                          onClick={() =>
                            onNavigate(
                              "supplierDetails",
                              {
                                supplierId:
                                  purchase.supplierId,
                              },
                            )
                          }
                        >
                          <Eye size={16} />
                        </button>
                      </td>
                    </tr>
                  ),
                )
              )}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}

export default Purchases;
