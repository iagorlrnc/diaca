"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export async function definirExercicio(ano: number) {
  const v = z.number().int().min(2000).max(2100).parse(ano);
  (await cookies()).set("exercicio", String(v), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}
