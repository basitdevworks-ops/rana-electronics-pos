import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Cloud,
  CloudOff,
  Download,
  FolderOpen,
  HardDrive,
  Link2,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  Unplug,
  UploadCloud,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
} from "react";
import "./Backup.css";

const initialStatus = {
  configured: false,
  connected: false,
  connectedEmail: "",
  autoBackupEnabled: true,
  dailyTime: "22:00",
  retentionCount: 30,
  localBackupFolder: "",
  databasePath: "",
  databaseSizeText: "-",
  lastLocalBackupAt: "",
  lastLocalBackupPath: "",
  lastDriveBackupAt: "",
  lastDriveBackupName: "",
  lastError: "",
};

function formatDate(value) {
  if (!value) {
    return "Never";
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat(
    "en-PK",
    {
      dateStyle: "medium",
      timeStyle: "short",
    },
  ).format(parsed);
}

function formatTime(value) {
  const [hoursText, minutes = "00"] =
    String(value || "22:00").split(":");
  const hours = Number(hoursText);

  if (!Number.isFinite(hours)) {
    return value || "10:00 PM";
  }

  const suffix = hours >= 12 ? "PM" : "AM";
  const twelveHour = hours % 12 || 12;

  return `${twelveHour}:${minutes} ${suffix}`;
}

function Backup() {
  const api = window.ranaBackupAPI;

  const [status, setStatus] =
    useState(initialStatus);
  const [admin, setAdmin] = useState({
    adminUsername: "",
    adminPassword: "",
  });
  const [verified, setVerified] =
    useState(false);
  const [schedule, setSchedule] =
    useState({
      enabled: true,
      dailyTime: "22:00",
    });
const [driveBackups, setDriveBackups] =
    useState([]);
  const [loading, setLoading] =
    useState(false);
  const [message, setMessage] =
    useState("");
  const [error, setError] =
    useState("");
  const [showAdvanced, setShowAdvanced] =
    useState(false);
  const [showDriveList, setShowDriveList] =
    useState(false);

  const protectionText = useMemo(() => {
    if (
      status.connected &&
      status.autoBackupEnabled
    ) {
      return "Local + Google Drive";
    }

    if (status.autoBackupEnabled) {
      return "Automatic Local Backup";
    }

    return "Manual Backup Only";
  }, [
    status.autoBackupEnabled,
    status.connected,
  ]);

  const isProtected =
    status.autoBackupEnabled ||
    Boolean(status.lastLocalBackupAt);

  function credentials() {
    return {
      adminUsername:
        admin.adminUsername.trim(),
      adminPassword:
        admin.adminPassword,
    };
  }

  function clearAlerts() {
    setMessage("");
    setError("");
  }

  async function runAction(action) {
    clearAlerts();
    setLoading(true);

    try {
      const result = await action();

      if (!result?.ok) {
        if (!result?.cancelled) {
          setError(
            result?.message ||
              "Backup action failed.",
          );
        }

        return result;
      }

      if (result.message) {
        setMessage(
          [result.message, result.warning]
            .filter(Boolean)
            .join("\n"),
        );
      }

      return result;
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Backup action failed.",
      );

      return null;
    } finally {
      setLoading(false);
    }
  }

  async function loadStatus() {
    if (!api?.getStatus) {
      setError(
        "Backup service is unavailable. Restart the app.",
      );
      return;
    }

    const result = await runAction(
      () => api.getStatus(),
    );

    if (!result?.ok) {
      return;
    }

    setStatus({
      ...initialStatus,
      ...result,
    });

    setSchedule({
      enabled:
        Boolean(result.autoBackupEnabled),
      dailyTime:
        result.dailyTime || "22:00",
    });
  }

  useEffect(() => {
    loadStatus();

    const timer = setInterval(
      loadStatus,
      60_000,
    );

    return () => clearInterval(timer);
  }, []);

  async function verifyAdmin() {
    const result = await runAction(
      () => api.verifyAdmin(credentials()),
    );

    if (!result?.ok) {
      setVerified(false);
      return;
    }

    setVerified(true);
    setMessage(
      `Verified: ${result.fullName || result.username}`,
    );
  }

  async function saveSchedule() {
    const result = await runAction(
      () =>
        api.configureAuto({
          ...credentials(),
          enabled: schedule.enabled,
          dailyTime: schedule.dailyTime,
        }),
    );

    if (result?.ok) {
      await loadStatus();
    }
  }

  async function connectGoogleDrive() {
    const result = await runAction(
      () => api.connect(credentials()),
    );

    if (result?.ok) {
      await loadStatus();
    }
  }

  async function disconnectGoogleDrive() {
    const createFinalBackup = window.confirm(
      "Create one final backup before disconnecting Gmail?\n\nOK: save locally and upload to Google Drive.\nCancel: continue without creating a backup.",
    );

    if (createFinalBackup) {
      const backupResult = await runAction(
        () => api.backupNow(credentials()),
      );

      if (!backupResult?.ok) {
        return;
      }

      if (backupResult.warning) {
        const disconnectAfterWarning = window.confirm(
          `${backupResult.warning}\n\nThe local backup is safe. Disconnect Gmail anyway?`,
        );

        if (!disconnectAfterWarning) {
          await loadStatus();
          return;
        }
      }
    } else {
      const disconnectWithoutBackup = window.confirm(
        "Disconnect Gmail without creating a final backup? Local automatic backups will continue.",
      );

      if (!disconnectWithoutBackup) {
        return;
      }
    }

    const result = await runAction(
      () => api.disconnect(credentials()),
    );

    if (result?.ok) {
      setDriveBackups([]);
      setShowDriveList(false);
      await loadStatus();
    }
  }

  async function backupNow() {
    const result = await runAction(
      () => api.backupNow(credentials()),
    );

    if (result?.ok) {
      await loadStatus();
    }
  }

  async function saveLocalBackup() {
    const result = await runAction(
      () => api.manualLocal(credentials()),
    );

    if (result?.ok) {
      await loadStatus();
    }
  }

  async function restoreLocalBackup() {
    const first = window.confirm(
      "Open the automatic backup folder and restore a local backup? Select the latest .db file by checking its date. The current database will first be saved as an emergency backup.",
    );

    if (!first) {
      return;
    }

    const final = window.confirm(
      "Final confirmation: replace current data and restart Rana Electronics POS?",
    );

    if (!final) {
      return;
    }

    await runAction(
      () => api.restoreLocal(credentials()),
    );
  }

  async function refreshDriveBackups() {
    if (!status.connected) {
      return;
    }

    const result = await runAction(
      () => api.listDrive(credentials()),
    );

    if (result?.ok) {
      setDriveBackups(
        result.backups || [],
      );
      setShowDriveList(true);
    }
  }

  async function restoreDriveBackup(backup) {
    const first = window.confirm(
      `Restore ${backup.name} from Google Drive? The current database will first be saved as an emergency backup.`,
    );

    if (!first) {
      return;
    }

    const final = window.confirm(
      "Final confirmation: replace current data and restart Rana Electronics POS?",
    );

    if (!final) {
      return;
    }

    await runAction(
      () =>
        api.restoreDrive({
          ...credentials(),
          fileId: backup.id,
          fileName: backup.name,
        }),
    );
  }

  async function openLocalFolder() {
    await runAction(
      () => api.openLocalFolder(),
    );
  }

  return (
    <section className="backup-page">
      <header className="backup-hero">
        <div>
          <p>SECURE BACKUP</p>
          <h1>Backup & Recovery</h1>
          <span>
            Your shop data is saved locally and can also be protected on Google Drive.
          </span>
        </div>

        <div className="backup-hero-actions">
          <span
            className={
              isProtected
                ? "backup-protected-badge"
                : "backup-warning-badge"
            }
          >
            {isProtected
              ? "Your Data Is Protected"
              : "Backup Needs Attention"}
          </span>

          <button
            type="button"
            className="backup-refresh-button"
            disabled={loading}
            onClick={loadStatus}
          >
            <RefreshCw size={17} />
            Refresh
          </button>
        </div>
      </header>

      {message && (
        <div className="backup-alert success">
          <CheckCircle2 size={19} />
          <span>{message}</span>
        </div>
      )}

      {(error || status.lastError) && (
        <div className="backup-alert error">
          <AlertTriangle size={19} />
          <span>{error || status.lastError}</span>
        </div>
      )}

      <div className="backup-status-grid">
        <article>
          {status.connected ? (
            <Cloud size={22} />
          ) : (
            <CloudOff size={22} />
          )}
          <div>
            <span>Google Account</span>
            <strong>
              {status.connectedEmail ||
                "Not Connected"}
            </strong>
          </div>
        </article>

        <article>
          <HardDrive size={22} />
          <div>
            <span>Last Successful Backup</span>
            <strong>
              {formatDate(
                status.lastDriveBackupAt ||
                  status.lastLocalBackupAt,
              )}
            </strong>
          </div>
        </article>

        <article>
          <Clock3 size={22} />
          <div>
            <span>Automatic Backup</span>
            <strong>
              {status.autoBackupEnabled
                ? `Every day at ${formatTime(status.dailyTime)}`
                : "Disabled"}
            </strong>
          </div>
        </article>

        <article>
          <ShieldCheck size={22} />
          <div>
            <span>Protection</span>
            <strong>{protectionText}</strong>
          </div>
        </article>
      </div>

      <section className="backup-card backup-admin-card">
        <div className="backup-card-heading">
          <LockKeyhole size={21} />
          <div>
            <h2>Admin Verification</h2>
            <p>
              Verify once to change backup settings, connect Gmail or restore data.
            </p>
          </div>
          <span
            className={
              verified
                ? "backup-verified-badge"
                : "backup-locked-badge"
            }
          >
            {verified ? "Admin Verified" : "Locked"}
          </span>
        </div>

        <div className="backup-admin-form">
          <label>
            <span>Admin Username</span>
            <input
              value={admin.adminUsername}
              placeholder="Enter Admin username"
              onChange={(event) => {
                setVerified(false);
                setAdmin((current) => ({
                  ...current,
                  adminUsername:
                    event.target.value,
                }));
              }}
            />
          </label>

          <label>
            <span>Admin Password</span>
            <input
              type="password"
              value={admin.adminPassword}
              placeholder="Enter Admin password"
              onChange={(event) => {
                setVerified(false);
                setAdmin((current) => ({
                  ...current,
                  adminPassword:
                    event.target.value,
                }));
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  verifyAdmin();
                }
              }}
            />
          </label>

          <button
            type="button"
            className="backup-primary-button"
            disabled={
              loading ||
              !admin.adminUsername.trim() ||
              !admin.adminPassword
            }
            onClick={verifyAdmin}
          >
            {loading ? (
              <LoaderCircle
                className="backup-spinner"
                size={18}
              />
            ) : (
              <ShieldCheck size={18} />
            )}
            {verified ? "Admin Verified" : "Verify Admin"}
          </button>
        </div>
      </section>

      <section className="backup-card backup-schedule-card">
        <div className="backup-card-heading">
          <Clock3 size={21} />
          <div>
            <h2>Automatic Daily Backup</h2>
            <p>
              If the computer is off at backup time, the missed backup is created when the POS opens again.
            </p>
          </div>
          <label className="backup-enable-switch">
            <input
              type="checkbox"
              checked={schedule.enabled}
              disabled={!verified || loading}
              onChange={(event) =>
                setSchedule((current) => ({
                  ...current,
                  enabled:
                    event.target.checked,
                }))
              }
            />
            <span>
              {schedule.enabled
                ? "Enabled"
                : "Disabled"}
            </span>
          </label>
        </div>

        <div className="backup-schedule-row">
          <label>
            <span>Daily Backup Time</span>
            <input
              type="time"
              value={schedule.dailyTime}
              disabled={!verified || loading}
              onChange={(event) =>
                setSchedule((current) => ({
                  ...current,
                  dailyTime:
                    event.target.value,
                }))
              }
            />
          </label>

          <button
            type="button"
            className="backup-primary-button"
            disabled={!verified || loading}
            onClick={saveSchedule}
          >
            <Save size={18} />
            Save Backup Schedule
          </button>
        </div>
      </section>

      <section className="backup-action-bar">
        <button
          type="button"
          className="backup-main-action"
          disabled={!verified || loading}
          onClick={backupNow}
        >
          <UploadCloud size={20} />
          Backup Now
        </button>

        <button
          type="button"
          className="backup-secondary-action"
          disabled={
            !verified ||
            loading ||
            !status.connected
          }
          onClick={refreshDriveBackups}
        >
          <Cloud size={20} />
          View Drive Backups
        </button>

        <button
          type="button"
          className="backup-secondary-action"
          disabled={!verified || loading}
          onClick={restoreLocalBackup}
        >
          <Download size={20} />
          Restore from Local Backup
        </button>

        <button
          type="button"
          className="backup-secondary-action"
          disabled={!verified || loading}
          onClick={() =>
            setShowAdvanced((current) =>
              !current,
            )
          }
        >
          <Settings2 size={20} />
          {showAdvanced
            ? "Hide Advanced Options"
            : "Show Advanced Options"}
        </button>
      </section>

      <p className="backup-now-note">
        Backup Now always creates a local backup. When Gmail is connected, the same backup is also uploaded to Google Drive.
      </p>

      {showAdvanced && (
        <section className="backup-card backup-advanced-card">
          <div className="backup-card-heading">
            <Settings2 size={21} />
            <div>
              <h2>Advanced Options</h2>
              <p>
                Gmail connection, local folder and manual backup controls.
              </p>
            </div>
          </div>

          <div className="backup-advanced-grid">
            <article className="backup-advanced-panel">
              <div className="backup-panel-title">
                <Cloud size={20} />
                <div>
                  <h3>Google Drive</h3>
                  <p>
                    {status.connected
                      ? `Connected to ${status.connectedEmail}`
                      : "Connect a Gmail account for cloud protection."}
                  </p>
                </div>
              </div>
              <div className="backup-setup-saved backup-google-ready">
                <ShieldCheck size={18} />
                <div>
                  <strong>
                  {status.connected
                    ? "Google Drive Connected"
                    : "Google Drive is ready"}
                </strong>
                  <span>
                    Click Connect Gmail and choose the shop Google account.
                  </span>
                </div>
              </div>

              <div className="backup-drive-actions">
                <button
                  type="button"
                  className="backup-primary-button"
                  disabled={
                    !verified ||
                    loading ||
                    status.connected
                  }
                  onClick={connectGoogleDrive}
                >
                  <Link2 size={18} />
                  Connect Gmail
                </button>

                <button
                  type="button"
                  className="backup-secondary-button"
                  disabled={
                    !verified ||
                    loading ||
                    !status.connected
                  }
                  onClick={disconnectGoogleDrive}
                >
                  <Unplug size={18} />
                  Disconnect Gmail
                </button>
              </div>
            </article>

            <article className="backup-advanced-panel">
              <div className="backup-panel-title">
                <HardDrive size={20} />
                <div>
                  <h3>Local Backup</h3>
                  <p>
                    Local backup continues even when Gmail is not connected.
                  </p>
                </div>
              </div>

              <div className="backup-folder-strip">
                <div>
                  <span>Automatic Backup Folder</span>
                  <strong>
                    {status.localBackupFolder || "Loading..."}
                  </strong>
                </div>
              </div>

              <div className="backup-drive-actions">
                <button
                  type="button"
                  className="backup-primary-button"
                  disabled={!verified || loading}
                  onClick={saveLocalBackup}
                >
                  <HardDrive size={18} />
                  Save Local Copy
                </button>

                <button
                  type="button"
                  className="backup-secondary-button"
                  disabled={loading}
                  onClick={openLocalFolder}
                >
                  <FolderOpen size={18} />
                  Open Backup Folder
                </button>
              </div>

              <p className="backup-retention-note">
                The latest {status.retentionCount || 30} automatic backups are kept. Older copies are removed automatically.
              </p>
            </article>
          </div>
        </section>
      )}

      {showDriveList && status.connected && (
        <section className="backup-card">
          <div className="backup-card-heading">
            <Cloud size={21} />
            <div>
              <h2>Google Drive Backups</h2>
              <p>
                Choose a backup only after checking its date.
              </p>
            </div>
            <button
              type="button"
              className="backup-secondary-button"
              disabled={!verified || loading}
              onClick={refreshDriveBackups}
            >
              <RefreshCw size={17} />
              Refresh List
            </button>
          </div>

          <div className="backup-drive-list">
            {!driveBackups.length ? (
              <div className="backup-empty-state">
                <Cloud size={30} />
                <strong>No Drive backups found</strong>
                <span>
                  Create a backup first, then refresh this list.
                </span>
              </div>
            ) : (
              driveBackups.map((backup) => (
                <article
                  key={backup.id}
                  className="backup-drive-row"
                >
                  <div>
                    <strong>{backup.name}</strong>
                    <span>
                      {formatDate(backup.createdAt)} · {backup.sizeText}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="backup-danger-button"
                    disabled={!verified || loading}
                    onClick={() =>
                      restoreDriveBackup(backup)
                    }
                  >
                    <Download size={17} />
                    Restore
                  </button>
                </article>
              ))
            )}
          </div>
        </section>
      )}

      <footer className="backup-page-footer">
        <HardDrive size={17} />
        <span>
          Database: {status.databasePath || "Loading..."} ({status.databaseSizeText || "-"})
        </span>
      </footer>
    </section>
  );
}

export default Backup;
