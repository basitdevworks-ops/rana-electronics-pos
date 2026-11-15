import {
  Eye,
  EyeOff,
  LockKeyhole,
  MonitorCheck,
  ShieldCheck,
  Store,
  UserCog,
  UserRound,
  UsersRound,
} from "lucide-react";

import { useState, useEffect } from "react";

import "./FirstTimeSetup.css";

const initialForm = {
  shopName: "Rana Electronics",
  adminFullName: "",
  adminUsername: "",
  adminCnic: "",
  adminPassword: "",
  adminConfirmPassword: "",
  cashierFullName: "",
  cashierUsername: "",
  cashierPassword: "",
  cashierConfirmPassword: "",
};

function normalizeCnic(value) {
  return value
    .replace(/\D/g, "")
    .slice(0, 13);
}

function FirstTimeSetup({ onComplete }) {

  /* RANA_FIRST_SETUP_DOCUMENT_SCROLL_START */
  useEffect(() => {
    const setupRoot = document.querySelector(
      '[data-rana-first-setup-root="true"]',
    );

    if (!setupRoot) {
      return undefined;
    }

    const html = document.documentElement;
    const body = document.body;
    const appRoot = document.getElementById("root");
    const savedStyles = new Map();

    const save = (element) => {
      if (element && !savedStyles.has(element)) {
        savedStyles.set(element, element.getAttribute("style"));
      }
    };

    const apply = (element, rules) => {
      if (!element) {
        return;
      }

      save(element);

      for (const [property, value] of Object.entries(rules)) {
        element.style.setProperty(property, value, "important");
      }
    };

    const unlockPage = () => {
      apply(html, {
        height: "auto",
        "min-height": "100%",
        "max-height": "none",
        "overflow-x": "hidden",
        "overflow-y": "auto",
      });

      apply(body, {
        height: "auto",
        "min-height": "100vh",
        "max-height": "none",
        margin: "0",
        "overflow-x": "hidden",
        "overflow-y": "auto",
      });

      apply(appRoot, {
        height: "auto",
        "min-height": "100vh",
        "max-height": "none",
        "overflow": "visible",
      });

      apply(setupRoot, {
        position: "relative",
        inset: "auto",
        width: "100%",
        height: "auto",
        "min-height": "100vh",
        "max-height": "none",
        "box-sizing": "border-box",
        "padding-bottom": "180px",
        "overflow": "visible",
      });

      let parent = setupRoot.parentElement;

      while (parent && parent !== body) {
        apply(parent, {
          height: "auto",
          "min-height": "0",
          "max-height": "none",
          "overflow": "visible",
        });

        parent = parent.parentElement;
      }

      const containers = setupRoot.querySelectorAll(
        [
          "form",
          '[class*="shell"]',
          '[class*="container"]',
          '[class*="content"]',
          '[class*="wrapper"]',
          '[class*="setup"]',
          '[class*="accounts"]',
          '[class*="cards"]',
        ].join(","),
      );

      for (const element of containers) {
        apply(element, {
          height: "auto",
          "max-height": "none",
          "overflow": "visible",
        });
      }
    };

    unlockPage();

    const timers = [
      window.setTimeout(unlockPage, 0),
      window.setTimeout(unlockPage, 100),
      window.setTimeout(unlockPage, 350),
      window.setTimeout(unlockPage, 1000),
    ];

    window.addEventListener("resize", unlockPage);
    window.scrollTo({ top: 0, behavior: "auto" });

    return () => {
      for (const timer of timers) {
        window.clearTimeout(timer);
      }

      window.removeEventListener("resize", unlockPage);

      for (const [element, style] of savedStyles.entries()) {
        if (style === null) {
          element.removeAttribute("style");
        } else {
          element.setAttribute("style", style);
        }
      }
    };
  }, []);
  /* RANA_FIRST_SETUP_DOCUMENT_SCROLL_END */


  const [form, setForm] = useState(initialForm);
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [showCashierPassword, setShowCashierPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  function updateField(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const result = await window.electronAPI?.setup?.complete(form);

      if (!result?.success) {
        throw new Error(
          result?.message ||
            "Unable to complete first-time setup.",
        );
      }

      if (typeof onComplete === "function") {
        onComplete(result);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to complete first-time setup.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="first-setup-page" data-rana-first-setup-root="true">
      <section className="first-setup-shell">
        <header className="first-setup-header">
          <div className="first-setup-brand">
            <div className="first-setup-logo">
              <img
                src={`${import.meta.env.BASE_URL}branding/rana-electronics-icon.png`}
                alt="Rana Electronics POS"
              />
            </div>

            <div>
              <p>Secure first-time configuration</p>
              <h1>Set up Rana Electronics POS</h1>
              <span>
                Create the Administrator and Cashier accounts used to access this computer.
              </span>
            </div>
          </div>

          <div className="first-setup-once">
            <MonitorCheck size={20} />
            <div>
              <strong>Shown only once</strong>
              <span>This setup will not appear again after completion.</span>
            </div>
          </div>
        </header>

        {errorMessage && (
          <div className="first-setup-error" role="alert">
            {errorMessage}
          </div>
        )}

        <form className="first-setup-form" onSubmit={handleSubmit}>
          <section className="first-setup-shop-card">
            <div className="first-setup-section-title">
              <Store size={22} />
              <div>
                <h2>Business Information</h2>
                <p>This name will be used in settings and printed documents.</p>
              </div>
            </div>

            <label>
              <span>Shop Name</span>
              <div className="first-setup-input">
                <Store size={18} />
                <input
                  type="text"
                  value={form.shopName}
                  placeholder="Enter shop name"
                  autoComplete="organization"
                  required
                  onChange={(event) =>
                    updateField("shopName", event.target.value)
                  }
                />
              </div>
            </label>
          </section>

          <div className="first-setup-account-grid">
            <section className="first-setup-account-card admin">
              <div className="first-setup-section-title">
                <UserCog size={23} />
                <div>
                  <h2>Administrator Account</h2>
                  <p>Full access, security recovery and system control.</p>
                </div>
              </div>

              <div className="first-setup-fields">
                <label>
                  <span>Administrator Full Name</span>
                  <div className="first-setup-input">
                    <UserRound size={18} />
                    <input
                      type="text"
                      value={form.adminFullName}
                      placeholder="Enter full name"
                      autoComplete="name"
                      required
                      onChange={(event) =>
                        updateField("adminFullName", event.target.value)
                      }
                    />
                  </div>
                </label>

                <label>
                  <span>Admin Username</span>
                  <div className="first-setup-input">
                    <UserRound size={18} />
                    <input
                      type="text"
                      value={form.adminUsername}
                      placeholder="Create admin username"
                      autoComplete="username"
                      required
                      onChange={(event) =>
                        updateField("adminUsername", event.target.value)
                      }
                    />
                  </div>
                </label>

                <label className="wide">
                  <span>Administrator CNIC</span>
                  <div className="first-setup-input">
                    <ShieldCheck size={18} />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form.adminCnic}
                      placeholder="13-digit CNIC without dashes"
                      autoComplete="off"
                      required
                      onChange={(event) =>
                        updateField(
                          "adminCnic",
                          normalizeCnic(event.target.value),
                        )
                      }
                    />
                  </div>
                  <small>Used only for secure password recovery.</small>
                </label>

                <label>
                  <span>Admin Password</span>
                  <div className="first-setup-input password">
                    <LockKeyhole size={18} />
                    <input
                      type={showAdminPassword ? "text" : "password"}
                      value={form.adminPassword}
                      placeholder="Minimum 8 characters"
                      autoComplete="new-password"
                      required
                      onChange={(event) =>
                        updateField("adminPassword", event.target.value)
                      }
                    />
                    <button
                      type="button"
                      aria-label={showAdminPassword ? "Hide admin password" : "Show admin password"}
                      onClick={() =>
                        setShowAdminPassword((current) => !current)
                      }
                    >
                      {showAdminPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </label>

                <label>
                  <span>Confirm Admin Password</span>
                  <div className="first-setup-input">
                    <LockKeyhole size={18} />
                    <input
                      type={showAdminPassword ? "text" : "password"}
                      value={form.adminConfirmPassword}
                      placeholder="Re-enter admin password"
                      autoComplete="new-password"
                      required
                      onChange={(event) =>
                        updateField("adminConfirmPassword", event.target.value)
                      }
                    />
                  </div>
                </label>
              </div>
            </section>

            <section className="first-setup-account-card cashier">
              <div className="first-setup-section-title">
                <UsersRound size={23} />
                <div>
                  <h2>Cashier Account</h2>
                  <p>Restricted access for Billing / POS operations.</p>
                </div>
              </div>

              <div className="first-setup-fields">
                <label className="wide">
                  <span>Cashier Full Name</span>
                  <div className="first-setup-input">
                    <UserRound size={18} />
                    <input
                      type="text"
                      value={form.cashierFullName}
                      placeholder="Enter cashier name"
                      autoComplete="name"
                      required
                      onChange={(event) =>
                        updateField("cashierFullName", event.target.value)
                      }
                    />
                  </div>
                </label>

                <label className="wide">
                  <span>Cashier Username</span>
                  <div className="first-setup-input">
                    <UserRound size={18} />
                    <input
                      type="text"
                      value={form.cashierUsername}
                      placeholder="Create cashier username"
                      autoComplete="username"
                      required
                      onChange={(event) =>
                        updateField("cashierUsername", event.target.value)
                      }
                    />
                  </div>
                </label>

                <label>
                  <span>Cashier Password</span>
                  <div className="first-setup-input password">
                    <LockKeyhole size={18} />
                    <input
                      type={showCashierPassword ? "text" : "password"}
                      value={form.cashierPassword}
                      placeholder="Minimum 8 characters"
                      autoComplete="new-password"
                      required
                      onChange={(event) =>
                        updateField("cashierPassword", event.target.value)
                      }
                    />
                    <button
                      type="button"
                      aria-label={showCashierPassword ? "Hide cashier password" : "Show cashier password"}
                      onClick={() =>
                        setShowCashierPassword((current) => !current)
                      }
                    >
                      {showCashierPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </label>

                <label>
                  <span>Confirm Cashier Password</span>
                  <div className="first-setup-input">
                    <LockKeyhole size={18} />
                    <input
                      type={showCashierPassword ? "text" : "password"}
                      value={form.cashierConfirmPassword}
                      placeholder="Re-enter cashier password"
                      autoComplete="new-password"
                      required
                      onChange={(event) =>
                        updateField("cashierConfirmPassword", event.target.value)
                      }
                    />
                  </div>
                </label>
              </div>

              <div className="first-setup-cashier-note">
                <ShieldCheck size={18} />
                Cashier access remains limited to Billing / POS.
              </div>
            </section>
          </div>

          <footer className="first-setup-footer">
            <div>
              <ShieldCheck size={20} />
              <p>
                Passwords and CNIC recovery data are stored as secure hashes in the local database.
              </p>
            </div>

            <button type="submit" disabled={isSubmitting}>
              <MonitorCheck size={20} />
              {isSubmitting ? "Completing Setup..." : "Complete First-Time Setup"}
            </button>
          </footer>
        </form>
      </section>
    </main>
  );
}

export default FirstTimeSetup;
