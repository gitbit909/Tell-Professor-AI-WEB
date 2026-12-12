const GAS_URL = "https://script.google.com/macros/s/AKfycbwuDCbmbU39gnFZ2iP_bCY-Tg96DqN9Ql4srfEcQmwUrp_Ex5tbvvORMVuYfYavH0Hz2g/exec";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Privacy Policy
    if (
      url.pathname === "/privacy" ||
      url.pathname === "/privacy/" ||
      url.pathname === "/privacy.html"
    ) {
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
        headers: {
          "Content-Type": "text/html; charset=UTF-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff"
        }
      });
    }

    // AI API
    if (url.pathname === "/api" || url.pathname === "/api/") {
      if (request.method !== "POST") {
        return Response.json({
          success: false,
          message: "Method not allowed"
        }, { status: 405 });
      }

      try {
        const body = await request.text();

        if (body.length > 8 * 1024 * 1024) {
          return Response.json({
            success: false,
            error: "حجم الطلب أكبر من الحد المسموح."
          }, { status: 413 });
        }

        const response = await fetch(GAS_URL, {
          method: "POST",
          headers: {
            "Content-Type": "text/plain;charset=utf-8"
          },
          body,
          redirect: "follow"
        });

        const result = await response.text();

        try {
          const data = JSON.parse(result);

          return Response.json(data, {
            status: response.ok ? 200 : response.status,
            headers: {
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff"
            }
          });

        } catch {
          return Response.json({
            success: false,
            error: "Google Apps Script returned HTML instead of JSON.",
            upstreamStatus: response.status,
            contentType: response.headers.get("content-type") || "unknown"
          }, { status: 502 });
        }

      } catch (error) {
        return Response.json({
          success: false,
          error: "Google connection failed: " + String(error.message || error)
        }, { status: 502 });
      }
    }

    // Website Assets
    if (env && env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Tell Professor AI server is running.", {
      headers: {
        "Content-Type": "text/plain; charset=UTF-8"
      }
    });
  }
};
    });
  }
};
