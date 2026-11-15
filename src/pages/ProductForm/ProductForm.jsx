import {
  ArrowLeft,
  Save,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
} from "react";
import "./ProductForm.css";

const emptyForm = {
  productCode: "",
  barcode: "",
  name: "",
  categoryName: "",
  brandName: "",
  model: "",
  variant: "",
  color: "",
  rackLocation: "",
  purchasePrice: "",
  cashSalePrice: "",
  installmentSalePrice: "",
  openingStock: "0",
  lowStockLimit: "0",
  trackSerials: false,
  warrantyDuration: "",
  notes: "",
  serialText: "",
};

function ProductForm({
  onNavigate,
  pageContext,
}) {
  const productId =
    pageContext?.productId ?? null;

  const isEditing = Boolean(productId);

  const [form, setForm] =
    useState(emptyForm);

  const [categories, setCategories] =
    useState([]);

  const [brands, setBrands] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState("");

  const serialNumbers = useMemo(
    () =>
      form.serialText
        .split(/\r?\n/)
        .map((serial) => serial.trim())
        .filter(Boolean),
    [form.serialText],
  );

  useEffect(() => {
    async function loadForm() {
      setLoading(true);
      setError("");

      try {
        const metadataResult =
          await window.electronAPI.products.getMetadata();

        if (!metadataResult.success) {
          throw new Error(
            metadataResult.message,
          );
        }

        setCategories(
          metadataResult.data.categories,
        );

        setBrands(
          metadataResult.data.brands,
        );

        if (isEditing) {
          const productResult =
            await window.electronAPI.products.get(
              productId,
            );

          if (!productResult.success) {
            throw new Error(
              productResult.message,
            );
          }

          const product =
            productResult.data;

          setForm({
            productCode:
              product.productCode || "",
            barcode:
              product.barcode || "",
            name: product.name || "",
            categoryName:
              product.categoryName || "",
            brandName:
              product.brandName || "",
            model: product.model || "",
            variant:
              product.variant || "",
            color: product.color || "",
            rackLocation:
              product.rackLocation || "",
            purchasePrice: String(
              product.purchasePrice ?? 0,
            ),
            cashSalePrice: String(
              product.cashSalePrice ?? 0,
            ),
            installmentSalePrice:
              String(
                product.installmentSalePrice ??
                  0,
              ),
            openingStock: String(
              product.stockQuantity ?? 0,
            ),
            lowStockLimit: String(
              product.lowStockLimit ?? 0,
            ),
            trackSerials:
              product.trackSerials === 1,
            warrantyDuration:
              product.warrantyDuration || "",
            notes: product.notes || "",
            serialText:
              product.serialNumbers.join(
                "\n",
              ),
          });
        }
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load product form.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadForm();
  }, [isEditing, productId]);

  function updateField(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setSaving(true);
    setError("");

    const payload = {
      id: productId,
      productCode: form.productCode,
      barcode: form.barcode,
      name: form.name,
      categoryName: form.categoryName,
      brandName: form.brandName,
      model: form.model,
      variant: form.variant,
      color: form.color,
      rackLocation: form.rackLocation,
      purchasePrice:
        form.purchasePrice || 0,
      cashSalePrice:
        form.cashSalePrice || 0,
      installmentSalePrice:
        form.installmentSalePrice || 0,
      openingStock:
        form.openingStock || 0,
      lowStockLimit:
        form.lowStockLimit || 0,
      trackSerials:
        form.trackSerials,
      warrantyDuration:
        form.warrantyDuration,
      notes: form.notes,
      serialNumbers,
    };

    try {
      const result = isEditing
        ? await window.electronAPI.products.update(
            payload,
          )
        : await window.electronAPI.products.create(
            payload,
          );

      if (!result.success) {
        throw new Error(result.message);
      }

      onNavigate("products", {
        successMessage:
          result.data.message,
      });
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save product.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="product-form-loading">
        Loading product form...
      </section>
    );
  }

  return (
    <section className="record-page product-form-page">
      <header className="record-header">
        <div>
          <p className="product-form-eyebrow">
            Product Management
          </p>

          <h1>
            {isEditing
              ? "Edit Product"
              : "Add Product"}
          </h1>

          <p>
            {isEditing
              ? "Update product information and prices."
              : "Add a new electronics product to inventory."}
          </p>
        </div>

        <button
          type="button"
          className="outline-button"
          onClick={() =>
            onNavigate("products")
          }
        >
          <ArrowLeft size={17} />
          Back to Products
        </button>
      </header>

      {error && (
        <div className="product-form-error">
          {error}
        </div>
      )}

      <form
        className="record-grid"
        onSubmit={handleSubmit}
      >
        <section className="record-card">
          <header className="record-card-header">
            <h2>
              Basic Product Information
            </h2>

            <p>
              Product identity, category,
              brand and model.
            </p>
          </header>

          <div className="record-card-body">
            <div className="record-field-grid three-column">
              <div className="record-field">
                <label>Product Name *</label>

                <input
                  required
                  value={form.name}
                  placeholder="e.g. Samsung LED TV"
                  onChange={(event) =>
                    updateField(
                      "name",
                      event.target.value,
                    )
                  }
                />
              </div>

              <div className="record-field">
                <label>Product Code *</label>

                <input
                  required
                  value={form.productCode}
                  placeholder="e.g. LED-0001"
                  onChange={(event) =>
                    updateField(
                      "productCode",
                      event.target.value,
                    )
                  }
                />
              </div>

              <div className="record-field">
                <label>Barcode</label>

                <input
                  value={form.barcode}
                  placeholder="Scan or enter barcode"
                  onChange={(event) =>
                    updateField(
                      "barcode",
                      event.target.value,
                    )
                  }
                />
              </div>

              <div className="record-field product-category-field">
                <label>Category</label>

                <input
                  list="product-categories"
                  value={form.categoryName}
                  placeholder="Select or type a new category"
                  onChange={(event) =>
                    updateField(
                      "categoryName",
                      event.target.value,
                    )
                  }
                />

                <datalist id="product-categories">
                  {categories.map((category) => (
                    <option
                      key={category.id}
                      value={category.name}
                    />
                  ))}
                </datalist>

                <small>
                  Choose an existing category or type a new one.
                </small>
              </div>

              <div className="record-field">
                <label>Brand</label>

                <input
                  list="product-brands"
                  value={form.brandName}
                  placeholder="Enter or select brand"
                  onChange={(event) =>
                    updateField(
                      "brandName",
                      event.target.value,
                    )
                  }
                />

                <datalist id="product-brands">
                  {brands.map((brand) => (
                    <option
                      key={brand.id}
                      value={brand.name}
                    />
                  ))}
                </datalist>
              </div>

              <div className="record-field">
                <label>Model</label>

                <input
                  value={form.model}
                  placeholder="Model number"
                  onChange={(event) =>
                    updateField(
                      "model",
                      event.target.value,
                    )
                  }
                />
              </div>

              <div className="record-field">
                <label>
                  Variant / Capacity
                </label>

                <input
                  value={form.variant}
                  placeholder="Size, storage or capacity"
                  onChange={(event) =>
                    updateField(
                      "variant",
                      event.target.value,
                    )
                  }
                />
              </div>

              <div className="record-field">
                <label>Color</label>

                <input
                  value={form.color}
                  placeholder="Product color"
                  onChange={(event) =>
                    updateField(
                      "color",
                      event.target.value,
                    )
                  }
                />
              </div>

              <div className="record-field">
                <label>
                  Rack / Location
                </label>

                <input
                  value={form.rackLocation}
                  placeholder="Stock location"
                  onChange={(event) =>
                    updateField(
                      "rackLocation",
                      event.target.value,
                    )
                  }
                />
              </div>
            </div>
          </div>
        </section>

        <section className="record-card">
          <header className="record-card-header">
            <h2>Pricing and Stock</h2>

            <p>
              Purchase, cash and installment
              prices.
            </p>
          </header>

          <div className="record-card-body">
            <div className="record-field-grid three-column">
              <div className="record-field">
                <label>
                  Purchase Price *
                </label>

                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.purchasePrice}
                  onChange={(event) =>
                    updateField(
                      "purchasePrice",
                      event.target.value,
                    )
                  }
                />
              </div>

              <div className="record-field">
                <label>
                  Cash Sale Price *
                </label>

                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.cashSalePrice}
                  onChange={(event) =>
                    updateField(
                      "cashSalePrice",
                      event.target.value,
                    )
                  }
                />
              </div>

              <div className="record-field">
                <label>
                  Installment Sale Price
                </label>

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={
                    form.installmentSalePrice
                  }
                  onChange={(event) =>
                    updateField(
                      "installmentSalePrice",
                      event.target.value,
                    )
                  }
                />
              </div>

              <div className="record-field">
                <label>
                  {isEditing
                    ? "Current Stock"
                    : "Opening Stock"}
                </label>

                <input
                  type="number"
                  min="0"
                  value={form.openingStock}
                  disabled={isEditing}
                  onChange={(event) =>
                    updateField(
                      "openingStock",
                      event.target.value,
                    )
                  }
                />
              </div>

              <div className="record-field">
                <label>
                  Low Stock Limit
                </label>

                <input
                  type="number"
                  min="0"
                  value={form.lowStockLimit}
                  onChange={(event) =>
                    updateField(
                      "lowStockLimit",
                      event.target.value,
                    )
                  }
                />
              </div>

              <div className="record-field">
                <label>
                  Warranty Duration
                </label>

                <input
                  value={
                    form.warrantyDuration
                  }
                  placeholder="e.g. 12 months"
                  onChange={(event) =>
                    updateField(
                      "warrantyDuration",
                      event.target.value,
                    )
                  }
                />
              </div>
            </div>
          </div>
        </section>

        <section className="record-card">
          <header className="record-card-header">
            <h2>
              Serial / IMEI Tracking
            </h2>

            <p>
              Track every individual electronic
              unit when required.
            </p>
          </header>

          <div className="record-card-body">
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={form.trackSerials}
                onChange={(event) =>
                  updateField(
                    "trackSerials",
                    event.target.checked,
                  )
                }
              />

              Track individual serial number
              or IMEI
            </label>

            {form.trackSerials &&
              !isEditing && (
                <div className="record-field product-serial-field">
                  <label>
                    Serial Numbers / IMEI
                  </label>

                  <textarea
                    value={form.serialText}
                    placeholder={
                      "Enter one serial number per line.\nThe number of serials must match opening stock."
                    }
                    onChange={(event) =>
                      updateField(
                        "serialText",
                        event.target.value,
                      )
                    }
                  />

                  <small>
                    {serialNumbers.length}
                    {" serial number(s) entered"}
                  </small>
                </div>
              )}

            <div className="record-field product-notes-field">
              <label>Notes</label>

              <textarea
                value={form.notes}
                placeholder="Additional product information"
                onChange={(event) =>
                  updateField(
                    "notes",
                    event.target.value,
                  )
                }
              />
            </div>

            <div className="record-actions">
              <button
                type="button"
                className="outline-button"
                onClick={() =>
                  onNavigate("products")
                }
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button product-save-button"
                disabled={saving}
              >
                <Save size={17} />

                {saving
                  ? "Saving..."
                  : isEditing
                    ? "Update Product"
                    : "Save Product"}
              </button>
            </div>
          </div>
        </section>
      </form>
    </section>
  );
}

export default ProductForm;
