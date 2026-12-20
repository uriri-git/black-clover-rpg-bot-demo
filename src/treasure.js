import db from "./db.js";
import { banner, huntIntro, winnerMessage } from "./messages.js";

const now = () => Date.now();
const activeEvent = () => db.prepare(
  "SELECT * FROM events WHERE status='active' ORDER BY id DESC LIMIT 1"
).get();

const ensurePlayer = (jid, name) => {
  db.prepare("INSERT INTO players (jid,name) VALUES (?,?) ON CONFLICT(jid) DO UPDATE SET name=excluded.name")
    .run(jid, name || "Conquistador");
};

const normalize = (value) => value.trim().normalize("NFC");

export function createEvent({ theme, answer, hint, riddle, riddleAnswer, organizer }) {
  if (activeEvent()) throw new Error("Já existe uma Caça ao Tesouro ativa.");
  if (!answer || answer[0] !== answer[0].toLocaleUpperCase("pt-BR")) {
    throw new Error("A palavra-chave precisa começar com letra maiúscula.");
  }
  const start = now();
  const ends = start + 7 * 60 * 60 * 1000;
  db.prepare(`INSERT INTO events
    (theme,answer,hint,riddle,riddle_answer,organizer_jid,created_at,ends_at)
    VALUES (?,?,?,?,?,?,?,?)`)
    .run(theme, normalize(answer), hint, riddle, normalize(riddleAnswer), organizer, start, ends);
  return activeEvent();
}

export function setWeekendPrize(values) {
  const event = activeEvent();
  if (!event) throw new Error("Não existe evento ativo.");
  db.prepare(`UPDATE events SET weekend_yuls=?, weekend_dracmas=?, weekend_exp=?, weekend_card=? WHERE id=?`)
    .run(values.yuls || 0, values.dracmas || 0, values.exp || 0, values.card || "", event.id);
}

export function addHint(hint) {
  const event = activeEvent();
  if (!event) throw new Error("Não existe evento ativo.");
  db.prepare("UPDATE events SET hint=? WHERE id=?").run(hint, event.id);
}

export function getStatus() {
  const event = activeEvent();
  if (!event) return `${banner("CAÇA AO TESOURO")}\n_Nenhum evento está ativo no momento._`;
  return `${banner("CAÇA AO TESOURO")}
*Tema:* ${event.theme}
*Situação:* ${event.winner_jid ? "Palavra encontrada" : "Em andamento"}
*Encerramento:* ${new Date(event.ends_at).toLocaleString("pt-BR", { timeZone: process.env.TZ || "America/Sao_Paulo" })}`;
}

export function handleGuess({ jid, name, text }) {
  const event = activeEvent();
  if (!event) return null;
  if (now() < event.created_at || now() > event.ends_at) return null;
  if (event.organizer_jid === jid) return "⛔ _O organizador do dia não pode participar desta Caça._";
  ensurePlayer(jid, name);

  if (event.winner_jid) {
    if (event.winner_jid !== jid || event.riddle_winner_jid) return null;
    if (normalize(text) === event.riddle_answer) {
      db.prepare("UPDATE players SET exp=exp+5 WHERE jid=?").run(jid);
      db.prepare("UPDATE events SET riddle_winner_jid=? WHERE id=?").run(jid, event.id);
      return `${banner("ENIGMA DESVENDADO")}\n\n*✨ Resposta correta!*\n_+5 🧩 EXP adicionados ao seu perfil._`;
    }
    return null;
  }

  const player = db.prepare("SELECT last_attempt_at FROM players WHERE jid=?").get(jid);
  if (now() - player.last_attempt_at < 30 * 60 * 1000) {
    const remaining = Math.ceil((30 * 60 * 1000 - (now() - player.last_attempt_at)) / 60000);
    return `⏳ _Você precisa aguardar mais ${remaining} minuto(s) para tentar novamente._`;
  }

  db.prepare("UPDATE players SET last_attempt_at=? WHERE jid=?").run(now(), jid);
  db.prepare("INSERT INTO attempts (event_id,jid,attempted_at,answer) VALUES (?,?,?,?)")
    .run(event.id, jid, now(), text);

  if (normalize(text) !== event.answer) return null;

  db.prepare("UPDATE events SET winner_jid=? WHERE id=? AND winner_jid IS NULL").run(jid, event.id);
  db.prepare("UPDATE players SET yuls=yuls+50 WHERE jid=?").run(jid);
  db.prepare("UPDATE team_bank SET yuls=yuls+100 WHERE id=1").run();
  return winnerMessage(jid.split("@")[0]) + `\n\n*🔮• Enigma:*\n_${event.riddle}_`;
}

export function closeEvent() {
  const event = activeEvent();
  if (!event) throw new Error("Não existe evento ativo.");
  db.prepare("UPDATE events SET status='closed' WHERE id=?").run(event.id);
  return `${banner("EVENTO ENCERRADO")}\n_A Caça ao Tesouro foi encerrada. Obrigado pela participação!_`;
}

export function balance(jid) {
  const player = db.prepare("SELECT * FROM players WHERE jid=?").get(jid);
  if (!player) return `${banner("PERFIL")}\n_Você ainda não possui registro no sistema._`;
  return `${banner("SEU PERFIL")}
*🪙 Yuls:* ${player.yuls}
*💰 Dracmas:* ${player.dracmas}
*🧩 EXP:* ${player.exp}`;
}

export function ranking() {
  const rows = db.prepare("SELECT name,yuls,exp FROM players ORDER BY exp DESC,yuls DESC LIMIT 10").all();
  if (!rows.length) return `${banner("RANKING")}\n_Ainda não há jogadores registrados._`;
  return `${banner("RANKING")}
${rows.map((p,i)=>`*${i+1}º* ${p.name} — 🧩 ${p.exp} EXP | 🪙 ${p.yuls} Yuls`).join("\n")}`;
}

export function dailyHint() {
  const event = activeEvent();
  if (!event || event.winner_jid) return null;
  return `${banner("DICA DA CAÇA")}\n\n*🔎 Dica:* _${event.hint}_`;
}

export function autoClose() {
  const event = activeEvent();
  if (event && now() >= event.ends_at) {
    db.prepare("UPDATE events SET status='closed' WHERE id=?").run(event.id);
    return `${banner("CAÇA ENCERRADA")}\n_O horário do evento terminou. Agradecemos a participação de todos!_`;
  }
  return null;
}
