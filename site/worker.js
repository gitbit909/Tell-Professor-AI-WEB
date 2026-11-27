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
          body: body,
          redirect: "follow"
        });

        const result = await response.text();

        return new Response(result, {
          status: response.status,
          headers: {
            "Content-Type": "application/json;charset=utf-8",
            "Cache-Control": "no-store"
          }
        });

      } catch (error) {
        return Response.json({
          success: false,
          message: "تعذر الاتصال بسيرفر Google"
        }, { status: 502 });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
