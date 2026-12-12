import mongoose from "mongoose";

const cabinetItemSchema = new mongoose.Schema(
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
    dosageSchedule: {
      type: String,
      default: "",
      trim: true,
    },
    quantity: {
      type: Number,
      min: 0,
      default: null,
    },
    familyMember: {
      type: String,
      default: "Self",
      trim: true,
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    sourceScanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Scan",
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  }
);

cabinetItemSchema.index({ userId: 1, createdAt: -1 });

const CabinetItem =
  mongoose.models.CabinetItem || mongoose.model("CabinetItem", cabinetItemSchema);

export default CabinetItem;
