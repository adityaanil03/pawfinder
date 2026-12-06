const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const User = require("./models/User");
const Report = require("./models/Report");
const Adoption = require("./models/Adoption");
const authMiddleware = require("./middleware/auth");
const ImageKit = require("imagekit");
const multer = require("multer");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

const imagekit = new ImageKit({
    publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT
});

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype))
});

app.post("/upload", authMiddleware, upload.single("image"), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: "Image is required." });
        }

        const result = await imagekit.upload({
            file: req.file.buffer.toString("base64"),
            fileName: `pet-${Date.now()}`,
            folder: "/pawfinder/pet-reports"
        });

        res.json({ imageUrl: result.url });

    } catch (error) {
        console.error("ImageKit upload error:", error.message);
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


function getTextTokens(value) {
    return String(value || "").toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length > 2);
}

function getDistanceKm(lat1, lon1, lat2, lon2) {
    const toRad = value => value * Math.PI / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

app.get("/reports/:id/matches", async (req, res) => {
    try {
        const report = await Report.findById(req.params.id);
        if (!report) return res.status(404).json({ message: "Report not found" });

        const oppositeStatus = report.status === "Lost" ? "Found" : "Lost";
        const candidates = await Report.find({
            status: oppositeStatus,
            _id: { $ne: report._id }
        }).populate("owner", "name");

        const sourceTokens = new Set([
            ...getTextTokens(report.petType),
            ...getTextTokens(report.pet),
            ...getTextTokens(report.description)
        ]);

        const matches = candidates.map(candidate => {
            let score = 0;
            const reasons = [];
            const candidateType = String(candidate.petType || candidate.pet || "").toLowerCase();
            const sourceType = String(report.petType || report.pet || "").toLowerCase();

            if (sourceType && candidateType && sourceType === candidateType) {
                score += 35;
                reasons.push("Same pet type");
            }

            const candidateTokens = getTextTokens(
                String(candidate.petType || "") + " " + String(candidate.pet || "") + " " + String(candidate.description || "")
            );
            const shared = [...new Set(candidateTokens)].filter(token => sourceTokens.has(token));
            if (shared.length) {
                score += Math.min(25, shared.length * 8);
                reasons.push("Similar description");
            }

            const sourceLocation = String(report.location || "").toLowerCase();
            const candidateLocation = String(candidate.location || "").toLowerCase();
            if (sourceLocation && candidateLocation &&
                (sourceLocation.includes(candidateLocation) || candidateLocation.includes(sourceLocation))) {
                score += 20;
                reasons.push("Similar location");
            }

            let distanceKm = null;
            if ([report.latitude, report.longitude, candidate.latitude, candidate.longitude].every(Number.isFinite)) {
                distanceKm = getDistanceKm(report.latitude, report.longitude, candidate.latitude, candidate.longitude);
                if (distanceKm <= 5) {
                    score += 25;
                    reasons.push("Within 5 km");
                } else if (distanceKm <= 20) {
                    score += 15;
                    reasons.push("Within 20 km");
                }
            }

            return { report: candidate, score: Math.min(score, 100), reasons, distanceKm };
        }).filter(match => match.score >= 20)
          .sort((a, b) => b.score - a.score)
          .slice(0, 10);

        res.json({ matches });
    } catch (error) {
        console.error("Pet matching error:", error);
        res.status(500).json({ message: "Failed to find possible matches" });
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


// Adoption listings and applications
app.get("/adoptions", async (req, res) => {
    try {
        const listings = await Adoption.find().populate("owner", "name").populate("applications.applicant", "name").sort({ createdAt: -1 });
        res.json(listings);
    } catch (error) {
        res.status(500).json({ message: "Failed to retrieve adoption listings" });
    }
});

app.post("/adoptions", authMiddleware, async (req, res) => {
    try {
        const { petName, petType, breed, age, description, location, contact, image } = req.body;
        if (!petName || !petType || !description || !location || !contact) {
            return res.status(400).json({ message: "Pet name, type, description, location and contact are required" });
        }
        const listing = await Adoption.create({ petName, petType, breed, age, description, location, contact, image, owner: req.userId });
        await listing.populate("owner", "name");
        res.status(201).json({ message: "Adoption listing created", listing });
    } catch (error) {
        res.status(500).json({ message: "Failed to create adoption listing" });
    }
});

app.post("/adoptions/:id/apply", authMiddleware, async (req, res) => {
    try {
        const listing = await Adoption.findById(req.params.id);
        if (!listing) return res.status(404).json({ message: "Listing not found" });
        if (listing.status !== "Available") return res.status(400).json({ message: "This pet is no longer available" });
        if (listing.owner.toString() === req.userId) return res.status(400).json({ message: "You cannot apply to adopt your own listing" });
        if (listing.applications.some(a => a.applicant.toString() === req.userId)) return res.status(400).json({ message: "You have already applied" });
        listing.applications.push({ applicant: req.userId, message: req.body.message || "" });
        await listing.save();
        res.status(201).json({ message: "Adoption application submitted" });
    } catch (error) {
        res.status(500).json({ message: "Failed to submit application" });
    }
});

app.patch("/adoptions/:id/applications/:applicationId", authMiddleware, async (req, res) => {
    try {
        const listing = await Adoption.findById(req.params.id);
        if (!listing) return res.status(404).json({ message: "Listing not found" });
        if (listing.owner.toString() !== req.userId) return res.status(403).json({ message: "Only the listing owner can manage applications" });
        const application = listing.applications.id(req.params.applicationId);
        if (!application) return res.status(404).json({ message: "Application not found" });
        if (!["Accepted", "Rejected"].includes(req.body.status)) return res.status(400).json({ message: "Status must be Accepted or Rejected" });
        application.status = req.body.status;
        if (req.body.status === "Accepted") {
            listing.status = "Adopted";
            listing.applications.forEach(a => { if (a._id.toString() !== application._id.toString() && a.status === "Pending") a.status = "Rejected"; });
        }
        await listing.save();
        await listing.populate("owner", "name").populate("applications.applicant", "name");
        res.json({ message: "Application updated", listing });
    } catch (error) {
        res.status(500).json({ message: "Failed to update application" });
    }
});

app.delete("/adoptions/:id", authMiddleware, async (req, res) => {
    try {
        const listing = await Adoption.findById(req.params.id);
        if (!listing) return res.status(404).json({ message: "Listing not found" });
        if (listing.owner.toString() !== req.userId) return res.status(403).json({ message: "Only the listing owner can delete this listing" });
        await listing.deleteOne();
        res.json({ message: "Adoption listing deleted" });
    } catch (error) {
        res.status(500).json({ message: "Failed to delete adoption listing" });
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
