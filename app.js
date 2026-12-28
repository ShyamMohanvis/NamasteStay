const path = require("path");
if (process.env.NODE_ENV != "production") {
  require("dotenv").config({ path: path.join(__dirname, ".env") });
}

const express = require("express");
const app = express();

// Render health check FIRST — before DB, session, passport or any
// middleware that can hang/fail when env vars are missing or wrong.
// If this route is behind the Mongo session store, a bad ATLASDB_URL
// makes every health check fail and Render marks the deploy failed.
app.get("/healthz", (req, res) => {
  res.status(200).send("ok");
});

const mongoose = require("mongoose");
const methodOverride = require("method-override");
const ExpressError = require("./utils/ExpressError.js");
const listings = require("./routes/listing.js");
const reviews = require("./routes/review.js");
const expressLayouts = require("express-ejs-layouts");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const flash = require("connect-flash");
const passport = require("passport");
const LocalStrategy = require("passport-local");
const User = require("./models/user.js");
const userRouter = require("./routes/user.js");

// Accept both env names (Render blueprint historically used MONGODB_URI).
// Only trust values that actually look like a Mongo connection string —
// a placeholder like "mongodb+srv://<username>:..." or a stray value
// must not crash boot or poison the session store.
const rawDbUrl = (process.env.ATLASDB_URL || process.env.MONGODB_URI || "").trim();
const dbUrl =
  /^mongodb(\+srv)?:\/\//.test(rawDbUrl) && !rawDbUrl.includes("<")
    ? rawDbUrl
    : null;
const sessionSecret = process.env.SECRET || "namastestay-insecure-dev-secret";

if (dbUrl) {
  mongoose
    .connect(dbUrl, { serverSelectionTimeoutMS: 10000 })
    .then(() => {
      console.log("connected to DB");
    })
    .catch((err) => {
      console.log("DB connection error", err.message);
    });
} else {
  console.warn(
    "[NamasteStay] ATLASDB_URL/MONGODB_URI missing or not a valid " +
      "mongodb:// URL — starting without a database. " +
      "Set a real Atlas connection string in the Render dashboard " +
      "(Environment tab), then redeploy."
  );
}

// View engine setup
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.set("layout", "layouts/boilerplate");

// Middleware (correct order)
app.use(expressLayouts);
app.use(express.static(path.join(__dirname, "public")));
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride("_method"));

// Only use the Mongo session store with a valid DB URL, and never let
// store construction kill the process.
let store;
if (dbUrl) {
  try {
    store = MongoStore.create({
      mongoUrl: dbUrl,
      crypto: {
        secret: sessionSecret,
      },
      touchAfter: 24 * 3600,
    });
    store.on("error", (err) => {
      console.log("ERROR IN MONGO SESSION STORE", err.message);
    });
  } catch (err) {
    console.log("Mongo session store disabled:", err.message);
    store = undefined;
  }
}

const sessionOptions = {
  store,
  secret: sessionSecret,
  resave: false,
  saveUninitialized: true,
  cookie: {
    expires: Date.now() + 7 * 24 * 60 * 60 * 1000,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    httpOnly: true,
  },
};

app.use(session(sessionOptions));
app.use(flash());
app.use(passport.initialize());
app.use(passport.session());
passport.use(new LocalStrategy(User.authenticate()));

passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

app.use((req, res, next) => {
  res.locals.success = req.flash("success");
  res.locals.error = req.flash("error");
  res.locals.currUser = req.user;
  next();
});

app.get("/", (req, res) => {
  res.redirect("/listings");
});

app.use("/listings", listings);
app.use("/listings/:id/reviews", reviews);
app.use("/", userRouter);
app.all("*", (req, res, next) => {
  next(new ExpressError(404, "Page Not FOUND"));
});

app.use((err, req, res, next) => {
  let { statusCode = 500, message = "Something went wrong" } = err;
  res.status(statusCode).render("error.ejs", { message });
});

// Render assigns the port via PORT and routes to 0.0.0.0.
const port = process.env.PORT || 8080;
app.listen(port, "0.0.0.0", () => {
  console.log(`Server listening on port ${port}`);
});
