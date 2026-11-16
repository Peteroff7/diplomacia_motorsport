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
import { recalculateSeasonStandings } from "@/lib/standings";
import {
  getNotificationsStore,
  saveNotificationsStore,
} from "@/lib/notifications";
import { invalidateCacheTags } from "@/lib/server-cache";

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
          avatarUrl: activeUser.avatarUrl,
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

      // 1. Verifica se são as credenciais principais de ADMIN
      if (
        email === serverEnv.adminEmail &&
        password === serverEnv.adminPassword
      ) {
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
          role: "ADMIN",
          admin: {
            id: adminUser.id,
            name: adminUser.name,
            email: adminUser.email,
          },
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

      // 2. Verifica se são credenciais de EDITOR via variável de ambiente
      if (
        serverEnv.editorPassword &&
        email === serverEnv.editorEmail &&
        password === serverEnv.editorPassword
      ) {
        let editorUser = await prisma.user.findUnique({
          where: { email: serverEnv.editorEmail },
        });
        if (!editorUser) {
          editorUser = await prisma.user.create({
            data: {
              id: "user-editor",
              name: "Editor Oficial (FIA Diplomacia)",
              email: serverEnv.editorEmail,
              passwordHash: serverEnv.editorPassword,
              role: "EDITOR",
            },
          });
        } else if (editorUser.role !== "EDITOR") {
          editorUser = await prisma.user.update({
            where: { id: editorUser.id },
            data: { role: "EDITOR" },
          });
        }

        const res = NextResponse.json({
          success: true,
          role: "EDITOR",
          admin: {
            id: editorUser.id,
            name: editorUser.name,
            email: editorUser.email,
          },
        });
        res.cookies.delete(ADMIN_SESSION_COOKIE_NAME);
        res.cookies.set(
          SESSION_COOKIE_NAME,
          createUserSessionToken(editorUser.id),
          {
            httpOnly: true,
            sameSite: "lax",
            path: "/",
            maxAge: 60 * 60 * 12,
          }
        );
        return res;
      }

      // 3. Verifica se é um usuário com role EDITOR cadastrado no banco
      const dbEditor = await prisma.user.findUnique({
        where: { email },
      });
      if (
        dbEditor &&
        dbEditor.role === "EDITOR" &&
        dbEditor.passwordHash &&
        dbEditor.passwordHash === password
      ) {
        const res = NextResponse.json({
          success: true,
          role: "EDITOR",
          admin: {
            id: dbEditor.id,
            name: dbEditor.name,
            email: dbEditor.email,
          },
        });
        res.cookies.delete(ADMIN_SESSION_COOKIE_NAME);
        res.cookies.set(
          SESSION_COOKIE_NAME,
          createUserSessionToken(dbEditor.id),
          {
            httpOnly: true,
            sameSite: "lax",
            path: "/",
            maxAge: 60 * 60 * 12,
          }
        );
        return res;
      }

      return NextResponse.json(
        { error: "Credenciais de Administração ou Editor inválidas." },
        { status: 401 }
      );
    }

    if (action === "ADMIN_LOGOUT") {
      const res = NextResponse.json({ success: true });
      res.cookies.delete(ADMIN_SESSION_COOKIE_NAME);
      if (body.clearUserSession) {
        res.cookies.delete(SESSION_COOKIE_NAME);
      }
      return res;
    }

    if (action === "USER_LOGOUT") {
      const res = NextResponse.json({ success: true });
      res.cookies.delete(SESSION_COOKIE_NAME);
      return res;
    }

    if (action === "DELETE_ACCOUNT") {
      const activeUser = await getActiveUser();
      if (!activeUser) {
        return NextResponse.json(
          { error: "Você precisa estar conectado para excluir sua conta." },
          { status: 401 }
        );
      }

      // Impede exclusão da conta administrativa oficial principal
      if (
        activeUser.role === "ADMIN" ||
        activeUser.email === serverEnv.adminEmail
      ) {
        return NextResponse.json(
          {
            error:
              "A conta de Administração Oficial não pode ser excluída por este painel.",
          },
          { status: 403 }
        );
      }

      // Se o usuário possui senha cadastrada, valida a senha informada
      const { password } = body;
      if (activeUser.passwordHash && activeUser.passwordHash !== password) {
        return NextResponse.json(
          {
            error:
              "Senha incorreta. Digite sua senha atual para autorizar a exclusão da conta.",
          },
          { status: 400 }
        );
      }

      // 1. Se for dono de escuderia:
      if (activeUser.ownedTeam) {
        const teamId = activeUser.ownedTeam.id;

        // Libera pilotos da equipe para Agentes Livres
        await prisma.driver.updateMany({
          where: { teamId },
          data: {
            teamId: null,
            isTitular: false,
          },
        });

        // Deleta a equipe
        await prisma.team.delete({
          where: { id: teamId },
        });

        const activeSeason = await prisma.season.findFirst({
          where: { status: "ACTIVE" },
        });
        if (activeSeason) {
          await recalculateSeasonStandings(activeSeason.id);
        }
      }

      // 2. Se possuir perfil de piloto:
      if (activeUser.driver) {
        const driverId = activeUser.driver.id;

        // Apaga atributos e o perfil do piloto, liberando código e número
        await prisma.driverAttributes.deleteMany({
          where: { driverId },
        });
        await prisma.driver.delete({
          where: { id: driverId },
        });
      }

      // 3. Remove notificações direcionadas a este usuário
      const store = await getNotificationsStore();
      const filteredStore = store.filter(
        (n) =>
          n.targetUserId !== activeUser.id &&
          n.invitationData?.driverUserId !== activeUser.id &&
          n.invitationData?.ownerUserId !== activeUser.id
      );
      if (filteredStore.length !== store.length) {
        await saveNotificationsStore(filteredStore);
      }

      // 4. Limpa eventuais logs criados pelo usuário
      await prisma.auditLog.deleteMany({
        where: { adminId: activeUser.id },
      });

      // 5. Apaga a conta de usuário
      await prisma.user.delete({
        where: { id: activeUser.id },
      });

      const res = NextResponse.json({
        success: true,
        message: "Conta excluída com sucesso.",
      });
      res.cookies.delete(SESSION_COOKIE_NAME);
      return res;
    }

    if (action === "LOGIN_USER") {
      const loginRaw = body.login ?? body.email;
      const password = String(body.password || "");
      if (!loginRaw || !password) {
        return NextResponse.json(
          { error: "Informe seu login (ou apelido) e senha." },
          { status: 400 }
        );
      }

      const rawTrimmed = String(loginRaw).trim();
      const normalizedLogin = rawTrimmed.toLowerCase();

      // 1. Tenta buscar pelo login/email cadastrado
      let user = await prisma.user.findUnique({
        where: { email: normalizedLogin },
      });

      // 2. Se não encontrou, tenta buscar pelo Apelido / Nome do jogador (Nickname)
      if (!user) {
        user = await prisma.user.findFirst({
          where: { name: rawTrimmed },
        });

        if (!user) {
          const allUsers = await prisma.user.findMany({
            select: {
              id: true,
              name: true,
              email: true,
              passwordHash: true,
              role: true,
              avatarUrl: true,
              createdAt: true,
              updatedAt: true,
            },
          });
          const match = allUsers.find(
            (u) => u.name.trim().toLowerCase() === normalizedLogin
          );
          if (match) {
            user = match;
          }
        }
      }

      // 3. Se ainda não encontrou, tenta buscar pelo Piloto vinculado (nome ou código de 3 letras)
      if (!user) {
        const matchedDriver = await prisma.driver.findFirst({
          where: {
            OR: [
              { name: rawTrimmed },
              { code: rawTrimmed.toUpperCase() },
            ],
          },
          select: { userId: true },
        });

        if (matchedDriver?.userId) {
          user = await prisma.user.findUnique({
            where: { id: matchedDriver.userId },
          });
        }
      }

      if (!user || user.role === "ADMIN") {
        return NextResponse.json(
          { error: "Login ou apelido não encontrado." },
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

    if (action === "UPDATE_AVATAR") {
      const activeUser = await getActiveUser();
      if (!activeUser) {
        return NextResponse.json(
          { error: "Você precisa estar conectado para alterar seu avatar." },
          { status: 401 }
        );
      }

      const { avatarUrl } = body;
      const cleanAvatar = avatarUrl ? String(avatarUrl).trim() : null;

      // Limita a 200KB para garantir que o banco e a rede fiquem ultraleves
      if (cleanAvatar && cleanAvatar.length > 200_000) {
        return NextResponse.json(
          { error: "A foto é muito pesada. O tamanho máximo permitido é 150KB." },
          { status: 400 }
        );
      }

      const updated = await prisma.user.update({
        where: { id: activeUser.id },
        data: { avatarUrl: cleanAvatar },
        select: { id: true, name: true, avatarUrl: true },
      });

      if (activeUser.driver?.id) {
        await prisma.driver.update({
          where: { id: activeUser.driver.id },
          data: { avatarUrl: cleanAvatar },
        });
      }

      return NextResponse.json({
        success: true,
        message: cleanAvatar ? "Foto de perfil atualizada!" : "Foto de perfil removida.",
        avatarUrl: updated.avatarUrl,
      });
    }

    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erro interno";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    invalidateCacheTags(["user", "teams", "drivers", "sync"]);
  }
}
