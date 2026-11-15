import {
  ChevronDown,
  Eye,
  FileText,
  Printer,
  ReceiptText,
  Save,
  Settings2,
} from "lucide-react";

import {
  useMemo,
  useState,
} from "react";

import ReceiptPreviewModal from "../ReceiptPreviewModal/ReceiptPreviewModal";

import "./ReceiptDesigner.css";

function isChecked(form, key) {
  return String(
    form[key] ?? "1",
  ) !== "0";
}

function money(value, currency) {
  return `${currency || "PKR"} ${Number(value || 0).toLocaleString(
    "en-PK",
    {
      maximumFractionDigits: 2,
    },
  )}`;
}

function Toggle({
  form,
  settingKey,
  label,
  updateField,
}) {
  return (
    <label className="receipt-toggle">
      <input
        type="checkbox"
        checked={isChecked(
          form,
          settingKey,
        )}
        onChange={(event) =>
          updateField(
            settingKey,
            event.target.checked
              ? "1"
              : "0",
          )
        }
      />

      <span>{label}</span>
    </label>
  );
}

function PreviewHeader({
  form,
  copyLabel,
}) {
  const phones = [
    form.phone,
    form.alternate_phone,
  ].filter(Boolean);

  return (
    <>
      {isChecked(
        form,
        "receipt_show_copy_label",
      ) && (
        <div className="preview-copy-label">
          {copyLabel}
        </div>
      )}

      <header className="preview-shop-header">
        <h4>
          {form.shop_name ||
            "Rana Electronics"}
        </h4>

        <div>
          {form.owner_name && (
            <span>
              Owner: {form.owner_name}
            </span>
          )}

          {phones.length > 0 && (
            <span>
              Phone: {phones.join(" | ")}
            </span>
          )}

          {form.address && (
            <span>{form.address}</span>
          )}
        </div>
      </header>
    </>
  );
}

function PreviewMetaRow({
  label,
  value,
}) {
  return (
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function SalePreview({
  form,
  copyLabel,
}) {
  return (
    <article className="receipt-preview-copy">
      <PreviewHeader
        form={form}
        copyLabel={copyLabel}
      />

      <h5>SALE RECEIPT</h5>

      <div className="preview-meta">
        <PreviewMetaRow
          label="Invoice"
          value="RE-20260723-0001"
        />

        <PreviewMetaRow
          label="Date"
          value="23 Jul 2026, 7:45 PM"
        />

        <PreviewMetaRow
          label="Customer"
          value="Walk-in Customer"
        />

        {isChecked(
          form,
          "receipt_show_customer_phone",
        ) && (
          <PreviewMetaRow
            label="Phone"
            value="0300-1234567"
          />
        )}

        {isChecked(
          form,
          "receipt_show_payment_method",
        ) && (
          <PreviewMetaRow
            label="Payment"
            value="Cash"
          />
        )}
      </div>

      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>Qty</th>
            <th>Total</th>
          </tr>
        </thead>

        <tbody>
          <tr>
            <td>
              <strong>
                Samsung LED TV 43"
              </strong>

              {isChecked(
                form,
                "receipt_show_item_code",
              ) && (
                <small>
                  TV-SAM-43-001
                </small>
              )}

              {isChecked(
                form,
                "receipt_show_serial",
              ) && (
                <small>
                  SN43RE2026001
                </small>
              )}
            </td>

            <td>1</td>

            <td>
              {money(
                120000,
                form.currency,
              )}
            </td>
          </tr>

          <tr>
            <td>
              <strong>
                Electric Iron
              </strong>

              {isChecked(
                form,
                "receipt_show_item_code",
              ) && (
                <small>IRON-001</small>
              )}
            </td>

            <td>1</td>

            <td>
              {money(
                65000,
                form.currency,
              )}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="preview-totals">
        <PreviewMetaRow
          label="Subtotal"
          value={money(
            185000,
            form.currency,
          )}
        />

        <PreviewMetaRow
          label={
            isChecked(
              form,
              "receipt_show_discount_percent",
            )
              ? "Discount (2.70%)"
              : "Discount"
          }
          value={money(
            5000,
            form.currency,
          )}
        />

        <div className="grand">
          <span>Grand Total</span>
          <strong>
            {money(
              180000,
              form.currency,
            )}
          </strong>
        </div>

        <PreviewMetaRow
          label="Paid"
          value={money(
            185000,
            form.currency,
          )}
        />

        <PreviewMetaRow
          label="Change"
          value={money(
            5000,
            form.currency,
          )}
        />
      </div>

      <footer>
        <span>{form.receipt_footer}</span>
        <span>
          {form.receipt_exchange_policy}
        </span>
      </footer>
    </article>
  );
}

function InstallmentAgreementPreview({
  form,
  copyLabel,
}) {
  return (
    <article className="receipt-preview-copy">
      <PreviewHeader
        form={form}
        copyLabel={copyLabel}
      />

      <h5>
        INSTALLMENT SALE AGREEMENT
      </h5>

      <div className="preview-meta">
        <PreviewMetaRow
          label="Account"
          value="INS-20260723-0001"
        />

        <PreviewMetaRow
          label="Customer"
          value="Sample Customer"
        />

        <PreviewMetaRow
          label="CNIC"
          value="35202-1234567-1"
        />

        <PreviewMetaRow
          label="Phone"
          value="0301-5555555"
        />
      </div>

      {isChecked(
        form,
        "receipt_show_guarantor",
      ) && (
        <div className="preview-box">
          <strong>Guarantor</strong>
          <span>
            Sample Guarantor â€¢ 0302-4444444
          </span>
        </div>
      )}

      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Qty</th>
            <th>Total</th>
          </tr>
        </thead>

        <tbody>
          <tr>
            <td>
              <strong>
                Refrigerator 14 Cu Ft
              </strong>

              {isChecked(
                form,
                "receipt_show_serial",
              ) && (
                <small>
                  RF20260723001
                </small>
              )}
            </td>

            <td>1</td>

            <td>
              {money(
                240000,
                form.currency,
              )}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="preview-totals">
        <PreviewMetaRow
          label="Total Price"
          value={money(
            240000,
            form.currency,
          )}
        />

        <PreviewMetaRow
          label="Down Payment"
          value={money(
            40000,
            form.currency,
          )}
        />

        <PreviewMetaRow
          label="10 Monthly Installments"
          value={money(
            20000,
            form.currency,
          )}
        />

        <div className="grand">
          <span>Outstanding</span>
          <strong>
            {money(
              200000,
              form.currency,
            )}
          </strong>
        </div>
      </div>

      {isChecked(
        form,
        "receipt_show_installment_schedule",
      ) && (
        <div className="preview-box">
          <strong>
            Payment Schedule
          </strong>
          <span>
            #1 â€” 23 Aug 2026 â€”
            {money(
              20000,
              form.currency,
            )}
          </span>
          <span>
            #2 â€” 23 Sep 2026 â€”
            {money(
              20000,
              form.currency,
            )}
          </span>
          <span>
            Remaining installments continue...
          </span>
        </div>
      )}

      <div className="preview-box">
        {form.receipt_installment_terms}
      </div>

      {isChecked(
        form,
        "receipt_show_signature_lines",
      ) && (
        <div className="preview-signatures">
          <span>
            Customer Signature
          </span>

          <span>
            Authorized Signature
          </span>
        </div>
      )}

      <footer>
        <span>{form.receipt_footer}</span>
      </footer>
    </article>
  );
}

function InstallmentPaymentPreview({
  form,
  copyLabel,
}) {
  return (
    <article className="receipt-preview-copy">
      <PreviewHeader
        form={form}
        copyLabel={copyLabel}
      />

      <h5>
        INSTALLMENT PAYMENT RECEIPT
      </h5>

      <div className="preview-meta">
        <PreviewMetaRow
          label="Receipt"
          value="IP-000001"
        />

        <PreviewMetaRow
          label="Account"
          value="INS-20260723-0001"
        />

        <PreviewMetaRow
          label="Customer"
          value="Sample Customer"
        />

        <PreviewMetaRow
          label="Method"
          value="Cash"
        />
      </div>

      <div className="preview-totals">
        <div className="grand">
          <span>
            Installment Received
          </span>

          <strong>
            {money(
              20000,
              form.currency,
            )}
          </strong>
        </div>

        <PreviewMetaRow
          label="Balance Before"
          value={money(
            200000,
            form.currency,
          )}
        />

        <PreviewMetaRow
          label="Total Paid"
          value={money(
            60000,
            form.currency,
          )}
        />

        {isChecked(
          form,
          "receipt_show_balance",
        ) && (
          <PreviewMetaRow
            label="Remaining Balance"
            value={money(
              180000,
              form.currency,
            )}
          />
        )}

        <PreviewMetaRow
          label="Next Due"
          value="23 Sep 2026"
        />
      </div>

      <footer>
        <span>
          Keep this receipt as proof
          of installment payment.
        </span>
      </footer>
    </article>
  );
}

function ReceiptDesigner({
  form,
  updateField,
  onSave,
  saving,
}) {
  const [samplePreview, setSamplePreview] =
    useState(null);

  const [previewAction, setPreviewAction] =
    useState("");

  const [previewType, setPreviewType] =
    useState("sale");

  const [printing, setPrinting] =
    useState(false);

  const [printMessage, setPrintMessage] =
    useState("");

  const copyLabels = useMemo(
    () =>
      form.receipt_copies_mode ===
      "customer_only"
        ? [
            form.receipt_customer_copy_label ||
              "CUSTOMER COPY",
          ]
        : [
            form.receipt_customer_copy_label ||
              "CUSTOMER COPY",
            form.receipt_shop_copy_label ||
              "SHOP COPY",
          ],
    [
      form.receipt_copies_mode,
      form.receipt_customer_copy_label,
      form.receipt_shop_copy_label,
    ],
  );

  async function testPrint() {
    setPrinting(true);
    setPrintMessage("");

    try {
      const result =
        await window.electronAPI.receipts.getSamplePreview({
          previewType,
          settings: {
            ...form,
            receipt_paper_width:
              "a4",
            shop_tagline: "",
            receipt_show_tagline:
              "0",
          },
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setSamplePreview({
        ...result.data,
        title:
          result.data.title ||
          "A4 Print Preview",
      });
    } catch (error) {
      setPrintMessage(
        error instanceof Error
          ? error.message
          : "Unable to open A4 preview.",
      );
    } finally {
      setPrinting(false);
    }
  }

  async function printSamplePreview() {
    setPreviewAction("print");
    setPrintMessage("");

    try {
      const result =
        await window.electronAPI.receipts.printSample({
          previewType,
          settings: {
            ...form,
            receipt_paper_width:
              "a4",
            shop_tagline: "",
            receipt_show_tagline:
              "0",
          },
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setPrintMessage(
        result.data.message,
      );
    } catch (error) {
      setPrintMessage(
        error instanceof Error
          ? error.message
          : "Unable to print the A4 sample.",
      );
    } finally {
      setPreviewAction("");
    }
  }

  async function saveSamplePreviewPdf() {
    setPreviewAction("pdf");
    setPrintMessage("");

    try {
      const result =
        await window.electronAPI.receipts.saveSamplePdf({
          previewType,
          settings: {
            ...form,
            receipt_paper_width:
              "a4",
            shop_tagline: "",
            receipt_show_tagline:
              "0",
          },
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      if (!result.data.canceled) {
        setPrintMessage(
          result.data.message,
        );
      }
    } catch (error) {
      setPrintMessage(
        error instanceof Error
          ? error.message
          : "Unable to save the A4 PDF.",
      );
    } finally {
      setPreviewAction("");
    }
  }

  return (
    <section className="receipt-designer-card">
      <header>
        <div>
          <p>RECEIPT SETUP</p>
          <h2>Receipt Design</h2>
          <span>
            Choose copies and visible details.
            The preview changes immediately.
          </span>
        </div>

        <div className="receipt-header-actions">
          <button
            type="button"
            className="receipt-save-button"
            disabled={saving}
            onClick={onSave}
          >
            <Save size={17} />
            {saving
              ? "Saving..."
              : "Save Receipt"}
          </button>

          <button
            type="button"
            disabled={printing}
            onClick={testPrint}
          >
            <Printer size={17} />
            {printing
              ? "Opening..."
              : "Preview A4 Sample"}
          </button>
        </div>
      </header>

      {printMessage && (
        <div className="receipt-designer-message">
          {printMessage}
        </div>
      )}

      <div className="receipt-designer-layout">
        <div className="receipt-simple-controls">
          <section className="receipt-control-card">
            <h3>
              <Settings2 size={17} />
              Basic Print Setup
            </h3>

            <div className="receipt-control-grid">
              <label>
                <span>Printer Paper</span>

                <select
                  value="a4"
                  disabled
                >
                  <option value="a4">
                    A4 Laser Printer
                  </option>
                </select>
              </label>

              <label>
                <span>Copies Per Print</span>

                <select
                  value={
                    form.receipt_copies_mode
                  }
                  onChange={(event) =>
                    updateField(
                      "receipt_copies_mode",
                      event.target.value,
                    )
                  }
                >
                  <option value="customer_only">
                    Customer Copy Only
                  </option>

                  <option value="customer_and_shop">
                    Customer + Shop Copy
                  </option>
                </select>
              </label>

              <label>
                <span>
                  Customer Copy Label
                </span>

                <input
                  value={
                    form.receipt_customer_copy_label
                  }
                  onChange={(event) =>
                    updateField(
                      "receipt_customer_copy_label",
                      event.target.value,
                    )
                  }
                />
              </label>

              <label>
                <span>Shop Copy Label</span>

                <input
                  value={
                    form.receipt_shop_copy_label
                  }
                  disabled={
                    form.receipt_copies_mode ===
                    "customer_only"
                  }
                  onChange={(event) =>
                    updateField(
                      "receipt_shop_copy_label",
                      event.target.value,
                    )
                  }
                />
              </label>
            </div>
          </section>

          <section className="receipt-control-card">
            <h3>
              <Eye size={17} />
              Show on Receipt
            </h3>

            <div className="receipt-toggle-grid">
              <Toggle
                form={form}
                settingKey="receipt_show_copy_label"
                label="Copy label"
                updateField={updateField}
              />

              <Toggle
                form={form}
                settingKey="receipt_show_customer_phone"
                label="Customer phone"
                updateField={updateField}
              />

              <Toggle
                form={form}
                settingKey="receipt_show_item_code"
                label="Product code"
                updateField={updateField}
              />

              <Toggle
                form={form}
                settingKey="receipt_show_serial"
                label="Serial / IMEI"
                updateField={updateField}
              />

              <Toggle
                form={form}
                settingKey="receipt_show_cashier"
                label="Cashier name"
                updateField={updateField}
              />

              <Toggle
                form={form}
                settingKey="receipt_show_discount_percent"
                label="Discount %"
                updateField={updateField}
              />

              <Toggle
                form={form}
                settingKey="receipt_show_payment_method"
                label="Payment method"
                updateField={updateField}
              />

              <Toggle
                form={form}
                settingKey="receipt_show_balance"
                label="Remaining balance"
                updateField={updateField}
              />
            </div>
          </section>

          <details className="receipt-advanced-options">
            <summary>
              <div>
                <FileText size={17} />
                Installment & Advanced Options
              </div>

              <ChevronDown size={18} />
            </summary>

            <div className="receipt-advanced-content">
              <div className="receipt-toggle-grid">
                <Toggle
                  form={form}
                  settingKey="receipt_show_installment_schedule"
                  label="Installment schedule"
                  updateField={updateField}
                />

                <Toggle
                  form={form}
                  settingKey="receipt_show_guarantor"
                  label="Guarantor details"
                  updateField={updateField}
                />

                <Toggle
                  form={form}
                  settingKey="receipt_show_signature_lines"
                  label="Signature lines"
                  updateField={updateField}
                />
              </div>

              <label className="receipt-wide-field">
                <span>Receipt Footer</span>

                <textarea
                  value={
                    form.receipt_footer
                  }
                  onChange={(event) =>
                    updateField(
                      "receipt_footer",
                      event.target.value,
                    )
                  }
                />
              </label>

              <label className="receipt-wide-field">
                <span>
                  Cash Sale Exchange Policy
                </span>

                <textarea
                  value={
                    form.receipt_exchange_policy
                  }
                  onChange={(event) =>
                    updateField(
                      "receipt_exchange_policy",
                      event.target.value,
                    )
                  }
                />
              </label>

              <label className="receipt-wide-field">
                <span>
                  Installment Terms
                </span>

                <textarea
                  value={
                    form.receipt_installment_terms
                  }
                  onChange={(event) =>
                    updateField(
                      "receipt_installment_terms",
                      event.target.value,
                    )
                  }
                />
              </label>
            </div>
          </details>
        </div>

        <aside className="receipt-preview-panel">
          <header>
            <div>
              <ReceiptText size={18} />
              <strong>Live Preview</strong>
            </div>

            <select
              value={previewType}
              onChange={(event) =>
                setPreviewType(
                  event.target.value,
                )
              }
            >
              <option value="sale">
                Cash Sale
              </option>

              <option value="installment_account">
                Installment Agreement
              </option>

              <option value="installment_payment">
                Installment Payment
              </option>
            </select>
          </header>

          <div
            className={`receipt-preview-paper width-a4 ${previewType === "installment_account" ? "agreement-preview" : copyLabels.length > 1 ? "two-copy-preview" : "one-copy-preview"}`}
          >
            {(previewType === "installment_account" ? [copyLabels[0]] : copyLabels).map(
              (copyLabel, index) => {
                const key =
                  `${copyLabel}-${index}`;

                if (
                  previewType ===
                  "installment_account"
                ) {
                  return (
                    <InstallmentAgreementPreview
                      key={key}
                      form={form}
                      copyLabel={copyLabel}
                    />
                  );
                }

                if (
                  previewType ===
                  "installment_payment"
                ) {
                  return (
                    <InstallmentPaymentPreview
                      key={key}
                      form={form}
                      copyLabel={copyLabel}
                    />
                  );
                }

                return (
                  <SalePreview
                    key={key}
                    form={form}
                    copyLabel={copyLabel}
                  />
                );
              },
            )}
          </div>
        </aside>
      </div>
    
      <ReceiptPreviewModal
        preview={samplePreview}
        busyAction={previewAction}
        onClose={() =>
          setSamplePreview(null)
        }
        onPrint={printSamplePreview}
        onSavePdf={saveSamplePreviewPdf}
      />
      </section>
  );
}

export default ReceiptDesigner;
