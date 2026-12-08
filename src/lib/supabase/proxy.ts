import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";

const ROTAS_PUBLICAS = ["/login", "/recuperar-senha", "/redefinir-senha", "/auth"];

/** Renova a sessão e redireciona quem não está autenticado (ou está inativo) para /login. */
export async function atualizarSessao(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const publica = ROTAS_PUBLICAS.some((r) => request.nextUrl.pathname.startsWith(r));
  if (!url || !anon) {
    if (publica) return response;
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    destino.searchParams.set("erro", "config");
    return NextResponse.redirect(destino);
  }

  const supabase = createServerClient<Database>(url, anon, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lista) => {
        lista.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        lista.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const usuario = data?.claims?.sub;

  if (!usuario && !publica) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    destino.search = "";
    if (request.nextUrl.pathname !== "/") destino.searchParams.set("voltar", request.nextUrl.pathname);
    return NextResponse.redirect(destino);
  }
  if (usuario && request.nextUrl.pathname === "/login") {
    const destino = request.nextUrl.clone();
    destino.pathname = "/painel";
    destino.search = "";
    return NextResponse.redirect(destino);
  }
  return response;
}
