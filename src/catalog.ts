import { app, connect, handleError, port } from './common.js';

const exercises = [
  ['bench-press', 'Жим штанги лёжа', 'Грудь'],
  ['push-up', 'Отжимания', 'Грудь'],
  ['dumbbell-press', 'Жим гантелей', 'Грудь'],
  ['pull-up', 'Подтягивания', 'Спина'],
  ['lat-pulldown', 'Тяга верхнего блока', 'Спина'],
  ['dumbbell-row', 'Тяга гантели в наклоне', 'Спина'],
  ['squat', 'Приседания со штангой', 'Ноги'],
  ['leg-press', 'Жим ногами', 'Ноги'],
  ['lunges', 'Выпады с гантелями', 'Ноги'],
  ['romanian-deadlift', 'Румынская тяга', 'Ноги'],
  ['overhead-press', 'Жим гантелей сидя', 'Плечи'],
  ['lateral-raise', 'Разведение гантелей в стороны', 'Плечи'],
  ['biceps-curl', 'Сгибание рук с гантелями', 'Руки'],
  ['triceps-pushdown', 'Разгибание рук на блоке', 'Руки'],
  ['crunch', 'Скручивания', 'Кор']
];

const db = await connect();
const collection = db.collection<{ _id: string; name: string; group: string }>('exercises');
await collection.bulkWrite(exercises.map(([_id, name, group]) => ({
  updateOne: { filter: { _id }, update: { $setOnInsert: { name, group } }, upsert: true }
})));

const server = app();
server.get('/exercises', async (_req, res) => {
  const documents = await collection.find().sort({ _id: 1 }).toArray();
  res.json(documents.map(({ _id, ...exercise }) => ({ id: _id, ...exercise })));
});
server.use(handleError);
server.listen(port, () => console.log('Каталог готов'));
