// Écran de verrouillage et réglages du code d’accès.
import {DELAYS, createLock, lockInfo, recoverLock, removeLock, setLockDelay, unlock} from "../src/lock.js";
import {button, commands, dialog, dialogForm, esc, field, hooks, icon, input, main, pick, showDialog, state, titlebar, toast} from "./core.js";

const screen = document.createElement("dialog");
screen.className = "lock";
screen.setAttribute("aria-labelledby", "lock-title");
document.body.append(screen);

let locked = false, release = null, hiddenAt = 0;

function draw(recovery = false) {
  screen.innerHTML = '<form class="lock-box">' + icon("lock") + '<h1 id="lock-title">' + esc(state.data?.settings.shop || "Votre boutique") + '</h1>' +
    '<p>' + (recovery ? "Saisissez le code de secours noté à la création du code." : "Saisissez votre code pour ouvrir la boutique.") + '</p>' +
    (recovery ? '<input name="secret" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" required aria-label="Code de secours" placeholder="XXXXX-XXXXX">' :
      '<input name="secret" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="6" required aria-label="Code d’accès">') +
    '<p class="lock-error" role="alert"></p><button type="submit" class="btn light large">' + (recovery ? "Retirer le code" : "Ouvrir") + '</button>' +
    '<button type="button" class="lock-link">' + (recovery ? "Revenir au code" : "Code oublié ?") + '</button></form>';
  const form = screen.querySelector("form"), secret = form.elements.secret, submit = form.querySelector('[type="submit"]');
  form.querySelector(".lock-link").addEventListener("click", () => draw(!recovery));
  form.addEventListener("submit", async event => {
    event.preventDefault();
    submit.disabled = true;
    try {
      await (recovery ? recoverLock(secret.value) : unlock(secret.value));
      locked = false;
      screen.close();
      release?.();
      if (recovery) {
        state.lock = await lockInfo();
        if (state.data) await hooks.render(true);
        toast("Code retiré. Créez-en un nouveau dans les paramètres.");
      }
    } catch (error) {
      form.querySelector(".lock-error").textContent = error.message;
      secret.value = "";
      secret.focus();
    } finally { submit.disabled = false; }
  });
  secret.focus();
}

function lock() {
  if (locked) return;
  locked = true;
  draw();
  screen.showModal();
  screen.querySelector("input").focus();
}

// Le verrou reste affiché quoi qu’il arrive : touche Échap, raccourcis ou fenêtre ouverte entre-temps
screen.addEventListener("cancel", event => event.preventDefault());
screen.addEventListener("close", () => { if (locked) screen.showModal(); });
window.addEventListener("keydown", event => { if (locked && (event.ctrlKey || event.metaKey)) event.stopImmediatePropagation(); }, true);
hooks.keepLocked = () => { if (locked) { screen.close(); if (!screen.open) screen.showModal(); } };

document.addEventListener("visibilitychange", () => {
  if (!state.lock?.enabled) return;
  if (document.hidden) {
    hiddenAt = Date.now();
    if (!state.lock.delay) lock();
  } else if (hiddenAt && Date.now() - hiddenAt >= state.lock.delay * 60_000) lock();
});

// À l’ouverture : attend le bon code avant d’afficher la moindre donnée
export async function guard() {
  state.lock = await lockInfo();
  if (!state.lock.enabled) return;
  await new Promise(resolve => { release = resolve; lock(); });
}

const digits = (name, label) => field(label, input(name, "", 'type="password" inputmode="numeric" pattern="[0-9]{4,6}" minlength="4" maxlength="6" autocomplete="off" required title="4 à 6 chiffres"'));

function editLock(current) {
  dialogForm({title: current ? "Changer le code" : "Créer un code d’accès", label: current ? "Changer le code" : "Activer le code", message: "Code d’accès activé.",
    fields: (current ? digits("current", "Code actuel") + '<span></span>' : "") + digits("code", current ? "Nouveau code" : "Code de 4 à 6 chiffres") + digits("again", "Répétez le code") +
      (current ? "" : field("Demander le code", pick("delay", DELAYS, 5), true)),
    submit: async form => {
      if (form.get("code") !== form.get("again")) throw new Error("Les deux codes sont différents.");
      if (current) await unlock(form.get("current"));
      const recovery = await createLock(form.get("code"), current ? state.lock.delay : Number(form.get("delay")));
      state.lock = await lockInfo();
      return recovery;
    },
    after: recovery => showDialog("Votre code de secours", '<p>Notez ce code sur papier et gardez-le en lieu sûr. Il ne sera plus affiché.</p><p class="recovery">' + esc(recovery) + '</p>' +
      '<p class="inline-help">Il permet de retirer le code d’accès en cas d’oubli. Sans lui, il faudrait effacer l’application, puis restaurer une sauvegarde.</p>' +
      '<div class="actions dialog-actions">' + button("J’ai noté le code", "close-dialog", {style: "primary"}) + '</div>')});
}

export function lockPanel() {
  const {enabled, delay} = state.lock;
  return '<section class="panel" id="lock-panel">' + titlebar("Code d’accès", "Demande un code avant d’afficher la boutique sur cet appareil.") +
    (enabled ? field("Demander le code", pick("lock-delay", DELAYS, delay, 'id="lock-delay"')) + '<div class="actions">' + button("Verrouiller", "lock-now", {style: "primary", icon: "lock"}) +
        button("Changer le code", "lock-change") + button("Retirer le code", "lock-remove", {style: "subtle"}) + '</div>' :
      '<div class="actions">' + button("Créer un code", "lock-create", {style: "primary", icon: "lock"}) + '</div>') + '</section>';
}

main.addEventListener("change", async event => {
  if (event.target.id !== "lock-delay") return;
  await setLockDelay(Number(event.target.value));
  state.lock = await lockInfo();
  toast("Délai enregistré.");
});

Object.assign(commands, {
  "lock-now": lock,
  "lock-create": () => editLock(false),
  "lock-change": () => editLock(true),
  "lock-remove": () => dialogForm({title: "Retirer le code d’accès", label: "Retirer le code", danger: true, message: "Code d’accès retiré.", fields: digits("code", "Code actuel"),
    submit: async form => { await removeLock(form.get("code")); state.lock = await lockInfo(); }})
});
