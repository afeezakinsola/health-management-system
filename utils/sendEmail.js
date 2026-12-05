
const nodemailer = require("nodemailer");
const logger = require("./logger");

let transporter;

const getTransporter = () => {
  if (transporter) return transporter;

  const requiredVariables = [
    "MAILJET_API_KEY",
    "MAILJET_SECRET_KEY",
    "EMAIL_FROM",
  ];

  const missing = requiredVariables.filter(
    (key) => !process.env[key]?.trim()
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
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });

  return transporter;
};

const sendEmail = async ({ to, subject, html, text }) => {
  const mailer = getTransporter();

  try {
    await mailer.verify();

    const result = await mailer.sendMail({
      from: process.env.EMAIL_FROM,
      to,
      subject,
      html,
      text,
    });

    logger.info("Invitation email accepted by SMTP server", {
      messageId: result.messageId,
      accepted: result.accepted,
      rejected: result.rejected,
      response: result.response,
    });

    if (!result.accepted?.length || result.rejected?.length) {
      throw new Error("SMTP server did not accept all intended recipients.");
    }

    return result;
  } catch (error) {
    logger.error("Invitation email delivery error", {
      message: error.message,
      code: error.code,
      responseCode: error.responseCode,
      command: error.command,
    });

    throw error;
  }
};

module.exports = sendEmail;