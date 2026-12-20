
import "dotenv/config";

import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion
} from "@whiskeysockets/baileys";

import pino from "pino";
import { mkdir } from "node:fs/promises";

import {
  createEvent,
  setWeekendPrize,
  addHint,
  getStatus,
  handleGuess,
  closeEvent,
  balance,
  ranking,
  dailyHint,
  autoClose,
  creditDailyBank
} from "./treasure.js";

import { banner, huntIntro } from "./messages.js";

const admins = new Set(
  (process.env.ADMIN_NUMBERS || "")
    .split(",")
    .map(x => x.trim().replace(/\D/g, ""))
    .filter(Boolean)
);

const allowedGroup = process.env.ALLOWED_GROUP_ID || "";
const authDir = process.env.AUTH_DIR || "./auth";

let sock;
let reconnectTimer;
let reconnecting = false;
let lastHintAt = Date.now();

const isAdmin = jid =>
  admins.has((jid || "").split("@")[0].replace(/\D/g, ""));

const send = (jid, text, mentions = []) => {
  if (!sock) {
    throw new Error("Bot ainda não está conectado.");
  }

  return sock.sendMessage(jid, { text, mentions });
};

async function startBot() {
  if (reconnecting) return;

  reconnecting = true;

  try {
    await mkdir(authDir, { recursive: true });

    const { state, saveCreds } =
      await useMultiFileAuthState(authDir);

    const { version } = await fetchLatestBaileysVersion();

    sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: "silent" }),
      printQRInTerminal: true,
      markOnlineOnConnect: false,
      browser: ["Black Clover RPG", "Chrome", "1.0.0"]
    });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", ({ connection, lastDisconnect }) => {
      if (connection === "open") {
        console.log("🔮 Black Clover RPG Bot conectado!");
        reconnecting = false;
      }

      if (connection === "close") {
        const code = lastDisconnect?.error?.output?.statusCode;

        sock = null;
        reconnecting = false;

        if (code !== DisconnectReason.loggedOut) {
          console.log("Conexão perdida. Tentando reconectar...");

          clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(startBot, 5000);
        } else {
          console.error(
            "Sessão encerrada. Será necessário autenticar novamente."
          );
        }
      }
    });

    sock.ev.on("groups.upsert", groups => {
      for (const group of groups) {
        console.log(`Grupo: ${group.subject} | ID: ${group.id}`);
      }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify") return;

      for (const msg of messages) {
        if (!msg.message || msg.key.fromMe) continue;

        const jid = msg.key.remoteJid;

        if (!jid?.endsWith("@g.us")) continue;
        if (allowedGroup && jid !== allowedGroup) continue;

        const sender = msg.key.participant || "";
        const name = msg.pushName || "Conquistador";

        const body =
          msg.message.conversation ||
          msg.message.extendedTextMessage?.text ||
          msg.message.imageMessage?.caption ||
          "";

        const text = body.trim();

        if (!text) continue;

        try {
          if (text.toLowerCase() === "!caca") {
            await send(jid, getStatus());
            continue;
          }

          if (text.startsWith("!caca criar")) {
            if (!isAdmin(sender)) continue;

            const parts = text.split("|").map(x => x.trim());

            if (parts.length < 6) {
              await send(
                jid,
                `${banner("CONFIGURAÇÃO")}\n_Use:_ \`!caca criar | Tema | Palavra | Dica | Pergunta bônus | Resposta bônus\``
              );

              continue;
            }

            const event = createEvent({
              theme: parts[1],
              answer: parts[2],
              hint: parts[3],
              riddle: parts[4],
              riddleAnswer: parts[5],
              organizer: sender
            });

            lastHintAt = Date.now();

            await send(jid, huntIntro(event));
            continue;
          }

          if (text.startsWith("!caca dica |")) {
            if (!isAdmin(sender)) continue;

            const hint = text.split("|").slice(1).join("|").trim();

            addHint(hint);

            await send(
              jid,
              `${banner("NOVA DICA")}\n\n_${hint}_`
            );

            continue;
          }

          if (text.startsWith("!caca premio |")) {
            if (!isAdmin(sender)) continue;

            const values = {};

            for (const part of text.split("|").slice(1)) {
              const [key, ...rest] = part.trim().split("=");
              const value = rest.join("=").trim();

              if (["yuls", "dracmas", "exp"].includes(key)) {
                values[key] = Math.max(0, Number(value) || 0);
              }

              if (key === "carta") {
                values.card = value;
              }
            }

            setWeekendPrize(values);

            await send(
              jid,
              `${banner("PREMIAÇÃO CONFIGURADA")}\n_O prêmio especial foi registrado._`
            );

            continue;
          }

          if (text === "!caca encerrar") {
            if (!isAdmin(sender)) continue;

            await send(jid, closeEvent());
            continue;
          }

          if (text === "!caca status") {
            if (!isAdmin(sender)) continue;

            await send(jid, getStatus());
            continue;
          }

          if (text === "!saldo") {
            await send(jid, balance(sender));
            continue;
          }

          if (text === "!ranking") {
            await send(jid, ranking());
            continue;
          }

          if (text.startsWith("!caca ")) {
            const guess = text.slice(6).trim();

            const result = handleGuess({
              jid: sender,
              name,
              text: guess
            });

            if (result) {
              await send(jid, result, [sender]);
            }
          }
        } catch (error) {
          console.error("Erro ao processar mensagem:", error.message);

          await send(
            jid,
            `${banner("ERRO")}\n_${error.message}_`
          );
        }
      }
    });

  } catch (error) {
    reconnecting = false;

    console.error("Falha ao iniciar:", error);

    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(startBot, 10000);
  }
}

setInterval(async () => {
  try {
    creditDailyBank();

    if (!sock) return;

    const groups = await sock.groupFetchAllParticipating();

    const ended = autoClose();

    const shouldSendHint =
      !ended &&
      Date.now() - lastHintAt >= 3 * 60 * 60 * 1000;

    const hint = shouldSendHint ? dailyHint() : null;

    for (const [jid] of Object.entries(groups)) {
      if (allowedGroup && jid !== allowedGroup) continue;

      if (ended) {
        await send(jid, ended);
      } else if (hint) {
        await send(jid, hint);
      }
    }

    if (hint) {
      lastHintAt = Date.now();
    }

  } catch (error) {
    console.error("Rotina automática:", error.message);
  }
}, 60 * 1000);

startBot();
