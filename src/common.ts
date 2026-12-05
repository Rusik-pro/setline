import express, { type ErrorRequestHandler } from 'express';
import { MongoClient } from 'mongodb';

export class AppError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function app() {
  const server = express();
  server.disable('x-powered-by');
  server.use(express.json({ limit: '32kb' }));
  server.get('/health', (_req, res) => res.json({ ok: true }));
  return server;
}

export const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof AppError) {
    res.status(error.status).json({ message: error.message });
  } else if (error.status === 400 || error.status === 413) {
    res.status(error.status).json({ message: 'Некорректный запрос или слишком много данных.' });
  } else {
    console.error(error);
    res.status(500).json({ message: 'Не удалось обработать запрос.' });
  }
};

export async function connect() {
  const client = new MongoClient(process.env.MONGO_URL!, { serverSelectionTimeoutMS: 8000 });
  await client.connect();
  return client.db();
}

export async function request<T>(base: string, route: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(new URL(route, base), {
      method,
      signal: AbortSignal.timeout(6000),
      ...(body === undefined ? {} : {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
    });
  } catch {
    throw new AppError(503, 'Сервис временно недоступен. Попробуйте ещё раз.');
  }
  const payload = await response.json();
  if (!response.ok) throw new AppError(response.status, payload.message);
  return payload as T;
}

export interface Exercise {
  id: string;
  name: string;
  group: string;
}

export const port = Number(process.env.PORT ?? 3000);
