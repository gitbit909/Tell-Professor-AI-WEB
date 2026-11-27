
const GAS_URL = "https://script.google.com/macros/s/AKfycbwuDCbmbU39gnFZ2iP_bCY-Tg96DqN9Ql4srfEcQmwUrp_Ex5tbvvORMVuYfYavH0Hz2g/exec";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api" || url.pathname === "/api/") {
      if (request.method !== "POST") {
        return Response.json({
          success: false,
          message: "Method not allowed"
        }, { status: 405 });
      }

      try {
        const body = await request.text();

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
              "Cache-Control": "no-store"
            }
          });

        } catch {
          return Response.json({
            success: false,
            error: "Google Apps Script رجّع HTML بدل JSON.",
            upstreamStatus: response.status,
            upstreamUrl: response.url,
            contentType: response.headers.get("content-type") || "unknown"
          }, { status: 502 });
        }

      } catch (error) {
        return Response.json({
          success: false,
          error: "تعذر الاتصال بسيرفر Google: " + String(error.message || error)
        }, { status: 502 });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
