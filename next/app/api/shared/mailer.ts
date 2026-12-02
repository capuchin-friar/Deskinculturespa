import nodemailer from "nodemailer";
import { query } from "./database";

function env(name: string) {
  return String(process.env[name] || "").trim();
}

function splitEmails(value: string) {
  return value
    .split(/[,;\s]+/)
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry));
}

export async function getAdminNotifyEmails() {
  const emails = new Set(splitEmails(env("ADMIN_NOTIFY_EMAIL") || env("ADMIN_EMAIL")));
  try {
    const { rows } = await query<{ email: string }>(
      `SELECT email FROM users
       WHERE LOWER(TRIM(COALESCE(role, ''))) = 'admin'
         AND email IS NOT NULL
         AND TRIM(email) <> ''`,
    );
    for (const row of rows) {
      for (const email of splitEmails(row.email)) emails.add(email);
    }
  } catch (error) {
    console.error("Could not load admin emails for payment notice", error);
  }
  return [...emails];
}

function createTransport() {
  const host = env("SMTP_HOST") || "smtp.gmail.com";
  const port = Number(env("SMTP_PORT") || 587);
  const user = env("SMTP_USER") || env("SMTP_EMAIL");
  const pass = env("SMTP_PASS") || env("SMTP_PASSWORD");
  if (!user || !pass) return null;
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

export async function sendAdminEmail(options: {
  subject: string;
  text: string;
  html: string;
}) {
  const to = await getAdminNotifyEmails();
  if (to.length === 0) {
    console.warn("No admin emails configured; skipped payment notice.");
    return false;
  }

  const transporter = createTransport();
  if (!transporter) {
    console.warn("SMTP_USER/SMTP_PASS are not set; skipped payment notice.");
    return false;
  }

  const from =
    env("MAIL_FROM") ||
    env("SMTP_FROM") ||
    `DeSkinCulture <${env("SMTP_USER") || env("SMTP_EMAIL") || to[0]}>`;

  try {
    await transporter.sendMail({
      from,
      to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "EAUTH") {
      throw new Error(
        "SMTP login failed. For Gmail, SMTP_USER must be the Gmail address and SMTP_PASS must be a 16-character App Password (not the account password).",
      );
    }
    throw error;
  }
  return true;
}
