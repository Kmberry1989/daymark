(() => {
  const STORAGE_KEY = "daymark.data.v2";
  const LEGACY_STORAGE_KEY = "daymark.tasks.v1";
  const CHECK_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.2 8.2 3.1 3.1 6.5-6.6" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" /></svg>';
  const DELETE_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 5.5h11m-9.5 0 .6 10h6.8l.6-10M8 5.5V4h4v1.5m-3 3v4m2-4v4" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" /></svg>';
  const ACHIEVEMENTS = [
    { threshold: 1, title: "First step", description: "Complete your first task." },
    { threshold: 10, title: "Ten small wins", description: "Complete 10 tasks." },
    { threshold: 25, title: "Making it a habit", description: "Complete 25 tasks." },
  ];

  const form = document.querySelector("#add-form");
  const input = document.querySelector("#task-input");
  const dueInput = document.querySelector("#task-due");
  const priorityInput = document.querySelector("#task-priority");
  const list = document.querySelector("#task-list");
  const count = document.querySelector("#task-count");
  const emptyState = document.querySelector("#empty-state");
  const error = document.querySelector("#form-error");
  const filters = [...document.querySelectorAll(".filter-button")];
  const progressBar = document.querySelector("#progress-bar");
  const progressFill = document.querySelector("#progress-fill");
  const progressCopy = document.querySelector("#progress-copy");
  const achievementList = document.querySelector("#achievement-list");
  const achievementCount = document.querySelector("#achievement-count");
  const undoToast = document.querySelector("#undo-toast");
  const undoMessage = document.querySelector("#undo-message");
  const undoButton = document.querySelector("#undo-button");

  let { tasks, completedTotal } = readData();
  let activeFilter = "all";
  let editingTaskId = null;
  let pendingDelete = null;
  let undoTimer = null;

  function normalizeTasks(value) {
    if (!Array.isArray(value)) return [];
    return value
      .filter((task) => task && typeof task.id === "string" && typeof task.title === "string" && typeof task.completed === "boolean")
      .map((task) => ({
        ...task,
        dueDate: isValidDate(task.dueDate) ? task.dueDate : "",
        priority: ["low", "normal", "high"].includes(task.priority) ? task.priority : "normal",
        everCompleted: task.everCompleted === true || task.completed,
      }));
  }

  function isValidDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }

  function readData() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && Array.isArray(saved.tasks)) {
        const normalizedTasks = normalizeTasks(saved.tasks);
        const minimumTotal = normalizedTasks.filter((task) => task.everCompleted).length;
        const savedTotal = Number.isFinite(saved.completedTotal) ? Math.max(0, Math.floor(saved.completedTotal)) : 0;
        return { tasks: normalizedTasks, completedTotal: Math.max(savedTotal, minimumTotal) };
      }

      const legacyTasks = normalizeTasks(JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) || "[]"));
      return { tasks: legacyTasks, completedTotal: legacyTasks.filter((task) => task.everCompleted).length };
    } catch {
      return { tasks: [], completedTotal: 0 };
    }
  }

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ tasks, completedTotal }));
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

  function formatDueDate(value) {
    if (!value) return "";
    const [year, month, day] = value.split("-").map(Number);
    return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(year, month - 1, day));
  }

  function getLocalDate() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function createTaskMeta(task) {
    const meta = document.createElement("div");
    meta.className = "task-meta";

    const due = task.dueDate ? formatDueDate(task.dueDate) : "";
    if (due) {
      const dueTag = document.createElement("span");
      const overdue = !task.completed && task.dueDate < getLocalDate();
      const today = !task.completed && task.dueDate === getLocalDate();
      dueTag.className = `due-tag${overdue ? " is-overdue" : today ? " is-today" : ""}`;
      dueTag.textContent = overdue ? `Overdue · ${due}` : today ? "Due today" : `Due ${due}`;
      meta.append(dueTag);
    }

    const priority = document.createElement("span");
    priority.className = `priority-tag priority-${task.priority}`;
    priority.textContent = `${task.priority[0].toUpperCase()}${task.priority.slice(1)} priority`;
    meta.append(priority);
    return meta;
  }

  function setFilter(filter) {
    activeFilter = filter;
    filters.forEach((button) => {
      const selected = button.dataset.filter === activeFilter;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  function focusEditButton(taskId) {
    const button = [...list.querySelectorAll(".edit-button")].find((item) => item.dataset.taskId === taskId);
    button?.focus();
  }

  function focusToggle(taskId) {
    const button = [...list.querySelectorAll(".task-toggle")].find((item) => item.dataset.taskId === taskId);
    (button || filters.find((item) => item.dataset.filter === activeFilter))?.focus();
  }

  function renderAchievements() {
    const unlockedCount = ACHIEVEMENTS.filter((achievement) => completedTotal >= achievement.threshold).length;
    achievementCount.textContent = `${unlockedCount} of ${ACHIEVEMENTS.length} unlocked`;
    achievementList.replaceChildren();

    ACHIEVEMENTS.forEach((achievement) => {
      const unlocked = completedTotal >= achievement.threshold;
      const item = document.createElement("li");
      item.className = `achievement-item${unlocked ? " is-unlocked" : ""}`;

      const mark = document.createElement("span");
      mark.className = "achievement-mark";
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = unlocked ? "✓" : "·";

      const copy = document.createElement("span");
      copy.className = "achievement-copy";
      const title = document.createElement("span");
      title.className = "achievement-title";
      title.textContent = achievement.title;
      const description = document.createElement("span");
      description.className = "achievement-description";
      description.textContent = achievement.description;
      copy.append(title, description);

      const status = document.createElement("span");
      status.className = "achievement-status";
      status.textContent = unlocked ? "Unlocked" : `${achievement.threshold} completions`;

      item.append(mark, copy, status);
      achievementList.append(item);
    });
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
      toggle.dataset.taskId = task.id;
      toggle.setAttribute("aria-label", `${task.completed ? "Mark active" : "Complete"}: ${task.title}`);
      toggle.setAttribute("aria-pressed", String(task.completed));
      if (task.completed) toggle.innerHTML = CHECK_ICON;
      toggle.addEventListener("click", () => {
        task.completed = !task.completed;
        if (task.completed && !task.everCompleted) {
          task.everCompleted = true;
          completedTotal += 1;
        }
        saveData();
        render();
        focusToggle(task.id);
      });

      row.append(toggle);

      if (editingTaskId === task.id) {
        const editForm = document.createElement("form");
        editForm.className = "edit-form";

        const editInput = document.createElement("input");
        editInput.className = "edit-input";
        editInput.type = "text";
        editInput.value = task.title;
        editInput.maxLength = 180;
        editInput.required = true;
        editInput.setAttribute("aria-label", `Edit task: ${task.title}`);

        const editControls = document.createElement("div");
        editControls.className = "edit-controls";

        const dueLabel = document.createElement("label");
        dueLabel.className = "edit-field";
        dueLabel.append(document.createTextNode("Due"));
        const editDue = document.createElement("input");
        editDue.className = "edit-due-input";
        editDue.type = "date";
        editDue.value = task.dueDate;
        editDue.setAttribute("aria-label", `Due date for ${task.title}`);
        dueLabel.append(editDue);

        const priorityLabel = document.createElement("label");
        priorityLabel.className = "edit-field";
        priorityLabel.append(document.createTextNode("Priority"));
        const editPriority = document.createElement("select");
        editPriority.className = "edit-priority-select";
        editPriority.setAttribute("aria-label", `Priority for ${task.title}`);
        [["normal", "Normal"], ["high", "High"], ["low", "Low"]].forEach(([value, label]) => {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = label;
          editPriority.append(option);
        });
        editPriority.value = task.priority;
        priorityLabel.append(editPriority);

        const saveButton = document.createElement("button");
        saveButton.className = "row-action save-edit-button";
        saveButton.type = "submit";
        saveButton.textContent = "Save";

        const cancelButton = document.createElement("button");
        cancelButton.className = "row-action cancel-edit-button";
        cancelButton.type = "button";
        cancelButton.textContent = "Cancel";
        cancelButton.addEventListener("click", () => {
          editingTaskId = null;
          render();
          focusEditButton(task.id);
        });

        editForm.addEventListener("submit", (event) => {
          event.preventDefault();
          const nextTitle = editInput.value.trim();
          if (!nextTitle) {
            editInput.focus();
            return;
          }
          task.title = nextTitle;
          task.dueDate = editDue.value;
          task.priority = editPriority.value;
          editingTaskId = null;
          saveData();
          render();
          focusEditButton(task.id);
        });

        editControls.append(dueLabel, priorityLabel, saveButton, cancelButton);
        editForm.append(editInput, editControls);
        row.append(editForm);
      } else {
        const copy = document.createElement("div");
        copy.className = "task-copy";
        const title = document.createElement("span");
        title.className = "task-title";
        title.textContent = task.title;
        copy.append(title, createTaskMeta(task));

        const actions = document.createElement("div");
        actions.className = "task-actions";

        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "row-action edit-button";
        edit.dataset.taskId = task.id;
        edit.textContent = "Edit";
        edit.setAttribute("aria-label", `Edit task: ${task.title}`);
        edit.addEventListener("click", () => {
          editingTaskId = task.id;
          render();
          const editInput = list.querySelector(".edit-input");
          editInput?.focus();
          editInput?.setSelectionRange(editInput.value.length, editInput.value.length);
        });

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "delete-button";
        remove.setAttribute("aria-label", `Delete: ${task.title}`);
        remove.innerHTML = DELETE_ICON;
        remove.addEventListener("click", () => deleteTask(task));

        actions.append(edit, remove);
        row.append(copy, actions);
      }

      list.append(row);
    }

    const total = tasks.length;
    const completed = tasks.filter((task) => task.completed).length;
    count.textContent = `${total} ${total === 1 ? "task" : "tasks"}`;
    progressCopy.textContent = `${completed} of ${total} complete`;
    progressBar.setAttribute("aria-valuemax", String(Math.max(total, 1)));
    progressBar.setAttribute("aria-valuenow", String(completed));
    progressBar.setAttribute("aria-valuetext", total ? `${completed} of ${total} tasks complete` : "No tasks yet");
    progressFill.style.width = total ? `${(completed / total) * 100}%` : "0%";
    renderAchievements();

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

  function showUndo(task, index) {
    pendingDelete = { task, index };
    undoMessage.textContent = `${task.title} deleted`;
    undoToast.hidden = false;
    clearTimeout(undoTimer);
    undoTimer = setTimeout(() => {
      pendingDelete = null;
      undoToast.hidden = true;
    }, 8000);
    undoButton.focus();
  }

  function deleteTask(task) {
    const index = tasks.findIndex((item) => item.id === task.id);
    if (index < 0) return;
    tasks.splice(index, 1);
    if (editingTaskId === task.id) editingTaskId = null;
    saveData();
    render();
    showUndo(task, index);
  }

  undoButton.addEventListener("click", () => {
    if (!pendingDelete) return;
    const { task, index } = pendingDelete;
    tasks.splice(Math.min(index, tasks.length), 0, task);
    pendingDelete = null;
    clearTimeout(undoTimer);
    undoToast.hidden = true;
    saveData();
    render();
    focusToggle(task.id);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const title = input.value.trim();
    if (!title) {
      input.focus();
      return;
    }

    tasks.unshift({
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      title,
      completed: false,
      everCompleted: false,
      dueDate: dueInput.value,
      priority: priorityInput.value,
    });
    saveData();
    input.value = "";
    dueInput.value = "";
    priorityInput.value = "normal";
    setFilter("all");
    render();
    input.focus();
  });

  filters.forEach((button) => {
    button.addEventListener("click", () => {
      setFilter(button.dataset.filter);
      render();
    });
  });

  setFilter("all");
  render();
})();
