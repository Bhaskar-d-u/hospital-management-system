const STORAGE_KEY = 'week4-saturday-todo-tasks';

function isTask(task) {
  return (
    task !== null &&
    typeof task === 'object' &&
    typeof task.id === 'string' &&
    typeof task.text === 'string' &&
    typeof task.completed === 'boolean'
  );
}

export function loadTasks() {
  const savedTasks = localStorage.getItem(STORAGE_KEY);
  if (savedTasks === null) return [];

  const tasks = JSON.parse(savedTasks);
  if (!Array.isArray(tasks) || !tasks.every(isTask)) {
    throw new TypeError('Saved task data is not in the expected format.');
  }

  return tasks;
}

export function saveTasks(tasks) {
  if (!Array.isArray(tasks) || !tasks.every(isTask)) {
    throw new TypeError('Only a valid task list can be saved.');
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}
