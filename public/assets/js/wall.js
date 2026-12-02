
/* =========================================
   CHRISTMAS MAIL
   Christmas Wall Logic
   YugorLAB × Kyodo
========================================= */


document.addEventListener("DOMContentLoaded", () => {

    // 1. ELEMENTS

    const wallBoard = document.getElementById("wall-board");
    const emptyState = document.getElementById("wall-empty");

    if (!wallBoard || !emptyState) {
        console.error("Christmas Mail: Wall elements not found.");
        return;
    }

    const emptyTitle = emptyState.querySelector("h2");
    const emptyMessage = emptyState.querySelector("p");

    const originalTitle = emptyTitle.textContent;
    const originalMessage = emptyMessage.textContent;


    // 2. EMPTY STATE

    function showEmptyState(title, message) {
        emptyState.hidden = false;

        emptyTitle.textContent = title;
        emptyMessage.textContent = message;
    }


    // 3. DATE FORMATTING

    function formatDate(value) {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "";
        }

        return new Intl.DateTimeFormat("ru-RU", {
            day: "numeric",
            month: "long",
            year: "numeric"
        }).format(date);
    }


    // 4. CREATE LETTER CARD

    function createLetterCard(letter) {

        const card = document.createElement("article");
        card.className = "letter-card";

        card.dataset.letterId = letter.id;


        // Card header.

        const header = document.createElement("div");
        header.className = "letter-card-header";

        const stamp = document.createElement("span");
        stamp.className = "letter-card-stamp";
        stamp.textContent = "✦";

        const label = document.createElement("span");
        label.className = "letter-card-label";
        label.textContent = "CHRISTMAS MAIL";

        header.append(stamp, label);


        // Message.

        const message = document.createElement("p");
        message.className = "letter-card-message";
        message.textContent = letter.message;


        // Signature.

        const footer = document.createElement("div");
        footer.className = "letter-card-footer";

        const nickname = document.createElement("span");
        nickname.className = "letter-card-nickname";

        nickname.textContent = letter.isAnonymous
            ? "Анонимный отправитель"
            : (letter.nickname || "Без подписи");


        // Date.

        const date = document.createElement("time");
        date.className = "letter-card-date";

        const formattedDate = formatDate(letter.createdAt);

        date.textContent = formattedDate;

        if (formattedDate) {
            date.dateTime = letter.createdAt;
        }

        footer.append(nickname, date);


        // Assemble card.

        card.append(header, message, footer);

        return card;
    }


    // 5. LOAD APPROVED LETTERS

    async function loadLetters() {

        showEmptyState(
            "Почтальон в пути...",
            "Загружаем письма. Пожалуйста, подожди немного."
        );

        try {

            const response = await fetch("/api/letters", {
                method: "GET",
                headers: {
                    "Accept": "application/json"
                },
                cache: "no-store"
            });


            // Read response.

            let result = {};

            try {
                result = await response.json();
            } catch {
                throw new Error("Сервер вернул некорректный ответ.");
            }


            if (!response.ok || result.ok !== true) {
                throw new Error(
                    result.error || "Не удалось загрузить письма."
                );
            }


            // Check letters.

            if (!Array.isArray(result.letters)) {
                throw new Error("Получен некорректный список писем.");
            }


            // Empty wall.

            if (result.letters.length === 0) {

                showEmptyState(
                    originalTitle,
                    originalMessage
                );

                return;
            }


            // Display letters.

            const fragment = document.createDocumentFragment();

            result.letters.forEach(letter => {

                if (
                    !letter ||
                    typeof letter.message !== "string"
                ) {
                    return;
                }

                fragment.appendChild(
                    createLetterCard(letter)
                );

            });


            if (fragment.childElementCount === 0) {
                showEmptyState(
                    originalTitle,
                    originalMessage
                );

                return;
            }


            emptyState.hidden = true;
            wallBoard.appendChild(fragment);


        } catch (error) {

            console.error(
                "Christmas Mail: Failed to load letters.",
                error
            );

            showEmptyState(
                "Почта временно недоступна",
                "Не получилось загрузить письма. Попробуй обновить страницу немного позже."
            );

        }

    }


    // 6. INITIALIZE

    loadLetters();

});
