import {
  ArrowLeft,
  CreditCard,
  PackagePlus,
  Search,
  Trash2,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
} from "react";
import "./PurchaseForm.css";

function formatCurrency(value) {
  return `PKR ${Number(value || 0).toLocaleString(
    "en-PK",
    {
      maximumFractionDigits: 2,
    },
  )}`;
}

function getToday() {
  return new Date()
    .toISOString()
    .slice(0, 10);
}

function PurchaseForm({
  onNavigate,
}) {
  const [suppliers, setSuppliers] =
    useState([]);

  const [supplierId, setSupplierId] =
    useState("");

  const [
    supplierInvoiceNumber,
    setSupplierInvoiceNumber,
  ] = useState("");

  const [purchaseDate, setPurchaseDate] =
    useState(getToday());

  const [search, setSearch] =
    useState("");

  const [results, setResults] =
    useState([]);

  const [cart, setCart] =
    useState([]);

  const [discount, setDiscount] =
    useState("0");

  const [
    transportCharges,
    setTransportCharges,
  ] = useState("0");

  const [amountPaid, setAmountPaid] =
    useState("0");

  const [paymentMethod, setPaymentMethod] =
    useState("cash");

  const [notes, setNotes] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState("");

  useEffect(() => {
    async function loadSuppliers() {
      const result =
        await window.electronAPI.suppliers.list({
          status: "active",
        });

      if (result.success) {
        setSuppliers(
          result.data.suppliers,
        );
      } else {
        setError(result.message);
      }
    }

    loadSuppliers();
  }, []);

  useEffect(() => {
    if (!search.trim()) {
      setResults([]);
      return undefined;
    }

    const timeout = setTimeout(
      async () => {
        setLoading(true);
        setError("");

        try {
          const result =
            await window.electronAPI.purchases.searchProducts({
              search,
            });

          if (!result.success) {
            throw new Error(
              result.message,
            );
          }

          setResults(result.data);
        } catch (searchError) {
          setError(
            searchError instanceof Error
              ? searchError.message
              : "Unable to search products.",
          );
        } finally {
          setLoading(false);
        }
      },
      250,
    );

    return () => clearTimeout(timeout);
  }, [search]);

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum +
          Number(item.quantity || 0) *
            Number(item.unitCost || 0),
        0,
      ),
    [cart],
  );

  const grandTotal =
    Math.max(
      0,
      subtotal -
        Number(discount || 0) +
        Number(
          transportCharges || 0,
        ),
    );

  const balanceDue =
    Math.max(
      0,
      grandTotal -
        Number(amountPaid || 0),
    );

  function addProduct(product) {
    setCart((current) => {
      const existing =
        current.find(
          (item) =>
            item.productId ===
            product.id,
        );

      if (existing) {
        return current.map(
          (item) =>
            item.productId ===
            product.id
              ? {
                  ...item,
                  quantity:
                    item.quantity + 1,
                }
              : item,
        );
      }

      return [
        ...current,
        {
          productId: product.id,
          productCode:
            product.productCode,
          name: product.name,
          model: product.model,
          trackSerials:
            product.trackSerials,
          quantity: 1,
          unitCost:
            product.purchasePrice || 0,
          serialText: "",
        },
      ];
    });
  }

  function updateItem(
    productId,
    changes,
  ) {
    setCart((current) =>
      current.map((item) =>
        item.productId === productId
          ? {
              ...item,
              ...changes,
            }
          : item,
      ),
    );
  }

  function removeItem(productId) {
    setCart((current) =>
      current.filter(
        (item) =>
          item.productId !== productId,
      ),
    );
  }

  async function savePurchase() {
    setSaving(true);
    setError("");

    try {
      const result =
        await window.electronAPI.purchases.create({
          supplierId,
          supplierInvoiceNumber,
          purchaseDate,
          discount,
          transportCharges,
          amountPaid,
          paymentMethod,
          notes,

          items: cart.map(
            (item) => ({
              productId:
                item.productId,
              quantity:
                item.quantity,
              unitCost:
                item.unitCost,
              serialNumbers:
                item.trackSerials === 1
                  ? item.serialText
                      .split(/\r?\n|,/)
                      .map((value) =>
                        value.trim(),
                      )
                      .filter(Boolean)
                  : [],
            }),
          ),
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      onNavigate(
        "purchases",
        {
          successMessage:
            `${result.data.purchaseNumber}: ${result.data.message}`,
        },
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save purchase.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="purchase-form-page">
      <header className="purchase-form-header">
        <div>
          <p>STOCK PURCHASE</p>
          <h1>New Purchase</h1>
          <span>
            Add supplier invoice, purchase items and stock.
          </span>
        </div>

        <button
          type="button"
          onClick={() =>
            onNavigate("purchases")
          }
        >
          <ArrowLeft size={17} />
          Back
        </button>
      </header>

      {error && (
        <div className="purchase-form-error">
          {error}
        </div>
      )}

      <div className="purchase-form-layout">
        <div className="purchase-form-main">
          <section className="purchase-card">
            <header>
              <h2>Purchase Information</h2>
            </header>

            <div className="purchase-fields">
              <label>
                <span>Supplier *</span>

                <select
                  value={supplierId}
                  onChange={(event) =>
                    setSupplierId(
                      event.target.value,
                    )
                  }
                >
                  <option value="">
                    Select supplier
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
              </label>

              <label>
                <span>Purchase Date</span>

                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(event) =>
                    setPurchaseDate(
                      event.target.value,
                    )
                  }
                />
              </label>

              <label>
                <span>
                  Supplier Invoice Number
                </span>

                <input
                  value={
                    supplierInvoiceNumber
                  }
                  onChange={(event) =>
                    setSupplierInvoiceNumber(
                      event.target.value,
                    )
                  }
                />
              </label>
            </div>
          </section>

          <section className="purchase-card">
            <header>
              <h2>Add Products</h2>
            </header>

            <label className="purchase-search">
              <Search size={18} />

              <input
                value={search}
                placeholder="Search product name, code, barcode or model..."
                onChange={(event) =>
                  setSearch(
                    event.target.value,
                  )
                }
              />
            </label>

            <div className="purchase-results">
              {!search.trim() ? (
                <div className="purchase-empty">
                  Search to add products.
                </div>
              ) : loading ? (
                <div className="purchase-empty">
                  Searching products...
                </div>
              ) : results.length === 0 ? (
                <div className="purchase-empty">
                  No products found.
                </div>
              ) : (
                results.map(
                  (product) => (
                    <article key={product.id}>
                      <div>
                        <strong>
                          {product.name}
                        </strong>

                        <span>
                          {product.productCode}
                          {" â€¢ "}
                          Current stock:{" "}
                          {product.stockQuantity}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          addProduct(product)
                        }
                      >
                        <PackagePlus size={16} />
                        Add
                      </button>
                    </article>
                  ),
                )
              )}
            </div>
          </section>

          <section className="purchase-card">
            <header>
              <h2>Purchase Items</h2>
            </header>

            <div className="purchase-cart">
              {cart.length === 0 ? (
                <div className="purchase-empty">
                  No products selected.
                </div>
              ) : (
                cart.map((item) => (
                  <article key={item.productId}>
                    <div className="purchase-item-top">
                      <div>
                        <strong>
                          {item.name}
                        </strong>

                        <span>
                          {item.productCode}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          removeItem(
                            item.productId,
                          )
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <div className="purchase-item-grid">
                      <label>
                        <span>Quantity</span>

                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(event) =>
                            updateItem(
                              item.productId,
                              {
                                quantity:
                                  Math.max(
                                    1,
                                    Number(
                                      event.target.value ||
                                        1,
                                    ),
                                  ),
                              },
                            )
                          }
                        />
                      </label>

                      <label>
                        <span>Unit Cost</span>

                        <input
                          type="number"
                          min="0"
                          value={item.unitCost}
                          onChange={(event) =>
                            updateItem(
                              item.productId,
                              {
                                unitCost:
                                  Math.max(
                                    0,
                                    Number(
                                      event.target.value ||
                                        0,
                                    ),
                                  ),
                              },
                            )
                          }
                        />
                      </label>

                      <div>
                        <span>Line Total</span>

                        <strong>
                          {formatCurrency(
                            item.quantity *
                              item.unitCost,
                          )}
                        </strong>
                      </div>
                    </div>

                    {item.trackSerials === 1 && (
                      <label className="purchase-serials">
                        <span>
                          Serial / IMEI values
                          â€” one per line or comma separated
                        </span>

                        <textarea
                          value={item.serialText}
                          onChange={(event) =>
                            updateItem(
                              item.productId,
                              {
                                serialText:
                                  event.target.value,
                              },
                            )
                          }
                        />
                      </label>
                    )}
                  </article>
                ))
              )}
            </div>
          </section>
        </div>

        <aside className="purchase-summary-card">
          <header>
            <CreditCard size={20} />
            <h2>Payment Summary</h2>
          </header>

          <div className="purchase-payment-form">
            <label>
              <span>Discount</span>

              <input
                type="number"
                min="0"
                value={discount}
                onChange={(event) =>
                  setDiscount(
                    event.target.value,
                  )
                }
              />
            </label>

            <label>
              <span>Transport Charges</span>

              <input
                type="number"
                min="0"
                value={transportCharges}
                onChange={(event) =>
                  setTransportCharges(
                    event.target.value,
                  )
                }
              />
            </label>

            <label>
              <span>Amount Paid</span>

              <input
                type="number"
                min="0"
                max={grandTotal}
                value={amountPaid}
                onChange={(event) =>
                  setAmountPaid(
                    event.target.value,
                  )
                }
              />
            </label>

            <label>
              <span>Payment Method</span>

              <select
                value={paymentMethod}
                onChange={(event) =>
                  setPaymentMethod(
                    event.target.value,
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

                <option value="credit">
                  Credit
                </option>
              </select>
            </label>

            <label>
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

          <div className="purchase-totals">
            <div>
              <span>Subtotal</span>
              <strong>
                {formatCurrency(subtotal)}
              </strong>
            </div>

            <div>
              <span>Grand Total</span>
              <strong>
                {formatCurrency(
                  grandTotal,
                )}
              </strong>
            </div>

            <div className="balance">
              <span>Balance Due</span>
              <strong>
                {formatCurrency(
                  balanceDue,
                )}
              </strong>
            </div>
          </div>

          <button
            type="button"
            className="save-purchase-button"
            disabled={
              saving ||
              cart.length === 0
            }
            onClick={savePurchase}
          >
            {saving
              ? "Saving Purchase..."
              : "Save Purchase"}
          </button>
        </aside>
      </div>
    </section>
  );
}

export default PurchaseForm;
