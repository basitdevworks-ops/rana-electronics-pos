import {
  ArrowLeft,
  ArrowLeftRight,
  Banknote,
  Box,
  CheckCircle2,
  CreditCard,
  FileDown,
  Minus,
  PackagePlus,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Send,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import "./ReturnForm.css";

const BANKS = [
  "Al-Falah",
  "Habib Metro",
  "Meezan Bank",
];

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

  const parsed = Number(value);

  return Number.isFinite(parsed)
    ? Math.max(0, parsed)
    : 0;
}

function cartKey(product) {
  return product.trackSerials === 1
    ? `${product.id}-${Date.now()}-${Math.random()}`
    : String(product.id);
}

function ReturnForm({
  onNavigate,
  pageContext,
}) {
  const initialSaleId =
    pageContext?.saleId ?? null;

  const [invoiceNumber, setInvoiceNumber] =
    useState("");

  const [saleDetails, setSaleDetails] =
    useState(null);

  const [selectedItems, setSelectedItems] =
    useState({});

  const [returnType, setReturnType] =
    useState("refund");

  const [settlementMethod, setSettlementMethod] =
    useState("cash");

  const [selectedBank, setSelectedBank] =
    useState("");

  const [referenceNumber, setReferenceNumber] =
    useState("");

  const [amountReceived, setAmountReceived] =
    useState("");

  const [notes, setNotes] =
    useState("");

  const [productSearch, setProductSearch] =
    useState("");

  const [productResults, setProductResults] =
    useState([]);

  const [replacementCart, setReplacementCart] =
    useState([]);

  const [loading, setLoading] =
    useState(false);

  const [productsLoading, setProductsLoading] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [receiptAction, setReceiptAction] =
    useState("");

  const [receiptPreview, setReceiptPreview] =
    useState(null);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  useEffect(() => {
    if (!initialSaleId) {
      return;
    }

    loadSale({
      saleId: initialSaleId,
    });
  }, [initialSaleId]);

  useEffect(() => {
    if (
      returnType !== "exchange" ||
      !productSearch.trim()
    ) {
      setProductResults([]);
      return undefined;
    }

    const timeout = setTimeout(
      async () => {
        setProductsLoading(true);
        setError("");

        try {
          const result =
            await window.electronAPI.sales.searchProducts({
              search: productSearch,
              categoryId: "",
            });

          if (!result.success) {
            throw new Error(
              result.message,
            );
          }

          setProductResults(
            result.data,
          );
        } catch (searchError) {
          setError(
            searchError instanceof Error
              ? searchError.message
              : "Unable to search new products.",
          );
        } finally {
          setProductsLoading(false);
        }
      },
      220,
    );

    return () => clearTimeout(timeout);
  }, [productSearch, returnType]);

  async function loadSale(criteria) {
    setLoading(true);
    setError("");
    setMessage("");
    setSaleDetails(null);
    setSelectedItems({});
    setReplacementCart([]);
    setProductSearch("");

    try {
      const result =
        await window.electronAPI.returns.getSale(
          criteria,
        );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setSaleDetails(result.data);
      setInvoiceNumber(
        result.data.sale.invoiceNumber,
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load invoice.",
      );
    } finally {
      setLoading(false);
    }
  }

  function searchInvoice(event) {
    event.preventDefault();

    loadSale({
      invoiceNumber,
    });
  }

  function toggleReturnItem(item) {
    setSelectedItems((current) => {
      const next = {
        ...current,
      };

      if (next[item.id]) {
        delete next[item.id];
      } else {
        next[item.id] = {
          saleItemId: item.id,
          quantity: 1,
          condition: "restock",
        };
      }

      return next;
    });
  }

  function updateReturnItem(
    itemId,
    field,
    value,
  ) {
    setSelectedItems((current) => ({
      ...current,

      [itemId]: {
        ...current[itemId],
        [field]: value,
      },
    }));
  }

  const selectedReturnItems =
    Object.values(selectedItems);

  const returnValue = useMemo(() => {
    if (!saleDetails) {
      return 0;
    }

    const discountRate =
      Number(
        saleDetails.sale.subtotal || 0,
      ) > 0
        ? Number(
            saleDetails.sale.discount || 0,
          ) /
          Number(
            saleDetails.sale.subtotal || 0,
          )
        : 0;

    return saleDetails.returnableItems.reduce(
      (sum, item) => {
        const selected =
          selectedItems[item.id];

        if (!selected) {
          return sum;
        }

        const gross =
          Number(item.unitPrice || 0) *
          Number(selected.quantity || 0);

        return (
          sum +
          Math.max(
            0,
            gross - gross * discountRate,
          )
        );
      },
      0,
    );
  }, [saleDetails, selectedItems]);

  const replacementTotal = useMemo(
    () =>
      replacementCart.reduce(
        (sum, item) =>
          sum +
          cleanNumber(item.unitPrice) *
            cleanNumber(item.quantity),
        0,
      ),
    [replacementCart],
  );

  const cashDifference =
    replacementTotal - returnValue;

  const customerPays =
    Math.max(0, cashDifference);

  const customerRefund =
    Math.max(0, -cashDifference);

  const enteredReceived =
    cleanNumber(amountReceived);

  const changeDue =
    customerPays > 0 &&
    settlementMethod === "cash"
      ? Math.max(
          0,
          enteredReceived - customerPays,
        )
      : 0;

  async function addReplacement(product) {
    setError("");
    setMessage("");

    if (product.stockQuantity <= 0) {
      setError(
        `${product.name} is out of stock.`,
      );
      return;
    }

    if (product.trackSerials === 1) {
      const serialResult =
        await window.electronAPI.sales.getAvailableSerials(
          product.id,
        );

      if (!serialResult.success) {
        setError(serialResult.message);
        return;
      }

      if (serialResult.data.length === 0) {
        setError(
          `${product.name} has no available serial/IMEI units.`,
        );
        return;
      }

      setReplacementCart((current) => [
        ...current,
        {
          ...product,
          productId: product.id,
          cartKey: cartKey(product),
          quantity: 1,
          unitPrice: product.cashSalePrice,
          availableSerials:
            serialResult.data,
          selectedSerial: "",
        },
      ]);

      return;
    }

    setReplacementCart((current) => {
      const existing = current.find(
        (item) =>
          item.productId === product.id,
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

        return current.map((item) =>
          item.cartKey === existing.cartKey
            ? {
                ...item,
                quantity: item.quantity + 1,
              }
            : item,
        );
      }

      return [
        ...current,
        {
          ...product,
          productId: product.id,
          cartKey: cartKey(product),
          quantity: 1,
          unitPrice: product.cashSalePrice,
          availableSerials: [],
          selectedSerial: "",
        },
      ];
    });
  }

  function updateReplacement(
    key,
    field,
    value,
  ) {
    setReplacementCart((current) =>
      current.map((item) => {
        if (item.cartKey !== key) {
          return item;
        }

        if (field === "quantity") {
          return {
            ...item,
            quantity: Math.max(
              1,
              Math.min(
                cleanNumber(value || 1),
                item.stockQuantity,
              ),
            ),
          };
        }

        return {
          ...item,
          [field]: value,
        };
      }),
    );
  }

  function removeReplacement(key) {
    setReplacementCart((current) =>
      current.filter(
        (item) => item.cartKey !== key,
      ),
    );
  }

  function chooseReturnType(nextType) {
    setReturnType(nextType);
    setSettlementMethod("cash");
    setSelectedBank("");
    setReferenceNumber("");
    setAmountReceived("");
    setError("");

    if (nextType === "refund") {
      setReplacementCart([]);
      setProductSearch("");
      setProductResults([]);
    }
  }

  function paymentReference() {
    if (
      settlementMethod === "bank_transfer"
    ) {
      return [
        selectedBank,
        referenceNumber.trim(),
      ]
        .filter(Boolean)
        .join(" | ");
    }

    return referenceNumber.trim();
  }

  function resetCompletedExchange() {
    setInvoiceNumber("");
    setSaleDetails(null);
    setSelectedItems({});
    setReturnType("refund");
    setSettlementMethod("cash");
    setSelectedBank("");
    setReferenceNumber("");
    setAmountReceived("");
    setNotes("");
    setProductSearch("");
    setProductResults([]);
    setReplacementCart([]);
    setError("");
  }

  async function openReceiptPreview(receipt) {
    const result =
      await window.electronAPI.sales.getReceiptPreview(
        receipt,
      );

    if (!result.success) {
      throw new Error(result.message);
    }

    setReceiptPreview({
      receipt,
      invoiceNumber:
        result.data.invoiceNumber,
      html: result.data.html,
    });
  }

  async function completeRefund() {
    const result =
      await window.electronAPI.returns.create({
        saleId: saleDetails.sale.id,
        returnType: "refund",
        refundMethod: settlementMethod,
        notes,
        items: selectedReturnItems,
      });

    if (!result.success) {
      throw new Error(result.message);
    }

    onNavigate("returns", {
      successMessage:
        `${result.data.returnNumber}: ${result.data.message}`,
    });
  }

  async function completeExchange() {
    if (replacementCart.length === 0) {
      throw new Error(
        "Add at least one new product.",
      );
    }

    const missingSerial =
      replacementCart.find(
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
      customerPays > 0 &&
      settlementMethod === "cash" &&
      enteredReceived < customerPays
    ) {
      throw new Error(
        `Collect ${formatCurrency(
          customerPays - enteredReceived,
        )} more from the customer.`,
      );
    }

    if (
      cashDifference !== 0 &&
      settlementMethod === "bank_transfer" &&
      !selectedBank
    ) {
      throw new Error(
        "Select the bank used for the difference payment.",
      );
    }

    const result =
      await window.electronAPI.returns.createDirectExchange({
        saleId: saleDetails.sale.id,
        returnItems: selectedReturnItems,
        replacementItems:
          replacementCart.map((item) => ({
            productId:
              item.productId || item.id,
            quantity: item.quantity,
            unitPrice:
              cleanNumber(item.unitPrice),
            serialNumbers:
              item.trackSerials === 1
                ? [item.selectedSerial]
                : [],
          })),
        paymentMethod: settlementMethod,
        amountReceived:
          customerPays <= 0
            ? 0
            : settlementMethod === "cash"
              ? enteredReceived
              : customerPays,
        referenceNumber:
          paymentReference(),
        notes,
      });

    if (!result.success) {
      throw new Error(result.message);
    }

    setMessage(
      `${result.data.returnNumber} exchanged with ${result.data.invoiceNumber}. ${result.data.message}`,
    );

    await openReceiptPreview(
      result.data.receipt,
    );

    resetCompletedExchange();
  }

  async function submitReturn() {
    if (!saleDetails) {
      return;
    }

    if (selectedReturnItems.length === 0) {
      setError(
        "Select at least one item to return.",
      );
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      if (returnType === "refund") {
        await completeRefund();
      } else {
        await completeExchange();
      }
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to complete this return.",
      );
    } finally {
      setSaving(false);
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
        throw new Error(result.message);
      }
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
        throw new Error(result.message);
      }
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
    <section className="return-form-page">
      <header className="return-form-header">
        <div>
          <p>RETURN & EXCHANGE</p>
          <h1>New Return</h1>
          <span>
            Enter the old invoice, choose the returned item and complete a refund or product exchange here.
          </span>
        </div>

        <button
          type="button"
          className="return-back-button"
          onClick={() => onNavigate("returns")}
        >
          <ArrowLeft size={17} />
          Back to Returns
        </button>
      </header>

      {message && (
        <div className="return-form-message success">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}

      {error && (
        <div className="return-form-message error">
          {error}
        </div>
      )}

      <section className="return-simple-guide">
        <article>
          <Banknote size={19} />
          <div>
            <strong>Refund</strong>
            <span>Customer receives money back. Net Cash decreases.</span>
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
            <strong>Stock Result</strong>
            <span>Good returns restock. Damaged or warranty items stay out of available stock.</span>
          </div>
        </article>
      </section>

      <section className="return-card invoice-card">
        <header>
          <h2>1. Find Original Invoice</h2>
          <span>Enter the complete invoice number from the old receipt.</span>
        </header>

        <form
          className="return-invoice-search"
          onSubmit={searchInvoice}
        >
          <label>
            <Search size={18} />
            <input
              required
              value={invoiceNumber}
              placeholder="e.g. RE-20260726-0001"
              onChange={(event) =>
                setInvoiceNumber(event.target.value)
              }
            />
          </label>

          <button type="submit" disabled={loading}>
            {loading ? "Searching..." : "Find Invoice"}
          </button>
        </form>
      </section>

      {saleDetails && (
        <>
          <section className="return-card">
            <header className="return-card-heading">
              <div>
                <h2>2. Select Returned Item</h2>
                <span>
                  {saleDetails.sale.invoiceNumber}
                  {" | "}
                  {saleDetails.sale.customerName}
                  {" | "}
                  {formatCurrency(saleDetails.sale.grandTotal)}
                </span>
              </div>

              <strong className="return-value-chip">
                Return Value: {formatCurrency(returnValue)}
              </strong>
            </header>

            <div className="return-items-list">
              {saleDetails.returnableItems.map((item) => {
                const selected = selectedItems[item.id];
                const canReturn = item.availableToReturn > 0;

                return (
                  <article
                    key={item.id}
                    className={selected ? "selected" : ""}
                  >
                    <label className="return-item-check">
                      <input
                        type="checkbox"
                        checked={Boolean(selected)}
                        disabled={!canReturn}
                        onChange={() => toggleReturnItem(item)}
                      />

                      <div>
                        <strong>{item.productName}</strong>
                        <span>
                          {item.productCode}
                          {item.serialNumber
                            ? ` | ${item.serialNumber}`
                            : ""}
                        </span>
                      </div>
                    </label>

                    <div className="return-item-price">
                      <span>Unit Price</span>
                      <strong>{formatCurrency(item.unitPrice)}</strong>
                    </div>

                    <label>
                      <span>Return Qty</span>
                      {item.serialNumber ? (
                        <strong>1</strong>
                      ) : (
                        <input
                          type="number"
                          min="1"
                          max={item.availableToReturn}
                          disabled={!selected}
                          value={selected?.quantity || 1}
                          onChange={(event) =>
                            updateReturnItem(
                              item.id,
                              "quantity",
                              Math.max(
                                1,
                                Math.min(
                                  Number(event.target.value || 1),
                                  item.availableToReturn,
                                ),
                              ),
                            )
                          }
                        />
                      )}
                    </label>

                    <label>
                      <span>Condition</span>
                      <select
                        disabled={!selected}
                        value={selected?.condition || "restock"}
                        onChange={(event) =>
                          updateReturnItem(
                            item.id,
                            "condition",
                            event.target.value,
                          )
                        }
                      >
                        <option value="restock">Good - Add to Stock</option>
                        <option value="damaged">Damaged - Do Not Add</option>
                        <option value="warranty">Warranty - Do Not Add</option>
                      </select>
                    </label>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="return-card">
            <header>
              <h2>3. Choose Refund or Exchange</h2>
            </header>

            <div className="return-type-buttons">
              <button
                type="button"
                className={returnType === "refund" ? "active refund" : ""}
                onClick={() => chooseReturnType("refund")}
              >
                <Banknote size={18} />
                Refund Money
              </button>

              <button
                type="button"
                className={returnType === "exchange" ? "active exchange" : ""}
                onClick={() => chooseReturnType("exchange")}
              >
                <ArrowLeftRight size={18} />
                Exchange
              </button>
            </div>
          </section>

          {returnType === "exchange" && (
            <section className="return-card exchange-product-card">
              <header className="return-card-heading">
                <div>
                  <h2>4. Choose New Product</h2>
                  <span>Search and add the new product on this same page.</span>
                </div>

                <span className="replacement-count">
                  {replacementCart.length} item line(s)
                </span>
              </header>

              <div className="exchange-workspace">
                <div className="replacement-search-panel">
                  <label className="replacement-search">
                    <Search size={18} />
                    <input
                      type="search"
                      value={productSearch}
                      placeholder="Search new product by name, code or model..."
                      onChange={(event) =>
                        setProductSearch(event.target.value)
                      }
                    />
                  </label>

                  <div className="replacement-results">
                    {!productSearch.trim() ? (
                      <div className="replacement-empty">
                        <PackagePlus size={31} />
                        <strong>Search for the new product</strong>
                        <span>Products appear only after searching.</span>
                      </div>
                    ) : productsLoading ? (
                      <div className="replacement-empty">Searching products...</div>
                    ) : productResults.length === 0 ? (
                      <div className="replacement-empty">No matching products found.</div>
                    ) : (
                      productResults.map((product) => (
                        <article key={product.id}>
                          <div>
                            <strong>{product.name}</strong>
                            <span>
                              {product.productCode}
                              {" | Stock: "}
                              {product.stockQuantity}
                            </span>
                          </div>

                          <div>
                            <strong>{formatCurrency(product.cashSalePrice)}</strong>
                            <button
                              type="button"
                              onClick={() => addReplacement(product)}
                            >
                              <Plus size={16} />
                              Add
                            </button>
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                </div>

                <div className="replacement-cart-panel">
                  <header>
                    <ShoppingCart size={20} />
                    <div>
                      <h3>Replacement Items</h3>
                      <span>New products being given to the customer.</span>
                    </div>
                  </header>

                  <div className="replacement-cart-list">
                    {replacementCart.length === 0 ? (
                      <div className="replacement-empty compact">
                        <ShoppingCart size={28} />
                        <strong>No new product added</strong>
                      </div>
                    ) : (
                      replacementCart.map((item) => (
                        <article key={item.cartKey}>
                          <div className="replacement-item-top">
                            <div>
                              <strong>{item.name}</strong>
                              <span>{item.productCode}</span>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeReplacement(item.cartKey)}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>

                          <div className="replacement-item-controls">
                            <div className="replacement-quantity">
                              <button
                                type="button"
                                onClick={() =>
                                  updateReplacement(
                                    item.cartKey,
                                    "quantity",
                                    item.quantity - 1,
                                  )
                                }
                              >
                                <Minus size={14} />
                              </button>
                              <strong>{item.quantity}</strong>
                              <button
                                type="button"
                                onClick={() =>
                                  updateReplacement(
                                    item.cartKey,
                                    "quantity",
                                    item.quantity + 1,
                                  )
                                }
                              >
                                <Plus size={14} />
                              </button>
                            </div>

                            <label>
                              <span>Unit Price</span>
                              <input
                                type="number"
                                min="0"
                                value={item.unitPrice}
                                onChange={(event) =>
                                  updateReplacement(
                                    item.cartKey,
                                    "unitPrice",
                                    event.target.value,
                                  )
                                }
                              />
                            </label>

                            <strong className="replacement-line-total">
                              {formatCurrency(
                                cleanNumber(item.unitPrice) * item.quantity,
                              )}
                            </strong>
                          </div>

                          {item.trackSerials === 1 && (
                            <label className="replacement-serial">
                              <span>Serial / IMEI *</span>
                              <select
                                value={item.selectedSerial}
                                onChange={(event) =>
                                  updateReplacement(
                                    item.cartKey,
                                    "selectedSerial",
                                    event.target.value,
                                  )
                                }
                              >
                                <option value="">Select serial / IMEI</option>
                                {item.availableSerials.map((serial) => (
                                  <option
                                    key={serial.id}
                                    value={serial.serialNumber}
                                  >
                                    {serial.serialNumber}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                        </article>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          <section className="return-card settlement-card">
            <header>
              <h2>{returnType === "exchange" ? "5. Complete Exchange" : "4. Complete Refund"}</h2>
              <span>
                {returnType === "exchange"
                  ? "The system automatically calculates whether the customer pays extra or receives a refund."
                  : "Choose how the refund is being paid to the customer."}
              </span>
            </header>

            <div className="return-settlement-layout">
              <div className="return-settlement-fields">
                {(returnType === "refund" || cashDifference !== 0) && (
                  <>
                    <span className="settlement-field-title">
                      {returnType === "refund"
                        ? "Refund Method"
                        : customerPays > 0
                          ? "Customer Payment Method"
                          : "Refund Difference Method"}
                    </span>

                    <div className="settlement-methods">
                      {[
                        ["cash", "Cash", Banknote],
                        ["easypaisa", "Easypaisa", CreditCard],
                        ["jazzcash", "JazzCash", CreditCard],
                        ["bank_transfer", "Bank", CreditCard],
                      ].map(([value, label, Icon]) => (
                        <button
                          key={value}
                          type="button"
                          className={settlementMethod === value ? "active" : ""}
                          onClick={() => {
                            setSettlementMethod(value);
                            if (value !== "bank_transfer") {
                              setSelectedBank("");
                            }
                          }}
                        >
                          <Icon size={16} />
                          {label}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {cashDifference !== 0 && settlementMethod === "bank_transfer" && (
                  <div className="settlement-bank-options">
                    {BANKS.map((bank) => (
                      <button
                        key={bank}
                        type="button"
                        className={selectedBank === bank ? "active" : ""}
                        onClick={() => setSelectedBank(bank)}
                      >
                        {bank}
                      </button>
                    ))}
                  </div>
                )}

                {returnType === "exchange" && customerPays > 0 && settlementMethod === "cash" && (
                  <div className="cash-received-row">
                    <label>
                      <span>Cash Received</span>
                      <input
                        type="number"
                        min="0"
                        value={amountReceived}
                        placeholder="Enter cash received"
                        onChange={(event) => setAmountReceived(event.target.value)}
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => setAmountReceived(String(customerPays))}
                    >
                      Exact
                    </button>
                  </div>
                )}

                {cashDifference !== 0 && settlementMethod !== "cash" && (
                  <label className="return-form-field">
                    <span>Transaction Reference</span>
                    <input
                      value={referenceNumber}
                      placeholder="Optional transaction or reference number"
                      onChange={(event) => setReferenceNumber(event.target.value)}
                    />
                  </label>
                )}

                <label className="return-form-field">
                  <span>Notes</span>
                  <textarea
                    value={notes}
                    placeholder="Return or exchange reason"
                    onChange={(event) => setNotes(event.target.value)}
                  />
                </label>
              </div>

              <aside className="return-final-summary">
                <div>
                  <span>Returned Product Value</span>
                  <strong>{formatCurrency(returnValue)}</strong>
                </div>

                {returnType === "exchange" && (
                  <div>
                    <span>New Product Total</span>
                    <strong>{formatCurrency(replacementTotal)}</strong>
                  </div>
                )}

                {returnType === "refund" ? (
                  <div className="refund-result">
                    <span>Refund Customer</span>
                    <strong>{formatCurrency(returnValue)}</strong>
                    <small>Net Cash decreases by this amount.</small>
                  </div>
                ) : customerPays > 0 ? (
                  <div className="customer-pays-result">
                    <span>Customer Pays Extra</span>
                    <strong>{formatCurrency(customerPays)}</strong>
                    <small>Net Cash increases by this difference only.</small>
                  </div>
                ) : customerRefund > 0 ? (
                  <div className="refund-result">
                    <span>Refund Customer Difference</span>
                    <strong>{formatCurrency(customerRefund)}</strong>
                    <small>Net Cash decreases by this difference only.</small>
                  </div>
                ) : (
                  <div className="even-exchange-result">
                    <span>No Cash Difference</span>
                    <strong>{formatCurrency(0)}</strong>
                    <small>Net Cash does not change.</small>
                  </div>
                )}

                {returnType === "exchange" && customerPays > 0 && settlementMethod === "cash" && (
                  <div>
                    <span>Change to Return</span>
                    <strong>{formatCurrency(changeDue)}</strong>
                  </div>
                )}

                <button
                  type="button"
                  className="return-submit-button"
                  disabled={
                    saving ||
                    selectedReturnItems.length === 0 ||
                    (returnType === "exchange" && replacementCart.length === 0)
                  }
                  onClick={submitReturn}
                >
                  <Send size={17} />
                  {saving
                    ? "Processing..."
                    : returnType === "exchange"
                      ? "Complete Exchange & Preview"
                      : "Complete Refund"}
                </button>
              </aside>
            </div>
          </section>
        </>
      )}

      {receiptPreview && (
        <div
          className="exchange-receipt-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setReceiptPreview(null);
            }
          }}
        >
          <section
            className="exchange-receipt-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Exchange receipt preview"
          >
            <header>
              <div>
                <ReceiptText size={22} />
                <div>
                  <h2>{receiptPreview.invoiceNumber}</h2>
                  <span>Review the exchange receipt before printing or saving PDF.</span>
                </div>
              </div>

              <button type="button" onClick={() => setReceiptPreview(null)}>
                <X size={20} />
              </button>
            </header>

            <div className="exchange-receipt-frame">
              <iframe
                title={`Receipt ${receiptPreview.invoiceNumber}`}
                srcDoc={receiptPreview.html}
              />
            </div>

            <footer>
              <button type="button" onClick={() => setReceiptPreview(null)}>
                Close Preview
              </button>

              <button
                type="button"
                className="save"
                disabled={Boolean(receiptAction)}
                onClick={saveReceiptPdf}
              >
                <FileDown size={18} />
                {receiptAction === "pdf" ? "Saving..." : "Save PDF"}
              </button>

              <button
                type="button"
                className="print"
                disabled={Boolean(receiptAction)}
                onClick={printReceipt}
              >
                <Printer size={18} />
                {receiptAction === "print" ? "Opening Printer..." : "Print Now"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}

export default ReturnForm;
