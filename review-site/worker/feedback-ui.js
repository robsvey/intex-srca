// Shared feedback is stored independently of each reviewer's sample workflow.
let teamNotes = [];
let noteFilter = "all";
let noteRequest = 0;
const teamApi = location.pathname.replace(/\/$/, "") + "/feedback";

function noteLocation(note) {
  return [note.route, note.area].filter(Boolean).join(" · ");
}

function renderTeamNotes() {
  const list = feedbackLayer.querySelector("#teamNotes");
  if (!list) return;
  const route = feedbackLayer.dataset.screen.split(" · ")[0];
  const onScreen = teamNotes.filter(
    (note) => note.route.split(" · ")[0] === route,
  );
  const shown = noteFilter === "screen" ? onScreen : teamNotes;
  list.innerHTML =
    shown
      .map((note) =>
        row(
          h(note.comment),
          h(
            [
              noteLocation(note),
              note.who,
              note.date && new Date(note.date).toLocaleDateString(),
            ]
              .filter(Boolean)
              .join(" · "),
          ),
          localStorage.getItem("srca-note-owner:" + note.id)
            ? btn("removeTeamNote", "Remove mine", "plain", note.id)
            : "",
        ),
      )
      .join("") ||
    empty(
      noteFilter === "screen"
        ? "No comments on this screen yet."
        : "No shared comments yet.",
    );
  for (const button of feedbackLayer.querySelectorAll(
    "[data-act=filterFeedback]",
  )) {
    const all = button.dataset.value === "all";
    const selected = button.dataset.value === noteFilter;
    button.textContent = all
      ? "All screens (" + teamNotes.length + ")"
      : "This screen (" + onScreen.length + ")";
    button.setAttribute("aria-pressed", selected);
    button.className = selected ? "solid" : "secondary";
  }
}

actions.filterFeedback = (filter) => {
  noteFilter = filter;
  renderTeamNotes();
};

actions.refreshFeedback = async () => {
  const container = feedbackLayer.querySelector("#teamNotes");
  const exportButton = feedbackLayer.querySelector("[data-act=notes]");
  const request = ++noteRequest;
  exportButton.disabled = true;
  container.textContent = "Loading comments…";
  try {
    const response = await fetch(teamApi, { cache: "no-store" });
    if (!response.ok) throw Error();
    const notes = await response.json();
    if (request !== noteRequest || !container.isConnected) return;
    teamNotes = notes;
    renderTeamNotes();
    exportButton.disabled = !notes.length;
  } catch {
    if (container.isConnected && request === noteRequest)
      container.innerHTML =
        "<p>Couldn’t load the team comments.</p>" +
        btn("refreshFeedback", "Retry loading comments");
  }
};

actions.feedback = () => {
  const screen = screenContext();
  feedbackLayer.dataset.screen = screen;
  noteFilter = "all";
  openFeedbackLayer(
    "Team feedback",
    '<p class="feedbackScope">Screen · ' +
      h(screen) +
      ". Everyone with the review link can read shared comments.</p>" +
      '<form data-form="feedback">' +
      feedbackAreaField() +
      '<label>What would you change?<textarea name="comment" rows="3" maxlength="2000" required></textarea></label>' +
      '<label>Reviewer (optional)<input name="who" maxlength="70"></label>' +
      submit("Share comment") +
      '<span role="status" class="feedbackStatus"></span></form>' +
      '<section class="feedbackPanel"><div class="sectionTitle"><h3>Team comments</h3><div class="seg" role="group" aria-label="Show comments for">' +
      btn("filterFeedback", "All screens", "solid", "all") +
      btn("filterFeedback", "This screen", "secondary", "screen") +
      '</div></div><div id="teamNotes" class="feedbackList"></div>' +
      btn("notes", "Download team feedback", "plain") +
      "</section>",
  );
  const form = feedbackLayer.querySelector("form");
  form.dataset.screen = screen;
  form.dataset.id = uid();
  form.dataset.owner = uid();
  return actions.refreshFeedback();
};

forms.feedback = async (d, form) => {
  const button = form.querySelector("button:not([type=button])"),
    message = form.querySelector(".feedbackStatus");
  if (!d.comment.trim()) {
    message.textContent = "Write a comment before sharing.";
    form.elements.comment.focus();
    return;
  }
  button.disabled = true;
  message.textContent = "Sharing…";
  const data = {
    id: form.dataset.id,
    owner: form.dataset.owner,
    route: form.dataset.screen,
    comment: d.comment.trim(),
    who: d.who.trim() || "Teammate",
    ...(d.area ? { area: d.area } : {}),
  };
  try {
    const response = await fetch(teamApi, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw Error();
    try {
      localStorage.setItem("srca-note-owner:" + data.id, data.owner);
    } catch {}
    if (!form.isConnected) return;
    form.elements.comment.value = "";
    form.dataset.id = uid();
    form.dataset.owner = uid();
    message.textContent = "Comment shared with the team.";
    await actions.refreshFeedback();
  } catch {
    message.textContent =
      "Couldn’t confirm sharing. Your comment is here. Try again.";
  } finally {
    button.disabled = false;
  }
};

actions.removeTeamNote = async (id, button) => {
  button.disabled = true;
  const owner = localStorage.getItem("srca-note-owner:" + id);
  const response = await fetch(teamApi, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, owner }),
  }).catch(() => null);
  if (!response?.ok) {
    button.disabled = false;
    return toast("Couldn’t remove your comment. Try again.");
  }
  localStorage.removeItem("srca-note-owner:" + id);
  if (feedbackLayer.open) {
    await actions.refreshFeedback();
    toast("Your comment was removed.");
  }
};
actions.notes = () =>
  download(
    "SRCA-team-feedback.md",
    teamNotes
      .map((c) => "## " + noteLocation(c) + "\n" + c.who + " · " + c.comment)
      .join("\n\n"),
  );
