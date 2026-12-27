# Poznámky k tvorbě webu – Tajný Ježíšek

* **Použitý AI model:** Google Gemini
* **Počet promptů:** 20

## První zadaný prompt
> Udělej mi web který obsahuje Hlavička s názvem akce a živým odpočtem do 24. 12. 2026 v 18:00 (dny, hodiny, minuty, sekundy).
## Nalezené chyby a opravy

* **Přetékání tlačítka „Přidat“ na mobilu:** V formuláři `.inline-form` nemělo vstupní pole nastaveno `min-width: 0`, takže tlačítko na úzkých displejích vyjíždělo mimo kartu. Opraveno úpravou CSS a zalomením prvků pod sebe na displejích pod 600 px.
* *(Případně sem dopiš další chyby, které jsi objevila...)*

**Způsob opravy:** Oprava provedena s pomocí dalšího promptu v AI (Google Gemini) a následným ručním vložením upraveného kódu do `style.css`.

**Finální počet promptů:** 21

