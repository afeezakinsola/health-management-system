
require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const connectDB = require("../config/db");
const Hospital = require("../models/hospital");
const User = require("../models/user");
const StaffSequence = require("../models/staffSequence");

const createAdmin = async () => {
  try {
    await connectDB();

    // Safety check: this script must run only against the clean database.
    const expectedDatabase = "carepulse";

    if (mongoose.connection.name !== expectedDatabase) {
      throw new Error(
        `Wrong database: ${mongoose.connection.name}. Expected ${expectedDatabase}.`
      );
    }

    const name = process.env.ADMIN_NAME?.trim();
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;

    const hospitalName = process.env.HOSPITAL_NAME?.trim();
    const hospitalCode = (
      process.env.HOSPITAL_CODE || "UNITY-001"
    ).trim().toUpperCase();

    if (!name || !email || !password) {
      throw new Error(
        "ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD are required."
      );
    }

    if (!hospitalName) {
      throw new Error("HOSPITAL_NAME is required.");
    }

    if (password.length < 12) {
      throw new Error("Use a password of at least 12 characters.");
    }

    // Create the hospital if it does not already exist.
    let hospital = await Hospital.findOne({ code: hospitalCode });

    if (!hospital) {
      hospital = await Hospital.create({
        name: hospitalName,
        code: hospitalCode,
        email: process.env.HOSPITAL_EMAIL || undefined,
        phone: process.env.HOSPITAL_PHONE || undefined,
        address: process.env.HOSPITAL_ADDRESS || undefined,
        city: process.env.HOSPITAL_CITY || undefined,
        state: process.env.HOSPITAL_STATE || undefined,
        country: "Nigeria",
        status: "active",
      });

      console.log("Hospital created:", hospital.name);
    }

    if (hospital.status !== "active") {
      throw new Error("The hospital is not active.");
    }

    // Do not create another admin if one already exists.
    const existingAdmin = await User.findOne({
      hospital: hospital._id,
      role: "admin",
    });

    if (existingAdmin) {
      throw new Error(
        `An admin already exists for ${hospital.name}. No changes were made.`
      );
    }

    // Ensure the email is not already used by another account.
    const emailExists = await User.findOne({ email });

    if (emailExists) {
      throw new Error("That email address is already in use.");
    }

    // Generate the administrator's Staff ID.
    const sequence = await StaffSequence.findOneAndUpdate(
      {
        hospital: hospital._id,
        role: "admin",
      },
      {
        $inc: { sequence: 1 },
        $setOnInsert: {
          hospital: hospital._id,
          role: "admin",
        },
      },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
      }
    );

    const staffId = `ADM-${String(sequence.sequence).padStart(6, "0")}`;

    const hashedPassword = await bcrypt.hash(password, 12);

    const admin = await User.create({
      name,
      email,
      password: hashedPassword,
      role: "admin",
      hospital: hospital._id,
      staffId,
      isActive: true,
      tokenVersion: 0,
      credentialStatus: "not_required",
    });

    console.log("\nAdministrator created successfully.");
    console.log("Database:", mongoose.connection.name);
    console.log("Hospital:", hospital.name);
    console.log("Hospital code:", hospital.code);
    console.log("Staff ID:", admin.staffId);
    console.log("Email:", admin.email);
    console.log("Role:", admin.role);
    console.log("Password: not displayed");
  } catch (error) {
    console.error("Admin creation failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

createAdmin();