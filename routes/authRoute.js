
const express = require("express");
const router = express.Router();

const auth = require("../middleware/authMiddleware");
const authorize = require("../middleware/roleMiddleware");

const {
  register,
  login,
  logout,
  changePassword,
  createStaff,
  getUsers,
  getUserById,
  updateUser,
  reviewCredentials,
  reactivateUser,
  deleteUser,
} = require("../controllers/authController");

// --------------------------------------------------
// SWAGGER TAGS
// --------------------------------------------------

/**
 * @swagger
 * tags:
 *   - name: Auth
 *     description: Staff authentication and account setup
 *   - name: Staff
 *     description: Hospital administrator staff management
 */

// --------------------------------------------------
// PUBLIC AUTHENTICATION ROUTES
// --------------------------------------------------

/**
 * @swagger
 * /api/v1/auth/register:
 *   post:
 *     summary: Public registration disabled
 *     description: Staff accounts can only be created by a hospital administrator.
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
 *     description: |
 *       Authenticates a staff member.
 *       Staff using a temporary password receive a restricted token
 *       that can only be used to change their password.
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
 *                 example: TemporaryPassword123!
 *     responses:
 *       200:
 *         description: Login successful or password change required.
 *       400:
 *         description: Validation error.
 *       401:
 *         description: Invalid credentials.
 *       403:
 *         description: Account is inactive or credentials have been rejected.
 */
router.post("/login", login);

// --------------------------------------------------
// PASSWORD SETUP
// --------------------------------------------------

/**
 * @swagger
 * /api/v1/auth/change-password:
 *   post:
 *     summary: Change a temporary password
 *     description: |
 *       Allows a staff member who logged in with a temporary password
 *       to set their permanent password.
 *       Requires the restricted password-change JWT returned by login.
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - currentPassword
 *               - newPassword
 *             properties:
 *               currentPassword:
 *                 type: string
 *                 description: Temporary password provided by the administrator.
 *               newPassword:
 *                 type: string
 *                 minLength: 8
 *                 description: Must contain uppercase, lowercase, number and special character.
 *     responses:
 *       200:
 *         description: Password changed successfully. Staff may log in again.
 *       400:
 *         description: Validation error or incorrect current password.
 *       401:
 *         description: Invalid or expired password-change token.
 *       403:
 *         description: Token is not permitted to change the password.
 */
router.post("/change-password", auth, changePassword);

// --------------------------------------------------
// AUTHENTICATED ROUTES
// --------------------------------------------------

/**
 * @swagger
 * /api/v1/auth/logout:
 *   post:
 *     summary: Log out the current staff member
 *     description: Revokes the user's existing JWT sessions by incrementing their token version.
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
 *     description: |
 *       Creates an inactive staff account in the administrator's hospital.
 *       A unique temporary password is generated and returned once in the response.
 *       The administrator must securely share the temporary credentials with the staff member.
 *       A staff ID is assigned only after password setup and credential verification are complete.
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
 *               - nin
 *               - dob
 *               - gender
 *               - phone
 *               - address
 *               - stateOfOrigin
 *               - lgaOfOrigin
 *               - institution
 *               - qualification
 *               - graduationYear
 *               - specialization
 *               - professionalBody
 *               - registrationNumber
 *               - licenseExpiryDate
 *               - dateEmployed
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
 *                 description: 11-digit Nigerian National Identification Number.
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
 *         description: Staff account created. Temporary password returned once.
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
 *     description: Returns paginated doctor and nurse accounts belonging to the administrator's hospital.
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
 *     description: |
 *       Allows the hospital administrator to approve or reject professional credentials.
 *       Account activation occurs only after both credential verification
 *       and password setup are complete.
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
 *     description: Reactivates an eligible doctor or nurse account if password setup and credential verification are complete.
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
 *     description: Deactivates the staff account and revokes existing sessions. The account record and audit history are retained.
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