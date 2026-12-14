/** https://securitytxt.org — where to report a security problem. */
export function GET() {
  const repo = process.env.NEXT_PUBLIC_REPO_URL;
  // Default to GitHub's private vulnerability reports, so problems aren't disclosed in public issues.
  const contact = process.env.SECURITY_CONTACT || (repo ? `${repo.replace(/\/$/, "")}/security/advisories/new` : "");
  const expires = new Date(Date.now() + 365 * 86_400_000).toISOString();
  const body = [contact ? `Contact: ${contact.includes("@") && !contact.startsWith("mailto:") ? `mailto:${contact}` : contact}` : "", `Expires: ${expires}`, "Preferred-Languages: en, ms", ""].filter((l, i, a) => l || i === a.length - 1).join("\n");
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
