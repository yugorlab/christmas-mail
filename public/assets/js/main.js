/* =========================================
   CHRISTMAS MAIL
   Main Page Logic
   YugorLAB × Kyodo
========================================= */


document.addEventListener("DOMContentLoaded", () => {

    // 1. ELEMENTS

    const form = document.getElementById("letter-form");

    const nicknameInput = document.getElementById("nickname");
    const anonymousCheckbox = document.getElementById("anonymous");
    const messageInput = document.getElementById("message");

    const characterCount = document.getElementById("char-count");

    const preview = document.getElementById("letter-preview");
    const previewMessage = document.getElementById("preview-message");
    const previewNickname = document.getElementById("preview-nickname");

    const editButton = document.getElementById("edit-letter");


    // 2. CHECK ELEMENTS

    if (
        !form ||
        !nicknameInput ||
        !anonymousCheckbox ||
        !messageInput ||
        !characterCount ||
        !preview ||
        !previewMessage ||
        !previewNickname ||
        !editButton
    ) {
        console.error("Christmas Mail: Required elements not found.");
        return;
    }


    // 3. CHARACTER COUNTER

    function updateCharacterCount() {
        characterCount.textContent = messageInput.value.length;
    }

    messageInput.addEventListener("input", () => {
        updateCharacterCount();

        if (messageInput.value.trim()) {
            messageInput.setCustomValidity("");
        }
    });

    updateCharacterCount();


    // 4. ANONYMOUS MODE

    function updateAnonymousMode() {

        const isAnonymous = anonymousCheckbox.checked;

        nicknameInput.disabled = isAnonymous;

        if (isAnonymous) {
            nicknameInput.value = "";
        }
    }

    anonymousCheckbox.addEventListener(
        "change",
        updateAnonymousMode
    );

    updateAnonymousMode();


    // 5. FORM SUBMISSION

    form.addEventListener("submit", (event) => {

        event.preventDefault();

        const message = messageInput.value.trim();
        const nickname = nicknameInput.value.trim();

        const isAnonymous = anonymousCheckbox.checked;

        // Do not accept empty or whitespace-only messages.

        if (!message) {
            messageInput.setCustomValidity(
                "Пожалуйста, напиши несколько слов."
            );

            messageInput.reportValidity();
            return;
        }

        messageInput.setCustomValidity("");


        // Prepare preview content.

        previewMessage.textContent = message;

        if (isAnonymous) {
            previewNickname.textContent = "Анонимный отправитель";
        } else {
            previewNickname.textContent = nickname || "Без подписи";
        }


        // Show preview.

        form.classList.add("hidden");
        preview.classList.remove("hidden");

        preview.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

    });


    // 6. RETURN TO EDITING

    editButton.addEventListener("click", () => {

        preview.classList.add("hidden");
        form.classList.remove("hidden");

        form.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    });

});
