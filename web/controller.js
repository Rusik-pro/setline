import { deletePlan, loadDiary, localDate, savePlan, saveResult } from './model.js';
import { dashboard, exerciseRow, planDialog, resultDialog } from './view.js';

const main = document.querySelector('#dashboard');
const dialog = document.querySelector('#editor');
const content = document.querySelector('#editor-content');
const notice = document.querySelector('#notice');
const tabs = document.querySelectorAll('[data-tab]');
const newWorkout = document.querySelector('.top-action');
let catalog = [];
let workouts = [];
let ready = false;
let tab = 'plan';
let weekOffset = 0;
let noticeTimer;
let pending = false;

function render() {
  tab = location.hash === '#history' ? 'history' : 'plan';
  for (const link of tabs) {
    if (link.dataset.tab === tab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (ready) main.innerHTML = dashboard({ workouts, tab, today: localDate(), weekOffset });
}

async function load() {
  newWorkout.disabled = true;
  main.setAttribute('aria-busy', 'true');
  try {
    const data = await loadDiary();
    catalog = data.exercises;
    workouts = data.workouts;
    ready = true;
    newWorkout.disabled = false;
    render();
  } catch {
    main.innerHTML = '<div class="empty"><h2>Дневник недоступен</h2><p>Проверьте, что приложение запущено, и повторите попытку.</p><button class="button outline" data-action="retry">Повторить</button></div>';
  } finally {
    main.setAttribute('aria-busy', 'false');
  }
}

function showDialog(html) {
  content.innerHTML = html;
  dialog.showModal();
  updateRowButtons();
}

function updateRowButtons() {
  const add = content.querySelector('[data-action="add-row"]');
  if (!add) return;
  const removes = content.querySelectorAll('[data-action="remove-row"]');
  for (const remove of removes) remove.disabled = removes.length === 1;
  add.disabled = removes.length >= Math.min(catalog.length, 15);
}

function showNotice(message) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.hidden = false;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 3500);
}

function readMetrics(row) {
  return {
    sets: row.querySelector('[name="sets"]').valueAsNumber,
    reps: row.querySelector('[name="reps"]').valueAsNumber,
    weight: row.querySelector('[name="weight"]').valueAsNumber
  };
}

async function perform(form, action) {
  const error = form.querySelector('.form-error');
  const controls = [...content.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled)')];
  error.hidden = true;
  pending = true;
  for (const control of controls) control.disabled = true;
  try {
    await action();
    dialog.close();
    render();
  } catch (problem) {
    error.textContent = problem.message;
    error.hidden = false;
    error.scrollIntoView({ block: 'nearest' });
  } finally {
    pending = false;
    for (const control of controls) control.disabled = false;
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button || pending) return;
  const { action, id } = button.dataset;
  const workout = workouts.find(item => item.id === id);
  if (action === 'create') showDialog(planDialog(catalog, undefined, button.dataset.date ?? localDate()));
  if (action === 'week') {
    weekOffset += Number(button.dataset.step);
    render();
    main.querySelector(`[data-action="week"][data-step="${button.dataset.step}"]`).focus();
  }
  if (action === 'edit' && workout) showDialog(planDialog(catalog, workout, localDate()));
  if (action === 'result' && workout) showDialog(resultDialog(workout));
  if (action === 'details' && workout) showDialog(resultDialog(workout, true));
  if (action === 'close') dialog.close();
  if (action === 'retry') void load();
  if (action === 'example') {
    const exercises = catalog.filter(item => ['squat', 'lat-pulldown', 'crunch'].includes(item.id))
      .map(exercise => ({ exercise, planned: { sets: 3, reps: 10, weight: 0 } }));
    showDialog(planDialog(catalog, { title: 'Тренировка на всё тело', exercises }, localDate()));
  }
  if (action === 'add-row') {
    const rows = content.querySelector('#exercises');
    rows.insertAdjacentHTML('beforeend', exerciseRow(catalog));
    rows.lastElementChild.querySelector('select').focus();
    updateRowButtons();
  }
  if (action === 'remove-row') {
    button.closest('.exercise-row').remove();
    content.querySelector('[data-action="add-row"]').focus();
    updateRowButtons();
  }
  if (action === 'delete' && window.confirm('Удалить запланированную тренировку?')) {
    const form = button.closest('form');
    void perform(form, async () => {
      await deletePlan(form.dataset.id);
      workouts = workouts.filter(item => item.id !== form.dataset.id);
      showNotice('Тренировка удалена');
    });
  }
});

document.addEventListener('submit', event => {
  const form = event.target;
  if (form.id !== 'workout-form') return;
  event.preventDefault();
  if (pending) return;
  const { id, mode } = form.dataset;
  const rows = [...form.querySelectorAll('.exercise-row')];
  const fields = new FormData(form);
  void perform(form, async () => {
    const saved = mode === 'plan'
      ? await savePlan(id, {
        title: fields.get('title'),
        date: fields.get('date'),
        exercises: rows.map(row => ({ exerciseId: row.querySelector('select').value, planned: readMetrics(row) }))
      })
      : await saveResult(id, rows.map(row => ({ exerciseId: row.dataset.exerciseId, actual: readMetrics(row) })));
    workouts = [...workouts.filter(item => item.id !== saved.id), saved];
    if (mode === 'result') {
      location.hash = 'history';
      showNotice('Результат сохранён');
    } else {
      location.hash = 'plan';
      showNotice('План сохранён');
    }
  });
});

dialog.addEventListener('cancel', event => { if (pending) event.preventDefault(); });
window.addEventListener('hashchange', render);
render();
void load();
