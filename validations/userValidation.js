
const Joi = require("joi");

// --------------------------------------------------
// REGISTRATION VALIDATION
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
// CHANGE PASSWORD VALIDATION
// --------------------------------------------------

// Used when staff members change their temporary password.
// The new password must contain uppercase, lowercase,
// a number, and a special character.
const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required().messages({
    "any.required": "Current password is required.",
    "string.empty": "Current password is required.",
  }),

  newPassword: Joi.string()
    .min(8)
    .pattern(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/)
    .required()
    .messages({
      "string.min": "New password must be at least 8 characters.",
      "string.pattern.base":
        "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character.",
      "any.required": "New password is required.",
      "string.empty": "New password is required.",
    }),
}).unknown(false);

// --------------------------------------------------
// CREATE STAFF VALIDATION
// --------------------------------------------------

// Admin creates the staff profile and supplies a temporary password.
// The backend must hash the password before storing it.
// Staff must change it before receiving normal system access.
const createStaffSchema = Joi.object({
  firstName: Joi.string().trim().min(2).max(50).required(),

  lastName: Joi.string().trim().min(2).max(50).required(),

  email: Joi.string().trim().lowercase().email().required(),

  role: Joi.string()
    .trim()
    .lowercase()
    .valid("doctor", "nurse")
    .required(),

  // Temporary password supplied by the administrator.
  temporaryPassword: Joi.string()
    .min(8)
    .pattern(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/)
    .required()
    .messages({
      "string.min":
        "Temporary password must be at least 8 characters.",
      "string.pattern.base":
        "Temporary password must contain uppercase, lowercase, a number, and a special character.",
      "any.required": "Temporary password is required.",
      "string.empty": "Temporary password is required.",
    }),

  // Must match the temporary password.
  confirmTemporaryPassword: Joi.string()
    .valid(Joi.ref("temporaryPassword"))
    .required()
    .messages({
      "any.only": "Temporary passwords do not match.",
      "any.required": "Please confirm the temporary password.",
      "string.empty": "Please confirm the temporary password.",
    }),

  nin: Joi.string()
    .trim()
    .pattern(/^\d{11}$/)
    .required(),

  dob: Joi.date().max("now").required(),

  gender: Joi.string()
    .valid("male", "female", "other")
    .required(),

  phone: Joi.string().trim().min(7).max(30).required(),

  address: Joi.string().trim().min(5).max(300).required(),

  stateOfOrigin: Joi.string().trim().min(2).max(100).required(),

  lgaOfOrigin: Joi.string().trim().min(2).max(100).required(),

  institution: Joi.string().trim().min(2).max(200).required(),

  qualification: Joi.string().trim().min(2).max(150).required(),

  graduationYear: Joi.number()
    .integer()
    .min(1950)
    .max(new Date().getFullYear())
    .required(),

  specialization: Joi.string().trim().min(2).max(150).required(),

  professionalBody: Joi.string().trim().min(2).max(150).required(),

  registrationNumber: Joi.string().trim().min(2).max(100).required(),

  licenseExpiryDate: Joi.date().min("now").required(),

  dateEmployed: Joi.date().max("now").required(),

  additionalCertificates: Joi.array()
    .items(
      Joi.object({
        name: Joi.string().trim().max(150).required(),

        issuingOrganization: Joi.string()
          .trim()
          .max(150)
          .allow(""),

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

// Admin may update staff profile information.
// Hospital, role, staffId, password and account status
// require separate, controlled operations.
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

  licenseExpiryDate: Joi.date().allow(null),

  dateEmployed: Joi.date()
    .max("now")
    .allow(null),
})
  .min(1)
  .unknown(false);

// --------------------------------------------------
// GENERAL USER UPDATE VALIDATION
// --------------------------------------------------

// Retained for compatibility with existing authController code.
// Staff profile updates should use updateStaffSchema.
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

// --------------------------------------------------
// EXPORTS
// --------------------------------------------------

module.exports = {
  registerSchema,
  loginSchema,
  changePasswordSchema,
  createStaffSchema,
  updateStaffSchema,
  updateUserSchema,
};