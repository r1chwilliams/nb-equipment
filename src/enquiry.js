// Enquiries from the website's form: checking one, and emailing it to the team.
import { text } from './check.js';
import { Refused } from './refused.js';

const line = (...args) => text(...args).replace(/\s+/g, ' ');

export function checkEnquiry(input) {
  const email = line(input, 'email', 'Your email', 200);
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email)) throw new Refused('Check your email address, so we can reply to you.');
  return {
    type: line(input, 'type', 'The type of enquiry', 60),
    machine: line(input, 'machine', 'What you are interested in', 80),
    model: line(input, 'model', 'The model', 120, false),
    need: text(input, 'need', 'What you need to make or package', 3000),
    name: line(input, 'name', 'Your name', 100),
    company: line(input, 'company', 'Your company', 120, false),
    email,
    phone: line(input, 'phone', 'Your phone number', 40, false),
  };
}

/** Email is on once both secrets are in Cloudflare. */
export const emailIsOn = env => Boolean(env.RESEND_API_KEY && env.ENQUIRY_EMAIL);

/** Sends one enquiry with Resend. Replying to the email answers the customer. */
export async function emailEnquiry(env, id, enquiry) {
  const { type, machine, model, need, name, company, email, phone } = enquiry;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'User-Agent': 'website-enquiries/1.0', 'Idempotency-Key': id },
    body: JSON.stringify({
      from: env.ENQUIRY_FROM || 'Website enquiries <onboarding@resend.dev>',
      to: [env.ENQUIRY_EMAIL],
      reply_to: email,
      subject: `Website enquiry: ${model || machine}, from ${company || name}`,
      text: [`Interested in: ${[machine, model].filter(Boolean).join(', ')}`, `Type of enquiry: ${type}`, `Name: ${name}`, `Company: ${company || 'not given'}`, `Email: ${email}`, `Phone: ${phone || 'not given'}`, '', 'What they need to make or package:', need].join('\n'),
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
}
