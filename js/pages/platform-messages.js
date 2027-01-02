import { apiRequest } from "../api.js?v=25";
import { clearSession, getUser } from "../session.js?v=25";
import { initializeLanguageSupport } from "../i18n.js?v=25";
import { beginPageSyncLoad, showConfirmModal } from "../app-shell.js?v=31";
import { formatDate } from "../ui.js?v=25";

initializeLanguageSupport();

const list = document.querySelector("#platform-message-list");
const loading = document.querySelector("#platform-messages-loading");
const empty = document.querySelector("#platform-messages-empty");
const emptyText = document.querySelector("#platform-messages-empty-text");
const feedback = document.querySelector("#platform-messages-feedback");
const searchInput = document.querySelector("#platform-messages-search");
const refreshBtn = document.querySelector("#platform-messages-refresh");
const tabs = [...document.querySelectorAll("[data-msg-tab]")];

let currentStatus = "";
let searchTimer = null;

function showFeedback(text, isError = false) {
  feedback.textContent = text;
  feedback.hidden = !text;
  feedback.classList.toggle("form-message-error", isError && Boolean(text));
  feedback.classList.toggle("form-message-success", !isError && Boolean(text));
}

function updateCounts(counts) {
  if (!counts) return;
  document.querySelector("[data-count-all]").textContent = String(counts.all ?? 0);
  document.querySelector("[data-count-unread]").textContent = String(counts.unread ?? 0);
  document.querySelector("[data-count-read]").textContent = String(counts.read ?? 0);
  document.querySelector("[data-count-resolved]").textContent = String(counts.resolved ?? 0);
}

function statusBadge(status) {
  const badge = document.createElement("span");
  badge.className = `platform-msg-badge is-${status}`;
  badge.textContent = status === "unread" ? "Unread" : status === "resolved" ? "Resolved" : "Read";
  return badge;
}

function createMessageCard(msg) {
  const card = document.createElement("article");
  card.className = `table-card platform-message-card${msg.status === "unread" ? " is-unread" : ""}`;

  const header = document.createElement("div");
  header.className = "platform-message-header";

  const titleWrap = document.createElement("div");
  titleWrap.className = "platform-message-title";
  const subject = document.createElement("h2");
  subject.textContent = msg.subject;
  subject.dataset.userContent = "true";

  const meta = document.createElement("div");
  meta.className = "platform-message-meta";
  const sender = document.createElement("strong");
  sender.textContent = msg.name;
  sender.dataset.userContent = "true";
  const emailLink = document.createElement("a");
  emailLink.href = `mailto:${msg.email}?subject=${encodeURIComponent(`Re: ${msg.subject}`)}`;
  emailLink.textContent = msg.email;
  const dateEl = document.createElement("time");
  dateEl.dateTime = msg.createdAt;
  dateEl.dataset.localizedDate = msg.createdAt;
  dateEl.textContent = formatDate(msg.createdAt);
  meta.append(sender, document.createTextNode(" · "), emailLink, document.createTextNode(" · "), dateEl);
  titleWrap.append(subject, meta);

  header.append(titleWrap, statusBadge(msg.status));

  const body = document.createElement("p");
  body.className = "platform-message-body";
  body.textContent = msg.message;
  body.dataset.userContent = "true";

  const noteWrap = document.createElement("div");
  noteWrap.className = "platform-message-note";
  const noteInput = document.createElement("textarea");
  noteInput.rows = 2;
  noteInput.maxLength = 2000;
  noteInput.placeholder = "Add internal note (optional)...";
  noteInput.value = msg.adminNote || "";
  noteInput.setAttribute("aria-label", `Admin note for ${msg.subject}`);

  const saveNoteBtn = document.createElement("button");
  saveNoteBtn.type = "button";
  saveNoteBtn.className = "button button-secondary button-sm";
  saveNoteBtn.textContent = "Save note";
  saveNoteBtn.addEventListener("click", () => updateMessage(msg.id, { adminNote: noteInput.value }, saveNoteBtn));
  noteWrap.append(noteInput, saveNoteBtn);

  const actions = document.createElement("div");
  actions.className = "platform-message-actions";

  if (msg.status === "unread") {
    const readBtn = document.createElement("button");
    readBtn.type = "button";
    readBtn.className = "button button-secondary button-sm";
    readBtn.textContent = "Mark as read";
    readBtn.addEventListener("click", () => updateMessage(msg.id, { status: "read" }, readBtn));
    actions.append(readBtn);
  } else {
    const unreadBtn = document.createElement("button");
    unreadBtn.type = "button";
    unreadBtn.className = "button button-secondary button-sm";
    unreadBtn.textContent = "Mark unread";
    unreadBtn.addEventListener("click", () => updateMessage(msg.id, { status: "unread" }, unreadBtn));
    actions.append(unreadBtn);
  }

  if (msg.status !== "resolved") {
    const resolveBtn = document.createElement("button");
    resolveBtn.type = "button";
    resolveBtn.className = "button button-primary button-sm";
    resolveBtn.textContent = "Mark resolved";
    resolveBtn.addEventListener("click", () => updateMessage(msg.id, { status: "resolved", adminNote: noteInput.value }, resolveBtn));
    actions.append(resolveBtn);
  }

  const replyLink = document.createElement("a");
  replyLink.className = "button button-secondary button-sm";
  replyLink.href = `mailto:${msg.email}?subject=${encodeURIComponent(`Re: ${msg.subject}`)}`;
  replyLink.textContent = "Reply by email";
  actions.append(replyLink);

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "button button-danger button-sm";
  deleteBtn.textContent = "Delete";
  deleteBtn.addEventListener("click", () => {
    const runDelete = () => deleteMessage(msg.id, deleteBtn);
    if (typeof showConfirmModal === "function") {
      showConfirmModal({
        title: "Delete message?",
        body: `Permanently delete "${msg.subject}" from ${msg.name}? This cannot be undone.`,
        confirmText: "Delete message",
        danger: true,
        onConfirm: runDelete
      });
    } else if (window.confirm(`Delete "${msg.subject}" from ${msg.name}?`)) {
      runDelete();
    }
  });
  actions.append(deleteBtn);

  card.append(header, body, noteWrap, actions);
  return card;
}

async function updateMessage(id, payload, button) {
  button.disabled = true;
  showFeedback("");
  try {
    const result = await apiRequest(`/platform/messages/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: payload,
      handleAuth: false
    });
    showFeedback(result.message || "Message updated.", false);
    await loadMessages();
  } catch (error) {
    showFeedback(error.message || "Could not update message.", true);
  } finally {
    button.disabled = false;
  }
}

async function deleteMessage(id, button) {
  button.disabled = true;
  showFeedback("");
  try {
    const result = await apiRequest(`/platform/messages/${encodeURIComponent(id)}`, {
      method: "DELETE",
      handleAuth: false
    });
    showFeedback(result.message || "Message deleted.", false);
    await loadMessages();
  } catch (error) {
    showFeedback(error.message || "Could not delete message.", true);
  } finally {
    button.disabled = false;
  }
}

async function loadMessages() {
  loading.hidden = false;
  empty.hidden = true;
  list.replaceChildren();
  try {
    const params = new URLSearchParams();
    if (currentStatus) params.set("status", currentStatus);
    const q = searchInput.value.trim();
    if (q) params.set("q", q);
    const query = params.toString() ? `?${params}` : "";
    const result = await apiRequest(`/platform/messages${query}`, { handleAuth: false });
    updateCounts(result.counts);
    const items = result.data || [];
    list.replaceChildren(...items.map(createMessageCard));
    empty.hidden = items.length > 0;
    if (items.length === 0) {
      emptyText.textContent = q
        ? "No messages match your search."
        : currentStatus
          ? `No ${currentStatus} messages right now.`
          : "Messages submitted from the Contact page will appear here.";
    }
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      clearSession();
      window.location.replace("./login.html?expired=1");
      return;
    }
    showFeedback(error.message || "Messages could not be loaded.", true);
  } finally {
    loading.hidden = true;
  }
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    currentStatus = tab.dataset.msgTab || "";
    tabs.forEach((t) => {
      const active = t === tab;
      t.classList.toggle("is-active", active);
      t.setAttribute("aria-selected", String(active));
    });
    loadMessages();
  });
});

searchInput.addEventListener("input", () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(loadMessages, 250);
});

refreshBtn.addEventListener("click", loadMessages);

document.querySelector("[data-platform-logout]").addEventListener("click", () => {
  clearSession();
  window.location.assign("./login.html");
});

async function initialize() {
  const finishLoad = beginPageSyncLoad("platform-messages", 6500);
  try {
    const user = getUser();
    if (!user || user.role !== "platform_admin") {
      clearSession();
      window.location.replace("./login.html");
      return;
    }
    document.querySelectorAll("[data-platform-admin-name]").forEach((el) => {
      el.textContent = user.name || "Platform Admin";
    });
    document.querySelectorAll("[data-platform-avatar]").forEach((el) => {
      el.textContent = (user.name || "A").trim().charAt(0).toUpperCase();
    });
    await loadMessages();
  } finally {
    finishLoad();
  }
}

initialize();
