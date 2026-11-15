import {
  Check,
  ChevronDown,
  Edit3,
  PackagePlus,
  Power,
  PowerOff,
  RefreshCcw,
  Search,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import "./Products.css";

function formatCurrency(value) {
  return `PKR ${Number(value || 0).toLocaleString("en-PK")}`;
}

function FilterDropdown({
  label,
  options,
  value,
  onChange,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const selectedOption =
    options.find((option) => String(option.value) === String(value)) ||
    options[0];

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  return (
    <div className="products-filter-dropdown" ref={containerRef}>
      <button
        type="button"
        className={`products-filter-trigger${open ? " is-open" : ""}`}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span>{selectedOption.label}</span>
        <ChevronDown size={17} />
      </button>

      {open && (
        <div className="products-filter-menu" role="listbox">
          {options.map((option) => {
            const isSelected =
              String(option.value) === String(value);

            return (
              <button
                key={String(option.value)}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`products-filter-option${
                  isSelected ? " selected" : ""
                }`}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                <span>{option.label}</span>
                {isSelected && <Check size={16} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Products({ onNavigate, pageContext }) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [summary, setSummary] = useState({
    totalProducts: 0,
    totalUnits: 0,
    lowStockProducts: 0,
    outOfStockProducts: 0,
  });
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("active");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(
    pageContext?.successMessage || "",
  );

  const loadProducts = useCallback(async () => {
    setLoading(true);

    try {
      if (!window.electronAPI?.products) {
        throw new Error("Product service is unavailable.");
      }

      const [metadataResult, productsResult] = await Promise.all([
        window.electronAPI.products.getMetadata(),
        window.electronAPI.products.list({
          search,
          categoryId,
          status,
        }),
      ]);

      if (!metadataResult.success) {
        throw new Error(metadataResult.message);
      }

      if (!productsResult.success) {
        throw new Error(productsResult.message);
      }

      setCategories(metadataResult.data.categories);
      setProducts(productsResult.data.products);
      setSummary(productsResult.data.summary);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to load products.",
      );
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, status]);

  useEffect(() => {
    const timeout = setTimeout(loadProducts, 250);
    return () => clearTimeout(timeout);
  }, [loadProducts]);

  async function toggleProduct(product) {
    const action = product.isActive ? "deactivate" : "activate";
    const confirmed = window.confirm(
      `Are you sure you want to ${action} "${product.name}"?`,
    );

    if (!confirmed) {
      return;
    }

    const result = await window.electronAPI.products.setActive(
      product.id,
      !product.isActive,
    );

    if (!result.success) {
      setMessage(result.message);
      return;
    }

    setMessage(result.data.message);
    await loadProducts();
  }

  const categoryOptions = [
    { value: "", label: "All Categories" },
    ...categories.map((category) => ({
      value: String(category.id),
      label: category.name,
    })),
  ];

  const statusOptions = [
    { value: "active", label: "Active Products" },
    { value: "inactive", label: "Inactive Products" },
    { value: "low-stock", label: "Low Stock Products" },
    { value: "all", label: "All Products" },
  ];

  return (
    <section className="products-page">
      <header className="products-header">
        <div>
          <p className="products-eyebrow">Product Management</p>
          <h1>Products</h1>
          <span>
            Manage electronics products, prices, stock and serial tracking.
          </span>
        </div>

        <button
          type="button"
          className="products-add-button"
          onClick={() => onNavigate("productForm")}
        >
          <PackagePlus size={18} />
          Add Product
        </button>
      </header>

      {message && <div className="products-message">{message}</div>}

      <div className="products-summary-grid">
        <article>
          <span>Total Products</span>
          <strong>{summary.totalProducts}</strong>
        </article>
        <article>
          <span>Available Stock</span>
          <strong>{summary.totalUnits}</strong>
        </article>
        <article>
          <span>Low Stock</span>
          <strong>{summary.lowStockProducts}</strong>
        </article>
        <article>
          <span>Out of Stock</span>
          <strong>{summary.outOfStockProducts}</strong>
        </article>
      </div>

      <section className="products-panel">
        <div className="products-toolbar">
          <label className="products-search">
            <Search size={18} />
            <input
              type="search"
              value={search}
              placeholder="Search name, code, barcode or model..."
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <FilterDropdown
            label="Filter by category"
            options={categoryOptions}
            value={categoryId}
            onChange={setCategoryId}
          />

          <FilterDropdown
            label="Filter by product status"
            options={statusOptions}
            value={status}
            onChange={setStatus}
          />

          <button
            type="button"
            className="products-refresh-button"
            onClick={loadProducts}
            title="Refresh products"
          >
            <RefreshCcw size={17} />
          </button>
        </div>

        <div className="products-table-shell">
          <table className="products-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Product</th>
                <th>Brand / Model</th>
                <th>Category</th>
                <th>Cash Price</th>
                <th>Installment</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td className="products-empty" colSpan="9">
                    Loading products...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td className="products-empty" colSpan="9">
                    No products found.
                  </td>
                </tr>
              ) : (
                products.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <strong>{product.productCode}</strong>
                      {product.barcode && <small>{product.barcode}</small>}
                    </td>
                    <td>
                      <strong>{product.name}</strong>
                      {product.variant && <small>{product.variant}</small>}
                    </td>
                    <td>
                      <span>{product.brandName || "No brand"}</span>
                      <small>{product.model || "No model"}</small>
                    </td>
                    <td>{product.categoryName || "Uncategorized"}</td>
                    <td>{formatCurrency(product.cashSalePrice)}</td>
                    <td>{formatCurrency(product.installmentSalePrice)}</td>
                    <td>
                      <span
                        className={
                          product.isLowStock
                            ? "stock-badge low"
                            : "stock-badge"
                        }
                      >
                        {product.stockQuantity}
                      </span>
                    </td>
                    <td>
                      <span
                        className={
                          product.isActive
                            ? "product-status active"
                            : "product-status inactive"
                        }
                      >
                        {product.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className="product-actions">
                        <button
                          type="button"
                          title="Edit product"
                          onClick={() =>
                            onNavigate("productForm", {
                              productId: product.id,
                            })
                          }
                        >
                          <Edit3 size={16} />
                        </button>

                        <button
                          type="button"
                          title={
                            product.isActive
                              ? "Deactivate product"
                              : "Activate product"
                          }
                          onClick={() => toggleProduct(product)}
                        >
                          {product.isActive ? (
                            <PowerOff size={16} />
                          ) : (
                            <Power size={16} />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}

export default Products;