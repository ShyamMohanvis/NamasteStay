// Seed sample listings when the database is empty (e.g. a brand-new
// Atlas cluster). Runs on startup from app.js after a successful DB
// connection; it is a no-op once any listing exists, so real user
// listings are never duplicated or overwritten.
const Listing = require("../models/listing.js");
const User = require("../models/user.js");

const img = (id) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=80`;

const sampleListings = [
  {
    title: "Cozy Beachfront Cottage",
    description:
      "Wake up to the sound of waves in this cozy beachfront cottage in Goa. Perfect for couples, with a private sit-out, fast Wi-Fi and the beach a two-minute walk away.",
    image: { url: img("photo-1499793983690-e29da59ef1c2"), filename: "seed-beachfront-cottage" },
    price: 3500,
    location: "Candolim, Goa",
    country: "India",
  },
  {
    title: "Mountain View Cabin in Manali",
    description:
      "A warm wooden cabin facing snow-capped peaks in Manali. Bonfire pit, mountain-view balcony and home-style breakfast on request.",
    image: { url: img("photo-1518780664697-55e3ad937233"), filename: "seed-manali-cabin" },
    price: 2800,
    location: "Manali, Himachal Pradesh",
    country: "India",
  },
  {
    title: "Luxury Pool Villa, Udaipur",
    description:
      "Private pool villa with lake views in Udaipur. Three bedrooms, a chef on call and sunset views over the Aravalli hills.",
    image: { url: img("photo-1512917774080-9991f1c4c750"), filename: "seed-udaipur-villa" },
    price: 12000,
    location: "Udaipur, Rajasthan",
    country: "India",
  },
  {
    title: "Modern Studio near Hauz Khas",
    description:
      "Bright modern studio in South Delhi, ideal for work trips. Dedicated workspace, kitchenette and metro station nearby.",
    image: { url: img("photo-1522708323590-d24dbb6b0267"), filename: "seed-delhi-studio" },
    price: 2200,
    location: "New Delhi",
    country: "India",
  },
  {
    title: "Heritage Haveli Stay, Jaipur",
    description:
      "Stay in a restored heritage haveli in the Pink City. Courtyard breakfast, traditional decor and walking distance to Hawa Mahal.",
    image: { url: img("photo-1566073771259-6a8506099945"), filename: "seed-jaipur-haveli" },
    price: 4500,
    location: "Jaipur, Rajasthan",
    country: "India",
  },
  {
    title: "Lakeside Retreat in Nainital",
    description:
      "Peaceful lakeside retreat surrounded by pine forests. Boating, nature walks and misty mornings included.",
    image: { url: img("photo-1470770841072-f978cf4d019e"), filename: "seed-nainital-lake" },
    price: 3200,
    location: "Nainital, Uttarakhand",
    country: "India",
  },
  {
    title: "Skyline Apartment, Mumbai",
    description:
      "High-rise apartment with a sea-facing balcony in Bandra. Gym, pool access and cafes right downstairs.",
    image: { url: img("photo-1502672260266-1c1ef2d93688"), filename: "seed-mumbai-apartment" },
    price: 6500,
    location: "Mumbai, Maharashtra",
    country: "India",
  },
  {
    title: "Backwater Houseboat, Alleppey",
    description:
      "A traditional Kerala houseboat gliding through the Alleppey backwaters. All meals on board, sunset deck and complete privacy.",
    image: { url: img("photo-1501785888041-af3ef285b470"), filename: "seed-alleppey-houseboat" },
    price: 9000,
    location: "Alleppey, Kerala",
    country: "India",
  },
  {
    title: "Resort Suite with Infinity Pool",
    description:
      "Five-star resort suite with an infinity pool, spa access and beach club entry. Ideal for a special-occasion getaway.",
    image: { url: img("photo-1520250497591-112f2f40a3f4"), filename: "seed-resort-suite" },
    price: 15000,
    location: "Bengaluru, Karnataka",
    country: "India",
  },
  {
    title: "Alpine Chalet, Swiss Alps",
    description:
      "A classic alpine chalet with fireplace and panoramic mountain views. Ski lifts five minutes away in winter, hiking trails in summer.",
    image: { url: img("photo-1506905925346-21bda4d32df4"), filename: "seed-swiss-chalet" },
    price: 18000,
    location: "Zermatt",
    country: "Switzerland",
  },
  {
    title: "Chic City Loft, Paris",
    description:
      "Sun-filled Parisian loft with a balcony over a quiet street. Metro, bakeries and museums all within a short walk.",
    image: { url: img("photo-1493809842364-78817add7ffb"), filename: "seed-paris-loft" },
    price: 11000,
    location: "Paris",
    country: "France",
  },
  {
    title: "Desert Camp under the Stars",
    description:
      "Luxury desert camp near Jaisalmer with camel safari, folk music at dinner and the clearest night sky you will ever see.",
    image: { url: img("photo-1512918728675-ed5a9ecdebfd"), filename: "seed-desert-camp" },
    price: 5500,
    location: "Jaisalmer, Rajasthan",
    country: "India",
  },
];

async function seedListingsIfEmpty() {
  const count = await Listing.countDocuments();
  if (count > 0) {
    console.log(`[NamasteStay] ${count} listings already in DB — skipping seed.`);
    return 0;
  }

  // Demo owner for the sample listings. Created without a password
  // hash, so this account cannot be logged into.
  let owner = await User.findOne({ username: "NamasteStay" });
  if (!owner) {
    owner = await new User({
      username: "NamasteStay",
      email: "demo@namastestay.local",
    }).save();
  }

  const docs = sampleListings.map((listing) => ({ ...listing, owner: owner._id }));
  await Listing.insertMany(docs);
  console.log(`[NamasteStay] Seeded ${docs.length} sample listings into empty DB.`);
  return docs.length;
}

module.exports = { seedListingsIfEmpty, sampleListings };
