
const GAS_URL =
  "https://script.google.com/macros/s/AKfycbwuDCbmbU39gnFZ2iP_bCY-Tg96DqN9Ql4srfEcQmwUrp_Ex5tbvvORMVuYfYavH0Hz2g/exec";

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
<p>Last updated: December 10, 2026</p>
<section>
<h2>1. Information We Process</h2>
<p>The app may process your email address and authentication information through Firebase Authentication.</p>
</section>
<section>
<h2>2. AI Features</h2>
<p>Messages and images submitted through AI features may be sent to Google Gemini to generate answers or analyze images.</p>
</section>
<section>
<h2>3. Third-Party Services</h2>
<p>Tell Professor AI uses Firebase and Google Gemini. These services may process information according to their own privacy policies and terms.</p>
</section>
<section>
<h2>4. Data Storage and Retention</h2>
<p>How information is stored and how long it is retained may depend on the configuration and policies of the third-party services. We cannot currently guarantee that submitted messages or images are never stored.</p>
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

async function handleApi(request) {
  if (request.method !== "POST") {
    return jsonResponse({
      success: false,
      error: "Method not allowed"
    }, 405);
  }

  try {
    const contentLength = Number(
      request.headers.get("content-length") || 0
    );

    if (contentLength > MAX_BODY_SIZE) {
      return jsonResponse({
        success: false,
        error: "حجم الطلب أكبر من الحد المسموح."
      }, 413);
    }

    const body = await request.text();
    const bodySize = new TextEncoder().encode(body).byteLength;

    if (bodySize > MAX_BODY_SIZE) {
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
        upstreamStatus: upstream.status,
        contentType:
          upstream.headers.get("content-type") || "unknown"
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

async function handleTTS(request, env) {
  if (request.method !== 'POST') {
    return jsonResponse({ success: false, error: 'Method not allowed' }, 405);
  }

  if (!env || !env.ELEVENLABS_API_KEY) {
    return jsonResponse({
      success: false,
      error: 'مفتاح ElevenLabs غير موجود في إعدادات Worker.'
    }, 500);
  }

  try {
    const body = await request.json();
    const text = String(body.text || '').trim();

    if (!text) {
      return jsonResponse({ success: false, error: 'النص فارغ.' }, 400);
    }

    if (text.length > 5000) {
      return jsonResponse({ success: false, error: 'النص طويل جدًا.' }, 400);
    }

const voiceId = 'B3AAZKe2jJpp3ZIBgjym';

    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': env.ELEVENLABS_API_KEY,
          'Content-Type': 'application/json',
          'Accept': 'audio/mpeg'
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: 0.45,
            similarity_boost: 0.8,
            style: 0.15,
            use_speaker_boost: true
          }
        })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      return jsonResponse({
        success: false,
        error: 'ElevenLabs لم يتمكن من إنشاء الصوت.',
        details: errorText.slice(0, 500)
      }, 502);
    }

    return new Response(response.body, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    });

  } catch (error) {
    return jsonResponse({
      success: false,
      error: 'حدث خطأ في تشغيل الصوت: ' + String(error.message || error)
    }, 500);
  }
}

async function handleVoiceSession(request, env) {
  if (request.method !== 'POST') {
    return jsonResponse({ success: false, error: 'Method not allowed' }, 405);
  }

  if (!env || !env.ELEVENLABS_API_KEY) {
    return jsonResponse({
      success: false,
      error: 'مفتاح ElevenLabs غير موجود في إعدادات Cloudflare.'
    }, 500);
  }

  try {
    const body = await request.json();
    const token = String(body.token || '').trim();

    if (!token) {
      return jsonResponse({ success: false, error: 'يجب تسجيل الدخول أولاً.' }, 401);
    }

    // التحقق من أن المستخدم مسجل الدخول فعلًا عبر Firebase
    const firebaseKey = 'AIzaSyAypiY9rE3YIgsiZcAdZTkmESZbH_xejI8';

    const authResponse = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token })
      }
    );

    if (!authResponse.ok) {
      return jsonResponse({ success: false, error: 'انتهت جلسة الدخول. سجّل الدخول مجددًا.' }, 401);
    }

const agentId = 'agent_1101maekekehe5wa6bkx44q42a8r';

const voiceResponse = await fetch(
  `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${agentId}`,
  {
    method: 'GET',
    headers: {
      'xi-api-key': env.ELEVENLABS_API_KEY
    }
  }
);

    const voiceData = await voiceResponse.json();

console.log("ElevenLabs status:", voiceResponse.status);
console.log("ElevenLabs response:", JSON.stringify({
  detail: voiceData.detail,
  message: voiceData.message,
  status: voiceData.status,
  code: voiceData.code,
  hasSignedUrl: !!voiceData.signed_url
}));

    if (!voiceResponse.ok || !voiceData.signed_url) {
      return jsonResponse({
        success: false,
        error: 'تعذر إنشاء جلسة TP الصوتية.',
        details: voiceData.detail || voiceData.message || ''
      }, 502);
    }

    return jsonResponse({
      success: true,
      signedUrl: voiceData.signed_url
    });

  } catch (error) {
    return jsonResponse({
      success: false,
      error: 'حدث خطأ في تجهيز المكالمة: ' + String(error.message || error)
    }, 500);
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


// ElevenLabs Voice API
if (path === "/api/voice-session") {
  return handleVoiceSession(request, env);
}

if (path === "/api/tts") {
  return handleTTS(request, env);
}

// AI API
if (path === "/api" || path.startsWith("/api/")) {
  return handleApi(request);
}

    // Website assets must be available
    if (!env || !env.ASSETS) {
      return new Response("Website assets binding is missing.", {
        status: 500,
        headers: SECURITY_HEADERS
      });
    }

    // Explicitly serve the homepage
    if (path === "/" || path === "/index.html") {
      const homeUrl = new URL("/index.html", url);

      return env.ASSETS.fetch(
        new Request(homeUrl.toString(), request)
      );
    }

    // Serve requested files first
    const assetResponse = await env.ASSETS.fetch(request);

    if (assetResponse.status !== 404) {
      return assetResponse;
    }

    // SPA fallback for application routes
    if (request.method === "GET" || request.method === "HEAD") {
      const homeUrl = new URL("/index.html", url);

      return env.ASSETS.fetch(
        new Request(homeUrl.toString(), request)
      );
    }

    return assetResponse;
  }
};
