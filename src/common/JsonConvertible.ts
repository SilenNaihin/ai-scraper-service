export type Json = boolean | number | string | null | Json[] | { [key: string]: Json };

/**
 * Interface that helps ensure objects can be safely converted to JSON using
 * JSON.stringify().
 */
export interface JsonConvertible {
  toJson(): Json;
}
