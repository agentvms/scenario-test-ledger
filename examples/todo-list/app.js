const STORAGE_KEY = "todo-list.items.v1";

const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const list = document.getElementById("todo-list");
const itemsLeft = document.getElementById("items-left");
const clearCompletedButton = document.getElementById("clear-completed");
const errorMessage = document.getElementById("form-error");

let todos = loadTodos();
render();

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = input.value.trim();

  if (!text) {
    errorMessage.textContent = "Please enter a todo item.";
    return;
  }

  errorMessage.textContent = "";

  todos.push({
    id: makeId(),
    text,
    completed: false,
    createdAt: Date.now(),
  });

  input.value = "";
  input.focus();
  persistTodos();
  render();
});

list.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) {
    return;
  }

  if (target.matches("[data-role='toggle']")) {
    const id = target.dataset.id;
    const todo = todos.find((item) => item.id === id);
    if (!todo) return;

    todo.completed = target.checked;
    persistTodos();
    render();
  }
});

list.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement)) {
    return;
  }

  if (target.matches("[data-role='delete']")) {
    const id = target.dataset.id;
    todos = todos.filter((item) => item.id !== id);
    persistTodos();
    render();
  }
});

clearCompletedButton.addEventListener("click", () => {
  todos = todos.filter((item) => !item.completed);
  persistTodos();
  render();
});

function render() {
  list.innerHTML = "";

  if (todos.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No todos yet.";
    empty.dataset.testid = "empty-state";
    list.appendChild(empty);
  } else {
    for (const todo of todos) {
      const li = document.createElement("li");
      li.className = `todo-item${todo.completed ? " completed" : ""}`;
      li.dataset.testid = "todo-item";
      li.dataset.id = todo.id;

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(todo.completed);
      checkbox.dataset.role = "toggle";
      checkbox.dataset.id = todo.id;
      checkbox.setAttribute("aria-label", `Mark ${todo.text} complete`);

      const text = document.createElement("span");
      text.className = "todo-text";
      text.textContent = todo.text;

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "delete-btn";
      deleteButton.textContent = "Delete";
      deleteButton.dataset.role = "delete";
      deleteButton.dataset.id = todo.id;
      deleteButton.setAttribute("aria-label", `Delete ${todo.text}`);

      li.append(checkbox, text, deleteButton);
      list.appendChild(li);
    }
  }

  const activeCount = todos.filter((item) => !item.completed).length;
  itemsLeft.textContent = `${activeCount} item${activeCount === 1 ? "" : "s"} left`;
}

function persistTodos() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
}

function loadTodos() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(
      (item) => item && typeof item.id === "string" && typeof item.text === "string",
    );
  } catch {
    return [];
  }
}

function makeId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
