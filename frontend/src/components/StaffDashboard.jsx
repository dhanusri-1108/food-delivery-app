import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch, formatPrice, formatTime, resolveImageUrl } from "../api.js";

const EMPTY_FORM = {
  name: "",
  price: "",
  category: "Main Course",
  rating: "4.5",
  image: "",
};

export default function StaffDashboard({ token, user, onLogout, onUnauthorized }) {
  const [activeTab, setActiveTab] = useState("dashboard"); // "dashboard" | "menu"

  const [summary, setSummary] = useState({
    totalSales: 0,
    totalOrders: 0,
    totalItemsSold: 0,
    orders: [],
    itemDemand: [],
  });
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const [foods, setFoods] = useState([]);
  const [loadingFoods, setLoadingFoods] = useState(true);
  const [foodError, setFoodError] = useState("");
  const [foodSuccess, setFoodSuccess] = useState("");

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [savingFood, setSavingFood] = useState(false);

  const fetchSummary = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingSummary(true);
      setSummaryError("");
      try {
        const data = await apiFetch("/api/staff/summary", { token });
        setSummary(data);
        setLastUpdated(new Date());
      } catch (err) {
        if (err.status === 401) {
          onUnauthorized();
          return;
        }
        setSummaryError(err.message);
      } finally {
        if (!silent) setLoadingSummary(false);
      }
    },
    [token, onUnauthorized]
  );

  const fetchFoods = useCallback(async () => {
    setLoadingFoods(true);
    setFoodError("");
    try {
      const data = await apiFetch("/api/foods", { token });
      setFoods(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
        return;
      }
      setFoodError(err.message);
    } finally {
      setLoadingFoods(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    fetchSummary(false);
    fetchFoods();
  }, [fetchSummary, fetchFoods]);

  // Auto-refresh staff dashboard every 4 seconds
  useEffect(() => {
    if (activeTab !== "dashboard") return;
    const timer = setInterval(() => {
      fetchSummary(true);
    }, 4000);
    return () => clearInterval(timer);
  }, [activeTab, fetchSummary]);

  const maxDemandQty = useMemo(() => {
    const first = summary.itemDemand?.[0]?.quantitySold || 0;
    return first > 0 ? first : 1;
  }, [summary.itemDemand]);

  function startEdit(food) {
    setEditingId(food.id);
    setFoodError("");
    setFoodSuccess("");
    setForm({
      name: food.name,
      price: String(food.price),
      category: food.category,
      rating: String(food.rating ?? 4.5),
      image: food.image || "",
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFoodError("");
  }

  async function handleSaveFood(event) {
    event.preventDefault();
    setFoodError("");
    setFoodSuccess("");
    setSavingFood(true);

    const payload = {
      name: form.name.trim(),
      price: Number(form.price),
      category: form.category.trim(),
      rating: form.rating !== "" ? Number(form.rating) : 4.5,
      ...(form.image.trim() ? { image: form.image.trim() } : {}),
    };

    try {
      if (editingId) {
        const updated = await apiFetch(`/api/foods/${editingId}`, {
          token,
          method: "PUT",
          body: payload,
        });
        setFoods((prev) =>
          prev.map((f) => (f.id === editingId ? updated : f))
        );
        setFoodSuccess(`Updated "${updated.name}".`);
        setEditingId(null);
      } else {
        const created = await apiFetch("/api/foods", {
          token,
          method: "POST",
          body: payload,
        });
        setFoods((prev) => [...prev, created]);
        setFoodSuccess(`Added "${created.name}" to the menu.`);
      }
      setForm(EMPTY_FORM);
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
        return;
      }
      setFoodError(err.message);
    } finally {
      setSavingFood(false);
    }
  }

  async function handleDeleteFood(food) {
    setFoodError("");
    setFoodSuccess("");
    try {
      await apiFetch(`/api/foods/${food.id}`, {
        token,
        method: "DELETE",
      });
      setFoods((prev) => prev.filter((f) => f.id !== food.id));
      if (editingId === food.id) cancelEdit();
      setFoodSuccess(`Deleted "${food.name}".`);
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
        return;
      }
      setFoodError(err.message);
    }
  }

  return (
    <div className="page">
      <header className="topbar">
        <div className="container topbar-inner">
          <div className="brand">
            <div className="brand-logo staff" aria-hidden="true">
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
              <div className="brand-row">
                <h1 className="brand-title">TadkaBox</h1>
                <span className="staff-badge">Staff</span>
              </div>
              <p className="brand-sub">
                {user.name} (@{user.id})
              </p>
            </div>
          </div>

          <div className="topbar-actions">
            <nav className="nav-tabs" aria-label="Staff navigation">
              <button
                type="button"
                className={`nav-tab ${
                  activeTab === "dashboard" ? "active" : ""
                }`}
                onClick={() => setActiveTab("dashboard")}
              >
                Dashboard
              </button>
              <button
                type="button"
                className={`nav-tab ${activeTab === "menu" ? "active" : ""}`}
                onClick={() => setActiveTab("menu")}
              >
                Manage Menu ({foods.length})
              </button>
            </nav>

            <button type="button" className="btn-logout" onClick={onLogout}>
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="container main-content">
        {activeTab === "dashboard" ? (
          <div className="staff-dashboard">
            <div className="section-header">
              <div>
                <h2 className="section-title">Live Operations Dashboard</h2>
                <p className="section-meta">
                  Auto-refreshes every 4 seconds
                  {lastUpdated
                    ? ` · Last updated ${lastUpdated.toLocaleTimeString("en-IN")}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => fetchSummary(false)}
                disabled={loadingSummary}
              >
                Refresh now
              </button>
            </div>

            {summaryError && (
              <div className="status-banner error" role="alert">
                <div>
                  <strong>Could not load dashboard</strong>
                  <p>{summaryError}</p>
                </div>
              </div>
            )}

            <div className="kpi-grid">
              <div className="kpi-card">
                <span className="kpi-label">Total Sales</span>
                <strong className="kpi-value">
                  {formatPrice(summary.totalSales)}
                </strong>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Total Orders</span>
                <strong className="kpi-value">{summary.totalOrders}</strong>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Total Dishes Sold</span>
                <strong className="kpi-value">{summary.totalItemsSold}</strong>
              </div>
            </div>

            <div className="staff-grid">
              <section className="panel-card" aria-label="Order list">
                <div className="panel-head">
                  <h3 className="panel-title">Recent Orders</h3>
                  <span className="panel-count">
                    {summary.orders.length} total
                  </span>
                </div>

                {loadingSummary && summary.orders.length === 0 ? (
                  <div className="status-banner loading">
                    <span className="spinner" aria-hidden="true" />
                    <span>Loading orders...</span>
                  </div>
                ) : summary.orders.length === 0 ? (
                  <div className="empty-state">
                    <p>No orders placed yet.</p>
                  </div>
                ) : (
                  <div className="staff-orders-list">
                    {summary.orders.map((order) => (
                      <div key={order.id} className="staff-order-row">
                        <div className="staff-order-top">
                          <div>
                            <strong>Order #{order.id}</strong> ·{" "}
                            <span>{order.customerName}</span>{" "}
                            <span className="muted">(@{order.userId})</span>
                          </div>
                          <strong className="staff-order-total">
                            {formatPrice(order.total)}
                          </strong>
                        </div>
                        <p className="staff-order-items">
                          {order.items
                            .map((i) => `${i.name} × ${i.quantity}`)
                            .join(", ")}
                        </p>
                        <div className="staff-order-meta">
                          <span>{order.address || "No address"}</span>
                          <span>{formatTime(order.createdAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="panel-card" aria-label="Item demand">
                <div className="panel-head">
                  <h3 className="panel-title">Item Demand</h3>
                  <span className="panel-count">Highest first</span>
                </div>

                {summary.itemDemand.length === 0 ? (
                  <div className="empty-state">
                    <p>No item demand data yet.</p>
                  </div>
                ) : (
                  <ul className="demand-list">
                    {summary.itemDemand.map((item) => {
                      const pct =
                        item.quantitySold > 0
                          ? Math.max(
                              6,
                              Math.round((item.quantitySold / maxDemandQty) * 100)
                            )
                          : 0;

                      return (
                        <li key={item.foodId} className="demand-row">
                          <div className="demand-top">
                            <div>
                              <span className="demand-name">{item.name}</span>
                              <span className="demand-cat">{item.category}</span>
                            </div>
                            <div className="demand-nums">
                              <strong>{item.quantitySold} sold</strong>
                              <span>{formatPrice(item.revenue)}</span>
                            </div>
                          </div>
                          <div className="demand-bar-track">
                            <div
                              className="demand-bar-fill"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          </div>
        ) : (
          <div className="manage-menu-layout">
            <section className="panel-card" aria-label="Add or edit dish">
              <div className="panel-head">
                <h2 className="panel-title">
                  {editingId ? "Edit Dish" : "Add New Dish"}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    className="link-clear"
                    onClick={cancelEdit}
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              {foodError && (
                <div className="status-banner error" role="alert">
                  <div>
                    <strong>Error</strong>
                    <p>{foodError}</p>
                  </div>
                </div>
              )}

              {foodSuccess && (
                <div className="status-banner success" role="status">
                  <div>
                    <strong>Success</strong>
                    <p>{foodSuccess}</p>
                  </div>
                </div>
              )}

              <form className="checkout-form" onSubmit={handleSaveFood}>
                <div className="field">
                  <label htmlFor="food-name">Dish name</label>
                  <input
                    id="food-name"
                    type="text"
                    placeholder="e.g. Chole Bhature"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>

                <div className="field-row">
                  <div className="field">
                    <label htmlFor="food-price">Price (₹)</label>
                    <input
                      id="food-price"
                      type="number"
                      min="1"
                      placeholder="180"
                      value={form.price}
                      onChange={(e) =>
                        setForm({ ...form, price: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="food-rating">Rating (0–5)</label>
                    <input
                      id="food-rating"
                      type="number"
                      step="0.1"
                      min="0"
                      max="5"
                      value={form.rating}
                      onChange={(e) =>
                        setForm({ ...form, rating: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="food-category">Category</label>
                  <input
                    id="food-category"
                    type="text"
                    placeholder="e.g. Main Course"
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="food-image">Image URL (optional)</label>
                  <input
                    id="food-image"
                    type="text"
                    placeholder="Leave blank for default dish artwork"
                    value={form.image}
                    onChange={(e) =>
                      setForm({ ...form, image: e.target.value })
                    }
                  />
                </div>

                <button
                  type="submit"
                  className="btn-primary"
                  disabled={savingFood}
                >
                  {savingFood
                    ? "Saving..."
                    : editingId
                    ? "Update Dish"
                    : "Add Dish"}
                </button>
              </form>
            </section>

            <section className="panel-card" aria-label="Menu items">
              <div className="panel-head">
                <h2 className="panel-title">All Menu Items</h2>
                <span className="panel-count">{foods.length} dishes</span>
              </div>

              {loadingFoods ? (
                <div className="status-banner loading">
                  <span className="spinner" aria-hidden="true" />
                  <span>Loading menu...</span>
                </div>
              ) : (
                <div className="staff-food-list">
                  {foods.map((food) => (
                    <div key={food.id} className="staff-food-row">
                      <img
                        src={resolveImageUrl(food.image)}
                        alt={food.name}
                        className="cart-thumb"
                      />
                      <div className="staff-food-info">
                        <strong>{food.name}</strong>
                        <span>
                          {food.category} · {formatPrice(food.price)} · ★{" "}
                          {Number(food.rating || 4.5).toFixed(1)}
                        </span>
                      </div>
                      <div className="staff-food-actions">
                        <button
                          type="button"
                          className="btn-secondary small"
                          onClick={() => startEdit(food)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-danger small"
                          onClick={() => handleDeleteFood(food)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
