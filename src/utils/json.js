// Shared JSON validation for the dashboard's editors.

function positionToLineColumn(text, position) {
  const safePosition = Math.max(0, Math.min(position, text.length));
  let line = 1;
  let column = 1;
  for (let i = 0; i < safePosition; i += 1) {
    if (text[i] === "\n") {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
  }
  return { line, column };
}

/**
 * Turn a JSON.parse failure into a message that says where the problem is.
 *
 * V8 messages already sometimes include "(line X column Y)"; when they only
 * include a position, compute the line/column from the source text. Other
 * engines are left with their own message rather than a wrong guess.
 */
export function describeJsonError(error, text) {
  const message = (error && error.message) || "Invalid JSON";
  if (/\(line\s+\d+\s+column\s+\d+\)/i.test(message)) return message;

  const match = /position\s+(\d+)/i.exec(message);
  if (!match) return message;

  const position = Number(match[1]);
  if (!Number.isFinite(position)) return message;

  const { line, column } = positionToLineColumn(String(text ?? ""), position);
  return `${message} (line ${line}, column ${column})`;
}

/** Parse JSON without throwing. Returns { ok, value, error }. */
export function parseJsonText(text) {
  try {
    return { ok: true, value: JSON.parse(text), error: "" };
  } catch (error) {
    return { ok: false, value: undefined, error: describeJsonError(error, text) };
  }
}
