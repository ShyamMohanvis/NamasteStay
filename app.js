const path = require("path");
if (process.env.NODE_ENV != "production") {
  require("dotenv").config({ path: path.join(__dirname, ".env") });
}

const express = require("express");
const app = express();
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

// Render blueprint historically used MONGODB_URI while the app read
// ATLASDB_URL, so the deployed service booted with no DB URL and crashed.
// Accept both names.
const dbUrl = process.env.ATLASDB_URL || process.env.MONGODB_URI;
const sessionSecret = process.env.SECRET || "namastestay-insecure-dev-secret";

if (dbUrl) {
  mongoose
    .connect(dbUrl)
    .then(() => {
      console.log("connected to DB");
    })
    .catch((err) => {
      console.log("DB connection error", err);
    });
} else {
  console.warn(
    "[NamasteStay] ATLASDB_URL/MONGODB_URI not set — starting without a database. " +
      "Set ATLASDB_URL in the Render dashboard."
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

// Only use the Mongo session store when we actually have a DB URL;
// connect-mongo throws on an undefined mongoUrl and kills the deploy.
let store;
if (dbUrl) {
  store = MongoStore.create({
    mongoUrl: dbUrl,
    crypto: {
      secret: sessionSecret,
    },
    touchAfter: 24 * 3600,
  });

  store.on("error", (err) => {
    console.log("ERROR IN MONGO SESSION STORE", err);
  });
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

// Render health check — must not depend on the DB.
app.get("/healthz", (req, res) => {
  res.status(200).send("ok");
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

// Render assigns the port via PORT; hardcoding 8080 makes the deploy
// fail its port scan.
const port = process.env.PORT || 8080;
app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
