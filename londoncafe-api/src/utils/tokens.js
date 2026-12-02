const jwt = require("jsonwebtoken");

// Antes vencía a los 7 días y la app no tenía forma de renovarlo: cualquiera
// que no abriera la app en una semana quedaba fuera y tenía que volver a
// iniciar sesión (la mayoría no lo hacía). Ahora dura 90 días y además se
// renueva solo en cada GET /auth/me (sesión deslizante), así que mientras el
// cliente abra la app de vez en cuando, nunca se le cierra la sesión.
const ACCESS_TOKEN_TTL = process.env.ACCESS_TOKEN_TTL || "90d";

// Tokens ya vencidos (firmados por nosotros) se siguen aceptando si se
// emitieron hace menos de este número de días -- rescata a quienes todavía
// tienen guardado un token viejo de 7 días en el teléfono.
const MAX_SESSION_DAYS = Number(process.env.MAX_SESSION_DAYS || 180);

function signAccessToken(payload) {
  const { uid } = payload || {};
  return jwt.sign({ uid }, process.env.JWT_SECRET, { expiresIn: ACCESS_TOKEN_TTL });
}

// Devuelve el payload o lanza error. Acepta un token vencido solo si la firma
// es válida y su emisión (iat) está dentro de MAX_SESSION_DAYS.
function verifyAccessToken(token) {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    if (err?.name !== "TokenExpiredError") throw err;
    const payload = jwt.verify(token, process.env.JWT_SECRET, { ignoreExpiration: true });
    const ageDays = (Date.now() / 1000 - Number(payload.iat || 0)) / 86400;
    if (!payload.uid || ageDays > MAX_SESSION_DAYS) throw err;
    return payload;
  }
}

module.exports = { signAccessToken, verifyAccessToken };
