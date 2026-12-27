/** One table in a database in this browser, which holds far more than its simpler storage does. */
export class Table<T> {
  private opening: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly database: string,
    private readonly name: string,
    /** The field that tells its records apart. */
    private readonly keyPath: keyof T & string,
  ) {}

  readonly get = (key: string): Promise<T | undefined> => this.ask('readonly', (table) => table.get(key));
  readonly getAll = (): Promise<T[]> => this.ask('readonly', (table) => table.getAll());

  async put(record: T): Promise<void> {
    await this.ask('readwrite', (table) => table.put(record));
  }

  async delete(key: string): Promise<void> {
    await this.ask('readwrite', (table) => table.delete(key));
  }

  /** Makes one request, and waits until what it wrote is safely stored. */
  private async ask<R>(
    mode: IDBTransactionMode,
    request: (table: IDBObjectStore) => IDBRequest<R>,
  ): Promise<R> {
    const transaction = await this.startTransaction(mode);
    return new Promise((resolve, reject) => {
      const asked = request(transaction.objectStore(this.name));
      transaction.oncomplete = () => resolve(asked.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  private async startTransaction(mode: IDBTransactionMode): Promise<IDBTransaction> {
    try {
      return (await this.open()).transaction(this.name, mode);
    } catch {
      // It may have been closed without saying so. Opening it afresh is worth one more try.
      this.opening = null;
      return (await this.open()).transaction(this.name, mode);
    }
  }

  private open(): Promise<IDBDatabase> {
    this.opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.database, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(this.name, { keyPath: this.keyPath });
      request.onsuccess = () => {
        // Phones can close it while the app is in the background.
        request.result.onclose = () => {
          this.opening = null;
        };
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
    }).catch((error: unknown) => {
      this.opening = null;
      throw error;
    });
    return this.opening;
  }
}
