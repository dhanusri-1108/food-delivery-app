import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "./api.js";
import LoginPage from "./components/LoginPage.jsx";
import UserView from "./components/UserView.jsx";
import StaffDashboard from "./components/StaffDashboard.jsx";

const TOKEN_KEY = "tadkabox_token";
const USER_KEY = "tadkabox_user";

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || "");
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(USER_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [checkingAuth, setCheckingAuth] = useState(Boolean(token));

  const handleLogout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken("");
    setUser(null);
  }, []);

  const handleAuthSuccess = useCallback((nextToken, nextUser) => {
    localStorage.setItem(TOKEN_KEY, nextToken);
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  useEffect(() => {
    if (!token) {
      setCheckingAuth(false);
      return;
    }

    let cancelled = false;
    apiFetch("/api/auth/me", { token })
      .then((data) => {
        if (!cancelled && data?.user) {
          setUser(data.user);
          localStorage.setItem(USER_KEY, JSON.stringify(data.user));
        }
      })
      .catch(() => {
        if (!cancelled) {
          handleLogout();
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCheckingAuth(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, handleLogout]);

  if (checkingAuth) {
    return (
      <div className="auth-page">
        <div className="status-banner loading" role="status">
          <span className="spinner" aria-hidden="true" />
          <span>Checking session...</span>
        </div>
      </div>
    );
  }

  if (!token || !user) {
    return <LoginPage onAuthSuccess={handleAuthSuccess} />;
  }

  if (user.role === "staff") {
    return (
      <StaffDashboard
        token={token}
        user={user}
        onLogout={handleLogout}
        onUnauthorized={handleLogout}
      />
    );
  }

  return (
    <UserView
      token={token}
      user={user}
      onLogout={handleLogout}
      onUnauthorized={handleLogout}
    />
  );
}
