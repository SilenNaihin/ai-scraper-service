import { ZodSchema } from "zod";
import { failure, Result, success } from "../common/Result";
import { assertUnreachable } from "../common/assert";

const MAX_ATTEMPTS = 1;

function stripMarkdownCodeBlocks(text: string): string {
  return text
    .trim()
    .replace(/^```(json)?/, '')
    .replace(/```$/, '');
}

export abstract class LLMImpl {
  abstract doOneShotCompletion(
    systemPrompt: string | null,
    input: string
  ): Promise<string>;

  async doOneShotCompletionToStructuredJson<T>(
    systemPrompt: string | null,
    input: string,
    enforcedSchema: ZodSchema<T>
  ): Promise<T> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const {data, error: errorMessage} = await fireAndParseCompletion(this, systemPrompt, input, enforcedSchema);

      if (data !== null) {
        return data;
      }
      else if (errorMessage && attempt === MAX_ATTEMPTS - 1) {
        throw new Error(errorMessage);
      }
    }

    assertUnreachable()
  }
}

async function fireAndParseCompletion<T>(
  llmImpl: LLMImpl,
  systemPrompt: string | null,
  input: string,
  enforcedSchema: ZodSchema<T>
): Promise<Result<T, string>> {
  try {
    const rawResponse: string = await llmImpl.doOneShotCompletion(
      systemPrompt,
      input
    );

    let parsedResponse: unknown;

    try {
      parsedResponse = JSON.parse(stripMarkdownCodeBlocks(rawResponse));
    }
    catch (parseError) {
      const errorMessage: string = parseError instanceof Error
        ? parseError.message
        : "Unknown parsing error";

      return failure(
        `Failed to parse LLM response as JSON: "${errorMessage}". Here's the raw response: ${rawResponse}`
      );
    }

    const validationResult = enforcedSchema.safeParse(parsedResponse);
    
    if (!validationResult.success) {
      return failure(
        `LLM response failed schema validation: ${validationResult.error.message}`
      );
    }

    return success(validationResult.data);
  }
  catch (error) {
    const errorMessage: string = error instanceof Error ? error.message : "Unknown error";
    return failure(`Failed to fire completion: ${errorMessage}`);
  }
}