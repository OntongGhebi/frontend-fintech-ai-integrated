import { createBrowserRouter, Navigate } from "react-router-dom";

import { AppLayout } from "../components/layout/AppLayout";
import { ProtectedRoute } from "../components/auth/ProtectedRoute";

import { DashboardPage } from "../pages/DashboardPage";
import { FinancialWellBeingPage } from "../pages/FinancialWellBeingPage";
import { BudgetRecommendationsPage } from "../pages/BudgetRecommendationsPage";
import { LoginPage } from "../pages/LoginPage";
import { RegisterPage } from "../pages/RegisterPage";
import { RegisterSuccessPage } from "../pages/RegisterSuccessPage";
import { VerifyEmailPage } from "../pages/VerifyEmailPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { TransactionsPage } from "../pages/TransactionsPage";
import { TransactionFormPage } from "../pages/TransactionFormPage";
import { TransactionDetailPage } from "../pages/TransactionDetailPage";
import { TransferFormPage } from "../pages/TransferFormPage";
import { EditTransactionPage } from "../pages/EditTransactionPage";
import { AccountsPage } from "../pages/AccountsPage";
import { AccountDetailPage } from "../pages/AccountDetailPage";
import { ReportsPage } from "../pages/ReportsPage";
import { NotificationsPage } from "../pages/NotificationsPage";
import { SubscriptionPage } from "../pages/SubscriptionPage";
import { PlansPage } from "../pages/PlansPage";
import { PaymentsPage } from "../pages/PaymentsPage";
import { IntegrationsPage } from "../pages/IntegrationsPage";
import { SettingsPage } from "../pages/SettingsPage";
import { CategoriesPage } from "../pages/CategoriesPage";
import { BudgetsPage } from "../pages/BudgetsPage";
import { RecurringTransactionsPage } from "../pages/RecurringTransactionsPage";
// import DashboardReferencePrototype from "../pages/prototypes/DashboardReferencePrototype";

export const router = createBrowserRouter([
  {
    path: "/login",
    element: <LoginPage />,
  },
  {
    path: "/register",
    element: <RegisterPage />,
  },
  {
    path: "/register/success",
    element: <RegisterSuccessPage />,
  },
  {
    path: "/verify-email",
    element: <VerifyEmailPage />,
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        // path: "prototype",
        // element: <DashboardReferencePrototype />,

        path: "/",
        element: <AppLayout />,
        children: [
          {
            index: true,
            element: <DashboardPage />,
          },
          {
            path: "financial-well-being",
            element: <FinancialWellBeingPage />,
          },
          {
            path: "budget-recommendations",
            element: <BudgetRecommendationsPage />,
          },
          {
            path: "transactions",
            element: <TransactionsPage />,
          },
          {
            path: "transactions/new",
            element: <TransactionFormPage />,
          },
          {
            path: "transactions/transfer",
            element: <TransferFormPage />,
          },
          {
            path: "transactions/:id/edit",
            element: <EditTransactionPage />,
          },
          {
            path: "transactions/:id",
            element: <TransactionDetailPage />,
          },
          {
            path: "accounts",
            element: <AccountsPage />,
          },
          {
            path: "accounts/:id",
            element: <AccountDetailPage />,
          },
          {
            path: "budgets",
            element: <BudgetsPage />,
          },
          {
            path: "reports",
            element: <ReportsPage />,
          },
          {
            path: "notifications",
            element: <NotificationsPage />,
          },
          {
            path: "recurring-transactions",
            element: <RecurringTransactionsPage />,
          },
          {
            path: "plans",
            element: <PlansPage />,
          },
          {
            path: "subscription",
            element: <SubscriptionPage />,
          },
          {
            path: "payments",
            element: <PaymentsPage />,
          },
          {
            path: "integrations",
            element: <IntegrationsPage />,
          },
          {
            path: "settings",
            element: <Navigate to="/profile" replace />,
          },
          {
            path: "profile",
            element: <SettingsPage />,
          },
          {
            path: "change-password",
            element: <SettingsPage />,
          },
          {
            path: "preferences",
            element: <SettingsPage />,
          },
          {
            path: "categories",
            element: <CategoriesPage />,
          },
        ],
      },
    ],
  },
  {
    path: "*",
    element: <NotFoundPage />,
  },
]);
