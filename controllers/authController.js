
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const User = require("../models/user");
const Hospital = require("../models/hospital");
const StaffSequence = require("../models/staffSequence");
const logger = require("../utils/logger");
const writeAuditLog = require("../utils/writeAuditLog");
const sendEmail = require("../utils/sendEmail");
const staffInvitationTemplate = require("../utils/emailTemplates/staffInvitation");

const {
  loginSchema,
  createStaffSchema,
  updateStaffSchema,
} = require("../validations/userValidation");

const isValidId = (id) => mongoose.isValidObjectId(id);

const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

// --------------------------------------------------
// SAFE USER RESPONSE
// --------------------------------------------------

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  firstName: user.firstName || "",
  lastName: user.lastName || "",
  email: user.email,
  role: user.role,
  staffId: user.staffId || null,
  hospitalId: user.hospital || null,
  isActive: user.isActive,
  credentialStatus: user.credentialStatus,
  phone: user.phone || "",
  address: user.address || "",
  gender: user.gender || "",
  dob: user.dob || null,
  stateOfOrigin: user.stateOfOrigin || "",
  lgaOfOrigin: user.lgaOfOrigin || "",
  institution: user.institution || "",
  qualification: user.qualification || "",
  graduationYear: user.graduationYear || null,
  specialization: user.specialization || "",
  professionalBody: user.professionalBody || "",
  registrationNumber: user.registrationNumber || "",
  licenseExpiryDate: user.licenseExpiryDate || null,
  dateEmployed: user.dateEmployed || null,
  additionalCertificates: user.additionalCertificates || [],
  passwordSetAt: user.passwordSetAt || null,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

// --------------------------------------------------
// STAFF ID GENERATION
// --------------------------------------------------

const generateStaffId = async (hospitalId, role) => {
  const sequence = await StaffSequence.findOneAndUpdate(
    {
      hospital: hospitalId,
      role,
    },
    {
      $inc: { sequence: 1 },
      $setOnInsert: {
        hospital: hospitalId,
        role,
      },
    },
    {
  returnDocument: "after",
  upsert: true,
  setDefaultsOnInsert: true,
}
  );

  const prefix = role === "doctor" ? "DOC" : "NUR";

  return `${prefix}-${String(sequence.sequence).padStart(6, "0")}`;
};

// --------------------------------------------------
// LOGIN
// --------------------------------------------------

exports.login = async (req, res, next) => {
  try {
    const { error, value } = loginSchema.validate(req.body);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.details[0].message,
      });
    }

    const { email, password } = value;

    const user = await User.findOne({ email }).select("+password");

    if (!user || !(await bcrypt.compare(password, user.password))) {
      await writeAuditLog(req, {
  action: "auth.login_failed",
  resourceType: "user",
  resourceId: user?._id?.toString() || null,
  hospitalId: user?.hospital || null,
  outcome: "failure",
  metadata: {
    targetAccountName: user?.name || null,
    targetAccountRole: user?.role || null,
    targetStaffId: user?.staffId || null,
  },
});

      return res.status(401).json({
        success: false,
        message: "Invalid credentials",
      });
    }

    if (!user.isActive) {
      await writeAuditLog(req, {
        action: "auth.login_blocked_inactive",
        resourceType: "user",
        resourceId: user._id.toString(),
        hospitalId: user.hospital,
        outcome: "failure",
      });

      return res.status(403).json({
        success: false,
        message:
          "Your account is not active. Complete your account setup and contact your hospital administrator.",
      });
    }

    await writeAuditLog(req, {
      action: "auth.login_success",
      resourceType: "user",
      resourceId: user._id.toString(),
      actorId: user._id,
      actorName: user.name,
      actorRole: user.role,
      hospitalId: user.hospital,
    });

    const token = jwt.sign(
      {
        id: user._id,
        role: user.role,
        tokenVersion: user.tokenVersion || 0,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN || "8h",
      }
    );

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: publicUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// CREATE STAFF AND SEND INVITATION
// --------------------------------------------------

exports.createStaff = async (req, res, next) => {
  let createdUser = null;

  try {
    if (!req.user.hospitalId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not assigned to a hospital.",
      });
    }

    const { error, value } = createStaffSchema.validate(req.body);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.details[0].message,
      });
    }

    const hospital = await Hospital.findOne({
      _id: req.user.hospitalId,
      status: "active",
    });

    if (!hospital) {
      return res.status(403).json({
        success: false,
        message: "Your hospital is inactive or suspended.",
      });
    }

    const existingUser = await User.findOne({
      email: value.email,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "This email address is already registered.",
      });
    }

    const firstName = value.firstName.trim();
    const lastName = value.lastName.trim();

    // The account cannot be used until the invitation is completed.
    const temporaryPassword = crypto.randomBytes(48).toString("hex");
    const passwordHash = await bcrypt.hash(temporaryPassword, 12);

    const invitationToken = crypto.randomBytes(32).toString("hex");
    const invitationTokenHash = hashToken(invitationToken);

    const expiryHours = Math.max(
      1,
      Number(process.env.STAFF_INVITATION_EXPIRES_HOURS) || 24
    );

    const invitationExpiresAt = new Date(
      Date.now() + expiryHours * 60 * 60 * 1000
    );

    const staffId = await generateStaffId(
      req.user.hospitalId,
      value.role
    );

    createdUser = await User.create({
      ...value,
      firstName,
      lastName,
      name: `${firstName} ${lastName}`,
      email: value.email,
      role: value.role,
      hospital: req.user.hospitalId,
      staffId,
      password: passwordHash,
      isActive: false,
      credentialStatus: "pending",
      invitationTokenHash,
      invitationExpiresAt,
    });

    const frontendUrl = process.env.FRONTEND_URL;

    if (!frontendUrl) {
      throw new Error("FRONTEND_URL is not configured.");
    }

    const invitationUrl =
      `${frontendUrl.replace(/\/+$/, "")}/set-password?token=${invitationToken}`;

    const emailContent = staffInvitationTemplate({
      firstName,
      role: value.role,
      hospitalName: hospital.name,
      invitationUrl,
      expiresInHours: expiryHours,
    });

    await sendEmail({
      to: value.email,
      subject: emailContent.subject,
      html: emailContent.html,
      text: emailContent.text,
    });

    await writeAuditLog(req, {
      action: "staff.invitation_created",
      resourceType: "user",
      resourceId: createdUser._id.toString(),
      metadata: {
        staffId,
        role: value.role,
      },
    });

    logger.info(`Staff invitation sent: ${staffId}`);

    return res.status(201).json({
      success: true,
      message: "Staff account created and invitation email sent.",
      data: publicUser(createdUser),
    });
  } catch (error) {
    // If sending the invitation fails, remove the incomplete account.
    if (createdUser) {
      await User.deleteOne({ _id: createdUser._id }).catch(() => {});
    }

    return next(error);
  }
};

// --------------------------------------------------
// SET PASSWORD FROM INVITATION
// --------------------------------------------------

exports.setPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body;

    if (
      typeof token !== "string" ||
      typeof password !== "string" ||
      token.length !== 64 ||
      password.length < 8 ||
      !/[!@#$%^&*(),.?":{}|<>]/.test(password)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "A valid invitation token and password of at least 8 characters containing a special character are required.",
      });
    }

    const invitationTokenHash = hashToken(token);

    const user = await User.findOne({
      invitationTokenHash,
      invitationExpiresAt: { $gt: new Date() },
      passwordSetAt: null,
    }).select("+invitationTokenHash +invitationExpiresAt");

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "This invitation is invalid, expired or already used.",
      });
    }

    user.password = await bcrypt.hash(password, 12);
    user.passwordSetAt = new Date();

    // Invalidate the invitation immediately after successful use.
    user.invitationTokenHash = undefined;
    user.invitationExpiresAt = undefined;

    // Password setup alone does not approve professional credentials.
    user.isActive = false;
    user.tokenVersion = (user.tokenVersion || 0) + 1;

    await user.save();

    await writeAuditLog(req, {
      action: "staff.password_setup_completed",
      resourceType: "user",
      resourceId: user._id.toString(),
      hospitalId: user.hospital,
      outcome: "success",
    });

    return res.status(200).json({
      success: true,
      message:
        "Password created successfully. Your hospital administrator must verify your professional credentials before you can log in.",
    });
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// GET STAFF DIRECTORY
// --------------------------------------------------

exports.getUsers = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 10, 1),
      100
    );

    const query = {
      hospital: req.user.hospitalId,
      role: { $in: ["doctor", "nurse"] },
    };

    if (req.query.search) {
      const search = String(req.query.search).trim();

      if (search.length > 100) {
        return res.status(400).json({
          success: false,
          message: "Search term is too long.",
        });
      }

      const escapedSearch = search.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      query.$or = [
        { name: { $regex: escapedSearch, $options: "i" } },
        { firstName: { $regex: escapedSearch, $options: "i" } },
        { lastName: { $regex: escapedSearch, $options: "i" } },
        { email: { $regex: escapedSearch, $options: "i" } },
        { staffId: { $regex: escapedSearch, $options: "i" } },
      ];
    }

    if (req.query.role) {
      const role = String(req.query.role).toLowerCase();

      if (!["doctor", "nurse"].includes(role)) {
        return res.status(400).json({
          success: false,
          message: "Invalid staff role filter.",
        });
      }

      query.role = role;
    }

    if (req.query.status) {
      const status = String(req.query.status).toLowerCase();

      if (!["active", "inactive"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Status must be active or inactive.",
        });
      }

      query.isActive = status === "active";
    }

    const [users, total] = await Promise.all([
      User.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      User.countDocuments(query),
    ]);

    return res.status(200).json({
      success: true,
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
      data: users.map(publicUser),
    });
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// GET ONE STAFF PROFILE
// --------------------------------------------------

exports.getUserById = async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid staff ID.",
      });
    }

    const user = await User.findOne({
      _id: req.params.id,
      hospital: req.user.hospitalId,
      role: { $in: ["doctor", "nurse"] },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Staff member not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: publicUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// UPDATE STAFF PROFILE
// --------------------------------------------------

exports.updateUser = async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid staff ID.",
      });
    }

    const { error, value } = updateStaffSchema.validate(req.body);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.details[0].message,
      });
    }

    const user = await User.findOne({
      _id: req.params.id,
      hospital: req.user.hospitalId,
      role: { $in: ["doctor", "nurse"] },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Staff member not found.",
      });
    }

    if (value.email && value.email !== user.email) {
      const emailInUse = await User.findOne({
        email: value.email,
        _id: { $ne: user._id },
      });

      if (emailInUse) {
        return res.status(409).json({
          success: false,
          message: "Email is already registered.",
        });
      }
    }

    Object.assign(user, value);

    if (value.firstName !== undefined || value.lastName !== undefined) {
      user.name = [user.firstName, user.lastName]
        .filter(Boolean)
        .join(" ")
        .trim();
    }

    await user.save();

    await writeAuditLog(req, {
      action: "staff.profile_updated",
      resourceType: "user",
      resourceId: user._id.toString(),
      metadata: {
        changedFields: Object.keys(value),
      },
    });

    return res.status(200).json({
      success: true,
      message: "Staff profile updated successfully.",
      data: publicUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// APPROVE OR REJECT PROFESSIONAL CREDENTIALS
// --------------------------------------------------

exports.reviewCredentials = async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid staff ID.",
      });
    }

    const { status, note } = req.body;

    if (!["verified", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be verified or rejected.",
      });
    }

    const user = await User.findOne({
      _id: req.params.id,
      hospital: req.user.hospitalId,
      role: { $in: ["doctor", "nurse"] },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Staff member not found.",
      });
    }

    user.credentialStatus = status;
    user.credentialReviewedAt = new Date();
    user.credentialReviewedBy = req.user.id;
    user.credentialReviewNote =
      typeof note === "string" ? note.trim().slice(0, 500) : "";

    // Activation requires both completed password setup and approval.
    user.isActive =
      status === "verified" && Boolean(user.passwordSetAt);

    user.tokenVersion = (user.tokenVersion || 0) + 1;

    await user.save();

    await writeAuditLog(req, {
      action: `staff.credentials_${status}`,
      resourceType: "user",
      resourceId: user._id.toString(),
      metadata: {
        staffId: user.staffId,
        status,
      },
    });

    return res.status(200).json({
      success: true,
      message:
        status === "verified"
          ? user.isActive
            ? "Credentials verified and staff account activated."
            : "Credentials verified. Staff must complete password setup before activation."
          : "Credentials rejected. Staff account remains inactive.",
      data: publicUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// DEACTIVATE STAFF ACCOUNT
// --------------------------------------------------

exports.deleteUser = async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid staff ID.",
      });
    }

    if (req.user.id === req.params.id) {
      return res.status(400).json({
        success: false,
        message: "You cannot deactivate your own account.",
      });
    }

    const user = await User.findOne({
      _id: req.params.id,
      hospital: req.user.hospitalId,
      role: { $in: ["doctor", "nurse"] },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Staff member not found.",
      });
    }

    if (!user.isActive) {
      return res.status(409).json({
        success: false,
        message: "This staff account is already inactive.",
      });
    }

    user.isActive = false;
    user.tokenVersion = (user.tokenVersion || 0) + 1;

    await user.save();

    await writeAuditLog(req, {
      action: "staff.account_deactivated",
      resourceType: "user",
      resourceId: user._id.toString(),
      metadata: {
        role: user.role,
        staffId: user.staffId,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Staff account deactivated successfully.",
    });
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// REACTIVATE STAFF ACCOUNT
// --------------------------------------------------

exports.reactivateUser = async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid staff ID.",
      });
    }

    const user = await User.findOne({
      _id: req.params.id,
      hospital: req.user.hospitalId,
      role: { $in: ["doctor", "nurse"] },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Staff member not found.",
      });
    }

    if (user.isActive) {
      return res.status(409).json({
        success: false,
        message: "This staff account is already active.",
      });
    }

    if (
      user.credentialStatus !== "verified" ||
      !user.passwordSetAt
    ) {
      return res.status(403).json({
        success: false,
        message:
          "This staff member must complete password setup and credential verification before reactivation.",
      });
    }

    const hospital = await Hospital.findOne({
      _id: req.user.hospitalId,
      status: "active",
    });

    if (!hospital) {
      return res.status(403).json({
        success: false,
        message: "Your hospital is inactive or suspended.",
      });
    }

    user.isActive = true;
    user.tokenVersion = (user.tokenVersion || 0) + 1;

    await user.save();

    await writeAuditLog(req, {
      action: "staff.account_reactivated",
      resourceType: "user",
      resourceId: user._id.toString(),
      metadata: {
        staffId: user.staffId,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Staff account reactivated successfully.",
    });
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// LOGOUT
// --------------------------------------------------

exports.logout = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);

    if (user) {
      user.tokenVersion = (user.tokenVersion || 0) + 1;
      await user.save();
    }

    await writeAuditLog(req, {
      action: "auth.logout",
      resourceType: "user",
      resourceId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: "Logged out successfully. This session has been revoked.",
    });
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// LEGACY PUBLIC REGISTRATION
// --------------------------------------------------

exports.register = async (req, res) => {
  return res.status(403).json({
    success: false,
    message:
      "Public registration is disabled. Request an invitation from your hospital administrator.",
  });
};