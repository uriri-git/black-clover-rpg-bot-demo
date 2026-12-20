
import db from "./db.js";
import { banner, winnerMessage } from "./messages.js";

const TIMEZONE = "America/Sao_Paulo";
const now = () => Date.now();

function dateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);

  return Object.fromEntries(parts.map(p => [p.type, p.value]));
}

function eventEndTime() {
  const { year, month, day } = dateParts();
  return new Date(`${year}-${month}-${day}T21:00:00-03:00`).getTime();
}

function eventStartTime() {
  const { year, month, day } = dateParts();
  return new Date(`${year}-${month}-${day}T14:00:00-03:00`).getTime();
}

function normalize(value) {
  return String(value || "").trim().normalize("NFC");
}

function activeEvent() {
  return db.prepare(
    "SELECT * FROM events WHERE status='active' ORDER BY id DESC LIMIT 1"
  ).get();
}

function ensurePlayer(jid, name) {
  db.prepare(`
    INSERT INTO players (jid, name)
    VALUES (?, ?)
    ON CONFLICT(jid) DO UPDATE SET name=excluded.name
  `).run(jid, name || "Conquistador");
}

export function creditDailyBank() {
  const parts = dateParts();
  const date = `${parts.year}-${parts.month}-${parts.day}`;

  const result = db.prepare(`
    INSERT OR IGNORE INTO daily_bank_credits (event_date, amount)
    VALUES (?, 100)
  `).run(date);

  if (result.changes) {
    db.prepare(
      "UPDATE team_bank SET yuls = yuls + 100 WHERE id = 1"
    ).run();
  }
}

export function createEvent({
  theme,
  answer,
  hint,
  riddle,
  riddleAnswer,
  organizer
}) {
  const existingEvent = activeEvent();

  if (existingEvent) {
    if (now() >= existingEvent.ends_at) {
      db.prepare(
        "UPDATE events SET status='closed' WHERE id=?"
      ).run(existingEvent.id);
    } else {
      throw new Error("Já existe uma Caça ao Tesouro ativa.");
    }
  }

  if (!theme || !answer || !hint || !riddle || !riddleAnswer || !organizer) {
    throw new Error("Preencha todos os campos do evento.");
  }

  const keyword = normalize(answer);

  if (keyword[0] !== keyword[0].toLocaleUpperCase("pt-BR")) {
    throw new Error("A palavra-chave precisa começar com letra maiúscula.");
  }

  const start = eventStartTime();
  const end = eventEndTime();

  if (now() < start) {
    throw new Error("A Caça ao Tesouro começa às 14h.");
  }

  if (now() >= end) {
    throw new Error("O horário da Caça ao Tesouro já terminou hoje.");
  }

  const event = db.prepare(`
    INSERT INTO events (
      theme, answer, hint, riddle, riddle_answer,
      organizer_jid, created_at, ends_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    normalize(theme),
    keyword,
    normalize(hint),
    normalize(riddle),
    normalize(riddleAnswer),
    organizer,
    start,
    end
  );

  creditDailyBank();

  return db.prepare(
    "SELECT * FROM events WHERE id=?"
  ).get(event.lastInsertRowid);
}

export function setWeekendPrize(values) {
  const event = activeEvent();

  if (!event) {
    throw new Error("Não existe evento ativo.");
  }

  const weekday = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: TIMEZONE
  }).format(new Date(event.created_at));

  if (weekday !== "Sat" && weekday !== "Sun") {
    throw new Error(
      "A premiação especial só pode ser configurada aos fins de semana."
    );
  }

  db.prepare(`
    UPDATE events
    SET weekend_yuls=?,
        weekend_dracmas=?,
        weekend_exp=?,
        weekend_card=?
    WHERE id=?
  `).run(
    Math.max(0, Number(values.yuls) || 0),
    Math.max(0, Number(values.dracmas) || 0),
    Math.max(0, Number(values.exp) || 0),
    values.card || "",
    event.id
  );
}

export function addHint(hint) {
  const event = activeEvent();

  if (!event) {
    throw new Error("Não existe evento ativo.");
  }

  if (!normalize(hint)) {
    throw new Error("A dica não pode estar vazia.");
  }

  db.prepare(
    "UPDATE events SET hint=? WHERE id=?"
  ).run(normalize(hint), event.id);
}

export function getStatus() {
  const event = activeEvent();

  if (!event) {
    return `${banner("CAÇA AO TESOURO")}\n_Nenhum evento está ativo no momento._`;
  }

  return `${banner("CAÇA AO TESOURO")}
*Tema:* ${event.theme}
*Situação:* ${event.winner_jid ? "Palavra encontrada" : "Em andamento"}
*Encerramento:* ${new Date(event.ends_at).toLocaleString("pt-BR", {
    timeZone: TIMEZONE
  })}`;
}

export function handleGuess({ jid, name, text }) {
  const event = activeEvent();

  if (!event) return null;

  const currentTime = now();

  if (
    currentTime < event.created_at ||
    currentTime >= event.ends_at
  ) {
    return null;
  }

  ensurePlayer(jid, name);

  if (event.organizer_jid === jid) {
    return "⛔ _O organizador do dia não pode participar desta Caça._";
  }

  if (event.winner_jid) {
    if (event.winner_jid !== jid || event.riddle_winner_jid) {
      return null;
    }

    if (normalize(text) !== event.riddle_answer) {
      return null;
    }

    const update = db.transaction(() => {
      db.prepare(
        "UPDATE players SET exp=exp+5 WHERE jid=?"
      ).run(jid);

      db.prepare(`
        UPDATE players
        SET yuls=yuls+?,
            dracmas=dracmas+?,
            exp=exp+?
        WHERE jid=?
      `).run(
        event.weekend_yuls,
        event.weekend_dracmas,
        event.weekend_exp,
        jid
      );

      db.prepare(`
        UPDATE events
        SET riddle_winner_jid=?
        WHERE id=? AND riddle_winner_jid IS NULL
      `).run(jid, event.id);
    });

    update();

    return `${banner("ENIGMA DESVENDADO")}

*✨ Resposta correta!*
_+5 EXP adicionados ao seu perfil._

*🎁 Recompensa especial:*
+${event.weekend_yuls} Yuls
+${event.weekend_dracmas} Dracmas
+${event.weekend_exp} EXP
${event.weekend_card ? `\n*Carta especial:* ${event.weekend_card}` : ""}`;
  }

  const player = db.prepare(
    "SELECT last_attempt_at FROM players WHERE jid=?"
  ).get(jid);

  const cooldown = 30 * 60 * 1000;
  const elapsed = currentTime - player.last_attempt_at;

  if (elapsed < cooldown) {
    const remaining = Math.ceil(
      (cooldown - elapsed) / 60000
    );

    return `⏳ _Você precisa aguardar mais ${remaining} minuto(s) para tentar novamente._`;
  }

  db.prepare(`
    UPDATE players SET last_attempt_at=? WHERE jid=?
  `).run(currentTime, jid);

  db.prepare(`
    INSERT INTO attempts (event_id, jid, attempted_at, answer)
    VALUES (?, ?, ?, ?)
  `).run(event.id, jid, currentTime, normalize(text));

  if (normalize(text) !== event.answer) {
    return null;
  }

  const winner = db.transaction(() => {
    const result = db.prepare(`
      UPDATE events SET winner_jid=?
      WHERE id=? AND winner_jid IS NULL
    `).run(jid, event.id);

    if (!result.changes) return false;

    db.prepare(
      "UPDATE players SET yuls=yuls+50 WHERE jid=?"
    ).run(jid);

    return true;
  });

  if (!winner()) return null;

  return winnerMessage(jid.split("@")[0]) +
    `\n\n*🔮• Enigma:*\n_${event.riddle}_`;
}

export function closeEvent() {
  const event = activeEvent();

  if (!event) {
    throw new Error("Não existe evento ativo.");
  }

  db.prepare(
    "UPDATE events SET status='closed' WHERE id=?"
  ).run(event.id);

  return `${banner("EVENTO ENCERRADO")}\n_A Caça ao Tesouro foi encerrada. Obrigado pela participação!_`;
}

export function balance(jid) {
  const player = db.prepare(
    "SELECT * FROM players WHERE jid=?"
  ).get(jid);

  if (!player) {
    return `${banner("PERFIL")}\n_Você ainda não possui registro no sistema._`;
  }

  return `${banner("SEU PERFIL")}
*🪙 Yuls:* ${player.yuls}
*💰 Dracmas:* ${player.dracmas}
*🧩 EXP:* ${player.exp}`;
}

export function ranking() {
  const rows = db.prepare(`
    SELECT name, yuls, exp
    FROM players
    ORDER BY exp DESC, yuls DESC
    LIMIT 10
  `).all();

  if (!rows.length) {
    return `${banner("RANKING")}\n_Ainda não há jogadores registrados._`;
  }

  return `${banner("RANKING")}
${rows.map((p, i) =>
    `*${i + 1}º* ${p.name} — 🧩 ${p.exp} EXP | 🪙 ${p.yuls} Yuls`
  ).join("\n")}`;
}

export function dailyHint() {
  const event = activeEvent();

  if (!event || event.winner_jid) return null;

  return `${banner("DICA DA CAÇA")}\n\n*🔎 Dica:* _${event.hint}_`;
}

export function autoClose() {
  const event = activeEvent();

  if (event && now() >= event.ends_at) {
    db.prepare(
      "UPDATE events SET status='closed' WHERE id=?"
    ).run(event.id);

    return `${banner("CAÇA ENCERRADA")}\n_O horário do evento terminou. Agradecemos a participação de todos!_`;
  }

  return null;
}
