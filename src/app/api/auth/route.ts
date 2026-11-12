import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  ADMIN_SESSION_COOKIE_NAME,
  createUserSessionToken,
  getActiveUser,
  getExpectedAdminSessionToken,
  isAdminAuthenticated,
  SESSION_COOKIE_NAME,
} from "@/lib/session";
import { serverEnv } from "@/config/env";

export async function GET() {
  const activeUser = await getActiveUser();
  const adminAuthed = isAdminAuthenticated();

  return NextResponse.json({
    activeUser: activeUser
      ? {
          id: activeUser.id,
          name: activeUser.name,
          email: activeUser.email,
          role: activeUser.role,
          ownedTeam: activeUser.ownedTeam,
          driver: activeUser.driver,
        }
      : null,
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

    if (action === "USER_LOGOUT") {
      const res = NextResponse.json({ success: true });
      res.cookies.delete(SESSION_COOKIE_NAME);
      return res;
    }

    if (action === "LOGIN_USER") {
      const loginRaw = body.login ?? body.email;
      const password = String(body.password || "");
      if (!loginRaw || !password) {
        return NextResponse.json(
          { error: "Informe seu login e senha." },
          { status: 400 }
        );
      }

      const normalizedLogin = String(loginRaw).toLowerCase().trim();
      const user = await prisma.user.findUnique({
        where: { email: normalizedLogin },
      });

      if (!user || user.role === "ADMIN") {
        return NextResponse.json(
          { error: "Login não encontrado." },
          { status: 401 }
        );
      }

      if (!user.passwordHash || user.passwordHash !== password) {
        return NextResponse.json(
          { error: "Senha incorreta." },
          { status: 401 }
        );
      }

      const res = NextResponse.json({
        success: true,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
      });
      res.cookies.set(SESSION_COOKIE_NAME, createUserSessionToken(user.id), {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
      return res;
    }

    if (action === "REGISTER_USER") {
      const { name, password } = body;
      const loginRaw = body.login ?? body.email;
      if (!name || !loginRaw || !password) {
        return NextResponse.json(
          { error: "Nome, login e senha são obrigatórios." },
          { status: 400 }
        );
      }

      if (String(password).length < 4) {
        return NextResponse.json(
          { error: "A senha deve ter pelo menos 4 caracteres." },
          { status: 400 }
        );
      }

      const normalizedLogin = String(loginRaw).toLowerCase().trim();
      if (normalizedLogin === serverEnv.adminEmail) {
        return NextResponse.json(
          { error: "Este login é reservado à administração." },
          { status: 400 }
        );
      }

      const existing = await prisma.user.findUnique({
        where: { email: normalizedLogin },
      });
      if (existing) {
        return NextResponse.json(
          { error: "Já existe um jogador cadastrado com este login." },
          { status: 400 }
        );
      }

      const newUser = await prisma.user.create({
        data: {
          name: String(name).trim(),
          email: normalizedLogin,
          passwordHash: String(password),
          role: "PLAYER",
        },
      });

      const res = NextResponse.json({
        success: true,
        user: {
          id: newUser.id,
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
        },
      });
      res.cookies.set(SESSION_COOKIE_NAME, createUserSessionToken(newUser.id), {
        httpOnly: true,
        sameSite: "lax",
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
