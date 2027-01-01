# Live Translate

The interpreter route (`src/app/api/interpreter/translate/route.ts`) translates through the Claude API with the official `@anthropic-ai/sdk`. It replaces the [OpenRouter pilot](openrouter-founder-pilot.md).

- **Model:** `claude-opus-5-6`, fixed server-side. A model name sent by the browser is ignored.
- **Effort:** `low`, because live translation is latency-sensitive.
- **Output:** structured JSON. Anything other than a normally finished answer (refusal, cut-off output, schema failure) is rejected with a safe error.
- **Fallback:** if a safety classifier declines a sentence, the API may retry it on the model Anthropic recommends (`fallbacks: "default"`, beta).
- **Time limit:** 30 seconds for the whole call, including one retry.

Access is unchanged: only the founder account can translate, the public pause stays in place, and origin, language and length checks still run before any provider call.

## Setup

1. Create an API key in the [Claude Console](https://platform.claude.com/). Do not paste it in chat or commit it.
2. Save it as the server-only environment variable `ANTHROPIC_API_KEY` in the hosting settings (Vercel: Production and Preview), then redeploy. For local testing use the ignored `.env.local`.
3. Sign in as the founder and test Indonesian to Mandarin and back, on the actual phone, checking quality and delay.
4. Remove `OPENROUTER_API_KEY` from the hosting settings once this works.

Without the key the route returns "not ready yet" and calls no provider.

## Cost and data

Claude API usage is billed; the pilot's free model is no longer used. Claude Opus 5.6 costs $4 per million input tokens and $20 per million output tokens (checked 2026-12-27), and thinking counts as output. Set a spend limit in the Console before turning this on.

Claude Opus 5.6 requires 30-day data retention. An organization with a zero data retention agreement may get a 400 error; `claude-opus-5-5` does not have this requirement.

## References

- https://platform.claude.com/docs/en/models/opus-5-6/migration-guide
- https://platform.claude.com/docs/en/build-with-claude/structured-outputs
- https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/server-side-fallback
- https://platform.claude.com/docs/en/about-claude/pricing
