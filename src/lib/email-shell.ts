const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// The MotionSmith card, shared by automatic emails and Kit updates. Tables and inline styles: email apps ignore most modern CSS.
export function emailCard(c: { site: string; support: string; heading: string; body: string; footer: string; button?: { label: string; url: string } }) {
  const paragraphs = c.body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px;color:#c8c8d0">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`).join("");
  const button = c.button ? `<p style="margin:28px 0 0"><a href="${c.button.url}" style="display:inline-block;background:#fff;color:#000;font-weight:bold;padding:14px 24px;border-radius:10px;text-decoration:none">${c.button.label}</a></p>` : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#0b0b0f;border:1px solid #27272a;border-radius:16px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6">
<tr><td><img src="${c.site}/email-header.jpg" width="600" alt="MotionSmith" style="display:block;width:100%;height:auto;border:0"></td></tr>
<tr><td style="padding:32px">
<h1 style="margin:0 0 12px;font-size:26px;line-height:1.25;color:#fff">${escapeHtml(c.heading)}</h1>
${paragraphs}${button}
</td></tr>
<tr><td style="padding:20px 32px;border-top:1px solid #27272a;font-size:13px;color:#a1a1aa">Need help? <a href="${c.support}" style="color:#a78bfa">Join us on Discord</a>. ${c.footer}</td></tr>
</table>`;
}
