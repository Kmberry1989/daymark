(() => {
  const STORAGE_KEY = "daymark.tasks.v1";
  const CHECK_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.2 8.2 3.1 3.1 6.5-6.6" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" /></svg>';
  const DELETE_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 5.5h11m-9.5 0 .6 10h6.8l.6-10M8 5.5V4h4v1.5m-3 3v4m2-4v4" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" /></svg>';

  const form = document.querySelector("#add-form");
  const input = document.querySelector("#task-input");
  const list = document.querySelector("#task-list");
  const count = document.querySelector("#task-count");
  const emptyState = document.querySelector("#empty-state");
  const error = document.querySelector("#form-error");
  const filters = [...document.querySelectorAll(".filter-button")];

  let tasks = readTasks();
  let activeFilter = "all";

  function readTasks() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      if (!Array.isArray(saved)) return [];
      return saved.filter((task) => task && typeof task.id === "string" && typeof task.title === "string" && typeof task.completed === "boolean");
    } catch {
      return [];
    }
  }

  function saveTasks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
      error.hidden = true;
    } catch {
      error.textContent = "This browser could not save your changes. Check your storage settings.";
      error.hidden = false;
    }
  }

  function visibleTasks() {
    if (activeFilter === "active") return tasks.filter((task) => !task.completed);
    if (activeFilter === "completed") return tasks.filter((task) => task.completed);
    return tasks;
  }

  function render() {
    const shown = visibleTasks();
    list.replaceChildren();
    for (const task of shown) {
      const row = document.createElement("li");
      row.className = `task-row${task.completed ? " is-complete" : ""}`;

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "task-toggle";
      toggle.setAttribute("aria-label", `${task.completed ? "Mark active" : "Complete"}: ${task.title}`);
      toggle.setAttribute("aria-pressed", String(task.completed));
      if (task.completed) toggle.innerHTML = CHECK_ICON;
      toggle.addEventListener("click", () => {
        task.completed = !task.completed;
        saveTasks();
        render();
      });

      const title = document.createElement("span");
      title.className = "task-title";
      title.textContent = task.title;

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "delete-button";
      remove.setAttribute("aria-label", `Delete: ${task.title}`);
      remove.innerHTML = DELETE_ICON;
      remove.addEventListener("click", () => {
        tasks = tasks.filter((item) => item.id !== task.id);
        saveTasks();
        render();
      });

      row.append(toggle, title, remove);
      list.append(row);
    }

    const total = tasks.length;
    count.textContent = `${total} ${total === 1 ? "task" : "tasks"}`;
    emptyState.hidden = shown.length !== 0;
    if (shown.length === 0) {
      const heading = emptyState.querySelector(".empty-title");
      const detail = emptyState.querySelector("p:not(.empty-title)");
      if (total === 0) {
        heading.textContent = "Nothing here yet";
        detail.textContent = "Add a task to get started.";
      } else if (activeFilter === "active") {
        heading.textContent = "All caught up";
        detail.textContent = "There are no active tasks.";
      } else if (activeFilter === "completed") {
        heading.textContent = "Nothing completed yet";
        detail.textContent = "Completed tasks will show up here.";
      }
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const title = input.value.trim();
    if (!title) {
      input.focus();
      return;
    }

    tasks.unshift({ id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`, title, completed: false });
    saveTasks();
    input.value = "";
    activeFilter = "all";
    filters.forEach((button) => {
      const selected = button.dataset.filter === activeFilter;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    render();
    input.focus();
  });

  filters.forEach((button) => {
    button.addEventListener("click", () => {
      activeFilter = button.dataset.filter;
      filters.forEach((item) => {
        const selected = item === button;
        item.classList.toggle("is-selected", selected);
        item.setAttribute("aria-pressed", String(selected));
      });
      render();
    });
  });

  render();
})();
