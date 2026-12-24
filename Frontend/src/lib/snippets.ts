export interface SnippetInput {
  endpoint: string
  publicKey: string
  label: string
}

export type SnippetId =
  | 'html'
  | 'react'
  | 'nextjs'
  | 'vue'
  | 'nuxt'
  | 'svelte'
  | 'astro'
  | 'fetch'
  | 'curl'

export type SnippetLanguage = 'html' | 'tsx' | 'js' | 'bash'

export interface SnippetOption {
  id: SnippetId
  label: string
  language: SnippetLanguage
}

export const SNIPPET_OPTIONS: SnippetOption[] = [
  { id: 'html', label: 'HTML Form', language: 'html' },
  { id: 'react', label: 'React', language: 'tsx' },
  { id: 'nextjs', label: 'Next.js', language: 'tsx' },
  { id: 'vue', label: 'Vue', language: 'html' },
  { id: 'nuxt', label: 'Nuxt', language: 'html' },
  { id: 'svelte', label: 'Svelte', language: 'html' },
  { id: 'astro', label: 'Astro', language: 'html' },
  { id: 'fetch', label: 'JavaScript fetch()', language: 'js' },
  { id: 'curl', label: 'cURL', language: 'bash' },
]

export function getSnippetOption(id: SnippetId): SnippetOption {
  return SNIPPET_OPTIONS.find((option) => option.id === id) ?? SNIPPET_OPTIONS[0]
}

export function buildSnippet(id: SnippetId, input: SnippetInput): string {
  switch (id) {
    case 'html':
      return buildHtmlSnippet(input)
    case 'react':
      return buildReactSnippet(input)
    case 'nextjs':
      return buildNextjsSnippet(input)
    case 'vue':
      return buildVueSnippet(input)
    case 'nuxt':
      return buildNuxtSnippet(input)
    case 'svelte':
      return buildSvelteSnippet(input)
    case 'astro':
      return buildAstroSnippet(input)
    case 'fetch':
      return buildFetchSnippet(input)
    case 'curl':
      return buildCurlSnippet(input)
  }
}

export function buildHtmlSnippet({ endpoint, publicKey }: SnippetInput): string {
  return `<form action="${endpoint}" method="POST">
  <input type="hidden" name="accessKey" value="${publicKey}" />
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

export function buildReactSnippet({ endpoint, publicKey }: SnippetInput): string {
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

export function buildNextjsSnippet({ endpoint, publicKey }: SnippetInput): string {
  return `"use client";

import { useState, type FormEvent } from "react";

export default function ContactForm() {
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

export function buildVueSnippet({ endpoint, publicKey }: SnippetInput): string {
  return `<script setup lang="ts">
import { ref } from "vue";

const status = ref<"idle" | "sending" | "sent" | "error">("idle");

async function handleSubmit(e: Event) {
  const form = e.currentTarget as HTMLFormElement;
  const data = Object.fromEntries(new FormData(form));
  status.value = "sending";
  try {
    const res = await fetch("${endpoint}", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ accessKey: "${publicKey}", ...data }),
    });
    if (!res.ok) throw new Error("Request failed");
    form.reset();
    status.value = "sent";
  } catch {
    status.value = "error";
  }
}
</script>

<template>
  <form @submit.prevent="handleSubmit">
    <input type="text" name="_gotcha" style="display: none" tabindex="-1" autocomplete="off" />
    <input type="text" name="name" placeholder="Your name" required />
    <input type="email" name="email" placeholder="you@example.com" required />
    <textarea name="message" placeholder="Your message" required />
    <button type="submit" :disabled="status === 'sending'">
      {{ status === "sending" ? "Sending..." : "Send message" }}
    </button>
    <p v-if="status === 'sent'">Thanks! Your message has been sent.</p>
    <p v-else-if="status === 'error'">Something went wrong. Please try again.</p>
  </form>
</template>`
}

export function buildNuxtSnippet({ endpoint, publicKey }: SnippetInput): string {
  return `<script setup lang="ts">
// Nuxt auto-imports ref and $fetch — no imports needed.
const status = ref<"idle" | "sending" | "sent" | "error">("idle");

async function handleSubmit(e: Event) {
  const form = e.currentTarget as HTMLFormElement;
  const data = Object.fromEntries(new FormData(form));
  status.value = "sending";
  try {
    await $fetch("${endpoint}", {
      method: "POST",
      headers: { Accept: "application/json" },
      body: { accessKey: "${publicKey}", ...data },
    });
    form.reset();
    status.value = "sent";
  } catch {
    status.value = "error";
  }
}
</script>

<template>
  <form @submit.prevent="handleSubmit">
    <input type="text" name="_gotcha" style="display: none" tabindex="-1" autocomplete="off" />
    <input type="text" name="name" placeholder="Your name" required />
    <input type="email" name="email" placeholder="you@example.com" required />
    <textarea name="message" placeholder="Your message" required />
    <button type="submit" :disabled="status === 'sending'">
      {{ status === "sending" ? "Sending..." : "Send message" }}
    </button>
    <p v-if="status === 'sent'">Thanks! Your message has been sent.</p>
    <p v-else-if="status === 'error'">Something went wrong. Please try again.</p>
  </form>
</template>`
}

export function buildSvelteSnippet({ endpoint, publicKey }: SnippetInput): string {
  return `<script lang="ts">
  let status: "idle" | "sending" | "sent" | "error" = "idle";

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const data = Object.fromEntries(new FormData(form));
    status = "sending";
    try {
      const res = await fetch("${endpoint}", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ accessKey: "${publicKey}", ...data }),
      });
      if (!res.ok) throw new Error("Request failed");
      form.reset();
      status = "sent";
    } catch {
      status = "error";
    }
  }
</script>

<form onsubmit={handleSubmit}>
  <input type="text" name="_gotcha" style="display: none" tabindex="-1" autocomplete="off" />
  <input type="text" name="name" placeholder="Your name" required />
  <input type="email" name="email" placeholder="you@example.com" required />
  <textarea name="message" placeholder="Your message" required />
  <button type="submit" disabled={status === "sending"}>
    {status === "sending" ? "Sending..." : "Send message"}
  </button>
  {#if status === "sent"}
    <p>Thanks! Your message has been sent.</p>
  {:else if status === "error"}
    <p>Something went wrong. Please try again.</p>
  {/if}
</form>`
}

export function buildAstroSnippet({ endpoint, publicKey }: SnippetInput): string {
  return `---
// src/components/ContactForm.astro
---

<form id="mailey-contact-form">
  <input type="text" name="_gotcha" style="display: none" tabindex="-1" autocomplete="off" />
  <input type="text" name="name" placeholder="Your name" required />
  <input type="email" name="email" placeholder="you@example.com" required />
  <textarea name="message" placeholder="Your message" required />
  <button type="submit">Send message</button>
  <p id="mailey-form-status" aria-live="polite"></p>
</form>

<script>
  const endpoint = "${endpoint}";
  const accessKey = "${publicKey}";
  const form = document.getElementById("mailey-contact-form");
  const status = document.getElementById("mailey-form-status");

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form || !status) return;
    status.textContent = "Sending...";
    const data = Object.fromEntries(new FormData(form));
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ accessKey, ...data }),
      });
      if (!res.ok) throw new Error("Request failed");
      form.reset();
      status.textContent = "Thanks! Your message has been sent.";
    } catch {
      status.textContent = "Something went wrong. Please try again.";
    }
  });
</script>`
}

export function buildFetchSnippet({ endpoint, publicKey }: SnippetInput): string {
  return `const res = await fetch("${endpoint}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Accept": "application/json",
  },
  body: JSON.stringify({
    accessKey: "${publicKey}",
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

export function buildCurlSnippet({ endpoint, publicKey }: SnippetInput): string {
  return `curl -X POST "${endpoint}" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json" \\
  -d '{
    "accessKey": "${publicKey}",
    "name": "Jane Doe",
    "email": "jane@example.com",
    "message": "Testing my Mailey form endpoint."
  }'`
}
