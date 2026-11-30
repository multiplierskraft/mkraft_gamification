/** An error with an HTTP status, turned into a JSON reply by `handler` (http.ts). */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}
