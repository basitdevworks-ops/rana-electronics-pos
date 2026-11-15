const {
  app,
  BrowserWindow,
  dialog,
} = require("electron");

const fs = require("node:fs");
const path = require("node:path");

const {
  initializeDatabase,
} = require("../database/database.cjs");

const {
  getSession,
} = require("./auth-service.cjs");

const RECEIPT_KEYS = [
  "shop_name",
  "shop_tagline",
  "owner_name",
  "phone",
  "alternate_phone",
  "address",
  "receipt_footer",
  "currency",
  "receipt_paper_width",
  "receipt_font_size",
  "receipt_header_align",
  "receipt_copies_mode",
  "receipt_customer_copy_label",
  "receipt_shop_copy_label",
  "receipt_show_copy_label",
  "receipt_show_tagline",
  "receipt_show_owner",
  "receipt_show_phone",
  "receipt_show_address",
  "receipt_show_customer_phone",
  "receipt_show_item_code",
  "receipt_show_serial",
  "receipt_show_cashier",
  "receipt_show_discount_percent",
  "receipt_show_payment_method",
  "receipt_show_balance",
  "receipt_show_installment_schedule",
  "receipt_show_guarantor",
  "receipt_show_signature_lines",
  "receipt_exchange_policy",
  "receipt_installment_terms",
];

const DEFAULTS = {
  shop_name: "Rana Electronics",
  shop_tagline: "Point of Sale",
  owner_name: "",
  phone: "",
  alternate_phone: "",
  address: "",
  receipt_footer:
    "Thank you for shopping with Rana Electronics.",
  currency: "PKR",
  receipt_paper_width: "80",
  receipt_font_size: "normal",
  receipt_header_align: "center",
  receipt_copies_mode: "customer_and_shop",
  receipt_customer_copy_label: "CUSTOMER COPY",
  receipt_shop_copy_label: "SHOP COPY",
  receipt_show_copy_label: "1",
  receipt_show_tagline: "1",
  receipt_show_owner: "1",
  receipt_show_phone: "1",
  receipt_show_address: "1",
  receipt_show_customer_phone: "1",
  receipt_show_item_code: "1",
  receipt_show_serial: "1",
  receipt_show_cashier: "1",
  receipt_show_discount_percent: "1",
  receipt_show_payment_method: "1",
  receipt_show_balance: "1",
  receipt_show_installment_schedule: "1",
  receipt_show_guarantor: "1",
  receipt_show_signature_lines: "1",
  receipt_exchange_policy:
    "Exchange allowed within 3 days with receipt only.",
  receipt_installment_terms:
    "Installments must be paid by the due date. Keep every payment receipt for your record.",
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function bool(settings, key) {
  return String(settings[key] ?? "1") !== "0";
}

function formatCurrency(value, settings) {
  return `${settings.currency || "PKR"} ${Number(value || 0).toLocaleString(
    "en-PK",
    {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    },
  )}`;
}

function formatMethod(value) {
  return String(value || "cash")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase(),
    );
}

function formatPaymentDisplay(
  paymentMethod,
  referenceNumber,
) {
  const method =
    String(
      paymentMethod || "cash",
    ).toLowerCase();

  if (method === "bank_transfer") {
    const selectedBank =
      String(referenceNumber || "")
        .split("|")[0]
        .trim();

    return selectedBank ||
      "Bank Transfer";
  }

  if (method === "easypaisa") {
    return "Easypaisa";
  }

  if (method === "jazzcash") {
    return "JazzCash";
  }

  return formatMethod(paymentMethod);
}
function formatDateTime(value) {
  if (!value) {
    return "-";
  }

  const raw = String(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T12:00:00`)
    : new Date(
        raw.includes("T")
          ? raw
          : `${raw.replace(" ", "T")}Z`,
      );

  if (Number.isNaN(date.getTime())) {
    return raw;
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
  ).format(date);
}

function formatDate(value) {
  if (!value) {
    return "-";
  }

  const raw = String(value);
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? `${raw}T12:00:00`
      : raw,
  );

  if (Number.isNaN(date.getTime())) {
    return raw;
  }

  return new Intl.DateTimeFormat(
    "en-PK",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    },
  ).format(date);
}

function getReceiptSettings(overrides = {}) {
  const database = initializeDatabase();

  const rows = database.prepare(`
    SELECT
      setting_key AS key,
      setting_value AS value
    FROM app_settings
    WHERE setting_key IN (
      ${RECEIPT_KEYS.map(() => "?").join(", ")}
    )
  `).all(...RECEIPT_KEYS);

  const stored = Object.fromEntries(
    rows.map((row) => [
      row.key,
      row.value ?? "",
    ]),
  );

  const safeOverrides = {};

  for (const key of RECEIPT_KEYS) {
    if (
      Object.prototype.hasOwnProperty.call(
        overrides,
        key,
      )
    ) {
      safeOverrides[key] =
        String(overrides[key] ?? "");
    }
  }

  return {
    ...DEFAULTS,
    ...stored,
    ...safeOverrides,
  };
}

function getCopyDefinitions(settings) {
  const customerCopy = {
    key: "customer",
    label:
      settings.receipt_customer_copy_label ||
      "CUSTOMER COPY",
  };

  if (
    settings.receipt_copies_mode ===
    "customer_only"
  ) {
    return [customerCopy];
  }

  return [
    customerCopy,
    {
      key: "shop",
      label:
        settings.receipt_shop_copy_label ||
        "SHOP COPY",
    },
  ];
}

function renderCopyLabel(settings, label) {
  if (!bool(settings, "receipt_show_copy_label")) {
    return "";
  }

  return `
    <div class="copy-label">
      ${escapeHtml(label)}
    </div>
  `;
}

function renderShopHeader(settings) {
  const contactLines = [];

  if (settings.owner_name) {
    contactLines.push(
      `Owner: ${settings.owner_name}`,
    );
  }

  const phones = [
    settings.phone,
    settings.alternate_phone,
  ].filter(Boolean);

  if (phones.length) {
    contactLines.push(
      `Phone: ${phones.join(" | ")}`,
    );
  }

  if (settings.address) {
    contactLines.push(settings.address);
  }

  return `
    <header class="shop-header">
      <h1>
        ${escapeHtml(
          settings.shop_name ||
          "Rana Electronics",
        )}
      </h1>

      ${
        contactLines.length
          ? `
            <div class="shop-contact">
              ${contactLines
                .map(
                  (line) =>
                    `<div>${escapeHtml(line)}</div>`,
                )
                .join("")}
            </div>
          `
          : ""
      }
    </header>
  `;
}

function renderFooter(
  settings,
  extraText = "",
) {
  const lines = [
    settings.receipt_footer,
    extraText,
  ].filter(Boolean);

  if (!lines.length) {
    return "";
  }

  return `
    <footer class="receipt-footer">
      ${lines
        .map(
          (line) =>
            `<div>${escapeHtml(line)}</div>`,
        )
        .join("")}
    </footer>
  `;
}

function renderMetaRow(label, value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "";
  }

  return `
    <div class="meta-row">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `;
}

function renderMoneyRow(
  label,
  value,
  settings,
  className = "",
) {
  return `
    <div class="total-row ${className}">
      <span>${escapeHtml(label)}</span>
      <strong>
        ${escapeHtml(
          formatCurrency(
            value,
            settings,
          ),
        )}
      </strong>
    </div>
  `;
}

function wrapDocument(
  settings,
  receiptType,
  referenceNumber,
  copyHtml,
) {
  const isAgreement =
    String(receiptType || "")
      .includes("installment-account");

  let documentCopies =
    String(copyHtml || "");

  if (isAgreement) {
    const firstCopy =
      documentCopies.match(
        /<section class="receipt-copy">[\s\S]*?<\/section>/,
      );

    if (firstCopy) {
      documentCopies =
        firstCopy[0];
    }
  }

  const copyCount =
    (
      documentCopies.match(
        /<section class="receipt-copy">/g,
      ) || []
    ).length;

  const layoutClass =
    isAgreement
      ? "agreement-layout"
      : copyCount > 1
        ? "two-copy-layout"
        : "single-copy-layout";

  const fontSizes = {
    compact: 10.8,
    normal: 11.8,
    large: 12.8,
  };

  const fontSize =
    fontSizes[
      settings.receipt_font_size
    ] || fontSizes.normal;

  return `
<!doctype html>
<html>
<head>
  <meta charset="UTF-8" />

  <title>
    ${escapeHtml(
      referenceNumber ||
      receiptType,
    )}
  </title>

  <style>
    @page {
      size: A4 portrait;
      margin: 0;
    }

    * {
      box-sizing: border-box;
    }

    html,
    body {
      width: 210mm;
      min-height: 297mm;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }

    body {
      color: #000000;
      font-family:
        Arial,
        Helvetica,
        sans-serif;
      font-size: ${fontSize}px;
      font-weight: 500;
      line-height: 1.3;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .a4-sheet {
      width: 210mm;
      min-height: 297mm;
      margin: 0 auto;
      padding: 9mm 14mm;
      background: #ffffff;
    }

    .two-copy-layout .a4-sheet {
      display: grid;
      grid-template-rows:
        132mm
        132mm;
      gap: 8mm;
    }

    .single-copy-layout .a4-sheet {
      display: grid;
      grid-template-rows: 132mm;
      align-content: start;
    }

    .agreement-layout .a4-sheet {
      display: block;
      width: 210mm;
      height: 297mm;
      min-height: 297mm;
      padding: 7mm 11mm;
      overflow: hidden;
      break-after: avoid;
      page-break-after: avoid;
    }

    .receipt-copy {
      width: 100%;
      height: 100%;
      padding: 5mm 7mm;
      overflow: hidden;
      border: 1.5px solid #000000;
      border-radius: 2mm;
      background: #ffffff;
    }

    .agreement-layout .receipt-copy {
      width: 100%;
      height: 283mm;
      min-height: 0;
      padding: 5mm 7mm;
      overflow: hidden;
      border-color: #000000;
      border-radius: 1.5mm;
      transform-origin: top left;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .copy-label {
      margin-bottom: 4px;
      padding: 4px 7px;
      border: 1.5px solid #000000;
      font-size: 1.05em;
      font-weight: 900;
      letter-spacing: .1em;
      text-align: center;
    }

    .shop-header {
      padding-bottom: 4px;
      border-bottom: 1px solid #000000;
      text-align:
        ${settings.receipt_header_align === "left"
          ? "left"
          : "center"};
    }

    .shop-header h1 {
      margin: 0;
      font-size: ${fontSize + 7}px;
      font-weight: 900;
      line-height: 1.05;
    }

    .shop-tagline {
      display: none !important;
    }

    .shop-contact {
      margin-top: 3px;
      color: #000000;
      font-size: .9em;
      font-weight: 600;
      line-height: 1.25;
    }

    .receipt-title {
      margin: 5px 0;
      padding: 3px 0;
      border-top: 1px solid #000000;
      border-bottom: 1px solid #000000;
      font-size: 1em;
      font-weight: 900;
      letter-spacing: .06em;
      text-align: center;
    }

    .meta {
      display: grid;
      gap: 2px;
      margin: 5px 0 7px;
    }

    .meta-row,
    .total-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
    }

    .meta-row span,
    .total-row span {
      color: #000000;
      font-weight: 600;
    }

    .meta-row strong,
    .total-row strong {
      max-width: 68%;
      color: #000000;
      font-weight: 800;
      text-align: right;
      overflow-wrap: anywhere;
    }

    .section-title {
      margin: 5px 0 2px;
      padding-bottom: 2px;
      border-bottom: 1px solid #000000;
      font-weight: 900;
      letter-spacing: .04em;
      text-transform: uppercase;
    }

    table {
      width: 100%;
      margin: 2px 0 5px;
      border-collapse: collapse;
      table-layout: fixed;
    }

    th,
    td {
      padding: 3px 2px;
      border-bottom: 1.2px solid #000000;
      color: #000000;
      font-weight: 600;
      text-align: left;
      vertical-align: top;
      overflow-wrap: anywhere;
    }

    th {
      color: #000000;
      font-size: .9em;
      font-weight: 900;
      text-transform: uppercase;
    }

    th.number,
    td.number {
      text-align: right;
    }

    td small {
      display: block;
      color: #000000;
      font-size: .8em;
    }

    .totals {
      display: grid;
      gap: 1px;
      margin-top: 3px;
    }

    .total-row.grand {
      margin: 2px 0;
      padding: 3px 0;
      border-top: 1.5px solid #000000;
      border-bottom: 1.5px solid #000000;
      font-size: 1.12em;
      font-weight: 900;
    }

    .total-row.balance {
      color: #000000;
      font-weight: 900;
    }

    .terms {
      margin-top: 5px;
      padding: 4px 6px;
      border: 1px solid #000000;
      border-radius: 4px;
      background: #ffffff;
      font-size: .88em;
      font-weight: 600;
      line-height: 1.35;
    }

    .signature-grid {
      display: grid;
      margin-top: 12mm;
      grid-template-columns: 1fr 1fr;
      gap: 18mm;
    }

    .signature {
      padding-top: 4px;
      border-top: 1px solid #000000;
      text-align: center;
    }

    .receipt-footer {
      margin-top: 5px;
      padding-top: 4px;
      border-top: 1.2px solid #000000;
      color: #000000;
      font-size: .76em;
      line-height: 1.25;
      text-align: center;
    }

    .agreement-layout .receipt-copy {
      font-size: 9.8px;
      font-weight: 600;
      line-height: 1.16;
    }

    .agreement-layout .receipt-title {
      margin: 3px 0;
      padding: 3px 0;
      font-size: 1.08em;
      line-height: 1.05;
    }

    .agreement-layout .section-title {
      margin: 4px 0 1px;
      padding-bottom: 1px;
      line-height: 1.05;
    }

    .agreement-layout th,
    .agreement-layout td {
      padding: 1.5px 2px;
      line-height: 1.08;
    }

    /* RANA AGREEMENT SINGLE PAGE FIT V3 */
    .agreement-layout .copy-label {
      margin-bottom: 2px;
      padding: 2px 5px;
      line-height: 1;
    }

    .agreement-layout .shop-header {
      padding-bottom: 2px;
    }

    .agreement-layout .shop-header h1 {
      font-size: 16px;
      line-height: 1;
    }

    .agreement-layout .shop-contact {
      margin-top: 1px;
      font-size: 8px;
      line-height: 1.05;
    }

    .agreement-layout .meta {
      gap: 0;
      margin: 2px 0 3px;
    }

    .agreement-layout .meta-row,
    .agreement-layout .total-row {
      min-height: 0;
      line-height: 1.08;
    }

    .agreement-layout table {
      margin: 1px 0 3px;
    }

    .agreement-layout .totals {
      gap: 0;
      margin-top: 1px;
    }

    .agreement-layout .terms {
      margin-top: 3px;
      padding: 2px 4px;
      font-size: .82em;
      line-height: 1.12;
    }

    .agreement-layout .signature-grid {
      margin-top: 5mm;
      gap: 14mm;
    }

    .agreement-layout .signature {
      padding-top: 2px;
      line-height: 1.05;
    }

    .agreement-layout .receipt-footer {
      margin-top: 2px;
      padding-top: 2px;
      font-size: .72em;
      line-height: 1.05;
    }

    @media screen {
      body {
        background: #e8edf4;
      }

      .a4-sheet {
        box-shadow:
          0 12px 35px
          rgba(15, 23, 42, .18);
      }
    }

    /* RANA LASER PRINT DENSITY */
    @media print {
      * {
        color: #000000 !important;
        border-color: #000000 !important;
        opacity: 1 !important;
        text-shadow: none !important;
      }

      body {
        font-weight: 500 !important;
      }

      .copy-label,
      .shop-header h1,
      .receipt-title,
      .section-title,
      th,
      .total-row.grand,
      .meta-row strong,
      .total-row strong {
        font-weight: 900 !important;
      }

      .receipt-copy {
        border-width: 1.5px !important;
      }

      html,
      body,
      .a4-sheet {
        background: #ffffff !important;
      }

      .a4-sheet {
        box-shadow: none !important;
      }
    }
  </style>
</head>

<body class="${layoutClass}">
  <main class="a4-sheet">
    ${documentCopies}
  </main>
  <script>
    (() => {
      const fitAgreementToOnePage = () => {
        if (!document.body.classList.contains("agreement-layout")) return;

        const copy = document.querySelector(
          ".agreement-layout .receipt-copy",
        );

        if (!copy) return;

        copy.style.transform = "none";
        copy.style.width = "100%";

        const availableHeight = Math.max(
          1,
          copy.clientHeight - 2,
        );

        let low = 0.62;
        let high = 1;
        let best = low;

        for (let index = 0; index < 18; index += 1) {
          const scale = (low + high) / 2;

          copy.style.width = (100 / scale) + "%";
          copy.style.transform = "none";

          const requiredHeight = copy.scrollHeight;
          const fits =
            scale * requiredHeight <= availableHeight;

          if (fits) {
            best = scale;
            low = scale;
          } else {
            high = scale;
          }
        }

        copy.style.width = (100 / best) + "%";
        copy.style.transform = "scale(" + best + ")";
        copy.dataset.pageFitScale = best.toFixed(4);
      };

      fitAgreementToOnePage();
      requestAnimationFrame(fitAgreementToOnePage);

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(fitAgreementToOnePage);
      }
    })();
  </script>
</body>
</html>
  `;
}

function renderSaleCopy(
  settings,
  receipt,
  copy,
) {
  const sale = receipt.sale || {};
  const items =
    Array.isArray(receipt.items)
      ? receipt.items
      : [];



  const exchangeCredit =
    receipt.exchangeCredit || null;

  const exchangeSalePayment =
    Array.isArray(receipt.payments)
      ? receipt.payments[0]
      : null;

  const exchangePaymentLabel =
    Number(
      exchangeCredit?.appliedAmount || 0,
    ) > 0
      ? exchangeSalePayment
        ? `Exchange Credit + ${formatPaymentDisplay(
            exchangeSalePayment.paymentMethod,
            exchangeSalePayment.referenceNumber,
          )}`
        : "Exchange Credit"
      : formatPaymentDisplay(
          sale.paymentMethod,
          exchangeSalePayment?.referenceNumber,
        );

  const subtotal =
    Number(sale.subtotal || 0);

  const discount =
    Number(sale.discount || 0);

  const discountPercent =
    subtotal > 0
      ? (
          (discount / subtotal) *
          100
        ).toFixed(2)
      : "0.00";

  const rows = items
    .map((item) => {
      const serialText =
        item.serialNumber ||
        item.serialNumbers ||
        "";

      return `
        <tr>
          <td>
            <strong>
              ${escapeHtml(
                item.productName ||
                item.name,
              )}
            </strong>

            ${
              bool(
                settings,
                "receipt_show_item_code",
              ) &&
              item.productCode
                ? `
                  <small>
                    Code:
                    ${escapeHtml(
                      item.productCode,
                    )}
                  </small>
                `
                : ""
            }

            ${
              bool(
                settings,
                "receipt_show_serial",
              ) &&
              serialText
                ? `
                  <small>
                    Serial/IMEI:
                    ${escapeHtml(
                      serialText,
                    )}
                  </small>
                `
                : ""
            }
          </td>

          <td class="number">
            ${escapeHtml(
              item.quantity,
            )}
          </td>

          <td class="number">
            ${escapeHtml(
              formatCurrency(
                item.unitPrice,
                settings,
              ),
            )}
          </td>

          <td class="number">
            ${escapeHtml(
              formatCurrency(
                item.total,
                settings,
              ),
            )}
          </td>
        </tr>
      `;
    })
    .join("");

  return `
    <section class="receipt-copy">
      ${renderCopyLabel(
        settings,
        copy.label,
      )}

      ${renderShopHeader(settings)}

      <div class="receipt-title">
        SALE RECEIPT
      </div>

      <div class="meta">
        ${renderMetaRow(
          "Invoice",
          sale.invoiceNumber,
        )}

        ${renderMetaRow(
          "Date",
          formatDateTime(
            sale.createdAt,
          ),
        )}

        ${renderMetaRow(
          "Customer",
          sale.customerName ||
            "Walk-in Customer",
        )}

        ${
          bool(
            settings,
            "receipt_show_customer_phone",
          )
            ? renderMetaRow(
                "Customer Phone",
                sale.customerPhone,
              )
            : ""
        }

        ${
          bool(
            settings,
            "receipt_show_payment_method",
          )
            ? renderMetaRow(
                "Payment",
                exchangePaymentLabel,
              )
            : ""
        }

        ${
          bool(
            settings,
            "receipt_show_cashier",
          )
            ? renderMetaRow(
                "Cashier",
                sale.createdBy ||
                  "Administrator",
              )
            : ""
        }
      </div>

      <div class="section-title">
        Items
      </div>

      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th class="number">Qty</th>
            <th class="number">Rate</th>
            <th class="number">Total</th>
          </tr>
        </thead>

        <tbody>
          ${rows}
        </tbody>
      </table>

      <div class="totals">
        ${renderMoneyRow(
          "Subtotal",
          sale.subtotal,
          settings,
        )}

        ${
          discount > 0
            ? renderMoneyRow(
                bool(
                  settings,
                  "receipt_show_discount_percent",
                )
                  ? `Discount (${discountPercent}%)`
                  : "Discount",
                discount,
                settings,
              )
            : ""
        }

        ${renderMoneyRow(
          "Grand Total",
          sale.grandTotal,
          settings,
          "grand",
        )}

        ${
          Number(
            exchangeCredit?.appliedAmount || 0,
          ) > 0
            ? renderMoneyRow(
                "Exchange Credit Used",
                exchangeCredit.appliedAmount,
                settings,
              )
            : ""
        }

        ${renderMoneyRow(
          "Paid",
          sale.amountReceived,
          settings,
        )}

        ${
          Number(
            sale.changeDue || 0,
          ) > 0
            ? renderMoneyRow(
                "Change",
                sale.changeDue,
                settings,
              )
            : ""
        }

        ${
          bool(
            settings,
            "receipt_show_balance",
          ) &&
          Number(
            sale.balanceDue || 0,
          ) > 0
            ? renderMoneyRow(
                "Balance Due",
                sale.balanceDue,
                settings,
                "balance",
              )
            : ""
        }
      </div>

      ${renderFooter(
        settings,
        settings.receipt_exchange_policy,
      )}
    </section>
  `;
}

function buildSaleReceiptHtml(
  receipt,
  overrides = {},
) {
  const settings =
    getReceiptSettings(overrides);

  const copies =
    getCopyDefinitions(settings);

  const copyHtml = copies
    .map((copy) =>
      renderSaleCopy(
        settings,
        receipt,
        copy,
      ),
    )
    .join("");

  return wrapDocument(
    settings,
    "sale",
    receipt?.sale?.invoiceNumber,
    copyHtml,
  );
}

function getInstallmentAccountData(
  accountId,
) {
  const database = initializeDatabase();
  const id = Number(accountId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(
      "Invalid installment account.",
    );
  }

  const account = database.prepare(`
    SELECT
      ia.id,
      ia.account_number AS accountNumber,
      ia.sale_id AS saleId,
      ia.total_price AS totalPrice,
      ia.down_payment AS downPayment,
      ia.financed_amount AS financedAmount,
      ia.installment_count AS installmentCount,
      ia.installment_amount AS installmentAmount,
      ia.outstanding_balance AS outstandingBalance,
      ia.first_due_date AS firstDueDate,
      ia.next_due_date AS nextDueDate,
      ia.frequency,
      ia.status,
      ia.guarantor_name AS guarantorName,
      ia.guarantor_phone AS guarantorPhone,
      ia.guarantor_cnic AS guarantorCnic,
      ia.notes,
      ia.created_at AS createdAt,

      s.invoice_number AS invoiceNumber,

      c.full_name AS customerName,
      c.phone AS customerPhone,
      c.cnic AS customerCnic,
      c.address AS customerAddress,

      u.full_name AS createdBy

    FROM installment_accounts ia

    INNER JOIN sales s
      ON s.id = ia.sale_id

    INNER JOIN customers c
      ON c.id = ia.customer_id

    LEFT JOIN users u
      ON u.id = ia.created_by

    WHERE ia.id = ?
    LIMIT 1
  `).get(id);

  if (!account) {
    throw new Error(
      "Installment account was not found.",
    );
  }

  const items = database.prepare(`
    SELECT
      product_id AS productId,
      product_name_snapshot AS productName,
      product_code_snapshot AS productCode,
      unit_price AS unitPrice,
      SUM(quantity) AS quantity,
      SUM(total) AS total,
      GROUP_CONCAT(
        CASE
          WHEN serial_number_snapshot IS NOT NULL
          THEN serial_number_snapshot
        END,
        ', '
      ) AS serialNumbers
    FROM sale_items
    WHERE sale_id = ?
    GROUP BY
      product_id,
      product_name_snapshot,
      product_code_snapshot,
      unit_price
    ORDER BY MIN(id)
  `).all(account.saleId);

  const schedule = database.prepare(`
    SELECT
      installment_number AS installmentNumber,
      due_date AS dueDate,
      amount,
      paid_amount AS paidAmount,
      status
    FROM installment_schedule
    WHERE account_id = ?
    ORDER BY installment_number
  `).all(id);

  return {
    account,
    items,
    schedule,
  };
}

function renderInstallmentAccountCopy(
  settings,
  data,
  copy,
) {
  const {
    account,
    items,
    schedule,
  } = data;

  const totalPaid =
    Number(account.totalPrice || 0) -
    Number(
      account.outstandingBalance || 0,
    );

  const itemRows = items
    .map(
      (item) => `
        <tr>
          <td>
            <strong>
              ${escapeHtml(
                item.productName,
              )}
            </strong>

            ${
              bool(
                settings,
                "receipt_show_item_code",
              )
                ? `
                  <small>
                    Code:
                    ${escapeHtml(
                      item.productCode,
                    )}
                  </small>
                `
                : ""
            }

            ${
              bool(
                settings,
                "receipt_show_serial",
              ) &&
              item.serialNumbers
                ? `
                  <small>
                    Serial/IMEI:
                    ${escapeHtml(
                      item.serialNumbers,
                    )}
                  </small>
                `
                : ""
            }
          </td>

          <td class="number">
            ${escapeHtml(
              item.quantity,
            )}
          </td>

          <td class="number">
            ${escapeHtml(
              formatCurrency(
                item.total,
                settings,
              ),
            )}
          </td>
        </tr>
      `,
    )
    .join("");

  const scheduleRows = schedule
    .map(
      (entry) => `
        <tr>
          <td>
            ${escapeHtml(
              entry.installmentNumber,
            )}
          </td>

          <td>
            ${escapeHtml(
              formatDate(
                entry.dueDate,
              ),
            )}
          </td>

          <td class="number">
            ${escapeHtml(
              formatCurrency(
                entry.amount,
                settings,
              ),
            )}
          </td>

          <td class="status">
            ${escapeHtml(
              entry.status,
            )}
          </td>
        </tr>
      `,
    )
    .join("");

  return `
    <section class="receipt-copy">
      ${renderCopyLabel(
        settings,
        copy.label,
      )}

      ${renderShopHeader(settings)}

      <div class="receipt-title">
        INSTALLMENT SALE AGREEMENT
      </div>

      <div class="meta">
        ${renderMetaRow(
          "Account",
          account.accountNumber,
        )}

        ${renderMetaRow(
          "Sale Invoice",
          account.invoiceNumber,
        )}

        ${renderMetaRow(
          "Date",
          formatDateTime(
            account.createdAt,
          ),
        )}

        ${renderMetaRow(
          "Customer",
          account.customerName,
        )}

        ${
          bool(
            settings,
            "receipt_show_customer_phone",
          )
            ? renderMetaRow(
                "Phone",
                account.customerPhone,
              )
            : ""
        }

        ${renderMetaRow(
          "CNIC",
          account.customerCnic,
        )}

        ${renderMetaRow(
          "Address",
          account.customerAddress,
        )}

        ${
          bool(
            settings,
            "receipt_show_cashier",
          )
            ? renderMetaRow(
                "Created By",
                account.createdBy ||
                  "Administrator",
              )
            : ""
        }
      </div>

      ${
        bool(
          settings,
          "receipt_show_guarantor",
        ) &&
        (
          account.guarantorName ||
          account.guarantorPhone ||
          account.guarantorCnic
        )
          ? `
            <div class="section-title">
              Guarantor
            </div>

            <div class="meta">
              ${renderMetaRow(
                "Name",
                account.guarantorName,
              )}

              ${renderMetaRow(
                "Phone",
                account.guarantorPhone,
              )}

              ${renderMetaRow(
                "CNIC",
                account.guarantorCnic,
              )}
            </div>
          `
          : ""
      }

      <div class="section-title">
        Products
      </div>

      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th class="number">Qty</th>
            <th class="number">Total</th>
          </tr>
        </thead>

        <tbody>
          ${itemRows}
        </tbody>
      </table>

      <div class="section-title">
        Installment Plan
      </div>

      <div class="totals">
        ${renderMoneyRow(
          "Total Price",
          account.totalPrice,
          settings,
        )}

        ${renderMoneyRow(
          "Down Payment",
          account.downPayment,
          settings,
        )}

        ${renderMoneyRow(
          "Financed Amount",
          account.financedAmount,
          settings,
        )}

        ${renderMoneyRow(
          "Paid To Date",
          totalPaid,
          settings,
        )}

        ${renderMoneyRow(
          "Outstanding",
          account.outstandingBalance,
          settings,
          "grand balance",
        )}

        ${renderMetaRow(
          "Installments",
          `${account.installmentCount} ${formatMethod(account.frequency)}`,
        )}

        ${renderMoneyRow(
          "Regular Installment",
          account.installmentAmount,
          settings,
        )}

        ${renderMetaRow(
          "First Due",
          formatDate(
            account.firstDueDate,
          ),
        )}

        ${renderMetaRow(
          "Next Due",
          account.nextDueDate
            ? formatDate(
                account.nextDueDate,
              )
            : "Completed",
        )}

        ${renderMetaRow(
          "Status",
          formatMethod(
            account.status,
          ),
        )}
      </div>

      ${
        bool(
          settings,
          "receipt_show_installment_schedule",
        )
          ? `
            <div class="section-title">
              Payment Schedule
            </div>

            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Due Date</th>
                  <th class="number">Amount</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                ${scheduleRows}
              </tbody>
            </table>
          `
          : ""
      }

      ${
        settings.receipt_installment_terms
          ? `
            <div class="terms">
              <strong>
                Terms:
              </strong>
              ${escapeHtml(
                settings.receipt_installment_terms,
              )}
            </div>
          `
          : ""
      }

      ${
        bool(
          settings,
          "receipt_show_signature_lines",
        )
          ? `
            <div class="signature-grid">
              <div class="signature">
                Customer Signature
              </div>

              <div class="signature">
                Authorized Signature
              </div>
            </div>
          `
          : ""
      }

      ${renderFooter(settings)}
    </section>
  `;
}

function buildInstallmentAccountHtml(
  accountId,
  overrides = {},
) {
  const settings =
    getReceiptSettings(overrides);

  const data =
    getInstallmentAccountData(
      accountId,
    );

  const copies =
    getCopyDefinitions(settings);

  const copyHtml = copies
    .map((copy) =>
      renderInstallmentAccountCopy(
        settings,
        data,
        copy,
      ),
    )
    .join("");

  return {
    html: wrapDocument(
      settings,
      "installment-account",
      data.account.accountNumber,
      copyHtml,
    ),
    referenceNumber:
      data.account.accountNumber,
    settings,
  };
}

function getInstallmentPaymentData(
  paymentId,
) {
  const database = initializeDatabase();
  const id = Number(paymentId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(
      "Invalid installment payment.",
    );
  }

  const payment = database.prepare(`
    SELECT
      ip.id,
      ip.account_id AS accountId,
      ip.amount,
      ip.payment_method AS paymentMethod,
      ip.reference_number AS referenceNumber,
      ip.notes,
      ip.is_down_payment AS isDownPayment,
      ip.created_at AS createdAt,

      ia.account_number AS accountNumber,
      ia.total_price AS totalPrice,
      ia.down_payment AS downPayment,
      ia.financed_amount AS financedAmount,
      ia.installment_amount AS installmentAmount,
      ia.outstanding_balance AS currentOutstanding,
      ia.next_due_date AS currentNextDueDate,
      ia.status AS currentStatus,

      s.invoice_number AS invoiceNumber,

      c.full_name AS customerName,
      c.phone AS customerPhone,
      c.cnic AS customerCnic,

      u.full_name AS receivedBy

    FROM installment_payments ip

    INNER JOIN installment_accounts ia
      ON ia.id = ip.account_id

    INNER JOIN sales s
      ON s.id = ia.sale_id

    INNER JOIN customers c
      ON c.id = ia.customer_id

    LEFT JOIN users u
      ON u.id = ip.received_by

    WHERE ip.id = ?
    LIMIT 1
  `).get(id);

  if (!payment) {
    throw new Error(
      "Installment payment was not found.",
    );
  }

  const paidThroughThisReceipt =
    Number(
      database.prepare(`
        SELECT
          COALESCE(SUM(amount), 0) AS value
        FROM installment_payments
        WHERE account_id = ?
          AND is_down_payment = 0
          AND id <= ?
      `).get(
        payment.accountId,
        id,
      ).value,
    );

  const balanceAfter =
    Math.max(
      0,
      Number(
        payment.financedAmount || 0,
      ) -
      paidThroughThisReceipt,
    );

  const totalPaidAfter =
    Number(
      payment.downPayment || 0,
    ) +
    paidThroughThisReceipt;

  return {
    ...payment,
    paymentNumber:
      `IP-${String(id).padStart(6, "0")}`,
    balanceBefore:
      balanceAfter +
      Number(payment.amount || 0),
    balanceAfter,
    totalPaidAfter,
  };
}

function renderInstallmentPaymentCopy(
  settings,
  payment,
  copy,
) {
  return `
    <section class="receipt-copy">
      ${renderCopyLabel(
        settings,
        copy.label,
      )}

      ${renderShopHeader(settings)}

      <div class="receipt-title">
        INSTALLMENT PAYMENT RECEIPT
      </div>

      <div class="meta">
        ${renderMetaRow(
          "Receipt",
          payment.paymentNumber,
        )}

        ${renderMetaRow(
          "Account",
          payment.accountNumber,
        )}

        ${renderMetaRow(
          "Sale Invoice",
          payment.invoiceNumber,
        )}

        ${renderMetaRow(
          "Date",
          formatDateTime(
            payment.createdAt,
          ),
        )}

        ${renderMetaRow(
          "Customer",
          payment.customerName,
        )}

        ${
          bool(
            settings,
            "receipt_show_customer_phone",
          )
            ? renderMetaRow(
                "Phone",
                payment.customerPhone,
              )
            : ""
        }

        ${renderMetaRow(
          "CNIC",
          payment.customerCnic,
        )}

        ${
          bool(
            settings,
            "receipt_show_payment_method",
          )
            ? renderMetaRow(
                "Payment Method",
                formatPaymentDisplay(
                  payment.paymentMethod,
                  payment.referenceNumber,
                ),
              )
            : ""
        }

        ${renderMetaRow(
          "Reference",
          payment.referenceNumber,
        )}

        ${
          bool(
            settings,
            "receipt_show_cashier",
          )
            ? renderMetaRow(
                "Received By",
                payment.receivedBy ||
                  "Administrator",
              )
            : ""
        }
      </div>

      <div class="section-title">
        Payment Summary
      </div>

      <div class="totals">
        ${renderMoneyRow(
          payment.isDownPayment
            ? "Down Payment Received"
            : "Installment Received",
          payment.amount,
          settings,
          "grand",
        )}

        ${renderMoneyRow(
          "Balance Before",
          payment.balanceBefore,
          settings,
        )}

        ${renderMoneyRow(
          "Total Paid To Date",
          payment.totalPaidAfter,
          settings,
        )}

        ${
          bool(
            settings,
            "receipt_show_balance",
          )
            ? renderMoneyRow(
                "Remaining Balance",
                payment.balanceAfter,
                settings,
                "balance",
              )
            : ""
        }

        ${renderMoneyRow(
          "Regular Installment",
          payment.installmentAmount,
          settings,
        )}

        ${renderMetaRow(
          "Current Next Due",
          payment.currentNextDueDate
            ? formatDate(
                payment.currentNextDueDate,
              )
            : "Completed",
        )}

        ${renderMetaRow(
          "Account Status",
          formatMethod(
            payment.currentStatus,
          ),
        )}
      </div>

      ${
        payment.notes
          ? `
            <div class="terms">
              <strong>Notes:</strong>
              ${escapeHtml(
                payment.notes,
              )}
            </div>
          `
          : ""
      }

      ${renderFooter(
        settings,
        "Keep this receipt as proof of installment payment.",
      )}
    </section>
  `;
}

function buildInstallmentPaymentHtml(
  paymentId,
  overrides = {},
) {
  const settings =
    getReceiptSettings(overrides);

  const payment =
    getInstallmentPaymentData(
      paymentId,
    );

  const copies =
    getCopyDefinitions(settings);

  const copyHtml = copies
    .map((copy) =>
      renderInstallmentPaymentCopy(
        settings,
        payment,
        copy,
      ),
    )
    .join("");

  return {
    html: wrapDocument(
      settings,
      "installment-payment",
      payment.paymentNumber,
      copyHtml,
    ),
    referenceNumber:
      payment.paymentNumber,
    settings,
  };
}

function createSampleSale() {
  return {
    sale: {
      invoiceNumber:
        "RE-20260722-0001",
      createdAt:
        new Date().toISOString(),
      customerName:
        "Walk-in Customer",
      customerPhone:
        "0300-1234567",
      paymentMethod:
        "cash",
      createdBy:
        "Administrator",
      subtotal: 185000,
      discount: 5000,
      grandTotal: 180000,
      amountReceived: 185000,
      changeDue: 5000,
      balanceDue: 0,
    },

    items: [
      {
        productName:
          "Samsung LED TV 43 Inch",
        productCode:
          "TV-SAM-43-001",
        serialNumber:
          "SN43RE2026001",
        quantity: 1,
        unitPrice: 120000,
        total: 120000,
      },
      {
        productName:
          "Electric Iron",
        productCode:
          "IRON-001",
        quantity: 1,
        unitPrice: 65000,
        total: 65000,
      },
    ],
  };
}

function buildSampleHtml(
  payload = {},
) {
  const previewType =
    String(
      payload.previewType ||
      "sale",
    );

  const overrides =
    payload.settings || {};

  if (
    previewType ===
    "installment_account"
  ) {
    const settings =
      getReceiptSettings(overrides);

    const sample = {
      account: {
        accountNumber:
          "INS-20260722-0001",
        invoiceNumber:
          "RE-20260722-0002",
        createdAt:
          new Date().toISOString(),
        customerName:
          "Sample Customer",
        customerPhone:
          "0301-5555555",
        customerCnic:
          "35202-1234567-1",
        customerAddress:
          "Model Town, Lahore",
        guarantorName:
          "Sample Guarantor",
        guarantorPhone:
          "0302-4444444",
        guarantorCnic:
          "35202-7654321-9",
        createdBy:
          "Administrator",
        totalPrice: 240000,
        downPayment: 40000,
        financedAmount: 200000,
        installmentCount: 10,
        installmentAmount: 20000,
        outstandingBalance: 200000,
        firstDueDate:
          "2026-08-22",
        nextDueDate:
          "2026-08-22",
        frequency:
          "monthly",
        status:
          "active",
      },

      items: [
        {
          productName:
            "Refrigerator 14 Cu Ft",
          productCode:
            "REF-014-001",
          serialNumbers:
            "RF20260722001",
          quantity: 1,
          total: 240000,
        },
      ],

      schedule: Array.from(
        { length: 10 },
        (_, index) => ({
          installmentNumber:
            index + 1,
          dueDate:
            `2026-${String(
              8 + index,
            ).padStart(2, "0")}-22`,
          amount: 20000,
          status: "pending",
        }),
      ),
    };

    const copies =
      getCopyDefinitions(settings);

    return wrapDocument(
      settings,
      "installment-account-sample",
      sample.account.accountNumber,
      copies
        .map((copy) =>
          renderInstallmentAccountCopy(
            settings,
            sample,
            copy,
          ),
        )
        .join(""),
    );
  }

  if (
    previewType ===
    "installment_payment"
  ) {
    const settings =
      getReceiptSettings(overrides);

    const sample = {
      paymentNumber:
        "IP-000001",
      accountNumber:
        "INS-20260722-0001",
      invoiceNumber:
        "RE-20260722-0002",
      createdAt:
        new Date().toISOString(),
      customerName:
        "Sample Customer",
      customerPhone:
        "0301-5555555",
      customerCnic:
        "35202-1234567-1",
      paymentMethod:
        "cash",
      referenceNumber:
        "",
      receivedBy:
        "Administrator",
      amount: 20000,
      isDownPayment: 0,
      balanceBefore: 200000,
      totalPaidAfter: 60000,
      balanceAfter: 180000,
      installmentAmount: 20000,
      currentNextDueDate:
        "2026-09-22",
      currentStatus:
        "active",
      notes:
        "Monthly installment received.",
    };

    const copies =
      getCopyDefinitions(settings);

    return wrapDocument(
      settings,
      "installment-payment-sample",
      sample.paymentNumber,
      copies
        .map((copy) =>
          renderInstallmentPaymentCopy(
            settings,
            sample,
            copy,
          ),
        )
        .join(""),
    );
  }

  return buildSaleReceiptHtml(
    createSampleSale(),
    overrides,
  );
}

function recordPrintAudit(
  receiptType,
  referenceNumber,
  copiesMode,
) {
  const database = initializeDatabase();
  const userId =
    getSession()?.user?.id ?? null;

  database.prepare(`
    INSERT INTO receipt_print_audit (
      receipt_type,
      reference_number,
      copies_mode,
      printed_by
    )
    VALUES (?, ?, ?, ?)
  `).run(
    receiptType,
    referenceNumber || null,
    copiesMode,
    userId,
  );
}


function getLateCustomersReportData() {
  const database =
    initializeDatabase();

  const settings =
    getReceiptSettings();

  const rows =
    database.prepare(`
      SELECT
        ia.id AS accountId,
        ia.account_number AS accountNumber,
        s.invoice_number AS invoiceNumber,
        c.full_name AS customerName,
        c.phone AS customerPhone,
        c.address AS customerAddress,
        sch.installment_number AS installmentNumber,
        sch.due_date AS dueDate,
        sch.amount,
        sch.paid_amount AS paidAmount,
        MAX(
          0,
          sch.amount -
          sch.paid_amount
        ) AS remainingAmount,
        COALESCE(
          (
            SELECT GROUP_CONCAT(
              productName,
              ', '
            )
            FROM (
              SELECT DISTINCT
                si.product_name_snapshot
                  AS productName
              FROM sale_items si
              WHERE si.sale_id =
                ia.sale_id
            )
          ),
          'Installment Product'
        ) AS products
      FROM installment_accounts ia
      INNER JOIN customers c
        ON c.id = ia.customer_id
      INNER JOIN sales s
        ON s.id = ia.sale_id
      INNER JOIN installment_schedule sch
        ON sch.account_id = ia.id
      WHERE
        sch.due_date <
          date('now', 'localtime')
        AND sch.paid_amount <
          sch.amount
        AND ia.status <> 'cancelled'
      ORDER BY
        c.full_name COLLATE NOCASE,
        ia.id,
        sch.installment_number
    `).all();

  const grouped = [];

  for (const row of rows) {
    let account =
      grouped[grouped.length - 1];

    if (
      !account ||
      Number(account.accountId) !==
        Number(row.accountId)
    ) {
      account = {
        accountId:
          row.accountId,
        accountNumber:
          row.accountNumber,
        invoiceNumber:
          row.invoiceNumber,
        customerName:
          row.customerName,
        customerPhone:
          row.customerPhone,
        customerAddress:
          row.customerAddress,
        products:
          row.products,
        installments: [],
      };

      grouped.push(account);
    }

    account.installments.push({
      installmentNumber:
        row.installmentNumber,
      dueDate:
        row.dueDate,
      amount:
        Number(row.amount || 0),
      paidAmount:
        Number(row.paidAmount || 0),
      remainingAmount:
        Number(
          row.remainingAmount || 0,
        ),
    });
  }

  return {
    settings,
    accounts: grouped,
    generatedAt: new Date(),
  };
}

function buildLateCustomersReportHtml() {
  const {
    settings,
    accounts,
    generatedAt,
  } = getLateCustomersReportData();

  const totalLateAmount =
    accounts.reduce(
      (accountSum, account) =>
        accountSum +
        account.installments.reduce(
          (sum, installment) =>
            sum +
            Number(
              installment.remainingAmount ||
                0,
            ),
          0,
        ),
      0,
    );

  const customerBlocks =
    accounts.length === 0
      ? `
        <div class="empty">
          No late installment customers found.
        </div>
      `
      : accounts
          .map((account, index) => {
            const rows =
              account.installments
                .map(
                  (installment) => `
                    <tr>
                      <td>
                        ${escapeHtml(
                          installment.installmentNumber,
                        )}
                      </td>
                      <td>
                        ${escapeHtml(
                          formatDate(
                            installment.dueDate,
                          ),
                        )}
                      </td>
                      <td>
                        ${escapeHtml(
                          formatCurrency(
                            installment.amount,
                            settings,
                          ),
                        )}
                      </td>
                      <td>
                        ${escapeHtml(
                          formatCurrency(
                            installment.paidAmount,
                            settings,
                          ),
                        )}
                      </td>
                      <td>
                        <strong>
                          ${escapeHtml(
                            formatCurrency(
                              installment.remainingAmount,
                              settings,
                            ),
                          )}
                        </strong>
                      </td>
                    </tr>
                  `,
                )
                .join("");

            const accountLate =
              account.installments.reduce(
                (sum, installment) =>
                  sum +
                  Number(
                    installment.remainingAmount ||
                      0,
                  ),
                0,
              );

            return `
              <section class="customer-block">
                <div class="customer-head">
                  <div>
                    <div class="customer-number">
                      ${index + 1}.
                      ${escapeHtml(
                        account.customerName,
                      )}
                    </div>

                    <div class="customer-contact">
                      Phone:
                      ${escapeHtml(
                        account.customerPhone ||
                          "-",
                      )}
                      &nbsp; | &nbsp;
                      Address:
                      ${escapeHtml(
                        account.customerAddress ||
                          "-",
                      )}
                    </div>

                    <div class="account-meta">
                      Account:
                      ${escapeHtml(
                        account.accountNumber,
                      )}
                      &nbsp; | &nbsp;
                      Invoice:
                      ${escapeHtml(
                        account.invoiceNumber,
                      )}
                      &nbsp; | &nbsp;
                      ${escapeHtml(
                        account.products,
                      )}
                    </div>
                  </div>

                  <div class="customer-total">
                    Late:
                    ${escapeHtml(
                      formatCurrency(
                        accountLate,
                        settings,
                      ),
                    )}
                  </div>
                </div>

                <table>
                  <thead>
                    <tr>
                      <th>Installment</th>
                      <th>Due Date</th>
                      <th>Amount</th>
                      <th>Paid</th>
                      <th>Late Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rows}
                  </tbody>
                </table>
              </section>
            `;
          })
          .join("");

  const html = `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />

        <title>Late Installment Customers</title>

        <style>
          @page {
            size: A4 portrait;
            margin: 12mm;
          }

          * {
            box-sizing: border-box;
          }

          body {
            margin: 0;
            color: #172033;
            font-family:
              Arial,
              Helvetica,
              sans-serif;
            font-size: 11px;
            background: #fff;
          }

          .report-header {
            padding-bottom: 12px;
            border-bottom: 2px solid #172033;
          }

          .shop-name {
            font-size: 22px;
            font-weight: 800;
          }

          .report-title {
            margin-top: 5px;
            font-size: 16px;
            font-weight: 800;
          }

          .report-meta {
            display: flex;
            margin-top: 8px;
            justify-content: space-between;
            gap: 12px;
            color: #596579;
          }

          .summary {
            display: flex;
            margin: 12px 0;
            padding: 10px 12px;
            justify-content: space-between;
            gap: 12px;
            border: 1px solid #d7dde8;
            border-radius: 8px;
            background: #f7f9fc;
            font-weight: 700;
          }

          .customer-block {
            margin: 0 0 14px;
            break-inside: avoid;
            border: 1px solid #dfe4ed;
            border-radius: 8px;
            overflow: hidden;
          }

          .customer-head {
            display: flex;
            padding: 10px 11px;
            justify-content: space-between;
            gap: 12px;
            background: #f8f9fc;
          }

          .customer-number {
            font-size: 13px;
            font-weight: 800;
          }

          .customer-contact,
          .account-meta {
            margin-top: 4px;
            color: #58657a;
            line-height: 1.4;
          }

          .customer-total {
            white-space: nowrap;
            color: #b72e42;
            font-weight: 800;
          }

          table {
            width: 100%;
            border-collapse: collapse;
          }

          th,
          td {
            padding: 7px 8px;
            border-top: 1px solid #e7eaf0;
            text-align: left;
          }

          th {
            color: #596579;
            font-size: 9px;
            text-transform: uppercase;
            background: #fff;
          }

          .empty {
            padding: 28px;
            border: 1px solid #dfe4ed;
            border-radius: 8px;
            text-align: center;
          }
        </style>
      </head>

      <body>
        <header class="report-header">
          <div class="shop-name">
            ${escapeHtml(
              settings.shop_name ||
                "Rana Electronics",
            )}
          </div>

          <div class="report-title">
            Late Installment Customers
          </div>

          <div class="report-meta">
            <span>
              Printed:
              ${escapeHtml(
                formatDateTime(
                  generatedAt.toISOString(),
                ),
              )}
            </span>

            <span>
              Late Accounts:
              ${accounts.length}
            </span>
          </div>
        </header>

        <div class="summary">
          <span>
            Total Late Customers / Accounts:
            ${accounts.length}
          </span>

          <span>
            Total Late Amount:
            ${escapeHtml(
              formatCurrency(
                totalLateAmount,
                settings,
              ),
            )}
          </span>
        </div>

        ${customerBlocks}
      </body>
    </html>
  `;

  const dateKey =
    new Date()
      .toISOString()
      .slice(0, 10);

  return {
    html,
    referenceNumber:
      `Late-Customers-${dateKey}`,
  };
}

function getLateCustomersReportPreview() {
  const result =
    buildLateCustomersReportHtml();

  return {
    referenceNumber:
      result.referenceNumber,
    html:
      result.html,
  };
}

async function saveLateCustomersReportPdf() {
  const result =
    buildLateCustomersReportHtml();

  return saveHtmlPdf(
    result.html,
    result.referenceNumber,
    "Save Late Customers Report as PDF",
  );
}

async function printLateCustomersReport() {
  const result =
    buildLateCustomersReportHtml();

  return printHtml(
    result.html,
    {
      receiptType:
        "late_installment_customers",
      referenceNumber:
        result.referenceNumber,
      copiesMode:
        "single",
    },
  );
}

async function printHtml(
  html,
  audit = null,
) {
  const printWindow =
    new BrowserWindow({
      width: 900,
      height: 1100,
      show: false,
      autoHideMenuBar: true,

      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });

  await printWindow.loadURL(
    `data:text/html;charset=utf-8,${encodeURIComponent(html)}`,
  );

  await new Promise((resolve) => setTimeout(resolve, 120));

  return new Promise(
    (resolve, reject) => {
      printWindow.webContents.print(
        {
          silent: false,
          printBackground: true,
          pageSize: "A4",
          landscape: false,
          margins: {
            marginType: "none",
          },
        },
        (
          success,
          failureReason,
        ) => {
          printWindow.close();

          if (!success) {
            reject(
              new Error(
                failureReason ||
                "A4 printing was cancelled or failed.",
              ),
            );

            return;
          }

          if (audit) {
            recordPrintAudit(
              audit.receiptType,
              audit.referenceNumber,
              audit.copiesMode,
            );
          }

          resolve({
            success: true,
            message:
              "A4 document sent to the selected printer.",
          });
        },
      );
    },
  );
}

async function printReceipt(receipt) {
  if (!receipt?.sale?.invoiceNumber) {
    throw new Error(
      "Receipt data is incomplete.",
    );
  }

  const settings =
    getReceiptSettings();

  return printHtml(
    buildSaleReceiptHtml(receipt),
    {
      receiptType: "sale",
      referenceNumber:
        receipt.sale.invoiceNumber,
      copiesMode:
        settings.receipt_copies_mode,
    },
  );
}


function getInstallmentAccountReceiptPreview(
  accountId,
) {
  const result =
    buildInstallmentAccountHtml(
      accountId,
    );

  return {
    referenceNumber:
      result.referenceNumber,
    html: result.html,
  };
}

function getInstallmentPaymentReceiptPreview(
  paymentId,
) {
  const result =
    buildInstallmentPaymentHtml(
      paymentId,
    );

  return {
    referenceNumber:
      result.referenceNumber,
    html: result.html,
  };
}

async function saveHtmlPdf(
  html,
  referenceNumber,
  title,
) {
  const safeReference =
    String(referenceNumber || "document")
      .replace(
        /[^a-zA-Z0-9._-]/g,
        "-",
      );

  const saveResult =
    await dialog.showSaveDialog({
      title,
      defaultPath: path.join(
        app.getPath("documents"),
        safeReference + ".pdf",
      ),
      filters: [
        {
          name: "PDF Document",
          extensions: ["pdf"],
        },
      ],
      properties: [
        "createDirectory",
        "showOverwriteConfirmation",
      ],
    });

  if (
    saveResult.canceled ||
    !saveResult.filePath
  ) {
    return {
      canceled: true,
      message:
        "PDF saving was cancelled.",
    };
  }

  const pdfWindow =
    new BrowserWindow({
      width: 900,
      height: 1100,
      show: false,
      autoHideMenuBar: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });

  try {
    await pdfWindow.loadURL(
      "data:text/html;charset=utf-8," +
        encodeURIComponent(html),
    );

  await new Promise((resolve) => setTimeout(resolve, 120));

    const pdfBuffer =
      await pdfWindow.webContents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
      
        pageSize: "A4",
        landscape: false,
      });

    fs.writeFileSync(
      saveResult.filePath,
      pdfBuffer,
    );

    return {
      canceled: false,
      saved: true,
      filePath:
        saveResult.filePath,
      message:
        "PDF saved successfully.",
    };
  } finally {
    if (!pdfWindow.isDestroyed()) {
      pdfWindow.destroy();
    }
  }
}

async function saveInstallmentAccountReceiptPdf(
  accountId,
) {
  const result =
    buildInstallmentAccountHtml(
      accountId,
    );

  return saveHtmlPdf(
    result.html,
    result.referenceNumber,
    "Save Installment Agreement as PDF",
  );
}

async function saveInstallmentPaymentReceiptPdf(
  paymentId,
) {
  const result =
    buildInstallmentPaymentHtml(
      paymentId,
    );

  return saveHtmlPdf(
    result.html,
    result.referenceNumber,
    "Save Installment Payment Receipt as PDF",
  );
}

async function printInstallmentAccountReceipt(
  accountId,
) {
  const result =
    buildInstallmentAccountHtml(
      accountId,
    );

  return printHtml(
    result.html,
    {
      receiptType:
        "installment_account",
      referenceNumber:
        result.referenceNumber,
      copiesMode:
        result.settings
          .receipt_copies_mode,
    },
  );
}

async function printInstallmentPaymentReceipt(
  paymentId,
) {
  const result =
    buildInstallmentPaymentHtml(
      paymentId,
    );

  return printHtml(
    result.html,
    {
      receiptType:
        "installment_payment",
      referenceNumber:
        result.referenceNumber,
      copiesMode:
        result.settings
          .receipt_copies_mode,
    },
  );
}


function getSampleReceiptPreview(
  payload = {},
) {
  const previewType =
    String(
      payload.previewType ||
      "sale",
    );

  return {
    referenceNumber:
      previewType ===
      "installment_account"
        ? "SAMPLE-INSTALLMENT-AGREEMENT"
        : previewType ===
          "installment_payment"
          ? "SAMPLE-INSTALLMENT-PAYMENT"
          : "SAMPLE-SALE-RECEIPT",
    title:
      previewType ===
      "installment_account"
        ? "Installment Agreement"
        : previewType ===
          "installment_payment"
          ? "Installment Payment Receipt"
          : "Sale Receipt",
    html:
      buildSampleHtml({
        ...payload,
        settings: {
          ...payload.settings,
          receipt_paper_width:
            "a4",
        },
      }),
  };
}

async function saveSampleReceiptPdf(
  payload = {},
) {
  const preview =
    getSampleReceiptPreview(
      payload,
    );

  const safeReference =
    String(
      preview.referenceNumber ||
      "A4-SAMPLE",
    ).replace(
      /[^a-zA-Z0-9._-]/g,
      "-",
    );

  const saveResult =
    await dialog.showSaveDialog({
      title:
        "Save A4 Sample as PDF",
      defaultPath: path.join(
        app.getPath("documents"),
        safeReference + ".pdf",
      ),
      filters: [
        {
          name: "PDF Document",
          extensions: ["pdf"],
        },
      ],
      properties: [
        "createDirectory",
        "showOverwriteConfirmation",
      ],
    });

  if (
    saveResult.canceled ||
    !saveResult.filePath
  ) {
    return {
      canceled: true,
      message:
        "PDF saving was cancelled.",
    };
  }

  const pdfWindow =
    new BrowserWindow({
      width: 900,
      height: 1100,
      show: false,
      autoHideMenuBar: true,

      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });

  try {
    await pdfWindow.loadURL(
      "data:text/html;charset=utf-8," +
        encodeURIComponent(
          preview.html,
        ),
    );

  await new Promise((resolve) => setTimeout(resolve, 120));

    const pdfBuffer =
      await pdfWindow.webContents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
        pageSize: "A4",
        landscape: false,
      });

    fs.writeFileSync(
      saveResult.filePath,
      pdfBuffer,
    );

    return {
      canceled: false,
      saved: true,
      filePath:
        saveResult.filePath,
      message:
        "A4 PDF saved successfully.",
    };
  } finally {
    if (!pdfWindow.isDestroyed()) {
      pdfWindow.destroy();
    }
  }
}

async function printSampleReceipt(
  payload = {},
) {
  const settings =
    getReceiptSettings(
      payload.settings || {},
    );

  return printHtml(
    buildSampleHtml(payload),
    {
      receiptType:
        `sample_${payload.previewType || "sale"}`,
      referenceNumber:
        "SAMPLE",
      copiesMode:
        settings.receipt_copies_mode,
    },
  );
}


function validateSaleReceipt(receipt) {
  if (!receipt?.sale?.invoiceNumber) {
    throw new Error(
      "Receipt data is incomplete.",
    );
  }
}

function getSaleReceiptPreview(receipt) {
  validateSaleReceipt(receipt);

  return {
    invoiceNumber:
      receipt.sale.invoiceNumber,
    html:
      buildSaleReceiptHtml(receipt),
  };
}

async function saveSaleReceiptPdf(receipt) {
  validateSaleReceipt(receipt);

  const invoiceNumber =
    String(
      receipt.sale.invoiceNumber,
    )
      .replace(
        /[^a-zA-Z0-9._-]/g,
        "-",
      );

  const saveResult =
    await dialog.showSaveDialog({
      title: "Save Receipt as PDF",
      defaultPath: path.join(
        app.getPath("documents"),
        `${invoiceNumber}.pdf`,
      ),
      filters: [
        {
          name: "PDF Document",
          extensions: ["pdf"],
        },
      ],
      properties: [
        "createDirectory",
        "showOverwriteConfirmation",
      ],
    });

  if (
    saveResult.canceled ||
    !saveResult.filePath
  ) {
    return {
      canceled: true,
      message:
        "PDF saving was cancelled.",
    };
  }

  const pdfWindow =
    new BrowserWindow({
      width: 900,
      height: 1100,
      show: false,
      autoHideMenuBar: true,

      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });

  try {
    const html =
      buildSaleReceiptHtml(receipt);

    await pdfWindow.loadURL(
      `data:text/html;charset=utf-8,${encodeURIComponent(html)}`,
    );

  await new Promise((resolve) => setTimeout(resolve, 120));

    const pdfBuffer =
      await pdfWindow.webContents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
      
        pageSize: "A4",
        landscape: false,
      });

    fs.writeFileSync(
      saveResult.filePath,
      pdfBuffer,
    );

    return {
      canceled: false,
      saved: true,
      filePath:
        saveResult.filePath,
      message:
        "Receipt PDF saved successfully.",
    };
  } finally {
    if (!pdfWindow.isDestroyed()) {
      pdfWindow.destroy();
    }
  }
}
module.exports = {
  saveSampleReceiptPdf,
  getSampleReceiptPreview,
  getInstallmentAccountReceiptPreview,
  getInstallmentPaymentReceiptPreview,
  getLateCustomersReportPreview,
  saveInstallmentAccountReceiptPdf,
  saveInstallmentPaymentReceiptPdf,
  saveLateCustomersReportPdf,
  getSaleReceiptPreview,
  saveSaleReceiptPdf,
  printReceipt,
  printInstallmentAccountReceipt,
  printInstallmentPaymentReceipt,
  printLateCustomersReport,
  printSampleReceipt,
};
