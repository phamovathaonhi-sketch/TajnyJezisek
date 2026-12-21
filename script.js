(function () {
  "use strict";

  const STORAGE_KEYS = {
    PARTICIPANTS: "tajny_jezisek_ucastnici",
    EXCLUSIONS: "tajny_jezisek_vyjimky",
    PAIRS: "tajny_jezisek_vysledky"
  };

  let participants = loadFromStorage(STORAGE_KEYS.PARTICIPANTS, []);
  let exclusions = loadFromStorage(STORAGE_KEYS.EXCLUSIONS, []);
  let drawnPairs = loadFromStorage(STORAGE_KEYS.PAIRS, null);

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
  const btnResetAll = document.getElementById("btn-reset-all");
  const msgDraw = document.getElementById("msg-draw");

  const revealArea = document.getElementById("reveal-area");
  const selectViewer = document.getElementById("select-viewer");
  const btnReveal = document.getElementById("btn-reveal");

  const giftCard = document.getElementById("gift-card");
  const cardGiverName = document.getElementById("card-giver-name");
  const cardReceiverName = document.getElementById("card-receiver-name");
  const btnCopy = document.getElementById("btn-copy");
  const btnHide = document.getElementById("btn-hide");
  const msgCopy = document.getElementById("msg-copy");

  // 1. ODPOČET DO 24. 12. 2026 V 18:00 (DNY, HODINY, MINUTY, SEKUNDY)
  function initCountdown() {
    const targetTime = new Date("2026-12-24T18:00:00+01:00").getTime();
    const container = document.getElementById("countdown");
    const elDays = document.getElementById("cd-days");
    const elHours = document.getElementById("cd-hours");
    const elMinutes = document.getElementById("cd-minutes");
    const elSeconds = document.getElementById("cd-seconds");

    if (!container) return;

    function pad(n) {
      return String(n).padStart(2, "0");
    }

    function tick() {
      const diff = targetTime - Date.now();
      if (diff <= 0) {
        container.innerHTML = '<div class="countdown__ended">🎄 Štědrý večer je tady! Čas rozbalovat dárky!</div>';
        clearInterval(intervalId);
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((diff / (1000 * 60)) % 60);
      const seconds = Math.floor((diff / 1000) % 60);

      if (elDays) elDays.textContent = days;
      if (elHours) elHours.textContent = pad(hours);
      if (elMinutes) elMinutes.textContent = pad(minutes);
      if (elSeconds) elSeconds.textContent = pad(seconds);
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

  function invalidateDraw(reason) {
    if (drawnPairs) {
      drawnPairs = null;
      if (giftCard) giftCard.classList.add("hidden");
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
      invalidateDraw("Seznam účastníků se změnil. Spusť prosím losování znovu.");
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

  // 3. SPRÁVA VÝJIMEK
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

  // 4. ALGORITMUS LOSOVÁNÍ DVOJIC
  function generateSecretSantaPairs(names, blockedRules) {
    const blockedSet = new Set(
      blockedRules.map(function (r) {
        return r.giver + "|||" + r.receiver;
      })
    );
    const result = {};
    const usedReceivers = new Set();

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
      if (giftCard) giftCard.classList.add("hidden");

      if (participants.length < 3) {
        msgDraw.classList.remove("feedback--success");
        msgDraw.textContent = "Pro losování potřebuješ alespoň 3 účastníky.";
        return;
      }

      const pairs = generateSecretSantaPairs(participants, exclusions);
      if (!pairs) {
        msgDraw.classList.remove("feedback--success");
        msgDraw.textContent = "Pro zadané výjimky neexistuje platné rozlosování. Zkus některou výjimku odebrat.";
        return;
      }

      drawnPairs = pairs;
      saveState();
      renderAll();

      msgDraw.classList.add("feedback--success");
      msgDraw.textContent = "✅ Dvojice byly úspěšně vylosovány! Každý se teď může tajně podívat na svůj los.";
    });
  }

  if (btnResetAll) {
    btnResetAll.addEventListener("click", function () {
      if (!confirm("Opravdu chceš smazat všechny účastníky, výjimky i výsledky losování?")) return;
      participants = [];
      exclusions = [];
      drawnPairs = null;
      if (msgDraw) msgDraw.textContent = "";
      if (giftCard) giftCard.classList.add("hidden");
      clearFeedback();
      saveState();
      renderAll();
    });
  }

  // 5. BEZPEČNÉ ODHALENÍ A KOPÍROVÁNÍ VZKAZU
  if (btnReveal) {
    btnReveal.addEventListener("click", function () {
      if (msgCopy) msgCopy.textContent = "";
      const viewer = selectViewer.value;
      if (!viewer || !drawnPairs || !drawnPairs[viewer]) return;

      cardGiverName.textContent = viewer;
      cardReceiverName.textContent = drawnPairs[viewer];
      giftCard.classList.remove("hidden");
    });
  }

  if (btnHide) {
    btnHide.addEventListener("click", function () {
      giftCard.classList.add("hidden");
      cardGiverName.textContent = "";
      cardReceiverName.textContent = "";
      selectViewer.value = "";
      if (msgCopy) msgCopy.textContent = "";
    });
  }

  if (btnCopy) {
    btnCopy.addEventListener("click", function () {
      const giver = cardGiverName.textContent;
      const receiver = cardReceiverName.textContent;
      if (!giver || !receiver) return;
const secretText = "🎄 Tajný Ježíšek 2026 (" + giver + "): Dárek pořizuješ pro -> " + receiver + ". Nikomu to neprozraď!";
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(secretText).then(function () {
msgCopy.textContent = "Vzkaz byl zkopírován do schránky!";
}).catch(function () {
fallbackCopy(secretText);
});
} else {
fallbackCopy(secretText);
}
});
}
function fallbackCopy(text) {
const textarea = document.createElement("textarea");
textarea.value = text;
textarea.style.position = "fixed";
textarea.style.opacity = "0";
document.body.appendChild(textarea);
textarea.select();
try {
document.execCommand("copy");
msgCopy.textContent = "Vzkaz byl zkopírován do schránky!";
} catch (e) {
msgCopy.textContent = "Kopírování se nezdařilo, opiš si jméno ručně.";
}
document.body.removeChild(textarea);
}
// VYKRESLENÍ CELÉHO ROZHRANÍ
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
if (selectViewer) {
selectViewer.length = 0;
selectViewer.add(new Option("-- Vyber své jméno --", ""));
participants.forEach(function (name) {
selectViewer.add(new Option(name, name));
});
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
if (revealArea) {
if (drawnPairs && participants.length >= 3) {
revealArea.classList.remove("hidden");
} else {
revealArea.classList.add("hidden");
if (giftCard) giftCard.classList.add("hidden");
}
}
}
// SPUŠTĚNÍ PŘI NAČTENÍ STRÁNKY
initCountdown();
renderAll();
if (drawnPairs && msgDraw) {
msgDraw.classList.add("feedback--success");
msgDraw.textContent = "Načteno předchozí losování z paměti prohlížeče.";
}
})();
