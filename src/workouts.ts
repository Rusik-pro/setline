import { ObjectId } from 'mongodb';
import { AppError, app, connect, handleError, port, request, type Exercise } from './common.js';

type Status = 'PLANNED' | 'COMPLETED';
type Metrics = { sets: number; reps: number; weight: number };
type Item = { exercise: Exercise; planned: Metrics; actual: Metrics | null };
type Workout = {
  title: string;
  date: string;
  status: Status;
  exercises: Item[];
  revision: number;
};

const catalogUrl = process.env.CATALOG_URL ?? 'http://localhost:3001';
const db = await connect();
const workouts = db.collection<Workout>('workouts');
await workouts.createIndex({ date: 1 });

function workoutId(id: string) {
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new AppError(404, 'Тренировка не найдена.');
  return new ObjectId(id);
}

function publicWorkout({ _id, revision: _revision, ...workout }: Workout & { _id: ObjectId }) {
  return { id: _id.toHexString(), ...workout };
}

function metrics(value: Partial<Metrics> | undefined): Metrics {
  const { sets, reps, weight } = value ?? {};
  if (typeof sets !== 'number' || !Number.isInteger(sets) || sets < 1 || sets > 30 ||
      typeof reps !== 'number' || !Number.isInteger(reps) || reps < 1 || reps > 300 ||
      typeof weight !== 'number' || !Number.isFinite(weight) || weight < 0 || weight > 1000) {
    throw new AppError(400, 'Укажите 1–30 подходов, 1–300 повторений и вес от 0 до 1000 кг.');
  }
  return { sets, reps, weight };
}

async function plan(input: {
  title?: string;
  date?: string;
  exercises?: { exerciseId: string; planned: Metrics }[];
} | undefined) {
  const title = typeof input?.title === 'string' ? input.title.trim() : '';
  const date = input?.date;
  const items = input?.exercises;
  if (!title || title.length > 100) throw new AppError(400, 'Введите название до 100 символов.');
  if (typeof date !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
    throw new AppError(400, 'Укажите корректную дату тренировки.');
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > 15) {
    throw new AppError(400, 'Добавьте от 1 до 15 упражнений.');
  }
  const catalog = await request<Exercise[]>(catalogUrl, '/exercises');
  const byId = new Map(catalog.map(exercise => [exercise.id, exercise]));
  const used = new Set<string>();
  const exercises = items.map(item => {
    const exercise = byId.get(item?.exerciseId);
    if (!exercise) throw new AppError(400, 'Выберите упражнение из каталога.');
    if (used.has(exercise.id)) throw new AppError(400, 'Упражнения в тренировке не должны повторяться.');
    used.add(exercise.id);
    return { exercise, planned: metrics(item.planned), actual: null };
  });
  return { title, date, exercises };
}

async function requirePlanned(id: ObjectId) {
  const workout = await workouts.findOne({ _id: id });
  if (!workout) throw new AppError(404, 'Тренировка не найдена.');
  if (workout.status !== 'PLANNED') throw new AppError(409, 'Тренировка уже завершена.');
  return workout;
}

const server = app();
server.get('/workouts', async (req, res) => {
  const status = req.query.status;
  if (status !== undefined && status !== 'PLANNED' && status !== 'COMPLETED') {
    throw new AppError(400, 'Некорректный статус тренировки.');
  }
  const documents = await workouts.find(status ? { status } : {}).sort({ date: 1, _id: 1 }).toArray();
  res.json(documents.map(publicWorkout));
});

server.post('/workouts', async (req, res) => {
  const workout: Workout = { ...(await plan(req.body)), status: 'PLANNED', revision: 0 };
  const { insertedId } = await workouts.insertOne(workout);
  res.status(201).json(publicWorkout({ ...workout, _id: insertedId }));
});

server.put('/workouts/:id', async (req, res) => {
  const id = workoutId(req.params.id);
  const existing = await requirePlanned(id);
  const changes = await plan(req.body);
  const updated = await workouts.findOneAndUpdate(
    { _id: id, revision: existing.revision },
    { $set: changes, $inc: { revision: 1 } },
    { returnDocument: 'after' }
  );
  if (!updated) throw new AppError(409, 'Тренировка изменилась. Откройте её заново.');
  res.json(publicWorkout(updated));
});

server.post('/workouts/:id/complete', async (req, res) => {
  const id = workoutId(req.params.id);
  const existing = await requirePlanned(id);
  const results: { exerciseId: string; actual: Metrics }[] = req.body?.results;
  if (!Array.isArray(results) || results.length !== existing.exercises.length) {
    throw new AppError(400, 'Заполните результат каждого упражнения.');
  }
  const byId = new Map(results.map(result => [result?.exerciseId, result?.actual]));
  const exercises = existing.exercises.map(item => ({ ...item, actual: metrics(byId.get(item.exercise.id)) }));
  const updated = await workouts.findOneAndUpdate(
    { _id: id, revision: existing.revision },
    { $set: { status: 'COMPLETED', exercises }, $inc: { revision: 1 } },
    { returnDocument: 'after' }
  );
  if (!updated) throw new AppError(409, 'Тренировка изменилась. Откройте её заново.');
  res.json(publicWorkout(updated));
});

server.delete('/workouts/:id', async (req, res) => {
  const id = workoutId(req.params.id);
  const existing = await requirePlanned(id);
  const result = await workouts.deleteOne({ _id: id, revision: existing.revision });
  if (!result.deletedCount) throw new AppError(409, 'Тренировка изменилась. Откройте её заново.');
  res.json(true);
});

server.use(handleError);
server.listen(port, () => console.log('Сервис тренировок готов'));
