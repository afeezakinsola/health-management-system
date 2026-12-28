
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("../models/user");
const Hospital = require("../models/hospital");
const StaffSequence = require("../models/staffSequence");

const writeAuditLog = require("../utils/writeAuditLog");

const {
  loginSchema,
  changePasswordSchema,
  createStaffSchema,
  updateStaffSchema,
} = require("../validations/userValidation");

const isValidId = (id) => mongoose.isValidObjectId(id);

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
  mustChangePassword: user.mustChangePassword || false,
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

const generateStaffId = async (hospitalId, role, session) => {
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
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
      session,
    }
  );

  const prefix = role === "doctor" ? "DOC" : "NUR";

  return `${prefix}-${String(sequence.sequence).padStart(6, "0")}`;
};

// --------------------------------------------------
// ASSIGN STAFF ID WHEN BOTH REQUIREMENTS ARE MET
// --------------------------------------------------

const assignStaffIdIfEligible = async (user, session) => {
  const eligible =
    ["doctor", "nurse"].includes(user.role) &&
    user.credentialStatus === "verified" &&
    Boolean(user.passwordSetAt) &&
    user.mustChangePassword !== true;

  if (!eligible) {
    return false;
  }

  // Prevent assigning another Staff ID if one already exists.
  if (user.staffId) {
    user.isActive = true;
    await user.save({ session });
    return false;
  }

  const staffId = await generateStaffId(
    user.hospital,
    user.role,
    session
  );

  user.staffId = staffId;
  user.isActive = true;

  await user.save({ session });

  return true;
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
    message: "Invalid credentials.",
  });
}

    // A rejected credential review must never allow first-login access.
    if (user.credentialStatus === "rejected") {
      return res.status(403).json({
        success: false,
        message:
          "Your professional credentials were rejected. Contact your hospital administrator.",
      });
    }

    // --------------------------------------------------
    // FIRST LOGIN: TEMPORARY PASSWORD
    // --------------------------------------------------

    if (user.mustChangePassword) {
      const token = jwt.sign(
        {
          id: user._id,
          tokenVersion: user.tokenVersion || 0,
          purpose: "password_change",
        },
        process.env.JWT_SECRET,
        { expiresIn: "10m" }
      );

      await writeAuditLog(req, {
        action: "auth.temporary_password_login",
        resourceType: "user",
        resourceId: user._id.toString(),
        hospitalId: user.hospital,
        outcome: "success",
      });

      return res.status(200).json({
        success: true,
        requiresPasswordChange: true,
        message: "Change your temporary password to continue.",
        token,
        user: publicUser(user),
      });
    }

    // --------------------------------------------------
    // NORMAL LOGIN
    // --------------------------------------------------

    if (!user.isActive) {
  return res.status(403).json({
    success: false,
    message: "Your account is not active.",
  });
}

    const token = jwt.sign(
      {
        id: user._id,
        role: user.role,
        tokenVersion: user.tokenVersion || 0,
        purpose: "access",
      },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN || "8h",
      }
    );

    await writeAuditLog(req, {
      action: "auth.login_success",
      resourceType: "user",
      resourceId: user._id.toString(),
      actorId: user._id,
      actorName: user.name,
      actorRole: user.role,
      hospitalId: user.hospital,
    });

    return res.status(200).json({
      success: true,
      requiresPasswordChange: false,
      message: "Login successful.",
      token,
      user: publicUser(user),
    });
  } catch (error) {
    return next(error);
  }
};


// --------------------------------------------------
// CREATE STAFF ACCOUNT
// --------------------------------------------------

exports.createStaff = async (req, res, next) => {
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

    const normalizedEmail = value.email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    }).select("_id");

    console.log("STAFF EMAIL CHECK:", {
  email: normalizedEmail,
  existingUserFound: Boolean(existingUser),
  existingUserId: existingUser?._id?.toString() || null,
});

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "This email address is already registered.",
      });
    }

    const firstName = value.firstName.trim();
    const lastName = value.lastName.trim();

    // Extract passwords separately.
    // Never include plaintext passwords in the user document.
    const {
      temporaryPassword,
      confirmTemporaryPassword,
      ...staffData
    } = value;

    // Hash the temporary password supplied by the administrator.
    const passwordHash = await bcrypt.hash(temporaryPassword, 12);

    const createdUser = await User.create({
      ...staffData,

      firstName,
      lastName,
      name: `${firstName} ${lastName}`,
      email: normalizedEmail,
      role: value.role,
      hospital: req.user.hospitalId,

      // Staff ID is deliberately not assigned at creation.
      password: passwordHash,
      mustChangePassword: true,
      passwordSetAt: null,
      isActive: false,
      credentialStatus: "pending",
      tokenVersion: 0,
    });

    await writeAuditLog(req, {
      action: "staff.account_created",
      resourceType: "user",
      resourceId: createdUser._id.toString(),
      metadata: {
        role: createdUser.role,
        email: createdUser.email,
        staffId: null,
        credentialStatus: "pending",
      },
    });

    return res.status(201).json({
      success: true,
      message:
        "Staff account created successfully. The staff member must use the temporary password supplied by the administrator for their first login.",
      data: publicUser(createdUser),
    });
  } catch (error) {
    console.log("STAFF CREATE ERROR:", {
  code: error.code,
  keyPattern: error.keyPattern,
  keyValue: error.keyValue,
});
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This email address is already registered.",
      });
    }

    return next(error);
  }
};


// --------------------------------------------------
// CHANGE TEMPORARY PASSWORD
// --------------------------------------------------

exports.changePassword = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    if (req.authPurpose !== "password_change") {
      return res.status(403).json({
        success: false,
        message: "A valid password-change session is required.",
      });
    }

    const { error, value } = changePasswordSchema.validate(req.body);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.details[0].message,
      });
    }

    const user = await User.findById(req.user.id).select("+password");

    if (!user || !user.mustChangePassword) {
      return res.status(400).json({
        success: false,
        message: "No temporary password change is pending.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      value.currentPassword,
      user.password
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect.",
      });
    }

    if (value.currentPassword === value.newPassword) {
      return res.status(400).json({
        success: false,
        message: "Your new password must be different.",
      });
    }

    const newPasswordHash = await bcrypt.hash(value.newPassword, 12);

    await session.withTransaction(async () => {
      const currentUser = await User.findById(user._id).session(session);

      if (!currentUser || !currentUser.mustChangePassword) {
        throw new Error("PASSWORD_CHANGE_ALREADY_COMPLETED");
      }

      currentUser.password = newPasswordHash;
      currentUser.passwordSetAt = new Date();
      currentUser.mustChangePassword = false;

      // Revoke the temporary password-change token.
      currentUser.tokenVersion = (currentUser.tokenVersion || 0) + 1;

      await assignStaffIdIfEligible(currentUser, session);

      // If credentials are still pending, account remains inactive.
      await currentUser.save({ session });
    });

    const updatedUser = await User.findById(user._id);

    await writeAuditLog(req, {
      action: "staff.password_changed",
      resourceType: "user",
      resourceId: user._id.toString(),
      hospitalId: user.hospital,
      metadata: {
        staffId: updatedUser.staffId || null,
        credentialStatus: updatedUser.credentialStatus,
        isActive: updatedUser.isActive,
      },
    });

    return res.status(200).json({
      success: true,
      message: updatedUser.isActive
        ? "Password changed and account activated. Please log in again."
        : "Password changed successfully. Your account will become active after credential verification. Please log in again.",
      user: publicUser(updatedUser),
    });
  } catch (error) {
    if (error.message === "PASSWORD_CHANGE_ALREADY_COMPLETED") {
      return res.status(409).json({
        success: false,
        message: "Your password has already been changed.",
      });
    }

    return next(error);
  } finally {
    await session.endSession();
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
        .limit(limit),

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
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This email address is already registered.",
      });
    }

    return next(error);
  }
};

// --------------------------------------------------
// APPROVE OR REJECT PROFESSIONAL CREDENTIALS
// --------------------------------------------------

exports.reviewCredentials = async (req, res, next) => {
  const session = await mongoose.startSession();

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

    let reviewedUser;

    await session.withTransaction(async () => {
      const user = await User.findOne({
        _id: req.params.id,
        hospital: req.user.hospitalId,
        role: { $in: ["doctor", "nurse"] },
      }).session(session);

      if (!user) {
        throw new Error("STAFF_NOT_FOUND");
      }

      user.credentialStatus = status;
      user.credentialReviewedAt = new Date();
      user.credentialReviewedBy = req.user.id;
      user.credentialReviewNote =
        typeof note === "string" ? note.trim().slice(0, 500) : "";

      if (status === "rejected") {
        user.isActive = false;
      } else {
        await assignStaffIdIfEligible(user, session);
      }

      // Invalidate existing sessions after a credential decision.
      user.tokenVersion = (user.tokenVersion || 0) + 1;

      await user.save({ session });

      reviewedUser = user;
    });

    await writeAuditLog(req, {
      action: `staff.credentials_${status}`,
      resourceType: "user",
      resourceId: reviewedUser._id.toString(),
      metadata: {
        staffId: reviewedUser.staffId || null,
        status,
        isActive: reviewedUser.isActive,
      },
    });

    return res.status(200).json({
      success: true,
      message:
        status === "verified"
          ? reviewedUser.isActive
            ? "Credentials verified and staff account activated."
            : "Credentials verified. Staff must change their temporary password before activation."
          : "Credentials rejected. Staff account remains inactive.",
      data: publicUser(reviewedUser),
    });
  } catch (error) {
    if (error.message === "STAFF_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Staff member not found.",
      });
    }

    return next(error);
  } finally {
    await session.endSession();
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
        staffId: user.staffId || null,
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
      !user.passwordSetAt ||
      user.mustChangePassword
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Staff must complete password setup and credential verification before reactivation.",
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
        staffId: user.staffId || null,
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
// PUBLIC REGISTRATION DISABLED
// --------------------------------------------------

exports.register = async (req, res) => {
  return res.status(403).json({
    success: false,
    message:
      "Public registration is disabled. Contact your hospital administrator.",
  });
};