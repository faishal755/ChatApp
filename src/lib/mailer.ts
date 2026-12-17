import nodemailer from "nodemailer";

interface SendOtpResult {
  delivered: boolean;
}

export async function sendVerificationOtpEmail(
  toEmail: string,
  name: string,
  otp: string
): Promise<SendOtpResult> {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = Number(process.env.SMTP_PORT || "587");
  const from = process.env.SMTP_FROM || user || "noreply@chatapp.local";

  if (!host || !user || !pass) {
    console.info(
      `[OTP] to=${toEmail} code=${otp} (valid 30s; set SMTP_HOST/SMTP_USER/SMTP_PASS to send email)`
    );
    return { delivered: false };
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 10000,
  });

  await transporter.sendMail({
    from,
    to: toEmail,
    subject: "Verify your ChatApp email address",
    text: `Hi ${name},\n\nYour ChatApp verification code is: ${otp}\n\nThis code expires in 30 seconds.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
        <h2 style="color: #15803d; margin-top: 0;">Verify your ChatApp email</h2>
        <p style="color: #374151;">Hi ${name},</p>
        <p style="color: #374151;">Use the 6-digit code below to verify your email address:</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #111827; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 16px; text-align: center; margin: 20px 0;">
          ${otp}
        </div>
        <p style="color: #6b7280; font-size: 13px;">This code expires in 30 seconds. If you didn't request this, you can safely ignore this email.</p>
      </div>
    `,
  });

  return { delivered: true };
}
