document.addEventListener("DOMContentLoaded", () => {
    const pendingCount = document.getElementById("pending-count");
    const refreshButton = document.getElementById("refresh-letters");
    const statusMessage = document.getElementById("admin-status");
    const letterList = document.getElementById("admin-letter-list");
    const emptyState = document.getElementById("admin-empty");

    let isLoading = false;

    function setStatus(message, type = "") {
        statusMessage.textContent = message;
        statusMessage.className = "admin-status";

        if (type) {
            statusMessage.classList.add(`admin-status-${type}`);
        }
    }

    function updateCount() {
        const count = letterList.children.length;
        pendingCount.textContent = count;
    }

    function showEmptyState(show) {
        emptyState.hidden = !show;
        emptyState.classList.toggle("hidden", !show);
    }

    function formatDate(value) {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Дата неизвестна";
        }

        return new Intl.DateTimeFormat("ru-RU", {
            day: "numeric",
            month: "long",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        }).format(date);
    }

    async function readResponse(response) {
        const contentType = response.headers.get("content-type") || "";

        if (!contentType.includes("application/json")) {
            throw new Error(
                "Сервер вернул неожиданный ответ. Проверь вход через Cloudflare Access."
            );
        }

        const data = await response.json();

        if (!response.ok) {
            if (response.status === 403) {
                throw new Error(
                    "Нет доступа. Войди через Cloudflare Access и проверь разрешения."
                );
            }

            throw new Error(
                data.error || "Не удалось выполнить запрос."
            );
        }

        return data;
    }

    function createLetterCard(letter) {
        const card = document.createElement("article");
        card.className = "admin-letter";
        card.dataset.id = letter.id;

        const header = document.createElement("div");
        header.className = "admin-letter-header";

        const author = document.createElement("strong");
        author.className = "admin-letter-author";

        author.textContent = letter.isAnonymous
            ? "Анонимный отправитель"
            : letter.nickname || "Без подписи";

        const date = document.createElement("time");
        date.className = "admin-letter-date";
        date.textContent = formatDate(letter.createdAt);

        if (letter.createdAt) {
            date.dateTime = letter.createdAt;
        }

        header.append(author, date);

        const message = document.createElement("p");
        message.className = "admin-letter-message";
        message.textContent = letter.message;

        const footer = document.createElement("div");
        footer.className = "admin-letter-footer";

        const approveButton = document.createElement("button");
        approveButton.type = "button";
        approveButton.className =
            "admin-action admin-approve";
        approveButton.textContent = "Одобрить";

        const rejectButton = document.createElement("button");
        rejectButton.type = "button";
        rejectButton.className =
            "admin-action admin-reject";
        rejectButton.textContent = "Отклонить";

        approveButton.addEventListener("click", () => {
            moderateLetter(
                letter.id,
                "approved",
                card,
                approveButton,
                rejectButton
            );
        });

        rejectButton.addEventListener("click", () => {
            moderateLetter(
                letter.id,
                "rejected",
                card,
                approveButton,
                rejectButton
            );
        });

        footer.append(approveButton, rejectButton);
        card.append(header, message, footer);

        return card;
    }

    async function loadLetters() {
        if (isLoading) return;

        isLoading = true;
        refreshButton.disabled = true;
        refreshButton.textContent = "Обновляем…";

        setStatus("Загружаем почту…");
        showEmptyState(false);

        try {
            const response = await fetch("/api/admin/letters", {
                method: "GET",
                headers: {
                    "Accept": "application/json"
                },
                cache: "no-store"
            });

            const data = await readResponse(response);

            if (!Array.isArray(data.letters)) {
                throw new Error("Получен некорректный список писем.");
            }

            const fragment = document.createDocumentFragment();

            data.letters.forEach(letter => {
                fragment.appendChild(createLetterCard(letter));
            });

            letterList.replaceChildren(fragment);

            updateCount();
            showEmptyState(data.letters.length === 0);

            setStatus(
                data.letters.length
                    ? "Почта обновлена. Письма ожидают проверки."
                    : "Новых писем пока нет.",
                "success"
            );
        } catch (error) {
            console.error("Christmas Mail:", error);

            letterList.replaceChildren();
            updateCount();
            showEmptyState(false);

            setStatus(
                error.message || "Не удалось загрузить письма.",
                "error"
            );
        } finally {
            isLoading = false;
            refreshButton.disabled = false;
            refreshButton.textContent = "Обновить";
        }
    }

    async function moderateLetter(
        id,
        newStatus,
        card,
        approveButton,
        rejectButton
    ) {
        approveButton.disabled = true;
        rejectButton.disabled = true;

        const selectedButton =
            newStatus === "approved"
                ? approveButton
                : rejectButton;

        const originalText = selectedButton.textContent;
        selectedButton.textContent = "Сохраняем…";

        try {
            const response = await fetch("/api/admin/letters", {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },
                body: JSON.stringify({
                    id,
                    status: newStatus
                })
            });

            await readResponse(response);

            card.remove();
            updateCount();

            const approved = newStatus === "approved";

            setStatus(
                approved
                    ? "Письмо одобрено и появится на стене."
                    : "Письмо отклонено.",
                "success"
            );

            if (letterList.children.length === 0) {
                showEmptyState(true);
            }
        } catch (error) {
            console.error("Christmas Mail:", error);

            approveButton.disabled = false;
            rejectButton.disabled = false;
            selectedButton.textContent = originalText;

            setStatus(
                error.message || "Не удалось обработать письмо.",
                "error"
            );
        }
    }

    refreshButton.addEventListener("click", loadLetters);

    loadLetters();
});
