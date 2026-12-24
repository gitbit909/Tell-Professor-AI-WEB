
const GAS_URL =
  "https://script.google.com/macros/s/AKfycbwuDCbmbU39gnFZ2iP_bCY-Tg96DqN9Ql4srfEcQmwUrp_Ex5tbvvORMVuYfYavH0Hz2g/exec";

const FIREBASE_API_KEY =
  "AIzaSyAypiY9rE3YIgsiZcAdZTkmESZbH_xejI8";

const GEMINI_LIVE_MODEL = "gemini-live-duplex-1";
const MAX_BODY_SIZE = 8 * 1024 * 1024;

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin"
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": "application/json; charset=UTF-8",
      "Cache-Control": "no-store"
    }
  });
}

async function readJson(request) {
  const length = Number(request.headers.get("content-length") || 0);

  if (length > MAX_BODY_SIZE) {
    throw new Error("حجم الطلب أكبر من الحد المسموح.");
  }

  const raw = await request.text();

  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_SIZE) {
    throw new Error("حجم الطلب أكبر من الحد المسموح.");
  }

  return JSON.parse(raw);
}

/* ================================
   PRIVACY POLICY
================================ */

function privacyResponse() {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tell Professor AI - Privacy Policy</title>
<style>
body {
  font-family: Arial, sans-serif;
  max-width: 850px;
  margin: 40px auto;
  padding: 20px;
  line-height: 1.8;
  color: #222;
  background: #f8f8fc;
}
h1, h2 { color: #6541c8; }
section {
  background: white;
  padding: 18px;
  margin: 18px 0;
  border-radius: 12px;
}
</style>
</head>
<body>
<h1>Tell Professor AI - Privacy Policy</h1>
<p>Last updated: December 22, 2026</p>

<section>
<h2>1. Information We Process</h2>
<p>The app may process your email address and authentication information through Firebase Authentication.</p>
</section>

<section>
<h2>2. AI Features</h2>
<p>Messages and images submitted through AI features may be sent to Google Gemini to generate answers or analyze images.</p>
<p>Voice conversations may send audio to Google Gemini Live API.</p>
<p>Text submitted for speech generation may be sent to Fish Audio.</p>
</section>

<section>
<h2>3. Third-Party Services</h2>
<p>Tell Professor AI uses Firebase, Google Gemini and Fish Audio. These services may process information according to their own privacy policies and terms.</p>
</section>

<section>
<h2>4. Data Storage and Retention</h2>
<p>How information is stored and how long it is retained may depend on the configuration and policies of third-party services. We cannot currently guarantee that submitted messages or audio are never stored.</p>
</section>

<section>
<h2>5. Sensitive Information</h2>
<p>Please do not submit passwords, financial information, or other sensitive personal information through the app.</p>
</section>

<section>
<h2>6. Privacy Questions</h2>
<p>For privacy questions, please use the app's available support channel.</p>
</section>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": "text/html; charset=UTF-8",
      "Cache-Control": "no-store"
    }
  });
}

/* ================================
   MAIN AI API
   Google Apps Script
================================ */

async function handleApi(request) {
  if (request.method !== "POST") {
    return jsonResponse({
      success: false,
      error: "Method not allowed"
    }, 405);
  }

  try {
    const body = await request.text();

    if (new TextEncoder().encode(body).byteLength > MAX_BODY_SIZE) {
      return jsonResponse({
        success: false,
        error: "حجم الطلب أكبر من الحد المسموح."
      }, 413);
    }

    const upstream = await fetch(GAS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body,
      redirect: "follow"
    });

    const result = await upstream.text();

    let data;

    try {
      data = JSON.parse(result);
    } catch {
      return jsonResponse({
        success: false,
        error: "Google Apps Script returned HTML instead of JSON.",
        upstreamStatus: upstream.status
      }, 502);
    }

    return jsonResponse(
      data,
      upstream.ok ? 200 : upstream.status
    );

  } catch (error) {
    return jsonResponse({
      success: false,
      error: "Google connection failed: " +
        String(error.message || error)
    }, 502);
  }
}

/* ================================
   FISH AUDIO TTS
   قراءة الردود بصوت Fish Audio
================================ */

async function handleTTS(request, env) {
  if (request.method !== "POST") {
    return jsonResponse({
      success: false,
      error: "Method not allowed"
    }, 405);
  }

  if (!env || !env.FISH_AUDIO_API_KEY) {
    return jsonResponse({
      success: false,
      error: "مفتاح Fish Audio غير موجود في إعدادات Cloudflare."
    }, 500);
  }

  try {
    const body = await readJson(request);
    const text = String(body.text || "").trim();

    if (!text) {
      return jsonResponse({
        success: false,
        error: "النص فارغ."
      }, 400);
    }

    if (text.length > 5000) {
      return jsonResponse({
        success: false,
        error: "النص طويل جدًا."
      }, 400);
    }

    const ttsBody = {
      text,
      format: "mp3"
    };

    // اختياري: استخدام صوتك المحدد في Fish Audio
    if (env.FISH_AUDIO_VOICE_ID) {
      ttsBody.reference_id = env.FISH_AUDIO_VOICE_ID;
    }

    const fishModel = env.FISH_AUDIO_MODEL || "s3-pro-free";

    const response = await fetch(
      "https://api.fish.audio/v1/tts",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.FISH_AUDIO_API_KEY}`,
          "Content-Type": "application/json",
          "model": fishModel
        },
        body: JSON.stringify(ttsBody)
      }
    );

    if (!response.ok) {
      const details = await response.text();

      return jsonResponse({
        success: false,
        error: "Fish Audio لم يتمكن من إنشاء الصوت.",
        details: details.slice(0, 500)
      }, 502);
    }

    return new Response(response.body, {
      status: 200,
      headers: {
        ...SECURITY_HEADERS,
        "Content-Type":
          response.headers.get("content-type") || "audio/mpeg",
        "Cache-Control": "no-store"
      }
    });

  } catch (error) {
    return jsonResponse({
      success: false,
      error: "حدث خطأ في تشغيل صوت Fish Audio: " +
        String(error.message || error)
    }, 500);
  }
}

/* ================================
   FIREBASE AUTH CHECK
================================ */

async function verifyFirebaseToken(token) {
  if (!token) {
    return false;
  }

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        idToken: token
      })
    }
  );

  if (!response.ok) {
    return false;
  }

  const data = await response.json();

  return !!(
    data &&
    Array.isArray(data.users) &&
    data.users.length > 0
  );
}

/* ================================
   GEMINI LIVE SESSION
   محادثة صوتية مباشرة
================================ */

async function handleVoiceSession(request, env) {
  if (request.method !== "POST") {
    return jsonResponse({ success: false, error: "Method not allowed" }, 405);
  }

  if (!env || !env.GEMINI_API_KEY) {
    return jsonResponse({
      success: false,
      error: "مفتاح Gemini غير موجود في إعدادات Cloudflare."
    }, 500);
  }

  try {
    const body = await readJson(request);
    const firebaseToken = String(body.token || "").trim();

    if (!firebaseToken) {
      return jsonResponse({ success: false, error: "يجب تسجيل الدخول أولاً." }, 401);
    }

    const isAuthenticated = await verifyFirebaseToken(firebaseToken);
    if (!isAuthenticated) {
      return jsonResponse({
        success: false,
        error: "انتهت جلسة الدخول. سجّل الدخول مجددًا."
      }, 401);
    }

    // إنشاء جلسة Gemini Live Duplex 1؛ المفتاح السري يظل داخل Worker.
    const interactionResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        headers: {
          "x-goog-api-key": env.GEMINI_API_KEY,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: GEMINI_LIVE_MODEL,
          store: false,
          system_instruction:
            "أنت TP، المساعد الصوتي في Tell Professor AI. تحدث باللغة العربية المصرية الطبيعية وبأسلوب واضح وودود ومختصر. " +
            "ابدأ بتحية قصيرة فور الاتصال، ثم استمع للمستخدم ورد عليه بشكل طبيعي. " +
            "اسمح للمستخدم بمقاطعتك وتغيير الموضوع، ولا تطل الإجابة دون حاجة. " +
            "ساعد في الدراسة والعلوم والكتابة والأسئلة العامة، ولا تدّعِ تنفيذ شيء لم تنفذه.",
          generation_config: {
            thinking_level: "medium"
          }
        })
      }
    );

    const interactionData = await interactionResponse.json();

    if (!interactionResponse.ok || !interactionData.id) {
      console.error("Gemini interaction error:", JSON.stringify(interactionData));
      return jsonResponse({
        success: false,
        error: "تعذر إنشاء جلسة Gemini Live Duplex.",
        details: interactionData.error?.message || "Gemini interaction creation failed."
      }, 502);
    }

    const interactionId = interactionData.id;

    // رمز مؤقت خاص بهذه الجلسة فقط.
    const authResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions/" +
        encodeURIComponent(interactionId) + "/auth_tokens",
      {
        method: "POST",
        headers: {
          "x-goog-api-key": env.GEMINI_API_KEY,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({})
      }
    );

    const authData = await authResponse.json();

    if (!authResponse.ok || !authData.auth_token) {
      console.error("Gemini auth token error:", JSON.stringify(authData));
      return jsonResponse({
        success: false,
        error: "تعذر إنشاء رمز الاتصال الصوتي المؤقت.",
        details: authData.error?.message || "Gemini auth token creation failed."
      }, 502);
    }

    return jsonResponse({
      success: true,
      provider: "gemini-live-duplex",
      model: GEMINI_LIVE_MODEL,
      interactionId,
      authToken: authData.auth_token
    });

  } catch (error) {
    console.error("Gemini Live Duplex error:", error);
    return jsonResponse({
      success: false,
      error: "حدث خطأ في تجهيز المكالمة الصوتية: " +
        String(error.message || error)
    }, 500);
  }
}

/* ================================
   MAIN WORKER
================================ */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Privacy Policy
    if (
      path === "/privacy" ||
      path === "/privacy/" ||
      path === "/privacy.html"
    ) {
      return privacyResponse();
    }

    // Fish Audio: قراءة الردود
    if (path === "/api/tts") {
      return handleTTS(request, env);
    }

    // Gemini Live: إنشاء جلسة محادثة مباشرة
    if (path === "/api/voice-session") {
      return handleVoiceSession(request, env);
    }

    // Main AI API
    if (path === "/api" || path.startsWith("/api/")) {
      return handleApi(request);
    }

    // Website assets
    if (!env || !env.ASSETS) {
      return new Response(
        "Website assets binding is missing.",
        {
          status: 500,
          headers: SECURITY_HEADERS
        }
      );
    }

    // Homepage
    if (path === "/" || path === "/index.html") {
      const homeUrl = new URL("/index.html", url);

      return env.ASSETS.fetch(
        new Request(homeUrl.toString(), request)
      );
    }

    // Other assets
    const assetResponse = await env.ASSETS.fetch(request);

    if (assetResponse.status !== 404) {
      return assetResponse;
    }

    // SPA fallback
    if (
      request.method === "GET" ||
      request.method === "HEAD"
    ) {
      const homeUrl = new URL("/index.html", url);

      return env.ASSETS.fetch(
        new Request(homeUrl.toString(), request)
      );
    }

    return assetResponse;
  }
};
