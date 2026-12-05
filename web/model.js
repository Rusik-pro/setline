const workoutFields = `
  id title date status
  exercises {
    exercise { id name group }
    planned { sets reps weight }
    actual { sets reps weight }
  }
`;

export function localDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(part => String(part).padStart(2, '0')).join('-');
}

export function calendarWeek(today, offset) {
  const monday = new Date(today + 'T12:00:00');
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7 + offset * 7);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return localDate(date);
  });
}

async function graphql(query, variables) {
  let response;
  try {
    response = await fetch('/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables })
    });
  } catch {
    throw new Error('Нет связи с приложением. Проверьте подключение и повторите.');
  }
  const { data, errors } = await response.json();
  if (errors?.length || !response.ok) {
    throw new Error(errors?.[0]?.message ?? 'Не удалось выполнить запрос.');
  }
  return data;
}

export async function loadDiary() {
  return graphql(`{ exercises { id name group } workouts { ${workoutFields} } }`);
}

export async function savePlan(id, input) {
  if (id) {
    const data = await graphql(`mutation ($id: ID!, $input: WorkoutInput!) {
      updateWorkout(id: $id, input: $input) { ${workoutFields} }
    }`, { id, input });
    return data.updateWorkout;
  }
  const data = await graphql(`mutation ($input: WorkoutInput!) {
    createWorkout(input: $input) { ${workoutFields} }
  }`, { input });
  return data.createWorkout;
}

export async function saveResult(id, results) {
  const data = await graphql(`mutation ($id: ID!, $results: [ResultInput!]!) {
    completeWorkout(id: $id, results: $results) { ${workoutFields} }
  }`, { id, results });
  return data.completeWorkout;
}

export async function deletePlan(id) {
  await graphql('mutation ($id: ID!) { deleteWorkout(id: $id) }', { id });
}
