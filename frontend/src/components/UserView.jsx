import { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch, formatPrice, formatTime, resolveImageUrl } from "../api.js";

export default function UserView({ token, user, onLogout, onUnauthorized }) {
  const [activeTab, setActiveTab] = useState("menu"); // "menu" | "orders"

  const [foods, setFoods] = useState([]);
  const [loadingFoods, setLoadingFoods] = useState(true);
  const [foodsError, setFoodsError] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");

  const [cart, setCart] = useState({});
  const [customerName, setCustomerName] = useState(user.name || "");
  const [address, setAddress] = useState("");

  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [orderSuccess, setOrderSuccess] = useState(null);

  const [myOrders, setMyOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState("");

  const cartSectionRef = useRef(null);

  async function fetchFoods() {
    setLoadingFoods(true);
    setFoodsError("");
    try {
      const data = await apiFetch("/api/foods", { token });
      setFoods(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
        return;
      }
      setFoodsError(err.message);
    } finally {
      setLoadingFoods(false);
    }
  }

  async function fetchMyOrders() {
    setLoadingOrders(true);
    setOrdersError("");
    try {
      const data = await apiFetch("/api/orders", { token });
      setMyOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
        return;
      }
      setOrdersError(err.message);
    } finally {
      setLoadingOrders(false);
    }
  }

  useEffect(() => {
    fetchFoods();
  }, []);

  useEffect(() => {
    if (activeTab === "orders") {
      fetchMyOrders();
    }
  }, [activeTab]);

  useEffect(() => {
    if (!orderSuccess) return;
    function onKeyDown(e) {
      if (e.key === "Escape") {
        setOrderSuccess(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [orderSuccess]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(foods.map((f) => f.category)));
    return ["All", ...unique];
  }, [foods]);

  const visibleFoods = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return foods.filter((food) => {
      const matchesCategory =
        selectedCategory === "All" || food.category === selectedCategory;
      const matchesSearch =
        !q ||
        food.name.toLowerCase().includes(q) ||
        food.category.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [foods, selectedCategory, searchQuery]);

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .map(([foodId, quantity]) => {
        const food = foods.find((f) => f.id === Number(foodId));
        if (!food || quantity <= 0) return null;
        return {
          ...food,
          quantity,
          subtotal: food.price * quantity,
        };
      })
      .filter(Boolean);
  }, [cart, foods]);

  const totalItems = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const totalPrice = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.subtotal, 0),
    [cartItems]
  );

  function addToCart(foodId) {
    setOrderError("");
    setCart((prev) => ({
      ...prev,
      [foodId]: (prev[foodId] || 0) + 1,
    }));
  }

  function updateQuantity(foodId, nextQty) {
    setOrderError("");
    setCart((prev) => {
      const updated = { ...prev };
      if (nextQty <= 0) {
        delete updated[foodId];
      } else {
        updated[foodId] = nextQty;
      }
      return updated;
    });
  }

  function scrollToCart() {
    setActiveTab("menu");
    setTimeout(() => {
      cartSectionRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 50);
  }

  async function handlePlaceOrder(event) {
    event.preventDefault();
    setOrderError("");

    const trimmedName = customerName.trim();
    const trimmedAddress = address.trim();

    if (cartItems.length === 0) {
      setOrderError("Your cart is empty. Add at least one dish before ordering.");
      return;
    }

    if (!trimmedName) {
      setOrderError("Please enter your name.");
      return;
    }

    if (!trimmedAddress) {
      setOrderError("Please enter your delivery address.");
      return;
    }

    setPlacingOrder(true);
    try {
      const data = await apiFetch("/api/orders", {
        token,
        method: "POST",
        body: {
          customerName: trimmedName,
          address: trimmedAddress,
          items: cartItems.map((item) => ({
            foodId: item.id,
            quantity: item.quantity,
          })),
        },
      });

      setOrderSuccess(data);
      setCart({});
      setAddress("");
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
        return;
      }
      setOrderError(err.message || "Failed to place your order.");
    } finally {
      setPlacingOrder(false);
    }
  }

  return (
    <div className="page">
      <header className="topbar">
        <div className="container topbar-inner">
          <div className="brand">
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
              <div className="brand-row">
                <h1 className="brand-title">TadkaBox</h1>
                <span className="eta-pill">25–30 min</span>
              </div>
              <p className="brand-sub">Welcome, {user.name}</p>
            </div>
          </div>

          {activeTab === "menu" && (
            <div className="search-wrap">
              <svg
                className="search-icon"
                viewBox="0 0 20 20"
                width="18"
                height="18"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="9"
                  cy="9"
                  r="6"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
                <path
                  d="m13.5 13.5 3.5 3.5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
              <input
                type="search"
                className="search-input"
                placeholder="Search dishes or categories..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search dishes"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                >
                  ×
                </button>
              )}
            </div>
          )}

          <div className="topbar-actions">
            <nav className="nav-tabs" aria-label="User navigation">
              <button
                type="button"
                className={`nav-tab ${activeTab === "menu" ? "active" : ""}`}
                onClick={() => setActiveTab("menu")}
              >
                Menu
              </button>
              <button
                type="button"
                className={`nav-tab ${activeTab === "orders" ? "active" : ""}`}
                onClick={() => setActiveTab("orders")}
              >
                My Orders
              </button>
            </nav>

            <button
              type="button"
              className="cart-pill"
              onClick={scrollToCart}
              aria-label={`View cart with ${totalItems} items`}
            >
              <svg
                viewBox="0 0 20 20"
                width="18"
                height="18"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M3 4h2l1.8 8.2a1.5 1.5 0 0 0 1.5 1.2h6.8a1.5 1.5 0 0 0 1.4-1.1L18 7H6"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="8.5" cy="16.5" r="1.3" fill="currentColor" />
                <circle cx="15" cy="16.5" r="1.3" fill="currentColor" />
              </svg>
              <span className="cart-count">{totalItems}</span>
              {totalItems > 0 && (
                <span className="cart-pill-total">{formatPrice(totalPrice)}</span>
              )}
            </button>

            <button type="button" className="btn-logout" onClick={onLogout}>
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="container main-content">
        {activeTab === "menu" ? (
          <>
            <section className="hero">
              <div className="hero-content">
                <span className="eyebrow">Fresh from the tandoor &amp; kadhai</span>
                <h2 className="hero-title">
                  Craving bold spices &amp; warm comfort food?
                </h2>
                <p className="hero-copy">
                  Explore {foods.length || "our"} handcrafted dishes—from smoky
                  starters and creamy curries to crispy dosas and chilled lassi.
                </p>
              </div>
              <div className="hero-badges">
                <div className="hero-badge">
                  <span className="hero-badge-val">Free</span>
                  <span className="hero-badge-lbl">Delivery</span>
                </div>
                <div className="hero-badge">
                  <span className="hero-badge-val">4.7★</span>
                  <span className="hero-badge-lbl">Avg Rating</span>
                </div>
              </div>
            </section>

            <div className="layout">
              <section className="menu-section" aria-label="Menu">
                <div className="section-header">
                  <div>
                    <h3 className="section-title">Explore Menu</h3>
                    {!loadingFoods && !foodsError && (
                      <p className="section-meta">
                        Showing {visibleFoods.length} of {foods.length} dishes
                      </p>
                    )}
                  </div>
                </div>

                {!loadingFoods && !foodsError && categories.length > 1 && (
                  <div
                    className="filter-row"
                    role="tablist"
                    aria-label="Food categories"
                  >
                    {categories.map((category) => (
                      <button
                        key={category}
                        type="button"
                        role="tab"
                        aria-selected={selectedCategory === category}
                        className={`filter-chip ${
                          selectedCategory === category ? "active" : ""
                        }`}
                        onClick={() => setSelectedCategory(category)}
                      >
                        {category}
                      </button>
                    ))}
                  </div>
                )}

                {loadingFoods && (
                  <div className="status-banner loading" role="status">
                    <span className="spinner" aria-hidden="true" />
                    <span>Loading menu from kitchen...</span>
                  </div>
                )}

                {!loadingFoods && foodsError && (
                  <div className="status-banner error" role="alert">
                    <div>
                      <strong>Could not load menu</strong>
                      <p>{foodsError}</p>
                    </div>
                    <button
                      type="button"
                      className="btn-retry"
                      onClick={fetchFoods}
                    >
                      Retry
                    </button>
                  </div>
                )}

                {!loadingFoods && !foodsError && visibleFoods.length === 0 && (
                  <div className="empty-state">
                    <p>No dishes match your search or selected category.</p>
                    <button
                      type="button"
                      className="btn-reset"
                      onClick={() => {
                        setSelectedCategory("All");
                        setSearchQuery("");
                      }}
                    >
                      Reset filters
                    </button>
                  </div>
                )}

                {!loadingFoods && !foodsError && visibleFoods.length > 0 && (
                  <div className="food-grid">
                    {visibleFoods.map((food) => {
                      const qty = cart[food.id] || 0;
                      const rating = food.rating
                        ? Number(food.rating).toFixed(1)
                        : "4.5";

                      return (
                        <article key={food.id} className="food-card">
                          <div className="food-media">
                            <img
                              src={resolveImageUrl(food.image)}
                              alt={food.name}
                              className="food-img"
                              loading="lazy"
                            />
                            <span className="category-badge">{food.category}</span>
                            <span
                              className="rating-badge"
                              aria-label={`Rated ${rating} out of 5`}
                            >
                              ★ {rating}
                            </span>
                          </div>

                          <div className="food-body">
                            <div>
                              <h4 className="food-name">{food.name}</h4>
                              <span className="food-cat-sub">
                                {food.category}
                              </span>
                            </div>

                            <div className="food-footer">
                              <span className="food-price">
                                {formatPrice(food.price)}
                              </span>

                              {qty === 0 ? (
                                <button
                                  type="button"
                                  className="btn-add"
                                  onClick={() => addToCart(food.id)}
                                >
                                  + Add
                                </button>
                              ) : (
                                <div
                                  className="qty-stepper"
                                  aria-label={`Quantity for ${food.name}`}
                                >
                                  <button
                                    type="button"
                                    className="qty-btn"
                                    onClick={() => updateQuantity(food.id, qty - 1)}
                                    aria-label={`Decrease ${food.name} quantity`}
                                  >
                                    −
                                  </button>
                                  <span className="qty-value">{qty}</span>
                                  <button
                                    type="button"
                                    className="qty-btn"
                                    onClick={() => updateQuantity(food.id, qty + 1)}
                                    aria-label={`Increase ${food.name} quantity`}
                                  >
                                    +
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              <aside
                className="cart-sidebar"
                ref={cartSectionRef}
                aria-label="Your Cart"
              >
                <div className="cart-card">
                  <div className="cart-header">
                    <div>
                      <h3 className="section-title">Your Cart</h3>
                      <p className="cart-sub">
                        {totalItems === 0
                          ? "No items added yet"
                          : `${totalItems} item${
                              totalItems > 1 ? "s" : ""
                            } selected`}
                      </p>
                    </div>
                    {totalItems > 0 && (
                      <button
                        type="button"
                        className="link-clear"
                        onClick={() => setCart({})}
                      >
                        Clear all
                      </button>
                    )}
                  </div>

                  {orderError && (
                    <div className="status-banner error" role="alert">
                      <div>
                        <strong>Order failed</strong>
                        <p>{orderError}</p>
                      </div>
                      <button
                        type="button"
                        className="dismiss-btn"
                        onClick={() => setOrderError("")}
                        aria-label="Dismiss error"
                      >
                        ×
                      </button>
                    </div>
                  )}

                  {cartItems.length === 0 ? (
                    <div className="cart-empty">
                      <span className="cart-empty-icon" aria-hidden="true">
                        🛒
                      </span>
                      <p>Your cart is empty</p>
                      <span>Tap "+ Add" on any dish to build your meal.</span>
                    </div>
                  ) : (
                    <ul className="cart-list">
                      {cartItems.map((item) => (
                        <li key={item.id} className="cart-item">
                          <img
                            src={resolveImageUrl(item.image)}
                            alt=""
                            className="cart-thumb"
                          />
                          <div className="cart-item-info">
                            <span className="cart-item-name">{item.name}</span>
                            <span className="cart-item-unit">
                              {formatPrice(item.price)}
                            </span>
                          </div>

                          <div className="cart-item-controls">
                            <div className="qty-stepper small">
                              <button
                                type="button"
                                className="qty-btn"
                                onClick={() =>
                                  updateQuantity(item.id, item.quantity - 1)
                                }
                                aria-label={`Decrease ${item.name} quantity`}
                              >
                                −
                              </button>
                              <span className="qty-value">{item.quantity}</span>
                              <button
                                type="button"
                                className="qty-btn"
                                onClick={() =>
                                  updateQuantity(item.id, item.quantity + 1)
                                }
                                aria-label={`Increase ${item.name} quantity`}
                              >
                                +
                              </button>
                            </div>
                            <span className="cart-item-subtotal">
                              {formatPrice(item.subtotal)}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="cart-summary">
                    <div className="summary-row">
                      <span>Item total</span>
                      <span>{formatPrice(totalPrice)}</span>
                    </div>
                    <div className="summary-row">
                      <span>Delivery fee</span>
                      <span className="free-tag">FREE</span>
                    </div>
                    <div className="summary-row total">
                      <span>To pay</span>
                      <span>{formatPrice(totalPrice)}</span>
                    </div>
                  </div>

                  <form className="checkout-form" onSubmit={handlePlaceOrder}>
                    <div className="field">
                      <label htmlFor="customerName">Customer name</label>
                      <input
                        id="customerName"
                        type="text"
                        placeholder="e.g. Aarav Sharma"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        disabled={placingOrder}
                        required
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="address">Delivery address</label>
                      <textarea
                        id="address"
                        rows="2"
                        placeholder="Flat no., street, landmark, city"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        disabled={placingOrder}
                        required
                      />
                    </div>

                    <button
                      type="submit"
                      className="btn-primary"
                      disabled={placingOrder || cartItems.length === 0}
                    >
                      {placingOrder ? (
                        <>
                          <span className="spinner light" aria-hidden="true" />
                          <span>Placing order...</span>
                        </>
                      ) : (
                        <>
                          Place Order
                          {totalPrice > 0 ? ` · ${formatPrice(totalPrice)}` : ""}
                        </>
                      )}
                    </button>
                  </form>
                </div>
              </aside>
            </div>
          </>
        ) : (
          <section className="orders-section" aria-label="My Orders">
            <div className="section-header">
              <div>
                <h2 className="section-title">My Orders</h2>
                <p className="section-meta">
                  Showing orders placed by @{user.id}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={fetchMyOrders}
                disabled={loadingOrders}
              >
                Refresh
              </button>
            </div>

            {loadingOrders && (
              <div className="status-banner loading" role="status">
                <span className="spinner" aria-hidden="true" />
                <span>Loading your orders...</span>
              </div>
            )}

            {!loadingOrders && ordersError && (
              <div className="status-banner error" role="alert">
                <div>
                  <strong>Could not load orders</strong>
                  <p>{ordersError}</p>
                </div>
              </div>
            )}

            {!loadingOrders && !ordersError && myOrders.length === 0 && (
              <div className="empty-state">
                <p>You haven&apos;t placed any orders yet.</p>
                <button
                  type="button"
                  className="btn-reset"
                  onClick={() => setActiveTab("menu")}
                >
                  Browse Menu
                </button>
              </div>
            )}

            {!loadingOrders && !ordersError && myOrders.length > 0 && (
              <div className="orders-grid">
                {myOrders.map((order) => (
                  <article key={order.id} className="order-card">
                    <div className="order-card-head">
                      <div>
                        <span className="order-id">Order #{order.id}</span>
                        <span className="order-time">
                          {formatTime(order.createdAt)}
                        </span>
                      </div>
                      <span className="status-pill">{order.status}</span>
                    </div>

                    <ul className="order-items-list">
                      {order.items.map((item, idx) => (
                        <li key={idx}>
                          <span>
                            {item.name} × {item.quantity}
                          </span>
                          <span>{formatPrice(item.subtotal)}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="order-card-foot">
                      <span className="order-address">
                        {order.address || "Standard delivery"}
                      </span>
                      <strong className="order-total">
                        Total: {formatPrice(order.total)}
                      </strong>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {activeTab === "menu" && totalItems > 0 && (
        <div className="mobile-cart-bar">
          <div className="mobile-cart-info">
            <span className="mobile-cart-count">
              {totalItems} item{totalItems > 1 ? "s" : ""}
            </span>
            <span className="mobile-cart-total">{formatPrice(totalPrice)}</span>
          </div>
          <button
            type="button"
            className="mobile-cart-btn"
            onClick={scrollToCart}
          >
            View Cart →
          </button>
        </div>
      )}

      {orderSuccess && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-success-title"
          onClick={() => setOrderSuccess(null)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="success-tick-wrap" aria-hidden="true">
              <svg className="success-tick" viewBox="0 0 52 52">
                <circle
                  className="tick-circle"
                  cx="26"
                  cy="26"
                  r="23"
                  fill="none"
                />
                <path
                  className="tick-check"
                  fill="none"
                  d="M15 27l7 7 15-15"
                />
              </svg>
            </div>

            <h3 id="order-success-title" className="modal-title">
              Order placed successfully
            </h3>
            <p className="modal-sub">
              Your food is being prepared and will arrive shortly.
            </p>

            <div className="modal-details">
              <div className="modal-detail-row">
                <span>Order ID</span>
                <strong>#{orderSuccess.id}</strong>
              </div>
              <div className="modal-detail-row">
                <span>Total Paid</span>
                <strong>{formatPrice(orderSuccess.total)}</strong>
              </div>
              <div className="modal-detail-row">
                <span>Customer</span>
                <strong>{orderSuccess.customerName}</strong>
              </div>
              {orderSuccess.address && (
                <div className="modal-detail-row">
                  <span>Delivery to</span>
                  <strong>{orderSuccess.address}</strong>
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn-primary"
              onClick={() => setOrderSuccess(null)}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
