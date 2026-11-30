
const express = require("express");
const router = express.Router();

const auth = require("../middleware/authMiddleware");
const authorize = require("../middleware/roleMiddleware");

const {
  register,
  login,
  logout,
  createStaff,
  setPassword,
  getUsers,
  getUserById,
  updateUser,
  reviewCredentials,
  reactivateUser,
  deleteUser,
} = require("../controllers/authController");

// --------------------------------------------------
// PUBLIC AUTHENTICATION ROUTES
// --------------------------------------------------

/**
 * @swagger
 * tags:
 *   - name: Auth
 *     description: Staff authentication and account setup
 *   - name: Staff
 *     description: Hospital administrator staff management
 */

/**
 * @swagger
 * /api/v1/auth/register:
 *   post:
 *     summary: Public registration disabled
 *     description: Staff accounts can only be created by a hospital administrator through an invitation.
 *     tags: [Auth]
 *     security: []
 *     responses:
 *       403:
 *         description: Public registration is disabled.
 */
router.post("/register", register);

/**
 * @swagger
 * /api/v1/auth/login:
 *   post:
 *     summary: Log in a staff member
 *     description: Authenticates an active staff account and returns a JWT.
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: doctor@example.com
 *               password:
 *                 type: string
 *                 example: SecurePassword123!
 *     responses:
 *       200:
 *         description: Login successful.
 *       400:
 *         description: Validation error.
 *       401:
 *         description: Invalid credentials.
 *       403:
 *         description: Account is inactive.
 */
router.post("/login", login);

/**
 * @swagger
 * /api/v1/auth/set-password:
 *   post:
 *     summary: Set password using a staff invitation
 *     description: Allows an invited staff member to set their password using a valid, single-use invitation token.
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - token
 *               - password
 *             properties:
 *               token:
 *                 type: string
 *                 description: One-time invitation token received by email.
 *               password:
 *                 type: string
 *                 minLength: 8
 *                 description: Password must contain at least one special character.
 *     responses:
 *       200:
 *         description: Password created. Credential verification is still required.
 *       400:
 *         description: Invalid, expired or already-used invitation token.
 */
router.post("/set-password", setPassword);

// --------------------------------------------------
// AUTHENTICATED ROUTES
// --------------------------------------------------

/**
 * @swagger
 * /api/v1/auth/logout:
 *   post:
 *     summary: Log out the current staff member
 *     description: Revokes the current user's existing JWT sessions by incrementing their token version.
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Successfully logged out.
 *       401:
 *         description: Unauthorized.
 */
router.post("/logout", auth, logout);

// --------------------------------------------------
// STAFF MANAGEMENT
// Hospital administrators only
// --------------------------------------------------

/**
 * @swagger
 * /api/v1/auth/users:
 *   post:
 *     summary: Create a doctor or nurse account
 *     description: Creates a staff profile within the administrator's hospital, generates a staff ID and sends a password setup invitation.
 *     tags: [Staff]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - firstName
 *               - lastName
 *               - email
 *               - role
 *             properties:
 *               firstName:
 *                 type: string
 *                 example: John
 *               lastName:
 *                 type: string
 *                 example: Doe
 *               email:
 *                 type: string
 *                 format: email
 *                 example: john@example.com
 *               role:
 *                 type: string
 *                 enum: [doctor, nurse]
 *               nin:
 *                 type: string
 *                 description: Optional 11-digit Nigerian National Identification Number.
 *               dob:
 *                 type: string
 *                 format: date
 *               gender:
 *                 type: string
 *                 enum: [male, female, other]
 *               phone:
 *                 type: string
 *               address:
 *                 type: string
 *               stateOfOrigin:
 *                 type: string
 *               lgaOfOrigin:
 *                 type: string
 *               institution:
 *                 type: string
 *                 description: Institution where the staff member studied.
 *               qualification:
 *                 type: string
 *               graduationYear:
 *                 type: integer
 *               specialization:
 *                 type: string
 *               professionalBody:
 *                 type: string
 *               registrationNumber:
 *                 type: string
 *               licenseExpiryDate:
 *                 type: string
 *                 format: date
 *               dateEmployed:
 *                 type: string
 *                 format: date
 *               additionalCertificates:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     name:
 *                       type: string
 *                     issuingOrganization:
 *                       type: string
 *                     issueDate:
 *                       type: string
 *                       format: date
 *                     expiryDate:
 *                       type: string
 *                       format: date
 *     responses:
 *       201:
 *         description: Staff account created and invitation email sent.
 *       400:
 *         description: Validation error.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Administrator or active hospital access required.
 *       409:
 *         description: Email address already registered.
 */
router.post(
  "/users",
  auth,
  authorize("admin"),
  createStaff
);

/**
 * @swagger
 * /api/v1/auth/users:
 *   get:
 *     summary: List staff in the current hospital
 *     description: Returns paginated doctor and nurse accounts belonging only to the administrator's hospital.
 *     tags: [Staff]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *           maximum: 100
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by name, email or staff ID.
 *       - in: query
 *         name: role
 *         schema:
 *           type: string
 *           enum: [doctor, nurse]
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [active, inactive]
 *     responses:
 *       200:
 *         description: Hospital staff retrieved successfully.
 *       400:
 *         description: Invalid query parameters.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Administrator access required.
 */
router.get(
  "/users",
  auth,
  authorize("admin"),
  getUsers
);

/**
 * @swagger
 * /api/v1/auth/users/{id}:
 *   get:
 *     summary: Get a staff profile
 *     description: Retrieves a doctor or nurse profile belonging to the administrator's hospital.
 *     tags: [Staff]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Staff profile retrieved.
 *       400:
 *         description: Invalid staff ID.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Administrator access required.
 *       404:
 *         description: Staff member not found.
 *
 *   patch:
 *     summary: Update a staff profile
 *     description: Updates personal and professional profile information. Hospital, staff ID, role and password cannot be changed through this endpoint.
 *     tags: [Staff]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               firstName:
 *                 type: string
 *               lastName:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *               nin:
 *                 type: string
 *               dob:
 *                 type: string
 *                 format: date
 *               gender:
 *                 type: string
 *                 enum: [male, female, other]
 *               phone:
 *                 type: string
 *               address:
 *                 type: string
 *               stateOfOrigin:
 *                 type: string
 *               lgaOfOrigin:
 *                 type: string
 *               institution:
 *                 type: string
 *               qualification:
 *                 type: string
 *               graduationYear:
 *                 type: integer
 *               specialization:
 *                 type: string
 *               professionalBody:
 *                 type: string
 *               registrationNumber:
 *                 type: string
 *               licenseExpiryDate:
 *                 type: string
 *                 format: date
 *               dateEmployed:
 *                 type: string
 *                 format: date
 *     responses:
 *       200:
 *         description: Staff profile updated.
 *       400:
 *         description: Invalid ID or validation error.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Administrator access required.
 *       404:
 *         description: Staff member not found.
 *       409:
 *         description: Email already registered.
 */
router.get(
  "/users/:id",
  auth,
  authorize("admin"),
  getUserById
);

router.patch(
  "/users/:id",
  auth,
  authorize("admin"),
  updateUser
);

/**
 * @swagger
 * /api/v1/auth/users/{id}/credentials:
 *   patch:
 *     summary: Review staff professional credentials
 *     description: Allows the hospital administrator to approve or reject a staff member's professional credentials. Approval activates the account only if password setup is complete.
 *     tags: [Staff]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [verified, rejected]
 *               note:
 *                 type: string
 *                 maxLength: 500
 *     responses:
 *       200:
 *         description: Credential review completed.
 *       400:
 *         description: Invalid status or staff ID.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Administrator access required.
 *       404:
 *         description: Staff member not found.
 */
router.patch(
  "/users/:id/credentials",
  auth,
  authorize("admin"),
  reviewCredentials
);

/**
 * @swagger
 * /api/v1/auth/users/{id}/reactivate:
 *   patch:
 *     summary: Reactivate a staff account
 *     description: Reactivates a previously deactivated doctor or nurse account if password setup and credential verification are complete.
 *     tags: [Staff]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Staff account reactivated.
 *       400:
 *         description: Invalid staff ID.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Administrator access required or account requirements not met.
 *       404:
 *         description: Staff member not found.
 *       409:
 *         description: Staff account is already active.
 */
router.patch(
  "/users/:id/reactivate",
  auth,
  authorize("admin"),
  reactivateUser
);

/**
 * @swagger
 * /api/v1/auth/users/{id}:
 *   delete:
 *     summary: Deactivate a staff account
 *     description: Deactivates a doctor or nurse account in the administrator's hospital and revokes existing sessions. The account record is retained.
 *     tags: [Staff]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Staff account deactivated.
 *       400:
 *         description: Invalid staff ID.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Administrator access required.
 *       404:
 *         description: Staff member not found.
 *       409:
 *         description: Account is already inactive.
 */
router.delete(
  "/users/:id",
  auth,
  authorize("admin"),
  deleteUser
);

module.exports = router;