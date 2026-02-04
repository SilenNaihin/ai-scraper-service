export interface SimpleApiResponse {
  message: string;
  statusCode?: number;
}

export type ApiError = SimpleApiResponse;