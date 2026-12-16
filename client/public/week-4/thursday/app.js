import { loadTasks, saveTasks } from './storage.js';

const form = document.querySelector('#task-form');
const taskInput = document.querySelector('#task-input');
const taskList = document.querySelector('#task-list');
const taskCount = document.querySelector('#task-count');
const emptyState = document.querySelector('#empty-state');
const storageStatus = document.querySelector('#storage-status');

let tasks = [];
let nextId = 1;

function getErrorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function renderTasks() {
  taskList.replaceChildren();
  emptyState.hidden = tasks.length > 0;

  tasks.forEach((task) => {
    const row = document.createElement('li');
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    const text = document.createElement('span');
    const removeButton = document.createElement('button');

    row.className = 'task-row';
    label.className = 'task-label';
    checkbox.type = 'checkbox';
    checkbox.checked = task.completed;
    checkbox.dataset.taskId = task.id;
    checkbox.addEventListener('change', () => {
      const updatedTasks = tasks.map((currentTask) =>
        currentTask.id === task.id
          ? { ...currentTask, completed: checkbox.checked }
          : currentTask
      );
      saveAndRender(updatedTasks, 'Task status saved.', () => {
        const updatedCheckbox = Array.from(
          taskList.querySelectorAll('input[type="checkbox"]')
        ).find((input) => input.dataset.taskId === task.id);
        updatedCheckbox?.focus();
      });
    });

    text.textContent = task.text;
    text.classList.toggle('completed', task.completed);
    label.append(checkbox, text);

    removeButton.type = 'button';
    removeButton.className = 'remove-button';
    removeButton.textContent = 'Remove';
    removeButton.setAttribute('aria-label', `Remove ${task.text}`);
    removeButton.addEventListener('click', () => {
      const updatedTasks = tasks.filter((currentTask) => currentTask.id !== task.id);
      saveAndRender(updatedTasks, 'Task removed from this browser.', () => taskInput.focus());
    });

    row.append(label, removeButton);
    taskList.append(row);
  });

  taskCount.textContent = `${tasks.length} saved task${tasks.length === 1 ? '' : 's'}`;
}

function saveAndRender(updatedTasks, successMessage, restoreFocus) {
  let saved = false;

  try {
    saveTasks(updatedTasks);
    tasks = updatedTasks;
    renderTasks();
    storageStatus.textContent = successMessage;
    saved = true;
  } catch (error) {
    renderTasks();
    storageStatus.textContent = `Could not save tasks: ${getErrorMessage(error)}`;
  }

  if (restoreFocus) restoreFocus();
  return saved;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = taskInput.value.trim();

  if (!text) {
    taskInput.setCustomValidity('Enter a task that is not only spaces.');
    taskInput.reportValidity();
    return;
  }

  taskInput.setCustomValidity('');
  const task = {
    id: `${Date.now()}-${nextId}`,
    text,
    completed: false,
  };
  nextId += 1;

  if (saveAndRender([...tasks, task], 'Task saved in this browser.')) {
    form.reset();
    taskInput.focus();
  }
});

taskInput.addEventListener('input', () => {
  taskInput.setCustomValidity('');
});

try {
  tasks = loadTasks();
  storageStatus.textContent = tasks.length
    ? `Restored ${tasks.length} saved task${tasks.length === 1 ? '' : 's'}.`
    : 'No saved tasks yet. Add one to begin.';
} catch (error) {
  storageStatus.textContent = `Could not read saved tasks: ${getErrorMessage(error)}`;
}

renderTasks();
