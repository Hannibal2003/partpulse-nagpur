export class StoreHttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "StoreHttpError";
    this.status = status;
  }
}
