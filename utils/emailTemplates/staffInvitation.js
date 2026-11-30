
const staffInvitationTemplate = ({ firstName, role, hospitalName, invitationUrl, expiresInHours }) => {
  const safeFirstName = String(firstName || "there");
  const safeRole = String(role || "staff").toUpperCase();
  const safeHospital = String(hospitalName || "your hospital");
  const safeUrl = String(invitationUrl || "");
  const expiry = Number(expiresInHours) || 24;

  return {
    subject: `Your CarePulse ${role} account invitation`,

    text: `
Hello ${safeFirstName},

You have been invited to join ${safeHospital} on CarePulse Clinic as a ${role}.

Use the link below to set your password and activate your account setup:

${safeUrl}

This invitation expires in ${expiry} hours and can only be used once.

If you were not expecting this invitation, please ignore this email.

CarePulse Clinic
    `.trim(),

    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CarePulse Staff Invitation</title>
</head>
<body style="margin:0;padding:30px;background:#f4f7fb;font-family:Arial,sans-serif;color:#1f2937;">
  <div style="max-width:560px;margin:auto;background:#ffffff;border-radius:12px;padding:32px;">
    <h2 style="color:#0f766e;margin-top:0;">CarePulse Clinic</h2>

    <h3>You have been invited!</h3>

    <p>Hello ${safeFirstName},</p>

    <p>
      You have been invited to join <strong>${safeHospital}</strong>
      as a <strong>${safeRole}</strong>.
    </p>

    <p>
      Click the button below to create your password and complete
      your account setup.
    </p>

    <div style="text-align:center;margin:30px 0;">
      <a
        href="${safeUrl}"
        style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;padding:14px 26px;border-radius:7px;font-weight:bold;"
      >
        Set My Password
      </a>
    </div>

    <p>
      This invitation expires in ${expiry} hours and can only be used once.
    </p>

    <p style="font-size:13px;color:#6b7280;">
      If you were not expecting this invitation, you can ignore this email.
    </p>

    <hr style="border:0;border-top:1px solid #e5e7eb;margin:25px 0;" />

    <p style="font-size:12px;color:#6b7280;">
      CarePulse Clinic — Secure Healthcare Management
    </p>
  </div>
</body>
</html>
    `.trim(),
  };
};

module.exports = staffInvitationTemplate;