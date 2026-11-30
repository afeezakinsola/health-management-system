
const mongoose = require("mongoose");

const certificateSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    issuingOrganization: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    issueDate: {
      type: Date,
    },
    expiryDate: {
      type: Date,
    },
    documentKey: {
      type: String,
      trim: true,
    },
  },
  { _id: true }
);

const userSchema = new mongoose.Schema(
  {
    // --------------------------------------------------
    // BASIC IDENTITY
    // --------------------------------------------------

    // Kept for compatibility with existing authentication code.
    // Automatically generated from firstName and lastName.
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    firstName: {
      type: String,
      trim: true,
      maxlength: 50,
    },

    lastName: {
      type: String,
      trim: true,
      maxlength: 50,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 150,
    },

    password: {
      type: String,
      required: true,
      select: false,
    },

    // --------------------------------------------------
    // ROLE AND HOSPITAL
    // --------------------------------------------------

    role: {
      type: String,
      enum: ["admin", "doctor", "nurse"],
      required: true,
      index: true,
    },

    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    staffId: {
      type: String,
      required: true,
      trim: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    tokenVersion: {
      type: Number,
      default: 0,
    },

    // --------------------------------------------------
    // PERSONAL INFORMATION
    // --------------------------------------------------

    nin: {
      type: String,
      trim: true,
      select: false,
    },

    dob: {
      type: Date,
    },

    gender: {
      type: String,
      enum: ["male", "female", "other"],
    },

    phone: {
      type: String,
      trim: true,
      maxlength: 30,
    },

    address: {
      type: String,
      trim: true,
      maxlength: 300,
    },

    stateOfOrigin: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    lgaOfOrigin: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    // --------------------------------------------------
    // PROFESSIONAL / EDUCATIONAL INFORMATION
    // --------------------------------------------------

    institution: {
      type: String,
      trim: true,
      maxlength: 200,
    },

    qualification: {
      type: String,
      trim: true,
      maxlength: 150,
    },

    graduationYear: {
      type: Number,
      min: 1950,
      max: 2100,
    },

    specialization: {
      type: String,
      trim: true,
      maxlength: 150,
    },

    professionalBody: {
      type: String,
      trim: true,
      maxlength: 150,
    },

    registrationNumber: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    licenseExpiryDate: {
      type: Date,
    },

    // Store a private storage key/path, not a public document URL.
    licenseDocumentKey: {
      type: String,
      trim: true,
      select: false,
    },

    additionalCertificates: {
      type: [certificateSchema],
      default: [],
    },

    dateEmployed: {
      type: Date,
    },

    // --------------------------------------------------
    // INVITATION AND PASSWORD SETUP
    // --------------------------------------------------

    invitationTokenHash: {
      type: String,
      select: false,
    },

    invitationExpiresAt: {
      type: Date,
      select: false,
    },

    passwordSetAt: {
      type: Date,
    },

    // --------------------------------------------------
    // PROFESSIONAL CREDENTIAL REVIEW
    // --------------------------------------------------

    credentialStatus: {
      type: String,
      enum: ["not_required", "pending", "verified", "rejected"],
      default: "pending",
    },

    credentialReviewedAt: {
      type: Date,
    },

    credentialReviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    credentialReviewNote: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  {
    timestamps: true,
  }
);

// --------------------------------------------------
// NAME COMPATIBILITY
// --------------------------------------------------

// Existing parts of the application use user.name.
// Keep it synchronized when firstName/lastName are supplied.
userSchema.pre("validate", function () {
  if (this.firstName || this.lastName) {
    this.name = [this.firstName, this.lastName]
      .filter(Boolean)
      .join(" ")
      .trim();
  }
});

// --------------------------------------------------
// INDEXES
// --------------------------------------------------

// A staff ID only needs to be unique within its hospital.
userSchema.index(
  { hospital: 1, staffId: 1 },
  { unique: true }
);

// Helps retrieve staff belonging to a hospital by role.
userSchema.index({ hospital: 1, role: 1, isActive: 1 });

module.exports =
  mongoose.models.User || mongoose.model("User", userSchema);