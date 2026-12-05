import { calendarWeek } from './model.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const parseDate = date => new Date(date + 'T12:00:00');
const dateLabel = date => new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric', month: 'long', weekday: 'short'
}).format(parseDate(date));
const shortMonth = date => new Intl.DateTimeFormat('ru-RU', {
  month: 'short'
}).format(parseDate(date));
const shortWeekday = date => new Intl.DateTimeFormat('ru-RU', {
  weekday: 'short'
}).format(parseDate(date));
const weekRange = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const quantity = new Intl.PluralRules('ru-RU');
const exerciseCount = count => count + ' ' + {
  one: 'упражнение', few: 'упражнения', many: 'упражнений', other: 'упражнения'
}[quantity.select(count)];
const metricsLabel = ({ sets, reps, weight }) => sets + ' × ' + reps + ' · ' + number.format(weight) + ' кг';

function workoutCard(workout) {
  const done = workout.status === 'COMPLETED';
  return `<article class="workout-card">
    <div class="date-tile" aria-hidden="true"><strong>${Number(workout.date.slice(-2))}</strong><span>${shortMonth(workout.date)}</span></div>
    <div class="workout-info"><h3>${escape(workout.title)}</h3>
      <p>${dateLabel(workout.date)} <span aria-hidden="true">·</span> ${exerciseCount(workout.exercises.length)}</p>
    </div>
    <div class="row-actions">
      <button class="button quiet" data-action="${done ? 'details' : 'edit'}" data-id="${escape(workout.id)}">${done ? 'Открыть' : 'Изменить'}</button>
      ${done ? '' : `<button class="button outline" data-action="result" data-id="${escape(workout.id)}">Результат <span aria-hidden="true">↗</span></button>`}
    </div>
  </article>`;
}

function schedule(days, workouts, today) {
  return `<section class="schedule panel" aria-labelledby="schedule-title">
    <div class="schedule-header">
      <div>
        <h2 id="schedule-title">Календарь</h2>
        <p aria-live="polite">${weekRange.formatRange(parseDate(days[0]), parseDate(days.at(-1)))}</p>
      </div>
      <div class="week-controls">
        <button class="icon-button" data-action="week" data-step="-1" aria-label="Предыдущая неделя">‹</button>
        <button class="icon-button" data-action="week" data-step="1" aria-label="Следующая неделя">›</button>
      </div>
    </div>
    <div class="calendar-days">${days.map(date => {
      const entries = workouts.filter(workout => workout.date === date);
      const description = entries.length ? ', тренировок: ' + entries.length : '';
      return `<button class="calendar-day${date === today ? ' current' : ''}" data-action="create" data-date="${date}"
          aria-label="Запланировать на ${dateLabel(date)}${description}" ${date === today ? 'aria-current="date"' : ''}>
        <span>${shortWeekday(date)}</span>
        <strong>${Number(date.slice(-2))}</strong>
        <i class="${entries.some(item => item.status === 'PLANNED') ? 'scheduled' : entries.length ? 'finished' : ''}" aria-hidden="true"></i>
      </button>`;
    }).join('')}</div>
    <p class="schedule-hint">Нажмите на дату, чтобы добавить тренировку.</p>
  </section>`;
}

function nextWorkout(workout) {
  return `<section class="next-workout" aria-labelledby="next-title">
    <h2 class="panel-label" id="next-title"><i aria-hidden="true"></i> Ближайшая тренировка</h2>
    ${workout ? `
      <p class="next-name">${escape(workout.title)}</p>
      <p class="next-meta">${dateLabel(workout.date)} · ${exerciseCount(workout.exercises.length)}</p>
      <button class="button next-action" data-action="result" data-id="${escape(workout.id)}">Записать результат <span aria-hidden="true">↗</span></button>
    ` : `
      <p class="next-name">Пока не запланирована</p>
      <button class="button next-action" data-action="create">Добавить в план <span aria-hidden="true">↗</span></button>
    `}
  </section>`;
}

export function dashboard({ workouts, tab, today, weekOffset }) {
  const planned = workouts.filter(item => item.status === 'PLANNED').sort((a, b) => a.date.localeCompare(b.date));
  const completed = workouts.filter(item => item.status === 'COMPLETED').sort((a, b) => b.date.localeCompare(a.date));
  const next = planned.find(item => item.date >= today);
  const history = tab === 'history';
  const visible = history ? completed : planned;
  return `<header class="page-heading">
    <h1>${history ? 'История тренировок' : 'План тренировок'}</h1>
    <time datetime="${today}">${dateLabel(today)}</time>
  </header>
  <div class="dashboard-grid${history ? ' history-grid' : ''}">
    ${history ? '' : schedule(calendarWeek(today, weekOffset), workouts, today)}
    ${history ? '' : nextWorkout(next)}
    <section class="panel workout-list" aria-labelledby="list-title">
      <div class="section-title"><h2 id="list-title">${history ? 'Завершённые' : 'Запланированные'}</h2><span>${visible.length}</span></div>
      ${visible.length ? visible.map(workoutCard).join('') : `<div class="empty list-empty">
        <div>
          <h3>${history ? 'История пока пуста' : 'В плане пока пусто'}</h3>
          <p>${history ? 'Здесь появятся тренировки с сохранённым результатом.' : 'Начните со своего плана или загрузите готовый пример.'}</p>
        </div>
        ${history ? '<a class="button outline" href="#plan">Вернуться к плану</a>' : '<button class="button outline" data-action="example">Заполнить пример</button>'}
      </div>`}
    </section>
    <aside class="panel summary" aria-labelledby="summary-title">
      <h2 id="summary-title">Сводка</h2>
      <div class="summary-stats">
        <div class="summary-stat"><strong>${planned.length}</strong><span>Запланировано</span></div>
        <div class="summary-stat"><strong>${completed.length}</strong><span>Завершено</span></div>
      </div>
    </aside>
  </div>`;
}

function metricsFields(values) {
  const fields = [
    ['sets', 'Подходы', 1, 30, 1],
    ['reps', 'Повторения', 1, 300, 1],
    ['weight', 'Вес, кг', 0, 1000, 0.01]
  ];
  return `<div class="metrics-fields">${fields.map(([name, label, min, max, step]) =>
    `<label>${label}<input required type="number" name="${name}" min="${min}" max="${max}" step="${step}" value="${escape(values[name])}"></label>`
  ).join('')}</div>`;
}

export function exerciseRow(catalog, item = {}) {
  const options = Object.groupBy(catalog, exercise => exercise.group);
  return `<div class="exercise-row">
    <div class="exercise-select">
      <label>Упражнение<select name="exerciseId" required>
        <option value="">Выберите из каталога</option>
        ${Object.entries(options).map(([group, entries]) => `<optgroup label="${escape(group)}">${entries.map(exercise =>
          `<option value="${escape(exercise.id)}" ${item.exercise?.id === exercise.id ? 'selected' : ''}>${escape(exercise.name)}</option>`
        ).join('')}</optgroup>`).join('')}
      </select></label>
      <button type="button" class="icon-button" data-action="remove-row" aria-label="Убрать упражнение">×</button>
    </div>
    ${metricsFields(item.planned ?? { sets: 3, reps: 10, weight: 0 })}
  </div>`;
}

function dialogHeader(kicker, title) {
  return `<div class="dialog-header"><div><p class="eyebrow">${escape(kicker)}</p><h2 id="dialog-title">${escape(title)}</h2></div>
    <button class="icon-button" type="button" data-action="close" aria-label="Закрыть">×</button></div>`;
}

export function planDialog(catalog, workout, today) {
  const id = workout?.id;
  const items = workout?.exercises ?? [{}];
  return dialogHeader('План тренировки', id ? 'Изменить тренировку' : 'Новая тренировка') + `
    <form id="workout-form" data-mode="plan" data-id="${escape(id)}">
      <div class="dialog-body">
        <div class="form-grid">
          <label>Название<input name="title" maxlength="100" required placeholder="Например, Ноги и кор" value="${escape(workout?.title)}"></label>
          <label>Дата<input name="date" type="date" required value="${escape(workout?.date ?? today)}"></label>
        </div>
        <div class="form-section-title"><h3>Упражнения</h3></div>
        <div id="exercises">${items.map(item => exerciseRow(catalog, item)).join('')}</div>
        <button type="button" class="button outline" data-action="add-row"><span aria-hidden="true">+</span> Добавить упражнение</button>
        <p class="form-error" role="alert" hidden></p>
      </div>
      <div class="dialog-footer">
        ${id ? '<button type="button" class="button danger" data-action="delete">Удалить</button>' : ''}
        <button class="button quiet" type="button" data-action="close">Отмена</button>
        <button class="button primary" type="submit">Сохранить план</button>
      </div>
    </form>`;
}

export function resultDialog(workout, details = false) {
  const content = `<div class="dialog-body">
    <p class="result-date">${dateLabel(workout.date)} · ${exerciseCount(workout.exercises.length)}</p>
    <div id="exercises">${workout.exercises.map(item =>
      `<div class="exercise-row" data-exercise-id="${escape(item.exercise.id)}">
        <div class="result-title"><h3>${escape(item.exercise.name)}</h3><span>${escape(item.exercise.group)}</span></div>
        <div class="comparison">
          <div class="comparison-item"><span>План</span><strong>${metricsLabel(item.planned)}</strong></div>
          <div class="comparison-item actual"><span>Факт</span>${details
            ? `<strong>${metricsLabel(item.actual)}</strong>` : metricsFields(item.planned)}</div>
        </div>
      </div>`).join('')}</div>
    <p class="form-error" role="alert" hidden></p>
  </div>`;
  if (details) {
    return dialogHeader('Завершённая тренировка', workout.title) + content +
      '<div class="dialog-footer"><button class="button outline" type="button" data-action="close">Закрыть</button></div>';
  }
  return dialogHeader('Записать результат', workout.title) + `
    <form id="workout-form" data-mode="result" data-id="${escape(workout.id)}">${content}
      <div class="dialog-footer">
        <button class="button quiet" type="button" data-action="close">Отмена</button>
        <button class="button primary" type="submit">Сохранить результат</button>
      </div>
    </form>`;
}
