import winston from 'winston';
import { env } from '../config/env.js';

const { combine, timestamp, printf, colorize, errors, json } = winston.format;

// Readable, coloured lines while developing.
const devFormat = combine(
  errors({ stack: true }),
  colorize(),
  timestamp({ format: 'HH:mm:ss' }),
  printf(({ level, message, timestamp: time, stack }) => `${time} ${level}: ${stack || message}`),
);

// One JSON object per line in production, easy for log tools (Docker, cloud hosts) to parse.
const prodFormat = combine(errors({ stack: true }), timestamp(), json());

export const logger = winston.createLogger({
  level: env.LOG_LEVEL,
  format: env.isProduction ? prodFormat : devFormat,
  transports: [new winston.transports.Console()],
  silent: env.NODE_ENV === 'test',
});

// Lets morgan (HTTP request logging) write through winston.
export const httpLogStream = {
  write: (message) => logger.http(message.trim()),
};
