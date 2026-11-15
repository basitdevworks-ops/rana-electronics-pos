import {
  Banknote,
  CheckCircle2,
  Clock3,
  CreditCard,
  FileDown,
  Minus,
  PackagePlus,
  PauseCircle,
  PlayCircle,
  Plus,
  Printer,
  ReceiptText,
  Search,
  ShoppingCart,
  Trash2,
  UserRound,
  WalletCards,
  X,
} from "lucide-react";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import "./Billing.css";

function formatCurrency(value) {
  return `PKR ${Number(value || 0).toLocaleString(
    "en-PK",
    {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    },
  )}`;
}

function cleanNumber(value) {
  if (
    value === "" ||
    value === null ||
    value === undefined
  ) {
    return 0;
  }

  const parsed =
    Number(value);

  return Number.isFinite(parsed)
    ? Math.max(0, parsed)
    : 0;
}

const BANKS = [
  "Al-Falah",
  "Habib Metro",
  "Meezan Bank",
];

const HELD_BILLS_KEY =
  "rana-electronics-held-bills-v1";

function readHeldBills() {
  try {
    const saved =
      window.localStorage.getItem(
        HELD_BILLS_KEY,
      );

    const parsed =
      saved ? JSON.parse(saved) : [];

    return Array.isArray(parsed)
      ? parsed
      : [];
  } catch {
    return [];
  }
}

function createCartKey(product) {
  return product.trackSerials === 1
    ? `${product.id}-${Date.now()}-${Math.random()}`
    : String(product.id);
}

function Billing({
  onNavigate,
}) {
  const [categories, setCategories] =
    useState([]);

  const [search, setSearch] =
    useState("");

  const [categoryId, setCategoryId] =
    useState("");

  const [results, setResults] =
    useState([]);

  const [cart, setCart] =
    useState([]);

  const [customerName, setCustomerName] =
    useState("");

  const [customerPhone, setCustomerPhone] =
    useState("");

  const [paymentMethod, setPaymentMethod] =
    useState("cash");

  const [selectedBank, setSelectedBank] =
    useState("");

  const [discount, setDiscount] =
    useState("");

  const [
    amountReceived,
    setAmountReceived,
  ] = useState("");

  const [
    referenceNumber,
    setReferenceNumber,
  ] = useState("");

  const [notes, setNotes] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [
    receiptAction,
    setReceiptAction,
  ] = useState("");

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  const [
    lastReceipt,
    setLastReceipt,
  ] = useState(null);

  const [
    receiptPreview,
    setReceiptPreview,
  ] = useState(null);

  const [heldBills, setHeldBills] =
    useState(() => readHeldBills());

  const [showHeldBills, setShowHeldBills] =
    useState(false);


  useEffect(() => {
    async function loadMetadata() {
      const result =
        await window.electronAPI.products.getMetadata();

      if (result.success) {
        setCategories(
          result.data.categories,
        );
      }
    }

    loadMetadata();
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
            await window.electronAPI.sales.searchProducts({
              search,
              categoryId,
            });

          if (!result.success) {
            throw new Error(
              result.message,
            );
          }

          setResults(
            result.data,
          );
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
      220,
    );

    return () =>
      clearTimeout(timeout);
  }, [
    search,
    categoryId,
  ]);

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum +
          cleanNumber(item.unitPrice) *
            cleanNumber(item.quantity),
        0,
      ),
    [cart],
  );

  const discountValue =
    Math.min(
      subtotal,
      cleanNumber(discount),
    );

  const grandTotal =
    Math.max(
      0,
      subtotal - discountValue,
    );

  const amountToPay = grandTotal;

  const enteredReceived =
    cleanNumber(amountReceived);

  const effectiveReceived =
    paymentMethod === "cash"
      ? enteredReceived
      : amountToPay;

  const remainingToCollect =
    paymentMethod === "cash"
      ? Math.max(
          0,
          amountToPay -
            enteredReceived,
        )
      : 0;

  const changeDue =
    paymentMethod === "cash"
      ? Math.max(
          0,
          enteredReceived -
            amountToPay,
        )
      : 0;

  const canComplete =
    cart.length > 0 &&
    !saving &&
    (
      amountToPay <= 0 ||
      paymentMethod !== "cash" ||
      enteredReceived >= amountToPay
    ) &&
    (
      amountToPay <= 0 ||
      paymentMethod !==
        "bank_transfer" ||
      Boolean(selectedBank)
    );

  async function addToCart(product) {
    setError("");
    setMessage("");

    if (
      product.trackSerials === 1
    ) {
      const serialResult =
        await window.electronAPI.sales.getAvailableSerials(
          product.id,
        );

      if (!serialResult.success) {
        setError(
          serialResult.message,
        );

        return;
      }

      if (
        serialResult.data.length === 0
      ) {
        setError(
          `${product.name} has no available serial/IMEI units.`,
        );

        return;
      }

      setCart((current) => [
        ...current,
        {
          ...product,
          productId: product.id,
          cartKey:
            createCartKey(product),
          quantity: 1,
          unitPrice:
            product.cashSalePrice,
          availableSerials:
            serialResult.data,
          selectedSerial: "",
        },
      ]);

      return;
    }

    setCart((current) => {
      const existing =
        current.find(
          (item) =>
            item.productId ===
            product.id,
        );

      if (existing) {
        if (
          existing.quantity >=
          product.stockQuantity
        ) {
          setError(
            `Only ${product.stockQuantity} unit(s) of ${product.name} are available.`,
          );

          return current;
        }

        return current.map(
          (item) =>
            item.cartKey ===
            existing.cartKey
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
          ...product,
          productId:
            product.id,
          cartKey:
            createCartKey(product),
          quantity: 1,
          unitPrice:
            product.cashSalePrice,
          availableSerials: [],
          selectedSerial: "",
        },
      ];
    });
  }

  function changeQuantity(
    cartKey,
    nextQuantity,
  ) {
    setCart((current) =>
      current.map((item) => {
        if (
          item.cartKey !== cartKey
        ) {
          return item;
        }

        const quantity =
          Math.max(
            1,
            Math.min(
              cleanNumber(
                nextQuantity || 1,
              ),
              item.stockQuantity,
            ),
          );

        return {
          ...item,
          quantity,
        };
      }),
    );
  }

  function changePrice(
    cartKey,
    nextPrice,
  ) {
    setCart((current) =>
      current.map((item) =>
        item.cartKey === cartKey
          ? {
              ...item,
              unitPrice:
                nextPrice === ""
                  ? ""
                  : cleanNumber(
                      nextPrice,
                    ),
            }
          : item,
      ),
    );
  }

  function selectSerial(
    cartKey,
    serialNumber,
  ) {
    setCart((current) =>
      current.map((item) =>
        item.cartKey === cartKey
          ? {
              ...item,
              selectedSerial:
                serialNumber,
            }
          : item,
      ),
    );
  }

  function removeCartItem(cartKey) {
    setCart((current) =>
      current.filter(
        (item) =>
          item.cartKey !== cartKey,
      ),
    );
  }

  function persistHeldBills(nextHeldBills) {
    setHeldBills(nextHeldBills);

    window.localStorage.setItem(
      HELD_BILLS_KEY,
      JSON.stringify(nextHeldBills),
    );
  }

  function holdCurrentBill() {
    setError("");
    setMessage("");

    if (cart.length === 0) {
      setError(
        "Add at least one product before holding the bill.",
      );
      return;
    }

    const heldBill = {
      id: `HOLD-${Date.now()}`,
      createdAt:
        new Date().toISOString(),
      label:
        customerName.trim() ||
        `Held Bill ${heldBills.length + 1}`,
      total: grandTotal,
      customerName,
      customerPhone,
      paymentMethod,
      selectedBank,
      discount,
      amountReceived,
      referenceNumber,
      notes,
      cart,
    };

    persistHeldBills([
      heldBill,
      ...heldBills,
    ]);

    resetBill();

    setMessage(
      `${heldBill.label} is on hold. You can create a new bill now.`,
    );
  }

  async function resumeHeldBill(heldBill) {
    setError("");
    setMessage("");

    if (cart.length > 0) {
      const replaceCurrent =
        window.confirm(
          "The current bill will be replaced. Continue?",
        );

      if (!replaceCurrent) {
        return;
      }
    }

    try {
      const refreshedCart = [];

      for (const item of heldBill.cart || []) {
        if (item.trackSerials !== 1) {
          refreshedCart.push(item);
          continue;
        }

        const serialResult =
          await window.electronAPI.sales.getAvailableSerials(
            item.productId || item.id,
          );

        if (!serialResult.success) {
          throw new Error(
            serialResult.message,
          );
        }

        const availableSerials =
          serialResult.data;

        const selectedStillAvailable =
          availableSerials.some(
            (serial) =>
              serial.serialNumber ===
              item.selectedSerial,
          );

        refreshedCart.push({
          ...item,
          availableSerials,
          selectedSerial:
            selectedStillAvailable
              ? item.selectedSerial
              : "",
        });
      }

      setCart(refreshedCart);
      setCustomerName(
        heldBill.customerName || "",
      );
      setCustomerPhone(
        heldBill.customerPhone || "",
      );
      setPaymentMethod(
        heldBill.paymentMethod || "cash",
      );
      setSelectedBank(
        heldBill.selectedBank || "",
      );
      setDiscount(heldBill.discount || "");
      setAmountReceived(
        heldBill.amountReceived || "",
      );
      setReferenceNumber(
        heldBill.referenceNumber || "",
      );
      setNotes(heldBill.notes || "");
      setSearch("");
      setResults([]);

      persistHeldBills(
        heldBills.filter(
          (bill) => bill.id !== heldBill.id,
        ),
      );

      setShowHeldBills(false);
      setMessage(
        `${heldBill.label} resumed. It has been removed from Held Bills.`,
      );
    } catch (resumeError) {
      setError(
        resumeError instanceof Error
          ? resumeError.message
          : "Unable to resume held bill.",
      );
    }
  }

  function deleteHeldBill(heldBill) {
    const approved =
      window.confirm(
        `Delete ${heldBill.label}?`,
      );

    if (!approved) {
      return;
    }

    persistHeldBills(
      heldBills.filter(
        (bill) => bill.id !== heldBill.id,
      ),
    );
  }

  function resetBill() {
    setCart([]);
    setSearch("");
    setResults([]);
    setCustomerName("");
    setCustomerPhone("");
    setPaymentMethod("cash");
    setSelectedBank("");
    setDiscount("");
    setAmountReceived("");
    setReferenceNumber("");
    setNotes("");
  }

  function setExactCash() {
    setAmountReceived(
      amountToPay > 0
        ? String(amountToPay)
        : "",
    );
  }

  async function openReceiptPreview(
    receipt,
  ) {
    const previewResult =
      await window.electronAPI.sales.getReceiptPreview(
        receipt,
      );

    if (!previewResult.success) {
      throw new Error(
        previewResult.message,
      );
    }

    setReceiptPreview({
      receipt,
      invoiceNumber:
        previewResult.data.invoiceNumber,
      html:
        previewResult.data.html,
    });
  }

  async function completeSale() {
    setSaving(true);
    setError("");
    setMessage("");

    try {
      if (cart.length === 0) {
        throw new Error(
          "Add at least one product to the bill.",
        );
      }

      if (
        discountValue > subtotal
      ) {
        throw new Error(
          "Discount cannot exceed subtotal.",
        );
      }

      const missingSerial =
        cart.find(
          (item) =>
            item.trackSerials === 1 &&
            !item.selectedSerial,
        );

      if (missingSerial) {
        throw new Error(
          `Select serial/IMEI for ${missingSerial.name}.`,
        );
      }

      if (
        paymentMethod === "cash" &&
        enteredReceived < amountToPay
      ) {
        throw new Error(
          `Collect ${formatCurrency(
            remainingToCollect,
          )} more before completing the bill.`,
        );
      }

      if (
        amountToPay > 0 &&
        paymentMethod ===
          "bank_transfer" &&
        !selectedBank
      ) {
        throw new Error(
          "Select the bank where the payment was received.",
        );
      }

      const paymentReference =
        paymentMethod ===
          "bank_transfer"
          ? [
              selectedBank,
              referenceNumber.trim(),
            ]
              .filter(Boolean)
              .join(" | ")
          : referenceNumber.trim();

      const salePayload = {
        customerName,
        customerPhone,
        paymentMethod,
        discount:
          discountValue,
        amountReceived:
          effectiveReceived,
        referenceNumber:
          paymentReference,
        notes,

        items: cart.map(
          (item) => ({
            productId:
              item.productId ||
              item.id,
            quantity:
              item.quantity,
            unitPrice:
              cleanNumber(
                item.unitPrice,
              ),
            serialNumbers:
              item.trackSerials === 1
                ? [
                    item.selectedSerial,
                  ]
                : [],
          }),
        ),
      };

      const result =
        await window.electronAPI.sales.create(
          salePayload,
        );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setLastReceipt(
        result.data.receipt,
      );

      await openReceiptPreview(
        result.data.receipt,
      );

      setMessage(
        `${result.data.invoiceNumber} completed. Review the receipt before printing or saving PDF.`,
      );

      resetBill();
    } catch (saleError) {
      setError(
        saleError instanceof Error
          ? saleError.message
          : "Unable to complete sale.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function reopenLastReceipt() {
    if (!lastReceipt) {
      return;
    }

    setError("");

    try {
      await openReceiptPreview(
        lastReceipt,
      );
    } catch (previewError) {
      setError(
        previewError instanceof Error
          ? previewError.message
          : "Unable to open receipt preview.",
      );
    }
  }

  async function printReceipt() {
    if (!receiptPreview?.receipt) {
      return;
    }

    setReceiptAction("print");
    setError("");

    try {
      const result =
        await window.electronAPI.sales.printReceipt(
          receiptPreview.receipt,
        );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setMessage(
        "Receipt sent to the selected printer.",
      );
    } catch (printError) {
      setError(
        printError instanceof Error
          ? printError.message
          : "Unable to print receipt.",
      );
    } finally {
      setReceiptAction("");
    }
  }

  async function saveReceiptPdf() {
    if (!receiptPreview?.receipt) {
      return;
    }

    setReceiptAction("pdf");
    setError("");

    try {
      const result =
        await window.electronAPI.sales.saveReceiptPdf(
          receiptPreview.receipt,
        );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setMessage(
        result.data.message,
      );
    } catch (pdfError) {
      setError(
        pdfError instanceof Error
          ? pdfError.message
          : "Unable to save receipt PDF.",
      );
    } finally {
      setReceiptAction("");
    }
  }

  return (
    <section className="billing-page">
      <header className="billing-header">
        <div>
          <p className="billing-eyebrow">
            Point of Sale
          </p>

          <h1>Billing / POS</h1>

          <span>
            Search products, collect payment,
            review the receipt and then print or save PDF.
          </span>
        </div>

        <div className="billing-header-actions">
          <button
            type="button"
            className="billing-held-bills-button"
            onClick={() =>
              setShowHeldBills(true)
            }
          >
            <Clock3 size={17} />
            Held Bills
            <span>{heldBills.length}</span>
          </button>

          {cart.length > 0 && (
            <button
              type="button"
              className="billing-hold-button"
              onClick={holdCurrentBill}
            >
              <PauseCircle size={17} />
              Hold Bill
            </button>
          )}

          {lastReceipt && (
            <button
              type="button"
              className="billing-last-receipt-button"
              onClick={
                reopenLastReceipt
              }
            >
              <ReceiptText size={17} />
              Last Receipt
            </button>
          )}


          <button
            type="button"
            className="billing-installment-button"
            onClick={() =>
              onNavigate(
                "newInstallmentSale",
              )
            }
          >
            <WalletCards size={18} />
            Installment Sale
          </button>
        </div>
      </header>

      {message && (
        <div className="billing-message success">
          <CheckCircle2 size={18} />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="billing-message error">
          {error}
        </div>
      )}

      <div className="billing-layout">
        <section className="billing-products-panel">
          <div className="billing-search-row">
            <label className="billing-search">
              <Search size={19} />

              <input
                type="search"
                value={search}
                placeholder="Search product name, code, barcode or model..."
                onChange={(event) =>
                  setSearch(
                    event.target.value,
                  )
                }
              />
            </label>

            <select
              value={categoryId}
              onChange={(event) =>
                setCategoryId(
                  event.target.value,
                )
              }
            >
              <option value="">
                All Categories
              </option>

              {categories.map(
                (category) => (
                  <option
                    key={category.id}
                    value={category.id}
                  >
                    {category.name}
                  </option>
                ),
              )}
            </select>
          </div>

          <div className="billing-search-results">
            {!search.trim() ? (
              <div className="billing-empty-search">
                <PackagePlus size={36} />

                <strong>
                  Search to add products
                </strong>

                <span>
                  Products stay hidden until you search.
                </span>
              </div>
            ) : loading ? (
              <div className="billing-empty-search">
                Searching products...
              </div>
            ) : results.length === 0 ? (
              <div className="billing-empty-search">
                No matching products found.
              </div>
            ) : (
              results.map(
                (product) => (
                  <article
                    key={product.id}
                    className="billing-product-card"
                  >
                    <div>
                      <strong>
                        {product.name}
                      </strong>

                      <span>
                        {product.productCode}
                        {" | "}
                        {product.brandName ||
                          "No brand"}
                      </span>

                      <small>
                        Stock:
                        {" "}
                        {product.stockQuantity}

                        {product.trackSerials === 1
                          ? ` | Available serials: ${product.availableSerialCount}`
                          : ""}
                      </small>
                    </div>

                    <div className="billing-product-price">
                      <strong>
                        {formatCurrency(
                          product.cashSalePrice,
                        )}
                      </strong>

                      <button
                        type="button"
                        onClick={() =>
                          addToCart(product)
                        }
                      >
                        <Plus size={17} />
                        Add
                      </button>
                    </div>
                  </article>
                ),
              )
            )}
          </div>
        </section>

        <aside className="billing-cart-panel">
          <header className="billing-cart-header">
            <div>
              <ShoppingCart size={21} />

              <div>
                <h2>Current Bill</h2>

                <span>
                  {cart.length}
                  {" item line(s)"}
                </span>
              </div>
            </div>

            {cart.length > 0 && (
              <button
                type="button"
                onClick={resetBill}
              >
                Clear Bill
              </button>
            )}
          </header>

          <div className="billing-customer-grid">
            <label>
              <span>
                <UserRound size={15} />
                Customer Name
              </span>

              <input
                value={customerName}
                placeholder="Walk-in Customer"
                onChange={(event) =>
                  setCustomerName(
                    event.target.value,
                  )
                }
              />
            </label>

            <label>
              <span>Phone</span>

              <input
                value={customerPhone}
                placeholder="Optional"
                onChange={(event) =>
                  setCustomerPhone(
                    event.target.value,
                  )
                }
              />
            </label>
          </div>


          <div className="billing-cart-items">
            {cart.length === 0 ? (
              <div className="billing-empty-cart">
                <ShoppingCart size={31} />

                <strong>
                  Cart is empty
                </strong>

                <span>
                  Search and add products to create a bill.
                </span>
              </div>
            ) : (
              cart.map((item) => (
                <article
                  key={item.cartKey}
                  className="billing-cart-item"
                >
                  <div className="billing-cart-item-top">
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
                      className="billing-remove-item"
                      aria-label="Remove product"
                      onClick={() =>
                        removeCartItem(
                          item.cartKey,
                        )
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  {item.trackSerials === 1 && (
                    <label className="billing-serial-select">
                      <span>
                        Serial / IMEI *
                      </span>

                      <select
                        value={
                          item.selectedSerial
                        }
                        onChange={(event) =>
                          selectSerial(
                            item.cartKey,
                            event.target.value,
                          )
                        }
                      >
                        <option value="">
                          Select available serial
                        </option>

                        {item.availableSerials.map(
                          (serial) => (
                            <option
                              key={serial.id}
                              value={
                                serial.serialNumber
                              }
                            >
                              {serial.serialNumber}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                  )}

                  <div className="billing-cart-controls">
                    {item.trackSerials === 1 ? (
                      <div className="billing-fixed-quantity">
                        Qty 1
                      </div>
                    ) : (
                      <div className="billing-quantity-control">
                        <button
                          type="button"
                          onClick={() =>
                            changeQuantity(
                              item.cartKey,
                              item.quantity - 1,
                            )
                          }
                        >
                          <Minus size={14} />
                        </button>

                        <input
                          type="number"
                          min="1"
                          max={
                            item.stockQuantity
                          }
                          value={
                            item.quantity
                          }
                          onChange={(event) =>
                            changeQuantity(
                              item.cartKey,
                              event.target.value,
                            )
                          }
                        />

                        <button
                          type="button"
                          onClick={() =>
                            changeQuantity(
                              item.cartKey,
                              item.quantity + 1,
                            )
                          }
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    )}

                    <label className="billing-price-input">
                      <span>Unit Price</span>

                      <input
                        type="number"
                        min="0"
                        value={
                          item.unitPrice
                        }
                        onChange={(event) =>
                          changePrice(
                            item.cartKey,
                            event.target.value,
                          )
                        }
                      />
                    </label>

                    <strong className="billing-line-total">
                      {formatCurrency(
                        cleanNumber(
                          item.unitPrice,
                        ) *
                          item.quantity,
                      )}
                    </strong>
                  </div>
                </article>
              ))
            )}
          </div>

          <div className="billing-payment-section">
            <div className="billing-section-label">
              Payment Method
            </div>

            <div className="billing-payment-methods">
              <button
                type="button"
                className={
                  paymentMethod === "cash"
                    ? "active"
                    : ""
                }
                onClick={() => {
                  setPaymentMethod("cash");
                  setSelectedBank("");
                  setAmountReceived("");
                }}
              >
                <Banknote size={17} />
                Cash
              </button>

              <button
                type="button"
                className={
                  paymentMethod ===
                  "easypaisa"
                    ? "active"
                    : ""
                }
                onClick={() => {
                  setPaymentMethod(
                    "easypaisa",
                  );
                  setSelectedBank("");
                  setAmountReceived("");
                }}
              >
                Easypaisa
              </button>

              <button
                type="button"
                className={
                  paymentMethod ===
                  "jazzcash"
                    ? "active"
                    : ""
                }
                onClick={() => {
                  setPaymentMethod(
                    "jazzcash",
                  );
                  setSelectedBank("");
                  setAmountReceived("");
                }}
              >
                JazzCash
              </button>

              <button
                type="button"
                className={
                  paymentMethod ===
                  "bank_transfer"
                    ? "active"
                    : ""
                }
                onClick={() => {
                  setPaymentMethod(
                    "bank_transfer",
                  );
                  setSelectedBank("");
                  setAmountReceived("");
                }}
              >
                <CreditCard size={17} />
                Bank
              </button>
            </div>

            {paymentMethod ===
              "bank_transfer" && (
              <div className="billing-bank-selector">
                <span>
                  Select Bank *
                </span>

                <div className="billing-bank-options">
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
              </div>
            )}

            <div className="billing-money-grid">
              <label>
                <span>Discount</span>

                <input
                  type="number"
                  min="0"
                  max={subtotal}
                  value={discount}
                  placeholder="0"
                  onChange={(event) =>
                    setDiscount(
                      event.target.value,
                    )
                  }
                />
              </label>

              {paymentMethod === "cash" ? (
                <label>
                  <span>
                    Amount Received
                  </span>

                  <div className="billing-amount-input">
                    <input
                      type="number"
                      min="0"
                      value={amountReceived}
                      placeholder="Enter cash received"
                      onChange={(event) =>
                        setAmountReceived(
                          event.target.value,
                        )
                      }
                    />

                    <button
                      type="button"
                      disabled={amountToPay <= 0}
                      onClick={setExactCash}
                    >
                      Exact
                    </button>
                  </div>
                </label>
              ) : (
                <div className="billing-auto-paid">
                  <span>Paid Amount</span>

                  <strong>
                    {formatCurrency(
                      amountToPay,
                    )}
                  </strong>

                  <small>
                    Auto-filled for digital payment.
                  </small>
                </div>
              )}
            </div>

            {paymentMethod !== "cash" && (
              <label className="billing-reference-field">
                <span>
                  Transaction Reference
                </span>

                <input
                  value={referenceNumber}
                  placeholder={
                    paymentMethod ===
                      "bank_transfer"
                      ? "Optional bank transaction reference"
                      : "Optional transaction/reference number"
                  }
                  onChange={(event) =>
                    setReferenceNumber(
                      event.target.value,
                    )
                  }
                />
              </label>
            )}

            <label className="billing-reference-field">
              <span>Notes</span>

              <input
                value={notes}
                placeholder="Optional bill notes"
                onChange={(event) =>
                  setNotes(
                    event.target.value,
                  )
                }
              />
            </label>
          </div>

          <div className="billing-summary">
            <div>
              <span>Subtotal</span>

              <strong>
                {formatCurrency(
                  subtotal,
                )}
              </strong>
            </div>

            <div>
              <span>Discount</span>

              <strong>
                {formatCurrency(
                  discountValue,
                )}
              </strong>
            </div>

            <div className="grand">
              <span>Grand Total</span>

              <strong>
                {formatCurrency(
                  grandTotal,
                )}
              </strong>
            </div>


            <div className="amount-to-pay">
              <span>Amount to Pay</span>

              <strong>
                {formatCurrency(
                  amountToPay,
                )}
              </strong>
            </div>

            {paymentMethod === "cash" && (
              <>
                <div>
                  <span>
                    Amount Received
                  </span>

                  <strong>
                    {formatCurrency(
                      enteredReceived,
                    )}
                  </strong>
                </div>

                {remainingToCollect > 0 ? (
                  <div className="remaining">
                    <span>
                      Remaining to Collect
                    </span>

                    <strong>
                      {formatCurrency(
                        remainingToCollect,
                      )}
                    </strong>
                  </div>
                ) : (
                  <div className="change">
                    <span>
                      Change to Return
                    </span>

                    <strong>
                      {formatCurrency(
                        changeDue,
                      )}
                    </strong>
                  </div>
                )}
              </>
            )}
          </div>

          <button
            type="button"
            className="billing-complete-button"
            disabled={!canComplete}
            onClick={completeSale}
          >
            <ReceiptText size={19} />

            {saving
              ? "Completing Sale..."
              : "Complete Bill & Preview Receipt"}
          </button>

          {cart.length > 0 &&
            paymentMethod === "cash" &&
            remainingToCollect > 0 && (
              <p className="billing-payment-help">
                Enter full cash received to enable bill completion.
              </p>
            )}
        </aside>
      </div>

      {showHeldBills && (
        <div
          className="held-bills-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              setShowHeldBills(false);
            }
          }}
        >
          <section
            className="held-bills-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Held bills"
          >
            <header>
              <div>
                <Clock3 size={22} />

                <div>
                  <h2>Held Bills</h2>
                  <span>
                    Resume a saved bill or remove it.
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setShowHeldBills(false)
                }
              >
                <X size={19} />
              </button>
            </header>

            <div className="held-bills-list">
              {heldBills.length === 0 ? (
                <div className="held-bills-empty">
                  <Clock3 size={34} />
                  <strong>No held bills</strong>
                  <span>
                    Bills placed on hold will appear here.
                  </span>
                </div>
              ) : (
                heldBills.map((heldBill) => (
                  <article key={heldBill.id}>
                    <div>
                      <strong>
                        {heldBill.label}
                      </strong>
                      <span>
                        {heldBill.cart?.length || 0}
                        {" item line(s) | "}
                        {formatCurrency(heldBill.total)}
                      </span>
                      <small>
                        {new Intl.DateTimeFormat(
                          "en-PK",
                          {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        ).format(
                          new Date(heldBill.createdAt),
                        )}
                      </small>
                    </div>

                    <div className="held-bill-actions">
                      <button
                        type="button"
                        className="resume"
                        onClick={() =>
                          resumeHeldBill(heldBill)
                        }
                      >
                        <PlayCircle size={16} />
                        Resume
                      </button>

                      <button
                        type="button"
                        className="delete"
                        onClick={() =>
                          deleteHeldBill(heldBill)
                        }
                      >
                        <Trash2 size={16} />
                        Delete
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {receiptPreview && (
        <div
          className="receipt-preview-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              setReceiptPreview(null);
            }
          }}
        >
          <section
            className="receipt-preview-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Receipt preview"
          >
            <header>
              <div>
                <ReceiptText size={22} />

                <div>
                  <h2>
                    {receiptPreview.invoiceNumber}
                  </h2>

                  <span>
                    Review the receipt before printing or saving PDF.
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="receipt-modal-close"
                aria-label="Close receipt preview"
                onClick={() =>
                  setReceiptPreview(null)
                }
              >
                <X size={20} />
              </button>
            </header>

            <div className="receipt-preview-frame-shell">
              <iframe
                title={`Receipt ${receiptPreview.invoiceNumber}`}
                srcDoc={
                  receiptPreview.html
                }
              />
            </div>

            <footer>
              <button
                type="button"
                className="receipt-action-secondary"
                onClick={() =>
                  setReceiptPreview(null)
                }
              >
                Close Preview
              </button>

              <button
                type="button"
                className="receipt-action-pdf"
                disabled={
                  Boolean(
                    receiptAction,
                  )
                }
                onClick={
                  saveReceiptPdf
                }
              >
                <FileDown size={18} />

                {receiptAction === "pdf"
                  ? "Saving..."
                  : "Save PDF"}
              </button>

              <button
                type="button"
                className="receipt-action-print"
                disabled={
                  Boolean(
                    receiptAction,
                  )
                }
                onClick={
                  printReceipt
                }
              >
                <Printer size={18} />

                {receiptAction === "print"
                  ? "Opening Printer..."
                  : "Print Now"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}

export default Billing;
