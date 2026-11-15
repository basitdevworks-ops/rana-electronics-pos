import {
  CalendarDays,
  CheckCircle2,
  Filter,
  Plus,
  ReceiptText,
  Trash2,
  WalletCards,
} from "lucide-react";

import {
  useEffect,
  useState,
} from "react";

import "./Expenses.css";

const periods = [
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
    id: "year",
    label: "This Year",
  },
  {
    id: "all",
    label: "All",
  },
  {
    id: "custom",
    label: "Custom",
  },
];

function money(value) {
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
    new Date(
      `${value}T12:00:00`,
    ),
  );
}

function Expenses() {
  const [amount, setAmount] =
    useState("");

  const [description, setDescription] =
    useState("");

  const [period, setPeriod] =
    useState("month");

  const [startDate, setStartDate] =
    useState("");

  const [endDate, setEndDate] =
    useState("");

  const [data, setData] =
    useState({
      rows: [],
      filteredTotal: 0,
      totals: {
        today: 0,
        week: 0,
        month: 0,
        year: 0,
        all: 0,
      },
      count: 0,
    });

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  async function loadExpenses(
    nextPeriod = period,
  ) {
    setLoading(true);
    setError("");

    try {
      const result =
        await window.electronAPI.expenses.listSimple({
          period: nextPeriod,
          startDate,
          endDate,
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setData(result.data);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load expenses.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadExpenses(period);
  }, [period]);

  async function addExpense() {
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const result =
        await window.electronAPI.expenses.createSimple({
          amount,
          description,
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setAmount("");
      setDescription("");

      setMessage(
        result.data.message,
      );

      await loadExpenses(period);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to add expense.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteExpense(id) {
    const approved =
      window.confirm(
        "Delete this expense entry?",
      );

    if (!approved) {
      return;
    }

    setMessage("");
    setError("");

    try {
      const result =
        await window.electronAPI.expenses.deleteSimple(
          id,
        );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setMessage(
        result.data.message,
      );

      await loadExpenses(period);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete expense.",
      );
    }
  }

  const summaryCards = [
    {
      label: "Today",
      value:
        data.totals.today,
    },
    {
      label: "This Week",
      value:
        data.totals.week,
    },
    {
      label: "This Month",
      value:
        data.totals.month,
    },
    {
      label: "This Year",
      value:
        data.totals.year,
    },
  ];

  return (
    <section className="expenses-page">
      <header className="expenses-header">
        <div>
          <p>EXPENSE TRACKER</p>

          <h1>Expenses</h1>

          <span>
            Enter only the amount and a short description.
            Todayâ€™s date is saved automatically.
          </span>
        </div>
      </header>

      {message && (
        <div className="expenses-message success">
          <CheckCircle2 size={17} />
          {message}
        </div>
      )}

      {error && (
        <div className="expenses-message error">
          {error}
        </div>
      )}

      <section className="expense-quick-add">
        <header>
          <div className="expense-quick-icon">
            <WalletCards size={23} />
          </div>

          <div>
            <h2>Add Expense</h2>

            <p>
              This amount will reduce Dashboard
              â€œCash After Expensesâ€.
            </p>
          </div>
        </header>

        <div className="expense-quick-form">
          <label className="expense-amount-field">
            <span>Amount *</span>

            <div>
              <strong>PKR</strong>

              <input
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                placeholder="Enter amount"
                onChange={(event) =>
                  setAmount(
                    event.target.value,
                  )
                }
              />
            </div>
          </label>

          <label className="expense-description-field">
            <span>Description *</span>

            <input
              value={description}
              placeholder="Example: electricity bill, tea, transport"
              onChange={(event) =>
                setDescription(
                  event.target.value,
                )
              }
              onKeyDown={(event) => {
                if (
                  event.key === "Enter"
                ) {
                  addExpense();
                }
              }}
            />
          </label>

          <button
            type="button"
            disabled={
              saving ||
              !amount ||
              !description.trim()
            }
            onClick={addExpense}
          >
            <Plus size={18} />

            {saving
              ? "Adding..."
              : "Add Expense"}
          </button>
        </div>

        <footer>
          <CalendarDays size={15} />
          Expense date:
          {" "}
          <strong>Today</strong>
        </footer>
      </section>

      <div className="expense-summary-grid">
        {summaryCards.map(
          (card) => (
            <article key={card.label}>
              <span>{card.label}</span>

              <strong>
                {money(card.value)}
              </strong>
            </article>
          ),
        )}
      </div>

      <section className="expense-history-card">
        <header>
          <div>
            <h2>Expense History</h2>

            <p>
              Select a period to track spending easily.
            </p>
          </div>

          <div className="expense-history-total">
            <span>
              Selected Period
            </span>

            <strong>
              {money(
                data.filteredTotal,
              )}
            </strong>
          </div>
        </header>

        <div className="expense-period-tabs">
          {periods.map((item) => (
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
              {item.label}
            </button>
          ))}
        </div>

        {period === "custom" && (
          <div className="expense-custom-filter">
            <Filter size={17} />

            <label>
              <span>From</span>

              <input
                type="date"
                value={startDate}
                onChange={(event) =>
                  setStartDate(
                    event.target.value,
                  )
                }
              />
            </label>

            <label>
              <span>To</span>

              <input
                type="date"
                value={endDate}
                onChange={(event) =>
                  setEndDate(
                    event.target.value,
                  )
                }
              />
            </label>

            <button
              type="button"
              onClick={() =>
                loadExpenses("custom")
              }
            >
              Apply Dates
            </button>
          </div>
        )}

        {loading ? (
          <div className="expenses-loading">
            Loading expenses...
          </div>
        ) : data.rows.length === 0 ? (
          <div className="expenses-empty">
            <ReceiptText size={34} />

            <strong>
              No expenses in this period
            </strong>

            <span>
              New expenses will appear here.
            </span>
          </div>
        ) : (
          <div className="expense-table-shell">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Amount</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {data.rows.map(
                  (expense) => (
                    <tr key={expense.id}>
                      <td>
                        {formatDate(
                          expense.expenseDate,
                        )}
                      </td>

                      <td>
                        <strong>
                          {expense.description}
                        </strong>

                        <span>
                          {expense.expenseNumber}
                        </span>
                      </td>

                      <td>
                        <strong className="expense-table-amount">
                          {money(
                            expense.amount,
                          )}
                        </strong>
                      </td>

                      <td>
                        <button
                          type="button"
                          className="expense-delete-button"
                          aria-label="Delete expense"
                          onClick={() =>
                            deleteExpense(
                              expense.id,
                            )
                          }
                        >
                          <Trash2 size={16} />
                          Delete
                        </button>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}

export default Expenses;
