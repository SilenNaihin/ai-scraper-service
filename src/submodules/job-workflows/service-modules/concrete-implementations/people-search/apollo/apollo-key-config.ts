export interface ApolloApiKeyConfig {
  key: string;
  /**
   * Name, last renewed, etc.. This is just for our reference - we ensure to include it in
   * notifications so we know which key to swap out.
   */
  details: string;
}

export function loadApolloApiKeys(): ApolloApiKeyConfig[] {
  const keys: ApolloApiKeyConfig[] = [];
  while (true) {
    const baseKeyName: string = `APOLLO_API_KEY_${keys.length + 1}`;
    const key = process.env[baseKeyName];
    if (!key) {
      break;
    }

    const details = process.env[`${baseKeyName}_DETAILS`];
    if (!details) {
      throw new ReferenceError(
        `${baseKeyName}_DETAILS is required when ${baseKeyName} is defined. This is to ensure key rotation notifications are informative.`
      );
    }

    keys.push({ key, details });
  }
  return keys;
}
