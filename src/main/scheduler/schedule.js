"use strict";
// Cálculo puro de próxima execução (fuso local). Gerado com a API do Luis e revisado.
const DIAS_SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function isPlainObject(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
function parseTime(time) {
  if (typeof time !== "string") throw new Error("O horário deve ser uma string no formato HH:MM.");
  const m = TIME_REGEX.exec(time);
  if (!m) throw new Error(`Horário inválido: "${time}". Use o formato HH:MM (00:00 a 23:59).`);
  return { hours: Number(m[1]), minutes: Number(m[2]) };
}
function parseOnceDate(at) {
  if (typeof at !== "string" || at.trim() === "") throw new Error('O campo "at" deve ser uma string de data ISO.');
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) throw new Error(`Data inválida: "${at}". Use uma string ISO válida.`);
  return d;
}
function validateSchedule(schedule) {
  if (!isPlainObject(schedule)) throw new Error("O agendamento deve ser um objeto.");
  if (schedule.type === "once") parseOnceDate(schedule.at);
  else if (schedule.type === "daily") parseTime(schedule.time);
  else if (schedule.type === "weekly") {
    if (!Number.isInteger(schedule.weekday) || schedule.weekday < 0 || schedule.weekday > 6)
      throw new Error("O dia da semana deve ser um inteiro de 0 (domingo) a 6 (sábado).");
    parseTime(schedule.time);
  } else throw new Error(`Tipo de agendamento inválido: "${String(schedule.type)}". Use "once", "daily" ou "weekly".`);
  return true;
}
function atLocalTime(base, offset, h, min) {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, h, min, 0, 0);
}
function nextRun(schedule, fromDate = new Date()) {
  validateSchedule(schedule);
  const from = new Date(fromDate);
  if (Number.isNaN(from.getTime())) throw new Error("A data de referência é inválida.");
  if (schedule.type === "once") {
    const at = parseOnceDate(schedule.at);
    return at.getTime() > from.getTime() ? at : null;
  }
  const { hours, minutes } = parseTime(schedule.time);
  const maxOffset = schedule.type === "daily" ? 2 : 14;
  for (let offset = 0; offset <= maxOffset; offset++) {
    const c = atLocalTime(from, offset, hours, minutes);
    if (schedule.type === "weekly" && c.getDay() !== schedule.weekday) continue;
    if (c.getTime() > from.getTime()) return c;
  }
  return null;
}
function formatSchedule(schedule) {
  validateSchedule(schedule);
  if (schedule.type === "once") {
    const d = parseOnceDate(schedule.at);
    return `Uma vez, em ${d.toLocaleDateString("pt-BR")} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  }
  if (schedule.type === "daily") return `Todos os dias às ${schedule.time}`;
  const dia = DIAS_SEMANA[schedule.weekday];
  return `${dia === "domingo" || dia === "sábado" ? "Todo" : "Toda"} ${dia} às ${schedule.time}`;
}
module.exports = { nextRun, validateSchedule, formatSchedule };
