import OpenAI from 'openai';
import { LLMImpl } from '../../llm-interface';

type OpenaiResponseCreateBaseParams = Omit<OpenAI.Responses.ResponseCreateParamsNonStreaming, 'input' | 'instructions'>;

enum SupportedApi {
  GPT_4O_VARIANTS = 'gpt-4o-variants',
  GPT_5_VARIANTS = 'gpt-5-variants'
}

function detectModelApi(modelName: string): SupportedApi {
  if (modelName.startsWith('gpt-5')) {
    return SupportedApi.GPT_5_VARIANTS;
  }
  if (modelName.startsWith('gpt-4')) {
    return SupportedApi.GPT_4O_VARIANTS;
  }
  throw new Error(
    `Unsupported model: ${modelName}. Model must start with "gpt-4" or "gpt-5"`
  );
}

function buildBaseResponseConfig(
  modelName: string
): OpenaiResponseCreateBaseParams {
  const apiType: SupportedApi = detectModelApi(modelName);
  
  const baseConfig: OpenaiResponseCreateBaseParams = {
    model: modelName,
    max_output_tokens: 4000,
  };
  
  switch (apiType) {
    case SupportedApi.GPT_4O_VARIANTS:
      baseConfig.temperature = 0.1;
      break;
      
    case SupportedApi.GPT_5_VARIANTS:
      // GPT-5 models support "minimal" reasoning mode, which is lower than "low"
      // https://platform.openai.com/docs/guides/latest-model#minimal-reasoning-effort
      baseConfig.reasoning = { effort: "minimal" };
      break;
  }
  
  return baseConfig;
}

export class OpenAILLMImpl extends LLMImpl {
  private client: OpenAI;
  private baseResponseCreationConfig: OpenaiResponseCreateBaseParams;

  constructor() {
    super();
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }

    // NOTE: For Azure deployments, this `model` name is the name of the deployment and
    // won't actually dictate which model is used. (That must be done through Azure in the
    // deployment configuration directly). For regular OpenAI use without azure,
    // this selects the model as you'd expect.
    const model = process.env.OPENAI_MODEL;
    if (!model) {
      throw new Error('OPENAI_MODEL environment variable is required');
    }
    
    // Build base configuration - this validates the model name via detectModelApi
    this.baseResponseCreationConfig = buildBaseResponseConfig(model);
    
    // Configure OpenAI client with optional custom endpoint (e.g., Azure OpenAI)
    const clientConfig: any = {
      apiKey: apiKey,
    };
    
    if (process.env.AZURE_OPENAI_ENDPOINT) {
      clientConfig.baseURL = process.env.AZURE_OPENAI_ENDPOINT;
      // Azure OpenAI requires API version and different query parameters
      clientConfig.defaultQuery = { 'api-version': 'preview' };
      clientConfig.defaultHeaders = {
        'api-key': apiKey, // Azure uses 'api-key' header instead of 'Authorization'
      };
    }
    
    this.client = new OpenAI(clientConfig);
  }

  async doOneShotCompletion(systemPrompt: string | null, input: string): Promise<string> {
    try {
      const response = await this.client.responses.create({
        ...this.baseResponseCreationConfig,
        instructions: systemPrompt || undefined,
        input: input,
      });
      
      const content: string = response.output_text;
      if (!content) {
        throw new Error('No content received from OpenAI API');
      }
      
      return content;
    } catch (error) {
      throw new Error(`OpenAI API error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}
