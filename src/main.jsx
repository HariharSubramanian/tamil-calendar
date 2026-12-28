import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import Layout from "./components/Layout";
import LoginPage from "./pages/LoginPage";
import CalendarPage from "./pages/CalendarPage";
import AddReminder from "./pages/AddReminder";
import RemindersList from "./pages/RemindersList";
import SendWish from "./pages/SendWish";
import Settings from "./pages/Settings";
import Privacy from "./pages/Privacy";
import "./theme/appearance";
import "./index.css";

function PrivateRoute({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/" replace />;
}

function AppRoutes() {
  const { user } = useAuth();
  const routes = (
    <Routes>
      <Route
        path="/"
        element={user ? <Navigate to="/calendar" replace /> : <LoginPage />}
      />
      <Route
        path="/calendar"
        element={
          <PrivateRoute>
            <CalendarPage />
          </PrivateRoute>
        }
      />
      <Route
        path="/reminders/add"
        element={
          <PrivateRoute>
            <AddReminder />
          </PrivateRoute>
        }
      />
      <Route
        path="/reminders/list"
        element={
          <PrivateRoute>
            <RemindersList />
          </PrivateRoute>
        }
      />
      <Route
        path="/reminders/wish/:id"
        element={
          <PrivateRoute>
            <SendWish />
          </PrivateRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <PrivateRoute>
            <Settings />
          </PrivateRoute>
        }
      />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
  return user ? <Layout>{routes}</Layout> : routes;
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
