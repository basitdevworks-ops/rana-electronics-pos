import {
  CalendarDays,
} from "lucide-react";

import "./Topbar.css";

const pageTitles = {
  dashboard: "Dashboard",
  billing: "Billing / POS",
  products: "Products",
  productForm:
    "Add / Edit Product",
  inventory: "Inventory",
  sales: "Sales",
  saleDetails: "Sale Details",
  returns: "Returns",
  returnForm: "Create Return",
  installments: "Installments",
  newInstallmentSale:
    "New Installment Sale",
  installmentCustomerDetails:
    "Installment Customer Details",
  installmentPayment:
    "Add Installment Payment",
  customers: "Customers",
  customerDetails:
    "Customer Details",
  suppliers: "Suppliers",
  supplierDetails:
    "Supplier Details",
  expenses: "Expenses",
  reports: "Reports",
  backup: "Backup",
  users: "Users",
  settings: "Settings",
};

function Topbar({
  activePage,
}) {
  const pageTitle =
    pageTitles[activePage] ??
    "Rana Electronics POS";

  const currentDate =
    new Intl.DateTimeFormat(
      "en-PK",
      {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      },
    ).format(new Date());

  return (
    <header className="topbar">
      <div className="topbar-title">
        <p>
          RANA ELECTRONICS POS
        </p>

        <h1>{pageTitle}</h1>
      </div>

      <div className="topbar-date-only">
        <CalendarDays size={18} />
        <span>{currentDate}</span>
      </div>
    </header>
  );
}

export default Topbar;
