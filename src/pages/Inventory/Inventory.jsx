import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Clock3,
  History,
  PackageCheck,
  PackageX,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import "./Inventory.css";

const initialSummary = {
  totalProducts: 0,
  totalUnits: 0,
  stockValue: 0,
  lowStockProducts: 0,
  outOfStockProducts: 0,
};

const initialPagination = {
  page: 1,
  pageSize: 25,
  totalRows: 0,
  totalPages: 1,
};

const initialAdjustment = {
  direction: "increase",
  quantity: "",
  notes: "",
  serialText: "",
  selectedSerials: [],
};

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
    return "No movement yet";
  }

  const parsed =
    new Date(`${value}Z`);

  if (
    Number.isNaN(
      parsed.getTime(),
    )
  ) {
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

function movementName(value) {
  const names = {
    opening: "Opening Stock",
    purchase: "Purchase",
    sale: "Sale",
    return: "Returned to Stock",
    adjustment_in:
      "Manual Increase",
    adjustment_out:
      "Manual Decrease",
    damaged: "Damaged",
    warranty: "Warranty",
  };

  return names[value] ||
    String(value || "Movement")
      .replaceAll("_", " ");
}

function Inventory() {
  const [products, setProducts] =
    useState([]);

  const [summary, setSummary] =
    useState(initialSummary);

  const [
    pagination,
    setPagination,
  ] = useState(initialPagination);

  const [search, setSearch] =
    useState("");

  const [status, setStatus] =
    useState("active");

  const [page, setPage] =
    useState(1);

  const [pageSize, setPageSize] =
    useState(25);

  const [loading, setLoading] =
    useState(true);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  const [
    selectedProduct,
    setSelectedProduct,
  ] = useState(null);

  const [
    adjustment,
    setAdjustment,
  ] = useState(
    initialAdjustment,
  );

  const [
    availableSerials,
    setAvailableSerials,
  ] = useState([]);

  const [
    adjustmentSaving,
    setAdjustmentSaving,
  ] = useState(false);

  const [
    historyData,
    setHistoryData,
  ] = useState(null);

  const [
    historyLoading,
    setHistoryLoading,
  ] = useState(false);

  const loadInventory =
    useCallback(
      async () => {
        setLoading(true);
        setError("");

        try {
          const result =
            await window.electronAPI.inventory.list({
              search,
              status,
              page,
              pageSize,
            });

          if (!result.success) {
            throw new Error(
              result.message,
            );
          }

          setProducts(
            result.data.products,
          );

          setSummary(
            result.data.summary,
          );

          setPagination(
            result.data.pagination,
          );

          if (
            result.data.pagination.page
              !== page
          ) {
            setPage(
              result.data.pagination.page,
            );
          }
        } catch (loadError) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load inventory.",
          );
        } finally {
          setLoading(false);
        }
      },
      [
        search,
        status,
        page,
        pageSize,
      ],
    );

  useEffect(() => {
    const timer =
      setTimeout(
        loadInventory,
        220,
      );

    return () =>
      clearTimeout(timer);
  }, [loadInventory]);

  useEffect(() => {
    setPage(1);
  }, [
    search,
    status,
    pageSize,
  ]);

  const displayedRange =
    useMemo(
      () => {
        if (
          pagination.totalRows === 0
        ) {
          return "0 products";
        }

        const start =
          (
            pagination.page - 1
          ) *
          pagination.pageSize
          +
          1;

        const end =
          Math.min(
            pagination.page *
              pagination.pageSize,
            pagination.totalRows,
          );

        return `${start}-${end} of ${pagination.totalRows}`;
      },
      [pagination],
    );

  async function openAdjustment(
    product,
  ) {
    setMessage("");
    setError("");
    setSelectedProduct(product);

    setAdjustment({
      ...initialAdjustment,
      direction: "increase",
    });

    setAvailableSerials([]);

    if (product.trackSerials === 1) {
      const result =
        await window.electronAPI.inventory.getSerials(
          product.id,
        );

      if (!result.success) {
        setError(result.message);
        setSelectedProduct(null);
        return;
      }

      setAvailableSerials(
        result.data,
      );
    }
  }

  function closeAdjustment() {
    if (adjustmentSaving) {
      return;
    }

    setSelectedProduct(null);
    setAvailableSerials([]);
    setAdjustment(
      initialAdjustment,
    );
  }

  function serialsFromText() {
    return adjustment.serialText
      .split(/\r?\n|,/g)
      .map((serial) =>
        serial.trim(),
      )
      .filter(Boolean);
  }

  function toggleSelectedSerial(
    serialNumber,
  ) {
    setAdjustment(
      (current) => ({
        ...current,

        selectedSerials:
          current.selectedSerials.includes(
            serialNumber,
          )
            ? current.selectedSerials.filter(
                (serial) =>
                  serial !==
                  serialNumber,
              )
            : [
                ...current.selectedSerials,
                serialNumber,
              ],
      }),
    );
  }

  async function saveAdjustment() {
    if (!selectedProduct) {
      return;
    }

    setAdjustmentSaving(true);
    setMessage("");
    setError("");

    try {
      const isSerialTracked =
        selectedProduct.trackSerials === 1;

      const serialNumbers =
        isSerialTracked
          ? (
              adjustment.direction ===
              "increase"
                ? serialsFromText()
                : adjustment.selectedSerials
            )
          : [];

      const result =
        await window.electronAPI.inventory.adjust({
          productId:
            selectedProduct.id,

          direction:
            adjustment.direction,

          quantity:
            adjustment.quantity,

          notes:
            adjustment.notes,

          serialNumbers,
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setMessage(
        result.data.message,
      );

      closeAdjustment();

      await loadInventory();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to adjust stock.",
      );
    } finally {
      setAdjustmentSaving(false);
    }
  }

  async function openHistory(
    product,
  ) {
    setHistoryLoading(true);
    setHistoryData({
      product,
      movements: [],
    });
    setError("");

    try {
      const result =
        await window.electronAPI.inventory.getHistory(
          product.id,
        );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setHistoryData(
        result.data,
      );
    } catch (historyError) {
      setHistoryData(null);

      setError(
        historyError instanceof Error
          ? historyError.message
          : "Unable to load stock details.",
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  const serialIncreaseCount =
    serialsFromText().length;

  const serialDecreaseCount =
    adjustment.selectedSerials.length;

  return (
    <section className="inventory-page">
      <header className="inventory-header">
        <div>
          <p>STOCK MANAGEMENT</p>

          <h1>Inventory</h1>

          <span>
            Each product has one row. Only the current stock is shown and updated automatically.
          </span>
        </div>

        <button
          type="button"
          className="inventory-refresh-button"
          disabled={loading}
          onClick={loadInventory}
        >
          <RefreshCw
            size={17}
            className={
              loading
                ? "spin"
                : ""
            }
          />

          Refresh
        </button>
      </header>

      {message && (
        <div className="inventory-message success">
          {message}
        </div>
      )}

      {error && (
        <div className="inventory-message error">
          {error}
        </div>
      )}

      <div className="inventory-summary-grid">
        <article>
          <div className="inventory-summary-icon purple">
            <Boxes size={21} />
          </div>

          <div>
            <span>Active Products</span>
            <strong>
              {summary.totalProducts}
            </strong>
          </div>
        </article>

        <article>
          <div className="inventory-summary-icon green">
            <PackageCheck size={21} />
          </div>

          <div>
            <span>Available Units</span>
            <strong>
              {summary.totalUnits}
            </strong>
          </div>
        </article>

        <article>
          <div className="inventory-summary-icon blue">
            <ArrowDownToLine size={21} />
          </div>

          <div>
            <span>Stock Value</span>
            <strong>
              {formatCurrency(
                summary.stockValue,
              )}
            </strong>
          </div>
        </article>

        <article>
          <div className="inventory-summary-icon orange">
            <PackageX size={21} />
          </div>

          <div>
            <span>Low / Out of Stock</span>
            <strong>
              {summary.lowStockProducts}
              {" / "}
              {summary.outOfStockProducts}
            </strong>
          </div>
        </article>
      </div>

      <section className="inventory-panel">
        <div className="inventory-toolbar">
          <label className="inventory-search">
            <Search size={18} />

            <input
              type="search"
              value={search}
              placeholder="Search product, code, barcode, brand or model..."
              onChange={(event) =>
                setSearch(
                  event.target.value,
                )
              }
            />
          </label>

          <label className="inventory-filter">
            <SlidersHorizontal size={17} />

            <select
              value={status}
              onChange={(event) =>
                setStatus(
                  event.target.value,
                )
              }
            >
              <option value="active">
                Active Products
              </option>

              <option value="low-stock">
                Low Stock
              </option>

              <option value="out-of-stock">
                Out of Stock
              </option>

              <option value="inactive">
                Inactive Products
              </option>

              <option value="all">
                All Products
              </option>
            </select>
          </label>

          <label className="inventory-page-size">
            <span>Rows</span>

            <select
              value={pageSize}
              onChange={(event) =>
                setPageSize(
                  Number(
                    event.target.value,
                  ),
                )
              }
            >
              <option value="10">10</option>
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="100">100</option>
            </select>
          </label>
        </div>

        <div className="inventory-table-shell">
          <table className="inventory-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Product</th>
                <th>Brand / Model</th>
                <th>Category</th>
                <th>Current Stock</th>
                <th>Damaged Returns</th>
                <th>Low Limit</th>
                <th>Last Updated</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    className="inventory-empty"
                    colSpan="9"
                  >
                    Loading inventory...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td
                    className="inventory-empty"
                    colSpan="9"
                  >
                    No matching products found.
                  </td>
                </tr>
              ) : (
                products.map(
                  (product) => (
                    <tr key={product.id}>
                      <td>
                        <strong>
                          {product.productCode}
                        </strong>

                        {product.barcode && (
                          <small>
                            {product.barcode}
                          </small>
                        )}
                      </td>

                      <td>
                        <strong>
                          {product.name}
                        </strong>

                        {product.variant && (
                          <small>
                            {product.variant}
                          </small>
                        )}
                      </td>

                      <td>
                        <span>
                          {product.brandName}
                        </span>

                        <small>
                          {product.model ||
                            "No model"}
                        </small>
                      </td>

                      <td>
                        {product.categoryName}
                      </td>

                      <td>
                        <span
                          className={`inventory-stock-badge ${product.stockStatus}`}
                        >
                          {product.currentStock}
                        </span>

                        {product.trackSerials ===
                          1 && (
                          <small>
                            {product.availableSerials}
                            {" serial(s) available"}
                          </small>
                        )}
                      </td>

                      <td>
                        {Number(
                          product.damagedQuantity ||
                          0,
                        ) > 0 ? (
                          <span className="inventory-damaged-badge">
                            {product.damagedQuantity}
                            {" damaged"}
                          </span>
                        ) : (
                          <span className="inventory-no-damage">
                            None
                          </span>
                        )}

                        {Number(
                          product.warrantyQuantity ||
                          0,
                        ) > 0 && (
                          <small>
                            {product.warrantyQuantity}
                            {" warranty"}
                          </small>
                        )}
                      </td>

                      <td>
                        {product.lowStockLimit}
                      </td>

                      <td>
                        <span>
                          {formatDate(
                            product.lastMovementAt,
                          )}
                        </span>
                      </td>

                      <td>
                        <div className="inventory-row-actions">
                          <button
                            type="button"
                            className="inventory-history-button"
                            onClick={() =>
                              openHistory(
                                product,
                              )
                            }
                          >
                            <History size={15} />
                            Details
                          </button>

                          <button
                            type="button"
                            className="inventory-adjust-button"
                            disabled={
                              product.isActive !== 1
                            }
                            onClick={() =>
                              openAdjustment(
                                product,
                              )
                            }
                          >
                            <SlidersHorizontal size={15} />
                            Adjust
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

        <footer className="inventory-pagination">
          <span>{displayedRange}</span>

          <div>
            <button
              type="button"
              disabled={
                pagination.page <= 1 ||
                loading
              }
              onClick={() =>
                setPage(
                  (current) =>
                    current - 1,
                )
              }
            >
              <ChevronLeft size={17} />
              Previous
            </button>

            <strong>
              Page {pagination.page}
              {" of "}
              {pagination.totalPages}
            </strong>

            <button
              type="button"
              disabled={
                pagination.page >=
                  pagination.totalPages ||
                loading
              }
              onClick={() =>
                setPage(
                  (current) =>
                    current + 1,
                )
              }
            >
              Next
              <ChevronRight size={17} />
            </button>
          </div>
        </footer>
      </section>

      {selectedProduct && (
        <div
          className="inventory-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              closeAdjustment();
            }
          }}
        >
          <section
            className="inventory-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Adjust stock"
          >
            <header>
              <div>
                <SlidersHorizontal size={21} />

                <div>
                  <h2>Adjust Stock</h2>

                  <span>
                    {selectedProduct.name}
                    {" | Current: "}
                    {selectedProduct.currentStock}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={closeAdjustment}
              >
                <X size={19} />
              </button>
            </header>

            <div className="inventory-modal-body">
              <div className="inventory-direction-buttons">
                <button
                  type="button"
                  className={
                    adjustment.direction ===
                    "increase"
                      ? "active increase"
                      : ""
                  }
                  onClick={() =>
                    setAdjustment({
                      ...initialAdjustment,
                      direction:
                        "increase",
                    })
                  }
                >
                  <ArrowDownToLine size={18} />
                  Increase Stock
                </button>

                <button
                  type="button"
                  className={
                    adjustment.direction ===
                    "decrease"
                      ? "active decrease"
                      : ""
                  }
                  onClick={() =>
                    setAdjustment({
                      ...initialAdjustment,
                      direction:
                        "decrease",
                    })
                  }
                >
                  <ArrowUpFromLine size={18} />
                  Decrease Stock
                </button>
              </div>

              {selectedProduct.trackSerials ===
              1 ? (
                adjustment.direction ===
                "increase" ? (
                  <label className="inventory-modal-field">
                    <span>
                      New Serial / IMEI Values *
                    </span>

                    <textarea
                      value={
                        adjustment.serialText
                      }
                      placeholder={"Enter one serial or IMEI per line\nExample:\nIMEI-001\nIMEI-002"}
                      onChange={(event) =>
                        setAdjustment({
                          ...adjustment,
                          serialText:
                            event.target.value,
                        })
                      }
                    />

                    <small>
                      Quantity to add:
                      {" "}
                      <strong>
                        {serialIncreaseCount}
                      </strong>
                    </small>
                  </label>
                ) : (
                  <div className="inventory-serial-picker">
                    <header>
                      <div>
                        <strong>
                          Select Serial / IMEI Values
                        </strong>

                        <span>
                          Selected:
                          {" "}
                          {serialDecreaseCount}
                        </span>
                      </div>
                    </header>

                    {availableSerials.length ===
                    0 ? (
                      <div className="inventory-no-serials">
                        No available serials found.
                      </div>
                    ) : (
                      <div className="inventory-serial-list">
                        {availableSerials.map(
                          (serial) => (
                            <label
                              key={serial.id}
                            >
                              <input
                                type="checkbox"
                                checked={adjustment.selectedSerials.includes(
                                  serial.serialNumber,
                                )}
                                onChange={() =>
                                  toggleSelectedSerial(
                                    serial.serialNumber,
                                  )
                                }
                              />

                              <span>
                                {serial.serialNumber}
                              </span>
                            </label>
                          ),
                        )}
                      </div>
                    )}
                  </div>
                )
              ) : (
                <label className="inventory-modal-field">
                  <span>Quantity *</span>

                  <input
                    type="number"
                    min="1"
                    value={
                      adjustment.quantity
                    }
                    placeholder="Enter quantity"
                    onChange={(event) =>
                      setAdjustment({
                        ...adjustment,
                        quantity:
                          event.target.value,
                      })
                    }
                  />
                </label>
              )}

              <label className="inventory-modal-field">
                <span>Reason / Note</span>

                <textarea
                  value={
                    adjustment.notes
                  }
                  placeholder="Example: physical count correction, damaged unit, extra stock received"
                  onChange={(event) =>
                    setAdjustment({
                      ...adjustment,
                      notes:
                        event.target.value,
                    })
                  }
                />
              </label>

              <div className="inventory-adjustment-preview">
                <span>
                  Current Stock
                  <strong>
                    {selectedProduct.currentStock}
                  </strong>
                </span>

                <span>
                  Change
                  <strong>
                    {adjustment.direction ===
                    "increase"
                      ? "+"
                      : "-"}
                    {selectedProduct.trackSerials ===
                    1
                      ? (
                          adjustment.direction ===
                          "increase"
                            ? serialIncreaseCount
                            : serialDecreaseCount
                        )
                      : Number(
                          adjustment.quantity ||
                          0,
                        )}
                  </strong>
                </span>
              </div>
            </div>

            <footer>
              <button
                type="button"
                className="inventory-cancel-button"
                onClick={closeAdjustment}
              >
                Cancel
              </button>

              <button
                type="button"
                className="inventory-save-button"
                disabled={
                  adjustmentSaving
                }
                onClick={saveAdjustment}
              >
                {adjustmentSaving
                  ? "Saving..."
                  : "Save Stock Adjustment"}
              </button>
            </footer>
          </section>
        </div>
      )}

      {historyData && (
        <div
          className="inventory-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              setHistoryData(null);
            }
          }}
        >
          <section
            className="inventory-history-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Stock movement details"
          >
            <header>
              <div>
                <Clock3 size={21} />

                <div>
                  <h2>Stock Details</h2>

                  <span>
                    {historyData.product.name}
                    {" | Current Stock: "}
                    {historyData.product.currentStock}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setHistoryData(null)
                }
              >
                <X size={19} />
              </button>
            </header>

            <div className="inventory-history-table-shell">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Movement</th>
                    <th>Quantity</th>
                    <th>Previous</th>
                    <th>New Stock</th>
                    <th>User</th>
                    <th>Note</th>
                  </tr>
                </thead>

                <tbody>
                  {historyLoading ? (
                    <tr>
                      <td
                        className="inventory-empty"
                        colSpan="7"
                      >
                        Loading stock details...
                      </td>
                    </tr>
                  ) : historyData.movements.length ===
                    0 ? (
                    <tr>
                      <td
                        className="inventory-empty"
                        colSpan="7"
                      >
                        No stock movements found.
                      </td>
                    </tr>
                  ) : (
                    historyData.movements.map(
                      (movement) => (
                        <tr key={movement.id}>
                          <td>
                            {formatDate(
                              movement.createdAt,
                            )}
                          </td>

                          <td>
                            {movementName(
                              movement.movementType,
                            )}
                          </td>

                          <td>
                            {movement.quantity}
                          </td>

                          <td>
                            {movement.previousStock}
                          </td>

                          <td>
                            <strong>
                              {movement.newStock}
                            </strong>
                          </td>

                          <td>
                            {movement.userName}
                          </td>

                          <td>
                            {movement.notes ||
                              "-"}
                          </td>
                        </tr>
                      ),
                    )
                  )}
                </tbody>
              </table>
            </div>

            <footer>
              Only the latest 100 movements are shown.
              The main Inventory screen always keeps one row per product.
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}

export default Inventory;
