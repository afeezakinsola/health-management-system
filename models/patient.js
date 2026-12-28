
const mongoose = require("mongoose");

// Next-of-kin information.
const nextOfKinSchema = new mongoose.Schema(
  {
    firstName: { type: String, trim: true },
    middleName: { type: String, trim: true },
    lastName: { type: String, trim: true },
    address: { type: String, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    relationship: { type: String, trim: true },
    nin: { type: String, trim: true },
  },
  { timestamps: true }
);

// Vital readings for an individual visit.
const vitalSchema = new mongoose.Schema(
  {
    recordedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    bloodPressure: { type: String, trim: true },
    weight: { type: Number, min: 0 },
    height: { type: Number, min: 0 },
    temperature: { type: Number, min: 0 },
    pulse: { type: Number, min: 0 },
    respiratoryRate: { type: Number, min: 0 },
    bloodGlucose: { type: Number, min: 0 },
    bloodGlucoseUnit: {
      type: String,
      enum: ["mmol/L", "mg/dL"],
    },
    oxygenSaturation: {
      type: Number,
      min: 0,
      max: 100,
    },
    bmi: { type: Number, min: 0 },
  },
  { timestamps: true }
);

// Each visit has its own clinical record.
const visitSchema = new mongoose.Schema(
  {
    visitDate: {
      type: Date,
      default: Date.now,
      required: true,
    },
    diagnosis: { type: String, trim: true },
    treatment: { type: String, trim: true },
    notes: {
      type: String,
      trim: true,
      default: "",
    },
    vitals: [vitalSchema],
  },
  { timestamps: true }
);

const patientSchema = new mongoose.Schema(
  {
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    patientId: {
      type: String,
      trim: true,
      uppercase: true,
    },

    firstName: { type: String, trim: true },
    middleName: { type: String, trim: true },
    lastName: { type: String, trim: true },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    nin: { type: String, trim: true },

    dob: {
      type: Date,
      validate: {
        validator: function (value) {
          return !value || value <= new Date();
        },
        message: "Date of birth cannot be in the future.",
      },
    },

    age: {
      type: Number,
      min: 0,
      max: 120,
    },

    gender: {
      type: String,
      lowercase: true,
      enum: ["male", "female"],
      required: true,
    },

    email: { type: String, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
    stateOfOrigin: { type: String, trim: true },
    lgaOfOrigin: { type: String, trim: true },

    bloodGroup: {
      type: String,
      enum: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
    },

    genotype: {
      type: String,
      enum: ["AA", "AS", "AC", "SS", "SC", "CC"],
    },

    nextOfKin: [nextOfKinSchema],

    // Complete clinical visit history.
    visits: [visitSchema],

    // Legacy fields retained for compatibility.
    dateOfVisits: [{ type: Date }],
    vitals: [vitalSchema],
    diagnosis: { type: String },
    treatment: { type: String },
    notes: { type: String },

    attachments: [String],
  },
  { timestamps: true }
);

// Patient IDs are unique within each hospital.
patientSchema.index(
  { hospital: 1, patientId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      patientId: { $type: "string" },
    },
  }
);

// NIN is unique within each hospital when supplied.
patientSchema.index(
  { hospital: 1, nin: 1 },
  {
    unique: true,
    partialFilterExpression: {
      nin: { $type: "string" },
    },
  }
);

module.exports =
  mongoose.models.Patient || mongoose.model("Patient", patientSchema);