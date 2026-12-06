import "../src/integrations/ai/providers/register";
import { aiService } from "../src/integrations/ai/ai.service";
import { env } from "../src/config/env";

async function main() {
  console.log(`Provider: ${env.AI_PROVIDER}`);
  console.log(`Model: ${env.AI_MODEL}`);
  console.log(`Base URL: ${env.AI_BASE_URL}`);

  if (!env.AI_API_KEY) {
    throw new Error(
      "No AI key is configured. Set GEMINI_API_KEY or AI_API_KEY in server/.env.",
    );
  }

  const result = await aiService.generate({
    task: "weekly-strategy",
    system: "You are a connection test. Return only valid JSON.",
    prompt:
      'Return exactly {"ok":true,"message":"Alyph AI connection works."}',
  });

  console.log(`Responded via ${result.provider}/${result.model}`);
  console.log(result.text.slice(0, 800));
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "The AI connection test failed.",
  );
  process.exitCode = 1;
});
