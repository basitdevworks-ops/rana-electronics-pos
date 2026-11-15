import {
  useEffect,
  useState,
} from "react";

import "./styles/theme.css";

import FirstTimeSetup from "./pages/FirstTimeSetup/FirstTimeSetup";
import Login from "./pages/Login/Login";
import MainLayout from "./layouts/MainLayout/MainLayout";

import Dashboard from "./pages/Dashboard/Dashboard";
import Purchases from "./pages/Purchases/Purchases";
import PurchaseForm from "./pages/PurchaseForm/PurchaseForm";
import Billing from "./pages/Billing/Billing";
import Products from "./pages/Products/Products";
import ProductForm from "./pages/ProductForm/ProductForm";
import Inventory from "./pages/Inventory/Inventory";
import Sales from "./pages/Sales/Sales";
import SaleDetails from "./pages/SaleDetails/SaleDetails";
import Returns from "./pages/Returns/Returns";
import ReturnForm from "./pages/ReturnForm/ReturnForm";
import Installments from "./pages/Installments/Installments";
import NewInstallmentSale from "./pages/NewInstallmentSale/NewInstallmentSale";
import InstallmentCustomerDetails from "./pages/InstallmentCustomerDetails/InstallmentCustomerDetails";
import InstallmentPayment from "./pages/InstallmentPayment/InstallmentPayment";
import Customers from "./pages/Customers/Customers";
import CustomerDetails from "./pages/CustomerDetails/CustomerDetails";
import Suppliers from "./pages/Suppliers/Suppliers";
import SupplierDetails from "./pages/SupplierDetails/SupplierDetails";
import Expenses from "./pages/Expenses/Expenses";
import Reports from "./pages/Reports/Reports";
import Backup from "./pages/Backup/Backup";
import Users from "./pages/Users/Users";
import Settings from "./pages/Settings/Settings";
import NotFound from "./pages/NotFound/NotFound";

const pageComponents = {
  dashboard: Dashboard,
  purchaseForm: PurchaseForm,
  purchases: Purchases,
  billing: Billing,
  products: Products,
  productForm: ProductForm,
  inventory: Inventory,
  sales: Sales,
  saleDetails: SaleDetails,
  returns: Returns,
  returnForm: ReturnForm,
  installments: Installments,
  newInstallmentSale: NewInstallmentSale,
  installmentCustomerDetails:
    InstallmentCustomerDetails,
  installmentPayment:
    InstallmentPayment,
  customers: Customers,
  customerDetails: CustomerDetails,
  suppliers: Suppliers,
  supplierDetails: SupplierDetails,
  expenses: Expenses,
  reports: Reports,
  backup: Backup,
  users: Users,
  settings: Settings,
  notFound: NotFound,
};

function App() {
  // RANA_FIRST_TIME_SETUP_STATE
  const [setupLoading, setSetupLoading] =
    useState(true);

  const [setupRequired, setSetupRequired] =
    useState(false);

  useEffect(() => {
    let active = true;

    async function checkFirstTimeSetup() {
      try {
        const result =
          await window.electronAPI?.setup?.getStatus();

        if (active) {
          setSetupRequired(
            Boolean(result?.required),
          );
        }
      } catch {
        if (active) {
          setSetupRequired(false);
        }
      } finally {
        if (active) {
          setSetupLoading(false);
        }
      }
    }

    checkFirstTimeSetup();

    return () => {
      active = false;
    };
  }, []);

  const [currentUser, setCurrentUser] =
    useState(null);

  const [
    sessionLoading,
    setSessionLoading,
  ] = useState(true);

  const [activePage, setActivePage] =
    useState("dashboard");

  const [pageContext, setPageContext] =
    useState({});

  useEffect(() => {
    async function restoreSession() {
      try {
        const session =
          await window.electronAPI?.auth?.getSession();

        if (
          session?.isAuthenticated &&
          session?.user
        ) {
          setCurrentUser(
            session.user,
          );

          setActivePage(
            session.user.role === "cashier"
              ? "billing"
              : "dashboard",
          );
        }
      } finally {
        setSessionLoading(false);
      }
    }

    restoreSession();
  }, []);

  function navigate(
    page,
    context = {},
  ) {
    if (
      currentUser?.role ===
      "cashier"
    ) {
      setPageContext({});
      setActivePage("billing");
      return;
    }

    setPageContext(context);
    setActivePage(page);
  }

  // RANA_FIRST_TIME_SETUP_GATE
  if (setupLoading) {
    return (
      <main
        style={{
          display: "grid",
          minHeight: "100vh",
          placeItems: "center",
          color: "#7b8598",
          background: "#f3f5f9",
        }}
      >
        Checking first-time setup...
      </main>
    );
  }

  if (setupRequired) {
    return (
      <FirstTimeSetup
        onComplete={() => {
          setSetupRequired(false);
          setCurrentUser(null);
          if (typeof setSessionLoading === "function") {
            setSessionLoading(false);
          }
        }}
      />
    );
  }

  if (sessionLoading) {
    return (
      <main
        style={{
          display: "grid",
          minHeight: "100vh",
          placeItems: "center",
          color: "#7b8598",
          background: "#f3f5f9",
        }}
      >
        Loading secure session...
      </main>
    );
  }

  if (!currentUser) {
    return (
      <Login
        onLogin={(user) => {
          setCurrentUser(user);
          setPageContext({});
          setActivePage(
            user.role === "cashier"
              ? "billing"
              : "dashboard",
          );
        }}
      />
    );
  }

  const effectivePage =
    currentUser.role === "cashier"
      ? "billing"
      : activePage;

  const ActivePage =
    pageComponents[effectivePage] ??
    NotFound;

  async function handleLogout() {
    await window.electronAPI?.auth?.logout();

    setCurrentUser(null);
    setPageContext({});
    setActivePage("dashboard");
  }

  return (
    <MainLayout
      activePage={effectivePage}
      currentUser={currentUser}
      onPageChange={(page) =>
        navigate(page)
      }
      onLogout={handleLogout}
    >
      <ActivePage
        onNavigate={navigate}
        pageContext={pageContext}
        currentUser={currentUser}
      />
    </MainLayout>
  );
}

export default App;

