
const request = require("supertest");
const bcrypt = require("bcryptjs");

process.env.JWT_SECRET = "test-jwt-secret";
process.env.FRONTEND_URL = "http://localhost:5173";

jest.mock("../utils/sendEmail", () =>
  jest.fn().mockResolvedValue({ messageId: "test-message" })
);

const sendEmail = require("../utils/sendEmail");
const app = require("../app");
const User = require("../models/user");
const Hospital = require("../models/hospital");

describe("Staff onboarding workflow", () => {
  let hospital;
  let adminToken;

  const doctorEmail = "doctor-test@example.com";
  const doctorPassword = "DoctorTest@123";

  beforeAll(async () => {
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
    });
  });

  it("should create, onboard, approve and allow a doctor to log in", async () => {
    // 1. Admin login
    const adminLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "admin-test@example.com",
        password: "AdminTest@123",
      });

    expect(adminLogin.statusCode).toBe(200);

    adminToken =
      adminLogin.body.token || adminLogin.body.data?.token;

    expect(adminToken).toBeTruthy();

    // 2. Admin creates doctor
    const createDoctor = await request(app)
      .post("/api/v1/auth/users")
      .set("Authorization", `Bearer ${adminToken}`)
.send({
  firstName: "Test",
  lastName: "Doctor",
  email: doctorEmail,
  role: "doctor",
});

    expect(createDoctor.statusCode).toBe(201);

    const doctorId =
      createDoctor.body.data?.id || createDoctor.body.data?._id;

    expect(doctorId).toBeTruthy();
    expect(sendEmail).toHaveBeenCalled();

    // 3. Extract invitation token from the mocked email object.
    const sentEmail = sendEmail.mock.calls[0][0];

    const emailContent = [
      sentEmail.html || "",
      sentEmail.text || "",
    ].join(" ");

    const tokenMatch = emailContent.match(/token=([a-f0-9]{64})/);

    expect(tokenMatch).toBeTruthy();

    // 4. Doctor sets password
    const setPassword = await request(app)
      .post("/api/v1/auth/set-password")
      .send({
        token: tokenMatch[1],
        password: doctorPassword,
      });

    expect(setPassword.statusCode).toBe(200);

    // 5. Doctor cannot log in before admin approval
    const loginBeforeApproval = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: doctorEmail,
        password: doctorPassword,
      });

    expect(loginBeforeApproval.statusCode).toBe(403);

    // 6. Admin approves doctor's credentials
    const approval = await request(app)
      .patch(`/api/v1/auth/users/${doctorId}/credentials`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        status: "verified",
        note: "Automated test approval",
      });

    expect(approval.statusCode).toBe(200);

    console.log("CREDENTIAL APPROVAL RESPONSE:", approval.statusCode, approval.body);

    // 7. Doctor can now log in
    const doctorLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: doctorEmail,
        password: doctorPassword,
      });

    expect(doctorLogin.statusCode).toBe(200);
  }, 30000);
});
