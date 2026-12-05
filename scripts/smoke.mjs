import assert from 'node:assert/strict';

const base = process.env.SMOKE_URL ?? 'http://127.0.0.1:3000';
const fields = 'id title date status exercises { exercise { id } planned { sets reps weight } actual { sets reps weight } }';

async function graphql(query, variables = {}) {
  const response = await fetch(base + '/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(10000)
  });
  return response.json();
}

async function successful(query, variables) {
  const result = await graphql(query, variables);
  assert.equal(result.errors, undefined, JSON.stringify(result.errors));
  assert.ok(result.data);
  return result.data;
}

if (process.argv[2] === '--verify') {
  const { workouts } = await successful(`{ workouts(status: COMPLETED) { ${fields} } }`);
  const persisted = workouts.find(workout => workout.id === process.argv[3]);
  assert.equal(persisted?.status, 'COMPLETED');
  assert.equal(persisted.exercises[0].actual.weight, 47.5);
  console.log('Данные тренировки сохранились после пересоздания контейнеров.');
} else {
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<title>Setline — дневник тренировок<\/title>/);
  const health = await fetch(base + '/health');
  assert.ok(health.ok);
  const { exercises } = await successful('{ exercises { id name } }');
  assert.equal(exercises.length, 15);
  const exerciseId = exercises[0].id;
  const input = {
    title: 'Проверка ' + Date.now(),
    date: '2026-12-09',
    exercises: [{ exerciseId, planned: { sets: 3, reps: 10, weight: 50 } }]
  };
  const create = `mutation ($input: WorkoutInput!) { createWorkout(input: $input) { ${fields} } }`;
  const invalidDate = await graphql(create, { input: { ...input, date: '2026-02-30' } });
  assert.equal(invalidDate.errors[0].extensions.status, 400);
  const duplicate = await graphql(create, { input: { ...input, exercises: [...input.exercises, ...input.exercises] } });
  assert.equal(duplicate.errors[0].extensions.status, 400);

  const { createWorkout: workout } = await successful(create, { input });
  assert.equal(workout.status, 'PLANNED');
  const { updateWorkout: edited } = await successful(`mutation ($id: ID!, $input: WorkoutInput!) {
    updateWorkout(id: $id, input: $input) { ${fields} }
  }`, { id: workout.id, input: { ...input, title: 'Обновлённый план', date: '2026-12-10' } });
  assert.equal(edited.title, 'Обновлённый план');
  assert.equal(edited.date, '2026-12-10');
  const complete = `mutation ($id: ID!, $results: [ResultInput!]!) {
    completeWorkout(id: $id, results: $results) { ${fields} }
  }`;
  const incomplete = await graphql(complete, { id: workout.id, results: [] });
  assert.equal(incomplete.errors[0].extensions.status, 400);
  const { completeWorkout: finished } = await successful(complete, {
    id: workout.id,
    results: [{ exerciseId, actual: { sets: 3, reps: 8, weight: 47.5 } }]
  });
  assert.equal(finished.status, 'COMPLETED');
  assert.equal(finished.exercises[0].planned.reps, 10);
  assert.equal(finished.exercises[0].actual.reps, 8);
  assert.equal(finished.exercises[0].actual.weight, 47.5);
  const remove = 'mutation ($id: ID!) { deleteWorkout(id: $id) }';
  const forbidden = await graphql(remove, { id: workout.id });
  assert.equal(forbidden.errors[0].extensions.status, 409);

  const { createWorkout: removable } = await successful(create, { input });
  const { deleteWorkout: removed } = await successful(remove, { id: removable.id });
  assert.equal(removed, true);
  const { workouts } = await successful(`{ workouts(status: COMPLETED) { ${fields} } }`);
  assert.ok(workouts.some(item => item.id === workout.id));
  assert.ok(!workouts.some(item => item.id === removable.id));
  console.log('Каталог, план, результат, история и валидация проверены.');
  console.log(workout.id);
}
