import fs from "fs/promises";
import path from "path";
import { Result } from "../../../common/Result";

export interface ValidationError {
  message: string;
}

export interface Stateful<T> {
  getState(): T;
  setState(state: T): void;
  validateIncoming(data: unknown): Result<T, ValidationError>;
}

interface StatefulItemConfig {
  entity: Stateful<any>;
  filenameBase: string;
}

interface PersistenceConfig {
  dataDir: string;
  statefulItems: Record<string, StatefulItemConfig>;
}

export class StatePersistenceService {
  constructor(
    private readonly config: PersistenceConfig
  ) {}

  private get dataDir(): string {
    return this.config.dataDir;
  }

  async initialize(): Promise<void> {
    await fs.mkdir(this.dataDir, { recursive: true });
    await this.loadState();
  }

  async saveState(): Promise<void> {
    const promises = Object.entries(this.config.statefulItems).map(
      async ([itemName, { entity, filenameBase }]) => {
        const tempFile: string = path.join(
          this.dataDir,
          `${filenameBase}.json.tmp`
        );
        const file: string = path.join(this.dataDir, `${filenameBase}.json`);

        try {
          await fs.writeFile(
            tempFile,
            JSON.stringify(entity.getState(), null, 2)
          );
          await fs.rename(tempFile, file);
          console.log(`${itemName} state saved successfully`);
        } catch (error: unknown) {
          console.error(`Error saving ${itemName} state:`, error);

          try {
            await fs.unlink(tempFile);
          } catch (error: unknown) {
            console.error(`Error cleaning up temp file ${tempFile}:`, error);
          }
        }
      }
    );

    await Promise.all(promises);
    console.log("Full application state saved successfully");
  }

  private async loadStateFileJson(
    filePath: string,
    fileName: string
  ): Promise<any | null> {
    try {
      const data = await fs.readFile(filePath, "utf-8");
      return JSON.parse(data);
    } catch (error: any) {
      // Handle file not found
      if (error?.code === "ENOENT") {
        console.log(`File ${fileName} not found. Starting from fresh state.`);
        return null;
      }

      // Handle permission denied
      if (error?.code === "EACCES") {
        console.error(
          `Error: Permission denied accessing file ${fileName}. Starting from fresh state.`
        );
        return null;
      }

      // Handle directory instead of file
      if (error?.code === "EISDIR") {
        console.error(
          `Error: Expected file but found directory at ${fileName}. Starting from fresh state.`
        );
        return null;
      }

      // Handle JSON parsing errors
      if (error instanceof SyntaxError) {
        console.error(
          `Error: File ${fileName} contains corrupted JSON data. Starting from fresh state.`
        );
        return null;
      }

      // Handle other known Node.js errors
      if (error instanceof Error) {
        console.error(
          `Error: Failed to load state file ${fileName} (${error.message}). Starting from fresh state.`
        );
        return null;
      }

      // Handle unknown errors
      console.error(
        `Error: Unexpected failure loading state file ${fileName}. Starting from fresh state.`
      );
      return null;
    }
  }

  async loadState(): Promise<void> {
    const promises = Object.entries(this.config.statefulItems).map(
      async ([itemName, { entity, filenameBase }]) => {
        const filePath = path.join(this.dataDir, `${filenameBase}.json`);
        const state = await this.loadStateFileJson(filePath, filenameBase);

        if (state !== null) {
          const { data, error } = entity.validateIncoming(state);
          if (error) {
            console.error(
              `Error loading ${itemName} state. Validation failed. Starting from scratch:`,
              error.message
            );
          } else {
            entity.setState(data);
          }
        }
      }
    );

    await Promise.all(promises);
    console.log("Application state loading completed");
  }
}
