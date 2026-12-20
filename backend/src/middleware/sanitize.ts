import { NextFunction, Request, Response } from 'express';

function sanitizeString(value: string): string {
  return value.replace(/\0/g, '').trim();
}

export function sanitizeObjectInPlace(target: unknown): unknown {
  if (typeof target === 'string') {
    return sanitizeString(target);
  }
  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i++) {
      target[i] = sanitizeObjectInPlace(target[i]);
    }
    return target;
  }
  if (target !== null && typeof target === 'object') {
    const record = target as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      // Strip MongoDB operator injection keys ($gt, $where, etc.) and dotted keys
      if (key.startsWith('$') || key.includes('.')) {
        delete record[key];
        continue;
      }
      record[key] = sanitizeObjectInPlace(record[key]);
    }
  }
  return target;
}

export function sanitizeRequest(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    sanitizeObjectInPlace(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeObjectInPlace(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeObjectInPlace(req.params);
  }
  next();
}
