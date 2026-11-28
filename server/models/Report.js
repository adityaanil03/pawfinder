const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema({
    status: {
        type: String,
        enum: ["Lost", "Found"],
        required: true
    },
    pet: {
        type: String,
        required: true,
        trim: true
    },
    petType: {
        type: String,
        trim: true
    },
    location: {
        type: String,
        required: true,
        trim: true
    },
    latitude: {
        type: Number
    },
    longitude: {
        type: Number
    },
    contact: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        trim: true,
        maxlength: 2000
    },
    image: {
        type: String
    },
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    }
}, { timestamps: true });

module.exports = mongoose.model("Report", reportSchema);
