import {
  Boxes,
  ChartNoAxesCombined,
  CircleDollarSign,
  CloudCog,
  LayoutDashboard,
  LogOut,
  PackageSearch,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  RotateCcw,
  Settings,
  ShoppingCart,
  Truck,
  UserCog,
  UsersRound,
  WalletCards,
  Zap,
} from "lucide-react";

import "./Sidebar.css";

const managementLinks = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    id: "billing",
    label: "Billing / POS",
    icon: ShoppingCart,
  },
  {
    id: "products",
    label: "Products",
    icon: PackageSearch,
  },
  {
    id: "inventory",
    label: "Inventory",
    icon: Boxes,
  },
  {
    id: "sales",
    label: "Sales",
    icon: ReceiptText,
  },
  {
    id: "returns",
    label: "Returns",
    icon: RotateCcw,
  },
  {
    id: "installments",
    label: "Installments",
    icon: CircleDollarSign,
  },
  {
    id: "customers",
    label: "Customers",
    icon: UsersRound,
  },
  
  {
    id: "suppliers",
    label: "Suppliers",
    icon: Truck,
  },
  {
    id: "expenses",
    label: "Expenses",
    icon: WalletCards,
  },
  {
    id: "reports",
    label: "Reports",
    icon: ChartNoAxesCombined,
  },
];

const systemLinks = [
  {
    id: "backup",
    label: "Backup",
    icon: CloudCog,
  },
  {
    id: "users",
    label: "Users",
    icon: UserCog,
  },
  {
    id: "settings",
    label: "Settings",
    icon: Settings,
  },
];

const parentPages = {
  productForm: "products",
  saleDetails: "sales",
  returnForm: "returns",
  newInstallmentSale:
    "installments",
  installmentCustomerDetails:
    "installments",
  installmentPayment:
    "installments",
  customerDetails: "customers",
  supplierDetails: "suppliers",
};

function getInitials(name) {
  const words =
    String(name || "User")
      .trim()
      .split(/\s+/)
      .filter(Boolean);

  return words
    .slice(0, 2)
    .map((word) =>
      word[0].toUpperCase(),
    )
    .join("");
}

function SidebarLink({
  item,
  selectedPage,
  collapsed,
  onPageChange,
}) {
  const Icon = item.icon;

  const isActive =
    selectedPage === item.id;

  return (
    <button
      type="button"
      title={
        collapsed
          ? item.label
          : undefined
      }
      className={`sidebar-link${
        isActive
          ? " active"
          : ""
      }`}
      onClick={() =>
        onPageChange(item.id)
      }
    >
      <Icon
        size={20}
        strokeWidth={1.9}
      />

      <span>{item.label}</span>
    </button>
  );
}

function Sidebar({
  activePage,
  currentUser,
  collapsed,
  onPageChange,
  onLogout,
  onToggle,
}) {
  const selectedPage =
    parentPages[activePage] ??
    activePage;

  const isCashier =
    currentUser?.role ===
    "cashier";

  const visibleManagement =
    isCashier
      ? managementLinks.filter(
          (item) =>
            item.id === "billing",
        )
      : managementLinks;

  const visibleSystem =
    isCashier
      ? []
      : systemLinks;

  return (
    <aside
      className={`sidebar${
        collapsed
          ? " is-collapsed"
          : ""
      }`}
    >
      <header className="sidebar-header">
        <div className="sidebar-brand">
          <div className="sidebar-logo">
            <Zap
              size={25}
              strokeWidth={2.2}
            />
          </div>

          <div className="sidebar-brand-text">
            <strong>
              Rana Electronics
            </strong>

            <span>
              {isCashier
                ? "Cashier POS"
                : "Point of Sale"}
            </span>
          </div>
        </div>

        <button
          type="button"
          className="sidebar-toggle"
          onClick={onToggle}
          aria-label={
            collapsed
              ? "Expand sidebar"
              : "Collapse sidebar"
          }
        >
          {collapsed ? (
            <PanelLeftOpen size={19} />
          ) : (
            <PanelLeftClose size={19} />
          )}
        </button>
      </header>

      <nav className="sidebar-navigation">
        <p className="sidebar-section-title">
          {isCashier
            ? "Cashier Access"
            : "Management"}
        </p>

        <div className="sidebar-link-group">
          {visibleManagement.map(
            (item) => (
              <SidebarLink
                key={item.id}
                item={item}
                selectedPage={
                  selectedPage
                }
                collapsed={collapsed}
                onPageChange={
                  onPageChange
                }
              />
            ),
          )}
        </div>

        {visibleSystem.length > 0 && (
          <>
            <p className="sidebar-section-title system-title">
              System
            </p>

            <div className="sidebar-link-group">
              {visibleSystem.map(
                (item) => (
                  <SidebarLink
                    key={item.id}
                    item={item}
                    selectedPage={
                      selectedPage
                    }
                    collapsed={
                      collapsed
                    }
                    onPageChange={
                      onPageChange
                    }
                  />
                ),
              )}
            </div>
          </>
        )}
      </nav>

      <footer className="sidebar-footer">
        <div className="sidebar-user-avatar">
          {getInitials(
            currentUser?.fullName,
          )}
        </div>

        <div className="sidebar-user-details">
          <strong>
            {currentUser?.fullName ||
              "User"}
          </strong>

          <span>
            {isCashier
              ? "Cashier"
              : "System Admin"}
          </span>
        </div>

        <button
          type="button"
          className="sidebar-logout-button"
          onClick={onLogout}
          title="Logout"
          aria-label="Logout"
        >
          <LogOut size={18} />
        </button>
      </footer>
    </aside>
  );
}

export default Sidebar;
