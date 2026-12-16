export interface SnippetInput {
  endpoint: string
  publicKey: string
  label: string
}

export function buildHtmlSnippet({ endpoint, publicKey, label }: SnippetInput): string {
  return `<form action="${endpoint}" method="POST">
  <input type="hidden" name="accessKey" value="${publicKey}" />
  <input type="hidden" name="subject" value="${label} submission" />
  <!-- Honeypot anti-spam field -->
  <input type="text" name="_gotcha" style="display:none" tabindex="-1" autocomplete="off" />

  <label>
    Name
    <input type="text" name="name" required />
  </label>

  <label>
    Email
    <input type="email" name="email" required />
  </label>

  <label>
    Message
    <textarea name="message" required></textarea>
  </label>

  <button type="submit">Send</button>
</form>`
}

export function buildReactSnippet({ endpoint, publicKey, label }: SnippetInput): string {
  return `import { useState, type FormEvent } from "react";

export function ContactForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("sending");
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));

    try {
      const res = await fetch("${endpoint}", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
        },
        body: JSON.stringify({
          accessKey: "${publicKey}",
          subject: "${label} submission",
          ...data,
        }),
      });
      if (!res.ok) throw new Error("Request failed");
      form.reset();
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <input type="text" name="_gotcha" style={{ display: "none" }} tabIndex={-1} autoComplete="off" />
      <input type="text" name="name" placeholder="Your name" required />
      <input type="email" name="email" placeholder="you@example.com" required />
      <textarea name="message" placeholder="Your message" required />
      <button type="submit" disabled={status === "sending"}>
        {status === "sending" ? "Sending..." : "Send message"}
      </button>
      {status === "sent" && <p>Thanks! Your message has been sent.</p>}
      {status === "error" && <p>Something went wrong. Please try again.</p>}
    </form>
  );
}`
}

export function buildFetchSnippet({ endpoint, publicKey, label }: SnippetInput): string {
  return `const res = await fetch("${endpoint}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Accept": "application/json",
  },
  body: JSON.stringify({
    accessKey: "${publicKey}",
    subject: "${label} submission",
    name: "Jane Doe",
    email: "jane@example.com",
    message: "Hello from my static site!",
  }),
});

const data = await res.json();
if (!res.ok || !data.success) {
  throw new Error(data.error || "Submission failed");
}`
}

export function buildCurlSnippet({ endpoint, publicKey, label }: SnippetInput): string {
  return `curl -X POST "${endpoint}" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json" \\
  -d '{
    "accessKey": "${publicKey}",
    "subject": "${label} submission",
    "name": "Jane Doe",
    "email": "jane@example.com",
    "message": "Testing my Mailey form endpoint."
  }'`
}
