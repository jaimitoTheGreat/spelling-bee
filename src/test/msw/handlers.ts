import { http, HttpResponse } from "msw";

export const handlers = [
  http.post("*/api/auth/login", async ({ request }) => {
    const body = (await request.json()) as { email: string; password: string };
    const dominiosPermitidos = ["admin@nova.edu", "admin@novauniversitas.edu.mx"];
    if (dominiosPermitidos.includes(body.email) && body.password === "secret123") {
      return HttpResponse.json({
        user: { id: "1", nombre: "Admin", rol: "organizador" },
      });
    }
    return new HttpResponse(null, { status: 401 });
  }),
];