let express = require("express");
let app = express();
let path = require("path");
let bodyParser = require("body-parser");
let session = require("express-session");
let multer = require("multer");
let fs = require("fs");

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.static(path.join(__dirname, "public")));

const userImageDir = path.join(__dirname, "public", "images", "users");

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, userImageDir);
  },
  filename: function (req, file, cb) {
    cb(null, path.basename(file.originalname));
  },
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // Limit file size to 5MB
  fileFilter: (req, file, cb) => {
    let validName = /^[a-zA-Z0-9_\-\.]+\.jpg+$/.test(file.originalname);
    if (file.mimetype === "image/jpeg" && validName) {
      cb(null, true);
    } else {
      cb(new Error("only image files are allowed!"), false);
    }
  },
});

const port = process.env.PORT || 3000;

const knex = require("knex")({
  client: "pg",
  connection: {
    host: process.env.DB_HOST || "localhost",
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "srca",
    port: process.env.DB_PORT || 5432,
  },
});

app.use(
  session({
    secret: process.env.SESSION_SECRET || "cougar_bytes_secret",
    resave: false,
    saveUninitialized: false,
  })
);

function requireLogin(req, res, next) {
  if (req.session.loggedIn) {
    next();
  } else {
    res.redirect("/");
  }
}

app.get("/", (req, res) => {
  console.log(req.hostname);
  console.log(req.url);
  res.render("index", { loggedIn: req.session.loggedIn });
});

app.listen(port, () => console.log("The server is listening for a client."));
