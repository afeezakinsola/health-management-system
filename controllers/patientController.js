
const mongoose = require("mongoose");
const Patient = require("../models/patient");
const PatientSequence = require("../models/patientSequence");
const PDFDocument = require("pdfkit");

const {
  patientSchema,
  updatePatientSchema,
  patientVisitSchema,
} = require("../validations/patientValidation");

const logger = require("../utils/logger");
const redisClient = require("../config/redis");
const { clearPatientCache } = require("../cache/patientCache");

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const validateMongoId = (id) => mongoose.isValidObjectId(id);

const getHospitalId = (req) => req.user?.hospitalId;

const calculateAge = (dob) => {
  if (!dob) return undefined;

  const birthDate = new Date(dob);

  if (Number.isNaN(birthDate.getTime())) return undefined;

  const today = new Date();

  let age = today.getUTCFullYear() - birthDate.getUTCFullYear();

  if (
    today.getUTCMonth() < birthDate.getUTCMonth() ||
    (
      today.getUTCMonth() === birthDate.getUTCMonth() &&
      today.getUTCDate() < birthDate.getUTCDate()
    )
  ) {
    age--;
  }

  return age;
};

const calculateVitalBMI = (vitals = []) =>
  vitals.map((vital) => {
    const reading = { ...vital };

    delete reading.bmi;

    const weight = Number(reading.weight);
    const height = Number(reading.height);

    if (
      Number.isFinite(weight) &&
      Number.isFinite(height) &&
      weight > 0 &&
      height > 0
    ) {
      const heightInMetres = height / 100;

      reading.bmi = Number(
        (weight / (heightInMetres * heightInMetres)).toFixed(1)
      );
    }

    return reading;
  });

const formatDateOnly = (value) => {
  if (!value) return "Not recorded";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not recorded";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
};

const serializePatient = (patient) => {
  const data = patient.toObject
    ? patient.toObject()
    : { ...patient };

  if (data.dob) {
    const age = calculateAge(data.dob);

    if (age !== undefined) data.age = age;
  }

  return data;
};

const parseArrayField = (value, fieldName) => {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }

  if (Array.isArray(value)) return value;

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);

      if (!Array.isArray(parsed)) {
        throw new Error(`${fieldName} must be an array.`);
      }

      return parsed;
    } catch (error) {
      if (error.message === `${fieldName} must be an array.`) {
        throw error;
      }

      throw new Error(`${fieldName} must contain valid JSON array data.`);
    }
  }

  throw new Error(`${fieldName} must be an array.`);
};

const normalizeVisitDates = (data) => {
  const normalized = { ...data };

  if (typeof normalized.dateOfVisits === "string") {
    try {
      const parsed = JSON.parse(normalized.dateOfVisits);

      normalized.dateOfVisits = Array.isArray(parsed)
        ? parsed
        : [normalized.dateOfVisits];
    } catch {
      normalized.dateOfVisits = [normalized.dateOfVisits];
    }
  }

  if (normalized.dateOfVisit && !normalized.dateOfVisits) {
    normalized.dateOfVisits = [normalized.dateOfVisit];
  }

  delete normalized.dateOfVisit;

  return normalized;
};

const generatePatientId = async (hospitalId) => {
  try {
    const counter = await PatientSequence.findOneAndUpdate(
      { hospital: hospitalId },
      { $inc: { sequence: 1 } },
      {
        returnDocument: "after",
        upsert: true,
        setDefaultsOnInsert: true,
      }
    );

    return `PAT-${String(counter.sequence).padStart(6, "0")}`;
  } catch (error) {
    if (error.code === 11000) {
      const counter = await PatientSequence.findOneAndUpdate(
        { hospital: hospitalId },
        { $inc: { sequence: 1 } },
        { returnDocument: "after" }
      );

      if (counter) {
        return `PAT-${String(counter.sequence).padStart(6, "0")}`;
      }
    }

    throw error;
  }
};

/*
|--------------------------------------------------------------------------
| CREATE PATIENT
|--------------------------------------------------------------------------
*/

exports.createPatient = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);

    if (!hospitalId || !validateMongoId(String(hospitalId))) {
      return res.status(403).json({
        success: false,
        message: "Your account is not assigned to a valid hospital.",
      });
    }

    const input = { ...req.body };

    delete input.hospital;
    delete input.patientId;
    delete input.attachments;
    delete input.files;
    delete input.age;

    if (typeof input.gender === "string") {
      input.gender = input.gender.trim().toLowerCase();
    }

    input.nextOfKin = parseArrayField(input.nextOfKin, "nextOfKin");
    input.vitals = parseArrayField(input.vitals, "vitals");

    const normalizedInput = normalizeVisitDates(input);

    normalizedInput.name = [
      normalizedInput.firstName,
      normalizedInput.middleName,
      normalizedInput.lastName,
    ]
      .filter(Boolean)
      .join(" ");

    const { error, value } = patientSchema.validate(normalizedInput, {
      abortEarly: true,
      convert: true,
    });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.details[0].message,
      });
    }

    const existingPatient = await Patient.findOne({
      hospital: hospitalId,
      nin: value.nin,
    }).select("_id");

    if (existingPatient) {
      return res.status(409).json({
        success: false,
        message: "A patient with this NIN already exists in your hospital.",
      });
    }

    const patientId = await generatePatientId(hospitalId);

    const files = req.files
      ? req.files.map((file) => file.path)
      : [];

    const initialVisitDate =
      value.dateOfVisits?.[0] || new Date();

    const initialVitals = calculateVitalBMI(value.vitals || []);

    const initialVisit = {
      visitDate: initialVisitDate,
      diagnosis: value.diagnosis,
      treatment: value.treatment,
      notes: value.notes || "",
      vitals: initialVitals,
    };

    const patient = await Patient.create({
      ...value,
      hospital: hospitalId,
      patientId,
      vitals: initialVitals,
      visits: [initialVisit],
      attachments: files,
    });

    res.locals.auditResourceId = patient._id.toString();

    await clearPatientCache();

    logger.info(`Patient created: ${patient.patientId}`);

    return res.status(201).json({
      success: true,
      message: "Patient created successfully.",
      data: serializePatient(patient),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A patient with this patient ID or NIN already exists.",
      });
    }

    return next(error);
  }
};

/*
|--------------------------------------------------------------------------
| GET ALL PATIENTS
|--------------------------------------------------------------------------
*/

exports.getPatients = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);

    if (!hospitalId || !validateMongoId(String(hospitalId))) {
      return res.status(403).json({
        success: false,
        message: "Your account is not assigned to a valid hospital.",
      });
    }

    const {
      page = 1,
      limit = 10,
      name,
      gender,
      diagnosis,
      date,
    } = req.query;

    const pageNumber = Math.max(parseInt(page, 10) || 1, 1);

    const limitNumber = Math.min(
      Math.max(parseInt(limit, 10) || 10, 1),
      100
    );

    const query = { hospital: hospitalId };

    if (name) {
      query.$or = [
        { name: { $regex: escapeRegex(String(name)), $options: "i" } },
        { firstName: { $regex: escapeRegex(String(name)), $options: "i" } },
        { lastName: { $regex: escapeRegex(String(name)), $options: "i" } },
        { patientId: { $regex: escapeRegex(String(name)), $options: "i" } },
      ];
    }

    if (gender) {
      query.gender = String(gender).trim().toLowerCase();
    }

    if (diagnosis) {
      query.$or = [
        ...(query.$or || []),
        { diagnosis: { $regex: escapeRegex(String(diagnosis)), $options: "i" } },
        { "visits.diagnosis": { $regex: escapeRegex(String(diagnosis)), $options: "i" } },
      ];
    }

    if (date) {
      const start = new Date(date);

      if (Number.isNaN(start.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid date filter. Use a valid date.",
        });
      }

      start.setHours(0, 0, 0, 0);

      const end = new Date(start);
      end.setDate(end.getDate() + 1);

      query.$or = [
        ...(query.$or || []),
        { dateOfVisits: { $elemMatch: { $gte: start, $lt: end } } },
        { "visits.visitDate": { $gte: start, $lt: end } },
      ];
    }

    const cacheKey = `patients:${String(hospitalId)}:${JSON.stringify({
      ...req.query,
      page: pageNumber,
      limit: limitNumber,
    })}`;

    let cachedData = null;

    if (redisClient.isReady) {
      try {
        cachedData = await redisClient.get(cacheKey);
      } catch (error) {
        logger.warn(`Patient cache read failed: ${error.message}`);
      }
    }

    if (cachedData) {
      try {
        return res.status(200).json({
          source: "redis-cache",
          ...JSON.parse(cachedData),
        });
      } catch (error) {
        logger.warn(`Patient cache data is invalid: ${error.message}`);
      }
    }

    const total = await Patient.countDocuments(query);

    const patients = await Patient.find(query)
      .sort({ createdAt: -1 })
      .skip((pageNumber - 1) * limitNumber)
      .limit(limitNumber);

    const patientData = patients.map(serializePatient);

    const response = {
      source: "mongodb",
      success: true,
      total,
      page: pageNumber,
      pages: Math.ceil(total / limitNumber),
      count: patientData.length,
      data: patientData,
    };

    if (redisClient.isReady) {
      try {
        await redisClient.set(cacheKey, JSON.stringify(response), {
          EX: 60,
        });
      } catch (error) {
        logger.warn(`Patient cache write failed: ${error.message}`);
      }
    }

    return res.status(200).json(response);
  } catch (error) {
    return next(error);
  }
};

/*
|--------------------------------------------------------------------------
| GET ONE PATIENT
|--------------------------------------------------------------------------
*/

exports.getPatientById = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { id } = req.params;

    if (!validateMongoId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID.",
      });
    }

    if (!hospitalId || !validateMongoId(String(hospitalId))) {
      return res.status(403).json({
        success: false,
        message: "Your account is not assigned to a valid hospital.",
      });
    }

    const patient = await Patient.findOne({
      _id: id,
      hospital: hospitalId,
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: serializePatient(patient),
    });
  } catch (error) {
    return next(error);
  }
};

/*
|--------------------------------------------------------------------------
| ADD A NEW VISIT
|--------------------------------------------------------------------------
*/

exports.addPatientVisit = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { id } = req.params;

    if (!validateMongoId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID.",
      });
    }

    if (!hospitalId || !validateMongoId(String(hospitalId))) {
      return res.status(403).json({
        success: false,
        message: "Your account is not assigned to a valid hospital.",
      });
    }

    const input = { ...req.body };

    if (Array.isArray(input.vitals)) {
      input.vitals = input.vitals.map((vital) => {
        const reading = { ...vital };
        delete reading.bmi;
        return reading;
      });
    }

    const { error, value } = patientVisitSchema.validate(input, {
      abortEarly: true,
      convert: true,
    });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.details[0].message,
      });
    }

    const patient = await Patient.findOne({
      _id: id,
      hospital: hospitalId,
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found.",
      });
    }

    // Preserve the existing clinical history of older records
    // that do not yet have a visits array.
    if (!patient.visits || patient.visits.length === 0) {
      const hasLegacyHistory =
        patient.diagnosis ||
        patient.treatment ||
        patient.notes ||
        (patient.vitals && patient.vitals.length > 0) ||
        (patient.dateOfVisits && patient.dateOfVisits.length > 0);

      if (hasLegacyHistory) {
        patient.visits.push({
          visitDate:
            patient.dateOfVisits?.[patient.dateOfVisits.length - 1] ||
            patient.createdAt ||
            new Date(),
          diagnosis: patient.diagnosis || "",
          treatment: patient.treatment || "",
          notes: patient.notes || "",
          vitals: patient.vitals || [],
        });
      }
    }

    const visitDate = value.visitDate || new Date();
    const newVitals = calculateVitalBMI(value.vitals || []);

    const visit = {
      visitDate,
      diagnosis: value.diagnosis || "",
      treatment: value.treatment || "",
      notes: value.notes || "",
      vitals: newVitals,
    };

    patient.visits.push(visit);

    // Maintain compatibility with older frontend/API fields.
    patient.dateOfVisits = patient.dateOfVisits || [];
    patient.dateOfVisits.push(visitDate);

    patient.vitals = patient.vitals || [];
    patient.vitals.push(...newVitals);

    patient.diagnosis = visit.diagnosis;
    patient.treatment = visit.treatment;
    patient.notes = visit.notes;

    await patient.save();
    await clearPatientCache();

    logger.info(`New visit recorded for patient: ${patient.patientId}`);

    return res.status(201).json({
      success: true,
      message: "Patient visit recorded successfully.",
      data: serializePatient(patient),
    });
  } catch (error) {
    return next(error);
  }
};

/*
|--------------------------------------------------------------------------
| UPDATE PATIENT PROFILE
|--------------------------------------------------------------------------
*/



exports.updatePatient = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { id } = req.params;

    if (!validateMongoId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID.",
      });
    }

    if (!hospitalId || !validateMongoId(String(hospitalId))) {
      return res.status(403).json({
        success: false,
        message: "Your account is not assigned to a valid hospital.",
      });
    }

    const input = { ...req.body };

    // Remove fields that cannot be changed through profile updates.
    delete input.hospital;
    delete input.patientId;
    delete input.age;
    delete input.visits;
    delete input.vitals;
    delete input.dateOfVisit;
    delete input.dateOfVisits;
    delete input.diagnosis;
    delete input.treatment;
    delete input.notes;

    if (typeof input.gender === "string") {
      input.gender = input.gender.trim().toLowerCase();
    }

    // Parse nextOfKin only when it was supplied.
    if (input.nextOfKin !== undefined) {
      input.nextOfKin = parseArrayField(
        input.nextOfKin,
        "nextOfKin"
      );
    }

    const { error, value } = updatePatientSchema.validate(input, {
      abortEarly: true,
      convert: true,
    });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.details[0].message,
      });
    }

    const patient = await Patient.findOne({
      _id: id,
      hospital: hospitalId,
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found.",
      });
    }

    if (value.nin && value.nin !== patient.nin) {
      const existingPatient = await Patient.findOne({
        hospital: hospitalId,
        nin: value.nin,
        _id: { $ne: patient._id },
      }).select("_id");

      if (existingPatient) {
        return res.status(409).json({
          success: false,
          message: "This NIN is already registered to another patient.",
        });
      }
    }

    Object.assign(patient, value);

    // Rebuild the full name when name fields change.
    if (
      value.firstName !== undefined ||
      value.middleName !== undefined ||
      value.lastName !== undefined
    ) {
      patient.name = [
        patient.firstName,
        patient.middleName,
        patient.lastName,
      ]
        .filter(Boolean)
        .join(" ");
    }

    await patient.save();
    await clearPatientCache();

    logger.info(`Patient updated: ${patient.patientId}`);

    return res.status(200).json({
      success: true,
      message: "Patient updated successfully.",
      data: serializePatient(patient),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This NIN is already registered to another patient.",
      });
    }

    return next(error);
  }
};
/*
|--------------------------------------------------------------------------
| DELETE PATIENT
|--------------------------------------------------------------------------
*/

exports.deletePatient = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);

    if (!validateMongoId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID.",
      });
    }

    if (!hospitalId || !validateMongoId(String(hospitalId))) {
      return res.status(403).json({
        success: false,
        message: "Your account is not assigned to a valid hospital.",
      });
    }

    const patient = await Patient.findOneAndDelete({
      _id: req.params.id,
      hospital: hospitalId,
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found.",
      });
    }

    await clearPatientCache();

    logger.warn(`Patient deleted: ${patient.patientId}`);

    return res.status(200).json({
      success: true,
      message: "Patient deleted successfully.",
    });
  } catch (error) {
    return next(error);
  }
};

/*
|--------------------------------------------------------------------------
| EXPORT PATIENT PDF
|--------------------------------------------------------------------------
*/

exports.exportPDF = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);

    if (!validateMongoId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID.",
      });
    }

    if (!hospitalId || !validateMongoId(String(hospitalId))) {
      return res.status(403).json({
        success: false,
        message: "Your account is not assigned to a valid hospital.",
      });
    }

    const patient = await Patient.findOne({
      _id: req.params.id,
      hospital: hospitalId,
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found.",
      });
    }

    const doc = new PDFDocument();

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="patient-${patient.patientId}.pdf"`
    );

    doc.pipe(res);

    doc.fontSize(18).text("Patient Record", { underline: true });
    doc.moveDown();

    const age = patient.dob
      ? calculateAge(patient.dob)
      : patient.age;

    doc.fontSize(12);
    doc.text(`Patient ID: ${patient.patientId || "Not assigned"}`);
    doc.text(`Name: ${patient.name || "Not recorded"}`);
    doc.text(`Date of Birth: ${formatDateOnly(patient.dob)}`);
    doc.text(`Age: ${age ?? "Not recorded"}`);
    doc.text(`Gender: ${patient.gender || "Not recorded"}`);
    doc.text(`Phone: ${patient.phone || "Not recorded"}`);

    doc.moveDown();
    doc.fontSize(14).text("Clinical Visit History");

    const visits = patient.visits?.length
      ? patient.visits
      : [{
          visitDate: patient.dateOfVisits?.[0],
          diagnosis: patient.diagnosis,
          treatment: patient.treatment,
          notes: patient.notes,
          vitals: patient.vitals,
        }];

    visits.forEach((visit, index) => {
      doc.moveDown();
      doc.fontSize(12).text(`Visit ${index + 1}`);
      doc.fontSize(10);

      doc.text(`Date: ${formatDateOnly(visit.visitDate)}`);
      doc.text(`Diagnosis: ${visit.diagnosis || "Not recorded"}`);
      doc.text(`Treatment: ${visit.treatment || "Not recorded"}`);
      doc.text(`Notes: ${visit.notes || "None"}`);

      (visit.vitals || []).forEach((vital, vitalIndex) => {
        doc.moveDown(0.5);
        doc.text(`Vital reading ${vitalIndex + 1}`);
        doc.text(`Recorded: ${vital.recordedAt ? new Date(vital.recordedAt).toLocaleString() : "Not recorded"}`);
        doc.text(`Blood pressure: ${vital.bloodPressure || "Not recorded"}`);
        doc.text(`Weight: ${vital.weight ?? "Not recorded"} kg`);
        doc.text(`Height: ${vital.height ?? "Not recorded"} cm`);
        doc.text(`BMI: ${vital.bmi ?? "Not calculated"}`);
        doc.text(`Temperature: ${vital.temperature ?? "Not recorded"} °C`);
        doc.text(`Pulse: ${vital.pulse ?? "Not recorded"} bpm`);
        doc.text(`Respiratory rate: ${vital.respiratoryRate ?? "Not recorded"} breaths/min`);
        doc.text(`Blood glucose: ${vital.bloodGlucose ?? "Not recorded"} ${vital.bloodGlucoseUnit || ""}`);
        doc.text(`Oxygen saturation: ${vital.oxygenSaturation ?? "Not recorded"}%`);
      });
    });

    doc.end();
  } catch (error) {
    return next(error);
  }
};