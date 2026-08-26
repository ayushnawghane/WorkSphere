import { Resend } from "resend";

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

/**
 * Best-effort — a failed/unconfigured send never blocks the action that
 * triggered it (leave approval, org creation, etc. should all succeed
 * even if the email doesn't go out).
 */
export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}) {
  if (!resend) {
    console.warn("RESEND_API_KEY not set — skipping email:", subject);
    return;
  }

  try {
    await resend.emails.send({
      from: "WorkSphere <onboarding@resend.dev>",
      to,
      subject,
      html,
    });
  } catch (err) {
    console.error("Failed to send email:", err);
  }
}
