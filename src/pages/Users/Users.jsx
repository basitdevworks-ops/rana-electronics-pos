import {
  BadgeCheck,
  Clock3,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Save,
  ShieldCheck,
  UserRound,
  UsersRound,
} from "lucide-react";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import "./Users.css";

const emptyAdminPassword = {
  newPassword: "",
  confirmPassword: "",
};


function formatDate(value) {
  if (!value) {
    return "Never";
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
  ).format(new Date(`${value}Z`));
}

function Users() {
  const [unlocked, setUnlocked] =
    useState(false);

  const [
    accessLoading,
    setAccessLoading,
  ] = useState(true);

  const [
    unlockPassword,
    setUnlockPassword,
  ] = useState("");

  const [
    showUnlockPassword,
    setShowUnlockPassword,
  ] = useState(false);

  const [
    accessExpiresAt,
    setAccessExpiresAt,
  ] = useState(null);

  const [accounts, setAccounts] =
    useState([]);

  const [
    cashierConfigured,
    setCashierConfigured,
  ] = useState(false);

  const [
    adminCnicConfigured,
    setAdminCnicConfigured,
  ] = useState(false);

  const [adminProfile, setAdminProfile] =
    useState({
      fullName: "",
      username: "",
      role: "admin",
      lastLoginAt: "",
    });

  const [
    adminPassword,
    setAdminPassword,
  ] = useState(
    emptyAdminPassword,
  );

  const [
    showAdminPasswords,
    setShowAdminPasswords,
  ] = useState(false);

  const [cashierForm, setCashierForm] =
    useState({
      fullName: "",
      username: "",
      newPassword: "",
      confirmPassword: "",
      isActive: false,
    });

  const [
    showCashierPasswords,
    setShowCashierPasswords,
  ] = useState(false);

  const [loading, setLoading] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  const accessTimeText = useMemo(
    () => {
      if (!accessExpiresAt) {
        return "";
      }

      return new Intl.DateTimeFormat(
        "en-PK",
        {
          hour: "2-digit",
          minute: "2-digit",
        },
      ).format(
        new Date(accessExpiresAt),
      );
    },
    [accessExpiresAt],
  );

  function handleProtectedError(
    protectedError,
  ) {
    const text =
      protectedError instanceof Error
        ? protectedError.message
        : String(protectedError);

    if (
      text.includes(
        "User Management is locked",
      )
    ) {
      setUnlocked(false);
      setAccessExpiresAt(null);
      setUnlockPassword("");
    }

    setError(text);
  }

  async function loadUsers() {
    setLoading(true);
    setError("");

    try {
      const result =
        await window.electronAPI.users.list();

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      const data = result.data;

      const admin =
        data.users.find(
          (user) =>
            user.role === "admin",
        );

      const cashier =
        data.users.find(
          (user) =>
            user.role === "cashier",
        );

      setAccounts(data.users);

      setCashierConfigured(
        data.cashierConfigured,
      );

      setAdminCnicConfigured(
        data.adminCnicConfigured,
      );

      setAdminProfile({
        fullName:
          admin?.fullName || "",
        username:
          admin?.username || "",
        role: "admin",
        lastLoginAt:
          admin?.lastLoginAt || "",
      });

      setCashierForm({
        fullName:
          cashier?.fullName ||
          "Cashier",
        username:
          cashier?.username ||
          "cashier",
        newPassword: "",
        confirmPassword: "",
        isActive:
          cashier?.isActive === 1,
      });
    } catch (loadError) {
      handleProtectedError(
        loadError,
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    async function checkAccess() {
      try {
        const result =
          await window.electronAPI.users.getAccessStatus();

        if (!result.success) {
          throw new Error(
            result.message,
          );
        }

        setUnlocked(
          result.data.unlocked,
        );

        setAccessExpiresAt(
          result.data.expiresAt,
        );

        if (result.data.unlocked) {
          await loadUsers();
        }
      } catch (statusError) {
        setError(
          statusError instanceof Error
            ? statusError.message
            : "Unable to check access.",
        );
      } finally {
        setAccessLoading(false);
      }
    }

    checkAccess();
  }, []);

  async function unlockUsers() {
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const result =
        await window.electronAPI.users.unlock({
          adminPassword:
            unlockPassword,
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setUnlocked(true);

      setAccessExpiresAt(
        result.data.expiresAt,
      );

      setUnlockPassword("");

      setMessage(
        result.data.message,
      );

      await loadUsers();
    } catch (unlockError) {
      setError(
        unlockError instanceof Error
          ? unlockError.message
          : "Unable to unlock User Management.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveAdminProfile() {
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const result =
        await window.electronAPI.users.updateAdminProfile({
          fullName:
            adminProfile.fullName,
          username:
            adminProfile.username,
        });

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setAdminProfile(
        (current) => ({
          ...current,
          ...result.data.profile,
        }),
      );

      setMessage(
        result.data.message,
      );

      await loadUsers();
    } catch (saveError) {
      handleProtectedError(
        saveError,
      );
    } finally {
      setSaving(false);
    }
  }

  async function changeAdminPassword() {
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const result =
        await window.electronAPI.users.changeAdminPassword(
          adminPassword,
        );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setAdminPassword(
        emptyAdminPassword,
      );

      setMessage(
        result.data.message,
      );
    } catch (saveError) {
      handleProtectedError(
        saveError,
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveCashier() {
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const result =
        await window.electronAPI.users.saveCashier(
          cashierForm,
        );

      if (!result.success) {
        throw new Error(
          result.message,
        );
      }

      setCashierConfigured(
        result.data.cashierConfigured,
      );

      setMessage(
        result.data.message,
      );

      await loadUsers();
    } catch (saveError) {
      handleProtectedError(
        saveError,
      );
    } finally {
      setSaving(false);
    }
  }

  const cashier =
    accounts.find(
      (user) =>
        user.role === "cashier",
    );

  if (
    accessLoading ||
    (unlocked && loading)
  ) {
    return (
      <section className="users-loading">
        Loading secure user management...
      </section>
    );
  }

  if (!unlocked) {
    return (
      <section className="users-page users-lock-page">
        <div className="users-lock-card">
          <div className="users-lock-icon">
            <LockKeyhole size={34} />
          </div>

          <p>SECURITY CHECK</p>

          <h1>Unlock User Management</h1>

          <span>
            Enter the current Admin password once.
            After verification, this screen stays
            unlocked for 15 minutes.
          </span>

          {error && (
            <div className="users-message error">
              {error}
            </div>
          )}

          <label>
            <strong>
              Current Admin Password
            </strong>

            <div className="users-password-input">
              <KeyRound size={18} />

              <input
                type={
                  showUnlockPassword
                    ? "text"
                    : "password"
                }
                value={unlockPassword}
                autoComplete="current-password"
                autoFocus
                placeholder="Enter Admin password"
                onChange={(event) =>
                  setUnlockPassword(
                    event.target.value,
                  )
                }
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter"
                  ) {
                    unlockUsers();
                  }
                }}
              />

              <button
                type="button"
                onClick={() =>
                  setShowUnlockPassword(
                    (current) =>
                      !current,
                  )
                }
              >
                {showUnlockPassword ? (
                  <EyeOff size={18} />
                ) : (
                  <Eye size={18} />
                )}
              </button>
            </div>
          </label>

          <button
            type="button"
            className="users-unlock-button"
            disabled={
              saving ||
              !unlockPassword
            }
            onClick={unlockUsers}
          >
            <ShieldCheck size={18} />

            {saving
              ? "Verifying..."
              : "Verify & Open Users"}
          </button>

          <small>
            Cashier cannot open this screen.
          </small>
        </div>
      </section>
    );
  }

  return (
    <section className="users-page">
      <header className="users-header">
        <div>
          <p>ACCOUNT MANAGEMENT</p>
          <h1>Admin & Cashier</h1>
          <span>
            Manage both operational accounts
            from one secure screen.
          </span>
        </div>

        <div className="users-header-badges">
          <div className="users-access-badge">
            <Clock3 size={17} />
            Unlocked until {accessTimeText}
          </div>

          <div className="users-count-badge">
            <UsersRound size={18} />
            2 User Roles
          </div>
        </div>
      </header>

      {message && (
        <div className="users-message success">
          {message}
        </div>
      )}

      {error && (
        <div className="users-message error">
          {error}
        </div>
      )}

      {!adminCnicConfigured && (
        <div className="users-warning">
          Save the Admin recovery CNIC in Settings
          before using Forgot Password.
        </div>
      )}

      <div className="users-grid">
        <section className="user-account-card admin-card">
          <header>
            <div className="user-role-icon">
              <ShieldCheck size={27} />
            </div>

            <div>
              <p>SHOP OWNER</p>
              <h2>Administrator</h2>
            </div>

            <span className="user-status active">
              Active
            </span>
          </header>

          <div className="user-section-title">
            Admin Profile
          </div>

          <div className="user-form-grid">
            <label>
              <span>Full Name</span>

              <input
                value={
                  adminProfile.fullName
                }
                onChange={(event) =>
                  setAdminProfile({
                    ...adminProfile,
                    fullName:
                      event.target.value,
                  })
                }
              />
            </label>

            <label>
              <span>Admin Username</span>

              <input
                value={
                  adminProfile.username
                }
                onChange={(event) =>
                  setAdminProfile({
                    ...adminProfile,
                    username:
                      event.target.value,
                  })
                }
              />
            </label>

            <div className="user-readonly">
              <span>Access</span>
              <strong>
                Complete software access
              </strong>
            </div>

            <div className="user-readonly">
              <span>Last Login</span>
              <strong>
                {formatDate(
                  adminProfile.lastLoginAt,
                )}
              </strong>
            </div>

            <button
              type="button"
              className="user-primary-button wide"
              disabled={saving}
              onClick={saveAdminProfile}
            >
              <Save size={17} />
              Save Admin Profile
            </button>
          </div>

          <div className="user-section-title password-title">
            Change Admin Password
          </div>

          <div className="user-form-grid">
            <label>
              <span>New Password</span>

              <div className="users-password-input">
                <KeyRound size={17} />

                <input
                  type={
                    showAdminPasswords
                      ? "text"
                      : "password"
                  }
                  value={
                    adminPassword.newPassword
                  }
                  placeholder="Minimum 8 characters"
                  autoComplete="new-password"
                  onChange={(event) =>
                    setAdminPassword({
                      ...adminPassword,
                      newPassword:
                        event.target.value,
                    })
                  }
                />
              </div>
            </label>

            <label>
              <span>Confirm Password</span>

              <div className="users-password-input">
                <KeyRound size={17} />

                <input
                  type={
                    showAdminPasswords
                      ? "text"
                      : "password"
                  }
                  value={
                    adminPassword.confirmPassword
                  }
                  autoComplete="new-password"
                  onChange={(event) =>
                    setAdminPassword({
                      ...adminPassword,
                      confirmPassword:
                        event.target.value,
                    })
                  }
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowAdminPasswords(
                      (current) =>
                        !current,
                    )
                  }
                >
                  {showAdminPasswords ? (
                    <EyeOff size={17} />
                  ) : (
                    <Eye size={17} />
                  )}
                </button>
              </div>
            </label>

            <button
              type="button"
              className="user-secondary-button wide"
              disabled={saving}
              onClick={
                changeAdminPassword
              }
            >
              <KeyRound size={17} />
              Change Admin Password
            </button>
          </div>
        </section>

        <section className="user-account-card cashier-card">
          <header>
            <div className="user-role-icon">
              <UserRound size={27} />
            </div>

            <div>
              <p>BILLING STAFF</p>
              <h2>Cashier</h2>
            </div>

            <span
              className={`user-status ${
                cashierForm.isActive
                  ? "active"
                  : "inactive"
              }`}
            >
              {cashierForm.isActive
                ? "Active"
                : "Inactive"}
            </span>
          </header>

          <div className="cashier-password-status">
            <div>
              <BadgeCheck size={19} />

              <div>
                <strong>
                  {cashierConfigured
                    ? "Password is configured"
                    : "Password is not configured"}
                </strong>

                <span>
                  For security, saved passwords are never
                  displayed. Empty password boxes mean
                  â€œkeep the current password.â€
                </span>
              </div>
            </div>

            <span
              className={
                cashierConfigured
                  ? "configured"
                  : "missing"
              }
            >
              {cashierConfigured
                ? "SET"
                : "NOT SET"}
            </span>
          </div>

          <div className="user-form-grid cashier-form">
            <label>
              <span>Cashier Full Name</span>

              <input
                value={
                  cashierForm.fullName
                }
                onChange={(event) =>
                  setCashierForm({
                    ...cashierForm,
                    fullName:
                      event.target.value,
                  })
                }
              />
            </label>

            <label>
              <span>Cashier Username</span>

              <input
                value={
                  cashierForm.username
                }
                onChange={(event) =>
                  setCashierForm({
                    ...cashierForm,
                    username:
                      event.target.value,
                  })
                }
              />
            </label>

            <label>
              <span>
                {cashierConfigured
                  ? "New Cashier Password"
                  : "Initial Cashier Password"}
              </span>

              <div className="users-password-input">
                <KeyRound size={17} />

                <input
                  type={
                    showCashierPasswords
                      ? "text"
                      : "password"
                  }
                  value={
                    cashierForm.newPassword
                  }
                  placeholder={
                    cashierConfigured
                      ? "Leave blank to keep current"
                      : "Minimum 8 characters"
                  }
                  autoComplete="new-password"
                  onChange={(event) =>
                    setCashierForm({
                      ...cashierForm,
                      newPassword:
                        event.target.value,
                    })
                  }
                />
              </div>
            </label>

            <label>
              <span>
                Confirm Cashier Password
              </span>

              <div className="users-password-input">
                <KeyRound size={17} />

                <input
                  type={
                    showCashierPasswords
                      ? "text"
                      : "password"
                  }
                  value={
                    cashierForm.confirmPassword
                  }
                  placeholder={
                    cashierForm.newPassword
                      ? "Re-enter new password"
                      : "Not required when keeping current"
                  }
                  autoComplete="new-password"
                  onChange={(event) =>
                    setCashierForm({
                      ...cashierForm,
                      confirmPassword:
                        event.target.value,
                    })
                  }
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowCashierPasswords(
                      (current) =>
                        !current,
                    )
                  }
                >
                  {showCashierPasswords ? (
                    <EyeOff size={17} />
                  ) : (
                    <Eye size={17} />
                  )}
                </button>
              </div>
            </label>

            <label className="cashier-active-option wide">
              <input
                type="checkbox"
                checked={
                  cashierForm.isActive
                }
                onChange={(event) =>
                  setCashierForm({
                    ...cashierForm,
                    isActive:
                      event.target.checked,
                  })
                }
              />

              <span>
                Allow this Cashier to sign in
              </span>
            </label>

            <div className="cashier-access-note wide">
              <ShieldCheck size={18} />

              <div>
                <strong>
                  Billing-only access
                </strong>

                <span>
                  Cashier can only open Billing / POS,
                  create sales and print receipts.
                  All other pages and backend actions
                  remain blocked.
                </span>
              </div>
            </div>

            <button
              type="button"
              className="user-primary-button wide"
              disabled={saving}
              onClick={saveCashier}
            >
              <Save size={17} />

              {cashierConfigured
                ? "Save Cashier / Change Password"
                : "Create & Enable Cashier"}
            </button>
          </div>

          <footer>
            Current Cashier:
            {" "}
            <strong>
              {cashier?.username ||
                cashierForm.username}
            </strong>
          </footer>
        </section>
      </div>
    </section>
  );
}

export default Users;
