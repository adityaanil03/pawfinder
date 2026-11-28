const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const User = require("./models/User");
const Report = require("./models/Report");
const authMiddleware = require("./middleware/auth");
const cloudinary = require("cloudinary").v2;
const multer = require("multer");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype))
});

app.post("/upload", authMiddleware, upload.single("image"), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: "A valid image file is required (JPEG, PNG, WEBP or GIF)." });
        const result = await new Promise((resolve, reject) => {
            cloudinary.uploader.upload_stream({ folder: "pawfinder/pet-reports", resource_type: "image" }, (error, uploaded) => {
                if (error) reject(error);
                else resolve(uploaded);
            }).end(req.file.buffer);
        });
        res.json({ imageUrl: result.secure_url });
    } catch (error) {
        console.error("Cloudinary upload error:", error.message);
        res.status(500).json({ message: "Photo upload failed." });
    }
});

// User registration
app.post("/register", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ message: "Name, email and password are required" });
        }

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            return res.status(400).json({ message: "Email already registered" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = new User({ name, email, password: hashedPassword });
        await newUser.save();

        res.status(201).json({ message: "Registration successful!" });
    } catch (error) {
        res.status(500).json({ message: "Registration failed" });
    }
});

// User login
app.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ message: "Email and password are required" });
        }

        const user = await User.findOne({ email });

        if (!user) {
            return res.status(400).json({ message: "User not found" });
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(400).json({ message: "Invalid password" });
        }

        if (!process.env.JWT_SECRET) {
            return res.status(500).json({ message: "Authentication configuration error" });
        }

        const token = jwt.sign(
            { id: user._id },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        res.json({ message: "Login successful", token });
    } catch (error) {
        res.status(500).json({ message: "Login failed" });
    }
});

// Create a pet report (requires authentication)
app.post("/reports", authMiddleware, async (req, res) => {
    try {
        const { status, pet, petType, location, contact, description, image, latitude, longitude } = req.body;

        if (!["Lost", "Found"].includes(status) || !pet || !location || !contact) {
            return res.status(400).json({
                message: "Status (Lost/Found), pet name, location and contact are required"
            });
        }

        const report = new Report({
            status,
            pet,
            petType,
            location,
            contact,
            description,
            image,
            latitude,
            longitude,
            owner: req.userId
        });

        await report.save();
        res.status(201).json({ message: "Report created successfully", report });
    } catch (error) {
        res.status(500).json({ message: "Failed to create report" });
    }
});

// Retrieve pet reports
app.get("/reports", async (req, res) => {
    try {
        const reports = await Report.find()
            .populate("owner", "name")
            .sort({ createdAt: -1 });

        res.json(reports);
    } catch (error) {
        res.status(500).json({ message: "Failed to retrieve reports" });
    }
});

app.get("/", (req, res) => {
    res.send("PawFinder Backend is Running!");
});

const PORT = process.env.PORT || 5000;

mongoose.connect(process.env.MONGO_URI)
    .then(() => {
        console.log("MongoDB Connected Successfully!");
        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    })
    .catch((error) => {
        console.log("MongoDB Connection Error:", error.message);
    });
