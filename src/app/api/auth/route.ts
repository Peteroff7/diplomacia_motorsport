import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  ADMIN_SESSION_COOKIE_NAME,
  getActiveUser,
  getExpectedAdminSessionToken,
  isAdminAuthenticated,
  SESSION_COOKIE_NAME,
} from "@/lib/session";
import { serverEnv } from "@/config/env";

export async function GET() {
  const activeUser = await getActiveUser();
  const adminAuthed = isAdminAuthenticated();
  const allUsers = await prisma.user.findMany({
    where: { role: "PLAYER" },
    include: {
      ownedTeam: {
        select: {
          id: true,
          name: true,
          shortName: true,
          primaryColor: true,
          status: true,
        },
      },
      driver: {
        select: {
          id: true,
          name: true,
          code: true,
          number: true,
          teamId: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    activeUser,
    allUsers,
    isAdminAuthenticated: adminAuthed,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action } = body;

    if (action === "ADMIN_LOGIN") {
      const email = String(body.email || "")
        .toLowerCase()
        .trim();
      const password = String(body.password || "");

      if (
        email !== serverEnv.adminEmail ||
        password !== serverEnv.adminPassword
      ) {
        return NextResponse.json(
          { error: "Credenciais administrativas inválidas." },
          { status: 401 }
        );
      }

      // Garante que a conta de admin exista no banco para logs de auditoria
      let adminUser = await prisma.user.findUnique({
        where: { email: serverEnv.adminEmail },
      });
      if (!adminUser) {
        adminUser = await prisma.user.create({
          data: {
            id: "user-admin",
            name: "Administração Oficial (FIA Diplomacia)",
            email: serverEnv.adminEmail,
            role: "ADMIN",
          },
        });
      }

      const res = NextResponse.json({
        success: true,
        admin: { id: adminUser.id, name: adminUser.name, email: adminUser.email },
      });

      res.cookies.set(
        ADMIN_SESSION_COOKIE_NAME,
        getExpectedAdminSessionToken(),
        {
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          maxAge: 60 * 60 * 12, // 12 horas
        }
      );

      return res;
    }

    if (action === "ADMIN_LOGOUT") {
      const res = NextResponse.json({ success: true });
      res.cookies.delete(ADMIN_SESSION_COOKIE_NAME);
      return res;
    }

    if (action === "SWITCH_USER") {
      const { userId } = body;
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user || user.role === "ADMIN") {
        return NextResponse.json(
          { error: "Jogador não encontrado." },
          { status: 404 }
        );
      }

      const res = NextResponse.json({ success: true, user });
      res.cookies.set(SESSION_COOKIE_NAME, user.id, {
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
      return res;
    }

    if (action === "REGISTER_USER") {
      const { name, email } = body;
      if (!name || !email) {
        return NextResponse.json(
          { error: "Nome e e-mail são obrigatórios." },
          { status: 400 }
        );
      }

      const normalizedEmail = String(email).toLowerCase().trim();
      if (normalizedEmail === serverEnv.adminEmail) {
        return NextResponse.json(
          { error: "Este e-mail é reservado à administração." },
          { status: 400 }
        );
      }

      const existing = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });
      if (existing) {
        return NextResponse.json(
          { error: "Já existe um jogador cadastrado com este e-mail." },
          { status: 400 }
        );
      }

      const newUser = await prisma.user.create({
        data: {
          name: String(name).trim(),
          email: normalizedEmail,
          role: "PLAYER",
        },
      });

      const res = NextResponse.json({ success: true, user: newUser });
      res.cookies.set(SESSION_COOKIE_NAME, newUser.id, {
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
      return res;
    }

    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erro interno";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
