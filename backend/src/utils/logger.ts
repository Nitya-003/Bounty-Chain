const format = (level: string, message: string, meta?: Record<string, unknown>): string => {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(meta ? { meta } : {}),
  };
  return JSON.stringify(payload);
};

export const logger = {
  info: (message: string, meta?: Record<string, unknown>) => {
    console.log(format('info', message, meta));
  },
  warn: (message: string, meta?: Record<string, unknown>) => {
    console.warn(format('warn', message, meta));
  },
  error: (message: string, meta?: Record<string, unknown>) => {
    console.error(format('error', message, meta));
  },
};
