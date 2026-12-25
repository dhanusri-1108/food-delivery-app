import { useState } from "react";
import { apiFetch } from "../api.js";

export default function LoginPage({ onAuthSuccess }) {
  const [role, setRole] = useState("user"); // "user" | "staff"
  const [mode, setMode] = useState("login"); // "login" | "register" (only for user)

  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function switchRole(nextRole) {
    setRole(nextRole);
    setMode("login");
    setError("");
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const trimmedId = id.trim();
    const trimmedName = name.trim();

    if (!trimmedId || !password) {
      setError("Please enter your ID and password.");
      return;
    }

    if (role === "user" && mode === "register" && !trimmedName) {
      setError("Please enter your full name.");
      return;
    }

    setLoading(true);
    try {
      if (role === "user" && mode === "register") {
        const data = await apiFetch("/api/auth/register", {
          method: "POST",
          body: { id: trimmedId, name: trimmedName, password },
        });
        onAuthSuccess(data.token, data.user);
      } else {
        const data = await apiFetch("/api/auth/login", {
          method: "POST",
          body: { id: trimmedId, password, role },
        });
        onAuthSuccess(data.token, data.user);
      }
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  const isRegister = role === "user" && mode === "register";

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-logo" aria-hidden="true">
            <svg viewBox="0 0 36 36" width="24" height="24" fill="none">
              <path
                d="M6 17h24c0 6.8-5.4 12-12 12S6 23.8 6 17Z"
                fill="#ffffff"
              />
              <path
                d="M12 12c0-2 1.5-3 1.5-5M18 12c0-2 1.5-3 1.5-5M24 12c0-2 1.5-3 1.5-5"
                stroke="#ffffff"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div>
            <h1 className="brand-title">TadkaBox</h1>
            <p className="brand-sub">Sign in to continue</p>
          </div>
        </div>

        <div className="role-tabs" role="tablist" aria-label="Select role">
          <button
            type="button"
            role="tab"
            aria-selected={role === "user"}
            className={`role-tab ${role === "user" ? "active" : ""}`}
            onClick={() => switchRole("user")}
          >
            User
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={role === "staff"}
            className={`role-tab ${role === "staff" ? "active" : ""}`}
            onClick={() => switchRole("staff")}
          >
            Staff
          </button>
        </div>

        {role === "user" && (
          <div className="mode-switch">
            <button
              type="button"
              className={`mode-btn ${mode === "login" ? "active" : ""}`}
              onClick={() => switchMode("login")}
            >
              Login
            </button>
            <button
              type="button"
              className={`mode-btn ${mode === "register" ? "active" : ""}`}
              onClick={() => switchMode("register")}
            >
              Register
            </button>
          </div>
        )}

        {role === "staff" && (
          <p className="staff-note">
            Staff portal — sign in with your assigned staff ID and password.
          </p>
        )}

        {error && (
          <div className="status-banner error" role="alert">
            <div>
              <strong>{isRegister ? "Registration failed" : "Login failed"}</strong>
              <p>{error}</p>
            </div>
          </div>
        )}

        <form className="checkout-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="auth-id">
              {role === "staff" ? "Staff ID" : "User ID"}
            </label>
            <input
              id="auth-id"
              type="text"
              placeholder={role === "staff" ? "e.g. staff1" : "e.g. user1"}
              value={id}
              onChange={(e) => setId(e.target.value)}
              disabled={loading}
              autoComplete="username"
              required
            />
          </div>

          {isRegister && (
            <div className="field">
              <label htmlFor="auth-name">Full name</label>
              <input
                id="auth-name"
                type="text"
                placeholder="e.g. Rohan Verma"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={loading}
                autoComplete="name"
                required
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              autoComplete={isRegister ? "new-password" : "current-password"}
              required
            />
          </div>

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? (
              <>
                <span className="spinner light" aria-hidden="true" />
                <span>{isRegister ? "Creating account..." : "Signing in..."}</span>
              </>
            ) : isRegister ? (
              "Create User Account"
            ) : (
              `Sign in as ${role === "staff" ? "Staff" : "User"}`
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
