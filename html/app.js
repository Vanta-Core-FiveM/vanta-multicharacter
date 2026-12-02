// Character select / creation NUI (Vanta UI). Plain JS, no frameworks or CDNs.
// Protocol (unchanged from the Vue version):
//   messages in:  'ui', 'setupCharacters', 'setupCharInfo'
//   callbacks out: cDataPed, removeCharacter, selectCharacter, createNewCharacter, setupCharacters, removeBlur
(() => {
    "use strict";

    const $ = (s, el = document) => el.querySelector(s);
    const $$ = (s, el = document) => [...el.querySelectorAll(s)];
    const PREVIEW = typeof window.GetParentResourceName === "undefined";

    // ── Layout: everything is sized for 1080p; scale it to the real screen ──
    const root = $("#app");
    function fit() {
        root.style.zoom = window.innerHeight / 1080;
    }
    window.addEventListener("resize", fit);
    fit();

    // ── Helpers ──
    const dollar = Intl.NumberFormat("en-US");
    const money = (n) => "$" + dollar.format(Number(n) || 0);
    const esc = (v) =>
        String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const t = (key, params) => (params ? translationManager.formatTranslation(key, params) : translationManager.translate(key));
    const localToday = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().substr(0, 10);

    function post(name, body) {
        if (PREVIEW) return previewPost(name, body);
        return fetch(`https://${GetParentResourceName()}/${name}`, {
            method: "POST",
            headers: { "Content-Type": "application/json; charset=UTF-8" },
            body: JSON.stringify(body === undefined ? {} : body),
        }).catch(() => {});
    }

    // ── State ──
    const state = {
        characters: [], // indexed by cid (slots are 1-based)
        chardata: {},
        characterAmount: 0,
        selectedCharacter: -1,
        allowDelete: false,
        customNationality: false,
        nationalities: [],
        register: { date: localToday(), firstname: "", lastname: "", nationality: "", gender: undefined },
    };
    window.EnableDeleteButton = false;

    const views = { loading: $("#loading"), characters: $("#characters"), register: $("#register"), delete: $("#deleteDialog") };
    function show(name, on) {
        views[name].hidden = !on;
    }

    // ── Static labels ──
    function applyLabels() {
        $("#charsTitle").textContent = t("characters_header");
        $("#registerEyebrow").textContent = t("new_character");
        $("#registerTitle").textContent = t("chardel_header");
        $("#registerClose").innerHTML = icon("x");
        $("#registerClose").title = t("close");
        $("#lblFirstname").textContent = t("firstname");
        $("#lblLastname").textContent = t("lastname");
        $("#lblBirthdate").textContent = t("birthdate");
        $("#lblNationality").textContent = t("nationality");
        $("#lblGender").textContent = t("gender");
        $('#gender [data-gender="male"]').textContent = t("male");
        $('#gender [data-gender="female"]').textContent = t("female");
        $("#registerSubmit").textContent = t("create_button");
        $("#registerCancel").textContent = t("cancel");
        $("#deleteTitle").textContent = t("deletechar_header");
        $("#deleteText").textContent = t("deletechar_description");
        $("#deleteCancel").textContent = t("cancel");
        $("#deleteConfirm").innerHTML = icon("trash") + esc(t("confirm"));
        $(".mc-confirm__icon").innerHTML = icon("trash");
    }

    // ── Character list + details ──
    function renderCharacters() {
        const cards = [];
        let used = 0;
        for (let i = 1; i <= state.characterAmount; i++) {
            const c = state.characters[i];
            const sel = state.selectedCharacter == i ? " is-selected" : "";
            if (c) {
                used++;
                const ci = c.charinfo || {};
                const initials = (String(ci.firstname || "?").charAt(0) + String(ci.lastname || "").charAt(0)).toUpperCase();
                cards.push(`
                    <div class="v-card${sel}" data-slot="${i}" role="button" tabindex="0">
                        <div class="v-avatar">${esc(initials)}</div>
                        <div class="mc-meta"><b>${esc(ci.firstname)} ${esc(ci.lastname)}</b><small>${esc(c.job && c.job.label)}</small></div>
                        <div class="mc-money v-num">${money(((c.money && c.money.cash) || 0) + ((c.money && c.money.bank) || 0))}</div>
                    </div>`);
            } else {
                cards.push(`
                    <div class="v-card v-card--empty${sel}" data-slot="${i}" data-empty="1" role="button" tabindex="0">
                        <div class="v-avatar">${icon("plus")}</div>
                        <div class="mc-meta"><b>${esc(t("emptyslot"))}</b><small>${esc(t("create_new_character"))}</small></div>
                    </div>`);
            }
        }
        $("#charList").innerHTML = cards.join("");
        $("#slotSummary").textContent = t("slots_summary", { total: state.characterAmount, free: Math.max(0, state.characterAmount - used) });
        renderDetails();
    }

    function renderDetails() {
        const box = $("#details");
        const c = state.characters[state.selectedCharacter];
        if (!c) {
            box.innerHTML = `
                <div><div class="v-eyebrow">${esc(t("charinfo_header"))}</div></div>
                <div class="mc-hint">${esc(t("charinfo_description"))}</div>`;
            return;
        }
        const ci = c.charinfo || {};
        const job = c.job || {};
        const grade = job.grade && typeof job.grade === "object" ? job.grade.name : undefined;
        box.innerHTML = `
            <div>
                <div class="v-eyebrow">${esc(t("citizen"))} <span class="v-num">${esc(c.citizenid)}</span></div>
                <div class="mc-details__name">${esc(ci.firstname)} ${esc(ci.lastname)}</div>
                <div class="mc-chips">
                    ${job.label ? `<span class="v-chip v-chip--accent">${esc(job.label)}</span>` : ""}
                    ${grade ? `<span class="v-chip">${esc(grade)}</span>` : ""}
                </div>
            </div>
            <div class="mc-facts">
                <div class="mc-fact"><span>${esc(t("cash"))}</span><b class="v-num">${money(c.money && c.money.cash)}</b></div>
                <div class="mc-fact"><span>${esc(t("bank"))}</span><b class="v-num">${money(c.money && c.money.bank)}</b></div>
                <div class="mc-fact"><span>${esc(t("birthdate"))}</span><b class="v-num">${esc(ci.birthdate)}</b></div>
                <div class="mc-fact"><span>${esc(t("nationality"))}</span><b>${esc(ci.nationality)}</b></div>
            </div>
            <div class="mc-actions"${state.allowDelete ? "" : ' style="grid-template-columns:1fr"'}>
                <button class="v-btn v-btn--primary v-btn--lg" type="button" data-action="play">${icon("play")}${esc(t("play_as", { name: ci.firstname || "" }))}</button>
                ${state.allowDelete ? `<button class="v-btn v-btn--danger v-btn--lg" type="button" data-action="delete" title="${esc(t("delete_button"))}">${icon("trash")}</button>` : ""}
            </div>`;
    }

    // ── Actions (same behaviour as the old Vue methods) ──
    function clickCharacter(idx) {
        state.selectedCharacter = idx;
        if (state.characters[idx] !== undefined) {
            post("cDataPed", { cData: state.characters[idx] });
            renderCharacters();
        } else {
            post("cDataPed", {});
            renderCharacters();
            openRegister(); // empty slot: go straight to the registration form
        }
    }

    function playCharacter() {
        if (state.selectedCharacter === -1) return;
        const data = state.characters[state.selectedCharacter];
        if (data !== undefined) {
            post("selectCharacter", { cData: data });
            setTimeout(() => show("characters", false), 500);
        } else {
            openRegister();
        }
    }

    function prepareDelete() {
        show("characters", false);
        show("delete", true);
        $("#deleteCancel").focus();
    }
    function cancelDelete() {
        show("delete", false);
        show("characters", true);
    }
    function deleteCharacter() {
        if (views.delete.hidden) return;
        const c = state.characters[state.selectedCharacter];
        show("delete", false);
        if (c) post("removeCharacter", { citizenid: c.citizenid });
        setTimeout(() => show("characters", true), 500);
    }

    // ── Registration ──
    const inputs = { firstname: $("#firstname"), lastname: $("#lastname"), date: $("#birthdate"), nationality: $("#nationality") };

    function openRegister() {
        state.register = { date: localToday(), firstname: "", lastname: "", nationality: "", gender: undefined };
        inputs.firstname.value = "";
        inputs.lastname.value = "";
        inputs.date.value = state.register.date;
        inputs.date.max = localToday();
        inputs.nationality.value = "";
        setupNationality();
        renderGender();
        clearErrors();
        show("characters", false);
        show("register", true);
        setTimeout(() => inputs.firstname.focus(), 50);
    }
    function cancelCreate() {
        closeCombo();
        show("register", false);
        show("characters", true);
    }

    function renderGender() {
        $$("#gender button").forEach((b) => b.setAttribute("aria-pressed", String(state.register.gender === t(b.dataset.gender))));
    }

    function clearErrors(field) {
        $$("#registerForm .v-field[data-field]").forEach((f) => {
            if (field && f.dataset.field !== field) return;
            f.classList.remove("is-invalid");
            $(".mc-error", f).textContent = "";
        });
    }
    function showError(field, message) {
        const f = $(`#registerForm .v-field[data-field="${field}"]`);
        if (!f) return;
        f.classList.add("is-invalid");
        $(".mc-error", f).textContent = t(message, { field: t(field) });
    }

    function createCharacter() {
        const r = state.register;
        r.firstname = inputs.firstname.value;
        r.lastname = inputs.lastname.value;
        r.date = inputs.date.value;
        if (useCountryList()) commitTypedCountry();
        else r.nationality = inputs.nationality.value;

        const values = { firstname: r.firstname, lastname: r.lastname, nationality: r.nationality, gender: r.gender, date: r.date };
        const result = characterValidator.validateCharacter(values);
        clearErrors();
        if (!result.isValid) {
            // Same rules as validation.js; show every failing field inline, not only the first one
            let first = null;
            for (const field of Object.keys(characterValidator.validators)) {
                const res = characterValidator.validateField(field, values[field]);
                if (!res.isValid) {
                    showError(res.field, res.message);
                    first = first || res.field;
                }
            }
            const el = first && (inputs[first] || $("#gender button"));
            if (el) el.focus();
            return;
        }

        closeCombo();
        show("register", false);
        post("createNewCharacter", {
            firstname: r.firstname,
            lastname: r.lastname,
            nationality: r.nationality,
            birthdate: r.date,
            gender: r.gender,
            cid: state.selectedCharacter,
        });
        setTimeout(() => show("characters", false), 500);
    }

    // ── Nationality: searchable country list, or free text ──
    const natList = $("#natList");
    // The list lives on <body> and is placed under the input with position: fixed, so the form card can't
    // clip it and later fields (gender, buttons) can't draw over it.
    document.body.appendChild(natList);
    let natMatches = [];
    let natActive = -1;

    function placeCombo() {
        if (natList.hidden) return;
        const r = inputs.nationality.getBoundingClientRect();
        const below = window.innerHeight - r.bottom - 12;
        const above = r.top - 12;
        const up = below < 180 && above > below; // not enough room below: open upwards
        const room = Math.max(120, Math.min(260, (up ? above : below) - 6));
        natList.style.left = `${r.left}px`;
        natList.style.width = `${r.width}px`;
        natList.style.maxHeight = `${room}px`;
        if (up) {
            natList.style.top = "";
            natList.style.bottom = `${window.innerHeight - r.top + 6}px`;
        } else {
            natList.style.bottom = "";
            natList.style.top = `${r.bottom + 6}px`;
        }
    }
    window.addEventListener("resize", placeCombo);
    window.addEventListener("scroll", placeCombo, true); // any scrolling container moves the input
    const useCountryList = () => !state.customNationality && Array.isArray(state.nationalities) && state.nationalities.length > 0;

    function setupNationality() {
        inputs.nationality.placeholder = useCountryList() ? t("nationality_search") : t("nationality");
        inputs.nationality.setAttribute("role", useCountryList() ? "combobox" : "textbox");
        inputs.nationality.setAttribute("aria-expanded", "false");
        closeCombo();
    }
    function openCombo() {
        if (!useCountryList()) return;
        const q = inputs.nationality.value.trim().toLowerCase();
        const all = state.nationalities.map(String);
        natMatches = q && q !== state.register.nationality.toLowerCase() ? all.filter((c) => c.toLowerCase().includes(q)) : all;
        natActive = Math.max(0, natMatches.indexOf(state.register.nationality));
        natList.innerHTML = natMatches.length
            ? natMatches
                  .map(
                      (c, i) =>
                          `<div class="mc-combo__opt${i === natActive ? " is-active" : ""}" role="option" data-i="${i}" aria-selected="${c === state.register.nationality}">${esc(c)}</div>`
                  )
                  .join("")
            : `<div class="mc-combo__empty">${esc(t("no_results"))}</div>`;
        natList.hidden = false;
        placeCombo();
        inputs.nationality.setAttribute("aria-expanded", "true");
        scrollActive();
    }
    function closeCombo() {
        natList.hidden = true;
        inputs.nationality.setAttribute("aria-expanded", "false");
    }
    function scrollActive() {
        const el = natList.children[natActive];
        if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
    }
    function pickCountry(c) {
        state.register.nationality = c;
        inputs.nationality.value = c;
        clearErrors("nationality");
        closeCombo();
    }
    // Typed text counts only if it names a country in the list; otherwise go back to the last pick
    function commitTypedCountry() {
        const typed = inputs.nationality.value.trim().toLowerCase();
        const hit = typed ? state.nationalities.map(String).find((c) => c.toLowerCase() === typed) : undefined;
        if (hit) state.register.nationality = hit;
        else if (!typed) state.register.nationality = "";
        inputs.nationality.value = state.register.nationality;
    }

    inputs.nationality.addEventListener("focus", openCombo);
    inputs.nationality.addEventListener("input", () => {
        if (!useCountryList()) return clearErrors("nationality");
        openCombo();
    });
    inputs.nationality.addEventListener("blur", () => {
        if (!useCountryList()) return;
        commitTypedCountry();
        closeCombo();
    });
    inputs.nationality.addEventListener("keydown", (e) => {
        if (!useCountryList()) return;
        if (natList.hidden && (e.key === "ArrowDown" || e.key === "ArrowUp")) return openCombo();
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!natMatches.length) return;
            natActive = (natActive + (e.key === "ArrowDown" ? 1 : -1) + natMatches.length) % natMatches.length;
            $$(".mc-combo__opt", natList).forEach((o, i) => o.classList.toggle("is-active", i === natActive));
            scrollActive();
        } else if (e.key === "Enter") {
            if (!natList.hidden) {
                e.preventDefault();
                if (natMatches[natActive] !== undefined) pickCountry(natMatches[natActive]);
            }
        } else if (e.key === "Escape") {
            if (!natList.hidden) {
                e.stopPropagation();
                commitTypedCountry();
                closeCombo();
            }
        }
    });
    natList.addEventListener("mousedown", (e) => {
        e.preventDefault(); // keep focus in the input
        const opt = e.target.closest(".mc-combo__opt");
        if (opt) pickCountry(natMatches[+opt.dataset.i]);
    });

    // ── Events ──
    $("#charList").addEventListener("click", (e) => {
        const card = e.target.closest(".v-card");
        if (card) clickCharacter(+card.dataset.slot);
    });
    $("#charList").addEventListener("keydown", (e) => {
        const card = e.target.closest(".v-card");
        if (card && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            clickCharacter(+card.dataset.slot);
        }
    });
    $("#details").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-action]");
        if (!btn) return;
        if (btn.dataset.action === "play") playCharacter();
        else if (btn.dataset.action === "delete" && state.allowDelete) prepareDelete();
    });
    $("#deleteCancel").addEventListener("click", cancelDelete);
    $("#deleteConfirm").addEventListener("click", deleteCharacter);
    $("#registerClose").addEventListener("click", cancelCreate);
    $("#registerCancel").addEventListener("click", cancelCreate);
    $("#registerForm").addEventListener("submit", (e) => {
        e.preventDefault();
        createCharacter();
    });
    $("#gender").addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        state.register.gender = t(b.dataset.gender); // the translated label, as before; client.lua converts it
        renderGender();
        clearErrors("gender");
    });
    ["firstname", "lastname"].forEach((k) => inputs[k].addEventListener("input", () => clearErrors(k)));
    inputs.date.addEventListener("input", () => clearErrors("date"));

    // ── Messages from the game ──
    initializeValidator();
    let loadingProgress = 0;
    let loadingDots = 0;
    window.addEventListener("message", (event) => {
        const data = event.data || {};
        switch (data.action) {
            case "ui":
                state.customNationality = data.customNationality;
                translationManager.setTranslations(data.translations);
                state.nationalities = data.countries;
                state.characterAmount = data.nChar;
                state.selectedCharacter = -1;
                state.allowDelete = data.enableDeleteButton;
                window.EnableDeleteButton = data.enableDeleteButton;
                applyLabels();
                closeCombo();
                show("register", false);
                show("delete", false);
                show("characters", false);
                renderCharacters();

                if (data.toggle) {
                    show("loading", true);
                    $("#loadingText").textContent = t("retrieving_playerdata");
                    const dotsInterval = setInterval(() => {
                        loadingDots++;
                        loadingProgress++;
                        if (loadingProgress == 3) $("#loadingText").textContent = t("validating_playerdata");
                        if (loadingProgress == 4) $("#loadingText").textContent = t("retrieving_characters");
                        if (loadingProgress == 6) $("#loadingText").textContent = t("validating_characters");
                        if (loadingDots == 4) loadingDots = 0;
                    }, 500);

                    setTimeout(() => {
                        post("setupCharacters");
                        setTimeout(() => {
                            clearInterval(dotsInterval);
                            loadingProgress = 0;
                            $("#loadingText").textContent = t("retrieving_playerdata");
                            show("loading", false);
                            show("characters", true);
                            post("removeBlur");
                        }, 2000);
                    }, 2000);
                }
                break;
            case "setupCharacters": {
                const newChars = [];
                const list = data.characters || [];
                for (let i = 0; i < list.length; i++) newChars[list[i].cid] = list[i];
                state.characters = newChars;
                renderCharacters();
                break;
            }
            case "setupCharInfo":
                state.chardata = data.chardata;
                break;
        }
    });

    // ── Browser preview (no game): sample data and logged callbacks ──
    function previewPost(name, body) {
        console.log("[preview] POST", name, body);
        if (name === "setupCharacters") {
            setTimeout(() => window.postMessage({ action: "setupCharacters", characters: SAMPLE_CHARACTERS }, "*"), 200);
        } else if (name === "removeCharacter") {
            const i = SAMPLE_CHARACTERS.findIndex((c) => c.citizenid === body.citizenid);
            if (i >= 0) SAMPLE_CHARACTERS.splice(i, 1);
            setTimeout(openPreview, 300); // the client re-opens the menu after a delete
        } else if (name === "selectCharacter" || name === "createNewCharacter") {
            setTimeout(openPreview, 1500); // in game the menu closes; reopen so the preview stays usable
        }
        return Promise.resolve();
    }
    const SAMPLE_CHARACTERS = [
        {
            citizenid: "ABC12345", cid: 1,
            charinfo: { firstname: "Jane", lastname: "Doe", birthdate: "1995-04-12", nationality: "United States", gender: 1 },
            money: { cash: 1240, bank: 48210 },
            job: { label: "Police Officer", grade: { name: "Sergeant" } },
        },
        {
            citizenid: "XKQ88310", cid: 2,
            charinfo: { firstname: "Marcus", lastname: "Reyes", birthdate: "1989-11-03", nationality: "Mexico", gender: 0 },
            money: { cash: 320, bank: 9950 },
            job: { label: "Mechanic", grade: { name: "Lead" } },
        },
        {
            citizenid: "TRV40021", cid: 4,
            charinfo: { firstname: "Lena", lastname: "Voss", birthdate: "2001-07-21", nationality: "Germany", gender: 1 },
            money: { cash: 50, bank: 610 },
            job: { label: "Unemployed", grade: { name: "Freelancer" } },
        },
    ];
    const SAMPLE_COUNTRIES = ["Australia", "Brazil", "Canada", "France", "Germany", "India", "Ireland", "Italy", "Japan", "Mexico",
        "Netherlands", "Norway", "Poland", "Spain", "Sweden", "United Kingdom", "United States"];
    function openPreview() {
        window.postMessage({
            action: "ui",
            customNationality: false,
            toggle: true,
            nChar: 5,
            enableDeleteButton: true,
            translations: {
                characters_header: "My Characters", emptyslot: "Empty Slot", play_button: "Play", create_button: "Create Character",
                delete_button: "Delete Character", charinfo_header: "Character Information",
                charinfo_description: "Select a character slot to see all information about your character.",
                male: "Male", female: "Female", firstname: "First Name", lastname: "Last Name", nationality: "Nationality",
                gender: "Gender", birthdate: "Birthdate", cash: "Cash", bank: "Bank", chardel_header: "Character Registration",
                deletechar_header: "Delete Character", deletechar_description: "Are You Sure You Want To Delete Your Character?",
                cancel: "Cancel", confirm: "Confirm", retrieving_playerdata: "Retrieving player data",
                validating_playerdata: "Validating player data", retrieving_characters: "Retrieving characters",
                validating_characters: "Validating characters", ran_into_issue: "We ran into an issue",
                profanity: "It seems like you are trying to use some type of profanity / bad words in your name or nationality!",
                forgotten_field: "It seems like you have forgotten to input one or multiple of the fields!",
            },
            countries: SAMPLE_COUNTRIES,
        }, "*");
    }
    if (PREVIEW) {
        document.body.classList.add("is-preview");
        openPreview();
    }
})();

// Accent colour: in game, ask the resource for Config.UI.Accent from vanta-core
if (typeof window.GetParentResourceName === 'function') {
    fetch('https://' + GetParentResourceName() + '/vantaAccent', { method: 'POST', body: '{}' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
            if (d && typeof d.accent === 'string' && /^#[0-9a-f]{3,8}$/i.test(d.accent)) {
                document.documentElement.style.setProperty('--v-accent', d.accent);
            }
        })
        .catch(function () { /* keep the default accent */ });
}
