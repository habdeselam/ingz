export class RuntimeConfigError extends Error {
  public readonly code = 'RUNTIME_CONFIG_ERROR';

  constructor(message: string) {
    super(message);
    this.name = 'RuntimeConfigError';
  }
}

export class AdapterError extends Error {
  public readonly code = 'ADAPTER_ERROR';
  public readonly provider: string;

  constructor(provider: string, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AdapterError';
    this.provider = provider;
  }
}

export class RepositoryError extends Error {
  public readonly code = 'REPOSITORY_ERROR';
  public readonly operation: string;

  constructor(operation: string, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'RepositoryError';
    this.operation = operation;
  }
}
