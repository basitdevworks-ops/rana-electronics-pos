import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Plus,
  Printer,
  Search,
  WalletCards,
} from "lucide-react";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import ReceiptPreviewModal from "../../components/ReceiptPreviewModal/ReceiptPreviewModal";

import "./Installments.css";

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

function localToday() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(
    now.getMonth() + 1,
  ).padStart(2, "0");
  const day = String(
    now.getDate(),
  ).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getVisualStatus(account) {
  if (account.status === "completed") {
    return "completed";
  }

  if (
    account.status === "overdue" ||
    Number(account.overdueInstallments || 0) > 0
  ) {
    return "overdue";
  }

  if (
    account.nextDueDate === localToday()
  ) {
    return "due";
  }

  return "active";
}

function ordinal(value) {
  const number =
    Number(value || 0);

  if (number <= 0) {
    return "";
  }

  const mod100 =
    number % 100;

  if (
    mod100 >= 11 &&
    mod100 <= 13
  ) {
    return `${number}th`;
  }

  const suffixes = {
    1: "st",
    2: "nd",
    3: "rd",
  };

  return `${number}${suffixes[number % 10] || "th"}`;
}

function nextInstallmentStatus(
  account,
  visualStatus,
) {
  if (visualStatus === "completed") {
    return "Account Completed";
  }

  const number =
    Number(
      account.nextInstallmentNumber ||
      account.paidInstallments + 1,
    );

  const prefix =
    `${ordinal(number)} Installment`;

  if (visualStatus === "due") {
    return `${prefix} Due Today`;
  }

  if (visualStatus === "overdue") {
    return `${prefix} Late`;
  }

  return `${prefix} Upcoming`;
}

function paidInstallmentStatus(account) {
  const number =
    Number(
      account.lastPaidInstallmentNumber ||
      account.paidInstallments ||
      0,
    );

  if (number <= 0) {
    return "";
  }

  return `${ordinal(number)} Installment Paid`;
}

function Installments({
  onNavigate,
  pageContext,
}) {
  const [accounts, setAccounts] =
    useState([]);

  const [summary, setSummary] =
    useState({});

  const [search, setSearch] =
    useState("");

  const [status, setStatus] =
    useState("all");

  const [loading, setLoading] =
    useState(true);

  const [message] = useState(
    pageContext?.successMessage || "",
  );

  const [error, setError] =
    useState("");

  const [receiptPreview, setReceiptPreview] =
    useState(null);

  const [previewAction, setPreviewAction] =
    useState("");

  const load = useCallback(
    async () => {
      setLoading(true);
      setError("");

      try {
        const result =
          await window.electronAPI.installments.list({
            search,
            status,
          });

        if (!result.success) {
          throw new Error(
            result.message,
          );
        }

        setAccounts(
          result.data.accounts,
        );

        setSummary(
          result.data.summary,
        );
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load installments.",
        );
      } finally {
        setLoading(false);
      }
    },
    [search, status],
  );

  useEffect(() => {
    const timeout = setTimeout(
      load,
      250,
    );

    return () =>
      clearTimeout(timeout);
  }, [load]);


  async function openLateCustomersReport() {
    setPreviewAction("loading");
    setError("");

    try {
      const result =
        await window.electronAPI.installments.getLateCustomersReportPreview();

      if (!result.success) {
        throw new Error(result.message);
      }

      setReceiptPreview({
        ...result.data,
        kind: "late-customers",
        title: "Late Installment Customers",
      });
    } catch (reportError) {
      setError(
        reportError instanceof Error
          ? reportError.message
          : "Unable to open the late customers report.",
      );
    } finally {
      setPreviewAction("");
    }
  }

  async function printLateCustomersReport() {
    if (!receiptPreview) {
      return;
    }

    setPreviewAction("print");
    setError("");

    try {
      const result =
        await window.electronAPI.installments.printLateCustomersReport();

      if (!result.success) {
        throw new Error(result.message);
      }
    } catch (printError) {
      setError(
        printError instanceof Error
          ? printError.message
          : "Unable to print the late customers report.",
      );
    } finally {
      setPreviewAction("");
    }
  }

  async function saveLateCustomersReportPdf() {
    if (!receiptPreview) {
      return;
    }

    setPreviewAction("pdf");
    setError("");

    try {
      const result =
        await window.electronAPI.installments.saveLateCustomersReportPdf();

      if (!result.success) {
        throw new Error(result.message);
      }
    } catch (pdfError) {
      setError(
        pdfError instanceof Error
          ? pdfError.message
          : "Unable to save the late customers report.",
      );
    } finally {
      setPreviewAction("");
    }
  }

  return (
    <section className="installments-page">
      <header className="installments-header">
        <div>
          <p>INSTALLMENT MANAGEMENT</p>

          <h1>Installments</h1>

          <span>
            Track remaining balances, payment dates and customer accounts.
          </span>
        </div>

        <div className="installments-header-actions">
          <button
            type="button"
            className="late-customers-print"
            disabled={
              Boolean(previewAction) ||
              Number(summary.overdueAccounts || 0) === 0
            }
            onClick={openLateCustomersReport}
          >
            <Printer size={18} />
            Print Late Customers
          </button>

          <button
            type="button"
            className="new-installment-sale"
            onClick={() =>
              onNavigate(
                "newInstallmentSale",
              )
            }
          >
            <Plus size={18} />
            New Installment Sale
          </button>
        </div>
      </header>

      {message && (
        <div className="installment-message success">
          {message}
        </div>
      )}

      {error && (
        <div className="installment-message error">
          {error}
        </div>
      )}

      <div className="installment-summary">
        <article>
          <WalletCards size={21} />

          <div>
            <span>Remaining Balance</span>

            <strong>
              {money(
                summary.outstandingBalance,
              )}
            </strong>
          </div>
        </article>

        <article className="due-summary-card">
          <div>
            <span>Due Today</span>

            <strong>
              {money(summary.dueToday)}
            </strong>
          </div>
        </article>

        <article className="danger">
          <AlertTriangle size={21} />

          <div>
            <span>Late Accounts</span>

            <strong>
              {summary.overdueAccounts || 0}
            </strong>

            <small>
              {money(summary.overdueAmount)}
            </small>
          </div>
        </article>

        <article className="completed-summary-card">
          <CheckCircle2 size={21} />

          <div>
            <span>Completed Accounts</span>

            <strong>
              {summary.completedAccounts || 0}
            </strong>
          </div>
        </article>
      </div>

      <section className="installment-panel">
        <header>
          <label>
            <Search size={18} />

            <input
              value={search}
              placeholder="Search account, invoice, name, phone, CNIC or address..."
              onChange={(event) =>
                setSearch(
                  event.target.value,
                )
              }
            />
          </label>

          <select
            value={status}
            onChange={(event) =>
              setStatus(
                event.target.value,
              )
            }
          >
            <option value="all">
              All Accounts
            </option>

            <option value="active">
              Active Accounts
            </option>

            <option value="overdue">
              Late Accounts
            </option>

            <option value="completed">
              Completed Accounts
            </option>
          </select>
        </header>

        <div className="installment-status-help">
          <span className="blue">Upcoming</span>
          <span className="orange">Due Today</span>
          <span className="red">Payment Late</span>
          <span className="green">Paid / Completed</span>
        </div>

        <div className="installment-table-shell">
          <table>
            <thead>
              <tr>
                <th>Account</th>
                <th>Customer</th>
                <th>Products</th>
                <th>Total</th>
                <th>Remaining Balance</th>
                <th>Next Due</th>
                <th>Progress</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan="9"
                    className="empty"
                  >
                    Loading accounts...
                  </td>
                </tr>
              ) : accounts.length === 0 ? (
                <tr>
                  <td
                    colSpan="9"
                    className="empty"
                  >
                    No installment accounts found.
                  </td>
                </tr>
              ) : (
                accounts.map((account) => {
                  const visualStatus =
                    getVisualStatus(account);

                  const paidStatus =
                    paidInstallmentStatus(
                      account,
                    );

                  const nextStatus =
                    nextInstallmentStatus(
                      account,
                      visualStatus,
                    );

                  return (
                    <tr
                      key={account.id}
                      className={`installment-account-row ${visualStatus}`}
                    >
                      <td>
                        <strong>
                          {account.accountNumber}
                        </strong>

                        <small>
                          {account.invoiceNumber}
                        </small>
                      </td>

                      <td>
                        <strong>
                          {account.customerName}
                        </strong>

                        <small>
                          {account.customerPhone}
                        </small>

                        {account.customerAddress && (
                          <small className="customer-address">
                            {account.customerAddress}
                          </small>
                        )}
                      </td>

                      <td>
                        {account.products || "-"}
                      </td>

                      <td>
                        {money(
                          account.totalPrice,
                        )}
                      </td>

                      <td>
                        {money(
                          account.outstandingBalance,
                        )}
                      </td>

                      <td>
                        <strong>
                          {account.nextDueDate
                            ? date(
                                account.nextDueDate,
                              )
                            : "Completed"}
                        </strong>

                        {visualStatus !==
                          "completed" && (
                          <small>
                            {ordinal(
                              account.nextInstallmentNumber ||
                              account.paidInstallments + 1,
                            )}
                            {" Installment"}
                          </small>
                        )}
                      </td>

                      <td>
                        {account.paidInstallments}
                        {" / "}
                        {account.installmentCount}
                      </td>

                      <td>
                        <div className="account-status-stack">
                          {paidStatus && (
                            <span className="account-status paid">
                              {paidStatus}
                            </span>
                          )}

                          <span
                            className={`account-status ${visualStatus}`}
                          >
                            {nextStatus}
                          </span>
                        </div>
                      </td>

                      <td>
                        <div className="account-actions">
                          <button
                            type="button"
                            title="View details"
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
                            <Eye size={16} />
                          </button>

                          {visualStatus !==
                            "completed" && (
                            <button
                              type="button"
                              className="pay"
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
                              Add Payment
                            </button>
                          )}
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

      <ReceiptPreviewModal
        preview={receiptPreview}
        busyAction={previewAction}
        onClose={() =>
          setReceiptPreview(null)
        }
        onPrint={printLateCustomersReport}
        onSavePdf={saveLateCustomersReportPdf}
      />
    </section>
  );
}

export default Installments;
