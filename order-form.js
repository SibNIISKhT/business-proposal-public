// Форма заявки в панели (cart.js): контакты, местонахождение, НДС, реквизиты файлом или вручную,
// подписант. Состав полей — по переписке с отделом коммерциализации.
// Отправки пока нет: сайт статический. submitOrder() собирает данные и показывает заглушку;
// когда появится приёмник заявок, достаточно добавить fetch туда.
(() => {
  const DRAFT_KEY = "catalog-order-draft-v1";
  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  const FILE_TYPES = [".pdf", ".doc", ".docx", ".jpg", ".jpeg", ".png"];

  const panel = document.querySelector(".cart-panel");
  const form = panel.querySelector(".order-form");
  const done = panel.querySelector(".order-done");
  const formError = form.querySelector(".order-error");
  let triedSubmit = false;

  const digits = (value) => value.replace(/\D/g, "");

  // Контрольное число ИНН: 10 цифр у юрлица, 12 у ИП и физлица.
  function isValidInn(inn) {
    const n = [...inn].map(Number);
    const check = (weights) => (weights.reduce((sum, w, i) => sum + w * n[i], 0) % 11) % 10;
    if (n.length === 10) return check([2, 4, 10, 3, 5, 9, 4, 6, 8]) === n[9];
    if (n.length === 12) {
      return check([7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) === n[10]
        && check([3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) === n[11];
    }
    return false;
  }

  // Контрольный ключ счёта по БИК (ЦБ РФ): для р/с — последние три цифры БИК,
  // для к/с — «0» и пятая-шестая цифры БИК.
  function isValidAccount(prefix, account) {
    const weights = [7, 1, 3];
    const sum = [...(prefix + account)].reduce((acc, d, i) => acc + (Number(d) * weights[i % 3]) % 10, 0);
    return sum % 10 === 0;
  }

  const bikValue = () => digits(form.elements.bik.value);

  // Проверки сверх нативных: возвращают текст ошибки или "".
  const checks = {
    phone: (v) => (digits(v).length >= 10 ? "" : "Укажите телефон полностью, с кодом города или оператора"),
    inn: (v) => {
      const inn = digits(v);
      if (inn.length !== 10 && inn.length !== 12) return "ИНН — 10 цифр у организации или 12 у ИП";
      return isValidInn(inn) ? "" : "Проверьте ИНН: не сходится контрольное число";
    },
    kpp: (v) => {
      const kpp = digits(v);
      const innLength = digits(form.elements.inn.value).length;
      if (!kpp) return innLength === 10 ? "У организации нужен КПП" : "";
      return kpp.length === 9 ? "" : "КПП — 9 цифр";
    },
    ogrn: (v) => ([13, 15].includes(digits(v).length) ? "" : "ОГРН — 13 цифр, ОГРНИП — 15"),
    bik: (v) => (/^04\d{7}$/.test(digits(v)) ? "" : "БИК — 9 цифр, начинается с 04"),
    corrAccount: (v) => {
      const account = digits(v);
      if (account.length !== 20) return "Корреспондентский счёт — 20 цифр";
      const bik = bikValue();
      if (bik.length !== 9) return "";
      return isValidAccount(`0${bik.slice(4, 6)}`, account) ? "" : "Счёт не сходится с БИК — проверьте цифры";
    },
    account: (v) => {
      const account = digits(v);
      if (account.length !== 20) return "Расчётный счёт — 20 цифр";
      const bik = bikValue();
      if (bik.length !== 9) return "";
      return isValidAccount(bik.slice(-3), account) ? "" : "Счёт не сходится с БИК — проверьте цифры";
    },
    file: (_, input) => {
      const file = input.files[0];
      if (!file) return "";
      const name = file.name.toLowerCase();
      if (!FILE_TYPES.some((type) => name.endsWith(type))) return "Подойдёт PDF, DOC, DOCX, JPG или PNG";
      return file.size <= MAX_FILE_BYTES ? "" : "Файл больше 10 МБ";
    },
  };

  function nativeMessage(input) {
    const { validity } = input;
    if (validity.valueMissing) {
      if (input.type === "radio") return "Выберите вариант";
      if (input.type === "checkbox") return "Нужно согласие, чтобы отправить заявку";
      if (input.type === "file") return "Приложите файл или выберите «Заполнить вручную»";
      return "Заполните поле";
    }
    if (validity.typeMismatch && input.type === "email") return "Проверьте адрес почты";
    if (validity.badInput) return "Проверьте значение";
    return "";
  }

  // Место для текста ошибки: внутри подписи поля, у радиокнопок и галочки — сразу после них.
  function errorSlot(input) {
    const field = input.closest(".field");
    const host = field ?? input.closest(".choice-row, .segmented, .choice");
    const existing = field ? field.querySelector(".field-error")
      : host.nextElementSibling?.classList.contains("field-error") ? host.nextElementSibling : null;
    if (existing) return existing;
    const slot = document.createElement("span");
    slot.className = "field-error";
    slot.id = `error-${input.name}`;
    if (field) field.append(slot);
    else host.after(slot);
    return slot;
  }

  function validateField(input) {
    const check = checks[input.dataset.check];
    // Пустые поля проверяет required; КПП обязателен не всегда, поэтому проверяется и пустым.
    const custom = check && (input.value || input.dataset.check === "kpp") ? check(input.value, input) : "";
    input.setCustomValidity(custom);
    const message = custom || nativeMessage(input);
    const group = input.type === "radio" ? [...form.elements[input.name]] : [input];
    const slot = errorSlot(input);
    slot.textContent = message;
    slot.hidden = !message;
    for (const item of group) {
      if (message) {
        item.setAttribute("aria-invalid", "true");
        item.setAttribute("aria-describedby", slot.id);
      } else {
        item.removeAttribute("aria-invalid");
        item.removeAttribute("aria-describedby");
      }
    }
    return !message;
  }

  // Поля, которые сейчас участвуют в заявке: видимые и не отключённые.
  function activeFields() {
    const seen = new Set();
    return [...form.elements].filter((el) => {
      if (!el.name || el.disabled || el.type === "submit") return false;
      if (el.type === "radio") {
        if (seen.has(el.name)) return false;
        seen.add(el.name);
      }
      return true;
    });
  }

  // Блоки data-show-when="имя=значение" видны только при нужном выборе.
  // Поля внутри скрытого блока отключаются: не проверяются и не попадают в заявку.
  function syncConditional() {
    for (const block of form.querySelectorAll("[data-show-when]")) {
      const [name, value] = block.dataset.showWhen.split("=");
      const visible = form.elements[name].value === value;
      block.hidden = !visible;
      for (const el of block.querySelectorAll("input, textarea, select")) el.disabled = !visible;
    }
  }

  function validateForm() {
    let firstInvalid = null;
    for (const input of activeFields()) {
      if (!validateField(input) && !firstInvalid) firstInvalid = input;
    }
    const items = window.catalogCart?.items() ?? [];
    if (!items.length) {
      formError.textContent = "Добавьте в заявку хотя бы одну партию.";
      formError.hidden = false;
      return null;
    }
    formError.hidden = !firstInvalid;
    formError.textContent = firstInvalid ? "Проверьте отмеченные поля." : "";
    firstInvalid?.focus();
    return firstInvalid ? null : items;
  }

  // Черновик: всё, кроме файла и согласия, хранится в этом браузере, чтобы не набирать заново.
  function saveDraft() {
    const draft = {};
    for (const el of form.elements) {
      if (!el.name || el.type === "file" || el.type === "checkbox" || el.type === "submit") continue;
      if (el.type === "radio") {
        if (el.checked) draft[el.name] = el.value;
      } else {
        draft[el.name] = el.value;
      }
    }
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Хранилище недоступно — черновик не сохраняется.
    }
  }

  function restoreDraft() {
    let draft;
    try {
      draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
    } catch {
      return;
    }
    if (!draft) return;
    for (const [name, value] of Object.entries(draft)) {
      const field = form.elements[name];
      if (!field || typeof value !== "string") continue;
      if (field instanceof RadioNodeList) {
        for (const radio of field) radio.checked = radio.value === value;
      } else if (field.type !== "file") {
        field.value = value;
      }
    }
  }

  function collectOrder(items) {
    const value = (name) => form.elements[name]?.disabled ? "" : (form.elements[name]?.value ?? "").trim();
    const card = form.elements.companyCard;
    const manual = value("requisites") === "manual";
    return {
      createdAt: new Date().toISOString(),
      items,
      totalRub: window.catalogCart.totalRub(),
      contact: { name: value("contactName"), phone: value("phone"), email: value("email") },
      location: value("location") === "tomsk" ? { tomskRegion: true } : { tomskRegion: false, region: value("region") },
      vat: value("vat") === "with",
      company: manual
        ? {
          mode: "manual", name: value("orgName"), inn: digits(value("inn")), kpp: digits(value("kpp")),
          ogrn: digits(value("ogrn")), legalAddress: value("legalAddress"), postalAddress: value("postalAddress"),
          bank: value("bank"), bik: digits(value("bik")), corrAccount: digits(value("corrAccount")),
          account: digits(value("account")),
        }
        : { mode: "file", file: card.files[0] ? { name: card.files[0].name, size: card.files[0].size, type: card.files[0].type } : null },
      signer: {
        name: value("signerName"),
        position: value("signerPosition"),
        basis: value("signerBasis"),
        ...(value("signerBasis") === "proxy" ? { proxyNumber: value("proxyNumber"), proxyDate: value("proxyDate") } : {}),
      },
      comment: value("comment"),
    };
  }

  // Заглушка отправки: здесь появится fetch на приёмник заявок (файл карточки — через FormData).
  async function submitOrder(order) {
    console.info("Заявка сформирована (отправка с сайта пока не подключена):", order);
  }

  function showDone(isDone) {
    form.hidden = isDone;
    done.hidden = !isDone;
    panel.querySelector(".cart-lots").hidden = isDone;
    if (isDone) done.querySelector(".order-title").focus();
  }

  form.addEventListener("change", (event) => {
    syncConditional();
    saveDraft();
    if (triedSubmit && event.target.name) validateField(event.target);
    // От ИНН зависит обязательность КПП, от БИК — проверка счетов.
    if (triedSubmit && ["inn", "bik"].includes(event.target.name)) {
      for (const name of ["kpp", "account", "corrAccount"]) {
        if (!form.elements[name].disabled) validateField(form.elements[name]);
      }
    }
  });
  form.addEventListener("input", (event) => {
    saveDraft();
    if (triedSubmit && event.target.getAttribute("aria-invalid") !== null) validateField(event.target);
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    triedSubmit = true;
    const items = validateForm();
    if (!items) return;
    await submitOrder(collectOrder(items));
    showDone(true);
  });
  done.querySelector(".order-back").addEventListener("click", () => {
    showDone(false);
    form.querySelector(".order-submit").focus();
  });
  panel.addEventListener("close", () => {
    if (!done.hidden) showDone(false);
  });

  restoreDraft();
  syncConditional();
})();
