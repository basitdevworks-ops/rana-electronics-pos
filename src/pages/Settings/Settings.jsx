import {
  IdCard,
  Save,
  Store,
} from "lucide-react";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import ReceiptDesigner from "../../components/ReceiptDesigner/ReceiptDesigner";

import "./Settings.css";

const defaultSettings = {
  shop_name: "Rana Electronics",
  shop_tagline: "",
  owner_name: "",
  phone: "",
  alternate_phone: "",
  address: "",
  receipt_footer:
    "Thank you for shopping with Rana Electronics.",
  currency: "PKR",
  low_stock_default: "3",
  backup_directory: "",
  receipt_paper_width: "a4",
  receipt_font_size: "normal",
  receipt_header_align: "center",
  receipt_copies_mode:
    "customer_and_shop",
  receipt_customer_copy_label:
    "CUSTOMER COPY",
  receipt_shop_copy_label:
    "SHOP COPY",
  receipt_show_copy_label: "1",
  receipt_show_tagline: "0",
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

const defaultCnic = {
  currentPassword: "",
  cnic: "",
  confirmCnic: "",
};

function Settings() {
  const [form, setForm] =
    useState(defaultSettings);

  const [cnicForm, setCnicForm] =
    useState(defaultCnic);

  const [
    recoveryStatus,
    setRecoveryStatus,
  ] = useState({
    configured: false,
    first4: "",
    last4: "",
  });

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [
    securitySaving,
    setSecuritySaving,
  ] = useState(false);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  const maskedCnic = useMemo(
    () => {
      if (!recoveryStatus.configured) {
        return "Not configured";
      }

      const first4 =
        recoveryStatus.first4 ||
        "****";

      const last4 =
        recoveryStatus.last4 ||
        "****";

      return `${first4}-*****-${last4}`;
    },
    [recoveryStatus],
  );

  useEffect(() => {
    async function loadSettings() {
      try {
        const [
          settingsResult,
          recoveryResult,
        ] = await Promise.all([
          window.electronAPI.settings.get(),
          window.electronAPI.security.getRecoveryStatus(),
        ]);

        if (!settingsResult.success) {
          throw new Error(
            settingsResult.message,
          );
        }


        if (!recoveryResult.success) {
          throw new Error(
            recoveryResult.message,
          );
        }

        setForm({
          ...defaultSettings,
          ...settingsResult.data.settings,
          shop_tagline: "",
          receipt_show_tagline: "0",
        });


        setRecoveryStatus(
          recoveryResult.data,
        );
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load settings.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, []);

  function updateField(key, value) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  async function saveShopAndReceiptSettings() {
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const result =
        await window.electronAPI.settings.update({
          ...form,
          shop_tagline: "",
          receipt_show_tagline: "0",
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setForm({
        ...defaultSettings,
        ...result.data.settings,
        shop_tagline: "",
        receipt_show_tagline: "0",
      });

      setMessage(
        "Shop and receipt settings saved successfully.",
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save settings.",
      );
    } finally {
      setSaving(false);
    }
  }


  async function saveAdminCnic() {
    setSecuritySaving(true);
    setMessage("");
    setError("");

    try {
      const result =
        await window.electronAPI.security.setAdminCnic(
          cnicForm,
        );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setCnicForm(defaultCnic);

      setRecoveryStatus({
        configured:
          result.data.configured,
        first4:
          result.data.first4 || "",
        last4:
          result.data.last4 || "",
      });

      setMessage(
        result.data.message,
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save recovery CNIC.",
      );
    } finally {
      setSecuritySaving(false);
    }
  }

  if (loading) {
    return (
      <section className="settings-loading">
        Loading settings...
      </section>
    );
  }

  return (
    <section className="settings-page">
      <header className="settings-page-header">
        <div>
          <p>SETUP</p>
          <h1>Settings</h1>
          <span>
            Shop details, receipt design and security
            in one simple screen.
          </span>
        </div>
      </header>

      {message && (
        <div className="settings-message success">
          {message}
        </div>
      )}

      {error && (
        <div className="settings-message error">
          {error}
        </div>
      )}

      <div className="settings-quick-grid">
        <section className="settings-card shop-details-card">
          <header>
            <div className="settings-card-icon">
              <Store size={21} />
            </div>

            <div>
              <h2>Shop & Receipt Header</h2>
              <p>
                These details appear at the top of every
                cash and installment receipt.
              </p>
            </div>
          </header>

          <div className="settings-form-grid shop-form-grid">
            <label>
              <span>Shop Name *</span>

              <input
                value={form.shop_name}
                placeholder="Rana Electronics"
                onChange={(event) =>
                  updateField(
                    "shop_name",
                    event.target.value,
                  )
                }
              />
            </label>

            <label>
              <span>Owner Name</span>

              <input
                value={form.owner_name}
                placeholder="Shop owner name"
                onChange={(event) =>
                  updateField(
                    "owner_name",
                    event.target.value,
                  )
                }
              />
            </label>

            <label>
              <span>Phone Number 1 *</span>

              <input
                value={form.phone}
                placeholder="0300-0000000"
                onChange={(event) =>
                  updateField(
                    "phone",
                    event.target.value,
                  )
                }
              />
            </label>

            <label>
              <span>Phone Number 2</span>

              <input
                value={form.alternate_phone}
                placeholder="Optional"
                onChange={(event) =>
                  updateField(
                    "alternate_phone",
                    event.target.value,
                  )
                }
              />
            </label>

            <label className="wide">
              <span>Shop Address</span>

              <textarea
                value={form.address}
                placeholder="Complete shop address"
                onChange={(event) =>
                  updateField(
                    "address",
                    event.target.value,
                  )
                }
              />
            </label>
          </div>

          <footer className="settings-card-footer">
            <span>
              Ã¢â‚¬Å“Point of SaleÃ¢â‚¬Â is not printed on receipts.
            </span>

            <button
              type="button"
              disabled={saving}
              onClick={
                saveShopAndReceiptSettings
              }
            >
              <Save size={17} />

              {saving
                ? "Saving..."
                : "Save Shop Details"}
            </button>
          </footer>
        </section>

        <section className="settings-card cnic-compact-card">
          <header>
            <div className="settings-card-icon cnic-icon">
              <IdCard size={21} />
            </div>

            <div>
              <h2>Recovery CNIC</h2>
              <p>
                Used only for verified password recovery.
              </p>
            </div>

            <span
              className={`cnic-status ${
                recoveryStatus.configured
                  ? "configured"
                  : "missing"
              }`}
            >
              {maskedCnic}
            </span>
          </header>

          <div className="cnic-compact-form">
            <label className="wide">
              <span>
                Current Admin Password
              </span>

              <input
                type="password"
                autoComplete="current-password"
                value={
                  cnicForm.currentPassword
                }
                onChange={(event) =>
                  setCnicForm({
                    ...cnicForm,
                    currentPassword:
                      event.target.value,
                  })
                }
              />
            </label>

            <label>
              <span>Admin CNIC</span>

              <input
                inputMode="numeric"
                placeholder="13 digits"
                value={cnicForm.cnic}
                onChange={(event) =>
                  setCnicForm({
                    ...cnicForm,
                    cnic:
                      event.target.value,
                  })
                }
              />
            </label>

            <label>
              <span>Confirm CNIC</span>

              <input
                inputMode="numeric"
                placeholder="Re-enter CNIC"
                value={
                  cnicForm.confirmCnic
                }
                onChange={(event) =>
                  setCnicForm({
                    ...cnicForm,
                    confirmCnic:
                      event.target.value,
                  })
                }
              />
            </label>
          </div>

          <footer className="settings-card-footer cnic-footer">
            <span>
              {recoveryStatus.configured &&
              !recoveryStatus.first4
                ? "Re-save the CNIC once to show its first 4 digits."
                : "Only first 4 and last 4 digits are displayed."}
            </span>

            <button
              type="button"
              disabled={securitySaving}
              onClick={saveAdminCnic}
            >
              <IdCard size={17} />
              Save CNIC
            </button>
          </footer>
        </section>
      </div>

      <ReceiptDesigner
        form={form}
        updateField={updateField}
        onSave={
          saveShopAndReceiptSettings
        }
        saving={saving}
      />

    </section>
  );
}

export default Settings;
