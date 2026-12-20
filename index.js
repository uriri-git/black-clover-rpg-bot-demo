import "dotenv/config";
import makeWASocket, { DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion } from "@whiskeysockets/baileys";
import pino from "pino";
import {
  createEvent, setWeekendPrize, addHint, getStatus, handleGuess,
  closeEvent, balance, ranking, dailyHint, autoClose
} from "./treasure.js";
import { banner, huntIntro } from "./messages.js";

const admins = new Set((process.env.ADMIN_NUMBERS || "").split(",").map(x => x.trim()).filter(Boolean));
const allowedGroup = process.env.ALLOWED_GROUP_ID || "";
let sock;

const isAdmin = (jid) => admins.has((jid || "").split("@")[0]);
const send = (jid, text, mentions = []) => sock.sendMessage(jid, { text, mentions });

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState("auth");
  const { version } = await fetchLatestBaileysVersion();
  sock = makeWASocket({
    version, auth: state, logger: pino({ level: "silent" }),
    printQRInTerminal: true, markOnlineOnConnect: false,
    browser: ["Black Clover RPG", "Chrome", "1.0.0"]
  });

  sock.ev.on("creds.update", saveCreds);
  sock.ev.on("connection.update", ({ connection, lastDisconnect }) => {
    if (connection === "open") console.log("🔮 Black Clover RPG Bot conectado!");
    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code !== DisconnectReason.loggedOut) setTimeout(startBot, 3000);
      else console.error("Sessão encerrada. Apague a pasta auth somente se for reconectar do zero.");
    }
  });

  sock.ev.on("groups.upsert", groups => {
    for (const group of groups) console.log(`Grupo: ${group.subject} | ID: ${group.id}`);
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
      const body = msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        msg.message.imageMessage?.caption || "";
      const text = body.trim();
      if (!text) continue;

      try {
        if (text.toLowerCase() === "!caca") {
          const status = getStatus();
          await send(jid, status);
          continue;
        }

        if (text.startsWith("!caca criar")) {
          if (!isAdmin(sender)) continue;
          const parts = text.split("|").map(x => x.trim());
          if (parts.length < 6) {
            await send(jid, `${banner("CONFIGURAÇÃO")}\n_Use:_ \`!caca criar | Tema | Palavra | Dica | Pergunta bônus | Resposta bônus\``);
            continue;
          }
          const event = createEvent({
            theme: parts[1], answer: parts[2], hint: parts[3],
            riddle: parts[4], riddleAnswer: parts[5], organizer: sender
          });
          await send(jid, huntIntro(event));
          continue;
        }

        if (text.startsWith("!caca dica |")) {
          if (!isAdmin(sender)) continue;
          addHint(text.split("|").slice(1).join("|").trim());
          await send(jid, `${banner("NOVA DICA")}\n\n_${text.split("|").slice(1).join("|").trim()}_`);
          continue;
        }

        if (text.startsWith("!caca premio |")) {
          if (!isAdmin(sender)) continue;
          const values = {};
          for (const part of text.split("|").slice(1)) {
            const [key, value] = part.trim().split("=");
            if (["yuls","dracmas","exp"].includes(key)) values[key] = Math.max(0, Number(value) || 0);
            if (key === "carta") values.card = value || "";
          }
          setWeekendPrize(values);
          await send(jid, `${banner("PREMIAÇÃO CONFIGURADA")}\n_O prêmio especial foi registrado._`);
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
          const result = handleGuess({ jid: sender, name, text: guess });
          if (result) await send(jid, result, [sender]);
        }
      } catch (error) {
        console.error("Erro ao processar mensagem:", error.message);
        await send(jid, `${banner("ERRO")}\n_${error.message}_`);
      }
    }
  });
}

setInterval(async () => {
  try {
    const groups = await sock?.groupFetchAllParticipating();
    if (!groups) return;
    for (const [jid] of Object.entries(groups)) {
      if (allowedGroup && jid !== allowedGroup) continue;
      const hint = dailyHint();
      const ended = autoClose();
      if (hint) await send(jid, hint);
      if (ended) await send(jid, ended);
    }
  } catch (error) {
    console.error("Rotina automática:", error.message);
  }
}, 60 * 60 * 1000);

startBot().catch(error => {
  console.error("Falha ao iniciar:", error);
  process.exit(1);
});
