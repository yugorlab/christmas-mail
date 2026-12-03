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
    const previewNotice = document.getElementById("preview-notice");

    const editButton = document.getElementById("edit-letter");
    const sendButton = document.getElementById("send-letter");
    const sendStatus = document.getElementById("send-status");
    const honeypotInput = document.getElementById("website");


    // 2. CHECK ELEMENTS

    if (
        !form ||
        !honeypotInput ||
        !nicknameInput ||
        !anonymousCheckbox ||
        !messageInput ||
        !characterCount ||
        !preview ||
        !previewMessage ||
        !previewNickname ||
        !previewNotice ||
        !editButton ||
        !sendButton ||
        !sendStatus
    ) {
        console.error("Christmas Mail: Required elements not found.");
        return;
    }


    // 3. CHARACTER COUNTER

    function updateCharacterCount() {
        characterCount.textContent =
            Array.from(messageInput.value).length;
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


    // 5. FORM SUBMISSION — PREVIEW

    form.addEventListener("submit", (event) => {

        event.preventDefault();

        const message = messageInput.value.trim();
        const nickname = nicknameInput.value.trim();

        const isAnonymous = anonymousCheckbox.checked;


        // Validate message.

        if (!message) {
            messageInput.setCustomValidity(
                "Пожалуйста, напиши несколько слов."
            );

            messageInput.reportValidity();
            return;
        }

        messageInput.setCustomValidity("");


        // Prepare preview.

        previewMessage.textContent = message;

        if (isAnonymous) {
            previewNickname.textContent = "Анонимный отправитель";
        } else {
            previewNickname.textContent = nickname || "Без подписи";
        }


        // Reset previous status.

        sendStatus.textContent = "";
        previewNotice.textContent =
            "Это только предварительный просмотр. Письмо пока не отправлено.";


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

        sendStatus.textContent = "";

        form.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    });


    // 7. SEND LETTER TO API

    sendButton.addEventListener("click", async () => {

        const payload = {
            nickname: nicknameInput.value.trim(),
            isAnonymous: anonymousCheckbox.checked,
            message: messageInput.value.trim(),
            website: honeypotInput.value
        };

        const originalButtonHTML = sendButton.innerHTML;

        sendButton.disabled = true;
        sendButton.textContent = "Отправляем…";

        sendStatus.textContent = "Пожалуйста, подожди немного.";


        try {

            const response = await fetch("/api/letters", {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(payload)
            });


            // Read server response.

            let result = {};

            try {
                result = await response.json();
            } catch {
                throw new Error(
                    "Сервер вернул некорректный ответ."
                );
            }


            if (!response.ok || result.ok !== true) {
                throw new Error(
                    result.error ||
                    "Не удалось отправить письмо. Попробуй позже."
                );
            }


            // 8. SUCCESS

            previewNotice.textContent =
                "Письмо отправлено на проверку модерации. " +
                "Оно появится на стене после одобрения.";

            sendStatus.textContent = "";

            sendButton.classList.add("hidden");
            editButton.classList.add("hidden");

        } catch (error) {

            // 9. ERROR

            console.error(
                "Christmas Mail: Failed to send letter.",
                error
            );

            sendStatus.textContent =
                error.message ||
                "Произошла ошибка. Попробуй отправить письмо ещё раз.";

        } finally {

            sendButton.disabled = false;

            if (!sendButton.classList.contains("hidden")) {
                sendButton.innerHTML = originalButtonHTML;
            }

        }

    });

});
