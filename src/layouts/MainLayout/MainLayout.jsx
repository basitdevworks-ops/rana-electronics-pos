import {
  useState,
} from "react";

import Sidebar from "../../components/Sidebar/Sidebar";
import Topbar from "../../components/Topbar/Topbar";

import "./MainLayout.css";

function MainLayout({
  activePage,
  currentUser,
  onPageChange,
  onLogout,
  children,
}) {
  const [
    sidebarCollapsed,
    setSidebarCollapsed,
  ] = useState(false);

  return (
    <div
      className={`app-shell ${
        sidebarCollapsed
          ? "sidebar-collapsed"
          : ""
      }`}
    >
      <Sidebar
        activePage={activePage}
        currentUser={currentUser}
        collapsed={sidebarCollapsed}
        onPageChange={onPageChange}
        onLogout={onLogout}
        onToggle={() =>
          setSidebarCollapsed(
            (current) =>
              !current,
          )
        }
      />

      <section className="app-workspace">
        <Topbar
          activePage={activePage}
          currentUser={currentUser}
        />

        <main className="app-content">
          {children}
        </main>
      </section>
    </div>
  );
}

export default MainLayout;
