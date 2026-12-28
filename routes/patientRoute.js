
const express = require("express");
const router = express.Router();

const auth = require("../middleware/authMiddleware");
const authorize = require("../middleware/roleMiddleware");
const upload = require("../middleware/uploadMiddleware");
const idempotency = require("../middleware/idempotency");
const auditAction = require("../middleware/auditAction");

const {
  createPatient,
  getPatients,
  getPatientById,
  exportPDF,
  deletePatient,
  updatePatient,
  addPatientVisit,
} = require("../controllers/patientController");

/**
 * @swagger
 * tags:
 *   name: Patients
 *   description: Patient registration and clinical record management
 */

/**
 * @swagger
 * /api/v1/patients:
 *   get:
 *     summary: Get, search and filter patients
 *     tags: [Patients]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: name
 *         schema:
 *           type: string
 *       - in: query
 *         name: gender
 *         schema:
 *           type: string
 *           enum: [male, female]
 *       - in: query
 *         name: diagnosis
 *         schema:
 *           type: string
 *       - in: query
 *         name: date
 *         schema:
 *           type: string
 *           format: date
 *         description: Filter patients by a recorded visit date.
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *     responses:
 *       200:
 *         description: Paginated patient list.
 *       400:
 *         description: Invalid filter.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Access denied.
 */
router.get(
  "/",
  auth,
  authorize("doctor", "nurse"),
  auditAction("patient.list_viewed", "patient"),
  getPatients
);

/**
 * @swagger
 * /api/v1/patients:
 *   post:
 *     summary: Register a new patient
 *     tags: [Patients]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         required: false
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - firstName
 *               - lastName
 *               - nin
 *               - dob
 *               - gender
 *               - phone
 *               - address
 *               - stateOfOrigin
 *               - lgaOfOrigin
 *               - bloodGroup
 *               - genotype
 *               - diagnosis
 *               - treatment
 *             properties:
 *               firstName:
 *                 type: string
 *               middleName:
 *                 type: string
 *               lastName:
 *                 type: string
 *               nin:
 *                 type: string
 *                 example: "12345678901"
 *               dob:
 *                 type: string
 *                 format: date
 *                 example: "2000-05-15"
 *               gender:
 *                 type: string
 *                 enum: [male, female]
 *               email:
 *                 type: string
 *               phone:
 *                 type: string
 *               address:
 *                 type: string
 *               stateOfOrigin:
 *                 type: string
 *               lgaOfOrigin:
 *                 type: string
 *               bloodGroup:
 *                 type: string
 *                 enum: [A+, A-, B+, B-, AB+, AB-, O+, O-]
 *               genotype:
 *                 type: string
 *                 enum: [AA, AS, AC, SS, SC, CC]
 *               nextOfKin:
 *                 type: string
 *                 description: JSON string containing an array of next-of-kin objects.
 *               dateOfVisits:
 *                 type: string
 *                 description: JSON string containing an array of visit dates.
 *               diagnosis:
 *                 type: string
 *               treatment:
 *                 type: string
 *               notes:
 *                 type: string
 *               vitals:
 *                 type: string
 *                 description: JSON string containing an array of vital readings.
 *               files:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: binary
 *     responses:
 *       201:
 *         description: Patient successfully registered. The initial clinical visit is also created.
 *       400:
 *         description: Validation error.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Access denied.
 *       409:
 *         description: Patient with this NIN already exists.
 */
router.post(
  "/",
  auth,
  authorize("doctor", "nurse"),
  idempotency,
  upload.array("files"),
  auditAction("patient.created", "patient"),
  createPatient
);

/**
 * @swagger
 * /api/v1/patients/{id}/visits:
 *   post:
 *     summary: Record a new visit for an existing patient
 *     description: Adds a separate clinical visit without overwriting previous visit history.
 *     tags: [Patients]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: MongoDB patient ID.
 *         schema:
 *           type: string
 *           example: "65f123456789abcdef123456"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               visitDate:
 *                 type: string
 *                 format: date-time
 *                 example: "2026-12-16"
 *               diagnosis:
 *                 type: string
 *                 example: "Malaria"
 *               treatment:
 *                 type: string
 *                 example: "Prescribed treatment"
 *               notes:
 *                 type: string
 *                 example: "Patient returned for a follow-up."
 *               vitals:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     recordedAt:
 *                       type: string
 *                       format: date-time
 *                     bloodPressure:
 *                       type: string
 *                       example: "120/80"
 *                     weight:
 *                       type: number
 *                       example: 65
 *                     height:
 *                       type: number
 *                       example: 170
 *                     temperature:
 *                       type: number
 *                       example: 37.2
 *                     pulse:
 *                       type: number
 *                       example: 78
 *                     respiratoryRate:
 *                       type: number
 *                       example: 18
 *                     bloodGlucose:
 *                       type: number
 *                     bloodGlucoseUnit:
 *                       type: string
 *                       enum: [mmol/L, mg/dL]
 *                     oxygenSaturation:
 *                       type: number
 *                       example: 98
 *     responses:
 *       201:
 *         description: New patient visit recorded successfully.
 *       400:
 *         description: Invalid patient ID or visit data.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Access denied.
 *       404:
 *         description: Patient not found.
 */
router.post(
  "/:id/visits",
  auth,
  authorize("doctor", "nurse"),
  auditAction("patient.visit_recorded", "patient"),
  addPatientVisit
);

/**
 * @swagger
 * /api/v1/patients/{id}:
 *   get:
 *     summary: Get one patient's complete profile
 *     description: Returns patient details, visit history and vital readings.
 *     tags: [Patients]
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
 *         description: Patient profile retrieved.
 *       400:
 *         description: Invalid patient ID.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Access denied.
 *       404:
 *         description: Patient not found.
 */
router.get(
  "/:id",
  auth,
  authorize("doctor", "nurse"),
  auditAction("patient.viewed", "patient"),
  getPatientById
);

/**
 * @swagger
 * /api/v1/patients/{id}:
 *   patch:
 *     summary: Update patient personal and profile details
 *     description: Updates demographic and contact information without changing clinical visit history.
 *     tags: [Patients]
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
 *             $ref: '#/components/schemas/PatientUpdate'
 *     responses:
 *       200:
 *         description: Patient updated successfully.
 *       400:
 *         description: Invalid ID or validation error.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Access denied.
 *       404:
 *         description: Patient not found.
 *       409:
 *         description: NIN already belongs to another patient.
 */
router.patch(
  "/:id",
  auth,
  authorize("doctor", "nurse"),
  auditAction("patient.updated", "patient"),
  updatePatient
);

/**
 * @swagger
 * /api/v1/patients/{id}:
 *   delete:
 *     summary: Delete a patient
 *     description: Only doctors can delete patient records.
 *     tags: [Patients]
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
 *         description: Patient deleted successfully.
 *       400:
 *         description: Invalid patient ID.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Access denied.
 *       404:
 *         description: Patient not found.
 */
router.delete(
  "/:id",
  auth,
  authorize("doctor"),
  auditAction("patient.deleted", "patient"),
  deletePatient
);

/**
 * @swagger
 * /api/v1/patients/{id}/export:
 *   get:
 *     summary: Export a patient's complete record as PDF
 *     tags: [Patients]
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
 *         description: Patient PDF generated successfully.
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 *       400:
 *         description: Invalid patient ID.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Access denied.
 *       404:
 *         description: Patient not found.
 */
router.get(
  "/:id/export",
  auth,
  authorize("doctor", "nurse"),
  auditAction("patient.exported", "patient"),
  exportPDF
);

module.exports = router;