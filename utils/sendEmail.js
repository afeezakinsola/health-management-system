
const nodemailer = require("nodemailer");

let transporter;

const getTransporter = () => {
  if (transporter) return transporter;

  const requiredVariables = [
    "MAILJET_API_KEY",
    "MAILJET_SECRET_KEY",
    "EMAIL_FROM",
  ];

  const missing = requiredVariables.filter(
    (key) => !process.env[key]
  );

  if (missing.length) {
    throw new Error(
      `Mailjet configuration is incomplete. Missing: ${missing.join(", ")}`
    );
  }

  transporter = nodemailer.createTransport({
    host: "in-v3.mailjet.com",
    port: 587,
    secure: false,
    auth: {
      user: process.env.MAILJET_API_KEY,
      pass: process.env.MAILJET_SECRET_KEY,
    },
  });

  return transporter;
};

const sendEmail = async ({ to, subject, html, text }) => {
  const mailer = getTransporter();

  return mailer.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject,
    html,
    text,
  });
};

module.exports = sendEmail;