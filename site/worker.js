
const GAS_URL =
  "https://script.google.com/macros/s/AKfycbwuDCbmbU39gnFZ2iP_bCY-Tg96DqN9Ql4srfEcQmwUrp_Ex5tbvvORMVuYfYavH0Hz2g/exec";

const FIREBASE_API_KEY =
  "AIzaSyAypiY9rE3YIgsiZcAdZTkmESZbH_xejI8";

const GEMINI_LIVE_MODEL = "gemini-4-live";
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

  if (!data || !Array.isArray(data.users) || !data.users.length) return null;
  return { uid: String(data.users[0].localId || "") || null };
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

    // Gemini 4 Live uses the legacy BidiGenerateContent WebSocket API.
    // The short-lived token restricts the browser session to this model.
    const now = Date.now();
    const tokenResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/auth_tokens",
      {
        method: "POST",
        headers: {
          "x-goog-api-key": env.GEMINI_API_KEY,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          uses: 1,
          expireTime: new Date(now + 30 * 60 * 1000).toISOString(),
          newSessionExpireTime: new Date(now + 2 * 60 * 1000).toISOString(),
          fieldMask: "model,generationConfig,systemInstruction,inputAudioTranscription,outputAudioTranscription",
          bidiGenerateContentSetup: {
            model: "models/" + GEMINI_LIVE_MODEL,
            generationConfig: {
              responseModalities: ["AUDIO"]
            }
          }
        })
      }
    );

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok || !tokenData.name) {
      console.error("Gemini Live token error:", JSON.stringify(tokenData));
      return jsonResponse({
        success: false,
        error: "تعذر إنشاء رمز Gemini Live المجاني.",
        details: tokenData.error?.message || "Gemini auth token creation failed."
      }, 502);
    }

    return jsonResponse({
      success: true,
      provider: "gemini-live-websocket",
      model: GEMINI_LIVE_MODEL,
      authToken: tokenData.name
    });

  } catch (error) {
    console.error("Gemini Live error:", error);
    return jsonResponse({
      success: false,
      error: "حدث خطأ في تجهيز المكالمة الصوتية: " +
        String(error.message || error)
    }, 500);
  }
}

/* ================================
   AGNES AI TEXT-TO-VIDEO
   Agnes Video 2.5 Flash (720P)
   App quota: Free 1/day; Professor Plus 3/day.
   Provider promotion/limits may change.
================================ */
async function handleVideoGeneration(request, env) {
  if (request.method !== "POST") return jsonResponse({ success: false, error: "Method not allowed" }, 405);
  if (!env?.IMAGE_USAGE_DB) return jsonResponse({ success: false, error: "قاعدة بيانات الاستخدام غير مربوطة." }, 500);
  if (!env?.AGNES_API_KEY) {
    return jsonResponse({
      success: false,
      code: "VIDEO_PROVIDER_NOT_CONFIGURED",
      error: "مفتاح Agnes AI غير موجود في إعدادات Cloudflare."
    }, 503);
  }

  const model = "agnes-video-2.5-flash";
  let reservedUid = null;
  const usageDate = new Date().toISOString().slice(0, 10);
  try {
    const body = await readJson(request);
    const token = String(body.token || "").trim();
    const prompt = String(body.prompt || "").trim();
    if (!token) return jsonResponse({ success: false, error: "سجّل الدخول أولاً." }, 401);
    const auth = await verifyFirebaseToken(token);
    if (!auth?.uid) return jsonResponse({ success: false, error: "انتهت جلسة الدخول. سجّل الدخول مجددًا." }, 401);
    if (!prompt) return jsonResponse({ success: false, error: "اكتب وصف الفيديو أولاً." }, 400);
    if (prompt.length > 1200) return jsonResponse({ success: false, error: "وصف الفيديو طويل جدًا؛ الحد 1200 حرف." }, 400);

    let isPlus = false;
    try {
      const subResponse = await fetch(GAS_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "subscriptionInfo", token }),
        redirect: "follow"
      });
      if (subResponse.ok) {
        const subData = await subResponse.json();
        isPlus = subData?.isPlus === true;
      }
    } catch (_) {}

    await env.IMAGE_USAGE_DB.prepare(
      "CREATE TABLE IF NOT EXISTS video_usage (uid TEXT NOT NULL, usage_date TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(uid, usage_date))"
    ).run();

    const dailyLimit = isPlus ? 3 : 1;
    const reservation = await env.IMAGE_USAGE_DB.prepare(
      "INSERT INTO video_usage (uid, usage_date, count, updated_at) VALUES (?, ?, 1, CURRENT_TIMESTAMP) ON CONFLICT(uid, usage_date) DO UPDATE SET count = count + 1, updated_at = CURRENT_TIMESTAMP WHERE count < ? RETURNING count"
    ).bind(auth.uid, usageDate, dailyLimit).first();

    if (!reservation) {
      const current = await env.IMAGE_USAGE_DB.prepare(
        "SELECT count FROM video_usage WHERE uid = ? AND usage_date = ?"
      ).bind(auth.uid, usageDate).first();
      return jsonResponse({
        success: false,
        code: isPlus ? "PLUS_DAILY_LIMIT_REACHED" : "VIDEO_PLUS_REQUIRED",
        error: isPlus
          ? "وصلت إلى الحد المتاح للفيديوهات اليوم. حاول غدًا."
          : "استخدمت فيديو اليوم المجاني. اشترك في Professor Plus لإنشاء المزيد اليوم.",
        used: Number(current?.count || dailyLimit),
        dailyLimit,
        isPlus
      }, 403);
    }
    reservedUid = auth.uid;

    const createResponse = await fetch("https://apihub.agnes-ai.com/v1/videos", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + env.AGNES_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        prompt,
        mode: "text",
        seconds: "5",
        size: "720P",
        n: 1
      })
    });

    const createText = await createResponse.text();
    let job;
    try { job = JSON.parse(createText); }
    catch (_) { throw new Error("Agnes AI أعاد استجابة غير مفهومة عند بدء الفيديو."); }

    if (!createResponse.ok) {
      const detail = String(job?.error?.message || job?.message || createText).slice(0, 300);
      throw new Error("Agnes AI رفض طلب الفيديو (" + createResponse.status + "): " + detail);
    }

    const videoId = String(job?.video_id || job?.data?.video_id || "");
    if (!videoId) {
      const detail = String(job?.message || job?.error?.message || "لم يتم إرجاع video_id.").slice(0, 250);
      throw new Error("لم تبدأ Agnes AI إنشاء الفيديو: " + detail);
    }

    let status = String(job.status || job.data?.status || "queued").toLowerCase();
    let videoUrl = String(job.url || job.data?.url || "");
    for (let attempt = 0; attempt < 30 && !["completed", "failed", "error"].includes(status); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 4000));
      const pollUrl = "https://apihub.agnes-ai.com/agnesapi?video_id=" +
        encodeURIComponent(videoId) + "&model_name=" + encodeURIComponent(model);
      const pollResponse = await fetch(pollUrl, {
        headers: { "Authorization": "Bearer " + env.AGNES_API_KEY }
      });
      const pollText = await pollResponse.text();
      let polled;
      try { polled = JSON.parse(pollText); }
      catch (_) { throw new Error("تعذر قراءة حالة الفيديو من Agnes AI."); }
      if (!pollResponse.ok) {
        throw new Error("تعذر متابعة الفيديو من Agnes AI (" + pollResponse.status + ").");
      }
      job = polled;
      status = String(job.status || job.data?.status || "").toLowerCase();
      videoUrl = String(job.url || job.data?.url || videoUrl);
      if (job.error || status === "failed" || status === "error") {
        throw new Error(String(job.error?.message || job.message || "فشل إنشاء الفيديو في Agnes AI."));
      }
    }

    if (status !== "completed" || !videoUrl) {
      throw new Error("لم يكتمل الفيديو في الوقت المحدد. حاول مرة أخرى لاحقًا.");
    }

    const videoResponse = await fetch(videoUrl);
    if (!videoResponse.ok) throw new Error("اكتمل التوليد لكن تعذر تنزيل ملف الفيديو.");
    reservedUid = null;
    return new Response(videoResponse.body, {
      status: 200,
      headers: {
        ...SECURITY_HEADERS,
        "Content-Type": videoResponse.headers.get("content-type") || "video/mp4",
        "Cache-Control": "no-store",
        "X-Video-Remaining": String(Math.max(0, dailyLimit - Number(reservation.count || 0))),
        "X-Video-Plan": isPlus ? "plus" : "free",
        "X-Video-Provider": "Agnes-AI"
      }
    });
  } catch (error) {
    if (reservedUid) {
      try {
        await env.IMAGE_USAGE_DB.prepare(
          "UPDATE video_usage SET count = CASE WHEN count > 0 THEN count - 1 ELSE 0 END, updated_at = CURRENT_TIMESTAMP WHERE uid = ? AND usage_date = ?"
        ).bind(reservedUid, usageDate).run();
      } catch (_) {}
    }
    const message = String(error?.message || error);
    console.error("Agnes AI video generation error:", message);
    if (/video queue is full|queue is full/i.test(message)) {
      return jsonResponse({
        success: false,
        code: "VIDEO_QUEUE_BUSY",
        error: "خدمة إنشاء الفيديو عليها ضغط كبير حاليًا، لذلك لم نتمكن من بدء الفيديو. انتظر بضع دقائق ثم حاول مرة أخرى. لم يتم إنشاء الفيديو في هذه المحاولة."
      }, 503);
    }
    return jsonResponse({
      success: false,
      error: "تعذر إنشاء الفيديو حاليًا. حاول مرة أخرى بعد قليل."
    }, 502);
  }
}

/* =============================
   MAIN WORKER
================================ */


/* Cloudflare Workers AI image generation endpoint */
async function handleImageGeneration(request, env) {
  if (request.method !== "POST") return jsonResponse({ success: false, error: "Method not allowed" }, 405);
  if (!env?.AI || typeof env.AI.run !== "function") return jsonResponse({ success: false, error: "ربط Workers AI غير موجود. تأكد من إضافة Binding باسم AI إلى Worker." }, 500);
  if (!env?.IMAGE_USAGE_DB) return jsonResponse({ success: false, error: "قاعدة بيانات عداد الصور غير مربوطة. تحقق من إعداد D1 باسم IMAGE_USAGE_DB." }, 500);

  let reservedUid = null;
  try {
    const body = await readJson(request);
    const token = String(body.token || "").trim();
    const originalPrompt = String(body.prompt || "").trim();
    if (!token) return jsonResponse({ success: false, error: "سجّل الدخول أولاً." }, 401);
    const auth = await verifyFirebaseToken(token);
    if (!auth?.uid) return jsonResponse({ success: false, error: "انتهت جلسة الدخول. سجّل الدخول مجددًا." }, 401);
    if (!originalPrompt) return jsonResponse({ success: false, error: "اكتب وصف الصورة أولاً." }, 400);
    if (originalPrompt.length > 1500) return jsonResponse({ success: false, error: "وصف الصورة طويل جدًا؛ الحد 1500 حرف." }, 400);

    let isPlus = false;
    try {
      const subResponse = await fetch(GAS_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "subscriptionInfo", token }),
        redirect: "follow"
      });
      if (subResponse.ok) {
        const subData = await subResponse.json();
        isPlus = subData?.isPlus === true;
      }
    } catch (subscriptionError) {
      console.warn("Subscription lookup unavailable; applying free image limit.");
    }

    await env.IMAGE_USAGE_DB.prepare(
      "CREATE TABLE IF NOT EXISTS image_usage (uid TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
    ).run();

    let freeImagesRemaining = null;
    if (!isPlus) {
      const reservation = await env.IMAGE_USAGE_DB.prepare(
        "INSERT INTO image_usage (uid, count, updated_at) VALUES (?, 1, CURRENT_TIMESTAMP) ON CONFLICT(uid) DO UPDATE SET count = count + 1, updated_at = CURRENT_TIMESTAMP WHERE count < 10 RETURNING count"
      ).bind(auth.uid).first();
      if (!reservation) {
        const current = await env.IMAGE_USAGE_DB.prepare("SELECT count FROM image_usage WHERE uid = ?").bind(auth.uid).first();
        return jsonResponse({
          success: false,
          code: "IMAGE_LIMIT_REACHED",
          error: "انتهت الصور المجانية العشر لهذا الحساب. اشترك في Professor Plus لمتابعة إنشاء الصور.",
          freeImagesRemaining: 0,
          used: Number(current?.count || 10)
        }, 403);
      }
      reservedUid = auth.uid;
      freeImagesRemaining = Math.max(0, 10 - Number(reservation.count || 0));
    }

    let imagePrompt = originalPrompt;
    try {
      const improved = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
        messages: [
          { role: "system", content: "You are an expert text-to-image prompt editor. Rewrite the user's request as one clear, detailed English image-generation prompt. Preserve the exact subject, intent, requested objects, relationships, style, and any constraints. Do not invent extra subjects, text, logos, or events. Improve specificity for composition, camera framing, lighting, materials, depth, color, and realism only where compatible with the request. Output only the final prompt, with no explanation." },
          { role: "user", content: originalPrompt }
        ],
        max_tokens: 320,
        temperature: 0.25
      });
      const candidate = String(improved?.response || "").trim();
      if (candidate && candidate.length >= 20 && candidate.length <= 3000) imagePrompt = candidate;
    } catch (promptError) {
      console.warn("Prompt enhancement unavailable; using original prompt:", String(promptError?.message || promptError));
    }

    const dimensions = { "1:1": [1024, 1024], "16:9": [1280, 720], "9:16": [720, 1280], "4:3": [1024, 768], "3:4": [768, 1024] };
    const [width, height] = dimensions[String(body.aspectRatio || "1:1")] || dimensions["1:1"];
    const form = new FormData();
    form.append("prompt", imagePrompt);
    form.append("width", String(width));
    form.append("height", String(height));
    const formResponse = new Response(form);
    const result = await env.AI.run("@cf/black-forest-labs/flux-2-klein-9b", {
      multipart: { body: formResponse.body, contentType: formResponse.headers.get("content-type") }
    });
    if (!result?.image || typeof result.image !== "string") throw new Error("لم يُرجع FLUX.2 صورة. حاول مرة أخرى.");

    reservedUid = null;
    return jsonResponse({
      success: true,
      provider: "cloudflare-workers-ai",
      model: "@cf/black-forest-labs/flux-2-klein-9b",
      mimeType: "image/jpeg",
      imageData: result.image,
      freeImagesRemaining,
      isPlus
    });
  } catch (error) {
    if (reservedUid) {
      try {
        await env.IMAGE_USAGE_DB.prepare(
          "UPDATE image_usage SET count = CASE WHEN count > 0 THEN count - 1 ELSE 0 END, updated_at = CURRENT_TIMESTAMP WHERE uid = ?"
        ).bind(reservedUid).run();
      } catch (refundError) {
        console.error("Could not refund failed image reservation:", String(refundError?.message || refundError));
      }
    }
    const message = String(error?.message || error);
    console.error("FLUX.2 image generation error:", message);
    const normalizedMessage = message.toLowerCase();
    const dailyQuotaExceeded =
      normalizedMessage.includes("daily free allocation") ||
      normalizedMessage.includes("used up your daily") ||
      normalizedMessage.includes("neurons") ||
      normalizedMessage.includes("4006") ||
      normalizedMessage.includes("3036");
    if (dailyQuotaExceeded) {
      return jsonResponse({
        success: false,
        code: "DAILY_QUOTA_EXHAUSTED",
        error: "تم انتهاء الحصة اليومية المجانية لتوليد الصور. حاول مرة أخرى بعد تجديد الحصة."
      }, 429);
    }
    return jsonResponse({ success: false, error: "تعذر إنشاء الصورة باستخدام FLUX.2.", details: message.slice(0, 400) }, 502);
  }
}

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
    if (path === "/api/generate-image") return handleImageGeneration(request, env);
    if (path === "/api/generate-video") return handleVideoGeneration(request, env);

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
