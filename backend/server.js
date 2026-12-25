require("dotenv").config();

const path = require("path");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const { Food, Order, User, getNextSequence } = require("./models");
const { seedDatabase } = require("./seed");

const app = express();
const PORT = process.env.PORT || 5000;
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
const JWT_SECRET = process.env.JWT_SECRET;
const MONGODB_URI = process.env.MONGODB_URI;

if (!JWT_SECRET) {
  console.error("Startup error: JWT_SECRET is missing in .env");
  process.exit(1);
}

if (!MONGODB_URI) {
  console.error("Startup error: MONGODB_URI is missing in .env");
  process.exit(1);
}

app.use(cors({ origin: FRONTEND_URL }));
app.use(express.json());
app.use("/images", express.static(path.join(__dirname, "public", "images")));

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

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    message: "Backend server is running",
  });
});

// Auth routes
app.post("/api/auth/login", async (req, res) => {
  try {
    const { id, password, role } = req.body;

    if (!id || !password) {
      return res.status(400).json({ error: "Please provide ID and password" });
    }

    const normalizedId = String(id).trim().toLowerCase();
    const account = await User.findOne({ id: normalizedId });

    if (
      !account ||
      !(await bcrypt.compare(String(password), account.passwordHash))
    ) {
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
  } catch (err) {
    res.status(500).json({ error: "Login failed" });
  }
});

// Only users can register from the website
app.post("/api/auth/register", async (req, res) => {
  try {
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

    const existing = await User.findOne({ id: normalizedId });
    if (existing) {
      return res.status(409).json({ error: "That ID is already taken" });
    }

    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const newUser = await User.create({
      id: normalizedId,
      name: trimmedName,
      role: "user",
      passwordHash,
    });

    const token = signToken(newUser);
    res.status(201).json({
      token,
      user: {
        id: newUser.id,
        name: newUser.name,
        role: newUser.role,
      },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: "That ID is already taken" });
    }
    res.status(500).json({ error: "Registration failed" });
  }
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// Food routes (authenticated users and staff can view; only staff can modify)
app.get("/api/foods", requireAuth, async (req, res) => {
  try {
    const foods = await Food.find().sort({ id: 1 }).select("-_id");
    res.json(foods);
  } catch {
    res.status(500).json({ error: "Failed to fetch foods" });
  }
});

app.get("/api/foods/:id", requireAuth, async (req, res) => {
  try {
    const numericId = Number(req.params.id);
    if (Number.isNaN(numericId)) {
      return res.status(404).json({ error: "Food item not found" });
    }
    const food = await Food.findOne({ id: numericId }).select("-_id");
    if (!food) {
      return res.status(404).json({ error: "Food item not found" });
    }
    res.json(food);
  } catch {
    res.status(500).json({ error: "Failed to fetch food item" });
  }
});

app.post("/api/foods", requireAuth, requireRole("staff"), async (req, res) => {
  try {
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

    const numericRating =
      rating !== undefined && rating !== "" ? Number(rating) : 4.5;
    if (Number.isNaN(numericRating) || numericRating < 0 || numericRating > 5) {
      return res.status(400).json({ error: "Rating must be between 0 and 5" });
    }

    const nextId = await getNextSequence("foodId");
    const newFood = await Food.create({
      id: nextId,
      name: String(name).trim(),
      price: numericPrice,
      category: String(category).trim(),
      rating: numericRating,
      image:
        image && String(image).trim()
          ? String(image).trim()
          : "/images/butter-chicken.svg",
    });

    res.status(201).json(newFood.toJSON());
  } catch {
    res.status(500).json({ error: "Failed to create food item" });
  }
});

app.put(
  "/api/foods/:id",
  requireAuth,
  requireRole("staff"),
  async (req, res) => {
    try {
      const numericId = Number(req.params.id);
      if (Number.isNaN(numericId)) {
        return res.status(404).json({ error: "Food item not found" });
      }

      const food = await Food.findOne({ id: numericId });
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
          return res
            .status(400)
            .json({ error: "Price must be a positive number" });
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
        if (
          Number.isNaN(numericRating) ||
          numericRating < 0 ||
          numericRating > 5
        ) {
          return res
            .status(400)
            .json({ error: "Rating must be between 0 and 5" });
        }
        food.rating = numericRating;
      }

      await food.save();
      res.json(food.toJSON());
    } catch {
      res.status(500).json({ error: "Failed to update food item" });
    }
  }
);

app.delete(
  "/api/foods/:id",
  requireAuth,
  requireRole("staff"),
  async (req, res) => {
    try {
      const numericId = Number(req.params.id);
      if (Number.isNaN(numericId)) {
        return res.status(404).json({ error: "Food item not found" });
      }

      const deletedFood = await Food.findOneAndDelete({ id: numericId });
      if (!deletedFood) {
        return res.status(404).json({ error: "Food item not found" });
      }

      res.json({ message: "Food item deleted", food: deletedFood.toJSON() });
    } catch {
      res.status(500).json({ error: "Failed to delete food item" });
    }
  }
);

// Order routes
app.get("/api/orders", requireAuth, async (req, res) => {
  try {
    const filter = req.user.role === "staff" ? {} : { userId: req.user.id };
    const orders = await Order.find(filter).sort({ id: -1 }).select("-_id");
    res.json(orders);
  } catch {
    res.status(500).json({ error: "Failed to fetch orders" });
  }
});

app.post("/api/orders", requireAuth, requireRole("user"), async (req, res) => {
  try {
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

    const foodIds = items.map((item) => Number(item.foodId));
    const foundFoods = await Food.find({ id: { $in: foodIds } });
    const foodMap = new Map(foundFoods.map((f) => [f.id, f]));

    const orderItems = [];
    let total = 0;

    for (const item of items) {
      const food = foodMap.get(Number(item.foodId));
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

    const nextId = await getNextSequence("orderId");
    const newOrder = await Order.create({
      id: nextId,
      userId: req.user.id,
      customerName: resolvedName,
      address: address ? String(address).trim() : "",
      items: orderItems,
      total,
      status: "placed",
    });

    res.status(201).json(newOrder.toJSON());
  } catch {
    res.status(500).json({ error: "Failed to place order" });
  }
});

// Staff summary analytics (calculated strictly from real orders in MongoDB)
app.get(
  "/api/staff/summary",
  requireAuth,
  requireRole("staff"),
  async (req, res) => {
    try {
      const [foods, orders] = await Promise.all([
        Food.find().sort({ id: 1 }).select("-_id"),
        Order.find().sort({ id: -1 }).select("-_id"),
      ]);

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
        orders,
        itemDemand,
      });
    } catch {
      res.status(500).json({ error: "Failed to load staff summary" });
    }
  }
);

const dns = require("node:dns");

async function connectToMongo() {
  try {
    await mongoose.connect(MONGODB_URI);
  } catch (err) {
    if (
      MONGODB_URI.startsWith("mongodb+srv://") &&
      err.message &&
      err.message.includes("querySrv ECONNREFUSED")
    ) {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
      await mongoose.connect(MONGODB_URI);
      return;
    }
    throw err;
  }
}

async function startServer() {
  try {
    await connectToMongo();
    console.log("Connected to MongoDB Atlas");
    await seedDatabase();
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("Failed to connect to MongoDB:", err.message);
    process.exit(1);
  }
}

startServer();
