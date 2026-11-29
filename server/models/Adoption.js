const mongoose = require("mongoose");

const applicationSchema = new mongoose.Schema({
    applicant: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    message: { type: String, trim: true, maxlength: 1000, default: "" },
    status: { type: String, enum: ["Pending", "Accepted", "Rejected"], default: "Pending" },
    createdAt: { type: Date, default: Date.now }
});

const adoptionSchema = new mongoose.Schema({
    petName: { type: String, required: true, trim: true },
    petType: { type: String, required: true, trim: true },
    breed: { type: String, trim: true, default: "" },
    age: { type: String, trim: true, default: "" },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    location: { type: String, required: true, trim: true },
    contact: { type: String, required: true, trim: true },
    image: { type: String, default: "" },
    status: { type: String, enum: ["Available", "Adopted"], default: "Available" },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    applications: [applicationSchema]
}, { timestamps: true });

module.exports = mongoose.model("Adoption", adoptionSchema);
