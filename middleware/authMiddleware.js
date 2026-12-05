
const jwt = require("jsonwebtoken");
const User = require("../models/user");

// --------------------------------------------------
// AUTHENTICATION MIDDLEWARE
// --------------------------------------------------

module.exports = async (req, res, next) => {
  const authHeader = req.header("Authorization");

  if (!authHeader) {
    return res.status(401).json({
      success: false,
      message: "Authorization token is required.",
    });
  }

  // Support both Bearer tokens and raw tokens.
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : authHeader.trim();

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authorization token is required.",
    });
  }

  try {
    // --------------------------------------------------
    // VERIFY JWT
    // --------------------------------------------------

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const userId = decoded.id || decoded._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token.",
      });
    }

    // --------------------------------------------------
    // LOAD CURRENT USER
    // --------------------------------------------------

    const user = await User.findById(userId).select(
      "_id name email role hospital staffId isActive tokenVersion mustChangePassword passwordSetAt credentialStatus"
    );

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User account no longer exists.",
      });
    }

    // --------------------------------------------------
    // CHECK TOKEN VERSION
    // --------------------------------------------------

    if (
      (decoded.tokenVersion || 0) !==
      (user.tokenVersion || 0)
    ) {
      return res.status(401).json({
        success: false,
        message: "Session has been revoked. Please log in again.",
      });
    }

    // --------------------------------------------------
    // IDENTIFY RESTRICTED PASSWORD-CHANGE TOKEN
    // --------------------------------------------------

    const isPasswordChangeToken =
      decoded.purpose === "password_change";

    // A restricted token is valid only while the user
    // still needs to change their temporary password.
    if (isPasswordChangeToken && !user.mustChangePassword) {
      return res.status(401).json({
        success: false,
        message: "This password-change session is no longer valid.",
      });
    }

    // --------------------------------------------------
    // RESTRICT TEMPORARY ACCOUNT ACCESS
    // --------------------------------------------------

    if (isPasswordChangeToken) {
      // Allow only the password-change endpoint.
      // This assumes authMiddleware runs inside authRoutes,
      // where req.path is "/change-password".
      const isPasswordChangeRoute =
        req.method === "POST" &&
        req.path === "/change-password";

      if (!isPasswordChangeRoute) {
        return res.status(403).json({
          success: false,
          message: "You must change your temporary password before accessing the application.",
          code: "PASSWORD_CHANGE_REQUIRED",
        });
      }
    } else {
      // A normal token must not be used while a password
      // change is still required.
      if (user.mustChangePassword) {
        return res.status(403).json({
          success: false,
          message: "You must change your temporary password before accessing the application.",
          code: "PASSWORD_CHANGE_REQUIRED",
        });
      }

      // Normal application access requires an active account.
      if (!user.isActive) {
        return res.status(403).json({
          success: false,
          message: "Your account is inactive or awaiting approval.",
        });
      }
    }

    // --------------------------------------------------
    // ATTACH AUTHENTICATED USER TO REQUEST
    // --------------------------------------------------

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      hospitalId: user.hospital
        ? user.hospital.toString()
        : null,
      staffId: user.staffId || null,
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,
      credentialStatus: user.credentialStatus,
    };

    // Identify whether this request uses a restricted token.
    req.authPurpose = isPasswordChangeToken
      ? "password_change"
      : "access";

    return next();
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired authentication token.",
      });
    }

    return next(error);
  }
};