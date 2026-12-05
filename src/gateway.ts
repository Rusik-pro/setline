import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { buildSchema, graphql, GraphQLError } from 'graphql';
import { AppError, app, handleError, port, request } from './common.js';

const schema = buildSchema(await readFile(new URL('../schema.graphql', import.meta.url), 'utf8'));
const catalog = process.env.CATALOG_URL ?? 'http://localhost:3001';
const workouts = process.env.WORKOUTS_URL ?? 'http://localhost:3002';
const route = (id: string) => '/workouts/' + encodeURIComponent(id);

const rootValue = {
  exercises: () => request(catalog, '/exercises'),
  workouts: ({ status }: { status?: string }) =>
    request(workouts, status ? '/workouts?status=' + encodeURIComponent(status) : '/workouts'),
  createWorkout: ({ input }: { input: unknown }) => request(workouts, '/workouts', 'POST', input),
  updateWorkout: ({ id, input }: { id: string; input: unknown }) => request(workouts, route(id), 'PUT', input),
  completeWorkout: ({ id, results }: { id: string; results: unknown }) =>
    request(workouts, route(id) + '/complete', 'POST', { results }),
  deleteWorkout: ({ id }: { id: string }) => request(workouts, route(id), 'DELETE')
};

const server = app();
server.post('/graphql', async (req, res) => {
  const { query, variables, operationName } = req.body ?? {};
  if (typeof query !== 'string') {
    res.status(400).json({ errors: [{ message: 'Ожидается GraphQL-запрос.' }] });
    return;
  }
  const result = await graphql({ schema, source: query, rootValue, variableValues: variables, operationName });
  if (result.errors) {
    const errors = result.errors.map(error => {
      const cause = error.originalError;
      if (cause instanceof AppError) {
        return new GraphQLError(cause.message, { path: error.path, extensions: { status: cause.status } });
      }
      if (!error.path) return error;
      console.error(cause);
      return new GraphQLError('Не удалось выполнить операцию.', { path: error.path });
    });
    res.status(result.data === undefined ? 400 : 200).json({ ...result, errors });
    return;
  }
  res.json(result);
});
server.use(express.static(fileURLToPath(new URL('../web/', import.meta.url))));
server.use(handleError);
server.listen(port, () => console.log('Setline доступен на порту ' + port));
