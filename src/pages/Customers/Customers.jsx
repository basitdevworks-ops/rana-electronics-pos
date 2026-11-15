import {
  Edit3,
  Eye,
  Plus,
  Power,
  PowerOff,
  Search,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useState,
} from "react";
import "./Customers.css";

const emptyForm = {
  id: null,
  fullName: "",
  phone: "",
  cnic: "",
  address: "",
  notes: "",
};

function formatCurrency(value) {
  return `PKR ${Number(value || 0).toLocaleString(
    "en-PK",
    {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    },
  )}`;
}

function Customers({
  onNavigate,
  pageContext,
}) {
  const [customers, setCustomers] =
    useState([]);

  const [summary, setSummary] =
    useState({
      totalCustomers: 0,
      activeCustomers: 0,
      inactiveCustomers: 0,
      customerSalesValue: 0,
    });

  const [search, setSearch] =
    useState("");

  const [status, setStatus] =
    useState("active");

  const [form, setForm] =
    useState(emptyForm);

  const [showForm, setShowForm] =
    useState(false);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [message, setMessage] =
    useState(
      pageContext?.successMessage || "",
    );

  const [error, setError] =
    useState("");

  const loadCustomers = useCallback(
    async () => {
      setLoading(true);
      setError("");

      try {
        const result =
          await window.electronAPI.customers.list({
            search,
            status,
          });

        if (!result.success) {
          throw new Error(
            result.message,
          );
        }

        setCustomers(
          result.data.customers,
        );

        setSummary(
          result.data.summary,
        );
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load customers.",
        );
      } finally {
        setLoading(false);
      }
    },
    [search, status],
  );

  useEffect(() => {
    const timeout = setTimeout(
      loadCustomers,
      250,
    );

    return () => clearTimeout(timeout);
  }, [loadCustomers]);

  function openNewCustomer() {
    setForm(emptyForm);
    setError("");
    setShowForm(true);
  }

  function openEditCustomer(customer) {
    setForm({
      id: customer.id,
      fullName:
        customer.fullName || "",
      phone: customer.phone || "",
      cnic: customer.cnic || "",
      address:
        customer.address || "",
      notes: customer.notes || "",
    });

    setError("");
    setShowForm(true);
  }

  function updateField(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function saveCustomer(event) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const result = form.id
        ? await window.electronAPI.customers.update(
            form,
          )
        : await window.electronAPI.customers.create(
            form,
          );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setMessage(
        result.data.message,
      );

      setShowForm(false);
      setForm(emptyForm);

      await loadCustomers();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save customer.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleCustomer(customer) {
    const result =
      await window.electronAPI.customers.setActive(
        customer.id,
        !customer.isActive,
      );

    if (!result.success) {
      setError(result.message);
      return;
    }

    setMessage(
      result.data.message,
    );

    await loadCustomers();
  }

  return (
    <section className="customers-page">
      <header className="customers-header">
        <div>
          <p className="customers-eyebrow">
            Customer Management
          </p>

          <h1>Customers</h1>

          <span>
            Manage customer profiles, purchases and returns.
          </span>
        </div>

        <button
          type="button"
          className="customers-add-button"
          onClick={openNewCustomer}
        >
          <Plus size={18} />
          Add Customer
        </button>
      </header>

      {message && (
        <div className="customers-message success">
          {message}
        </div>
      )}

      {error && (
        <div className="customers-message error">
          {error}
        </div>
      )}

      <div className="customers-summary-grid">
        <article>
          <UsersRound size={21} />

          <div>
            <span>Total Customers</span>
            <strong>
              {summary.totalCustomers}
            </strong>
          </div>
        </article>

        <article>
          <UserRound size={21} />

          <div>
            <span>Active Customers</span>
            <strong>
              {summary.activeCustomers}
            </strong>
          </div>
        </article>

        <article>
          <PowerOff size={21} />

          <div>
            <span>Inactive Customers</span>
            <strong>
              {summary.inactiveCustomers}
            </strong>
          </div>
        </article>

        <article>
          <div>
            <span>Customer Sales Value</span>
            <strong>
              {formatCurrency(
                summary.customerSalesValue,
              )}
            </strong>
          </div>
        </article>
      </div>

      <section className="customers-panel">
        <header className="customers-panel-header">
          <label className="customers-search">
            <Search size={18} />

            <input
              type="search"
              value={search}
              placeholder="Search name, phone, CNIC or address..."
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
            <option value="active">
              Active Customers
            </option>

            <option value="inactive">
              Inactive Customers
            </option>

            <option value="all">
              All Customers
            </option>
          </select>
        </header>

        <div className="customers-table-shell">
          <table className="customers-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>CNIC</th>
                <th>Sales</th>
                <th>Total Spent</th>
                <th>Returned</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan="8"
                    className="customers-empty"
                  >
                    Loading customers...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td
                    colSpan="8"
                    className="customers-empty"
                  >
                    No customers found.
                  </td>
                </tr>
              ) : (
                customers.map(
                  (customer) => (
                    <tr key={customer.id}>
                      <td>
                        <strong>
                          {customer.fullName}
                        </strong>

                        <small>
                          {customer.address ||
                            "No address"}
                        </small>
                      </td>

                      <td>
                        {customer.phone ||
                          "-"}
                      </td>

                      <td>
                        {customer.cnic ||
                          "-"}
                      </td>

                      <td>
                        {customer.totalSales}
                      </td>

                      <td>
                        {formatCurrency(
                          customer.totalSpent,
                        )}
                      </td>

                      <td>
                        {formatCurrency(
                          customer.totalReturned,
                        )}
                      </td>

                      <td>
                        <span
                          className={
                            customer.isActive
                              ? "customer-status active"
                              : "customer-status inactive"
                          }
                        >
                          {customer.isActive
                            ? "Active"
                            : "Inactive"}
                        </span>
                      </td>

                      <td>
                        <div className="customer-actions">
                          <button
                            type="button"
                            title="View customer"
                            onClick={() =>
                              onNavigate(
                                "customerDetails",
                                {
                                  customerId:
                                    customer.id,
                                },
                              )
                            }
                          >
                            <Eye size={16} />
                          </button>

                          <button
                            type="button"
                            title="Edit customer"
                            onClick={() =>
                              openEditCustomer(
                                customer,
                              )
                            }
                          >
                            <Edit3 size={16} />
                          </button>

                          <button
                            type="button"
                            title={
                              customer.isActive
                                ? "Deactivate customer"
                                : "Activate customer"
                            }
                            onClick={() =>
                              toggleCustomer(
                                customer,
                              )
                            }
                          >
                            {customer.isActive ? (
                              <PowerOff size={16} />
                            ) : (
                              <Power size={16} />
                            )}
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

      {showForm && (
        <div className="customer-modal-backdrop">
          <form
            className="customer-modal"
            onSubmit={saveCustomer}
          >
            <header className="customer-modal-header">
              <div>
                <p>Customer Record</p>

                <h2>
                  {form.id
                    ? "Edit Customer"
                    : "Add Customer"}
                </h2>
              </div>

              <button
                type="button"
                onClick={() =>
                  setShowForm(false)
                }
              >
                <X size={20} />
              </button>
            </header>

            <div className="customer-form-grid">
              <label>
                <span>Full Name *</span>

                <input
                  required
                  value={form.fullName}
                  onChange={(event) =>
                    updateField(
                      "fullName",
                      event.target.value,
                    )
                  }
                />
              </label>

              <label>
                <span>Phone</span>

                <input
                  value={form.phone}
                  onChange={(event) =>
                    updateField(
                      "phone",
                      event.target.value,
                    )
                  }
                />
              </label>

              <label>
                <span>CNIC</span>

                <input
                  value={form.cnic}
                  onChange={(event) =>
                    updateField(
                      "cnic",
                      event.target.value,
                    )
                  }
                />
              </label>

              <label className="customer-wide-field">
                <span>Address</span>

                <textarea
                  value={form.address}
                  onChange={(event) =>
                    updateField(
                      "address",
                      event.target.value,
                    )
                  }
                />
              </label>

              <label className="customer-wide-field">
                <span>Notes</span>

                <textarea
                  value={form.notes}
                  onChange={(event) =>
                    updateField(
                      "notes",
                      event.target.value,
                    )
                  }
                />
              </label>
            </div>

            <footer className="customer-modal-actions">
              <button
                type="button"
                className="customer-cancel-button"
                onClick={() =>
                  setShowForm(false)
                }
              >
                Cancel
              </button>

              <button
                type="submit"
                className="customer-save-button"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : "Save Customer"}
              </button>
            </footer>
          </form>
        </div>
      )}
    </section>
  );
}

export default Customers;
