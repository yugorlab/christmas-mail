/* =========================================
   CHRISTMAS MAIL
   Admin Letters API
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


// =========================================
// 1. CLOUDFLARE ACCESS AUTHENTICATION
// =========================================

function decodeBase64Url(value) {
    const base64 = value
        .replace(/-/g, "+")
        .replace(/_/g, "/");

    const padded = base64.padEnd(
        Math.ceil(base64.length / 4) * 4,
        "="
    );

    return Uint8Array.from(
        atob(padded),
        character => character.charCodeAt(0)
    );
}


async function verifyAdmin(request, env) {

    const teamDomain = env.ACCESS_TEAM_DOMAIN;
    const audience = env.ACCESS_AUD;
    const allowedEmails = (env.ADMIN_EMAILS || "")
        .split(",")
        .map(email => email.trim().toLowerCase())
        .filter(Boolean);


    // Fail closed if configuration is missing.

    if (
        !teamDomain ||
        !audience ||
        allowedEmails.length === 0
    ) {
        return false;
    }


    const token = request.headers.get(
        "Cf-Access-Jwt-Assertion"
    );

    if (!token) {
        return false;
    }


    try {

        const parts = token.split(".");

        if (parts.length !== 3) {
            return false;
        }


        // Decode token.

        const header = JSON.parse(
            new TextDecoder().decode(
                decodeBase64Url(parts[0])
            )
        );

        const payload = JSON.parse(
            new TextDecoder().decode(
                decodeBase64Url(parts[1])
            )
        );


        if (
            header.alg !== "RS256" ||
            !header.kid
        ) {
            return false;
        }


        // Validate token claims.

        const issuer = `https://${teamDomain}`;

        const tokenAudiences = Array.isArray(payload.aud)
            ? payload.aud
            : [payload.aud];

        const now = Math.floor(Date.now() / 1000);

        if (
            payload.iss !== issuer ||
            !tokenAudiences.includes(audience) ||
            typeof payload.exp !== "number" ||
            payload.exp <= now ||
            (
                typeof payload.nbf === "number" &&
                payload.nbf > now
            )
        ) {
            return false;
        }


        // Check administrator email.

        const email = (
            typeof payload.email === "string"
                ? payload.email
                : ""
        ).toLowerCase();

        if (!allowedEmails.includes(email)) {
            return false;
        }


        // Retrieve Cloudflare Access public keys.

        const certResponse = await fetch(
            `${issuer}/cdn-cgi/access/certs`
        );

        if (!certResponse.ok) {
            return false;
        }

        const certData = await certResponse.json();

        const jwk = certData.keys?.find(
            key => key.kid === header.kid
        );

        if (!jwk) {
            return false;
        }


        // Verify JWT signature.

        const publicKey = await crypto.subtle.importKey(
            "jwk",
            jwk,
            {
                name: "RSASSA-PKCS1-v1_5",
                hash: "SHA-256"
            },
            false,
            ["verify"]
        );

        const signatureValid = await crypto.subtle.verify(
            "RSASSA-PKCS1-v1_5",
            publicKey,
            decodeBase64Url(parts[2]),
            new TextEncoder().encode(
                `${parts[0]}.${parts[1]}`
            )
        );

        return signatureValid;

    } catch (error) {

        console.error(
            "Christmas Mail: Access verification failed.",
            error
        );

        return false;
    }
}


// =========================================
// 2. CHECK ADMIN ACCESS
// =========================================

async function requireAdmin(request, env) {

    const authorized = await verifyAdmin(request, env);

    if (!authorized) {
        return jsonResponse({
            error: "Доступ запрещён."
        }, 403);
    }

    return null;
}


// =========================================
// 3. GET PENDING LETTERS
// =========================================

export async function onRequestGet({ request, env }) {

    const authError = await requireAdmin(request, env);

    if (authError) {
        return authError;
    }


    if (!env.DB) {
        return jsonResponse({
            error: "База данных недоступна."
        }, 503);
    }


    try {

        const result = await env.DB.prepare(`
            SELECT
                id,
                nickname,
                message,
                is_anonymous,
                created_at
            FROM letters
            WHERE status = 'pending'
            ORDER BY created_at ASC
            LIMIT 100
        `).all();


        const letters = (result.results || []).map(letter => ({
            id: letter.id,
            nickname: letter.is_anonymous
                ? null
                : letter.nickname,
            message: letter.message,
            isAnonymous: Boolean(letter.is_anonymous),
            createdAt: letter.created_at
        }));


        return jsonResponse({
            ok: true,
            letters
        });

    } catch (error) {

        console.error(
            "Christmas Mail: Failed to load pending letters.",
            error
        );

        return jsonResponse({
            error: "Не удалось загрузить письма."
        }, 500);
    }
}


// =========================================
// 4. APPROVE OR REJECT LETTER
// =========================================

export async function onRequestPatch({ request, env }) {

    // 1. CHECK REQUEST ORIGIN

    const origin = request.headers.get("Origin");
    const expectedOrigin = new URL(request.url).origin;

    if (!origin || origin !== expectedOrigin) {
        return jsonResponse({
            error: "Источник запроса не разрешён."
        }, 403);
    }

    const authError = await requireAdmin(request, env);

    const authError = await requireAdmin(request, env);

    if (authError) {
        return authError;
    }


    if (!env.DB) {
        return jsonResponse({
            error: "База данных недоступна."
        }, 503);
    }


    // Validate request content type.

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


    // Read request body.

    const rawBody = await request.text();

    if (new TextEncoder().encode(rawBody).length > 2048) {
        return jsonResponse({
            error: "Размер запроса слишком большой."
        }, 413);
    }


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
            error: "Некорректные данные."
        }, 400);
    }


    // Validate letter ID.

    if (
        typeof data.id !== "string" ||
        data.id.length < 1 ||
        data.id.length > 64
    ) {
        return jsonResponse({
            error: "Некорректный идентификатор письма."
        }, 400);
    }


    // Validate moderation decision.

    if (
        data.status !== "approved" &&
        data.status !== "rejected"
    ) {
        return jsonResponse({
            error: "Неизвестное действие модерации."
        }, 400);
    }


    // Change status only if the letter is pending.

    try {

        const result = await env.DB.prepare(`
            UPDATE letters
            SET status = ?
            WHERE id = ?
            AND status = 'pending'
        `)
            .bind(data.status, data.id)
            .run();


        if (!result.meta || result.meta.changes !== 1) {
            return jsonResponse({
                error: "Письмо не найдено или уже обработано."
            }, 404);
        }


        return jsonResponse({
            ok: true,
            id: data.id,
            status: data.status
        });

    } catch (error) {

        console.error(
            "Christmas Mail: Failed to update letter status.",
            error
        );

        return jsonResponse({
            error: "Не удалось изменить статус письма."
        }, 500);
    }
}
