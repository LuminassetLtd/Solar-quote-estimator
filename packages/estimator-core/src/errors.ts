export class EstimatorError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "EstimatorError";
    this.code = code;
  }
}
