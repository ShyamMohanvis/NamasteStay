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
const { seedListingsIfEmpty } = require("./utils/seedListings.js");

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

// Connect BEFORE creating the Mongo session store. connect-mongo opens
// its own MongoClient connection; if the Atlas host does not resolve
// (cluster deleted/paused -> querySrv ENOTFOUND) that promise rejects
// unhandled and Node crashes the whole process, even though the
// mongoose.connect() rejection above was caught. So: prove the DB is
// reachable first, reuse that client for sessions, and fall back to
// in-memory sessions (app stays up, /healthz green) when it is not.
async function connectDb() {
  if (!dbUrl) {
    console.warn(
      "[NamasteStay] ATLASDB_URL/MONGODB_URI missing or not a valid " +
        "mongodb:// URL — starting without a database. " +
        "Set a real Atlas connection string in the Render dashboard " +
        "(Environment tab), then redeploy."
    );
    return undefined;
  }
  try {
    await mongoose.connect(dbUrl, { serverSelectionTimeoutMS: 5000 });
    console.log("connected to DB");
    // Brand-new cluster = empty listings page. Seed sample listings
    // once; a no-op when listings already exist. Never crash boot.
    try {
      await seedListingsIfEmpty();
    } catch (seedErr) {
      console.error("Listing seed failed (app continues):", seedErr.message);
    }
  } catch (err) {
    console.error("DB connection error:", err.message);
    console.warn(
      "[NamasteStay] Database unreachable (Atlas cluster may be " +
        "deleted or paused). Starting WITHOUT a database so the " +
        "deploy stays up; listings/login will fail until a working " +
        "ATLASDB_URL is set in Render and the service redeploys."
    );
    // Fail queries fast instead of buffering them for 10s per request.
    mongoose.set("bufferCommands", false);
    return undefined;
  }
  try {
    const store = MongoStore.create({
      clientPromise: Promise.resolve(mongoose.connection.getClient()),
      crypto: {
        secret: sessionSecret,
      },
      touchAfter: 24 * 3600,
    });
    store.on("error", (err) => {
      console.log("ERROR IN MONGO SESSION STORE", err.message);
    });
    return store;
  } catch (err) {
    console.log("Mongo session store disabled:", err.message);
    return undefined;
  }
}

// Last-resort guard: a stray rejected promise from a DB/driver
// background task must log, not take the whole site down.
process.on("unhandledRejection", (err) => {
  console.error("Unhandled rejection (kept alive):", err && err.message);
});

async function start() {
  const store = await connectDb();

  // View engine setup
  app.set("view engine", "ejs");
  app.set("views", path.join(__dirname, "views"));
  app.set("layout", "layouts/boilerplate");

  // Middleware (correct order)
  app.use(expressLayouts);
  app.use(express.static(path.join(__dirname, "public")));
  app.use(express.urlencoded({ extended: true }));
  app.use(methodOverride("_method"));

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
}

start().catch((err) => {
  console.error("Startup error:", err);
});
