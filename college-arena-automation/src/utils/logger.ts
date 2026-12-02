import * as fs from 'node:fs';
import * as path from 'node:path';

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

const SECRET_ENV_KEYS = [
  'GEMINI_API_KEY',
  'SEARCH_API_KEY',
  'YOUTUBE_CLIENT_ID',
  'YOUTUBE_CLIENT_SECRET',
  'YOUTUBE_REFRESH_TOKEN',
];

function redactSecrets(input: string): string {
  let output = input;
  for (const key of SECRET_ENV_KEYS) {
    const val = process.env[key];
    if (val && val.length >= 6) {
      output = output.split(val).join(`[REDACTED_${key}]`);
    }
  }
  return output;
}

class Logger {
  private logFilePath: string | null = null;

  public initLogFile(logsDir: string, runId?: string): void {
    fs.mkdirSync(logsDir, { recursive: true });
    const datePart = new Date().toISOString().slice(0, 10);
    const suffix = runId ? `-${runId}` : '';
    this.logFilePath = path.join(logsDir, `pipeline-${datePart}${suffix}.log`);
  }

  private write(level: LogLevel, stage: string, message: string, meta?: unknown): void {
    const timestamp = new Date().toISOString();
    const safeMessage = redactSecrets(message);
    let line = `[${timestamp}] [${level}] [${stage}] ${safeMessage}`;

    if (meta !== undefined) {
      let serialized: string;
      if (meta instanceof Error) {
        serialized = `${meta.name}: ${meta.message}`;
      } else {
        try {
          serialized = JSON.stringify(meta);
        } catch {
          serialized = String(meta);
        }
      }
      line += ` | ${redactSecrets(serialized)}`;
    }

    if (level === 'ERROR') {
      console.error(line);
    } else if (level === 'WARN') {
      console.warn(line);
    } else {
      console.log(line);
    }

    if (this.logFilePath) {
      try {
        fs.appendFileSync(this.logFilePath, line + '\n', 'utf8');
      } catch {
        // Ignore file log write failures to avoid crashing the pipeline
      }
    }
  }

  public debug(stage: string, message: string, meta?: unknown): void {
    this.write('DEBUG', stage, message, meta);
  }

  public info(stage: string, message: string, meta?: unknown): void {
    this.write('INFO', stage, message, meta);
  }

  public warn(stage: string, message: string, meta?: unknown): void {
    this.write('WARN', stage, message, meta);
  }

  public error(stage: string, message: string, meta?: unknown): void {
    this.write('ERROR', stage, message, meta);
  }
}

export const logger = new Logger();
