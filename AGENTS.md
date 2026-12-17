# PartPulse Engineering Rules

## Stack & Architecture (Strict)
- Framework: Next.js 15+ (App Router), TypeScript, Tailwind CSS, Lucide React icons.
- Persistence: File-backed local JSON store (`data/db.json`) via a clean helper `lib/store.ts` with atomic reads/writes so zero external DB setup is required.
- Realtime Sync: Use lightweight 1.5-second polling or Server-Sent Events (`/api/events`) so the Control Tower, Technician SOS view, and Factory B Mobile view stay instantly synchronized across devices.
- AI SDK: Use `@google/genai` server-side only (`process.env.GEMINI_API_KEY`). NEVER expose API keys to client components.
- Demo Resilience: Every AI route MUST include an automatic deterministic fallback if `GEMINI_API_KEY` is missing or a network call times out (>8s), clearly labeled in logs only (never crash the UI).

## Coding Rules
- Work strictly one step at a time. Never build future phases early.
- After every step, run `npm run build` or `npx tsc --noEmit` to verify zero TypeScript or build errors before stopping.
- Keep UI high-contrast industrial dark/slate theme with bright safety-amber (`#F59E0B`) and emerald (`#10B981`) accents—readable on a bright hackathon projector.
- Include a subtle "Demo Speed Mode (15s Tourniquet Timer)" toggle in the header for live stage judging.