// Talks to the portal running on this computer, and nothing else.
process.loadEnvFile(".env.local");
const base = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
if (!["localhost", "127.0.0.1"].includes(base.hostname)) {
  console.error("This script only works with the local portal.");
  process.exit(1);
}

export async function post(path, headers, body) {
  let response;
  try {
    response = await fetch(new URL(path, base), { method: "POST", headers, body });
  } catch {
    console.error("The portal isn't running. Start it with: npm run dev");
    process.exit(1);
  }
  const text = await response.text();
  if (!response.ok) {
    console.error(`The portal replied ${response.status}: ${text.slice(0, 200)}`);
    if (response.status === 503) console.error("Run this, then restart the portal: npm run db:env");
    process.exit(1);
  }
  return JSON.parse(text);
}
