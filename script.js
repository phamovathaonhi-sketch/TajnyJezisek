(function () {
  "use strict";

  const STORAGE_KEYS = {
    PARTICIPANTS: "tajny_jezisek_ucastnici",
    EXCLUSIONS: "tajny_jezisek_vyjimky",
    PAIRS: "tajny_jezisek_vysledky",
    REVEALED: "tajny_jezisek_odhaleno"
  };

  let participants = loadFromStorage(STORAGE_KEYS.PARTICIPANTS, []);
  let exclusions = loadFromStorage(STORAGE_KEYS.EXCLUSIONS, []);
  let drawnPairs = loadFromStorage(STORAGE_KEYS.PAIRS, null);
  let revealedUsers = loadFromStorage(STORAGE_KEYS.REVEALED, []);

  let pendingGiver = null;
  let activeGiver = null;

  const formParticipant = document.getElementById("form-participant");
  const inputName = document.getElementById("input-name");
  const listParticipants = document.getElementById("list-participants");
  const msgParticipant = document.getElementById("msg-participant");

  const formExclusion = document.getElementById("form-exclusion");
  const selectGiver = document.getElementById("select-giver");
  const selectReceiver = document.getElementById("select-receiver");
  const listExclusions = document.getElementById("list-exclusions");
  const msgExclusion = document.getElementById("msg-exclusion");

  const btnDraw = document.getElementById("btn-draw");
  const msgDraw = document.getElementById("msg-draw");

  // Prvky pro bezpečné odhalení
  const revealArea = document.getElementById("reveal-area");
  const selectRevealUser = document.getElementById("select-reveal-user");
  const btnConfirmStep = document.getElementById("btn-confirm-step");

  const confirmCard = document.getElementById("confirm-card");
  const confirmUserName = document.getElementById("confirm-user-name");
  const btnShowGift = document.getElementById("btn-show-gift");
  const btnCancelConfirm = document.getElementById("btn-cancel-confirm");

  const giftCard = document.getElementById("gift-card");
  const giftGiverName = document.getElementById("gift-giver-name");
  const giftReceiverName = document.getElementById("gift-receiver-name");
  const btnCopyMsg = document.getElementById("btn-copy-msg");
  const btnHideGift = document.getElementById("btn-hide-gift");
  const msgCopy = document.getElementById("msg-copy");

  // 1. ODPOČET DO 24. 12. 2026 V 18:00
  function initCountdown() {
    const targetTime = new Date("2026-12-24T18:00:00+01:00").getTime();
    const container = document.getElementById("countdown");
    const elDays = document.getElementById("cd-days");
    const elHours = document.getElementById("cd-hours");
    const elMinutes = document.getElementById("cd-minutes");

    if (!container) return;

    function pad(n) {
      return String(n).padStart(2, "0");
    }

    function tick() {
      const diff = targetTime - Date.now();
      if (diff <= 0) {
        container.innerHTML = '<div class="countdown__ended"> Štědrý večer je tady! Čas rozbalovat dárky!</div>';
        clearInterval(intervalId);
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((diff / (1000 * 60)) % 60);

      if (elDays) elDays.textContent = days;
      if (elHours) elHours.textContent = pad(hours);
      if (elMinutes) elMinutes.textContent = pad(minutes);
    }

    tick();
    const intervalId = setInterval(tick, 1000);
  }

  // POMOCNÉ FUNKCE PRO LOCALSTORAGE
  function loadFromStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEYS.PARTICIPANTS, JSON.stringify(participants));
      localStorage.setItem(STORAGE_KEYS.EXCLUSIONS, JSON.stringify(exclusions));
      localStorage.setItem(STORAGE_KEYS.REVEALED, JSON.stringify(revealedUsers));
      if (drawnPairs) {
        localStorage.setItem(STORAGE_KEYS.PAIRS, JSON.stringify(drawnPairs));
      } else {
        localStorage.removeItem(STORAGE_KEYS.PAIRS);
      }
    } catch (e) {
      // Ignorovat chybu úložiště
    }
  }

  function clearFeedback() {
    if (msgParticipant) msgParticipant.textContent = "";
    if (msgExclusion) msgExclusion.textContent = "";
    if (msgCopy) msgCopy.textContent = "";
  }

  function resetCardsUI() {
    pendingGiver = null;
    activeGiver = null;
    if (confirmUserName) confirmUserName.textContent = "";
    if (giftGiverName) giftGiverName.textContent = "";
    if (giftReceiverName) giftReceiverName.textContent = "";
    if (msgCopy) msgCopy.textContent = "";
    if (confirmCard) confirmCard.classList.add("hidden");
    if (giftCard) giftCard.classList.add("hidden");
  }

  function invalidateDraw(reason) {
    if (drawnPairs) {
      drawnPairs = null;
      revealedUsers = [];
      resetCardsUI();
      if (msgDraw) {
        msgDraw.classList.remove("feedback--success");
        msgDraw.textContent = reason;
      }
    }
  }

  // 2. SPRÁVA ÚČASTNÍKŮ
  if (formParticipant) {
    formParticipant.addEventListener("submit", function (e) {
      e.preventDefault();
      clearFeedback();

      const name = inputName.value.trim();
      if (!name) return;

      const exists = participants.some(function (p) {
        return p.toLowerCase() === name.toLowerCase();
      });

      if (exists) {
        msgParticipant.textContent = "Toto jméno už v seznamu je.";
        return;
      }

      participants.push(name);
      inputName.value = "";
      invalidateDraw("Seznam účastníků se změnil. Spusť losování znovu.");
      saveState();
      renderAll();
    });
  }

  function removeParticipant(nameToRemove) {
    clearFeedback();
    participants = participants.filter(function (p) {
      return p !== nameToRemove;
    });
    exclusions = exclusions.filter(function (ex) {
      return ex.giver !== nameToRemove && ex.receiver !== nameToRemove;
    });
    invalidateDraw("Účastník byl odebrán. Spusť losování znovu.");
    saveState();
    renderAll();
  }

  if (formExclusion) {
    formExclusion.addEventListener("submit", function (e) {
      e.preventDefault();
      clearFeedback();

      const giver = selectGiver.value;
      const receiver = selectReceiver.value;

      if (!giver || !receiver) {
        msgExclusion.textContent = "Vyber oba účastníky.";
        return;
      }

      if (giver === receiver) {
        msgExclusion.textContent = "Účastník nemůže vylosovat sám sebe automaticky.";
        return;
      }

      const duplicate = exclusions.some(function (ex) {
        return ex.giver === giver && ex.receiver === receiver;
      });

      if (duplicate) {
        msgExclusion.textContent = "Tato výjimka už existuje.";
        return;
      }

      exclusions.push({ giver: giver, receiver: receiver });
      selectGiver.value = "";
      selectReceiver.value = "";
      invalidateDraw("Výjimky byly upraveny. Spusť losování znovu.");
      saveState();
      renderAll();
    });
  }

  function removeExclusion(index) {
    clearFeedback();
    exclusions.splice(index, 1);
    invalidateDraw("Výjimka byla smazána. Spusť losování znovu.");
    saveState();
    renderAll();
  }

  function generateSecretSantaPairs(names, blockedRules) {
    const blockedSet = new Set(
      blockedRules.map(function (r) {
        return r.giver + "|||" + r.receiver;
      })
    );
    const result = {};
    const usedReceivers = new Set();
    let steps = 0;
    const MAX_STEPS = 50000;

    function shuffle(arr) {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = copy[i];
        copy[i] = copy[j];
        copy[j] = temp;
      }
      return copy;
    }

    function backtrack(index) {
      if (steps++ > MAX_STEPS) return false;
      if (index === names.length) return true;

      const giver = names[index];
      const candidates = shuffle(names);

      for (let i = 0; i < candidates.length; i++) {
        const receiver = candidates[i];
        if (receiver === giver) continue;
        if (usedReceivers.has(receiver)) continue;
        if (blockedSet.has(giver + "|||" + receiver)) continue;

        result[giver] = receiver;
        usedReceivers.add(receiver);

        if (backtrack(index + 1)) return true;

        delete result[giver];
        usedReceivers.delete(receiver);
      }

      return false;
    }

    return backtrack(0) ? result : null;
  }

  if (btnDraw) {
    btnDraw.addEventListener("click", function () {
      clearFeedback();

      if (participants.length < 3) {
        if (msgDraw) {
          msgDraw.classList.remove("feedback--success");
          msgDraw.textContent = "Pro losování potřebuješ alespoň 3 účastníky.";
        }
        return;
      }

      if (drawnPairs && revealedUsers.length > 0) {
        const ok = confirm("Někteří účastníci si už svůj los zobrazili. Opravdu chceš losovat znovu od začátku?");
        if (!ok) return;
      }

      const pairs = generateSecretSantaPairs(participants, exclusions);
      if (!pairs) {
        if (msgDraw) {
          msgDraw.classList.remove("feedback--success");
          msgDraw.textContent = "Pro zadané výjimky neexistuje platné rozlosování. Zkus některou výjimku odebrat.";
        }
        return;
      }

      drawnPairs = pairs;
      revealedUsers = [];
      resetCardsUI();
      saveState();
      renderAll();

      if (msgDraw) {
        msgDraw.classList.add("feedback--success");
        msgDraw.textContent = "Losování je hotové! Teď si každý může v soukromí zobrazit svůj výsledek.";
      }
    });
  }

  // 5. BEZPEČNÉ ODHALENÍ PO JEDNOM (VÝBĚR -> POTVRZENÍ -> KARTIČKA -> SKRYTÍ)
  if (btnConfirmStep) {
    btnConfirmStep.addEventListener("click", function () {
      clearFeedback();
      if (!drawnPairs) return;

      const selectedUser = selectRevealUser.value;
      if (!selectedUser) {
if (msgDraw) {
msgDraw.classList.remove("feedback--success");
msgDraw.textContent = "Nejdříve vyber své jméno ze seznamu.";
}
return;
}
if (revealedUsers.includes(selectedUser)) {
if (msgDraw) {
msgDraw.classList.remove("feedback--success");
msgDraw.textContent = "Tento účastník si už svůj los zobrazil.";
}
return;
}
pendingGiver = selectedUser;
confirmUserName.textContent = selectedUser;
revealArea.classList.add("hidden");
confirmCard.classList.remove("hidden");
if (msgDraw) msgDraw.textContent = "";
});
}
if (btnCancelConfirm) {
btnCancelConfirm.addEventListener("click", function () {
resetCardsUI();
renderAll();
});
}
if (btnShowGift) {
btnShowGift.addEventListener("click", function () {
clearFeedback();
if (!drawnPairs || !pendingGiver) return;
const receiver = drawnPairs[pendingGiver];
if (!receiver) return;
activeGiver = pendingGiver;
pendingGiver = null;
giftGiverName.textContent = activeGiver;
giftReceiverName.textContent = receiver;
confirmCard.classList.add("hidden");
giftCard.classList.remove("hidden");
});
}
if (btnCopyMsg) {
btnCopyMsg.addEventListener("click", function () {
if (!activeGiver || !drawnPairs) return;
const receiver = drawnPairs[activeGiver];
const text = " Tajný Ježíšek (" + activeGiver + "): Letos kupuji dárek pro " + receiver + "!";
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(text).then(function () {
msgCopy.textContent = "Zkopírováno do schránky!";
}).catch(function () {
fallbackCopy(text);
});
} else {
fallbackCopy(text);
}
});
}
function fallbackCopy(text) {
const tempInput = document.createElement("textarea");
tempInput.value = text;
document.body.appendChild(tempInput);
tempInput.select();
document.execCommand("copy");
document.body.removeChild(tempInput);
msgCopy.textContent = "Zkopírováno do schránky!";
}
if (btnHideGift) {
btnHideGift.addEventListener("click", function () {
if (activeGiver && !revealedUsers.includes(activeGiver)) {
revealedUsers.push(activeGiver);
}
// Okamžité vymazání jména z DOM před přepnutím pohledu
resetCardsUI();
saveState();
renderAll();
if (msgDraw) {
msgDraw.classList.add("feedback--success");
if (revealedUsers.length === participants.length) {
msgDraw.textContent = "🎉 Hotovo! Všichni účastníci si už svůj los zobrazili.";
} else {
msgDraw.textContent = "Výsledek byl skryt. Předávej zařízení dalšímu člověku.";
}
}
});
}
// 6. VYKRESLENÍ UI
function renderAll() {
if (listParticipants) {
listParticipants.innerHTML = "";
participants.forEach(function (name) {
const li = document.createElement("li");
li.className = "tag-item";
const span = document.createElement("span");
span.textContent = name;
const btn = document.createElement("button");
btn.type = "button";
btn.className = "btn-remove";
btn.textContent = "×";
btn.setAttribute("aria-label", "Odebrat účastníka " + name);
btn.addEventListener("click", function () {
removeParticipant(name);
});
li.appendChild(span);
li.appendChild(btn);
listParticipants.appendChild(li);
});
}
if (selectGiver && selectReceiver) {
const prevGiver = selectGiver.value;
const prevReceiver = selectReceiver.value;
selectGiver.length = 0;
selectReceiver.length = 0;
selectGiver.add(new Option("Kdo daruje...", ""));
selectReceiver.add(new Option("Koho...", ""));
participants.forEach(function (name) {
selectGiver.add(new Option(name, name));
selectReceiver.add(new Option(name, name));
});
if (participants.includes(prevGiver)) selectGiver.value = prevGiver;
if (participants.includes(prevReceiver)) selectReceiver.value = prevReceiver;
}
if (listExclusions) {
listExclusions.innerHTML = "";
exclusions.forEach(function (ex, index) {
const li = document.createElement("li");
li.className = "exclusion-item";
const span = document.createElement("span");
span.textContent = ex.giver + " ➔ nesmí vylosovat: " + ex.receiver;
const btn = document.createElement("button");
btn.type = "button";
btn.className = "btn-remove";
btn.textContent = "Smazat";
btn.setAttribute("aria-label", "Smazat výjimku " + ex.giver + " a " + ex.receiver);
btn.addEventListener("click", function () {
removeExclusion(index);
});
li.appendChild(span);
li.appendChild(btn);
listExclusions.appendChild(li);
});
}
// Aktualizace rozbalovacího seznamu pro odhalení
if (revealArea && selectRevealUser) {
if (drawnPairs && participants.length >= 3) {
if (!pendingGiver && !activeGiver) {
revealArea.classList.remove("hidden");
}
selectRevealUser.length = 0;
selectRevealUser.add(new Option("Vyber své jméno...", ""));
participants.forEach(function (name) {
const isDone = revealedUsers.includes(name);
const opt = new Option(isDone ? name + " (už odhaleno ✓)" : name, name);
opt.disabled = isDone;
selectRevealUser.add(opt);
});
} else {
revealArea.classList.add("hidden");
}
}
}
// SPUŠTĚNÍ PŘI NAČTENÍ STRÁNKY
initCountdown();
renderAll();
})();
