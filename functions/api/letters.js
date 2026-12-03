/* =========================================
   CHRISTMAS MAIL
   Letters API — POST
   YugorLAB × Kyodo
========================================= */


function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store"
        }
    });
}

async function checkRateLimit(request, env) {
    const ip = request.headers.get("CF-Connecting-IP");

    // Without Cloudflare's client IP, we cannot apply the limit safely.
    if (!ip) {
        return {
            allowed: false,
            unavailable: true
        };
    }

    // Hash the IP instead of storing the original address.
    const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(ip)
    );

    const ipHash = Array.from(new Uint8Array(digest))
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("");

    const now = Math.floor(Date.now() / 1000);

    // Remove old records to prevent the table from growing indefinitely.
    await env.DB.prepare(`
        DELETE FROM rate_limits
        WHERE window_start < ? - 86400
    `).bind(now).run();

    // Atomically create or update the counter.
    const result = await env.DB.prepare(`
        INSERT INTO rate_limits (
            ip_hash,
            window_start,
            request_count
        )
        VALUES (?, ?, 1)

        ON CONFLICT(ip_hash) DO UPDATE SET

            window_start = CASE
                WHEN rate_limits.window_start <= ? - 600
                THEN ?
                ELSE rate_limits.window_start
            END,

            request_count = CASE
                WHEN rate_limits.window_start <= ? - 600
                THEN 1
                WHEN rate_limits.request_count < 5
                THEN rate_limits.request_count + 1
                ELSE 5
            END

        RETURNING request_count, window_start
    `).bind(
        ipHash,
        now,
        now,
        now,
        now
    ).first();

    const retryAfter = Math.max(
        1,
        600 - (now - result.window_start)
    );

    return {
        allowed: result.request_count <= 5,
        retryAfter
    };
}

export async function onRequestPost({ request, env }) {

       // 1. CHECK REQUEST ORIGIN

    const origin = request.headers.get("Origin");
    const expectedOrigin = new URL(request.url).origin;

    if (!origin || origin !== expectedOrigin) {
        return jsonResponse({
            error: "Источник запроса не разрешён."
        }, 403);
    }
   
    // 1.1. CHECK REQUEST ORIGIN

    const origin = request.headers.get("Origin");
    const expectedOrigin = new URL(request.url).origin;

    if (!origin || origin !== expectedOrigin) {
        return jsonResponse({
            error: "Источник запроса не разрешён."
        }, 403);
    }


    // 1.2. CHECK CONTENT TYPE

   const contentType = request.headers.get("Content-Type") || "";
   const mediaType = contentType
        .split(";")[0]
        .trim()
        .toLowerCase();

    if (mediaType !== "application/json") {
        return jsonResponse({
            error: "Ожидается JSON."
        }, 415);
    }


    // 2. CHECK REQUEST SIZE

    const rawBody = await request.text();

    const bodySize = new TextEncoder().encode(rawBody).length;

    if (bodySize > 8192) {
        return jsonResponse({
            error: "Размер запроса слишком большой."
        }, 413);
    }


    // 3. PARSE JSON

    let data;

    try {
        data = JSON.parse(rawBody);
    } catch {
        return jsonResponse({
            error: "Некорректный формат данных."
        }, 400);
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
        return jsonResponse({
            error: "Некорректные данные письма."
        }, 400);
    }

    // 3.1. HONEYPOT CHECK
    if (
       data.website !== undefined &&
       typeof data.website !== "string"
    ) {
       return jsonResponse({
          error: "Некорректные данные."
       }, 400);
    }
  
  if (data.website && data.website.trim()) {
    return jsonResponse({
        error: "Некорректные данные."
    }, 400);
  }


    // 4. VALIDATE MESSAGE

    if (typeof data.message !== "string") {
        return jsonResponse({
            error: "Текст письма обязателен."
        }, 400);
    }

    const message = data.message.trim();

    const messageLength = Array.from(message).length;

    if (messageLength < 1 || messageLength > 600) {
        return jsonResponse({
            error: "Текст должен содержать от 1 до 600 символов."
        }, 400);
    }


    // 5. VALIDATE ANONYMOUS MODE

    if (
        data.isAnonymous !== undefined &&
        typeof data.isAnonymous !== "boolean"
    ) {
        return jsonResponse({
            error: "Некорректное значение анонимности."
        }, 400);
    }

    const isAnonymous = data.isAnonymous === true;


    // 6. VALIDATE NICKNAME

    let nickname = null;

    if (!isAnonymous) {

        if (
            data.nickname !== undefined &&
            typeof data.nickname !== "string"
        ) {
            return jsonResponse({
                error: "Некорректный псевдоним."
            }, 400);
        }

        nickname = (data.nickname || "").trim();

        if (Array.from(nickname).length > 40) {
            return jsonResponse({
                error: "Псевдоним не должен превышать 40 символов."
            }, 400);
        }

        if (!nickname) {
            nickname = null;
        }
    }


    // 7. CHECK DATABASE

    if (!env.DB) {
        console.error("Christmas Mail: D1 database binding is missing.");

        return jsonResponse({
            error: "Сервис временно недоступен."
        }, 503);
    }

   // CHECK RATE LIMIT

    let rateLimit;
   
   try {
      rateLimit = await checkRateLimit(request, env);
   } catch (error) {
      console.error(
        "Christmas Mail: Rate limit check failed.",
        error
    );

    return jsonResponse({
        error: "Не удалось проверить частоту отправки."
    }, 503);
   }

       if (rateLimit.unavailable) {
        return jsonResponse({
            error: "Не удалось определить источник запроса."
        }, 503);
       }

    if (!rateLimit.allowed) {
        return new Response(
            JSON.stringify({
                error: "Слишком много писем. Попробуйте немного позже."
            }),
            {
                status: 429,
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    "Cache-Control": "no-store",
                    "Retry-After": String(rateLimit.retryAfter)
                }
            }
        );
    }

    // 8. SAVE LETTER

    const id = crypto.randomUUID();

    try {

        await env.DB.prepare(`
            INSERT INTO letters (
                id,
                nickname,
                message,
                is_anonymous,
                status
            )
            VALUES (?, ?, ?, ?, 'pending')
        `)
            .bind(
                id,
                nickname,
                message,
                isAnonymous ? 1 : 0
            )
            .run();


        // 9. SUCCESS

        return jsonResponse({
            ok: true,
            id,
            message: "Письмо отправлено на проверку модерации."
        }, 201);

    } catch (error) {

        console.error("Christmas Mail: Failed to save letter.", error);

        return jsonResponse({
            error: "Не удалось сохранить письмо. Попробуй позже."
        }, 500);

    }

}

/* =========================================
   LETTERS API — GET
   Public Approved Letters
   YugorLAB × Kyodo
========================================= */


export async function onRequestGet({ env }) {

    // 1. CHECK DATABASE

    if (!env.DB) {
        console.error("Christmas Mail: D1 database binding is missing.");

        return jsonResponse({
            error: "Сервис временно недоступен."
        }, 503);
    }


    // 2. GET APPROVED LETTERS

    try {

        const result = await env.DB.prepare(`
            SELECT
                id,
                nickname,
                message,
                is_anonymous,
                created_at
            FROM letters
            WHERE status = 'approved'
            ORDER BY created_at DESC
            LIMIT 100
        `).all();


        // 3. PREPARE PUBLIC DATA

        const letters = (result.results || []).map(letter => ({
            id: letter.id,
            nickname: letter.is_anonymous
                ? null
                : letter.nickname,
            message: letter.message,
            isAnonymous: Boolean(letter.is_anonymous),
            createdAt: letter.created_at
        }));


        // 4. SUCCESS

        return jsonResponse({
            ok: true,
            letters
        });

    } catch (error) {

        console.error(
            "Christmas Mail: Failed to load letters.",
            error
        );

        return jsonResponse({
            error: "Не удалось загрузить письма."
        }, 500);

    }

}
