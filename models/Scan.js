import mongoose from "mongoose";

const scanSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    medicineName: {
      type: String,
      required: true,
      trim: true,
    },
    genericFormula: {
      type: String,
      default: "",
      trim: true,
    },
    manufacturer: {
      type: String,
      default: "",
      trim: true,
    },
    batchNumber: {
      type: String,
      default: "",
      trim: true,
    },
    expiryDate: {
      type: String,
      default: "Unreadable",
      trim: true,
    },
    expiryStatus: {
      type: String,
      enum: ["safe", "expiring_soon", "expired", "unreadable"],
      default: "unreadable",
    },
    authenticityStatus: {
      type: String,
      enum: ["looks_authentic", "suspicious", "unverified"],
      default: "unverified",
    },
    authenticityNotes: {
      type: String,
      default: "",
      trim: true,
    },
    usesEnglish: {
      type: String,
      required: true,
      trim: true,
    },
    usesUrdu: {
      type: String,
      required: true,
      trim: true,
    },
    dosageGuidanceEnglish: {
      type: String,
      required: true,
      trim: true,
    },
    dosageGuidanceUrdu: {
      type: String,
      required: true,
      trim: true,
    },
    warningsEnglish: {
      type: [String],
      default: [],
    },
    warningsUrdu: {
      type: [String],
      default: [],
    },
    confidenceScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 80,
    },
    imagePreview: {
      type: String,
      default: "",
    },
    scanType: {
      type: String,
      enum: ["strip", "medicine", "prescription"],
      default: "strip",
    },
    prescriptionData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    brandName: {
      type: String,
      default: "",
      trim: true,
    },
    unreadable: {
      type: Boolean,
      default: false,
    },
    category: {
      type: String,
      default: "",
      trim: true,
    },
    drugClass: {
      type: String,
      default: "",
      trim: true,
    },
    verificationStatus: {
      type: String,
      default: "",
      trim: true,
    },
    packaging: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    schedule: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    interactions: {
      type: [String],
      default: [],
    },
    availability: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    genericAlternatives: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    dailySchedule: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    sideEffectsEnglish: {
      type: [String],
      default: [],
    },
    sideEffectsUrdu: {
      type: [String],
      default: [],
    },
    imageHash: {
      type: String,
      default: "",
      index: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: false,
  }
);

scanSchema.index({ userId: 1, createdAt: -1 });
scanSchema.index({ userId: 1, imageHash: 1 });

const Scan = mongoose.models.Scan || mongoose.model("Scan", scanSchema);

export default Scan;
