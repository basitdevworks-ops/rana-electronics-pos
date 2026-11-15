import {
  useEffect,
  useState,
} from "react";

import {
  ArrowLeft,
  BadgeCheck,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  MonitorSmartphone,
  ShieldCheck,
  UserRound,
  Zap,
} from "lucide-react";

import "./Login.css";

const emptyRecovery = {
  accountType: "admin",
  adminUsername: "",
  cashierUsername: "",
  adminPassword: "",
  adminCnic: "",
  newPassword: "",
  confirmPassword: "",
};

function Login({
  onLogin,
}) {
  const [mode, setMode] =
    useState("login");

  const [username, setUsername] =
    useState("");

  const [password, setPassword] =
    useState("");

  const [rememberMe, setRememberMe] =
    useState(false);

  const [
    showPassword,
    setShowPassword,
  ] = useState(false);

  const [
    showRecoveryPasswords,
    setShowRecoveryPasswords,
  ] = useState(false);

  const [recovery, setRecovery] =
    useState(emptyRecovery);

  const [
    recoveryStatus,
    setRecoveryStatus,
  ] = useState(null);

  const [errorMessage, setErrorMessage] =
    useState("");

  const [
    successMessage,
    setSuccessMessage,
  ] = useState("");

  const [
    isSubmitting,
    setIsSubmitting,
  ] = useState(false);

  useEffect(() => {
    if (mode !== "recovery") {
      return;
    }

    async function loadRecoveryStatus() {
      const result =
        await window.electronAPI.auth.getRecoveryStatus();

      if (result.success) {
        setRecoveryStatus(result);
      }
    }

    loadRecoveryStatus();
  }, [mode]);

  function openRecovery() {
    setMode("recovery");
    setRecovery(emptyRecovery);
    setErrorMessage("");
    setSuccessMessage("");
  }

  function returnToLogin(
    recoveredUsername = "",
  ) {
    setMode("login");
    setPassword("");
    setRecovery(emptyRecovery);
    setErrorMessage("");

    if (recoveredUsername) {
      setUsername(recoveredUsername);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setIsSubmitting(true);

    try {
      if (!window.electronAPI?.auth) {
        throw new Error(
          "Secure login service is unavailable.",
        );
      }

      const result =
        await window.electronAPI.auth.login({
          username,
          password,
          rememberMe,
        });

      if (!result.success) {
        setErrorMessage(
          result.message ||
            "Unable to sign in.",
        );

        return;
      }

      if (
        typeof onLogin === "function"
      ) {
        onLogin(result.user);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to sign in.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRecoverySubmit(
    event,
  ) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setIsSubmitting(true);

    try {
      const result =
        await window.electronAPI.auth.forgotPassword(
          recovery,
        );

      if (!result.success) {
        throw new Error(
          result.message ||
            "Password recovery failed.",
        );
      }

      const recoveredUsername =
        recovery.accountType === "admin"
          ? recovery.adminUsername
          : recovery.cashierUsername;

      setSuccessMessage(
        result.message,
      );

      setTimeout(() => {
        returnToLogin(
          recoveredUsername,
        );

        setSuccessMessage(
          "Password reset complete. Sign in with the new password.",
        );
      }, 900);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Password recovery failed.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-brand-panel">
        <div className="login-brand-content">
          <div className="login-logo">
            <Zap
              size={38}
              strokeWidth={2.1}
            />
          </div>

          <p className="login-brand-label">
            <MonitorSmartphone size={17} />
            Electronics Retail Management
          </p>

          <h1>Rana Electronics</h1>

          <p className="login-brand-description">
            Secure owner and cashier access for billing,
            inventory, returns and installment management.
          </p>

          <div className="login-feature-grid">
            <article>
              <strong>Admin Control</strong>
              <span>
                Full access to the entire business system
              </span>
            </article>

            <article>
              <strong>Cashier Mode</strong>
              <span>
                Restricted access to Billing / POS only
              </span>
            </article>

            <article>
              <strong>Verified Recovery</strong>
              <span>
                CNIC-protected password reset workflow
              </span>
            </article>
          </div>
        </div>

        <footer className="login-brand-footer">
          <ShieldCheck size={16} />
          Authorized access only
        </footer>
      </section>

      <section className="login-form-panel">
        {mode === "login" ? (
          <form
            className="login-card"
            onSubmit={handleSubmit}
          >
            <div className="login-mobile-logo">
              <Zap size={28} />
            </div>

            <header className="login-heading">
              <p>Welcome back</p>
              <h2>Sign in to continue</h2>
              <span>
                Use the Admin or Cashier account.
              </span>
            </header>

            {successMessage && (
              <div
                className="login-success-message"
                role="status"
              >
                <BadgeCheck size={18} />
                {successMessage}
              </div>
            )}

            {errorMessage && (
              <div
                className="login-error-message"
                role="alert"
              >
                {errorMessage}
              </div>
            )}

            <label
              className="login-field-label"
              htmlFor="username"
            >
              Username
            </label>

            <div className="login-input-wrapper">
              <UserRound size={19} />

              <input
                id="username"
                name="username"
                type="text"
                value={username}
                placeholder="Enter username"
                autoComplete="username"
                autoFocus
                required
                onChange={(event) =>
                  setUsername(
                    event.target.value,
                  )
                }
              />
            </div>

            <label
              className="login-field-label"
              htmlFor="password"
            >
              Password
            </label>

            <div className="login-input-wrapper">
              <LockKeyhole size={19} />

              <input
                id="password"
                name="password"
                type={
                  showPassword
                    ? "text"
                    : "password"
                }
                value={password}
                placeholder="Enter password"
                autoComplete="current-password"
                required
                onChange={(event) =>
                  setPassword(
                    event.target.value,
                  )
                }
              />

              <button
                type="button"
                className="login-password-toggle"
                aria-label={
                  showPassword
                    ? "Hide password"
                    : "Show password"
                }
                onClick={() =>
                  setShowPassword(
                    (current) =>
                      !current,
                  )
                }
              >
                {showPassword ? (
                  <EyeOff size={19} />
                ) : (
                  <Eye size={19} />
                )}
              </button>
            </div>

            <div className="login-forgot-row">
              <span>Having trouble signing in?</span>

              <button
                type="button"
                className="forgot-password-link"
                onClick={openRecovery}
              >
                Reset password
              </button>
            </div>

            <label className="login-remember-option">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(event) =>
                  setRememberMe(
                    event.target.checked,
                  )
                }
              />

              <span>
                Remember me on this computer
              </span>
            </label>

            <button
              className="login-submit-button"
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? "Signing In..."
                : "Sign In"}
            </button>

            <p className="login-security-note">
              Admin has full access. Cashier is restricted
              to Billing / POS only.
            </p>
          </form>
        ) : (
          <form
            className="login-card recovery-card"
            onSubmit={
              handleRecoverySubmit
            }
          >
            <button
              type="button"
              className="recovery-back-button"
              onClick={() =>
                returnToLogin()
              }
            >
              <ArrowLeft size={17} />
              Back to sign in
            </button>

            <header className="login-heading recovery-heading">
              <p>Password recovery</p>
              <h2>Reset password</h2>
              <span>
                Complete verification before setting a new password.
              </span>
            </header>

            {errorMessage && (
              <div
                className="login-error-message"
                role="alert"
              >
                {errorMessage}
              </div>
            )}

            {!recoveryStatus?.cnicConfigured && (
              <div className="recovery-warning">
                Admin recovery CNIC must first be saved
                from Admin Settings.
              </div>
            )}

            <div className="account-type-switch">
              <button
                type="button"
                className={
                  recovery.accountType ===
                  "admin"
                    ? "active"
                    : ""
                }
                onClick={() =>
                  setRecovery({
                    ...emptyRecovery,
                    accountType: "admin",
                  })
                }
              >
                Admin
              </button>

              <button
                type="button"
                className={
                  recovery.accountType ===
                  "cashier"
                    ? "active"
                    : ""
                }
                onClick={() =>
                  setRecovery({
                    ...emptyRecovery,
                    accountType:
                      "cashier",
                  })
                }
              >
                Cashier
              </button>
            </div>

            {recovery.accountType ===
              "cashier" && (
              <>
                <label className="login-field-label">
                  Cashier Username
                </label>

                <div className="login-input-wrapper">
                  <UserRound size={19} />

                  <input
                    value={
                      recovery.cashierUsername
                    }
                    placeholder="Enter cashier username"
                    required
                    onChange={(event) =>
                      setRecovery({
                        ...recovery,
                        cashierUsername:
                          event.target.value,
                      })
                    }
                  />
                </div>
              </>
            )}

            <label className="login-field-label">
              Admin Username
            </label>

            <div className="login-input-wrapper">
              <ShieldCheck size={19} />

              <input
                value={
                  recovery.adminUsername
                }
                placeholder="Enter admin username"
                required
                onChange={(event) =>
                  setRecovery({
                    ...recovery,
                    adminUsername:
                      event.target.value,
                  })
                }
              />
            </div>

            {recovery.accountType ===
              "cashier" && (
              <>
                <label className="login-field-label">
                  Admin Password
                </label>

                <div className="login-input-wrapper">
                  <LockKeyhole size={19} />

                  <input
                    type={
                      showRecoveryPasswords
                        ? "text"
                        : "password"
                    }
                    value={
                      recovery.adminPassword
                    }
                    placeholder="Enter current admin password"
                    autoComplete="current-password"
                    required
                    onChange={(event) =>
                      setRecovery({
                        ...recovery,
                        adminPassword:
                          event.target.value,
                      })
                    }
                  />
                </div>
              </>
            )}

            <label className="login-field-label">
              Admin CNIC
            </label>

            <div className="login-input-wrapper">
              <KeyRound size={19} />

              <input
                inputMode="numeric"
                value={recovery.adminCnic}
                placeholder="13-digit admin CNIC"
                maxLength={15}
                required
                onChange={(event) =>
                  setRecovery({
                    ...recovery,
                    adminCnic:
                      event.target.value,
                  })
                }
              />
            </div>

            <div className="recovery-password-grid">
              <label>
                <span>New Password</span>

                <input
                  type={
                    showRecoveryPasswords
                      ? "text"
                      : "password"
                  }
                  value={
                    recovery.newPassword
                  }
                  autoComplete="new-password"
                  required
                  onChange={(event) =>
                    setRecovery({
                      ...recovery,
                      newPassword:
                        event.target.value,
                    })
                  }
                />
              </label>

              <label>
                <span>Confirm Password</span>

                <input
                  type={
                    showRecoveryPasswords
                      ? "text"
                      : "password"
                  }
                  value={
                    recovery.confirmPassword
                  }
                  autoComplete="new-password"
                  required
                  onChange={(event) =>
                    setRecovery({
                      ...recovery,
                      confirmPassword:
                        event.target.value,
                    })
                  }
                />
              </label>
            </div>

            <label className="login-show-password-option">
              <input
                type="checkbox"
                checked={
                  showRecoveryPasswords
                }
                onChange={(event) =>
                  setShowRecoveryPasswords(
                    event.target.checked,
                  )
                }
              />

              <span>
                Show verification passwords
              </span>
            </label>

            <button
              className="login-submit-button"
              type="submit"
              disabled={
                isSubmitting ||
                !recoveryStatus?.cnicConfigured
              }
            >
              {isSubmitting
                ? "Verifying..."
                : "Verify & Reset Password"}
            </button>

            <p className="login-security-note">
              Five failed attempts lock recovery for
              15 minutes.
            </p>
          </form>
        )}
      </section>
    </main>
  );
}

export default Login;
