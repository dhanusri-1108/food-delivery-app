const bcrypt = require("bcryptjs");
const { Counter, Food, User } = require("./models");

const INITIAL_FOODS = [
  { id: 1, name: "Butter Chicken", price: 320, category: "Main Course", rating: 4.8, image: "/images/butter-chicken.jpg" },
  { id: 2, name: "Paneer Tikka", price: 240, category: "Starters", rating: 4.7, image: "/images/paneer-tikka.jpg" },
  { id: 3, name: "Masala Dosa", price: 120, category: "South Indian", rating: 4.6, image: "/images/masala-dosa.jpg" },
  { id: 4, name: "Chicken Biryani", price: 280, category: "Rice & Biryani", rating: 4.9, image: "/images/chicken-biryani.jpg" },
  { id: 5, name: "Garlic Naan", price: 60, category: "Breads", rating: 4.5, image: "/images/garlic-naan.jpg" },
  { id: 6, name: "Gulab Jamun", price: 90, category: "Desserts", rating: 4.8, image: "/images/gulab-jamun.jpg" },
  { id: 7, name: "Palak Paneer", price: 260, category: "Main Course", rating: 4.6, image: "/images/palak-paneer.jpg" },
  { id: 8, name: "Dal Makhani", price: 230, category: "Main Course", rating: 4.7, image: "/images/dal-makhani.jpg" },
  { id: 9, name: "Samosa Chaat", price: 110, category: "Starters", rating: 4.5, image: "/images/samosa-chaat.jpg" },
  { id: 10, name: "Idli Sambar", price: 100, category: "South Indian", rating: 4.4, image: "/images/idli-sambar.jpg" },
  { id: 11, name: "Veg Dum Biryani", price: 220, category: "Rice & Biryani", rating: 4.6, image: "/images/veg-biryani.jpg" },
  { id: 12, name: "Tandoori Roti", price: 40, category: "Breads", rating: 4.4, image: "/images/tandoori-roti.jpg" },
  { id: 13, name: "Mango Lassi", price: 95, category: "Beverages", rating: 4.8, image: "/images/mango-lassi.jpg" },
  { id: 14, name: "Masala Chai", price: 50, category: "Beverages", rating: 4.7, image: "/images/masala-chai.jpg" },
];

async function seedAccountIfMissing(idEnv, nameEnv, passwordEnv, role) {
  const rawId = process.env[idEnv];
  const rawName = process.env[nameEnv];
  const rawPassword = process.env[passwordEnv];
  if (!rawId || !rawPassword) return;

  const normalizedId = rawId.trim().toLowerCase();
  const existing = await User.findOne({ id: normalizedId });
  if (existing) return;

  const passwordHash = await bcrypt.hash(rawPassword, 10);
  await User.create({
    id: normalizedId,
    name: (rawName || rawId).trim(),
    role,
    passwordHash,
  });
}

async function seedDatabase() {
  await Promise.all([
    seedAccountIfMissing("DEMO_USER1_ID", "DEMO_USER1_NAME", "DEMO_USER1_PASSWORD", "user"),
    seedAccountIfMissing("DEMO_USER2_ID", "DEMO_USER2_NAME", "DEMO_USER2_PASSWORD", "user"),
    seedAccountIfMissing("STAFF1_ID", "STAFF1_NAME", "STAFF1_PASSWORD", "staff"),
    seedAccountIfMissing("STAFF2_ID", "STAFF2_NAME", "STAFF2_PASSWORD", "staff"),
  ]);

  const foodCount = await Food.countDocuments();
  if (foodCount === 0) {
    await Food.insertMany(INITIAL_FOODS);
    await Counter.findOneAndUpdate(
      { _id: "foodId" },
      { $max: { seq: INITIAL_FOODS.length } },
      { upsert: true }
    );
  } else {
    await Promise.all(
      INITIAL_FOODS.map((food) =>
        Food.updateOne({ id: food.id }, { $set: { image: food.image } })
      )
    );
  }
}

module.exports = { seedDatabase };
