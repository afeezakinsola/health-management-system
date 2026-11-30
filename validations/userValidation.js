
const Joi = require("joi");

// --------------------------------------------------
// EXISTING REGISTRATION VALIDATION
// --------------------------------------------------

// Retained for compatibility with existing code.
// Public registration remains disabled in your routes.
const registerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required(),

  email: Joi.string().trim().lowercase().email().required(),

  password: Joi.string()
    .min(8)
    .pattern(/^(?=.*[!@#$%^&*(),.?":{}|<>]).+$/)
    .required(),

  role: Joi.string()
    .trim()
    .lowercase()
    .valid("doctor", "nurse")
    .required(),
});

// --------------------------------------------------
// LOGIN VALIDATION
// --------------------------------------------------

const loginSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().required(),

  password: Joi.string().required(),
});

// --------------------------------------------------
// CREATE STAFF VALIDATION
// --------------------------------------------------

// Admin creates the staff profile.
// Staff will set their own password through the invitation flow.
const createStaffSchema = Joi.object({
  firstName: Joi.string().trim().min(2).max(50).required(),

  lastName: Joi.string().trim().min(2).max(50).required(),

  email: Joi.string().trim().lowercase().email().required(),

  role: Joi.string()
    .trim()
    .lowercase()
    .valid("doctor", "nurse")
    .required(),

  nin: Joi.string()
    .trim()
    .pattern(/^\d{11}$/)
    .allow("", null),

  dob: Joi.date()
    .max("now")
    .allow(null),

  gender: Joi.string()
    .valid("male", "female", "other")
    .allow("", null),

  phone: Joi.string()
    .trim()
    .max(30)
    .allow("", null),

  address: Joi.string()
    .trim()
    .max(300)
    .allow("", null),

  stateOfOrigin: Joi.string()
    .trim()
    .max(100)
    .allow("", null),

  lgaOfOrigin: Joi.string()
    .trim()
    .max(100)
    .allow("", null),

  institution: Joi.string()
    .trim()
    .max(200)
    .allow("", null),

  qualification: Joi.string()
    .trim()
    .max(150)
    .allow("", null),

  graduationYear: Joi.number()
    .integer()
    .min(1950)
    .max(2100)
    .allow(null),

  specialization: Joi.string()
    .trim()
    .max(150)
    .allow("", null),

  professionalBody: Joi.string()
    .trim()
    .max(150)
    .allow("", null),

  registrationNumber: Joi.string()
    .trim()
    .max(100)
    .allow("", null),

  licenseExpiryDate: Joi.date()
    .allow(null),

  dateEmployed: Joi.date()
    .max("now")
    .allow(null),

  additionalCertificates: Joi.array()
    .items(
      Joi.object({
        name: Joi.string().trim().max(150).required(),

        issuingOrganization: Joi.string()
          .trim()
          .max(150)
          .allow("", null),

        issueDate: Joi.date().allow(null),

        expiryDate: Joi.date().allow(null),
      }).unknown(false)
    )
    .max(20)
    .default([]),
}).unknown(false);

// --------------------------------------------------
// UPDATE STAFF PROFILE VALIDATION
// --------------------------------------------------

// Fields that an admin may update through the staff profile endpoint.
// Hospital, role, staffId, password and account status are deliberately
// excluded; they need separate, controlled operations.
const updateStaffSchema = Joi.object({
  firstName: Joi.string().trim().min(2).max(50),

  lastName: Joi.string().trim().min(2).max(50),

  email: Joi.string().trim().lowercase().email(),

  nin: Joi.string()
    .trim()
    .pattern(/^\d{11}$/)
    .allow("", null),

  dob: Joi.date()
    .max("now")
    .allow(null),

  gender: Joi.string()
    .valid("male", "female", "other")
    .allow("", null),

  phone: Joi.string()
    .trim()
    .max(30)
    .allow("", null),

  address: Joi.string()
    .trim()
    .max(300)
    .allow("", null),

  stateOfOrigin: Joi.string()
    .trim()
    .max(100)
    .allow("", null),

  lgaOfOrigin: Joi.string()
    .trim()
    .max(100)
    .allow("", null),

  institution: Joi.string()
    .trim()
    .max(200)
    .allow("", null),

  qualification: Joi.string()
    .trim()
    .max(150)
    .allow("", null),

  graduationYear: Joi.number()
    .integer()
    .min(1950)
    .max(2100)
    .allow(null),

  specialization: Joi.string()
    .trim()
    .max(150)
    .allow("", null),

  professionalBody: Joi.string()
    .trim()
    .max(150)
    .allow("", null),

  registrationNumber: Joi.string()
    .trim()
    .max(100)
    .allow("", null),

  licenseExpiryDate: Joi.date()
    .allow(null),

  dateEmployed: Joi.date()
    .max("now")
    .allow(null),
})
  .min(1)
  .unknown(false);

// --------------------------------------------------
// EXISTING GENERAL USER UPDATE VALIDATION
// --------------------------------------------------

// Retained for existing authController code.
// We will refactor the controller to use updateStaffSchema
// for staff profile updates.
const updateUserSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120),

  email: Joi.string().trim().lowercase().email(),

  role: Joi.string()
    .trim()
    .lowercase()
    .valid("doctor", "nurse"),
})
  .or("name", "email", "role")
  .unknown(false);

module.exports = {
  registerSchema,
  loginSchema,
  createStaffSchema,
  updateStaffSchema,
  updateUserSchema,
};