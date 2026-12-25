require("dotenv").config();

const path = require("path");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();
const PORT = process.env.PORT || 5000;
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET must be set in .env");
}

app.use(cors({ origin: FRONTEND_URL }));
app.use(express.json());
app.use("/images", express.static(path.join(__dirname, "public", "images")));

function buildImageUrl(filename) {
  return `http://localhost:${PORT}/images/${filename}`;
}

// Seeded accounts (IDs and passwords come from .env)
const accounts = [];

function seedAccount(idEnv, nameEnv, passwordEnv, role) {
  const id = process.env[idEnv];
  const name = process.env[nameEnv];
  const password = process.env[passwordEnv];
  if (!id || !password) return;
  accounts.push({
    id: id.trim().toLowerCase(),
    name: (name || id).trim(),
    role,
    passwordHash: bcrypt.hashSync(password, 10),
  });
}

seedAccount("DEMO_USER1_ID", "DEMO_USER1_NAME", "DEMO_USER1_PASSWORD", "user");
seedAccount("DEMO_USER2_ID", "DEMO_USER2_NAME", "DEMO_USER2_PASSWORD", "user");
seedAccount("STAFF1_ID", "STAFF1_NAME", "STAFF1_PASSWORD", "staff");
seedAccount("STAFF2_ID", "STAFF2_NAME", "STAFF2_PASSWORD", "staff");

function signToken(account) {
  return jwt.sign(
    {
      id: account.id,
      name: account.name,
      role: account.role,
    },
    JWT_SECRET,
    { expiresIn: "12h" }
  );
}

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required" });
  }

  const token = authHeader.slice(7).trim();
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = {
      id: payload.id,
      name: payload.name,
      role: payload.role,
    };
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ error: "Access denied for your account role" });
    }
    next();
  };
}

// In-memory menu & orders (resets whenever the server restarts)
let nextFoodId = 15;
const foods = [
  {
    id: 1,
    name: "Butter Chicken",
    price: 320,
    category: "Main Course",
    rating: 4.8,
    image: buildImageUrl("butter-chicken.svg"),
  },
  {
    id: 2,
    name: "Paneer Tikka",
    price: 240,
    category: "Starters",
    rating: 4.7,
    image: buildImageUrl("paneer-tikka.svg"),
  },
  {
    id: 3,
    name: "Masala Dosa",
    price: 120,
    category: "South Indian",
    rating: 4.6,
    image: buildImageUrl("masala-dosa.svg"),
  },
  {
    id: 4,
    name: "Chicken Biryani",
    price: 280,
    category: "Rice & Biryani",
    rating: 4.9,
    image: buildImageUrl("chicken-biryani.svg"),
  },
  {
    id: 5,
    name: "Garlic Naan",
    price: 60,
    category: "Breads",
    rating: 4.5,
    image: buildImageUrl("garlic-naan.svg"),
  },
  {
    id: 6,
    name: "Gulab Jamun",
    price: 90,
    category: "Desserts",
    rating: 4.8,
    image: buildImageUrl("gulab-jamun.svg"),
  },
  {
    id: 7,
    name: "Palak Paneer",
    price: 260,
    category: "Main Course",
    rating: 4.6,
    image: buildImageUrl("palak-paneer.svg"),
  },
  {
    id: 8,
    name: "Dal Makhani",
    price: 230,
    category: "Main Course",
    rating: 4.7,
    image: buildImageUrl("dal-makhani.svg"),
  },
  {
    id: 9,
    name: "Samosa Chaat",
    price: 110,
    category: "Starters",
    rating: 4.5,
    image: buildImageUrl("samosa-chaat.svg"),
  },
  {
    id: 10,
    name: "Idli Sambar",
    price: 100,
    category: "South Indian",
    rating: 4.4,
    image: buildImageUrl("idli-sambar.svg"),
  },
  {
    id: 11,
    name: "Veg Dum Biryani",
    price: 220,
    category: "Rice & Biryani",
    rating: 4.6,
    image: buildImageUrl("veg-biryani.svg"),
  },
  {
    id: 12,
    name: "Tandoori Roti",
    price: 40,
    category: "Breads",
    rating: 4.4,
    image: buildImageUrl("tandoori-roti.svg"),
  },
  {
    id: 13,
    name: "Mango Lassi",
    price: 95,
    category: "Beverages",
    rating: 4.8,
    image: buildImageUrl("mango-lassi.svg"),
  },
  {
    id: 14,
    name: "Masala Chai",
    price: 50,
    category: "Beverages",
    rating: 4.7,
    image: buildImageUrl("masala-chai.svg"),
  },
];

let nextOrderId = 1;
const orders = [];

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "Backend server is running" });
});

// Auth routes
app.post("/api/auth/login", (req, res) => {
  const { id, password, role } = req.body;

  if (!id || !password) {
    return res.status(400).json({ error: "Please provide ID and password" });
  }

  const normalizedId = String(id).trim().toLowerCase();
  const account = accounts.find((acc) => acc.id === normalizedId);

  if (!account || !bcrypt.compareSync(String(password), account.passwordHash)) {
    return res.status(401).json({ error: "Invalid ID or password" });
  }

  if (role && account.role !== role) {
    return res.status(403).json({
      error: `This ID belongs to a ${account.role} account. Please switch to the ${account.role} tab.`,
    });
  }

  const token = signToken(account);
  res.json({
    token,
    user: {
      id: account.id,
      name: account.name,
      role: account.role,
    },
  });
});

// Only users can register from the website
app.post("/api/auth/register", (req, res) => {
  const { id, name, password } = req.body;

  const normalizedId = String(id || "").trim().toLowerCase();
  const trimmedName = String(name || "").trim();
  const rawPassword = String(password || "");

  if (!normalizedId || !trimmedName || !rawPassword) {
    return res
      .status(400)
      .json({ error: "Please provide ID, name, and password" });
  }

  if (normalizedId.length < 3) {
    return res
      .status(400)
      .json({ error: "User ID must be at least 3 characters" });
  }

  if (rawPassword.length < 4) {
    return res
      .status(400)
      .json({ error: "Password must be at least 4 characters" });
  }

  if (accounts.some((acc) => acc.id === normalizedId)) {
    return res.status(409).json({ error: "That ID is already taken" });
  }

  const newUser = {
    id: normalizedId,
    name: trimmedName,
    role: "user",
    passwordHash: bcrypt.hashSync(rawPassword, 10),
  };

  accounts.push(newUser);
  const token = signToken(newUser);

  res.status(201).json({
    token,
    user: {
      id: newUser.id,
      name: newUser.name,
      role: newUser.role,
    },
  });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// Food routes (authenticated users and staff can view; only staff can modify)
app.get("/api/foods", requireAuth, (req, res) => {
  res.json(foods);
});

app.get("/api/foods/:id", requireAuth, (req, res) => {
  const food = foods.find((f) => f.id === Number(req.params.id));
  if (!food) {
    return res.status(404).json({ error: "Food item not found" });
  }
  res.json(food);
});

app.post("/api/foods", requireAuth, requireRole("staff"), (req, res) => {
  const { name, price, category, image, rating } = req.body;

  if (!name || price === undefined || !category) {
    return res
      .status(400)
      .json({ error: "Please provide name, price, and category" });
  }

  const numericPrice = Number(price);
  if (Number.isNaN(numericPrice) || numericPrice <= 0) {
    return res.status(400).json({ error: "Price must be a positive number" });
  }

  const numericRating = rating !== undefined && rating !== "" ? Number(rating) : 4.5;
  if (Number.isNaN(numericRating) || numericRating < 0 || numericRating > 5) {
    return res.status(400).json({ error: "Rating must be between 0 and 5" });
  }

  const newFood = {
    id: nextFoodId++,
    name: String(name).trim(),
    price: numericPrice,
    category: String(category).trim(),
    rating: numericRating,
    image: image && String(image).trim()
      ? String(image).trim()
      : buildImageUrl("butter-chicken.svg"),
  };

  foods.push(newFood);
  res.status(201).json(newFood);
});

app.put("/api/foods/:id", requireAuth, requireRole("staff"), (req, res) => {
  const food = foods.find((f) => f.id === Number(req.params.id));
  if (!food) {
    return res.status(404).json({ error: "Food item not found" });
  }

  const { name, price, category, image, rating } = req.body;

  if (name !== undefined) {
    const trimmedName = String(name).trim();
    if (!trimmedName) {
      return res.status(400).json({ error: "Name cannot be empty" });
    }
    food.name = trimmedName;
  }

  if (price !== undefined) {
    const numericPrice = Number(price);
    if (Number.isNaN(numericPrice) || numericPrice <= 0) {
      return res.status(400).json({ error: "Price must be a positive number" });
    }
    food.price = numericPrice;
  }

  if (category !== undefined) {
    const trimmedCategory = String(category).trim();
    if (!trimmedCategory) {
      return res.status(400).json({ error: "Category cannot be empty" });
    }
    food.category = trimmedCategory;
  }

  if (image !== undefined && String(image).trim()) {
    food.image = String(image).trim();
  }

  if (rating !== undefined && rating !== "") {
    const numericRating = Number(rating);
    if (Number.isNaN(numericRating) || numericRating < 0 || numericRating > 5) {
      return res.status(400).json({ error: "Rating must be between 0 and 5" });
    }
    food.rating = numericRating;
  }

  res.json(food);
});

app.delete("/api/foods/:id", requireAuth, requireRole("staff"), (req, res) => {
  const index = foods.findIndex((f) => f.id === Number(req.params.id));
  if (index === -1) {
    return res.status(404).json({ error: "Food item not found" });
  }

  const [deletedFood] = foods.splice(index, 1);
  res.json({ message: "Food item deleted", food: deletedFood });
});

// Order routes
app.get("/api/orders", requireAuth, (req, res) => {
  if (req.user.role === "staff") {
    return res.json([...orders].reverse());
  }
  const userOrders = orders.filter((o) => o.userId === req.user.id);
  res.json([...userOrders].reverse());
});

app.post("/api/orders", requireAuth, requireRole("user"), (req, res) => {
  const { customerName, address, items } = req.body;
  const resolvedName = String(customerName || req.user.name || "").trim();

  if (!resolvedName) {
    return res.status(400).json({ error: "Please provide customerName" });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res
      .status(400)
      .json({ error: "Please provide a non-empty items array" });
  }

  const orderItems = [];
  let total = 0;

  for (const item of items) {
    const food = foods.find((f) => f.id === Number(item.foodId));
    if (!food) {
      return res
        .status(404)
        .json({ error: `Food item with id ${item.foodId} not found` });
    }

    const quantity = Number(item.quantity ?? 1);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      return res
        .status(400)
        .json({ error: "Quantity must be a positive whole number" });
    }

    const subtotal = food.price * quantity;
    total += subtotal;
    orderItems.push({
      foodId: food.id,
      name: food.name,
      price: food.price,
      quantity,
      subtotal,
    });
  }

  const newOrder = {
    id: nextOrderId++,
    userId: req.user.id,
    customerName: resolvedName,
    address: address ? String(address).trim() : "",
    items: orderItems,
    total,
    status: "placed",
    createdAt: new Date().toISOString(),
  };

  orders.push(newOrder);
  res.status(201).json(newOrder);
});

// Staff summary analytics (calculated strictly from real orders)
app.get("/api/staff/summary", requireAuth, requireRole("staff"), (req, res) => {
  let totalSales = 0;
  let totalItemsSold = 0;
  const demandMap = new Map();

  for (const food of foods) {
    demandMap.set(food.id, {
      foodId: food.id,
      name: food.name,
      category: food.category,
      quantitySold: 0,
      revenue: 0,
    });
  }

  for (const order of orders) {
    totalSales += order.total;
    for (const item of order.items) {
      totalItemsSold += item.quantity;
      const existing = demandMap.get(item.foodId) || {
        foodId: item.foodId,
        name: item.name,
        category: "Menu Item",
        quantitySold: 0,
        revenue: 0,
      };
      existing.quantitySold += item.quantity;
      existing.revenue += item.subtotal;
      demandMap.set(item.foodId, existing);
    }
  }

  const itemDemand = Array.from(demandMap.values()).sort(
    (a, b) => b.quantitySold - a.quantitySold || b.revenue - a.revenue
  );

  res.json({
    totalSales,
    totalOrders: orders.length,
    totalItemsSold,
    orders: [...orders].reverse(),
    itemDemand,
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
