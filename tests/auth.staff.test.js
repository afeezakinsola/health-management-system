
const request = require("supertest");
const bcrypt = require("bcryptjs");

process.env.JWT_SECRET = "test-jwt-secret";
process.env.FRONTEND_URL = "http://localhost:5173";

const app = require("../app");
const User = require("../models/user");
const Hospital = require("../models/hospital");

describe("Staff onboarding workflow", () => {
  let hospital;
  let adminToken;

  const doctorEmail = "doctor-test@example.com";
  const temporaryPassword = "TempDoctor@123";
  const permanentPassword = "DoctorTest@123";

  beforeEach(async () => {
    hospital = await Hospital.create({
      name: "Test Hospital",
      code: "TEST001",
      email: "hospital-test@example.com",
      phone: "08012345678",
      address: "Test Street",
      city: "Lagos",
      state: "Lagos",
      country: "Nigeria",
      status: "active",
    });

    const hashedPassword = await bcrypt.hash("AdminTest@123", 10);

    await User.create({
      name: "Test Admin",
      email: "admin-test@example.com",
      password: hashedPassword,
      role: "admin",
      hospital: hospital._id,
      staffId: "ADM-TEST-001",
      isActive: true,
      credentialStatus: "not_required",
    });

    const adminLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "admin-test@example.com",
        password: "AdminTest@123",
      });

    expect(adminLogin.statusCode).toBe(200);
    adminToken = adminLogin.body.token;

    expect(adminToken).toBeTruthy();
  });

  it("should create, onboard, approve and activate a doctor", async () => {
    // 1. Admin creates the doctor account.
    const createDoctor = await request(app)
      .post("/api/v1/auth/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        firstName: "Test",
        lastName: "Doctor",
        email: doctorEmail,
        role: "doctor",
        temporaryPassword,
        confirmTemporaryPassword: temporaryPassword,
        nin: "12345678901",
        dob: "1995-05-15",
        gender: "male",
        phone: "08012345678",
        address: "Test Street, Lagos",
        stateOfOrigin: "Lagos",
        lgaOfOrigin: "Ikeja",
        institution: "Test Medical University",
        qualification: "MBBS",
        graduationYear: 2020,
        specialization: "General Medicine",
        professionalBody: "Medical and Dental Council of Nigeria",
        registrationNumber: "MDCN-TEST-001",
        licenseExpiryDate: "2030-12-31",
        dateEmployed: "2024-01-15",
        additionalCertificates: [],
      });

    expect(createDoctor.statusCode).toBe(201);

    const doctorId =
      createDoctor.body.data?.id || createDoctor.body.data?._id;

    expect(doctorId).toBeTruthy();
    expect(createDoctor.body.data.mustChangePassword).toBe(true);
    expect(createDoctor.body.data.credentialStatus).toBe("pending");
    expect(createDoctor.body.data.isActive).toBe(false);

    // 2. Doctor logs in using the temporary password.
    const temporaryLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: doctorEmail,
        password: temporaryPassword,
      });

    expect(temporaryLogin.statusCode).toBe(200);
    expect(temporaryLogin.body.requiresPasswordChange).toBe(true);

    const passwordChangeToken = temporaryLogin.body.token;
    expect(passwordChangeToken).toBeTruthy();

    // 3. Doctor changes the temporary password.
    const passwordChange = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${passwordChangeToken}`)
      .send({
        currentPassword: temporaryPassword,
        newPassword: permanentPassword,
      });

    expect(passwordChange.statusCode).toBe(200);

    const updatedDoctor = await User.findById(doctorId);

    expect(updatedDoctor.mustChangePassword).toBe(false);
    expect(updatedDoctor.passwordSetAt).toBeTruthy();
    expect(updatedDoctor.isActive).toBe(false);

    // 4. Admin verifies the doctor's professional credentials.
    const approval = await request(app)
      .patch(`/api/v1/auth/users/${doctorId}/credentials`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        status: "verified",
        note: "Automated test approval",
      });

    expect(approval.statusCode).toBe(200);

    const approvedDoctor = await User.findById(doctorId);

    expect(approvedDoctor.credentialStatus).toBe("verified");
    expect(approvedDoctor.isActive).toBe(true);
    expect(approvedDoctor.staffId).toBeTruthy();

    // 5. Doctor logs in using the permanent password.
    const doctorLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: doctorEmail,
        password: permanentPassword,
      });

    expect(doctorLogin.statusCode).toBe(200);
    expect(doctorLogin.body.requiresPasswordChange).toBe(false);
    expect(doctorLogin.body.token).toBeTruthy();
  }, 60000);
});
