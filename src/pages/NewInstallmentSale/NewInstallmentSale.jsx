import {
  ArrowLeft,
  Minus,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
} from "react";
import "./NewInstallmentSale.css";

function money(value) {
  return `PKR ${Number(value || 0).toLocaleString("en-PK", {
    maximumFractionDigits: 2,
  })}`;
}

const BANKS = [
  "Al-Falah",
  "Habib Metro",
  "Meezan Bank",
];

function localDateValue(date) {
  return [
    date.getFullYear(),
    String(
      date.getMonth() + 1,
    ).padStart(2, "0"),
    String(
      date.getDate(),
    ).padStart(2, "0"),
  ].join("-");
}

function defaultDueDate() {
  const today = new Date();
  const targetYear =
    today.getMonth() === 11
      ? today.getFullYear() + 1
      : today.getFullYear();
  const targetMonth =
    (today.getMonth() + 1) % 12;
  const lastDay =
    new Date(
      targetYear,
      targetMonth + 1,
      0,
    ).getDate();
  const targetDay =
    Math.min(
      today.getDate(),
      lastDay,
    );

  return localDateValue(
    new Date(
      targetYear,
      targetMonth,
      targetDay,
    ),
  );
}

function todayValue() {
  return localDateValue(
    new Date(),
  );
}

function NewInstallmentSale({ onNavigate }) {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerCnic, setCustomerCnic] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [guarantorName, setGuarantorName] = useState("");
  const [guarantorPhone, setGuarantorPhone] = useState("");
  const [guarantorCnic, setGuarantorCnic] = useState("");
  const [downPayment, setDownPayment] = useState("0");
  const [installmentCount, setInstallmentCount] = useState("12");
  const [frequency, setFrequency] = useState("monthly");
  const [firstDueDate, setFirstDueDate] = useState(defaultDueDate());
  const [downPaymentMethod, setDownPaymentMethod] = useState("cash");
  const [selectedBank, setSelectedBank] = useState("");
  const [downPaymentReference, setDownPaymentReference] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!search.trim()) {
      setResults([]);
      return undefined;
    }

    const timeout = setTimeout(async () => {
      setLoading(true);
      setError("");

      try {
        const result = await window.electronAPI.installments.searchProducts({
          search,
        });

        if (!result.success) throw new Error(result.message);
        setResults(result.data);
      } catch (searchError) {
        setError(searchError instanceof Error
          ? searchError.message
          : "Unable to search products.");
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => clearTimeout(timeout);
  }, [search]);

  const totalPrice = useMemo(
    () => cart.reduce(
      (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.quantity || 0),
      0,
    ),
    [cart],
  );

  const down = Math.max(0, Number(downPayment || 0));
  const financed = Math.max(0, totalPrice - down);
  const regular = Number(installmentCount || 0) > 0
    ? financed / Number(installmentCount)
    : 0;

  async function addProduct(product) {
    setError("");

    if (product.trackSerials === 1) {
      const serialResult = await window.electronAPI.installments
        .getAvailableSerials(product.id);

      if (!serialResult.success) {
        setError(serialResult.message);
        return;
      }

      if (serialResult.data.length === 0) {
        setError(`${product.name} has no available serial/IMEI units.`);
        return;
      }

      setCart((current) => [
        ...current,
        {
          ...product,
          productId: product.id,
          key: `${product.id}-${Date.now()}-${Math.random()}`,
          quantity: 1,
          unitPrice: product.installmentSalePrice || product.cashSalePrice,
          serials: serialResult.data,
          selectedSerial: "",
        },
      ]);
      return;
    }

    setCart((current) => {
      const existing = current.find((item) => item.productId === product.id);

      if (existing) {
        if (existing.quantity >= product.stockQuantity) {
          setError(`Only ${product.stockQuantity} unit(s) are available.`);
          return current;
        }

        return current.map((item) => item.key === existing.key
          ? { ...item, quantity: item.quantity + 1 }
          : item);
      }

      return [
        ...current,
        {
          ...product,
          productId: product.id,
          key: String(product.id),
          quantity: 1,
          unitPrice: product.installmentSalePrice || product.cashSalePrice,
          serials: [],
          selectedSerial: "",
        },
      ];
    });
  }

  function updateItem(key, updates) {
    setCart((current) => current.map((item) => item.key === key
      ? { ...item, ...updates }
      : item));
  }

  function removeItem(key) {
    setCart((current) => current.filter((item) => item.key !== key));
  }

  async function submit() {
    setSaving(true);
    setError("");

    try {
      if (
        down > 0 &&
        downPaymentMethod ===
          "bank_transfer" &&
        !selectedBank
      ) {
        throw new Error(
          "Select the bank where the down payment was received.",
        );
      }

      const result = await window.electronAPI.installments.create({
        customerName,
        customerPhone,
        customerCnic,
        customerAddress,
        guarantorName,
        guarantorPhone,
        guarantorCnic,
        downPayment: down,
        installmentCount,
        frequency,
        firstDueDate,
        downPaymentMethod,
        downPaymentBank:
          selectedBank,
        downPaymentReference,
        notes,
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          serialNumbers: item.trackSerials === 1
            ? [item.selectedSerial].filter(Boolean)
            : [],
        })),
      });

      if (!result.success) throw new Error(result.message);

      onNavigate("installmentCustomerDetails", {
        accountId: result.data.accountId,
        successMessage: `${result.data.accountNumber}: ${result.data.message}`,
      });
    } catch (saveError) {
      setError(saveError instanceof Error
        ? saveError.message
        : "Unable to create installment sale.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="new-installment-page">
      <header className="new-installment-header">
        <div>
          <p>INSTALLMENT SALE</p>
          <h1>New Installment Sale</h1>
          <span>Create customer account, finance plan and due schedule.</span>
        </div>

        <button type="button" onClick={() => onNavigate("installments")}>
          <ArrowLeft size={17} />
          Back
        </button>
      </header>

      {error && <div className="new-installment-error">{error}</div>}

      <div className="new-installment-layout">
        <div className="new-installment-main">
          <section className="installment-card">
            <header><h2>Customer Details</h2></header>

            <div className="installment-form-grid">
              <label>
                <span>Customer Name *</span>
                <input value={customerName} onChange={(event) => setCustomerName(event.target.value)} />
              </label>

              <label>
                <span>Phone *</span>
                <input value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} />
              </label>

              <label>
                <span>CNIC *</span>
                <input value={customerCnic} onChange={(event) => setCustomerCnic(event.target.value)} />
              </label>

              <label className="wide">
                <span>Address *</span>
                <textarea value={customerAddress} onChange={(event) => setCustomerAddress(event.target.value)} />
              </label>
            </div>
          </section>

          <section className="installment-card">
            <header><h2>Guarantor Details</h2></header>

            <div className="installment-form-grid">
              <label>
                <span>Guarantor Name</span>
                <input value={guarantorName} onChange={(event) => setGuarantorName(event.target.value)} />
              </label>

              <label>
                <span>Guarantor Phone</span>
                <input value={guarantorPhone} onChange={(event) => setGuarantorPhone(event.target.value)} />
              </label>

              <label>
                <span>Guarantor CNIC</span>
                <input value={guarantorCnic} onChange={(event) => setGuarantorCnic(event.target.value)} />
              </label>
            </div>
          </section>

          <section className="installment-card">
            <header><h2>Add Products</h2></header>

            <label className="installment-product-search">
              <Search size={18} />
              <input
                value={search}
                placeholder="Search product name, code, barcode or model..."
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>

            <div className="installment-results">
              {!search.trim() ? (
                <div className="installment-empty">Search to add products.</div>
              ) : loading ? (
                <div className="installment-empty">Searching products...</div>
              ) : results.length === 0 ? (
                <div className="installment-empty">No products found.</div>
              ) : (
                results.map((product) => (
                  <article key={product.id}>
                    <div>
                      <strong>{product.name}</strong>
                      <span>{product.productCode} | Stock: {product.stockQuantity}</span>
                    </div>

                    <div>
                      <strong>{money(product.installmentSalePrice || product.cashSalePrice)}</strong>
                      <button type="button" onClick={() => addProduct(product)}>
                        <Plus size={16} />
                        Add
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>

          <section className="installment-card">
            <header><h2>Selected Products</h2></header>

            <div className="installment-cart">
              {cart.length === 0 ? (
                <div className="installment-empty">No products selected.</div>
              ) : (
                cart.map((item) => (
                  <article key={item.key}>
                    <div className="installment-item-top">
                      <div>
                        <strong>{item.name}</strong>
                        <span>{item.productCode}</span>
                      </div>

                      <button type="button" onClick={() => removeItem(item.key)}>
                        <Trash2 size={16} />
                      </button>
                    </div>

                    {item.trackSerials === 1 && (
                      <label className="serial-field">
                        <span>Serial / IMEI</span>
                        <select
                          value={item.selectedSerial}
                          onChange={(event) => updateItem(item.key, {
                            selectedSerial: event.target.value,
                          })}
                        >
                          <option value="">Select serial</option>
                          {item.serials.map((serial) => (
                            <option key={serial.id} value={serial.serialNumber}>
                              {serial.serialNumber}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    <div className="installment-item-controls">
                      {item.trackSerials === 1 ? (
                        <div className="fixed-qty">Qty 1</div>
                      ) : (
                        <div className="qty-control">
                          <button
                            type="button"
                            onClick={() => updateItem(item.key, {
                              quantity: Math.max(1, item.quantity - 1),
                            })}
                          >
                            <Minus size={14} />
                          </button>

                          <input
                            type="number"
                            min="1"
                            max={item.stockQuantity}
                            value={item.quantity}
                            onChange={(event) => updateItem(item.key, {
                              quantity: Math.max(
                                1,
                                Math.min(
                                  Number(event.target.value || 1),
                                  item.stockQuantity,
                                ),
                              ),
                            })}
                          />

                          <button
                            type="button"
                            onClick={() => updateItem(item.key, {
                              quantity: Math.min(
                                item.stockQuantity,
                                item.quantity + 1,
                              ),
                            })}
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      )}

                      <label>
                        <span>Installment Price</span>
                        <input
                          type="number"
                          min="0"
                          value={item.unitPrice}
                          onChange={(event) => updateItem(item.key, {
                            unitPrice: Math.max(0, Number(event.target.value || 0)),
                          })}
                        />
                      </label>

                      <strong>{money(item.unitPrice * item.quantity)}</strong>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>

        <aside className="installment-finance-sidebar">
          <section className="installment-card">
            <header><h2>Finance Plan</h2></header>

            <div className="finance-form">
              <label>
                <span>Down Payment</span>
                <input type="number" min="0" value={downPayment} onChange={(event) => setDownPayment(event.target.value)} />
              </label>

              <label>
                <span>Installments</span>
                <input type="number" min="1" value={installmentCount} onChange={(event) => setInstallmentCount(event.target.value)} />
              </label>

              <label>
                <span>Frequency</span>
                <select
                  value={frequency}
                  onChange={(event) =>
                    setFrequency(
                      event.target.value,
                    )
                  }
                >
                  <option value="monthly">
                    Monthly
                  </option>
                  <option value="weekly">
                    Weekly
                  </option>
                </select>
              </label>

              <label className="first-due-field">
                <span>First Payment Date</span>

                <div className="first-due-input-row">
                  <input
                    type="date"
                    min={todayValue()}
                    value={firstDueDate}
                    onChange={(event) =>
                      setFirstDueDate(
                        event.target.value,
                      )
                    }
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setFirstDueDate(
                        defaultDueDate(),
                      )
                    }
                  >
                    One Month
                  </button>
                </div>

                <small>
                  Default is one month from today.
                  You can select another date.
                </small>
              </label>

              <label>
                <span>Down Payment Method</span>
                <select
                  value={downPaymentMethod}
                  onChange={(event) => {
                    const nextMethod =
                      event.target.value;

                    setDownPaymentMethod(
                      nextMethod,
                    );

                    if (
                      nextMethod !==
                      "bank_transfer"
                    ) {
                      setSelectedBank("");
                    }
                  }}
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

              {downPaymentMethod ===
                "bank_transfer" && (
                <div className="installment-bank-selector wide">
                  <span>
                    Select Bank *
                  </span>

                  <div className="installment-bank-options">
                    {BANKS.map(
                      (bank) => (
                        <button
                          key={bank}
                          type="button"
                          className={
                            selectedBank ===
                            bank
                              ? "active"
                              : ""
                          }
                          onClick={() =>
                            setSelectedBank(
                              bank,
                            )
                          }
                        >
                          {bank}
                        </button>
                      ),
                    )}
                  </div>

                  <label>
                    <span>
                      Transaction Reference
                    </span>

                    <input
                      value={
                        downPaymentReference
                      }
                      placeholder="Optional bank transaction reference"
                      onChange={(event) =>
                        setDownPaymentReference(
                          event.target.value,
                        )
                      }
                    />
                  </label>
                </div>
              )}

              <label className="wide">
                <span>Notes</span>
                <textarea
                  value={notes}
                  onChange={(event) =>
                    setNotes(
                      event.target.value,
                    )
                  }
                />
              </label>
            </div>

            <div className="finance-summary">
              <div><span>Total Price</span><strong>{money(totalPrice)}</strong></div>
              <div><span>Down Payment</span><strong>{money(down)}</strong></div>
              <div><span>Financed Amount</span><strong>{money(financed)}</strong></div>
              <div className="grand"><span>Estimated Installment</span><strong>{money(regular)}</strong></div>
            </div>

            <button
              type="button"
              className="create-account-button"
              disabled={saving || cart.length === 0}
              onClick={submit}
            >
              {saving ? "Creating Account..." : "Create Installment Sale"}
            </button>
          </section>
        </aside>
      </div>
    </section>
  );
}

export default NewInstallmentSale;
